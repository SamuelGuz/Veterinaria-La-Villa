import { Prisma } from '@prisma/client';
import { BadRequestError } from '../middleware/errorHandler';

// Tope por renglón: nadie vende ni recibe 10,000 piezas o kilos de golpe;
// un número así casi siempre es un código de barras escaneado en el campo de cantidad
export const CANTIDAD_MAXIMA = 9999;

// Unidades de peso con que se vende: kilo, libra o gramo. Otros nombres guardados ("kilogramos") se leen igual.
export type UnidadPeso = 'kg' | 'lb' | 'g';
const SINONIMOS_PESO: Record<string, UnidadPeso> = {
  kilo: 'kg', kilos: 'kg', kg: 'kg', kilogramo: 'kg', kilogramos: 'kg',
  libra: 'lb', libras: 'lb', lb: 'lb', lbs: 'lb',
  gramo: 'g', gramos: 'g', g: 'g', gr: 'g', grs: 'g',
};
export const unidadDePeso = (unidad: string | null | undefined): UnidadPeso | null =>
  SINONIMOS_PESO[(unidad ?? '').trim().toLowerCase()] ?? null;

// En gramos el tope es el mismo peso que 9999 kg
const cantidadMaxima = (producto: { ventaGranel: boolean; unidadMedida?: string | null }): number =>
  producto.ventaGranel && unidadDePeso(producto.unidadMedida) === 'g' ? CANTIDAD_MAXIMA * 1000 : CANTIDAD_MAXIMA;

// Las cantidades se guardan con máximo 3 decimales (gramos cuando la unidad es kg)
export const redondearCantidad = (valor: number): number => Math.round(valor * 1000) / 1000;

// Dinero con 2 decimales
export const redondearDinero = (valor: Prisma.Decimal): Prisma.Decimal =>
  valor.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

// Valida que la cantidad sea válida para el producto y la devuelve redondeada
export const validarCantidad = (
  producto: { nombre: string; ventaGranel: boolean; unidadMedida?: string | null },
  cantidad: number
): number => {
  const redondeada = redondearCantidad(cantidad);
  if (redondeada <= 0) {
    throw new BadRequestError(`La cantidad de "${producto.nombre}" debe ser mayor a 0`);
  }
  if (redondeada > cantidadMaxima(producto)) {
    throw new BadRequestError(
      `La cantidad de "${producto.nombre}" (${redondeada}) es demasiado grande. ¿Se escaneó un código en el campo de cantidad?`
    );
  }
  if (!producto.ventaGranel && !Number.isInteger(redondeada)) {
    throw new BadRequestError(
      `"${producto.nombre}" se vende por unidad: la cantidad debe ser un número entero`
    );
  }
  return redondeada;
};
