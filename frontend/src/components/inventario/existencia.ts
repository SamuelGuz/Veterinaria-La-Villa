import { formatoCantidad, pareceCodigoDeBarras, redondearCantidad, unidadCorta } from '@/components/pos/cart';

const leerNumero = (texto: string): number => Number(texto.trim().replace(',', '.'));

// "Se restarán 3" / "Se sumarán 2,500 kg" / "Sin cambios"
export function textoDiferencia(anterior: number, nueva: number, granel: boolean, unidad: string | null): string {
  const diferencia = redondearCantidad(nueva - anterior);
  if (diferencia === 0) return 'Sin cambios';
  const cantidad = formatoCantidad(Math.abs(diferencia), granel) + (granel ? ` ${unidadCorta(unidad)}` : '');
  return diferencia > 0 ? `Se sumarán ${cantidad}` : `Se restarán ${cantidad}`;
}

// Validación de la existencia escrita a mano (null = válida o todavía vacía)
export function errorDeExistencia(texto: string, granel: boolean): string | null {
  if (texto.trim() === '') return null;
  if (pareceCodigoDeBarras(texto)) {
    return 'Eso parece un código de barras. Borra el campo y escribe cuántas hay.';
  }
  const valor = leerNumero(texto);
  if (!Number.isFinite(valor) || valor < 0) return 'Escribe una cantidad de 0 o más';
  if (!granel && !Number.isInteger(valor)) return 'Este producto se cuenta por unidad (sin decimales)';
  return null;
}

export const leerExistencia = leerNumero;
