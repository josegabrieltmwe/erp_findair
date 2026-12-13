import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.fn();
vi.mock("@shared/anagrafiche/services/http", () => ({
  http: (...a: unknown[]) => http(...a),
}));

import { emailTemplatesService, legacyLocale } from "./emailTemplates.service";

const apiRow = {
  id: "7",
  type_code: "TRKc",
  partner_id: "1",
  channel: "email",
  locale: "zh-Hans",
  variant: "",
  subject: "签收通知",
  body_html: "<p>!#LDV#!</p>",
  sender_name: "booking@tmwe.it",
  description: "Entrega",
  engine: "tokens",
  status: "active",
  version: "3",
  can_write: 0,
};

beforeEach(() => http.mockReset());

describe("emailTemplatesService (motor moderno)", () => {
  it("lista contra api_message_templates_web y traduce los campos", async () => {
    http.mockResolvedValueOnce({ success: true, data: [apiRow] });
    const rows = await emailTemplatesService.list({
      tipo: "TRKc",
      lingua: "zh-Hans",
    });

    expect(http).toHaveBeenCalledWith(
      "/api_message_templates_web",
      expect.objectContaining({
        query: expect.objectContaining({
          type_code: "TRKc",
          locale: "zh-Hans",
          limit: 200,
          page: 1,
        }),
      }),
    );
    expect(rows[0]).toMatchObject({
      id: 7,
      tipo: "TRKc",
      id_anagrafica: 1,
      lingua: "zh-Hans",
      oggetto: "签收通知",
      html: "<p>!#LDV#!</p>",
      mittente_msg: "booking@tmwe.it",
      status: "active",
      version: 3,
      can_write: false,
    });
  });

  it("al crear envía los nombres del API y el dueño solo si no es la base", async () => {
    http.mockResolvedValue({ success: true, data: apiRow });
    await emailTemplatesService.create({
      tipo: "SOLL",
      lingua: "es",
      oggetto: "Asunto",
      html: "<p>x</p>",
      id_anagrafica: 6264,
    });
    const body = http.mock.calls[0][1].body;
    expect(body).toMatchObject({
      type_code: "SOLL",
      locale: "es",
      subject: "Asunto",
      body_html: "<p>x</p>",
      partner_id: 6264,
    });
    expect(body).not.toHaveProperty("status");
    expect(body).not.toHaveProperty("id_anagrafica");

    await emailTemplatesService.create({
      tipo: "SOLL",
      lingua: "es",
      id_anagrafica: 1,
    });
    expect(http.mock.calls[1][1].body).not.toHaveProperty("partner_id");
  });

  it("al editar manda la versión esperada y solo lo que cambia", async () => {
    http.mockResolvedValue({ success: true, data: apiRow });
    await emailTemplatesService.update(7, { oggetto: "Nuevo" }, 3);
    expect(http).toHaveBeenCalledWith("/api_message_templates_web", {
      method: "PUT",
      body: { subject: "Nuevo", id: 7, expected_version: 3 },
    });
  });

  it("publicar, archivar y restaurar usan las acciones del API", async () => {
    http.mockResolvedValue({ success: true, data: apiRow });
    await emailTemplatesService.publish(7);
    await emailTemplatesService.archive(7);
    await emailTemplatesService.restore(7, 2);
    expect(http.mock.calls.map((c) => c[1].body)).toEqual([
      { action: "publish", id: 7 },
      { action: "archive", id: 7 },
      { action: "restore", id: 7, version: 2 },
    ]);
  });

  it("un error del API al publicar se propaga", async () => {
    http.mockResolvedValue({
      success: false,
      error: "La operación no se pudo completar",
    });
    await expect(emailTemplatesService.publish(7)).rejects.toThrow(
      "La operación no se pudo completar",
    );
  });

  it("el asistente recibe el código de tres letras del legado", async () => {
    http.mockResolvedValue({
      success: true,
      data: { success: true, action: "translate", html: "" },
    });
    await emailTemplatesService.assist({
      action: "translate",
      lingua: "it",
      target_lingua: "zh-Hans",
    });
    expect(http.mock.calls[0][1].body).toMatchObject({
      lingua: "ITA",
      target_lingua: "CNS",
      async: true,
    });
    expect(legacyLocale("de")).toBe("TED");
  });
});
