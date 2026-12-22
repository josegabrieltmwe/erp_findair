import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const httpMock = vi.fn();
vi.mock("@shared/anagrafiche/services/http", () => ({
  http: (...args: unknown[]) => httpMock(...args),
}));

const extractShipmentMock = vi.fn();
const extractPerFileMock = vi.fn();
const { FakeAiExtractError } = vi.hoisted(() => ({
  FakeAiExtractError: class extends Error {
    constructor(
      message: string,
      public readonly kind: string,
    ) {
      super(message);
      this.name = "AiExtractError";
    }
  },
}));
vi.mock("@shared/ai-extract/aiExtract.service", () => ({
  extractShipment: (...args: unknown[]) => extractShipmentMock(...args),
  extractPerFile: (...args: unknown[]) => extractPerFileMock(...args),
  AiExtractError: FakeAiExtractError,
}));

const fileToBase64Mock = vi.fn();
vi.mock("@tmwe/shared-frontend/files/fileToBase64", () => ({
  fileToBase64: (...args: unknown[]) => fileToBase64Mock(...args),
}));

import {
  ACCEPTED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  MAX_TOTAL_ATTACHMENT_BYTES,
  useChatStore,
} from "./chat.store";

function fakeFile(name: string, type: string, size: number): File {
  const file = new File([new Uint8Array(1)], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

describe("adjuntos del Copilot (AI Extract)", () => {
  beforeEach(() => {
    httpMock.mockReset();
    extractShipmentMock.mockReset();
    extractPerFileMock.mockReset();
    fileToBase64Mock.mockReset();
    setActivePinia(createPinia());
  });

  it("rechaza un fichero demasiado grande sin leerlo", async () => {
    const store = useChatStore();
    const result = await store.attachFile(
      fakeFile("grande.pdf", "application/pdf", MAX_ATTACHMENT_BYTES + 1),
    );
    expect(result).toBe("too_large");
    expect(store.pendingAttachments).toEqual([]);
    expect(fileToBase64Mock).not.toHaveBeenCalled();
  });

  it("rechaza un tipo no soportado sin leerlo", async () => {
    const store = useChatStore();
    const result = await store.attachFile(
      fakeFile("diseno.dwg", "application/acad", 1000),
    );
    expect(result).toBe("unsupported_type");
    expect(fileToBase64Mock).not.toHaveBeenCalled();
  });

  it("acepta Word, Excel, OpenDocument, CSV y XML", async () => {
    fileToBase64Mock.mockResolvedValue("QQ==");
    const store = useChatStore();
    for (const mime of [
      "application/msword",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "text/csv",
      "text/xml",
      "application/xml",
      "application/vnd.oasis.opendocument.text",
      "application/vnd.oasis.opendocument.spreadsheet",
      "application/vnd.oasis.opendocument.presentation",
    ]) {
      expect(
        await store.attachFile(fakeFile(`f-${mime}`, mime, 100)),
      ).toBeNull();
    }
  });

  it("acepta cualquiera de los tipos declarados", async () => {
    fileToBase64Mock.mockResolvedValue("QQ==");
    const store = useChatStore();
    for (const mime of ACCEPTED_ATTACHMENT_MIME_TYPES) {
      const result = await store.attachFile(fakeFile(`f-${mime}`, mime, 100));
      expect(result).toBeNull();
      expect(store.pendingAttachments.at(-1)?.mimeType).toBe(mime);
      store.clearAttachments();
    }
  });

  it("guarda el adjunto pendiente leído (nombre, mime, base64, tamaño)", async () => {
    fileToBase64Mock.mockResolvedValueOnce("QQ==");
    const store = useChatStore();
    const result = await store.attachFile(
      fakeFile("f.pdf", "application/pdf", 100),
    );
    expect(result).toBeNull();
    expect(store.pendingAttachments).toEqual([
      {
        filename: "f.pdf",
        mimeType: "application/pdf",
        base64: "QQ==",
        sizeBytes: 100,
      },
    ]);
  });

  it("clearAttachments limpia los adjuntos pendientes", async () => {
    fileToBase64Mock.mockResolvedValueOnce("QQ==");
    const store = useChatStore();
    await store.attachFile(fakeFile("f.pdf", "application/pdf", 100));
    expect(store.pendingAttachments).toHaveLength(1);
    store.clearAttachments();
    expect(store.pendingAttachments).toEqual([]);
  });

  it("sendWithAttachment: extrae, resume y manda el resumen como mensaje de copilot_chat", async () => {
    fileToBase64Mock.mockResolvedValueOnce("QQ==");
    extractShipmentMock.mockResolvedValueOnce({
      extracted: { destination: { city: "Milano" } },
      warnings: [],
      missingFields: [],
    });
    httpMock.mockResolvedValueOnce({
      answer: "Preparado.",
      actions: [],
      proposals: [],
      provider: "openai",
      tools_used: [],
    });

    const store = useChatStore();
    await store.attachFile(fakeFile("factura.pdf", "application/pdf", 100));
    await store.sendWithAttachment("aquí va esto");

    expect(store.pendingAttachments).toEqual([]);
    const userBubble = store.bubbles[0];
    expect(userBubble.text).toBe("aquí va esto");
    expect(userBubble.attachments).toEqual([
      { filename: "factura.pdf", mimeType: "application/pdf" },
    ]);

    const [, httpOptions] = httpMock.mock.calls[0];
    expect(httpOptions.body.message).toContain("aquí va esto");
    expect(httpOptions.body.message).toContain("- destination.city: Milano");

    const [extractArgs] = extractShipmentMock.mock.calls[0];
    expect(extractArgs.file).toEqual({
      content: "QQ==",
      mimeType: "application/pdf",
      filename: "factura.pdf",
    });

    expect(store.bubbles.at(-1)?.text).toBe("Preparado.");
    expect(store.sending).toBe(false);
  });

  it("sendWithAttachment sin leyenda: la burbuja del usuario queda vacía pero el adjunto se ve en el chip", async () => {
    fileToBase64Mock.mockResolvedValueOnce("QQ==");
    extractShipmentMock.mockResolvedValueOnce({
      extracted: { x: "y" },
      warnings: [],
      missingFields: [],
    });
    httpMock.mockResolvedValueOnce({
      answer: "ok",
      actions: [],
      proposals: [],
      provider: "x",
      tools_used: [],
    });

    const store = useChatStore();
    await store.attachFile(fakeFile("f.png", "image/png", 100));
    await store.sendWithAttachment("");

    expect(store.bubbles[0].text).toBe("");
    expect(store.bubbles[0].attachments?.[0]?.filename).toBe("f.png");
    expect(httpMock.mock.calls[0][1].body.message).toContain("- x: y");
  });

  it("si la extracción falla (presupuesto agotado), la burbuja queda en error y no se llama a copilot_chat", async () => {
    fileToBase64Mock.mockResolvedValueOnce("QQ==");
    extractShipmentMock.mockRejectedValueOnce(
      new FakeAiExtractError("sin presupuesto", "budget_exhausted"),
    );

    const store = useChatStore();
    await store.attachFile(fakeFile("f.pdf", "application/pdf", 100));
    await store.sendWithAttachment("");

    expect(httpMock).not.toHaveBeenCalled();
    const bubble = store.bubbles.at(-1)!;
    expect(bubble.error).toBe(true);
    expect(bubble.errorKey).toBe("copilot.errors.ai_budget");
    expect(store.pendingAttachments[0]?.filename).toBe("f.pdf");
    expect(store.sending).toBe(false);
  });

  it("si falla el chat tras leer el documento, el adjunto vuelve al composer", async () => {
    fileToBase64Mock.mockResolvedValueOnce("QQ==");
    extractShipmentMock.mockResolvedValueOnce({
      extracted: { x: "y" },
      warnings: [],
      missingFields: [],
    });
    httpMock.mockRejectedValueOnce(new Error("caído"));

    const store = useChatStore();
    await store.attachFile(fakeFile("f.pdf", "application/pdf", 100));
    await store.sendWithAttachment("x".repeat(3000));

    expect(httpMock.mock.calls[0][1].body.message.length).toBeLessThanOrEqual(
      4000,
    );
    expect(store.pendingAttachments[0]?.filename).toBe("f.pdf");
  });

  it("sin adjunto pendiente, sendWithAttachment no hace nada", async () => {
    const store = useChatStore();
    await store.sendWithAttachment("hola");
    expect(httpMock).not.toHaveBeenCalled();
    expect(extractShipmentMock).not.toHaveBeenCalled();
    expect(store.bubbles).toHaveLength(0);
  });

  describe("varios adjuntos de una misma expedición", () => {
    const okResult = {
      extracted: { destination: { city: "Dubai" } },
      warnings: [],
      missingFields: [],
    };
    const chatAnswer = {
      answer: "ok",
      actions: [],
      proposals: [],
      provider: "x",
      tools_used: [],
    };

    it("acumula ficheros, ignora el repetido y permite quitar uno", async () => {
      fileToBase64Mock.mockResolvedValue("QQ==");
      const store = useChatStore();
      await store.attachFile(fakeFile("a.pdf", "application/pdf", 100));
      await store.attachFile(fakeFile("b.pdf", "application/pdf", 200));
      expect(
        await store.attachFile(fakeFile("a.pdf", "application/pdf", 100)),
      ).toBeNull();
      expect(store.pendingAttachments.map((a) => a.filename)).toEqual([
        "a.pdf",
        "b.pdf",
      ]);
      store.removeAttachment(0);
      expect(store.pendingAttachments.map((a) => a.filename)).toEqual([
        "b.pdf",
      ]);
    });

    it("rechaza el fichero número 11 y el que supera el total", async () => {
      fileToBase64Mock.mockResolvedValue("QQ==");
      const store = useChatStore();
      for (let i = 0; i < MAX_ATTACHMENTS; i++) {
        expect(
          await store.attachFile(fakeFile(`f${i}.pdf`, "application/pdf", 10)),
        ).toBeNull();
      }
      expect(
        await store.attachFile(fakeFile("extra.pdf", "application/pdf", 10)),
      ).toBe("too_many");

      const big = useChatStore();
      big.reset();
      await big.attachFile(
        fakeFile("g1.pdf", "application/pdf", MAX_ATTACHMENT_BYTES),
      );
      await big.attachFile(
        fakeFile("g2.pdf", "application/pdf", MAX_ATTACHMENT_BYTES),
      );
      expect(
        await big.attachFile(
          fakeFile(
            "g3.pdf",
            "application/pdf",
            MAX_TOTAL_ATTACHMENT_BYTES - 2 * MAX_ATTACHMENT_BYTES + 1,
          ),
        ),
      ).toBe("total_too_large");
    });

    it("con 2 o más ficheros manda files[] con grouping single y resume los nombres", async () => {
      fileToBase64Mock.mockResolvedValue("QQ==");
      extractShipmentMock.mockResolvedValueOnce({
        ...okResult,
        filesUsed: 2,
        filesTotal: 2,
      });
      httpMock.mockResolvedValueOnce(chatAnswer);

      const store = useChatStore();
      await store.attachFile(fakeFile("factura.pdf", "application/pdf", 100));
      await store.attachFile(fakeFile("pl.pdf", "application/pdf", 100));
      await store.sendWithAttachment("");

      const [args] = extractShipmentMock.mock.calls[0];
      expect(args.grouping).toBe("single");
      expect(args.file).toBeUndefined();
      expect(args.files.map((f: { filename: string }) => f.filename)).toEqual([
        "factura.pdf",
        "pl.pdf",
      ]);
      expect(store.bubbles[0].attachments).toHaveLength(2);
      const message = httpMock.mock.calls[0][1].body.message;
      expect(message).toContain(
        "2 documentos de una misma expedición (factura.pdf, pl.pdf)",
      );
      expect(store.pendingAttachments).toEqual([]);
    });

    it("con un solo fichero sigue mandando file, sin grouping", async () => {
      fileToBase64Mock.mockResolvedValue("QQ==");
      extractShipmentMock.mockResolvedValueOnce(okResult);
      httpMock.mockResolvedValueOnce(chatAnswer);

      const store = useChatStore();
      await store.attachFile(fakeFile("solo.pdf", "application/pdf", 100));
      await store.sendWithAttachment("");

      const [args] = extractShipmentMock.mock.calls[0];
      expect(args.files).toBeUndefined();
      expect(args.grouping).toBeUndefined();
      expect(args.file.filename).toBe("solo.pdf");
    });

    it("si falla la extracción, todos los ficheros vuelven al composer", async () => {
      fileToBase64Mock.mockResolvedValue("QQ==");
      extractShipmentMock.mockRejectedValueOnce(
        new FakeAiExtractError("caído", "failed"),
      );

      const store = useChatStore();
      await store.attachFile(fakeFile("a.pdf", "application/pdf", 100));
      await store.attachFile(fakeFile("b.pdf", "application/pdf", 100));
      await store.sendWithAttachment("");

      expect(store.pendingAttachments.map((a) => a.filename)).toEqual([
        "a.pdf",
        "b.pdf",
      ]);
    });
  });
  describe("una expedición por fichero (per_file)", () => {
    const outcome = (index: number, filename: string, city: string) => ({
      index,
      filename,
      result: {
        extracted: { destination: { city } },
        warnings: [],
        missingFields: [],
      },
    });
    const chatAnswer = {
      answer: "ok",
      actions: [],
      proposals: [],
      provider: "x",
      tools_used: [],
    };

    async function attachTwo(store: ReturnType<typeof useChatStore>) {
      fileToBase64Mock.mockResolvedValue("QQ==");
      await store.attachFile(fakeFile("a.pdf", "application/pdf", 100));
      await store.attachFile(fakeFile("b.pdf", "application/pdf", 100));
    }

    it("por defecto es una sola expedición y setGrouping lo cambia", () => {
      const store = useChatStore();
      expect(store.pendingGrouping).toBe("single");
      store.setGrouping("per_file");
      expect(store.pendingGrouping).toBe("per_file");
      store.clearAttachments();
      expect(store.pendingGrouping).toBe("single");
    });

    it("con per_file extrae cada fichero, deja una tarjeta por fichero y NO llama al Copilot", async () => {
      extractPerFileMock.mockResolvedValueOnce([
        outcome(0, "a.pdf", "Dubai"),
        { index: 1, filename: "b.pdf", error: "PDF ilegible" },
      ]);
      const store = useChatStore();
      await attachTwo(store);
      store.setGrouping("per_file");
      await store.sendWithAttachment("");

      expect(extractShipmentMock).not.toHaveBeenCalled();
      expect(httpMock).not.toHaveBeenCalled();
      const [args] = extractPerFileMock.mock.calls[0];
      expect(args.files.map((f: { filename: string }) => f.filename)).toEqual([
        "a.pdf",
        "b.pdf",
      ]);
      const bubble = store.bubbles.at(-1)!;
      expect(bubble.pending).toBe(false);
      expect(bubble.batch).toHaveLength(2);
      expect(bubble.batch![0].result).toBeDefined();
      expect(bubble.batch![1]).toMatchObject({
        error: "PDF ilegible",
        mimeType: "application/pdf",
      });
      expect(store.pendingAttachments).toEqual([]);
      expect(store.pendingGrouping).toBe("single");
      expect(store.sending).toBe(false);
    });

    it("prepareFromBatch manda al Copilot solo los datos de esa tarjeta y la marca como preparada", async () => {
      extractPerFileMock.mockResolvedValueOnce([
        outcome(0, "a.pdf", "Dubai"),
        outcome(1, "b.pdf", "Roma"),
      ]);
      httpMock.mockResolvedValueOnce(chatAnswer);
      const store = useChatStore();
      await attachTwo(store);
      store.setGrouping("per_file");
      await store.sendWithAttachment("para el cliente X");
      const batchBubble = store.bubbles.at(-1)!;

      await store.prepareFromBatch(batchBubble.id, 1);

      const message = httpMock.mock.calls[0][1].body.message;
      expect(message).toContain("para el cliente X");
      expect(message).toContain("(b.pdf)");
      expect(message).toContain("- destination.city: Roma");
      expect(message).not.toContain("Dubai");
      expect(batchBubble.batch![1].prepared).toBe(true);
      expect(batchBubble.batch![0].prepared).toBeFalsy();
      const user = store.bubbles.at(-2)!;
      expect(user.attachments).toEqual([
        { filename: "b.pdf", mimeType: "application/pdf" },
      ]);
      expect(store.bubbles.at(-1)?.text).toBe("ok");
    });

    it("una tarjeta preparada o fallida no se vuelve a mandar", async () => {
      extractPerFileMock.mockResolvedValueOnce([
        outcome(0, "a.pdf", "Dubai"),
        { index: 1, filename: "b.pdf", error: "x" },
      ]);
      httpMock.mockResolvedValue(chatAnswer);
      const store = useChatStore();
      await attachTwo(store);
      store.setGrouping("per_file");
      await store.sendWithAttachment("");
      const id = store.bubbles.at(-1)!.id;

      await store.prepareFromBatch(id, 1);
      expect(httpMock).not.toHaveBeenCalled();
      await store.prepareFromBatch(id, 0);
      await store.prepareFromBatch(id, 0);
      expect(httpMock).toHaveBeenCalledTimes(1);
    });

    it("si falla el chat al preparar una tarjeta, queda disponible otra vez", async () => {
      extractPerFileMock.mockResolvedValueOnce([
        outcome(0, "a.pdf", "Dubai"),
        outcome(1, "b.pdf", "Roma"),
      ]);
      httpMock.mockRejectedValueOnce(new Error("caído"));
      const store = useChatStore();
      await attachTwo(store);
      store.setGrouping("per_file");
      await store.sendWithAttachment("");
      const batchBubble = store.bubbles.at(-1)!;

      await store.prepareFromBatch(batchBubble.id, 0);

      expect(store.bubbles.at(-1)?.error).toBe(true);
      expect(batchBubble.batch![0].prepared).toBe(false);
    });

    it("si la extracción por fichero falla, la burbuja queda en error y los ficheros vuelven al composer", async () => {
      extractPerFileMock.mockRejectedValueOnce(
        new FakeAiExtractError("caído", "unavailable"),
      );
      const store = useChatStore();
      await attachTwo(store);
      store.setGrouping("per_file");
      await store.sendWithAttachment("");

      expect(store.bubbles.at(-1)?.error).toBe(true);
      expect(store.bubbles.at(-1)?.batch).toBeUndefined();
      expect(store.pendingAttachments.map((a) => a.filename)).toEqual([
        "a.pdf",
        "b.pdf",
      ]);
      expect(store.pendingGrouping).toBe("per_file");
    });

    it("con un solo fichero per_file se ignora: es la extracción de siempre", async () => {
      fileToBase64Mock.mockResolvedValue("QQ==");
      extractShipmentMock.mockResolvedValueOnce({
        extracted: { destination: { city: "Dubai" } },
        warnings: [],
        missingFields: [],
      });
      httpMock.mockResolvedValueOnce(chatAnswer);
      const store = useChatStore();
      await store.attachFile(fakeFile("solo.pdf", "application/pdf", 100));
      store.setGrouping("per_file");
      await store.sendWithAttachment("");

      expect(extractPerFileMock).not.toHaveBeenCalled();
      expect(extractShipmentMock).toHaveBeenCalledTimes(1);
    });
  });
});
