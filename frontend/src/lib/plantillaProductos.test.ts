import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { crearPlantilla, filaDeProducto, leerPlantilla, FilaExcel } from './plantillaProductos';

// Arma un .xlsx "a mano", como lo dejaría alguien que editó el archivo en Excel
async function libro(filas: unknown[][], hoja = 'Hoja1'): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(hoja);
  filas.forEach((valores, i) => {
    valores.forEach((v, j) => {
      if (v !== undefined) ws.getCell(i + 1, j + 1).value = v as ExcelJS.CellValue;
    });
  });
  const b = await wb.xlsx.writeBuffer();
  return new Uint8Array(b as ArrayBuffer).slice().buffer;
}

const guantes: FilaExcel = {
  nombre: 'Guantes guadaña',
  codigoBarras: '0123',
  categoria: 'Accesorios',
  precioVenta: 6000,
  costo: 3000,
  existencia: 14,
  seVendePor: 'Unidad',
  empaque: null,
  cantidadPorEmpaque: null,
};
const concentrado: FilaExcel = {
  nombre: 'Concentrado pollo',
  codigoBarras: null,
  categoria: 'Alimentos',
  precioVenta: 4000,
  costo: 120000,
  existencia: 12.5,
  seVendePor: 'Kilo',
  empaque: 'Bulto',
  cantidadPorEmpaque: 40,
};

describe('plantilla de productos en Excel', () => {
  it('exportar y volver a leer da las mismas filas', async () => {
    const datos = await crearPlantilla([guantes, concentrado]);

    expect(await leerPlantilla(datos)).toEqual({
      filas: [
        { fila: 2, ...guantes },
        { fila: 3, ...concentrado },
      ],
    });
  });

  it('filaDeProducto: costo del empaque redondeado a pesos y "Se vende por"', () => {
    expect(
      filaDeProducto({
        nombre: 'Forza X60',
        codigoBarras: null,
        categoria: { nombre: 'General' },
        precioVenta: '250',
        precioCompra: '91.67',
        stockActual: 30,
        ventaGranel: false,
        empaque: 'Caja',
        unidadesPorEmpaque: 60,
      })
    ).toEqual({
      nombre: 'Forza X60',
      codigoBarras: null,
      categoria: 'General',
      precioVenta: 250,
      costo: 5500,
      existencia: 30,
      seVendePor: 'Unidad',
      empaque: 'Caja',
      cantidadPorEmpaque: 60,
    });

    expect(
      filaDeProducto({
        nombre: 'Concentrado',
        codigoBarras: '7702',
        categoria: { nombre: 'Alimentos' },
        precioVenta: 4000,
        precioCompra: 333.33,
        inventarioActual: { cantidadActual: 12.5 },
        ventaGranel: true,
        empaque: null,
        unidadesPorEmpaque: 1,
      })
    ).toMatchObject({ seVendePor: 'Kilo', costo: 333.33, existencia: 12.5, empaque: null, cantidadPorEmpaque: null });
  });

  it('"Se vende por" sale como Kilo, Libra o Gramo según la unidad', () => {
    const base = { precioVenta: 1000, ventaGranel: true };
    expect(filaDeProducto({ ...base, nombre: 'Concentrado', unidadMedida: 'kg' }).seVendePor).toBe('Kilo');
    expect(filaDeProducto({ ...base, nombre: 'Sal mineralizada', unidadMedida: 'lb' }).seVendePor).toBe('Libra');
    expect(filaDeProducto({ ...base, nombre: 'Semilla de pasto', unidadMedida: 'g' }).seVendePor).toBe('Gramo');
    expect(filaDeProducto({ ...base, nombre: 'Viejo', unidadMedida: 'kilogramos' }).seVendePor).toBe('Kilo');
    expect(filaDeProducto({ ...base, nombre: 'Melaza', unidadMedida: 'ml' }).seVendePor).toBe('Mililitro');
    expect(filaDeProducto({ ...base, nombre: 'Ivermectina', unidadMedida: 'cc', empaque: 'Frasco', unidadesPorEmpaque: 500 })).toMatchObject({
      seVendePor: 'Centímetro (cc)',
      empaque: 'Frasco',
      cantidadPorEmpaque: 500,
    });
  });

  it('reconoce las columnas en otro orden, en mayúsculas o sin tildes, con una fila de título arriba', async () => {
    const datos = await libro([
      ['Inventario de la tienda'],
      [],
      [' nombre ', 'PRECIO DE VENTA', 'Codigo de barras', 'categoria', 'Notas'],
      ['Collar', 7000, '7703', 'Accesorios', 'revisar'],
    ]);

    expect(await leerPlantilla(datos)).toEqual({
      filas: [{ fila: 4, nombre: 'Collar', precioVenta: 7000, codigoBarras: '7703', categoria: 'Accesorios' }],
    });
  });

  it('lee fórmulas, texto con formato, números escritos como texto y códigos guardados como número sin perder dígitos', async () => {
    const datos = await libro([
      ['Nombre', 'Precio de venta', 'Costo', 'Código de barras', 'Existencia'],
      [{ richText: [{ text: 'Laz' }, { text: 'o' }] }, { formula: '1500*2', result: 3000 }, '$ 4.000', 7702001234567, '   '],
    ]);

    expect(await leerPlantilla(datos)).toEqual({
      filas: [{ fila: 2, nombre: 'Lazo', precioVenta: 3000, costo: '$ 4.000', codigoBarras: '7702001234567', existencia: null }],
    });
  });

  it('salta filas vacías y conserva el número de fila de Excel', async () => {
    const datos = await libro([
      ['Nombre', 'Precio de venta'],
      ['Collar', 7000],
      [],
      ['   ', null],
      ['Lazo', 3000],
    ]);

    const r = await leerPlantilla(datos);
    expect('filas' in r && r.filas.map((f) => [f.fila, f.nombre])).toEqual([
      [2, 'Collar'],
      [5, 'Lazo'],
    ]);
  });

  it('un archivo sin las columnas Nombre y Precio de venta da un error que dice cómo conseguir la plantilla', async () => {
    const datos = await libro([
      ['PRODUCTO', 'CANTIDAD', 'VENTA'],
      ['Collar', 3, 7000],
    ]);

    const r = await leerPlantilla(datos);
    expect(r).toEqual({ error: expect.stringMatching(/Exportar a Excel/) });
  });

  it('la plantilla trae listas para escoger en "Se vende por" y "Empaque", y el código como texto', async () => {
    const datos = await crearPlantilla([]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(datos);
    const ws = wb.getWorksheet('Productos')!;

    expect(ws.getCell('G2').dataValidation).toMatchObject({ type: 'list', formulae: ['"Unidad,Kilo,Libra,Gramo,Mililitro,Centímetro (cc)"'] });
    expect(ws.getCell('H500').dataValidation).toMatchObject({ type: 'list', formulae: ['"Caja,Bulto,Paquete,Bolsa,Frasco"'] });
    expect(ws.getCell('B2').numFmt).toBe('@');
    expect(ws.getRow(1).values).toEqual([
      undefined,
      'Nombre',
      'Código de barras',
      'Categoría',
      'Precio de venta',
      'Costo',
      'Existencia',
      'Se vende por',
      'Empaque',
      'Cantidad por empaque',
    ]);
    expect(wb.getWorksheet('Instrucciones')).toBeDefined();
  });

  it('cada lista para escoger es un solo rango (rangos que se pisan hacen que Excel pida reparar el archivo)', async () => {
    const datos = await crearPlantilla([guantes, concentrado]);
    const zip = await JSZip.loadAsync(datos);
    const hoja = await zip.file('xl/worksheets/sheet1.xml')!.async('string');

    const rangos = [...hoja.matchAll(/<dataValidation [^>]*sqref="([^"]+)"/g)].map((m) => m[1]).sort();
    expect(rangos).toEqual(['G2:G1003', 'H2:H1003']);
  });
});
