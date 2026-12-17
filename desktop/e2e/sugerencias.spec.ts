import { test, expect, ElectronApplication, Page } from '@playwright/test';
import { abrirApp, api, escanear, nuevoEntorno } from './helpers';

// Lista de productos mientras se escribe en el recuadro de la caja (y de la entrada de mercancía)
const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;
const ids: Record<string, number> = {};

const ENGORDE = 'Concentrado pollo engorde';
const POLLITO = 'Concentrado pollito inicio';
// Lleva números: mientras el lector teclea "7703…" el nombre coincidiría si la lista se abriera con números
const COLLAR = 'Collar perro 70 cm';
const COMEDERO = 'Comedero aves';
// Su código (con letras) es igual a una palabra de otro producto
const ARENA = 'Arena gato';

const lista = () => page.getByTestId('sugerencias');
const filas = () => page.getByTestId('sugerencia');
const recuadro = () => page.getByTestId('scan-input');
const renglones = () => page.locator('[data-testid^="renglon-"]');

// Caja vacía para cada prueba (el carrito se guarda en la sesión de la ventana)
async function cajaVacia() {
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.getByTestId('pagina-caja')).toBeVisible();
  await expect(renglones()).toHaveCount(0);
  await recuadro().focus();
}

test.describe.serial('Lista de productos al escribir', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    const cat = await api(page, 'POST', '/catalogo/categorias', { nombre: 'Concentrados' });
    for (const p of [
      { nombre: ENGORDE, precioVenta: 4000, precioCompra: 3000, ventaGranel: true, unidadMedida: 'kg' },
      { nombre: POLLITO, precioVenta: 4500, precioCompra: 3500, ventaGranel: true, unidadMedida: 'kg' },
      { nombre: COLLAR, precioVenta: 7000, precioCompra: 5000, codigoBarras: '7703000000011' },
      { nombre: COMEDERO, precioVenta: 12000, precioCompra: 8000, empaque: 'Caja', unidadesPorEmpaque: 6 },
      { nombre: ARENA, precioVenta: 9000, precioCompra: 6000, codigoBarras: 'COLLAR' },
    ]) {
      const r = await api(page, 'POST', '/productos', { ...p, categoriaId: cat.body.data.id });
      expect(r.status).toBe(201);
      ids[p.nombre] = r.body.data.id;
    }
    expect((await api(page, 'POST', `/productos/${ids[POLLITO]}/existencia`, { cantidad: 12.5 })).status).toBe(200);
    expect((await api(page, 'POST', `/productos/${ids[COMEDERO]}/existencia`, { cantidad: 10 })).status).toBe(200);
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('escribir muestra la lista y Enter agrega el primero', async () => {
    await cajaVacia();
    await page.keyboard.type('conc');
    await expect(lista()).toBeVisible();
    await expect(filas()).toHaveCount(2);
    await expect(filas().nth(0)).toContainText(POLLITO);
    await expect(filas().nth(0)).toHaveAttribute('aria-selected', 'true');
    // Precio por kilo y existencia
    await expect(filas().nth(0)).toContainText('/kg');
    await expect(filas().nth(0)).toContainText('Hay 12,5 kg');
    await expect(filas().nth(1)).toContainText('Sin existencia');
    await expect(recuadro()).toHaveAttribute('role', 'combobox');
    await expect(recuadro()).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cantidad-dialog')).toBeVisible();
    await page.getByTestId('cantidad-input').fill('2');
    await page.getByTestId('cantidad-confirmar').click();
    await expect(page.getByTestId(`renglon-${ids[POLLITO]}`)).toBeVisible();
    await expect(renglones()).toHaveCount(1);
    await expect(recuadro()).toHaveValue('');
    await expect(lista()).toHaveCount(0);
  });

  test('flecha abajo y Enter agrega el segundo; clic agrega el que se toca', async () => {
    await cajaVacia();
    await page.keyboard.type('conc');
    await expect(filas()).toHaveCount(2);
    await page.keyboard.press('ArrowDown');
    await expect(filas().nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(filas().nth(0)).toHaveAttribute('aria-selected', 'false');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cantidad-dialog')).toContainText(ENGORDE);
    await page.getByTestId('cantidad-input').fill('1');
    await page.getByTestId('cantidad-confirmar').click();
    await expect(page.getByTestId(`renglon-${ids[ENGORDE]}`)).toBeVisible();

    await recuadro().focus();
    await page.keyboard.type('perr');
    await expect(filas()).toHaveCount(1);
    await filas().first().click();
    await expect(page.getByTestId(`renglon-${ids[COLLAR]}`)).toBeVisible();
    await expect(renglones()).toHaveCount(2);
    await expect(recuadro()).toHaveValue('');
    await expect(lista()).toHaveCount(0);
  });

  test('el mouse quieto donde sale la lista no cambia el marcado', async () => {
    await cajaVacia();
    // El puntero queda justo donde aparecerá la segunda fila de la lista
    const caja = (await recuadro().boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height + 60);
    // Todo de una vez: la lista aparece ya completa debajo del puntero
    await page.keyboard.insertText('conc');
    await expect(filas()).toHaveCount(2);
    await page.waitForTimeout(300);
    await expect(filas().nth(0)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cantidad-dialog')).toContainText(POLLITO);
    await page.keyboard.press('Escape');
    await page.mouse.move(0, 0);
  });

  test('"2*com" agrega dos comederos', async () => {
    await cajaVacia();
    await page.keyboard.type('2*com');
    await expect(filas()).toHaveCount(1);
    await expect(filas().first()).toContainText(COMEDERO);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cantidad-${ids[COMEDERO]}`)).toHaveText('2');
    await expect(renglones()).toHaveCount(1);
  });

  test('el lector no abre la lista y su código entra directo', async () => {
    await cajaVacia();
    // Anota si la lista aparece en algún momento, aunque sea por un instante
    await page.evaluate(() => {
      const w = window as unknown as { listaVista: boolean };
      w.listaVista = false;
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="sugerencias"]')) w.listaVista = true;
      }).observe(document.body, { childList: true, subtree: true });
    });
    await escanear(page, '7703000000011');
    await expect(page.getByTestId(`renglon-${ids[COLLAR]}`)).toBeVisible();
    await expect(renglones()).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { listaVista: boolean }).listaVista)).toBe(false);
  });

  test('con texto escrito y luego un escaneo, no se agrega un producto equivocado', async () => {
    await cajaVacia();
    await page.keyboard.type('conc');
    await expect(filas()).toHaveCount(2);
    await escanear(page, '7703000000011');
    // "conc7703000000011" no es de nadie: se pregunta como código nuevo, sin agregar el concentrado de la lista
    await expect(page.getByTestId('codigo-desconocido-dialog')).toBeVisible();
    await expect(page.getByTestId('cantidad-dialog')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('codigo-desconocido-dialog')).toHaveCount(0);
    await expect(renglones()).toHaveCount(0);
  });

  test('un código con letras igual a lo escrito gana sobre la lista', async () => {
    await cajaVacia();
    await page.keyboard.type('COLLAR');
    await expect(filas().first()).toContainText(COLLAR);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`renglon-${ids[ARENA]}`)).toBeVisible();
    await expect(renglones()).toHaveCount(1);
  });

  test('Esc borra el texto y cierra la lista', async () => {
    await cajaVacia();
    await page.keyboard.type('conc');
    await expect(lista()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(recuadro()).toHaveValue('');
    await expect(lista()).toHaveCount(0);
    await expect(recuadro()).toHaveAttribute('aria-expanded', 'false');
  });

  test('en Entrada de mercancía la lista muestra el costo', async () => {
    await page.getByRole('link', { name: 'Entrada de mercancía' }).click();
    await expect(page.getByTestId('pagina-entrada')).toBeVisible();
    await recuadro().focus();
    await page.keyboard.type('comed');
    await expect(filas()).toHaveCount(1);
    // Costo de la caja de 6 (8.000 × 6), no el precio de venta
    await expect(filas().first()).toContainText('48.000');
    await expect(filas().first()).toContainText('la caja');
    await expect(filas().first()).not.toContainText('12.000');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`renglon-${ids[COMEDERO]}`)).toBeVisible();
    await expect(recuadro()).toHaveValue('');
  });
});
