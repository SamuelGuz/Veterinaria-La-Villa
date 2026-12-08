// Conversión de una imagen (BGRA) a comandos ESC/POS de imagen de mapa de bits (GS v 0).
// Sin dependencias de Electron para poder probarla aparte.

// Impresora térmica de 80 mm a 203 dpi: 72 mm imprimibles = 576 puntos
export const ANCHO_PUNTOS_80MM = 576;

const FILAS_POR_BANDA = 200;
const UMBRAL = 140;

// Escala de grises + tramado Floyd–Steinberg: 1 = punto negro. Así el logo se ve en térmica.
export function tramar(bgra: Buffer, ancho: number, alto: number): Uint8Array {
  const gris = new Float32Array(ancho * alto);
  for (let i = 0; i < ancho * alto; i++) {
    gris[i] = 0.114 * bgra[i * 4] + 0.587 * bgra[i * 4 + 1] + 0.299 * bgra[i * 4 + 2];
  }
  const negro = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      const valor = gris[i] < UMBRAL ? 0 : 255;
      negro[i] = valor === 0 ? 1 : 0;
      const error = gris[i] - valor;
      if (x + 1 < ancho) gris[i + 1] += (error * 7) / 16;
      if (y + 1 < alto) {
        if (x > 0) gris[i + ancho - 1] += (error * 3) / 16;
        gris[i + ancho] += (error * 5) / 16;
        if (x + 1 < ancho) gris[i + ancho + 1] += error / 16;
      }
    }
  }
  return negro;
}

// Inicializar, imagen en bandas y cortar (GS V 66 avanza solo hasta la cuchilla). Se repite por cada copia.
export function imagenAEscPos(negro: Uint8Array, ancho: number, alto: number, copias = 1): Buffer {
  const bytesPorFila = Math.ceil(ancho / 8);
  const partes: Buffer[] = [Buffer.from([0x1b, 0x40])];
  for (let y0 = 0; y0 < alto; y0 += FILAS_POR_BANDA) {
    const filas = Math.min(FILAS_POR_BANDA, alto - y0);
    const banda = Buffer.alloc(bytesPorFila * filas);
    for (let y = 0; y < filas; y++) {
      for (let x = 0; x < ancho; x++) {
        if (negro[(y0 + y) * ancho + x]) banda[y * bytesPorFila + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    partes.push(Buffer.from([0x1d, 0x76, 0x30, 0x00, bytesPorFila & 0xff, bytesPorFila >> 8, filas & 0xff, filas >> 8]), banda);
  }
  partes.push(Buffer.from([0x1d, 0x56, 0x42, 0x00]));
  const ticket = Buffer.concat(partes);
  return Buffer.concat(Array.from({ length: Math.max(1, copias) }, () => ticket));
}
