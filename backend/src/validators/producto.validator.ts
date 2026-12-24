import { z } from 'zod';

// ============================================
// VALIDADORES DE PRODUCTO
// ============================================

export const EMPAQUES = ['Caja', 'Bulto', 'Paquete', 'Bolsa', 'Frasco'] as const;

export const createProductoSchema = z.object({
  nombre: z
    .string({ required_error: 'El nombre es requerido' })
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(300, 'El nombre no puede exceder 300 caracteres')
    .trim(),
  descripcion: z
    .string()
    .max(1000, 'La descripción no puede exceder 1000 caracteres')
    .optional()
    .nullable(),
  codigoBarras: z
    .string()
    .trim()
    .max(64, 'El código de barras no puede exceder 64 caracteres')
    .optional()
    .nullable()
    // Vacío = sin código; undefined = no tocar el campo
    .transform((val) => (val === undefined ? undefined : val ? val : null)),
  categoriaId: z
    .number({ required_error: 'La categoría es requerida' })
    .int('El ID de categoría debe ser un número entero')
    .positive('El ID de categoría debe ser positivo'),
  stockMinimo: z
    .number()
    .int('El stock mínimo debe ser un número entero')
    .min(0, 'El stock mínimo no puede ser negativo')
    .optional()
    .default(0),
  unidadMedida: z
    .string()
    .max(50, 'La unidad de medida no puede exceder 50 caracteres')
    .optional()
    .default('unidades'),
  precioCompra: z
    .number()
    .min(0, 'El precio de compra no puede ser negativo')
    .optional()
    .default(0),
  precioVenta: z
    .number()
    .min(0, 'El precio de venta no puede ser negativo')
    .optional()
    .default(0),
  ventaGranel: z.boolean().optional().default(false),
  // Cómo se compra; null = suelto
  empaque: z
    .enum(EMPAQUES, { errorMap: () => ({ message: 'El empaque debe ser Caja, Bulto, Paquete, Bolsa o Frasco' }) })
    .nullable()
    .optional(),
  unidadesPorEmpaque: z
    .number()
    .positive('El empaque debe traer más de 0')
    .max(100_000, 'El empaque es demasiado grande')
    .optional(),
  activo: z.boolean().optional().default(true),
});

export const updateProductoSchema = createProductoSchema.partial();

// Fijar la existencia real de un producto (conteo, merma, corrección)
export const motivoAjusteEnum = z.enum(['CONTEO', 'DANO_VENCIDO', 'CORRECCION', 'OTRO']);

export const ajustarExistenciaSchema = z.object({
  cantidad: z
    .number({ required_error: 'Escribe cuántas unidades hay' })
    .min(0, 'La existencia no puede ser negativa')
    .max(1_000_000, 'La existencia es demasiado grande'),
  motivo: motivoAjusteEnum.optional().default('CONTEO'),
  nota: z.string().trim().max(200, 'La nota no puede exceder 200 caracteres').optional().nullable(),
});

export const queryProductosSchema = z.object({
  page: z.string().optional().transform(val => parseInt(val || '1', 10)),
  limit: z.string().optional().transform(val => parseInt(val || '10', 10)),
  search: z.string().optional(),
  categoriaId: z.string().optional().transform(val => val ? parseInt(val, 10) : undefined),
  stockBajo: z.string().optional().transform(val => val === 'true'),
  activo: z.string().optional().transform(val => val !== 'false'),
  orderBy: z.enum(['nombre', 'createdAt', 'stockMinimo', 'precioVenta']).optional().default('nombre'),
  order: z.enum(['asc', 'desc']).optional().default('asc'),
});

// Tipos inferidos
export type CreateProductoInput = z.infer<typeof createProductoSchema>;
export type UpdateProductoInput = z.infer<typeof updateProductoSchema>;
export type AjustarExistenciaInput = z.infer<typeof ajustarExistenciaSchema>;
export type QueryProductosInput = z.infer<typeof queryProductosSchema>;
