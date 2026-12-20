import { describe, expect, it } from 'vitest';
import { SERVICE_FIELDS, SERVICE_FIELD_KEYS, fieldsOfGroup, COUNTRY_SUPPLEMENT_IDS, isMassEditable } from './serviceFields';
import en from '../../../../apps/operations/src/modules/settings/locales/en.json';
import es from '../../../../apps/operations/src/modules/settings/locales/es.json';
import itLoc from '../../../../apps/operations/src/modules/settings/locales/it.json';
import de from '../../../../apps/operations/src/modules/settings/locales/de.json';
import nl from '../../../../apps/operations/src/modules/settings/locales/nl.json';

type Bundle = { carrier_services: { fld: Record<string, string>; spp_name: Record<string, string>; opt: Record<string, Record<string, unknown>>; grp: Record<string, string> } };
const bundles: Record<string, Bundle> = { en, es, it: itLoc, de, nl } as unknown as Record<string, Bundle>;

describe('serviceFields', () => {
  it('no repite campos', () => {
    expect(new Set(SERVICE_FIELD_KEYS).size).toBe(SERVICE_FIELD_KEYS.length);
  });

  it('cubre los 24 selectores de mercancía y los 24 de suplementos por país', () => {
    expect(fieldsOfGroup('goods')).toHaveLength(24);
    expect(fieldsOfGroup('country_supplements')).toHaveLength(COUNTRY_SUPPLEMENT_IDS.length * 2);
    expect(fieldsOfGroup('max_dimensions')).toHaveLength(12);
  });

  it('la edición múltiple cubre los campos del catálogo (84 del API menos los 5 de km de zona y 8 básicos)', () => {
    const keys = SERVICE_FIELDS.filter(isMassEditable).map((f) => f.key);
    expect(keys).toHaveLength(71);
    expect(keys).not.toContain('master');
    expect(keys).not.toContain('descr');
  });

  it.each(Object.keys(bundles))('tiene etiqueta y opciones en %s', (lang) => {
    const cs = bundles[lang].carrier_services;
    for (const f of SERVICE_FIELDS) {
      if (f.kind === 'group') {
        expect(cs.spp_name[f.key.replace(/^spp(\d+)_.*/, '$1')], f.key).toBeTruthy();
        continue;
      }
      expect(cs.fld[f.key], f.key).toBeTruthy();
      if (f.kind === 'select') {
        for (const v of f.options ?? []) {
          const opt = cs.opt[f.key] as Record<string, string> | undefined;
          expect(opt?.[v], `${f.key}.${v}`).toBeTruthy();
        }
      }
    }
    for (const g of ['identification', 'pricing', 'limits', 'max_dimensions', 'goods', 'country_supplements', 'texts']) {
      expect(cs.grp[g], g).toBeTruthy();
    }
  });
});
