import { test, expect, ElectronApplication, Page } from '@playwright/test';
import path from 'path';
import { abrirApp, api, guardarEvidencia, impresiones, interceptarImpresion, nuevoEntorno, stock, RESULTADOS } from './helpers';

// Líquidos que se venden por partes: por mililitro o por centímetro (cc), comprados en frasco
const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;
const IVER = 'Ivermectina 1% por cc';
const MELAZA = 'Melaza por mililitro';
const ids: Record<string, number> = {};

// Intl pone un espacio duro entre "$" y el número en es-CO
const cop = (texto: string) => texto.replace(/\$ /g, '$\u00a0');

const buscarProducto = async (nombre: string) =>
  (await api(page, 'GET', `/productos?limit=1000&search=${encodeURIComponent(nombre)}`)).body.data[0];

test.describe.serial('Por mililitro y por cc', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    await interceptarImpresion(app);
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    await api(page, 'POST', '/catalogo/categorias', { nombre: 'Medicamentos' });
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('productos → nuevo: ivermectina por cc, comprada en frasco de 500', async () => {
    await page.getByRole('link', { name: 'Productos' }).click();
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.locator('#nombre').fill(IVER);
    await dialogo.getByText('Seleccionar categoría').click();
    await page.getByRole('option', { name: 'Medicamentos' }).click();

    // Las opciones vienen agrupadas: lo que se cuenta, lo que se pesa y lo que se mide
    for (const grupo of ['Se cuenta', 'Se pesa', 'Se mide']) {
      await expect(dialogo.getByText(grupo, { exact: true })).toBeVisible();
    }
    await page.getByTestId('producto-se-vende-cc').click();
    await expect(page.getByTestId('producto-se-vende-cc')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('producto-se-vende-unidad')).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('producto-pista-empaque')).toHaveText('¿Lo compras en frasco? Elige «Frasco» arriba y escribe aquí lo que te costó el frasco.');
    await page.getByTestId('producto-empaque').selectOption('Frasco');
    await page.getByTestId('producto-por-empaque').fill('500');
    await expect(dialogo.getByText('cc', { exact: true })).toBeVisible();
    await expect(dialogo.getByText('Costo del frasco', { exact: true })).toBeVisible();
    await page.getByTestId('producto-costo').fill('60000');
    await expect(page.getByTestId('producto-costo-unidad')).toHaveText(cop('→ cada cc te cuesta $ 120'));
    await expect(dialogo.getByText('Precio de venta por cc *')).toBeVisible();
    await page.getByTestId('producto-precio').fill('300');
    await expect(page.getByTestId('producto-ganancia')).toHaveText(cop('→ ganas $ 180 por cc'));
    await page.screenshot({ path: path.join(RESULTADOS, 'cc-producto-nuevo.png') });
    await page.getByRole('button', { name: 'Crear Producto' }).click();
    await expect(dialogo).toBeHidden();

    const p = await buscarProducto(IVER);
    expect(p).toMatchObject({ ventaGranel: true, unidadMedida: 'cc', empaque: 'Frasco', unidadesPorEmpaque: 500 });
    expect(Number(p.precioCompra)).toBe(120);
    ids[IVER] = p.id;
    await expect(page.getByTestId(`existencia-${p.id}`)).toContainText('0 cc');
  });

  test('productos → nuevo: melaza por mililitro, suelta', async () => {
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.locator('#nombre').fill(MELAZA);
    await dialogo.getByText('Seleccionar categoría').click();
    await page.getByRole('option', { name: 'Medicamentos' }).click();

    await page.getByTestId('producto-se-vende-mililitro').click();
    await expect(dialogo.getByText('Costo por mililitro', { exact: true })).toBeVisible();
    await page.getByTestId('producto-costo').fill('4');
    await page.getByTestId('producto-precio').fill('6');
    await expect(page.getByTestId('producto-ganancia')).toHaveText(cop('→ ganas $ 2 por mililitro'));
    await page.getByRole('button', { name: 'Crear Producto' }).click();
    await expect(dialogo).toBeHidden();

    const p = await buscarProducto(MELAZA);
    expect(p).toMatchObject({ ventaGranel: true, unidadMedida: 'ml', empaque: null });
    ids[MELAZA] = p.id;
  });

  test('al editar, la ivermectina sigue por cc en frasco de 500', async () => {
    await page.getByRole('row', { name: new RegExp(IVER) }).getByRole('button').last().click();
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await expect(page.getByTestId('producto-se-vende-cc')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('producto-empaque')).toHaveValue('Frasco');
    await expect(page.getByTestId('producto-por-empaque')).toHaveValue('500');
    await expect(page.getByTestId('producto-costo')).toHaveValue('60000');
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('entrada de mercancía: llegan 2 frascos de 500 cc', async () => {
    await page.getByRole('link', { name: 'Entrada de mercancía' }).click();
    await expect(page.getByTestId('pagina-entrada')).toBeVisible();
    for (let i = 0; i < 2; i++) {
      await page.keyboard.type('ivermectina');
      await page.keyboard.press('Enter');
    }
    const cantidad = page.getByTestId(`cantidad-${ids[IVER]}`);
    await expect(cantidad).toContainText('2 frascos');
    await expect(cantidad).toContainText('(1.000 cc)');
    await page.screenshot({ path: path.join(RESULTADOS, 'cc-entrada.png') });
    await page.getByTestId('boton-registrar-entrada').click();
    await expect(page.getByTestId('tabla-carrito')).toHaveCount(0);
    expect(await stock(page, IVER)).toBe(1000);
  });

  test('caja: pregunta cuántos cc y cuántos ml, cobra y el ticket lo dice', async () => {
    const e = await api(page, 'POST', '/movimientos/lote', { items: [{ productoId: ids[MELAZA], cantidad: 20000, precioUnitario: 4 }] });
    expect(e.status).toBe(201);
    await page.getByRole('link', { name: 'Caja' }).click();
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();

    await page.keyboard.type('iver');
    await expect(page.getByTestId('sugerencia').first()).toContainText(cop('$ 300/cc'));
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cantidad-dialog')).toContainText('¿Cuántos cc?');
    // En cc, ml y gramos se escriben números enteros (20 cc), no "0,020"
    await expect(page.getByTestId('cantidad-input')).toHaveAttribute('placeholder', '0');
    await page.getByTestId('cantidad-input').fill('20');
    await expect(page.getByTestId('cantidad-dialog')).toContainText(cop('$ 6.000'));
    await page.screenshot({ path: path.join(RESULTADOS, 'cc-cuantos.png') });
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cantidad-${ids[IVER]}`)).toHaveText('20cc');

    await page.keyboard.type('melaza');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cantidad-dialog')).toContainText('¿Cuántos ml?');
    await page.getByTestId('cantidad-input').fill('1500');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cantidad-${ids[MELAZA]}`)).toHaveText('1.500ml');
    await expect(page.getByTestId('caja-total')).toHaveText(cop('$ 15.000'));
    await page.screenshot({ path: path.join(RESULTADOS, 'cc-ml-caja.png') });

    await page.keyboard.press('F2');
    await expect(page.getByTestId('cobrar-dialog')).toBeVisible();
    await page.getByTestId('pago-con').fill('20000');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('ultima-venta')).toContainText('Folio #1');

    expect(await stock(page, IVER)).toBe(980);
    expect(await stock(page, MELAZA)).toBe(18500);
    await expect.poll(async () => (await impresiones(app)).length).toBe(1);
    const [ticket] = await impresiones(app);
    guardarEvidencia('ticket-cc-ml', ticket);
    expect(ticket.desborda).toEqual([]);
    for (const texto of [cop('20 cc x $ 300/cc'), cop('1.500 ml x $ 6/ml'), cop('$ 15.000')]) {
      expect(ticket.texto).toContain(texto);
    }
  });
});
