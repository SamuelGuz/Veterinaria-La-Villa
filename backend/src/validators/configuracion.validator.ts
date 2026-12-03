import { z } from 'zod';

// ============================================
// VALIDADORES DE CONFIGURACIÓN DEL NEGOCIO / TICKET
// ============================================

const textoOpcional = (max: number, campo: string) =>
  z.string().trim().max(max, `${campo} no puede exceder ${max} caracteres`).optional().nullable();

export const updateConfiguracionSchema = z.object({
  nombreNegocio: z
    .string()
    .trim()
    .min(1, 'El nombre del negocio es requerido')
    .max(100, 'El nombre del negocio no puede exceder 100 caracteres')
    .optional(),
  direccion: textoOpcional(300, 'La dirección'),
  telefono: textoOpcional(50, 'El teléfono'),
  nit: textoOpcional(20, 'El NIT'),
  mensajePie: textoOpcional(300, 'El mensaje'),
  // Imagen como data URL (máx. ~300 KB)
  logo: z
    .string()
    .max(420_000, 'El logo es demasiado grande (máximo 300 KB)')
    .regex(/^data:image\/(png|jpeg|gif|webp|bmp);base64,/, 'El logo debe ser una imagen PNG, JPG, GIF, WEBP o BMP')
    .optional()
    .nullable(),
  mostrarLogo: z.boolean().optional(),
  tamanoLetra: z.enum(['NORMAL', 'GRANDE', 'EXTRA']).optional(),
  impresora: textoOpcional(200, 'El nombre de la impresora'),
  impresionSilenciosa: z.boolean().optional(),
  copias: z
    .number()
    .int('Las copias deben ser un número entero')
    .min(1, 'Mínimo 1 copia')
    .max(5, 'Máximo 5 copias')
    .optional(),
});

export type UpdateConfiguracionInput = z.infer<typeof updateConfiguracionSchema>;
