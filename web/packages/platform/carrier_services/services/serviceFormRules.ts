/**
 * Reglas del formulario de `fnt_serv` que el legado aplica en JavaScript (lst_gest_show, MostraBidirez, MostraKmFasce,
 * invia_fnt_serv, SrvAPIcliente) y los selectores de servicios enlazados (fnt_serv_varnt_ajax, fnt_serv_apiz_ajax,
 * fnt_serv_servizi). Lógica pura, sin Vue.
 */
import { TMWE_FORNITORE_ID, type ServiceRefType } from './serviceFields';
import type { CarrierService } from './supplierService.service';

export interface FormContext {
  /** El servicio es propio de TMWE (id_fornitore = 1). */
  own: boolean;
  /** Modo de zona actual: ZON, SUB, APIZ o APIP. */
  zoneMode: string;
}

/** ¿Se oculta el campo? (servicio propio y de proveedor muestran cosas distintas; bidirez solo con zonas SUB.) */
export function isFieldHidden(key: string, ctx: FormContext): boolean {
  if (ctx.own && (key === 'id_servizio' || key === 'manuale')) return true;
  if (!ctx.own && (key === 'livello' || key === 'lst_gest')) return true;
  if (key === 'bidirez') return ctx.zoneMode !== 'SUB';
  if (key === 'id_servizio_zone') return !(ctx.own && (ctx.zoneMode === 'APIZ' || ctx.zoneMode === 'APIP'));
  return false;
}

/** Los km de distancia no existen en zonas SUB. */
export function showsKm(zoneMode: string): boolean {
  return zoneMode !== 'SUB';
}

export interface RefItem {
  title: string;
  value: number;
}

const label = (s: CarrierService): string =>
  `${s.descr ?? ''} (ID ${s.id})${s.from_paese_iso ? ` · ${s.from_paese_iso}` : ''}`;

/**
 * Servicios elegibles según el tipo de enlace (los mismos filtros que los ajax del legado):
 *  - variant: servicios base (sin variante) del mismo proveedor;
 *  - zone: servicios de proveedor enlazados a este servicio propio con el mismo modo de zona (APIZ/APIP);
 *  - pickup / delivery: servicios del mismo proveedor marcados como de recogida / entrega (-1).
 * El valor 0 («no previsto») y, en recogida y entrega, -1 («es un servicio de recogida/entrega») los añade la pantalla.
 */
export function refCandidates(type: ServiceRefType, current: { id: number; id_fornitore: number; zoneMode: string }, all: CarrierService[]): CarrierService[] {
  const same = (s: CarrierService): boolean => Number(s.id_fornitore) === current.id_fornitore && s.id !== current.id;
  const list = all.filter((s) => {
    switch (type) {
      case 'variant':
        return same(s) && Number(s.variante_id_servizio ?? 0) === 0;
      case 'zone':
        return Number(s.id_fornitore) > TMWE_FORNITORE_ID && Number(s.id_servizio) === current.id && s.zone_subzone === current.zoneMode;
      case 'pickup':
        return same(s) && Number(s.id_servizio_presa) === -1;
      case 'delivery':
        return same(s) && Number(s.id_servizio_cons) === -1;
    }
  });
  return list.sort((a, b) => String(a.descr ?? '').localeCompare(String(b.descr ?? '')) || a.id - b.id);
}

export function refItems(type: ServiceRefType, current: { id: number; id_fornitore: number; zoneMode: string }, all: CarrierService[]): RefItem[] {
  return refCandidates(type, current, all).map((s) => ({ title: label(s), value: s.id }));
}

/**
 * Valores que el legado deja limpios al guardar, a partir del estado final del servicio:
 *  - bultos solos: sin límites de palé; palés solos: sin límites de bulto (invia_fnt_serv);
 *  - zonas SUB: sin km; el resto: sin bidireccional; km apagados: sin bandas ni opciones de km.
 */
export function cleanedValues(v: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const cl = ['max_h_cl', 'max_l1_cl', 'max_l2_cl', 'max_l_circ_cl', 'max_ps1_cl', 'max_ps_all_cl'];
  const plt = ['max_h_plt', 'max_l1_plt', 'max_l2_plt', 'max_l_circ_plt', 'max_ps1_plt', 'max_ps_all_plt'];
  const carriage = String(v.anche_bancali ?? 'N');
  if (carriage === 'N') plt.forEach((k) => (out[k] = 0));
  if (carriage === 'B') cl.forEach((k) => (out[k] = 0));

  const zone = String(v.zone_subzone ?? 'ZON');
  const noKm = (): void => {
    out.zone_dist_km = 'N';
    out.zone_km_fasce = '';
    out.zone_km_daqui = '';
    out.zone_km_moltipl = 'N';
    out.zone_km_duplica = 'N';
  };
  if (zone === 'SUB') noKm();
  else {
    out.bidirez = 'N';
    if (String(v.zone_dist_km ?? 'N') !== 'S') noKm();
  }
  return out;
}
