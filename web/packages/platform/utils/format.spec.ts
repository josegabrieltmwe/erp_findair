import { describe, expect, it } from 'vitest';
import { formatAmount } from './format';

const nb = (s: string) => s.replace(/\u00a0/g, ' ');

describe('formatAmount (D9)', () => {
  it('sigue el idioma activo', () => {
    expect(nb(formatAmount(12345.5, 'EUR', 'it-IT'))).toBe('12.345,50 €');
    expect(nb(formatAmount(12345.5, 'EUR', 'en'))).toBe('€12,345.50');
    expect(nb(formatAmount(12345.5, 'USD', 'de'))).toBe('12.345,50 $');
  });

  it('respeta los decimales de la moneda (JPY y VND no llevan; KWD, 3)', () => {
    expect(nb(formatAmount(1234.6, 'JPY', 'en'))).toBe('¥1,235');
    expect(nb(formatAmount(27777.55, 'VND', 'it-IT'))).toBe('27.778 VND');
    expect(nb(formatAmount(1.5, 'KWD', 'en'))).toBe('KWD 1.500');
  });

  it('sin moneda muestra solo el número con 2 decimales', () => {
    expect(formatAmount(12345.5, undefined, 'it-IT')).toBe('12.345,50');
    expect(formatAmount(1234.5, '', 'en')).toBe('1,234.50');
    expect(formatAmount(1234.5, null, 'en')).toBe('1,234.50');
  });

  it('acepta strings, nulos y valores no numéricos sin romper', () => {
    expect(formatAmount('12.5', undefined, 'en')).toBe('12.50');
    expect(formatAmount(null, undefined, 'en')).toBe('0.00');
    expect(formatAmount(undefined, undefined, 'en')).toBe('0.00');
    expect(formatAmount('abc', undefined, 'en')).toBe('0.00');
  });

  it('una moneda inválida no rompe: número y el código tal cual', () => {
    expect(nb(formatAmount(5, 'XYZ1', 'en'))).toBe('5.00 XYZ1');
  });

  it('los negativos conservan el signo', () => {
    expect(nb(formatAmount(-60, 'EUR', 'en'))).toBe('-€60.00');
  });
});
