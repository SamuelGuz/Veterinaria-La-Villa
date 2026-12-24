import { test, expect, ElectronApplication, Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { abrirApp, api, nuevoEntorno } from './helpers';

// Productos en Excel: exportar la plantilla, importarla de vuelta y avisar los problemas
const entorno = nuevoEntorno();
const descargas = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv descargas ñ '));
const archivos = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv excel ñ '));
let app: ElectronApplication;
let page: Page;

const ENCABEZADOS = ['Nombre', 'Código de barras', 'Categoría', 'Precio de venta', 'Costo', 'Existencia', 'Se vende por', 'Empaque', 'Cantidad por empaque'];

async function escribirExcel(nombre: string, filas: unknown[][]): Promise<string> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Productos');
  for (const f of filas) ws.addRow(f);
  const destino = path.join(archivos, nombre);
  await wb.xlsx.writeFile(destino);
  return destino;
}

async function esperarDescarga(): Promise<string> {
  let archivo: string | undefined;
  await expect
    .poll(() => {
      archivo = fs.readdirSync(descargas).find((f) => f.endsWith('.xlsx'));
      return archivo;
    }, { timeout: 15_000 })
    .toBeTruthy();
  return path.join(descargas, archivo!);
}

const productos = async () => (await api(page, 'GET', '/productos?limit=1000')).body.data as { nombre: string; stockActual: number }[];

test.describe.serial('Productos en Excel', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno, { VLV_DESCARGAS_DIR: descargas }));
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    const cat = await api(page, 'POST', '/catalogo/categorias', { nombre: 'Accesorios' });
    for (const p of [
      { nombre: 'Collar antipulgas perro', precioVenta: 7000, precioCompra: 5000, codigoBarras: '7703000000011' },
      { nombre: 'Concentrado pollo', precioVenta: 4000, precioCompra: 3000, ventaGranel: true, unidadMedida: 'kg', empaque: 'Bulto', unidadesPorEmpaque: 40 },
    ]) {
      expect((await api(page, 'POST', '/productos', { ...p, categoriaId: cat.body.data.id })).status).toBe(201);
    }
    await page.reload();
    await page.getByRole('link', { name: 'Productos' }).click();
    await expect(page.getByText('Collar antipulgas perro')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('exportar guarda la plantilla y reimportarla da "Sin cambios"', async () => {
    await page.getByTestId('exportar-excel').click();
    const archivo = await esperarDescarga();
    expect(path.basename(archivo)).toMatch(/^Productos La Villa \d{4}-\d{2}-\d{2}\.xlsx$/);

    await page.getByTestId('importar-archivo').setInputFiles(archivo);

    await expect(page.getByTestId('importar-resumen')).toContainText('Sin cambios 2');
    await expect(page.getByTestId('importar-resumen')).toContainText('Se crean 0');
    await expect(page.getByTestId('importar-confirmar')).toBeDisabled();
    await page.getByTestId('importar-cancelar').click();
    await expect(page.getByTestId('importar-resumen')).toBeHidden();
  });

  test('importar muestra los problemas y guarda las filas buenas', async () => {
    const archivo = await escribirExcel('nuevos.xlsx', [
      ENCABEZADOS,
      ['Arena gato 4 kg', null, null, 25000, 18000, 7],
      ['Bebedero aves 8 litros', null, 'Avicultura', 26000, 20000],
      ['Lazo', null, null, '$ 3.800', '1.000'],
      ['Sin precio', null, null, null, 1000],
      ['Por litro', null, null, 15000, 10000, null, 'Litro'],
    ]);

    await page.getByTestId('importar-archivo').setInputFiles(archivo);

    const resumen = page.getByTestId('importar-resumen');
    await expect(resumen).toContainText('Se crean 3');
    await expect(resumen).toContainText('Con problemas 2');
    const problemas = page.getByTestId('importar-problemas');
    await expect(problemas).toContainText('Fila 5');
    await expect(problemas).toContainText('Sin precio');
    await expect(problemas).toContainText('Fila 6');
    await expect(problemas).toContainText('Unidad, Kilo, Libra, Gramo, Mililitro o Centímetro (cc)');

    await page.getByTestId('importar-confirmar').click();

    await expect(page.getByRole('region', { name: /Notifications/ })).toContainText('3 nuevos');
    await expect(page.getByTestId('importar-resumen')).toBeHidden();
    await expect(page.getByText('Arena gato 4 kg')).toBeVisible();
    await expect(page.getByText('Bebedero aves 8 litros')).toBeVisible();
    const lista = await productos();
    expect(lista.map((p) => p.nombre).sort()).toEqual(['Arena gato 4 kg', 'Bebedero aves 8 litros', 'Collar antipulgas perro', 'Concentrado pollo', 'Lazo']);
    expect(lista.find((p) => p.nombre === 'Arena gato 4 kg')?.stockActual).toBe(7);

    await page.getByRole('link', { name: 'Movimientos' }).click();
    await expect(page.getByRole('row', { name: /Arena gato 4 kg/ })).toContainText('Existencia inicial (importado de Excel)');
    await page.getByRole('link', { name: 'Productos' }).click();
  });

  test('un Excel que no es la plantilla avisa y no guarda nada', async () => {
    const archivo = await escribirExcel('viejo.xlsx', [
      ['PRODUCTO', 'CANTIDAD', 'PRECIO COMPRA', 'VENTA'],
      ['Guantes de cuero', 2, 10000, 30000],
    ]);

    await page.getByTestId('importar-archivo').setInputFiles(archivo);

    await expect(page.getByRole('region', { name: /Notifications/ })).toContainText('Exportar a Excel');
    await expect(page.getByTestId('importar-resumen')).toBeHidden();
    expect(await productos()).toHaveLength(5);
  });
});
