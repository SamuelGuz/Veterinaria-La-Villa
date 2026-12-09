import { describe, expect, it } from 'vitest';
import { filtrarMovimientos, MovimientoFiltrable } from './filtro';

// Fechas locales (como las ve la cajera en Colombia)
const local = (a: number, m: number, d: number, h = 12) => new Date(a, m - 1, d, h, 0, 0).toISOString();

const MOVS: MovimientoFiltrable[] = [
  { tipoMovimiento: 'COMPRA', fecha: local(2026, 12, 1, 9), producto: { nombre: 'Concentrado pollo engorde', codigoBarras: '7702100000041' }, usuario: { nombre: 'Administrador' }, factura: 'FAC-1520', notas: null },
  { tipoMovimiento: 'VENTA', fecha: local(2026, 12, 8, 8), producto: { nombre: 'Jeringa desechable 5 ml', codigoBarras: null }, usuario: { nombre: 'Lucía' }, factura: null, notas: null },
  { tipoMovimiento: 'AJUSTE', fecha: local(2026, 12, 8, 21), producto: { nombre: 'Penicilina 4 millones', codigoBarras: null }, usuario: { nombre: 'Administrador' }, factura: null, notas: 'Dañado o vencido (2 → 1). Se venció' },
];

const nombres = (r: MovimientoFiltrable[]) => r.map((m) => m.producto?.nombre);
const SIN_FILTROS = { tipo: 'all' as const, desde: '', hasta: '', texto: '' };

describe('filtrarMovimientos', () => {
  it('busca por nombre del producto, sin importar mayúsculas ni tildes', () => {
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, texto: 'CONCENTRADO' }))).toEqual(['Concentrado pollo engorde']);
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, texto: 'penicilína' }))).toEqual(['Penicilina 4 millones']);
  });

  it('busca por usuario, código, factura y motivo del ajuste', () => {
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, texto: 'lucia' }))).toEqual(['Jeringa desechable 5 ml']);
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, texto: '7702100000041' }))).toEqual(['Concentrado pollo engorde']);
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, texto: 'fac-1520' }))).toEqual(['Concentrado pollo engorde']);
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, texto: 'vencido' }))).toEqual(['Penicilina 4 millones']);
  });

  it('filtra por tipo y combina con la búsqueda', () => {
    expect(filtrarMovimientos(MOVS, { ...SIN_FILTROS, tipo: 'COMPRA' })).toHaveLength(1);
    expect(filtrarMovimientos(MOVS, { ...SIN_FILTROS, tipo: 'VENTA', texto: 'concentrado' })).toHaveLength(0);
  });

  it('"Hasta" incluye todo ese día, hasta la noche (hora local)', () => {
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, hasta: '2026-12-08' }))).toEqual([
      'Concentrado pollo engorde',
      'Jeringa desechable 5 ml',
      'Penicilina 4 millones',
    ]);
  });

  it('"Desde" empieza a la medianoche local de ese día', () => {
    expect(nombres(filtrarMovimientos(MOVS, { ...SIN_FILTROS, desde: '2026-12-08' }))).toEqual(['Jeringa desechable 5 ml', 'Penicilina 4 millones']);
    // El 1 de diciembre a las 9 a. m. no entra si se pide desde el 2
    expect(filtrarMovimientos(MOVS, { ...SIN_FILTROS, desde: '2026-12-02', hasta: '2026-12-07' })).toHaveLength(0);
  });
});
