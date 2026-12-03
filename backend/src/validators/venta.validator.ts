import { z } from 'zod';

// ============================================
// VALIDADORES DE VENTA (CAJA)
// ============================================

export const metodoPagoEnum = z.enum(['EFECTIVO', 'TARJETA', 'TRANSFERENCIA']);

export const createVentaSchema = z.object({
  items: z
    .array(
      z.object({
        productoId: z
          .number({ required_error: 'El producto es requerido' })
          .int('El ID de producto debe ser un número entero')
          .positive('El ID de producto debe ser positivo'),
        cantidad: z
          .number({ required_error: 'La cantidad es requerida' })
          .positive('La cantidad debe ser mayor a 0'),
      })
    )
    .min(1, 'La venta debe tener al menos un producto'),
  metodoPago: metodoPagoEnum.optional().default('EFECTIVO'),
  pagoCon: z.number().min(0, 'El pago no puede ser negativo').optional().nullable(),
  notas: z.string().max(500, 'Las notas no pueden exceder 500 caracteres').optional().nullable(),
});

export const queryVentasSchema = z.object({
  page: z.string().optional().transform(val => parseInt(val || '1', 10)),
  limit: z.string().optional().transform(val => parseInt(val || '100', 10)),
  fechaInicio: z.string().optional().transform(val => val ? new Date(val) : undefined),
  fechaFin: z.string().optional().transform(val => val ? new Date(val) : undefined),
});

// Tipos inferidos
export type MetodoPago = z.infer<typeof metodoPagoEnum>;
export type CreateVentaInput = z.infer<typeof createVentaSchema>;
export type QueryVentasInput = z.infer<typeof queryVentasSchema>;
