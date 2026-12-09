import { test, expect, ElectronApplication, Page } from '@playwright/test';
import path from 'path';
import { abrirApp, api, escanear, nuevoEntorno, RESULTADOS } from './helpers';

// Comprar por caja o bulto y vender por unidad o por kilo (sin hacer cuentas a mano)
const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;
const AVICUR = '7708589194921';
let avicurId = 0;

// Intl pone un espacio duro entre "$" y el número en es-CO
const cop = (texto: string) => texto.replace(/\$ /g, '$ ');

const producto = async (codigo: string) => (await api(page, 'GET', `/productos/codigo/${codigo}`)).body.data;

test.describe.serial('Empaques: caja de 50, bulto de 40 kg', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    await api(page, 'POST', '/catalogo/categorias', { nombre: 'Antiparasitarios' });
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('desde la caja: Avicur se vende por unidad y se compra en caja de 50', async () => {
    await escanear(page, AVICUR);
    await expect(page.getByTestId('codigo-desconocido-dialog')).toBeVisible();
    await page.getByTestId('opcion-crear-producto').click();
    await page.getByTestId('nuevo-nombre').fill('Avicur');
    await page.getByTestId('nuevo-categoria').selectOption({ label: 'Antiparasitarios' });
    await expect(page.getByTestId('nuevo-se-vende-unidad')).toHaveAttribute('aria-checked', 'true');
    // En "Suelto" el costo es por unidad: se recuerda dónde elegir la caja
    await expect(page.getByTestId('nuevo-pista-empaque')).toHaveText('¿Lo compras en caja? Elige «Caja» arriba y escribe aquí lo que te costó la caja.');
    await page.getByTestId('nuevo-empaque').selectOption('Caja');
    await expect(page.getByTestId('nuevo-pista-empaque')).toHaveCount(0);
    await page.getByTestId('nuevo-por-empaque').fill('50');
    await page.getByTestId('nuevo-costo').fill('1.000');
    await expect(page.getByTestId('nuevo-costo-unidad')).toHaveText(cop('→ cada unidad te cuesta $ 20'));

    // Aviso suave si se vende por debajo del costo
    await page.getByTestId('nuevo-precio').fill('10');
    await expect(page.getByTestId('nuevo-aviso-perdida')).toBeVisible();
    await page.getByTestId('nuevo-precio').fill('500');
    await expect(page.getByTestId('nuevo-aviso-perdida')).toHaveCount(0);
    await expect(page.getByTestId('nuevo-ganancia')).toHaveText(cop('→ ganas $ 480 por unidad'));

    await page.getByTestId('nuevo-existencia-empaques').fill('1');
    await page.getByTestId('nuevo-existencia').fill('12');
    await page.screenshot({ path: path.join(RESULTADOS, 'empaques-crear-desde-caja.png') });
    await page.getByTestId('nuevo-guardar').click();
    await expect(page.getByTestId('codigo-desconocido-dialog')).toBeHidden();

    const p = await producto(AVICUR);
    avicurId = p.id;
    expect(p).toMatchObject({ stockActual: 62, empaque: 'Caja', unidadesPorEmpaque: 50, ventaGranel: false, unidadMedida: 'unidades' });
    expect(Number(p.precioCompra)).toBe(20);
    expect(Number(p.precioVenta)).toBe(500);
    // En la venta entra 1 unidad a $500
    await expect(page.getByTestId(`cantidad-${avicurId}`)).toHaveText('1');
    await expect(page.getByTestId('caja-total')).toHaveText(cop('$ 500'));
  });

  test('en la caja, escanear el código de la caja vende una unidad más', async () => {
    await escanear(page, AVICUR);
    await expect(page.getByTestId(`cantidad-${avicurId}`)).toHaveText('2');
    await expect(page.getByTestId('caja-total')).toHaveText(cop('$ 1.000'));
  });

  test('entrada de mercancía: cada escaneo suma una caja completa al costo de la caja', async () => {
    await page.getByRole('link', { name: 'Entrada de mercancía' }).click();
    await expect(page.getByTestId('pagina-entrada')).toBeVisible();
    await escanear(page, AVICUR);
    const cantidad = page.getByTestId(`cantidad-${avicurId}`);
    await expect(cantidad).toContainText('1 caja');
    await expect(cantidad).toContainText('(50 und)');
    await expect(page.getByLabel('Costo de Avicur')).toHaveValue('1000');
    await escanear(page, AVICUR);
    await expect(cantidad).toContainText('2 cajas');
    await expect(cantidad).toContainText('(100 und)');
    // El costo de la caja se corrige con puntos de miles, como se escribe en Colombia
    await page.getByLabel('Costo de Avicur').fill('1.200');
    await page.getByLabel('Costo de Avicur').press('Enter');
    await expect(page.getByTestId(`renglon-${avicurId}`)).toContainText(cop('$ 2.400'));
    await page.screenshot({ path: path.join(RESULTADOS, 'empaques-entrada.png') });

    await page.getByTestId('boton-registrar-entrada').click();
    await expect(page.getByTestId('tabla-carrito')).toHaveCount(0);

    expect((await producto(AVICUR)).stockActual).toBe(162);
    const movs = (await api(page, 'GET', `/movimientos/producto/${avicurId}`)).body.data;
    const compra = movs.find((m: { tipoMovimiento: string }) => m.tipoMovimiento === 'COMPRA');
    expect(compra.cantidad).toBe(100);
    expect(Number(compra.precioUnitario)).toBe(24);
  });

  test('productos: la existencia en unidades y su equivalente en cajas; al editar se ve la caja', async () => {
    await page.getByRole('link', { name: 'Productos' }).click();
    await expect(page.getByTestId(`existencia-${avicurId}`)).toContainText('162 unidades');
    await expect(page.getByTestId(`desglose-${avicurId}`)).toHaveText('3 cajas + 12');

    await page.getByRole('row', { name: /Avicur/ }).getByRole('button').last().click();
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    await expect(page.getByTestId('producto-empaque')).toHaveValue('Caja');
    await expect(page.getByTestId('producto-por-empaque')).toHaveValue('50');
    await expect(page.getByTestId('producto-costo')).toHaveValue('1000');
    await expect(page.getByTestId('producto-precio')).toHaveValue('500');
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('productos → nuevo: concentrado por kilo, comprado en bulto de 40 kg', async () => {
    await page.getByRole('button', { name: 'Nuevo producto' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.locator('#nombre').fill('Concentrado perro adulto');
    await dialogo.getByText('Seleccionar categoría').click();
    await page.getByRole('option', { name: 'Antiparasitarios' }).click();
    await page.getByTestId('producto-se-vende-kilo').click();
    await expect(page.getByTestId('producto-pista-empaque')).toHaveText('¿Lo compras en bulto? Elige «Bulto» arriba y escribe aquí lo que te costó el bulto.');
    await page.getByTestId('producto-empaque').selectOption('Bulto');
    await page.getByTestId('producto-por-empaque').fill('40');
    await page.getByTestId('producto-costo').fill('120000');
    await expect(dialogo.getByText('Costo del bulto', { exact: true })).toBeVisible();
    await expect(page.getByTestId('producto-costo-unidad')).toHaveText(cop('→ cada kilo te cuesta $ 3.000'));
    await page.getByTestId('producto-precio').fill('4000');
    await expect(page.getByTestId('producto-ganancia')).toHaveText(cop('→ ganas $ 1.000 por kilo'));
    await page.screenshot({ path: path.join(RESULTADOS, 'empaques-producto-nuevo.png') });
    await page.getByRole('button', { name: 'Crear Producto' }).click();
    await expect(dialogo).toBeHidden();

    const r = await api(page, 'GET', `/productos?limit=1000&search=${encodeURIComponent('Concentrado perro adulto')}`);
    const p = r.body.data[0];
    expect(p).toMatchObject({ ventaGranel: true, unidadMedida: 'kg', empaque: 'Bulto', unidadesPorEmpaque: 40 });
    expect(Number(p.precioCompra)).toBe(3000);
    expect(Number(p.precioVenta)).toBe(4000);
    await expect(page.getByTestId(`existencia-${p.id}`)).toContainText('0 kg');
    await page.screenshot({ path: path.join(RESULTADOS, 'empaques-productos.png') });
  });
});
