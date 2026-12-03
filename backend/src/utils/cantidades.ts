import { Prisma } from '@prisma/client';
import { BadRequestError } from '../middleware/errorHandler';

// Tope por renglón: nadie vende ni recibe 10,000 piezas o kilos de golpe;
// un número así casi siempre es un código de barras escaneado en el campo de cantidad
export const CANTIDAD_MAXIMA = 9999;

// Las cantidades se guardan con máximo 3 decimales (gramos cuando la unidad es kg)
export const redondearCantidad = (valor: number): number => Math.round(valor * 1000) / 1000;

// Dinero con 2 decimales
export const redondearDinero = (valor: Prisma.Decimal): Prisma.Decimal =>
  valor.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

// Valida que la cantidad sea válida para el producto y la devuelve redondeada
export const validarCantidad = (
  producto: { nombre: string; ventaGranel: boolean },
  cantidad: number
): number => {
  const redondeada = redondearCantidad(cantidad);
  if (redondeada <= 0) {
    throw new BadRequestError(`La cantidad de "${producto.nombre}" debe ser mayor a 0`);
  }
  if (redondeada > CANTIDAD_MAXIMA) {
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
