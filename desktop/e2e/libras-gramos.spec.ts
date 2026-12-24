import { test, expect, ElectronApplication, Page } from '@playwright/test';
import path from 'path';
import { abrirApp, api, guardarEvidencia, impresiones, interceptarImpresion, nuevoEntorno, stock, RESULTADOS } from './helpers';

// No todo se vende por kilo: también por libra y por gramo, igual de fácil
const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;
const SAL = 'Sal mineralizada ganado';
const SEMILLA = 'Semilla pasto brachiaria';
const ids: Record<string, number> = {};

// Intl pone un espacio duro entre "$" y el número en es-CO
const cop = (texto: string) => texto.replace(/\$ /g, '$\u00a0');

const buscarProducto = async (nombre: string) =>
  (await api(page, 'GET', `/productos?limit=1000&search=${encodeURIComponent(nombre)}`)).body.data[0];

test.describe.serial('Por libra y por gramo', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    await interceptarImpresion(app);
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    await api(page, 'POST', '/catalogo/categorias', { nombre: 'Agro' });
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('productos → nuevo: sal por libra, comprada en bulto de 80 libras', async () => {
    await page.getByRole('link', { name: 'Productos' }).click();
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.locator('#nombre').fill(SAL);
    await dialogo.getByText('Seleccionar categoría').click();
    await page.getByRole('option', { name: 'Agro' }).click();

    await page.getByTestId('producto-se-vende-libra').click();
    await expect(page.getByTestId('producto-se-vende-libra')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('producto-se-vende-kilo')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('producto-empaque').selectOption('Bulto');
    await page.getByTestId('producto-por-empaque').fill('80');
    await expect(dialogo.getByText('lb', { exact: true })).toBeVisible();
    await page.getByTestId('producto-costo').fill('160000');
    await expect(page.getByTestId('producto-costo-unidad')).toHaveText(cop('→ cada libra te cuesta $ 2.000'));
    await expect(dialogo.getByText('Precio de venta por libra *')).toBeVisible();
    await page.getByTestId('producto-precio').fill('2500');
    await expect(page.getByTestId('producto-ganancia')).toHaveText(cop('→ ganas $ 500 por libra'));
    await page.screenshot({ path: path.join(RESULTADOS, 'libra-producto-nuevo.png') });
    await page.getByRole('button', { name: 'Crear Producto' }).click();
    await expect(dialogo).toBeHidden();

    const p = await buscarProducto(SAL);
    expect(p).toMatchObject({ ventaGranel: true, unidadMedida: 'lb', empaque: 'Bulto', unidadesPorEmpaque: 80 });
    expect(Number(p.precioCompra)).toBe(2000);
    expect(Number(p.precioVenta)).toBe(2500);
    ids[SAL] = p.id;
    await expect(page.getByTestId(`existencia-${p.id}`)).toContainText('0 lb');
  });

  test('productos → nuevo: semilla por gramo, suelta', async () => {
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.locator('#nombre').fill(SEMILLA);
    await dialogo.getByText('Seleccionar categoría').click();
    await page.getByRole('option', { name: 'Agro' }).click();

    await page.getByTestId('producto-se-vende-gramo').click();
    await expect(dialogo.getByText('Costo por gramo', { exact: true })).toBeVisible();
    await page.getByTestId('producto-costo').fill('30');
    await page.getByTestId('producto-precio').fill('50');
    await expect(page.getByTestId('producto-ganancia')).toHaveText(cop('→ ganas $ 20 por gramo'));
    await page.getByRole('button', { name: 'Crear Producto' }).click();
    await expect(dialogo).toBeHidden();

    const p = await buscarProducto(SEMILLA);
    expect(p).toMatchObject({ ventaGranel: true, unidadMedida: 'g', empaque: null });
    ids[SEMILLA] = p.id;
  });

  test('al editar, la sal sigue marcada "Por libra"', async () => {
    await page.getByRole('row', { name: new RegExp(SAL) }).getByRole('button').last().click();
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await expect(page.getByTestId('producto-se-vende-libra')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('producto-por-empaque')).toHaveValue('80');
    await expect(page.getByTestId('producto-costo')).toHaveValue('160000');
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('caja: pregunta cuántas libras y cuántos gramos, cobra y el ticket lo dice', async () => {
    const e = await api(page, 'POST', '/movimientos/lote', {
      items: [
        { productoId: ids[SAL], cantidad: 80, precioUnitario: 2000 },
        { productoId: ids[SEMILLA], cantidad: 40000, precioUnitario: 30 },
      ],
    });
    expect(e.status).toBe(201);
    await page.getByRole('link', { name: 'Caja' }).click();
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();

    await page.keyboard.type('sal min');
    await expect(page.getByTestId('sugerencia').first()).toContainText(cop('$ 2.500/lb'));
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cantidad-dialog')).toContainText('¿Cuántas libras?');
    await expect(page.getByTestId('cantidad-dialog')).toContainText(cop('$ 2.500 / lb'));
    await page.getByTestId('cantidad-input').fill('2,5');
    await expect(page.getByTestId('cantidad-dialog')).toContainText(cop('$ 6.250'));
    await page.screenshot({ path: path.join(RESULTADOS, 'libra-cuantas.png') });
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cantidad-${ids[SAL]}`)).toHaveText('2,5lb');

    await page.keyboard.type('semilla');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cantidad-dialog')).toContainText('¿Cuántos gramos?');
    await page.getByTestId('cantidad-input').fill('12000');
    await expect(page.getByTestId('cantidad-dialog')).not.toContainText('demasiado grande');
    await page.screenshot({ path: path.join(RESULTADOS, 'gramo-cuantos.png') });
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cantidad-${ids[SEMILLA]}`)).toHaveText('12.000g');
    await expect(page.getByTestId('caja-total')).toHaveText(cop('$ 606.250'));
    await page.screenshot({ path: path.join(RESULTADOS, 'libra-gramo-caja.png') });

    await page.keyboard.press('F2');
    await expect(page.getByTestId('cobrar-dialog')).toBeVisible();
    await page.getByTestId('pago-con').fill('610000');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('ultima-venta')).toContainText('Folio #1');

    expect(await stock(page, SAL)).toBe(77.5);
    expect(await stock(page, SEMILLA)).toBe(28000);
    await expect.poll(async () => (await impresiones(app)).length).toBe(1);
    const [ticket] = await impresiones(app);
    guardarEvidencia('ticket-libra-gramo', ticket);
    expect(ticket.desborda).toEqual([]);
    for (const texto of [cop('2,5 lb x $ 2.500/lb'), cop('12.000 g x $ 50/g'), cop('$ 606.250')]) {
      expect(ticket.texto).toContain(texto);
    }
  });
});
