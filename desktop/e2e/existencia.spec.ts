import { test, expect, ElectronApplication, Page } from '@playwright/test';
import path from 'path';
import { abrirApp, api, escanear, nuevoEntorno, stock, RESULTADOS } from './helpers';

// Corregir cuántas unidades hay de verdad, desde Productos y desde la Caja
const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;
const ids: Record<string, number> = {};
const ARENA = 'Arena sanitaria gato 4 kg';
const COLLAR = 'Collar antipulgas mediano';

test.describe.serial('Ajustar la existencia de un producto', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    const cat = await api(page, 'POST', '/catalogo/categorias', { nombre: 'General' });
    for (const [nombre, codigo, cantidad] of [
      [ARENA, '7703000000011', 50],
      [COLLAR, '7703000000028', 2],
    ] as const) {
      const r = await api(page, 'POST', '/productos', { nombre, codigoBarras: codigo, precioVenta: 22000, precioCompra: 15000, categoriaId: cat.body.data.id });
      ids[nombre] = r.body.data.id;
      await api(page, 'POST', '/movimientos/lote', { items: [{ productoId: r.body.data.id, cantidad, precioUnitario: 15000 }] });
    }
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('desde Productos: tocar la existencia, escribir lo que hay y guardar', async () => {
    await page.getByRole('link', { name: 'Productos' }).click();
    await page.getByTestId(`existencia-${ids[ARENA]}`).click();

    const dialogo = page.getByTestId('ajustar-dialog');
    await expect(dialogo).toBeVisible();
    await expect(page.getByTestId('ajustar-cantidad')).toHaveValue('50');
    await page.getByTestId('ajustar-cantidad').fill('47');
    await expect(page.getByTestId('ajustar-diferencia')).toHaveText('Se restarán 3');
    await dialogo.getByRole('button', { name: 'Dañado o vencido' }).click();
    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-ajustar-existencia.png') });
    await page.getByTestId('ajustar-guardar').click();

    await expect(dialogo).toBeHidden();
    await expect(page.getByTestId(`existencia-${ids[ARENA]}`)).toContainText('47');
    expect(await stock(page, ARENA)).toBe(47);
    const movs = await api(page, 'GET', `/movimientos?productoId=${ids[ARENA]}`);
    const ajuste = movs.body.data.find((m: { tipoMovimiento: string }) => m.tipoMovimiento === 'AJUSTE');
    expect(ajuste.cantidad).toBe(-3);
    expect(ajuste.notas).toContain('Dañado o vencido');
  });

  test('en Movimientos el ajuste que resta se ve en negativo y con su motivo', async () => {
    await page.getByRole('link', { name: 'Movimientos' }).click();
    const fila = page.getByRole('row', { name: /Ajuste/ }).filter({ hasText: ARENA });
    await expect(fila).toContainText('−3');
    await expect(fila).not.toContainText('+3');
    await expect(fila).toContainText('Dañado o vencido (50 → 47)');

    // El buscador encuentra por nombre de producto (la compra y el ajuste de la arena)
    await page.getByPlaceholder('Buscar producto o usuario...').fill('arena');
    await expect(page.locator('tbody tr')).toHaveCount(2);
    await expect(page.locator('tbody')).not.toContainText(COLLAR);
  });

  test('desde la Caja: si no alcanza la existencia, se corrige ahí mismo sin perder la venta', async () => {
    await page.getByRole('link', { name: 'Caja' }).click();
    await escanear(page, '3*7703000000028');
    const renglon = page.getByTestId(`renglon-${ids[COLLAR]}`);
    await expect(renglon).toContainText('Solo hay 2');
    await expect(page.getByTestId('boton-cobrar')).toBeDisabled();
    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-caja-sin-existencia.png') });

    await renglon.getByRole('button', { name: 'Corregir existencia' }).click();
    await page.getByTestId('ajustar-cantidad').fill('5');
    await expect(page.getByTestId('ajustar-diferencia')).toHaveText('Se sumarán 3');
    await page.getByTestId('ajustar-guardar').click();

    await expect(renglon).not.toContainText('Solo hay');
    await expect(page.getByTestId(`cantidad-${ids[COLLAR]}`)).toHaveText('3');
    await expect(page.getByTestId('boton-cobrar')).toBeEnabled();
    expect(await stock(page, COLLAR)).toBe(5);
  });
});
