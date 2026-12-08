import { describe, it, expect } from 'vitest';
import { textoDiferencia, errorDeExistencia } from './existencia';

describe('textoDiferencia', () => {
  it('dice cuánto se resta o se suma', () => {
    expect(textoDiferencia(50, 47, false, null)).toBe('Se restarán 3');
    expect(textoDiferencia(2, 5, false, null)).toBe('Se sumarán 3');
  });

  it('a granel con decimales y unidad', () => {
    expect(textoDiferencia(20, 12.5, true, 'kilogramo')).toBe('Se restarán 7,500 kg');
  });

  it('sin diferencia', () => {
    expect(textoDiferencia(5, 5, false, null)).toBe('Sin cambios');
  });
});

describe('errorDeExistencia', () => {
  it('acepta cero, enteros y (a granel) decimales con punto o coma', () => {
    expect(errorDeExistencia('0', false)).toBeNull();
    expect(errorDeExistencia('12', false)).toBeNull();
    expect(errorDeExistencia('12,5', true)).toBeNull();
  });

  it('rechaza negativos, texto, decimales por unidad y códigos escaneados', () => {
    expect(errorDeExistencia('-1', false)).toMatch(/0 o más/);
    expect(errorDeExistencia('abc', false)).toMatch(/0 o más/);
    expect(errorDeExistencia('2.5', false)).toMatch(/por unidad/);
    expect(errorDeExistencia('7703000000028', false)).toMatch(/código de barras/);
  });

  it('vacío no muestra error (todavía no se escribe nada)', () => {
    expect(errorDeExistencia('', false)).toBeNull();
  });
});
