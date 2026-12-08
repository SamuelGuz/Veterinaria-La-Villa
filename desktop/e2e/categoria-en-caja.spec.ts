import { test, expect, ElectronApplication, Page } from '@playwright/test';
import { abrirApp, api, escanear, nuevoEntorno } from './helpers';

// Al escanear un producto nuevo se puede crear su categoría ahí mismo (aunque todavía no haya ninguna)
const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;

const categorias = async () => (await api(page, 'GET', '/catalogo/categorias')).body.data.map((c: { nombre: string }) => c.nombre).sort();

async function crearDesdeCaja(codigo: string, nombre: string, precio: string) {
  await escanear(page, codigo);
  await expect(page.getByTestId('codigo-desconocido-dialog')).toBeVisible();
  await page.getByTestId('opcion-crear-producto').click();
  await page.getByTestId('nuevo-nombre').fill(nombre);
  await page.getByTestId('nuevo-precio').fill(precio);
}

test.describe.serial('Categoría nueva desde la caja', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('sin categorías: se escribe una y el producto queda creado y en la venta', async () => {
    expect(await categorias()).toEqual([]);
    await crearDesdeCaja('7705428457667', 'Antipulgas Source Kill 200 ml', '18000');
    await page.getByTestId('nuevo-categoria-nombre').fill('Antipulgas');
    await page.getByTestId('nuevo-existencia').fill('5');
    await page.getByTestId('nuevo-guardar').click();
    await expect(page.getByTestId('codigo-desconocido-dialog')).toBeHidden();
    await expect(page.getByTestId('tabla-carrito')).toContainText('Antipulgas Source Kill 200 ml');
    expect(await categorias()).toEqual(['Antipulgas']);
  });

  test('con categorías: se elige una existente o "+ Nueva categoría…"', async () => {
    await crearDesdeCaja('7702000000016', 'Concentrado perro adulto 2 kg', '32000');
    await expect(page.getByTestId('nuevo-categoria').locator('option', { hasText: 'Antipulgas' })).toHaveCount(1);
    await page.getByTestId('nuevo-categoria').selectOption({ label: '+ Nueva categoría…' });
    await page.getByTestId('nuevo-categoria-nombre').fill('Alimentos');
    await page.getByTestId('nuevo-guardar').click();
    await expect(page.getByTestId('codigo-desconocido-dialog')).toBeHidden();
    await expect(page.getByTestId('tabla-carrito')).toContainText('Concentrado perro adulto 2 kg');
    expect(await categorias()).toEqual(['Alimentos', 'Antipulgas']);
  });

  test('escribir una categoría que ya existe la reutiliza (sin duplicados)', async () => {
    await crearDesdeCaja('7702000000023', 'Concentrado gato 1 kg', '21000');
    await page.getByTestId('nuevo-categoria').selectOption({ label: '+ Nueva categoría…' });
    await page.getByTestId('nuevo-categoria-nombre').fill(' alimentos ');
    await page.getByTestId('nuevo-guardar').click();
    await expect(page.getByTestId('codigo-desconocido-dialog')).toBeHidden();
    expect(await categorias()).toEqual(['Alimentos', 'Antipulgas']);
  });
});
