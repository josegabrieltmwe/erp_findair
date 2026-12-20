import { describe, expect, it } from 'vitest';
import { activeFilterCount, applyServiceFilters, COLUMN_GROUPS, emptyFilters } from './serviceListFilters';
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
    expect(applyServiceFilters(data, { ...emptyFilters(), goodsField: 'opz_pharma', goodsValue: 'A' }).map((s) => s.id)).toEqual([2]);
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
