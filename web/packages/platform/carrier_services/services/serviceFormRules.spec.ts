import { describe, expect, it } from 'vitest';
import { cleanedValues, isFieldHidden, refCandidates, showsKm } from './serviceFormRules';
import type { CarrierService } from './supplierService.service';

const sv = (o: Partial<CarrierService> & { id: number }): CarrierService => ({ id_fornitore: 5, ...o }) as CarrierService;

describe('isFieldHidden', () => {
  it('servicio propio y de proveedor muestran campos distintos', () => {
    const own = { own: true, zoneMode: 'ZON' };
    const sup = { own: false, zoneMode: 'ZON' };
    expect(isFieldHidden('id_servizio', own)).toBe(true);
    expect(isFieldHidden('manuale', own)).toBe(true);
    expect(isFieldHidden('livello', own)).toBe(false);
    expect(isFieldHidden('livello', sup)).toBe(true);
    expect(isFieldHidden('lst_gest', sup)).toBe(true);
    expect(isFieldHidden('id_servizio', sup)).toBe(false);
  });
  it('bidirez solo en SUB y la zona por API solo en propios APIZ/APIP', () => {
    expect(isFieldHidden('bidirez', { own: true, zoneMode: 'ZON' })).toBe(true);
    expect(isFieldHidden('bidirez', { own: true, zoneMode: 'SUB' })).toBe(false);
    expect(isFieldHidden('id_servizio_zone', { own: true, zoneMode: 'APIZ' })).toBe(false);
    expect(isFieldHidden('id_servizio_zone', { own: true, zoneMode: 'ZON' })).toBe(true);
    expect(isFieldHidden('id_servizio_zone', { own: false, zoneMode: 'APIZ' })).toBe(true);
  });
  it('los km no se ofrecen en SUB', () => {
    expect(showsKm('SUB')).toBe(false);
    expect(showsKm('ZON')).toBe(true);
  });
});

describe('refCandidates', () => {
  const all = [
    sv({ id: 1, id_fornitore: 1, descr: 'Propio A', zone_subzone: 'APIZ' }),
    sv({ id: 10, descr: 'Base', variante_id_servizio: 0, from_paese_iso: 'IT' }),
    sv({ id: 11, descr: 'Variante', variante_id_servizio: 10, from_paese_iso: 'FR' }),
    sv({ id: 12, id_fornitore: 6, descr: 'Otro proveedor', variante_id_servizio: 0 }),
    sv({ id: 13, descr: 'API', id_servizio: 1, zone_subzone: 'APIZ' }),
    sv({ id: 14, descr: 'API otro modo', id_servizio: 1, zone_subzone: 'APIP' }),
    sv({ id: 15, descr: 'Recogida', id_servizio_presa: -1 }),
    sv({ id: 16, descr: 'Entrega', id_servizio_cons: -1 }),
  ];
  it('variantes: solo servicios base del mismo proveedor, sin el propio', () => {
    const ids = refCandidates('variant', { id: 11, id_fornitore: 5, zoneMode: 'ZON' }, all).map((s) => s.id);
    expect([...ids].sort((a, b) => a - b)).toEqual([10, 13, 14, 15, 16]);
    expect(ids).not.toContain(11);
    expect(ids).not.toContain(12);
  });
  it('zona por API: servicios de proveedor enlazados con el mismo modo', () => {
    expect(refCandidates('zone', { id: 1, id_fornitore: 1, zoneMode: 'APIZ' }, all).map((s) => s.id)).toEqual([13]);
  });
  it('recogida y entrega: marcados con -1 y del mismo proveedor', () => {
    expect(refCandidates('pickup', { id: 10, id_fornitore: 5, zoneMode: 'ZON' }, all).map((s) => s.id)).toEqual([15]);
    expect(refCandidates('delivery', { id: 10, id_fornitore: 5, zoneMode: 'ZON' }, all).map((s) => s.id)).toEqual([16]);
  });
});

describe('cleanedValues', () => {
  it('bultos solos vacía palés y palés solos vacía bultos', () => {
    expect(cleanedValues({ anche_bancali: 'N' }).max_h_plt).toBe(0);
    expect(cleanedValues({ anche_bancali: 'N' }).max_h_cl).toBeUndefined();
    expect(cleanedValues({ anche_bancali: 'B' }).max_ps_all_cl).toBe(0);
    expect(cleanedValues({ anche_bancali: 'S' }).max_h_cl).toBeUndefined();
  });
  it('SUB quita los km y el resto quita bidirez', () => {
    const sub = cleanedValues({ zone_subzone: 'SUB', zone_dist_km: 'S', zone_km_fasce: '50' });
    expect(sub.zone_dist_km).toBe('N');
    expect(sub.zone_km_fasce).toBe('');
    expect(sub.bidirez).toBeUndefined();
    expect(cleanedValues({ zone_subzone: 'ZON', zone_dist_km: 'S' }).bidirez).toBe('N');
  });
  it('km apagados limpian bandas y opciones; encendidos las conservan', () => {
    const off = cleanedValues({ zone_subzone: 'ZON', zone_dist_km: 'N' });
    expect(off.zone_km_moltipl).toBe('N');
    expect(off.zone_km_daqui).toBe('');
    expect(cleanedValues({ zone_subzone: 'ZON', zone_dist_km: 'S' }).zone_km_fasce).toBeUndefined();
  });
});
