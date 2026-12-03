import { describe, it, expect } from 'vitest';
import { formatCurrency, formatDate } from './utils';

describe('formatos de Colombia', () => {
  it('pesos colombianos sin centavos', () => {
    expect(formatCurrency(18500)).toBe('$\u00a018.500');
    expect(formatCurrency(1250000)).toBe('$\u00a01.250.000');
    expect(formatCurrency(0)).toBe('$\u00a00');
  });

  it('si hay centavos los muestra con coma', () => {
    expect(formatCurrency(85.5)).toBe('$\u00a085,50');
  });

  it('fechas día/mes/año', () => {
    expect(formatDate('2026-12-03T15:00:00', true)).toMatch(/^03\/12\/2026/);
  });
});
