/**
 * Campos de `servizi_fornitori` que edita el formulario del legado (`fnt_serv`) y que la pantalla básica no cubre.
 * Es el espejo en el front de `Supplier_Service_Fields` (API). Las etiquetas salen de `carrier_services.fld.<campo>`.
 *
 * Documentación: docs/03-diseno/paridad_servizi_fornitori/REGLAS_Y_CATALOGO.md (repo del API).
 */

export type ServiceFieldKind = 'switch' | 'select' | 'tri' | 'int' | 'float' | 'text' | 'group' | 'ref';

/** Campos que apuntan a otro servicio: variante, zonas/precios por API, recogida y entrega. */
export type ServiceRefType = 'variant' | 'zone' | 'pickup' | 'delivery';

export type ServiceFieldGroup =
  | 'identification'
  | 'pricing'
  | 'limits'
  | 'max_dimensions'
  | 'goods'
  | 'country_supplements'
  | 'texts';

export interface ServiceFieldDef {
  key: string;
  kind: ServiceFieldKind;
  group: ServiceFieldGroup;
  /** Valores de un `select` (la etiqueta sale de `carrier_services.opt.<campo>.<valor>`). */
  options?: string[];
  /** Solo para kind 'ref': qué servicios se ofrecen en el selector. */
  refType?: ServiceRefType;
  /** Cambia el precio o la disponibilidad del servicio: se marca en la pantalla. */
  price?: boolean;
  /** Solo se edita para los servicios propios (id_fornitore = 1). */
  ownOnly?: boolean;
  /** Se muestra solo con estos valores de `anche_bancali` (bultos o palés). */
  whenCarriage?: string[];
}

export const TMWE_FORNITORE_ID = 1;

export const SERVICE_FIELD_GROUPS: ServiceFieldGroup[] = [
  'identification',
  'pricing',
  'limits',
  'max_dimensions',
  'goods',
  'country_supplements',
  'texts',
];

const sw = (key: string, group: ServiceFieldGroup, price = false, extra: Partial<ServiceFieldDef> = {}): ServiceFieldDef =>
  ({ key, kind: 'switch', group, price, ...extra });
const tri = (key: string): ServiceFieldDef => ({ key, kind: 'tri', group: 'goods', price: true });
const dim = (key: string, plt: boolean): ServiceFieldDef =>
  ({ key, kind: 'int', group: 'max_dimensions', price: true, whenCarriage: plt ? ['B', 'S'] : ['N', 'S'] });

/** Grupos de suplemento geográfico (`supplementi.id`) con su par from/to de grupos de países. */
export const COUNTRY_SUPPLEMENT_IDS = [97, 98, 99, 100, 115, 116, 117, 118, 120, 121, 122, 123];

export const SERVICE_FIELDS: ServiceFieldDef[] = [
  // Identificación y visibilidad
  { key: 'id_servizio', kind: 'int', group: 'identification', price: true },
  sw('utilizza', 'identification', true),
  { key: 'livello', kind: 'select', group: 'identification', price: true, options: ['-1', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
  sw('servizio_import', 'identification', true),
  sw('manuale', 'identification'),
  sw('master', 'identification', false, { ownOnly: true }),
  sw('lst_gest', 'identification', true),
  sw('cargo_local', 'identification'),
  sw('anche_API', 'identification', true),
  { key: 'zone_subzone', kind: 'select', group: 'identification', price: true, options: ['ZON', 'SUB', 'APIZ', 'APIP'] },
  sw('bidirez', 'identification', true),
  { key: 'variante_id_servizio', kind: 'ref', refType: 'variant', group: 'identification' },
  { key: 'id_servizio_presa', kind: 'ref', refType: 'pickup', group: 'identification' },
  { key: 'id_servizio_cons', kind: 'ref', refType: 'delivery', group: 'identification' },
  { key: 'id_servizio_zone', kind: 'ref', refType: 'zone', group: 'identification', price: true },
  // Precio y cargos propios
  sw('costo_a_collo', 'pricing', true),
  sw('suppl_prov', 'pricing', true),
  sw('usa_fuorimis', 'pricing', true),
  sw('zonab1_piu1gg', 'pricing', true),
  { key: 'pickup_charge', kind: 'select', group: 'pricing', price: true, options: ['T', 'S', 'H', 'M'] },
  // Límites de peso y tipo de carga
  { key: 'peso_min', kind: 'float', group: 'limits', price: true },
  { key: 'peso_max', kind: 'float', group: 'limits', price: true },
  { key: 'peso_quale', kind: 'select', group: 'limits', price: true, options: ['T', 'C'] },
  { key: 'anche_bancali', kind: 'select', group: 'limits', price: true, options: ['N', 'S', 'B'] },
  // Dimensiones máximas por bulto (cl) y por palé (plt)
  dim('max_h_cl', false), dim('max_l1_cl', false), dim('max_l2_cl', false), dim('max_l_circ_cl', false), dim('max_ps1_cl', false), dim('max_ps_all_cl', false),
  dim('max_h_plt', true), dim('max_l1_plt', true), dim('max_l2_plt', true), dim('max_l_circ_plt', true), dim('max_ps1_plt', true), dim('max_ps_all_plt', true),
  // Mercancía y entrega admitidas (Siempre / Solo / No)
  tri('cons_privati'), tri('cons_GDO'), tri('cons_al_piano'), tri('sponda_idraul'), tri('contrassegno'),
  tri('opz_valore'), tri('opz_deperibile'), tri('opz_pharma'),
  tri('opz_temp_act_below0'), tri('opz_temp_pass_below0'), tri('opz_temp_act_2_25'), tri('opz_temp_pass_2_25'),
  tri('opz_temp_act_15_25'), tri('opz_temp_pass_15_25'),
  tri('opz_liveanimal'), tri('opz_militar'), tri('opz_human'), tri('opz_human_live'),
  tri('opz_lithium'), tri('opz_lithium_inside'), tri('opz_adr_dryice'), tri('opz_adr_full'), tri('opz_adr_excepted'), tri('opz_adr_limited'),
  // Suplementos por grupo de países
  ...COUNTRY_SUPPLEMENT_IDS.flatMap((id): ServiceFieldDef[] => [
    { key: `spp${id}_from`, kind: 'group', group: 'country_supplements', price: true },
    { key: `spp${id}_to`, kind: 'group', group: 'country_supplements', price: true },
  ]),
  // Textos
  { key: 'note', kind: 'text', group: 'texts' },
  { key: 'descr_sito', kind: 'text', group: 'texts' },
];

export const SERVICE_FIELD_KEYS: string[] = SERVICE_FIELDS.map((f) => f.key);

export function fieldsOfGroup(group: ServiceFieldGroup): ServiceFieldDef[] {
  return SERVICE_FIELDS.filter((f) => f.group === group);
}

/** Valor por defecto de una columna (el de la tabla) para los campos que el servicio no trae. */
export function defaultValue(f: ServiceFieldDef): string | number {
  if (f.kind === 'switch') return f.key === 'utilizza' || f.key === 'lst_gest' ? 'S' : 'N';
  if (f.kind === 'tri') return 'A';
  if (f.kind === 'select') return f.key === 'pickup_charge' ? 'T' : f.key === 'peso_quale' ? 'T' : f.key === 'anche_bancali' ? 'N' : f.key === 'zone_subzone' ? 'ZON' : '0';
  if (f.kind === 'text') return '';
  return 0;
}

/** Campos que la edición múltiple del legado permite cambiar y que esta pantalla sabe editar (espejo de `Supplier_Service_Bulk`). */
const MASS_EDIT_FROM_CATALOG = new Set([
  'manuale', 'utilizza', 'zonab1_piu1gg', 'cargo_local', 'anche_API', 'suppl_prov', 'livello', 'anche_bancali', 'peso_quale',
  'peso_min', 'peso_max',
]);

export function isMassEditable(f: ServiceFieldDef): boolean {
  return MASS_EDIT_FROM_CATALOG.has(f.key) || f.group === 'goods' || f.group === 'max_dimensions' || f.group === 'country_supplements';
}

/** Bloques de «copiar ajustes» (claves de `Supplier_Service_Bulk::copy_blocks`). */
export const COPY_BLOCKS = ['dimensions', 'auto_suppl', 'goods', 'country_spp'] as const;
export type CopyBlock = (typeof COPY_BLOCKS)[number];
