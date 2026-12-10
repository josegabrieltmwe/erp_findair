/** Estado del modal «Enviar etiqueta al remitente»: vista previa, edición, envío en segundo plano y resultado. */
import { computed, ref } from "vue";
import { ldvMittenteService } from "./ldvMittente.service";
import {
  LdvJobError,
  buildPayload,
  canSend,
  includedRows,
  normalizeEmails,
  rowsFromPreview,
  runLdvJob,
  type LdvContact,
  type LdvRow,
  type LdvSendResult,
} from "./ldvMittente.logic";

export type LdvPhase = "loading" | "edit" | "sending" | "done" | "error";

export function useLdvMittenteSend(
  sleep: (ms: number) => Promise<void> = (ms) =>
    new Promise((r) => setTimeout(r, ms)),
) {
  const phase = ref<LdvPhase>("loading");
  const rows = ref<LdvRow[]>([]);
  const contacts = ref<Record<string, LdvContact[]>>({});
  const cc = ref<string[]>([]);
  const confirmed = ref(false);
  const progress = ref({ done: 0, total: 0 });
  const jobId = ref(0);
  const result = ref<LdvSendResult | null>(null);
  const errorKind = ref<
    "preview" | "failed" | "not_found" | "lost" | "send" | ""
  >("");

  const included = computed(() => includedRows(rows.value));
  const excluded = computed(() => rows.value.filter((r) => !r.ready));
  const sendable = computed(() =>
    canSend(rows.value, cc.value, confirmed.value),
  );
  const allContacts = computed(() => {
    const seen = new Map<string, LdvContact>();
    for (const list of Object.values(contacts.value))
      for (const c of list)
        if (!seen.has(c.email.toLowerCase()))
          seen.set(c.email.toLowerCase(), c);
    return [...seen.values()];
  });

  function contactsOf(idCliente: number): LdvContact[] {
    return contacts.value[String(idCliente)] ?? [];
  }

  function setTo(id: number, to: string[]): void {
    const r = rows.value.find((x) => x.id === id);
    if (r) r.to = normalizeEmails(to);
  }

  /** Añade un contacto como destinatario de una fila, o de todas las listas del mismo cliente. */
  function addRecipient(
    email: string,
    target: { id: number } | { idCliente: number },
  ): void {
    for (const r of rows.value) {
      if (!r.ready) continue;
      const hit =
        "id" in target ? r.id === target.id : r.idCliente === target.idCliente;
      if (hit) r.to = normalizeEmails([...r.to, email]);
    }
  }

  function addCc(email: string): void {
    cc.value = normalizeEmails([...cc.value, email]);
  }

  function setCc(list: string[]): void {
    cc.value = normalizeEmails(list);
  }

  async function open(ids: number[]): Promise<void> {
    phase.value = "loading";
    result.value = null;
    confirmed.value = false;
    cc.value = [];
    jobId.value = 0;
    errorKind.value = "";
    try {
      const p = await ldvMittenteService.preview(ids);
      rows.value = rowsFromPreview(p.items);
      contacts.value = p.contacts;
      phase.value = "edit";
    } catch {
      errorKind.value = "preview";
      phase.value = "error";
    }
  }

  /** Envía (o, con `attach`, retoma el seguimiento del trabajo ya encolado). */
  async function send(attach = 0): Promise<void> {
    if (attach <= 0 && !sendable.value) return;
    const payload = buildPayload(rows.value, cc.value);
    phase.value = "sending";
    progress.value = { done: 0, total: payload.items.length };
    try {
      result.value = await runLdvJob(
        {
          enqueue: () => ldvMittenteService.enqueue(payload.items, payload.cc),
          status: (id) => ldvMittenteService.jobStatus(id),
          sleep,
          onJob: (id) => (jobId.value = id),
          onProgress: (done, total) => (progress.value = { done, total }),
        },
        attach,
      );
      phase.value = "done";
    } catch (e) {
      if (e instanceof LdvJobError) {
        jobId.value = e.jobId || jobId.value;
        errorKind.value = e.kind === "not_queued" ? "send" : e.kind;
      } else errorKind.value = "send";
      phase.value = "error";
    }
  }

  /** Tras un error de sondeo conserva la vista previa y permite volver a consultar el mismo trabajo. */
  function retryPolling(): Promise<void> {
    return send(jobId.value);
  }

  function backToEdit(): void {
    phase.value = rows.value.length ? "edit" : "loading";
  }

  return {
    phase,
    rows,
    contacts,
    cc,
    confirmed,
    progress,
    jobId,
    result,
    errorKind,
    included,
    excluded,
    sendable,
    allContacts,
    contactsOf,
    setTo,
    addRecipient,
    addCc,
    setCc,
    open,
    send,
    retryPolling,
    backToEdit,
  };
}
