// Plantilla de Excel de Productos: la misma sirve para exportar y para importar.
// Solo imports relativos: el script de conversión del Excel viejo también usa este archivo.
// exceljs se carga al usarlo (import dinámico) para no hacer más lento el arranque de la app.
import type { Workbook, CellValue, DataValidation } from 'exceljs';
import { normalizarTexto, unidadCorta } from '../components/pos/cart';
import { EMPAQUES, empaqueDe } from '../components/pos/empaque';

export type ClaveColumna =
  | 'nombre'
  | 'codigoBarras'
  | 'categoria'
  | 'precioVenta'
  | 'costo'
  | 'existencia'
  | 'seVendePor'
  | 'empaque'
  | 'cantidadPorEmpaque';

export const COLUMNAS: ClaveColumna[] = [
  'nombre',
  'codigoBarras',
  'categoria',
  'precioVenta',
  'costo',
  'existencia',
  'seVendePor',
  'empaque',
  'cantidadPorEmpaque',
];

export const ENCABEZADOS: Record<ClaveColumna, string> = {
  nombre: 'Nombre',
  codigoBarras: 'Código de barras',
  categoria: 'Categoría',
  precioVenta: 'Precio de venta',
  costo: 'Costo',
  existencia: 'Existencia',
  seVendePor: 'Se vende por',
  empaque: 'Empaque',
  cantidadPorEmpaque: 'Cantidad por empaque',
};

const ANCHOS: Record<ClaveColumna, number> = {
  nombre: 42,
  codigoBarras: 18,
  categoria: 18,
  precioVenta: 16,
  costo: 14,
  existencia: 12,
  seVendePor: 14,
  empaque: 12,
  cantidadPorEmpaque: 20,
};

export type Celda = string | number | null;
export type FilaExcel = Record<ClaveColumna, Celda>;
// Una fila leída del archivo: solo trae las columnas que tenía el archivo; fila = número de fila en Excel
export type FilaPlantilla = Partial<Record<ClaveColumna, Celda>> & { fila: number };

export const ERROR_NO_ES_PLANTILLA =
  'Este archivo no tiene las columnas de la plantilla (Nombre y Precio de venta). Usa Exportar a Excel para descargarla.';

// Filas donde Excel ofrece la lista para escoger (las de productos + espacio para agregar más)
const FILAS_CON_LISTA_EXTRA = 1000;

const INSTRUCCIONES: [string, string][] = [
  ['Cómo llenar la plantilla de productos', ''],
  ['', ''],
  ['Nombre', 'Obligatorio. Así se busca en la caja y sale en el ticket.'],
  ['Código de barras', 'Opcional. Si no tiene, déjelo vacío; después se le asigna escaneándolo en la Caja.'],
  ['Categoría', 'Opcional. Vacía = "General". Si no existe, se crea.'],
  ['Precio de venta', 'Obligatorio. Por unidad, o por kilo, libra, gramo, mililitro o cc si se vende así.'],
  [
    'Costo',
    'Lo que le cuesta. Si tiene empaque, escriba lo que cuesta el empaque completo. Ejemplo: Avicur, caja de 50 a $ 1.000 → Costo 1000, Empaque Caja, Cantidad por empaque 50.',
  ],
  ['Existencia', 'Solo cuenta en productos nuevos. Vacía = 0. Para corregir la de un producto que ya existe, use "Ajustar existencia" en la app.'],
  ['Se vende por', 'Unidad (si se deja vacío; también las dosis), Kilo, Libra, Gramo, Mililitro o Centímetro (cc). Ejemplo: concentrado por kilo a $ 4.000; ivermectina por cc a $ 300.'],
  ['Empaque', 'Vacío si se compra suelto, o Caja, Bulto, Paquete, Bolsa o Frasco.'],
  ['Cantidad por empaque', 'Cuántas unidades (o kilos, libras, gramos, ml o cc) trae el empaque. Ejemplo: bulto de 40 kg → 40; frasco de 500 cc → 500.'],
  ['', ''],
  ['Al importar', 'Los productos que ya existen se reconocen por el código o por el nombre y se actualizan. Nunca se borra nada.'],
];

async function cargarExcel(): Promise<typeof import('exceljs')> {
  const mod = await import('exceljs');
  return ((mod as unknown as { default?: typeof import('exceljs') }).default ?? mod) as typeof import('exceljs');
}

const redondear = (n: number, decimales: number): number => {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
};

export interface ProductoParaExcel {
  nombre: string;
  codigoBarras?: string | null;
  categoria?: { nombre: string } | null;
  precioVenta?: number | string | null;
  precioCompra?: number | string | null;
  stockActual?: number;
  inventarioActual?: { cantidadActual: number } | null;
  ventaGranel?: boolean;
  unidadMedida?: string | null;
  empaque?: string | null;
  unidadesPorEmpaque?: number;
}

const SE_VENDE_POR_MEDIDA: Record<string, string> = { kg: 'Kilo', lb: 'Libra', g: 'Gramo', ml: 'Mililitro', cc: 'Centímetro (cc)' };

// Un producto de la app como fila de la plantilla. El costo va como en el formulario: el del empaque si tiene.
export function filaDeProducto(p: ProductoParaExcel): FilaExcel {
  const { empaque, porEmpaque } = empaqueDe(p);
  const costoUnidad = Number(p.precioCompra) || 0;
  return {
    nombre: p.nombre,
    codigoBarras: p.codigoBarras || null,
    categoria: p.categoria?.nombre ?? null,
    precioVenta: Number(p.precioVenta) || 0,
    costo: empaque ? Math.round(costoUnidad * porEmpaque) : redondear(costoUnidad, 2),
    existencia: redondear(Number(p.stockActual ?? p.inventarioActual?.cantidadActual ?? 0), 3),
    seVendePor: p.ventaGranel ? SE_VENDE_POR_MEDIDA[unidadCorta(p.unidadMedida)] ?? 'Kilo' : 'Unidad',
    empaque,
    cantidadPorEmpaque: empaque ? porEmpaque : null,
  };
}

const aArrayBuffer = (datos: ArrayBuffer | ArrayBufferView): ArrayBuffer =>
  datos instanceof ArrayBuffer
    ? datos
    : new Uint8Array(datos.buffer, datos.byteOffset, datos.byteLength).slice().buffer;

export async function crearPlantilla(filas: FilaExcel[]): Promise<ArrayBuffer> {
  const ExcelJS = await cargarExcel();
  const wb: Workbook = new ExcelJS.Workbook();
  wb.creator = 'Agroveterinaria La Villa';

  const ws = wb.addWorksheet('Productos', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = COLUMNAS.map((c) => ({ header: ENCABEZADOS[c], key: c, width: ANCHOS[c] }));
  const encabezado = ws.getRow(1);
  encabezado.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15803D' } };
  // Texto: así Excel no convierte 7702001234567 en 7,70E+12 ni le quita los ceros a "0123"
  ws.getColumn('codigoBarras').numFmt = '@';

  for (const f of filas) ws.addRow(f);

  const ultima = filas.length + 1 + FILAS_CON_LISTA_EXTRA;
  const columnaVende = ws.getColumn('seVendePor').letter;
  const columnaEmpaque = ws.getColumn('empaque').letter;
  const columnaCodigo = ws.getColumn('codigoBarras').letter;
  // Cada lista como UN rango: celda por celda, exceljs arma rangos que se pisan (G10:… y G2:…) y Excel pide reparar el archivo
  const validaciones = (ws as unknown as { dataValidations: { add(rango: string, v: DataValidation): void } }).dataValidations;
  validaciones.add(`${columnaVende}2:${columnaVende}${ultima}`, {
    type: 'list',
    allowBlank: true,
    formulae: ['"Unidad,Kilo,Libra,Gramo,Mililitro,Centímetro (cc)"'],
    showErrorMessage: true,
    errorTitle: 'Se vende por',
    error: 'Escoge Unidad, Kilo, Libra, Gramo, Mililitro o Centímetro (cc)',
  });
  validaciones.add(`${columnaEmpaque}2:${columnaEmpaque}${ultima}`, {
    type: 'list',
    allowBlank: true,
    formulae: [`"${EMPAQUES.join(',')}"`],
    showErrorMessage: true,
    errorTitle: 'Empaque',
    error: 'Escoge Caja, Bulto, Paquete, Bolsa o Frasco (o déjalo vacío si se compra suelto)',
  });
  for (let r = 2; r <= ultima; r++) ws.getCell(`${columnaCodigo}${r}`).numFmt = '@';

  const ayuda = wb.addWorksheet('Instrucciones');
  ayuda.columns = [
    { key: 'columna', width: 24 },
    { key: 'explicacion', width: 110 },
  ];
  for (const [columna, explicacion] of INSTRUCCIONES) ayuda.addRow({ columna, explicacion });
  ayuda.getRow(1).font = { bold: true, size: 14 };
  ayuda.getColumn('columna').font = { bold: true };
  ayuda.getColumn('explicacion').alignment = { wrapText: true, vertical: 'top' };

  return aArrayBuffer(await wb.xlsx.writeBuffer());
}

// Valor "plano" de una celda: fórmulas → su resultado, texto con formato → texto, vacía o solo espacios → null
function valorCelda(v: CellValue | undefined): Celda {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') return v.trim() === '' ? null : v.trim();
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('result' in v) return valorCelda(v.result as CellValue);
    if ('richText' in v) return valorCelda(v.richText.map((t) => t.text).join(''));
    if ('text' in v) return valorCelda(v.text as CellValue);
  }
  return null;
}

const CLAVE_DE_ENCABEZADO = new Map(COLUMNAS.map((c) => [normalizarTexto(ENCABEZADOS[c]).replace(/\s+/g, ' '), c]));

export async function leerPlantilla(datos: ArrayBuffer | ArrayBufferView): Promise<{ filas: FilaPlantilla[] } | { error: string }> {
  const ExcelJS = await cargarExcel();
  const wb: Workbook = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(aArrayBuffer(datos));
  } catch {
    return { error: 'No se pudo abrir el archivo. Debe ser un Excel (.xlsx).' };
  }
  const ws = wb.getWorksheet('Productos') ?? wb.worksheets[0];
  if (!ws) return { error: ERROR_NO_ES_PLANTILLA };

  // El encabezado puede no estar en la fila 1 (alguien le puso un título arriba)
  let filaEncabezado = 0;
  let columnas = new Map<number, ClaveColumna>();
  for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
    const encontradas = new Map<number, ClaveColumna>();
    ws.getRow(r).eachCell((cell, col) => {
      const t = valorCelda(cell.value);
      const clave = typeof t === 'string' ? CLAVE_DE_ENCABEZADO.get(normalizarTexto(t).replace(/\s+/g, ' ')) : undefined;
      if (clave && ![...encontradas.values()].includes(clave)) encontradas.set(col, clave);
    });
    const claves = [...encontradas.values()];
    if (claves.includes('nombre') && claves.includes('precioVenta')) {
      filaEncabezado = r;
      columnas = encontradas;
      break;
    }
  }
  if (!filaEncabezado) return { error: ERROR_NO_ES_PLANTILLA };

  const filas: FilaPlantilla[] = [];
  for (let r = filaEncabezado + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const fila: FilaPlantilla = { fila: r };
    let vacia = true;
    for (const [col, clave] of columnas) {
      let valor = valorCelda(row.getCell(col).value);
      // Un código guardado como número se vuelve el código exacto (sin 7,70E+12)
      if (clave === 'codigoBarras' && typeof valor === 'number') valor = Number.isInteger(valor) ? valor.toFixed(0) : String(valor);
      if (valor !== null) vacia = false;
      fila[clave] = valor;
    }
    if (!vacia) filas.push(fila);
  }
  return { filas };
}
