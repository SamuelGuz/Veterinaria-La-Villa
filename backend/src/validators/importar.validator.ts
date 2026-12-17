import { z } from 'zod';

// ============================================
// IMPORTAR PRODUCTOS DESDE LA PLANTILLA DE EXCEL
// ============================================

// Una celda tal como viene del Excel: texto, número o vacía. El servicio la interpreta.
const celda = z.union([z.string().max(1000, 'Una celda trae demasiado texto'), z.number(), z.null()]).optional();

export const filaImportarSchema = z.object({
  fila: z.number().int().positive(), // número de fila en Excel, para los mensajes
  nombre: celda,
  codigoBarras: celda,
  categoria: celda,
  precioVenta: celda,
  costo: celda,
  existencia: celda,
  seVendePor: celda,
  empaque: celda,
  cantidadPorEmpaque: celda,
});

export const importarProductosSchema = z.object({
  filas: z
    .array(filaImportarSchema)
    .min(1, 'El archivo no trae productos')
    .max(5000, 'El archivo trae más de 5000 productos: divídelo en partes'),
  // false: solo resume lo que pasaría, sin guardar nada
  confirmar: z.boolean().optional().default(false),
});

export type FilaImportar = z.infer<typeof filaImportarSchema>;
export type ImportarProductosInput = z.infer<typeof importarProductosSchema>;
