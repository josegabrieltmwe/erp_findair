import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.fn();
vi.mock("@shared/anagrafiche/services/http", () => ({
  http: (...a: unknown[]) => http(...a),
}));

import {
  createRealtimeEventHandler,
  voiceErrorKey,
} from "./useCopilotRealtimeVoice";

function setup() {
  const bubbles: Array<{ role: string; text: string; views?: unknown }> = [];
  const sent: Array<Record<string, unknown>> = [];
  const handler = createRealtimeEventHandler(
    {
      context: () => ({ locale: "es" }),
      add: (role, text, views) => bubbles.push({ role, text, views }) - 1,
      update: (id, text) => (bubbles[id].text = text),
    },
    (e) => sent.push(e),
    () => undefined,
  );
  return { bubbles, sent, handler };
}

describe("eventos de la voz Realtime", () => {
  beforeEach(() => {
    http.mockReset();
  });

  it("mantiene la frase del usuario antes de la respuesta aunque se transcriba después", async () => {
    const { bubbles, handler } = setup();
    await handler.handle({
      type: "input_audio_buffer.committed",
      item_id: "a",
    });
    await handler.handle({
      type: "response.output_audio_transcript.done",
      transcript: "Ciao",
    });
    await handler.handle({
      type: "conversation.item.input_audio_transcription.completed",
      item_id: "a",
      transcript: "Buongiorno ",
    });
    expect(bubbles.map((b) => [b.role, b.text])).toEqual([
      ["user", "Buongiorno"],
      ["assistant", "Ciao"],
    ]);
  });

  it("ejecuta las herramientas en el API, devuelve el resultado y pide una sola respuesta", async () => {
    http.mockResolvedValue({
      output: "<tool_data>ok</tool_data>",
      view: { type: "table", columns: ["id"], rows: [{ id: 1 }] },
    });
    const { bubbles, sent, handler } = setup();
    await handler.handle({
      type: "response.done",
      response: {
        output: [
          {
            type: "function_call",
            name: "listShipments",
            call_id: "c1",
            arguments: '{"period":"today"}',
          },
          {
            type: "function_call",
            name: "countShipments",
            call_id: "c2",
            arguments: "{}",
          },
        ],
        usage: { input_tokens: 10, output_tokens: 5 },
      },
    });
    expect(http).toHaveBeenCalledWith("/copilot_voice_tool", {
      method: "POST",
      body: {
        session_id: 0,
        name: "listShipments",
        arguments: { period: "today" },
        context: { locale: "es" },
      },
    });
    expect(sent.map((e) => e.type)).toEqual([
      "conversation.item.create",
      "conversation.item.create",
      "response.create",
    ]);
    expect(handler.usage).toEqual({ input: 10, output: 5 });

    await handler.handle({
      type: "response.output_audio_transcript.done",
      transcript: "Aquí están",
    });
    expect(bubbles[0].views).toHaveLength(2);
  });

  it("distingue los límites de un fallo", () => {
    expect(
      voiceErrorKey({ details: { error_code: "AI_VOICE_USER_QUOTA" } }),
    ).toBe("user_quota");
    expect(
      voiceErrorKey({ details: { error_code: "AI_VOICE_MONTHLY_QUOTA" } }),
    ).toBe("quota");
    expect(voiceErrorKey(new Error("x"))).toBe("failed");
  });

  it("si la herramienta falla, el modelo recibe el fallo y no un silencio", async () => {
    http.mockRejectedValue(new Error("403"));
    const { sent, handler } = setup();
    await handler.handle({
      type: "response.done",
      response: {
        output: [
          { type: "function_call", name: "x", call_id: "c", arguments: "{}" },
        ],
      },
    });
    expect(JSON.stringify(sent[0])).toContain("lookup failed");
    expect(sent[1]).toEqual({ type: "response.create" });
  });
});
