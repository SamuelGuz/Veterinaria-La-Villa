import { test, expect } from '@playwright/test';
import { elegirDestinoUsb, interpretarImpresion, interpretarLista } from '../src/usbSalida';

test('impresión correcta', () => {
  expect(interpretarImpresion('{"ok":true,"bytes":153097}\r\n', 0)).toEqual({ ok: true });
});

test('tapa abierta: mensaje claro para la cajera', () => {
  const r = interpretarImpresion('{"ok":false,"estado":{"respondio":true,"tapaAbierta":true,"sinPapel":false,"error":true}}', 2);
  expect(r.ok).toBe(false);
  expect(r.error).toMatch(/tapa abierta/);
});

test('sin papel o mal puesto', () => {
  const r = interpretarImpresion('{"ok":false,"estado":{"respondio":true,"tapaAbierta":false,"sinPapel":true,"error":false}}', 2);
  expect(r.error).toMatch(/no detecta papel/);
});

test('otro error de la impresora', () => {
  const r = interpretarImpresion('{"ok":false,"estado":{"respondio":true,"tapaAbierta":false,"sinPapel":false,"error":true}}', 2);
  expect(r.error).toMatch(/error/);
});

test('impresora desconectada (mensaje del ayudante)', () => {
  const r = interpretarImpresion('{"ok":false,"error":"No se encontró la impresora (error 2). Revisa que esté encendida y conectada."}', 1);
  expect(r).toEqual({ ok: false, error: 'No se encontró la impresora (error 2). Revisa que esté encendida y conectada.' });
});

test('salida ilegible', () => {
  expect(interpretarImpresion('', 1).ok).toBe(false);
});

test('lista de impresoras USB', () => {
  expect(interpretarLista('[{"ruta":"\\\\\\\\?\\\\usb#vid_2aaf","nombre":"STAR POS STAR-TP80NC-M"}]\r\n')).toEqual([
    { ruta: '\\\\?\\usb#vid_2aaf', nombre: 'STAR POS STAR-TP80NC-M' },
  ]);
  expect(interpretarLista('basura')).toEqual([]);
});

const termica = { ruta: 'usb#vid_2aaf&pid_6005#7&2cc5', nombre: 'STAR POS STAR-TP80NC-M' };

test('sin impresora elegida: usa la térmica USB conectada; si no hay, la de Windows', () => {
  expect(elegirDestinoUsb(null, [termica])).toBe(termica.ruta);
  expect(elegirDestinoUsb(null, [])).toBeNull();
});

test('impresora de Windows elegida: no se usa USB', () => {
  expect(elegirDestinoUsb('Microsoft Print to PDF', [termica])).toBeNull();
});

test('USB elegida: se usa esa; si cambió de puerto, la que esté conectada', () => {
  expect(elegirDestinoUsb(`usb:${termica.ruta}`, [termica])).toBe(termica.ruta);
  expect(elegirDestinoUsb('usb:usb#vid_2aaf&pid_6005#5&1aa1', [termica])).toBe(termica.ruta);
  // Desconectada: se intenta igual para que el ayudante diga "no se encontró la impresora"
  expect(elegirDestinoUsb(`usb:${termica.ruta}`, [])).toBe(termica.ruta);
});
