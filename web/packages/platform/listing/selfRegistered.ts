/** Marca «SR»: la expedición es de un cliente que se autoregistró. El API la envía solo a personal y partners. */
export interface SelfRegistrationMark {
  /** Fecha del alta (`YYYY-MM-DD HH:MM:SS`). */
  since: string;
  /** Datos de la ficha que faltan para facturarle (códigos de `self_registration.billing.codes`). */
  billing_missing: string[];
}
