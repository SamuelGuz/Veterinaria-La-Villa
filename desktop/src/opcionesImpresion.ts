import type { WebContentsPrintOptions } from 'electron';

export interface OpcionesImpresion {
  silent: boolean;
  deviceName: string | null;
  copies: number;
}

const ANCHO_PAPEL_MICRONES = 80_000; // 80 mm
const MICRONES_POR_PX = 25_400 / 96;

// Opciones de impresión: hoja de 80 mm de ancho y del alto exacto del ticket, sin márgenes
export function opcionesDeImpresion(opciones: OpcionesImpresion, altoPx: number): WebContentsPrintOptions {
  const alto = Math.max(Math.ceil(altoPx * MICRONES_POR_PX) + 2_000, 30_000);
  return {
    silent: opciones.silent,
    ...(opciones.deviceName ? { deviceName: opciones.deviceName } : {}),
    copies: Math.min(Math.max(opciones.copies || 1, 1), 5),
    printBackground: true,
    color: false,
    margins: { marginType: 'none' },
    pageSize: { width: ANCHO_PAPEL_MICRONES, height: alto },
  };
}

// Si la impresora o su driver nunca contestan, no se queda esperando para siempre
export function conTiempoLimite<T>(promesa: Promise<T>, ms: number, mensaje: string): Promise<T> {
  let temporizador: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, reject) => {
    temporizador = setTimeout(() => reject(new Error(mensaje)), ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(temporizador));
}
