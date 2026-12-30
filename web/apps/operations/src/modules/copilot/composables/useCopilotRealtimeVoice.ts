/**
 * Voz multilingüe del copiloto sobre OpenAI Realtime (WebRTC).
 *
 * La credencial efímera la crea el API; el audio va directo a OpenAI. Las herramientas que pide el modelo se ejecutan
 * en el API (`copilot_voice_tool`) con los permisos del usuario; aquí solo se reenvían. Fase 1: solo consultas.
 */
import { getCurrentInstance, onBeforeUnmount, ref } from "vue";
import { http } from "@shared/anagrafiche/services/http";
import { backendCode } from "../services/proposal";
import { parseViews } from "../services/views";
import type { CopilotTableView } from "../types";

export type VoiceAgentState =
  | "idle"
  | "requesting_permission"
  | "connecting"
  | "connected"
  | "disconnecting"
  | "error";

export interface RealtimeVoiceHandlers {
  /** Contexto de pantalla (idioma, ruta, filas seleccionadas), como en el chat de texto. */
  context: () => Record<string, unknown>;
  /** Añade una burbuja y devuelve su id. */
  add: (
    role: "user" | "assistant",
    text: string,
    views?: CopilotTableView[],
  ) => number;
  update: (id: number, text: string) => void;
}

interface SessionResponse {
  sdp: string;
  session_id: number;
  max_seconds: number;
  model: string;
}

interface ToolResponse {
  output: string;
  view?: unknown;
}

interface FunctionCall {
  type: string;
  name?: string;
  call_id?: string;
  arguments?: string;
}

export interface RealtimeEvent {
  type: string;
  item_id?: string;
  transcript?: string;
  response?: {
    output?: FunctionCall[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  error?: { code?: string; type?: string };
}

/** Motivo que se enseña: los límites tienen su propio texto. */
export function voiceErrorKey(e: unknown): string {
  const code = backendCode(e);
  if (code === "ai_voice_user_quota") return "user_quota";
  if (
    code === "ai_voice_daily_quota" ||
    code === "ai_voice_monthly_quota" ||
    code === "ai_voice_partner_quota"
  )
    return "quota";
  if (code === "ai_voice_rate_limit") return "rate_limit";
  return "failed";
}

export async function realtimeVoiceAccess(): Promise<{
  enabled: boolean;
  transcribed: boolean;
}> {
  try {
    const res = await http<{ enabled?: boolean; transcribed?: boolean }>(
      "/copilot_voice_session",
      { method: "POST", body: { check: true } },
    );
    return {
      enabled: res.enabled === true,
      transcribed: res.transcribed === true,
    };
  } catch {
    return { enabled: false, transcribed: false };
  }
}

/**
 * Traduce los eventos del canal de datos a burbujas y llamadas a herramientas. Sin WebRTC: se prueba solo.
 */
export function createRealtimeEventHandler(
  handlers: RealtimeVoiceHandlers,
  send: (event: Record<string, unknown>) => void,
  onMode: (mode: "speaking" | "listening") => void,
  sessionId: () => number = () => 0,
) {
  const userBubbles = new Map<string, number>();
  let pendingViews: CopilotTableView[] = [];
  const usage = { input: 0, output: 0 };

  async function runTool(call: FunctionCall): Promise<void> {
    let output: string;
    try {
      const args: unknown = JSON.parse(call.arguments || "{}");
      const res = await http<ToolResponse>("/copilot_voice_tool", {
        method: "POST",
        body: {
          session_id: sessionId(),
          name: call.name,
          arguments: args,
          context: handlers.context(),
        },
      });
      output = res.output;
      if (res.view) pendingViews.push(...parseViews([res.view]));
    } catch {
      output = JSON.stringify({
        success: false,
        da_dire: "The lookup failed. Say so plainly.",
      });
    }
    send({
      type: "conversation.item.create",
      item: { type: "function_call_output", call_id: call.call_id, output },
    });
  }

  async function handle(event: RealtimeEvent): Promise<void> {
    switch (event.type) {
      case "input_audio_buffer.committed":
        // La transcripción llega después (a veces tras la respuesta): se reserva su sitio.
        if (event.item_id)
          userBubbles.set(event.item_id, handlers.add("user", "…"));
        break;
      case "conversation.item.input_audio_transcription.completed": {
        const id = event.item_id ? userBubbles.get(event.item_id) : undefined;
        const text = (event.transcript ?? "").trim();
        if (id !== undefined) handlers.update(id, text || "…");
        break;
      }
      case "response.output_audio_transcript.done": {
        const views = pendingViews;
        pendingViews = [];
        handlers.add(
          "assistant",
          event.transcript ?? "",
          views.length ? views : undefined,
        );
        break;
      }
      case "output_audio_buffer.started":
        onMode("speaking");
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        onMode("listening");
        break;
      case "response.done": {
        usage.input += event.response?.usage?.input_tokens ?? 0;
        usage.output += event.response?.usage?.output_tokens ?? 0;
        const calls = (event.response?.output ?? []).filter(
          (o) => o.type === "function_call",
        );
        if (!calls.length) break;
        for (const call of calls) await runTool(call);
        send({ type: "response.create" });
        break;
      }
      case "error":
        console.warn("[copilot voice]", event.error?.type, event.error?.code);
        break;
    }
  }

  return { handle, usage };
}

export function useCopilotRealtimeVoice() {
  const state = ref<VoiceAgentState>("idle");
  const mode = ref<"speaking" | "listening" | null>(null);
  const errorMessage = ref<string | null>(null);

  let peer: RTCPeerConnection | null = null;
  let mic: MediaStream | null = null;
  let audio: HTMLAudioElement | null = null;
  let limit: ReturnType<typeof setTimeout> | undefined;
  let report: (() => void) | null = null;
  let sessionId = 0;

  /** El API cuelga la llamada; si esto se pierde, la corta su tarea al vencer el tiempo. */
  function hangup(id: number): void {
    void Promise.resolve(
      http("/copilot_voice_session", { method: "POST", body: { end: id } }),
    ).catch(() => undefined);
  }
  /** Cambia en cada arranque o parada: lo que quede en vuelo de una sesión anterior se descarta. */
  let generation = 0;

  function release(): void {
    generation++;
    clearTimeout(limit);
    report?.();
    report = null;
    if (sessionId) hangup(sessionId);
    sessionId = 0;
    peer?.close();
    peer = null;
    mic?.getTracks().forEach((t) => t.stop());
    mic = null;
    if (audio) audio.srcObject = null;
    audio = null;
    mode.value = null;
  }

  function stop(): void {
    release();
    state.value = "idle";
  }

  function fail(key: string): void {
    release();
    errorMessage.value = key;
    state.value = "error";
  }

  async function start(handlers: RealtimeVoiceHandlers): Promise<void> {
    release();
    const mine = generation;
    errorMessage.value = null;
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof RTCPeerConnection === "undefined"
    ) {
      fail("unsupported_browser");
      return;
    }
    state.value = "requesting_permission";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mine !== generation) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mic = stream;
    } catch {
      if (mine === generation) fail("mic_denied");
      return;
    }
    state.value = "connecting";
    try {
      const pc = new RTCPeerConnection();
      peer = pc;
      const player = new Audio();
      player.autoplay = true;
      audio = player;
      pc.ontrack = (e) => {
        player.srcObject = e.streams[0] ?? null;
      };
      mic.getTracks().forEach((t) => pc.addTrack(t, mic as MediaStream));

      const channel = pc.createDataChannel("oai-events");
      const events = createRealtimeEventHandler(
        handlers,
        (event) => {
          if (mine === generation && channel.readyState === "open")
            channel.send(JSON.stringify(event));
        },
        (m) => {
          mode.value = m;
        },
        () => sessionId,
      );
      channel.onopen = () => {
        if (mine !== generation) return;
        state.value = "connected";
        mode.value = "listening";
      };
      // Si cuelga el servidor (tope de tiempo, corte desde el panel) el botón no debe seguir "escuchando".
      channel.onclose = () => {
        if (mine === generation) stop();
      };
      // En serie: una herramienta lenta no debe desordenar las burbujas.
      let chain = Promise.resolve();
      channel.onmessage = (e) => {
        chain = chain
          .then(() =>
            mine === generation
              ? events.handle(JSON.parse(String(e.data)))
              : undefined,
          )
          .catch(() => undefined);
      };
      pc.onconnectionstatechange = () => {
        if (
          mine === generation &&
          (pc.connectionState === "failed" || pc.connectionState === "closed")
        ) {
          fail("failed");
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      // El API negocia la llamada con OpenAI: aquí no llega ninguna credencial y el API puede colgar.
      const session = await http<SessionResponse>("/copilot_voice_session", {
        method: "POST",
        body: { sdp: offer.sdp, context: handlers.context() },
      });
      if (mine !== generation) {
        hangup(session.session_id);
        return;
      }
      sessionId = session.session_id;
      await pc.setRemoteDescription({ type: "answer", sdp: session.sdp });

      const startedAt = Date.now();
      report = () =>
        // Medidas para comparar coste y uso entre modelos (fase 2); sin contenido de la conversación.
        console.info("[copilot voice]", session.model, {
          seconds: Math.round((Date.now() - startedAt) / 1000),
          tokens: { ...events.usage },
        });
      limit = setTimeout(stop, session.max_seconds * 1000);
    } catch (e) {
      if (mine === generation) fail(voiceErrorKey(e));
    }
  }

  async function toggle(handlers: RealtimeVoiceHandlers): Promise<void> {
    if (state.value === "idle" || state.value === "error")
      await start(handlers);
    else stop();
  }

  if (getCurrentInstance()) onBeforeUnmount(release);

  return { state, mode, errorMessage, toggle, stop };
}
