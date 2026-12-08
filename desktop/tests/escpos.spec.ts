import { test, expect } from '@playwright/test';
import { tramar, imagenAEscPos, ANCHO_PUNTOS_80MM } from '../src/escpos';

// Imagen BGRA de prueba: cada píxel con el mismo gris
const imagen = (ancho: number, alto: number, gris: (x: number, y: number) => number) => {
  const b = Buffer.alloc(ancho * alto * 4);
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      b[i] = b[i + 1] = b[i + 2] = gris(x, y);
      b[i + 3] = 255;
    }
  return b;
};

test('80 mm = 576 puntos de ancho', () => {
  expect(ANCHO_PUNTOS_80MM).toBe(576);
});

test('tramar: negro puro y blanco puro se respetan', () => {
  const bits = tramar(imagen(16, 2, (x) => (x < 8 ? 0 : 255)), 16, 2);
  expect([...bits.slice(0, 16)]).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test('tramar: un gris medio queda como trama de aproximadamente la mitad de puntos', () => {
  const bits = tramar(imagen(64, 64, () => 128), 64, 64);
  const negros = bits.reduce((n, b) => n + b, 0);
  expect(negros / bits.length).toBeGreaterThan(0.35);
  expect(negros / bits.length).toBeLessThan(0.65);
});

test('imagenAEscPos: inicializa, manda la imagen en bandas (GS v 0) y corta', () => {
  const ancho = 16;
  const alto = 3;
  const bits = new Uint8Array(ancho * alto);
  bits[0] = 1; // primer punto negro
  bits[ancho * 2 + 15] = 1; // último punto de la última fila
  const datos = imagenAEscPos(bits, ancho, alto);

  expect([...datos.subarray(0, 2)]).toEqual([0x1b, 0x40]);
  // GS v 0, modo normal, 2 bytes por fila, 3 filas
  expect([...datos.subarray(2, 10)]).toEqual([0x1d, 0x76, 0x30, 0x00, 2, 0, 3, 0]);
  const filas = [...datos.subarray(10, 16)];
  expect(filas).toEqual([0x80, 0x00, 0x00, 0x00, 0x00, 0x01]);
  // corte al final, justo después de la imagen: GS V 66 ya avanza el papel hasta la cuchilla
  // (sin avance extra de líneas en blanco, para no gastar papel)
  expect([...datos.subarray(16)]).toEqual([0x1d, 0x56, 0x42, 0x00]);
});

test('imagenAEscPos: imágenes largas se parten en bandas de 200 filas', () => {
  const datos = imagenAEscPos(new Uint8Array(8 * 450), 8, 450);
  const cabeceras: number[] = [];
  for (let i = 0; i < datos.length - 3; i++) {
    if (datos[i] === 0x1d && datos[i + 1] === 0x76 && datos[i + 2] === 0x30) cabeceras.push(datos[i + 6] + datos[i + 7] * 256);
  }
  expect(cabeceras).toEqual([200, 200, 50]);
});

test('imagenAEscPos: varias copias repiten el ticket con su corte', () => {
  const una = imagenAEscPos(new Uint8Array(8), 8, 1);
  const dos = imagenAEscPos(new Uint8Array(8), 8, 1, 2);
  expect(dos.length).toBe(una.length * 2);
});
