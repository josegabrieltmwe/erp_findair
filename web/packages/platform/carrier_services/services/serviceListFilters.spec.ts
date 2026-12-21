import { describe, expect, it } from 'vitest';
import { activeFilterCount, applyServiceFilters, autoSupplementOptions, ATTR_FIELDS, COLUMN_GROUPS, deriveColumns, emptyFilters } from './serviceListFilters';
import type { CarrierService } from './supplierService.service';

const sv = (o: Partial<CarrierService> & { id: number }): CarrierService => ({ id_fornitore: 5, tipo: 'EXP', geozona: 'IT', ...o }) as CarrierService;
const data: CarrierService[] = [
  sv({ id: 1, descr: 'RU Parcel', from_paese_iso: 'RU', fornitore_nome: 'Agora', n_listini: 0, opz_pharma: 'N', master: 'N' }),
  sv({ id: 2, descr: 'US Air', tipo: 'AIR', from_paese_iso: 'US', fornitore_nome: 'Forward', n_listini: 3, opz_pharma: 'A', id_servizio: 629, servizio_cliente: 'Express' }),
  sv({ id: 3, descr: 'Propio', id_fornitore: 1, from_paese_iso: 'IT', master: 'S' }),
];

describe('applyServiceFilters', () => {
  it('oculta los servicios propios salvo que se pidan', () => {
    expect(applyServiceFilters(data, emptyFilters()).map((s) => s.id)).toEqual([1, 2]);
    expect(applyServiceFilters(data, { ...emptyFilters(), includeTmwe: true })).toHaveLength(3);
  });
  it('filtra por proveedor, texto (id, descripción, proveedor) y país de origen', () => {
    expect(applyServiceFilters(data, { ...emptyFilters(), carrier: 5, search: 'agora' }).map((s) => s.id)).toEqual([1]);
    expect(applyServiceFilters(data, { ...emptyFilters(), origin: 'us' }).map((s) => s.id)).toEqual([2]);
    expect(applyServiceFilters(data, { ...emptyFilters(), search: '2' }).map((s) => s.id)).toEqual([2]);
  });
  it('filtra por listini, servicio enlazado y mercancía', () => {
    expect(applyServiceFilters(data, { ...emptyFilters(), listini: 'yes' }).map((s) => s.id)).toEqual([2]);
    expect(applyServiceFilters(data, { ...emptyFilters(), listini: 'no' }).map((s) => s.id)).toEqual([1]);
    expect(applyServiceFilters(data, { ...emptyFilters(), linked: 'express' }).map((s) => s.id)).toEqual([2]);
    expect(applyServiceFilters(data, { ...emptyFilters(), attrs: [{ field: 'opz_pharma', value: 'A' }] }).map((s) => s.id)).toEqual([2]);
  });
  it('filtra la familia de variantes de un servicio base', () => {
    const fam: CarrierService[] = [sv({ id: 10 }), sv({ id: 11, variante_id_servizio: 10 }), sv({ id: 12, variante_id_servizio: 99 })];
    expect(applyServiceFilters(fam, { ...emptyFilters(), family: '10' }).map((s) => s.id)).toEqual([10, 11]);
  });
  it('cuenta los filtros activos', () => {
    expect(activeFilterCount(emptyFilters())).toBe(0);
    expect(activeFilterCount({ ...emptyFilters(), tipo: 'AIR', includeTmwe: true })).toBe(2);
  });
  it('el grupo de mercancía tiene 24 columnas', () => {
    expect(COLUMN_GROUPS.goods).toHaveLength(24);
  });
});

describe('filtros menores del legado', () => {
  const rows: CarrierService[] = [
    sv({ id: 1, tempi: 2, ore: 0, coefficiente: 5000, peso_min: 0, peso_max: 30, zone_dist_km: 'N', max_h_cl: 0, opz_pharma: 'A', cargo_local: 'N', suppl_auto_ids: '12,13', suppl_auto: 'Fuel, Dogana', spp97_from: 2, spp97_to: 0, id_servizio_presa: 7 }),
    sv({ id: 2, tempi: 3, ore: 12, coefficiente: 0, peso_min: 5, peso_max: 0, zone_dist_km: 'S', zone_km_moltipl: 'S', zone_km_daqui: 'Via Roma 1', max_h_plt: 90, opz_pharma: 'N', cargo_local: 'S', suppl_auto_ids: '13', suppl_auto: 'Dogana', id_servizio_cons: 9 }),
  ];
  const ids = (f: Partial<ReturnType<typeof emptyFilters>>) => applyServiceFilters(rows, { ...emptyFilters(), ...f }).map((s) => s.id);
  it('numéricos: N = cero, S = mayor que cero, o valor exacto', () => {
    expect(ids({ coefficiente: 'N' })).toEqual([2]);
    expect(ids({ coefficiente: 'S' })).toEqual([1]);
    expect(ids({ tempi: '3' })).toEqual([2]);
    expect(ids({ peso_min: 'S' })).toEqual([2]);
    expect(ids({ peso_max: '30' })).toEqual([1]);
    expect(ids({ ore: 'x' })).toEqual([]);
  });
  it('km, dirección de km y dimensiones', () => {
    expect(ids({ km: 'S' })).toEqual([2]);
    expect(ids({ km: 'SS' })).toEqual([2]);
    expect(ids({ km: 'SN' })).toEqual([]);
    expect(ids({ km: 'N' })).toEqual([1]);
    expect(ids({ kmAddr: 'S' })).toEqual([2]);
    expect(ids({ kmFrom: 'roma' })).toEqual([2]);
    expect(ids({ dimCll: 'N' })).toEqual([1, 2]);
    expect(ids({ dimPlt: 'S' })).toEqual([2]);
  });
  it('suplemento por países y automático, con o sin', () => {
    expect(ids({ spplPaese: '97' })).toEqual([1]);
    expect(ids({ spplPaese: '97N' })).toEqual([2]);
    expect(ids({ spplAuto: '12' })).toEqual([1]);
    expect(ids({ spplAuto: '12N' })).toEqual([2]);
    expect(ids({ spplAuto: '13' })).toEqual([1, 2]);
  });
  it('servicio de recogida y de entrega, y varios atributos a la vez', () => {
    expect(ids({ presa: '7' })).toEqual([1]);
    expect(ids({ cons: '9' })).toEqual([2]);
    expect(ids({ attrs: [{ field: 'opz_pharma', value: 'N' }, { field: 'cargo_local', value: 'S' }] })).toEqual([2]);
    expect(ids({ attrs: [{ field: 'opz_pharma', value: 'N' }, { field: 'cargo_local', value: 'N' }] })).toEqual([]);
  });
  it('cuenta atributos completos como un filtro cada uno', () => {
    expect(activeFilterCount({ ...emptyFilters(), attrs: [{ field: 'a', value: '' }, { field: 'b', value: 'S' }] })).toBe(1);
  });
  it('los atributos filtrables incluyen mercancía, entrega y cargos', () => {
    const keys = ATTR_FIELDS.map((a) => a.key);
    for (const k of ['opz_pharma', 'cons_GDO', 'cargo_local', 'bidirez', 'costo_a_collo', 'pickup_charge', 'anche_bancali']) expect(keys).toContain(k);
    expect(keys).not.toContain('master');
  });
  it('columnas calculadas: suplementos por país, modo km y dimensiones', () => {
    const d = deriveColumns(rows, { spplName: (id) => `S${id}`, km: { N: '-', S: 'km', SS: 'km×', SN: 'tramos' } });
    expect(d[0].suppl_paese).toBe('S97 (2|0)');
    expect(d[1].suppl_paese).toBe('');
    expect(d[1].km_mode).toBe('km×');
    expect(d[1].dim_plt).toBe('S');
    expect(d[0].dim_cll).toBe('N');
  });
  it('opciones de suplemento automático desde los servicios cargados', () => {
    expect(autoSupplementOptions(rows)).toEqual([{ id: '13', name: 'Dogana' }, { id: '12', name: 'Fuel' }].sort((a, b) => a.name.localeCompare(b.name)));
  });
});
