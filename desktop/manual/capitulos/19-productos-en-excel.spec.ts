import { test, expect } from '@playwright/test';
import ExcelJS from 'exceljs';
import fs from 'fs';
import path from 'path';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'Si tiene muchos productos, no hace falta crearlos uno por uno: puede cargarlos todos desde un archivo de Excel.',
  exportar: 'Entre a Productos y haga clic en «Exportar a Excel». La app arma una plantilla con todos sus productos.',
  guardar: 'Windows le pregunta dónde guardar el archivo. Ya viene en la carpeta Descargas: solo haga clic en Guardar.',
  plantilla: 'Abra el archivo en Excel. Cada fila es un producto, y cada columna es un dato: nombre, código de barras, categoría, precio de venta, costo, existencia, si se vende por unidad o por kilo, y el empaque.',
  costo: 'Si el producto viene en caja o en bulto, el costo es el de la caja o el bulto completo, igual que en el formulario de Productos.',
  editar: 'Cambie los precios que quiera y agregue una fila por cada producto nuevo. No cambie los títulos de la primera fila. Al terminar, guarde el archivo.',
  importar: 'Vuelva a la app, haga clic en «Importar desde Excel» y elija el archivo que guardó.',
  resumen: 'Antes de guardar nada, la app le muestra qué va a pasar: cuántos productos se crean, cuántos cambian y cuántos quedan igual.',
  problema: 'Si una fila tiene un problema, la app le dice cuál fila y por qué. Esa fila no se importa: corríjala en el Excel y vuelva a importar.',
  existencia: 'La existencia solo cuenta para los productos nuevos. Para corregir la de un producto que ya existe, use «Ajustar existencia».',
  confirmar: 'Si todo está bien, haga clic en «Importar».',
  listo: 'Listo. El producto nuevo ya aparece en la lista, con su existencia inicial.',
  repetir: 'Puede hacer esto cuantas veces quiera: los productos que ya existen se actualizan, no se repiten.',
  despedida: 'En el último video verá cómo vender por libra, por gramo, por mililitro o por centímetro.',
};

// Así se ve la plantilla abierta en Excel (los mismos títulos de columna)
const celda = 'border:1px solid #d1d5db;padding:3px 5px;';
const fila = (valores: string[]) => `<tr>${valores.map((v) => `<td style="${celda}">${v}</td>`).join('')}</tr>`;
const PLANTILLA = `<div style="font-size:19px;margin-bottom:8px">Así se ve la plantilla en Excel:</div>
<table style="border-collapse:collapse;font-size:12px;font-weight:500;background:#fff;line-height:1.2">
<tr>${['Nombre', 'Código de barras', 'Categoría', 'Precio de venta', 'Costo', 'Existencia', 'Se vende por', 'Empaque', 'Cantidad por empaque']
  .map((t) => `<th style="${celda}background:#15803d;color:#fff;font-weight:700">${t}</th>`)
  .join('')}</tr>
${fila(['Ivermectina 1% x 50 ml', COD.ivermectina, 'Antiparasitarios', '14000', '9500', '18', 'Unidad', '', ''])}
${fila(['Jeringa desechable 5 ml', COD.jeringa, 'Insumos', '800', '35000', '230', 'Unidad', 'Caja', '100'])}
${fila(['Concentrado pollo engorde', COD.concentrado, 'Alimentos y concentrados', '3200', '96000', '120', 'Kilo', 'Bulto', '40'])}
</table>`;

test('Capítulo 19: Productos en Excel', async () => {
  const d = new Director({
    numero: 19,
    id: '19-productos-en-excel',
    titulo: 'Productos en Excel',
    resumen: 'Exportar la plantilla, llenarla en Excel e importar muchos productos de una vez.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.exportar, async () => {
    await d.clic(p.getByRole('link', { name: 'Productos' }), 'Productos');
    await d.pausa(0.6);
    await d.clic(p.getByTestId('exportar-excel'), 'Exportar a Excel');
  }, { retraso: 0.8 });
  // El archivo queda en la carpeta de descargas de la grabación
  let archivo = '';
  await expect
    .poll(() => {
      archivo = fs.readdirSync(d.entorno.descargasDir).find((f) => f.endsWith('.xlsx')) ?? '';
      return archivo;
    }, { timeout: 15_000 })
    .not.toBe('');
  const ruta = path.join(d.entorno.descargasDir, archivo);
  await d.di(G.guardar, () => d.aviso('Windows pregunta dónde guardarlo: ya viene en <b>Descargas</b>. Haga clic en <b>Guardar</b>.'));
  await d.aviso(null);
  // El puntero se aparta para no tapar el ejemplo de la plantilla
  await d.di(G.plantilla, async () => {
    await d.moverA(1150, 600);
    await d.aviso(PLANTILLA);
  }, { retraso: 0.6 });
  await d.di(G.costo);
  await d.aviso(null);

  // Lo que la persona cambia en Excel: un precio, un producto nuevo, otra existencia y una fila sin precio
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(ruta);
  const ws = wb.getWorksheet('Productos')!;
  let ultima = 1;
  ws.eachRow((row, n) => {
    if (row.getCell(1).value) ultima = n;
    if (row.getCell(1).value === 'Ivermectina 1% x 50 ml') row.getCell(4).value = 15000;
    if (row.getCell(1).value === 'Penicilina 4 millones') row.getCell(6).value = 10;
  });
  // Justo debajo del último producto, como lo haría una persona (no al final de las filas con formato)
  ws.getRow(ultima + 1).values = ['Avicur tableta', null, 'Medicamentos', 1500, 45000, 100, 'Unidad', 'Caja', 50];
  ws.getRow(ultima + 2).values = ['Vacuna triple aviar', null, 'Medicamentos', null, 30000, null, 'Unidad', null, null];
  await wb.xlsx.writeFile(ruta);
  await d.di(G.editar, () => d.aviso('Ejemplo: le subimos el precio a la <b>Ivermectina</b> y agregamos <b>Avicur tableta</b>, en caja de 50.'));
  await d.aviso(null);

  await d.di(G.importar, async () => {
    await d.apuntar(p.getByTestId('importar-excel'), 'Elija el archivo');
    await d.pausa(1.2);
    await d.soltar();
    await p.getByTestId('importar-archivo').setInputFiles(ruta);
  }, { retraso: 2 });
  const resumen = p.getByTestId('importar-resumen');
  await expect(resumen).toBeVisible({ timeout: 30_000 });
  await d.di(G.resumen, () => d.apuntar(resumen, '1 nuevo y 1 con cambios'));
  await d.captura('resumen', 'Lo que va a pasar antes de importar');
  await d.soltar();
  await d.di(G.problema, () => d.apuntar(p.getByTestId('importar-problemas'), 'Fila con problema'));
  await d.soltar();
  await d.di(G.existencia, () => d.apuntar(p.getByText(/otra\s+existencia en el Excel/), 'No se cambia'));
  await d.soltar();
  await d.di(G.confirmar, () => d.clic(p.getByTestId('importar-confirmar'), 'Importar'), { retraso: 1 });
  const nuevo = p.getByRole('row', { name: /Avicur tableta/ });
  await expect(nuevo).toBeVisible({ timeout: 30_000 });
  await d.di(G.listo, () => d.apuntar(nuevo, 'Producto nuevo'));
  await d.captura('importado', 'El producto nuevo en la lista');
  await d.soltar();
  await d.di(G.repetir);
  await d.terminar(
    [
      '«Exportar a Excel» descarga la plantilla con sus productos.',
      'Cambie precios o agregue filas, y guarde.',
      '«Importar desde Excel» muestra qué va a pasar antes de guardar.',
      'La existencia solo cuenta para productos nuevos.',
    ],
    G.despedida
  );
});
