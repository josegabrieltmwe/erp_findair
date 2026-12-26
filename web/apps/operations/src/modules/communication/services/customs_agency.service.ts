import { createHttpClient } from "@tmwe/shared-frontend/http";

/**
 * Tarea de la agencia de aduanas (la pantalla a la que lleva el enlace firmado del correo). No hay usuario: la sesión la abrió
 * el enlace (`bootstrapOtp`, tipo `customs_thread`) y el BFF pone `id` y `otp` desde su concesión. Backend: `GET|POST
 * /api_customs_agency` y `GET|POST /api_customs_agency_file`.
 */

export interface CustomsMessage {
  id: number;
  from: "agent" | "client";
  body: string;
  sent_at: string;
}

export interface CustomsTask {
  shipment_id: number;
  quale: "E" | "I";
  date: string;
  parcels: Array<{
    n: number;
    l: number;
    w: number;
    h: number;
    weight: number;
  }>;
  freight: {
    colli: number;
    from_airport: string;
    to_airport: string;
    goods: string;
    service_cost: number;
    custom_value: number;
    currency: string;
    duty: string;
  };
  description: string;
  files: Array<{ id: number; label: string }>;
  thread: { resolved: boolean; messages: CustomsMessage[] };
  upload: { max_bytes: number; extensions: string[] };
}

export interface CustomsEnvelope<T> {
  success: boolean;
  found?: boolean;
  data?: T;
}

const http = createHttpClient({
  basePath: () =>
    (typeof window !== "undefined" && window.__TMWE_OPERATIONS__?.basePath) ||
    "/bff/v1",
  loginUrl: "/erp/",
});

function basePath(): string {
  return (
    (typeof window !== "undefined" && window.__TMWE_OPERATIONS__?.basePath) ||
    "/bff/v1"
  );
}

export const customsAgencyLinks = {
  /** Descarga de un fichero de la tarea (con la cookie de la sesión de OTP). */
  file: (id: number): string =>
    `${basePath()}/api_customs_agency_file?f=${encodeURIComponent(String(id))}`,
};

export const customsAgencyService = {
  get(): Promise<CustomsEnvelope<CustomsTask>> {
    return http<CustomsEnvelope<CustomsTask>>("/api_customs_agency");
  },

  /** Cambia el estado del despacho y/o hace una pregunta; devuelve la tarea ya actualizada. */
  update(body: { sdoganam?: "S" | "N"; crm_txt?: string }): Promise<{
    success: boolean;
    changed: boolean;
    question: boolean;
    data?: CustomsTask;
  }> {
    return http("/api_customs_agency", { method: "POST", body });
  },

  upload(
    file: File,
    label: string,
  ): Promise<{ success: boolean; name?: string }> {
    const body = new FormData();
    body.append("file", file, file.name);
    body.append("label", label);
    return http("/api_customs_agency_file", { method: "POST", body });
  },
};
