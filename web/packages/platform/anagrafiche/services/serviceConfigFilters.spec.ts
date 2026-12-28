import { describe, expect, it } from 'vitest';
import {
  emptyFilters, filterRows, fromQuery, listinoKey, matchesSearch, otherParams, statusCounts, toQuery,
} from './serviceConfigFilters';
import type { ServiceConfigRow } from './serviceConfig.service';

const row = (over: Partial<ServiceConfigRow>): ServiceConfigRow => ({
  id_servizio: 1, servizio_nome: 'BE - International Express Cee', servizio_paese: 'BE', servizio_tipo: 'EXP',
  servizio_import: 'N', servizio_livello: 2, servizio_prioritario: 'E', tipo: 'L', blocked: false,
  has_row: true, fuel_efectivo: 29, coefficiente: 0, ...over,
});

const rows = [
  row({ id_servizio: 1 }),
  row({ id_servizio: 2, servizio_nome: 'BE - International Express ExCee', blocked: true }),
  row({ id_servizio: 3, servizio_nome: 'IT - Pallet', servizio_paese: 'IT', fuel_efectivo: 44, has_row: false, coefficiente: 3333 }),
];
const ids = (over: Partial<ReturnType<typeof emptyFilters>>) =>
  filterRows(rows, { ...emptyFilters(), ...over }).map((r) => r.id_servizio);

describe('filtros de servicios y tarifas', () => {
  it('busca todas las palabras y excluye las que llevan guion', () => {
    expect(ids({ search: 'be express' })).toEqual([1, 2]);
    expect(ids({ search: 'express  be -excee' })).toEqual([1]);
    expect(ids({ search: '- ' })).toEqual([1, 2, 3]);
    expect(matchesSearch(row({ id_servizio: 77 }), '77')).toBe(true);
  });

  it('combina estado, selección múltiple, origen y rangos', () => {
    expect(ids({ status: 'blocked' })).toEqual([2]);
    expect(ids({ countries: ['IT', 'BE'], status: 'active' })).toEqual([1, 3]);
    expect(ids({ origin: 'inherited' })).toEqual([3]);
    expect(ids({ fuelMin: 30 })).toEqual([3]);
    expect(ids({ fuelMax: 29 })).toEqual([1, 2]);
    expect(ids({ coefMin: 1, coefMax: 4000 })).toEqual([3]);
  });

  it('filtra por el listino que se ve; en modo margen no hay ninguno', () => {
    const own = row({ id_listino_nome: 5, listino_nome: '<b>PUBBLIC</b>', listino_health: 'archived' });
    expect(listinoKey(own)).toBe('PUBBLIC');
    expect(listinoKey(row({ base_listino_nome: 'Std' }))).toBe('base:Std');
    expect(listinoKey(row({ id_listino_nome: '0' as unknown as number }))).toBe('base');
    expect(listinoKey(row({ tipo: 'P', id_listino_nome: 5 }))).toBe('');
    expect(filterRows([own, rows[0]!], { ...emptyFilters(), listini: ['PUBBLIC'] })).toEqual([own]);
    expect(filterRows([own, rows[0]!], { ...emptyFilters(), broken: true })).toEqual([own]);
  });

  it('transportista: vale cualquiera de los que pueden llevarlo; sin el dato no filtra', () => {
    const both = row({ id_servizio: 10, carriers: [{ id: 3, name: 'DHL' }, { id: 7, name: 'ups' }] });
    const none = row({ id_servizio: 11, carriers: [] });
    const f = { ...emptyFilters(), carriers: [7] };
    expect(filterRows([both, none], f)).toEqual([both]);
    expect(filterRows(rows, f)).toEqual(rows);
    expect(fromQuery(toQuery(f))).toEqual(f);
  });

  it('cuenta activos y bloqueados con los demás filtros puestos', () => {
    expect(statusCounts(rows, { ...emptyFilters(), countries: ['BE'], status: 'blocked' }))
      .toEqual({ all: 2, active: 1, blocked: 1 });
  });

  it('va y vuelve por la dirección de la página, ignorando lo que no vale', () => {
    const f = { ...emptyFilters(), search: 'be', status: 'active' as const, countries: ['BE'], levels: [2], broken: true, fuelMin: 0 };
    expect(fromQuery(toQuery(f))).toEqual(f);
    expect(toQuery(emptyFilters())).toEqual({});
    expect(fromQuery({ f_st: 'zz', f_pa: 'belgica', f_lv: '99', f_fmin: 'abc', f_imp: 'X' })).toEqual(emptyFilters());
    expect(otherParams({ work_view: 'x', f_q: 'be' })).toEqual({ work_view: 'x' });
  });
});
