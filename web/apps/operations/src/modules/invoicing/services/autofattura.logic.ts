/** Lógica pura del diálogo de autofactura (TD17 / TD18 / TD28 de una factura de proveedor extranjero). */

export const TIPOS_OPERAZIONE = ["SERVIZI", "BENI"] as const;
export type TipoOperazione = (typeof TIPOS_OPERAZIONE)[number];

/** Vista previa de `GET api_invoice_einvoice_autofattura`. */
export interface AutofacturaPreview {
  habilitada: boolean;
  generada: boolean;
  tipo_documento: string;
  tipo_operazione: string;
  data_documento: string;
  data_iva?: string;
  aliquota: number;
  natura?: string;
  imponibile: number;
  imposta: number;
  numero_previsto: string | null;
  avvisi: string[];
  filename?: string | null;
  /** XML de la autofactura ya generada. */
  documento?: string | null;
  autofattura?: { id?: number; numero_completo?: string } | null;
}

/** Resultado de `POST`: la autofactura y, si entró, su envío en la cola. */
export interface AutofacturaResult {
  creada?: boolean;
  autofattura?: {
    id?: number;
    numero_completo?: string;
    tipo_documento?: string;
  };
  envio?: { disponible: boolean; mensaje?: string };
}

/** Qué puede hacer el usuario con esta vista previa. */
export type AutofacturaAction = "generate" | "download" | "disabled";

export function autofacturaAction(p: AutofacturaPreview): AutofacturaAction {
  if (p.generada) return "download";
  return p.habilitada ? "generate" : "disabled";
}

/** Con la autofactura ya generada el tipo de operación no se puede cambiar (el API devuelve la guardada). */
export function canChooseOperazione(p: AutofacturaPreview | null): boolean {
  return !!p && !p.generada;
}

export function isTipoOperazione(v: string): v is TipoOperazione {
  return (TIPOS_OPERAZIONE as readonly string[]).includes(v);
}

/** Aviso a mostrar tras generar, o null si todo fue bien (la autofactura se generó pero no entró en la cola de envíos). */
export function envioWarning(r: AutofacturaResult): string | null {
  if (r.envio && !r.envio.disponible) return r.envio.mensaje ?? "";
  return null;
}
