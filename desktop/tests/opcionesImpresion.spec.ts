import { test, expect } from '@playwright/test';
import { opcionesDeImpresion, conTiempoLimite } from '../src/opcionesImpresion';

test('hoja de 80 mm de ancho y alto del ticket, sin márgenes, en blanco y negro', () => {
  const o = opcionesDeImpresion({ silent: true, deviceName: 'POS-80C', copies: 1 }, 1000);
  expect(o).toEqual({
    silent: true,
    deviceName: 'POS-80C',
    copies: 1,
    printBackground: true,
    color: false,
    margins: { marginType: 'none' },
    // 1000 px a 96 dpi = 264,584 micras + 2 mm de margen inferior
    pageSize: { width: 80000, height: 266584 },
  });
});

test('sin impresora elegida usa la predeterminada (no manda deviceName)', () => {
  const o = opcionesDeImpresion({ silent: false, deviceName: null, copies: 1 }, 500);
  expect(o).not.toHaveProperty('deviceName');
  expect(o.silent).toBe(false);
});

test('copias entre 1 y 5 y alto mínimo de 3 cm', () => {
  expect(opcionesDeImpresion({ silent: true, deviceName: null, copies: 0 }, 10).copies).toBe(1);
  expect(opcionesDeImpresion({ silent: true, deviceName: null, copies: 9 }, 10).copies).toBe(5);
  expect(opcionesDeImpresion({ silent: true, deviceName: null, copies: 2 }, 10).pageSize).toEqual({ width: 80000, height: 30000 });
});

test('conTiempoLimite devuelve el resultado si llega a tiempo', async () => {
  await expect(conTiempoLimite(Promise.resolve('ok'), 1000, 'tarde')).resolves.toBe('ok');
});

test('conTiempoLimite falla con el mensaje si la impresora nunca responde', async () => {
  const inicio = Date.now();
  await expect(conTiempoLimite(new Promise(() => undefined), 200, 'La impresora no respondió')).rejects.toThrow('La impresora no respondió');
  expect(Date.now() - inicio).toBeLessThan(1500);
});
