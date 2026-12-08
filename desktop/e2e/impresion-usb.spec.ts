import { test, expect, ElectronApplication, Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { abrirApp, api, escanear, nuevoEntorno, RESULTADOS } from './helpers';

// Impresión directa por USB (sin driver). Un archivo hace de impresora para no gastar papel.
const entorno = nuevoEntorno();
const impresoraFalsa = path.join(path.dirname(entorno.dataDir), 'impresora-usb.bin');
let app: ElectronApplication;
let page: Page;

// Interpreta los comandos ESC/POS recibidos: imágenes GS v 0 y si termina con corte
function leerEscPos(datos: Buffer) {
  const bandas: { ancho: number; alto: number; inicio: number }[] = [];
  for (let i = 0; i < datos.length - 8; i++) {
    if (datos[i] === 0x1d && datos[i + 1] === 0x76 && datos[i + 2] === 0x30 && datos[i + 3] === 0x00) {
      const ancho = (datos[i + 4] + datos[i + 5] * 256) * 8;
      const alto = datos[i + 6] + datos[i + 7] * 256;
      bandas.push({ ancho, alto, inicio: i + 8 });
      i += 8 + (ancho / 8) * alto - 1;
    }
  }
  const corte = datos.subarray(datos.length - 4).equals(Buffer.from([0x1d, 0x56, 0x42, 0x00]));
  return { bandas, corte, alto: bandas.reduce((s, b) => s + b.alto, 0) };
}

// Guarda lo recibido como PNG (lo que saldría en papel) para revisarlo a ojo
async function guardarComoImagen(datos: Buffer, nombre: string) {
  const { bandas } = leerEscPos(datos);
  const ancho = bandas[0].ancho;
  const alto = bandas.reduce((s, b) => s + b.alto, 0);
  const bits: number[] = [];
  for (const b of bandas) bits.push(...datos.subarray(b.inicio, b.inicio + (b.ancho / 8) * b.alto));
  const png = await app.evaluate(
    ({ nativeImage }, { bits, ancho, alto }) => {
      const px = Buffer.alloc(ancho * alto * 4, 255);
      for (let i = 0; i < ancho * alto; i++) {
        if (bits[i >> 3] & (0x80 >> (i & 7))) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 0;
      }
      return nativeImage.createFromBitmap(px, { width: ancho, height: alto }).toPNG().toString('base64');
    },
    { bits, ancho, alto }
  );
  fs.mkdirSync(RESULTADOS, { recursive: true });
  fs.writeFileSync(path.join(RESULTADOS, nombre), Buffer.from(png, 'base64'));
}

// La impresora falsa se vacía antes de cada trabajo (una real recibe un flujo, no sobrescribe)
async function esperarImpresion() {
  await expect
    .poll(() => {
      const datos = fs.readFileSync(impresoraFalsa);
      return datos.length > 0 && leerEscPos(datos).corte;
    }, { timeout: 30000 })
    .toBe(true);
  return fs.readFileSync(impresoraFalsa);
}

test.describe.serial('Impresión directa por USB', () => {
  test.beforeAll(async () => {
    fs.mkdirSync(path.dirname(impresoraFalsa), { recursive: true });
    fs.writeFileSync(impresoraFalsa, '');
    ({ app, page } = await abrirApp(entorno, {
      VLV_USB_IMPRESORAS: JSON.stringify([{ ruta: impresoraFalsa, nombre: 'Térmica de prueba' }]),
    }));
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    const cat = await api(page, 'POST', '/catalogo/categorias', { nombre: 'General' });
    const p = await api(page, 'POST', '/productos', { nombre: 'Arena sanitaria gato 4 kg', codigoBarras: '7704000000014', precioVenta: 22000, categoriaId: cat.body.data.id });
    await api(page, 'POST', '/movimientos/lote', { items: [{ productoId: p.body.data.id, cantidad: 10, precioUnitario: 15000 }] });
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('la impresora USB aparece en Configuración y no pide "imprimir directo"', async () => {
    await page.getByRole('link', { name: 'Configuración' }).click();
    await expect(page.locator('#impresora option', { hasText: 'Térmica de prueba (USB directo)' })).toHaveCount(1);
    await expect(page.getByText('Imprimir directo, sin preguntar')).toHaveCount(0);
  });

  test('al cobrar, el ticket sale por USB como imagen de 80 mm y se corta', async () => {
    await page.getByRole('link', { name: 'Caja' }).click();
    await escanear(page, '2*7704000000014');
    await page.keyboard.press('F2');
    await page.getByTestId('pago-con').fill('50000');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('ultima-venta')).toContainText('Folio #1');

    const datos = await esperarImpresion();
    expect([...datos.subarray(0, 2)]).toEqual([0x1b, 0x40]);
    const { bandas, alto, corte } = leerEscPos(datos);
    expect(bandas.length).toBeGreaterThan(1);
    expect(bandas.every((b) => b.ancho === 576)).toBe(true);
    expect(alto).toBeGreaterThan(800);
    expect(corte).toBe(true);
    await guardarComoImagen(datos, 'ticket-usb-venta.png');
  });

  test('el ticket de prueba de Configuración también sale por USB', async () => {
    fs.writeFileSync(impresoraFalsa, '');
    await page.getByRole('link', { name: 'Configuración' }).click();
    await page.getByTestId('ticket-prueba').click();
    await expect(page.getByText('Ticket de prueba enviado', { exact: true })).toBeVisible();
    const datos = await esperarImpresion();
    expect(leerEscPos(datos).bandas.every((b) => b.ancho === 576)).toBe(true);
    await guardarComoImagen(datos, 'ticket-usb-prueba.png');
  });
});
