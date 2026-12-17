import { test, expect, ElectronApplication, Page } from '@playwright/test';
import { abrirApp, api, escanear, impresiones, interceptarImpresion, nuevoEntorno } from './helpers';

// Situaciones reales de mostrador: escanear con un recuadro abierto, impresora que no responde,
// cambiar de pantalla a media venta.
const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;
const ids: Record<string, number> = {};

test.describe.serial('Escaneos fuera de lugar y fallas de impresora', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    await interceptarImpresion(app);
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera Uno', email: 'caja@lavilla.local', password: 'gatos123' });
    expect(setup.status).toBe(201);
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    const cat = await api(page, 'POST', '/catalogo/categorias', { nombre: 'General' });
    const productos = [
      { nombre: 'Lata Perro Res', codigoBarras: '7502000000017', precioVenta: 5200, stock: 50 },
      { nombre: 'Croqueta Granel Cachorro 21%', codigoBarras: '2000000000022', precioVenta: 7000, stock: 30, ventaGranel: true, unidadMedida: 'kg' },
      { nombre: 'Croqueta Granel Adulto 21%', codigoBarras: '2000000000039', precioVenta: 6000, stock: 30, ventaGranel: true, unidadMedida: 'kg' },
    ];
    for (const { stock: cantidad, ...p } of productos) {
      const r = await api(page, 'POST', '/productos', { ...p, categoriaId: cat.body.data.id });
      ids[p.nombre] = r.body.data.id;
      await api(page, 'POST', '/movimientos/lote', { items: [{ productoId: r.body.data.id, cantidad, precioUnitario: 1 }] });
    }
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('escanear dentro de "Pagó con" no cobra: avisa que es un código', async () => {
    await escanear(page, '7502000000017');
    await page.keyboard.press('F2');
    await expect(page.getByTestId('cobrar-dialog')).toBeVisible();
    await page.getByTestId('pago-con').focus();
    await escanear(page, '7502000000017');
    await expect(page.getByTestId('cobrar-dialog')).toBeVisible();
    await expect(page.getByTestId('cobrar-dialog')).toContainText('parece un código de barras');
    await expect(page.getByTestId('cobrar-confirmar')).toBeDisabled();
    expect((await api(page, 'GET', '/ventas')).body.data).toHaveLength(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('cobrar-dialog')).toBeHidden();
  });

  test('escanear dentro del recuadro de kilos no agrega trillones de kg', async () => {
    await escanear(page, '2000000000022');
    await expect(page.getByTestId('cantidad-dialog')).toBeVisible();
    await escanear(page, '7502000000017');
    await expect(page.getByTestId('cantidad-dialog')).toContainText('parece un código de barras');
    await expect(page.getByTestId('cantidad-confirmar')).toBeDisabled();
    await expect(page.getByTestId(`renglon-${ids['Croqueta Granel Cachorro 21%']}`)).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('escanear con la lista "Elige el producto" abierta no agrega el producto equivocado', async () => {
    // Con letras sale la lista al escribir; "Elige el producto" sale con solo números que coinciden con varios nombres
    await escanear(page, '21');
    await expect(page.getByTestId('elegir-producto-dialog')).toBeVisible();
    await escanear(page, '7502000000017');
    await expect(page.getByTestId('elegir-producto-dialog')).toBeVisible();
    await expect(page.getByTestId(`renglon-${ids['Croqueta Granel Adulto 21%']}`)).toHaveCount(0);
    await expect(page.getByTestId(`renglon-${ids['Croqueta Granel Cachorro 21%']}`)).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('el carrito se conserva al ir a otra pantalla y volver', async () => {
    await expect(page.getByTestId(`cantidad-${ids['Lata Perro Res']}`)).toHaveText('1');
    await page.getByRole('link', { name: 'Ventas' }).click();
    await expect(page.getByTestId('pagina-ventas')).toBeVisible();
    await page.getByRole('link', { name: 'Caja' }).click();
    await expect(page.getByTestId(`cantidad-${ids['Lata Perro Res']}`)).toHaveText('1');
  });

  test('si la impresora no responde, la venta se guarda y se puede cobrar al siguiente cliente', async () => {
    // Impresora colgada: la llamada de impresión nunca termina
    await app.evaluate(({ BrowserWindow }) => {
      const temporal = new BrowserWindow({ show: false });
      const proto = Object.getPrototypeOf(temporal.webContents);
      temporal.destroy();
      proto.print = function () {
        /* nunca llama al callback */
      };
    });
    await page.keyboard.press('F2');
    await page.getByTestId('pago-con').fill('10000');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('ultima-venta')).toContainText('Folio #1');

    // Siguiente cliente sin reiniciar la app
    await escanear(page, '2*7502000000017');
    await page.keyboard.press('F2');
    await expect(page.getByTestId('cobrar-confirmar')).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('ultima-venta')).toContainText('Folio #2');
    expect((await api(page, 'GET', '/ventas')).body.data).toHaveLength(2);
    // (las capturas de impresión quedaron vacías porque la impresora "no respondió")
    expect(await impresiones(app)).toHaveLength(0);
  });

  test('si la impresión falla, el aviso trae "Reimprimir ticket" y vuelve a imprimir esa venta', async () => {
    // El aviso de error queda encima del botón de "Última venta": tiene que poder reimprimirse desde el aviso.
    // Solo falla (una vez) el ticket del folio 3: la prueba anterior puede dejar un ticket en camino.
    await app.evaluate(({ BrowserWindow }) => {
      const g = globalThis as unknown as { __fallas: number; __reimpresiones: number };
      g.__fallas = 0;
      g.__reimpresiones = 0;
      const temporal = new BrowserWindow({ show: false });
      const proto = Object.getPrototypeOf(temporal.webContents);
      temporal.destroy();
      proto.print = function (
        this: { executeJavaScript: (codigo: string) => Promise<string> },
        _opciones: unknown,
        callback: (ok: boolean, motivo: string) => void
      ) {
        void this.executeJavaScript('document.body.innerText').then((texto) => {
          if (!texto.includes('000003')) return callback(true, '');
          if (g.__fallas === 0) {
            g.__fallas++;
            return callback(false, 'Sin papel');
          }
          g.__reimpresiones++;
          callback(true, '');
        });
      };
    });
    await escanear(page, '7502000000017');
    await page.keyboard.press('F2');
    await page.getByTestId('pago-con').fill('10000');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('ultima-venta')).toContainText('Folio #3');

    const aviso = page.getByRole('region', { name: /Notifications/ }).locator('li').filter({ hasText: 'No se pudo imprimir el ticket' });
    await expect(aviso).toContainText('#3');
    await aviso.getByRole('button', { name: 'Reimprimir ticket' }).click();
    await expect.poll(() => app.evaluate(() => (globalThis as unknown as { __reimpresiones: number }).__reimpresiones)).toBe(1);
    await expect(aviso).toBeHidden();
  });
});
