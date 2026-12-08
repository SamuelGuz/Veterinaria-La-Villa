import { test, expect, ElectronApplication, Page } from '@playwright/test';
import fs from 'fs';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import {
  abrirApp,
  api,
  escanear,
  guardarEvidencia,
  impresiones,
  interceptarImpresion,
  medidaPdfMm,
  memoriaMb,
  nuevoEntorno,
  stock,
  RESULTADOS,
} from './helpers';

const entorno = nuevoEntorno();
let app: ElectronApplication;
let page: Page;
const ids: Record<string, number> = {};

const SHAMPOO = 'Shampoo Perro Avena 500 ml';
const LATA = 'Lata Gato Salmón 156 g';
const GRANEL = 'Croqueta Adulto Granel';
const PREMIUM = 'Alimento Premium Perro Adulto Raza Mediana Pollo y Arroz 4 kg';
const DESPARASITANTE = 'Desparasitante Tabletas Perro 10 kg';
// Intl pone un espacio duro entre "$" y el número (pesos colombianos)
const cop = (texto: string) => texto.replace(/\$ /g, '$ ');

test.describe.serial('Caja con escáner, tickets y respaldos (app de escritorio)', () => {
  test.beforeAll(async () => {
    ({ app, page } = await abrirApp(entorno));
    await interceptarImpresion(app);
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('primer arranque: crea el administrador y entra a la caja', async () => {
    await expect(page.getByTestId('primer-administrador')).toBeVisible();
    await page.fill('#setup-nombre', 'Dra. Laura Méndez');
    await page.fill('#setup-email', 'laura@lavilla.local');
    await page.fill('#setup-password', 'perros123');
    await page.fill('#setup-confirmacion', 'perros123');
    await page.getByTestId('setup-crear').click();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
    // El bot de WhatsApp no aparece en la app de escritorio
    await expect(page.getByRole('link', { name: 'WhatsApp Bot' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Caja' })).toBeVisible();
    // Programa en español (fechas día/mes/año en los calendarios)
    expect(await page.evaluate(() => navigator.language)).toBe('es-419');
  });

  test('la ventana lleva el nombre del negocio y en ninguna parte dice Villavicencio', async () => {
    await expect(page).toHaveTitle('Agroveterinaria La Villa');
    const manifiesto = await page.evaluate(async () => (await fetch('/site.webmanifest')).text());
    for (const texto of [await page.content(), manifiesto]) {
      expect(texto).not.toMatch(/villavicencio/i);
      expect(texto).not.toMatch(/\bMeta\b/); // el departamento (las etiquetas <meta> van en minúscula)
    }
  });

  test('prepara catálogo de prueba (por la API local)', async () => {
    const cat = await api(page, 'POST', '/catalogo/categorias', { nombre: 'Alimentos y cuidado' });
    expect(cat.status).toBe(201);
    const categoriaId = cat.body.data.id;
    const productos = [
      { nombre: SHAMPOO, codigoBarras: '7501000000011', precioVenta: 18500, precioCompra: 11000, stock: 10 },
      { nombre: LATA, codigoBarras: '7501000000028', precioVenta: 4200, precioCompra: 2500, stock: 24 },
      { nombre: GRANEL, codigoBarras: '2000000000015', precioVenta: 9800, precioCompra: 6000, stock: 20, ventaGranel: true, unidadMedida: 'kilogramo' },
      { nombre: PREMIUM, codigoBarras: '7501000000035', precioVenta: 89000, precioCompra: 65000, stock: 5 },
      { nombre: DESPARASITANTE, precioVenta: 25000, precioCompra: 15000, stock: 6 },
    ];
    for (const { stock: cantidad, ...p } of productos) {
      const r = await api(page, 'POST', '/productos', { ...p, categoriaId, stockMinimo: 2 });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      ids[p.nombre] = r.body.data.id;
      const e = await api(page, 'POST', '/movimientos/lote', { items: [{ productoId: r.body.data.id, cantidad, precioUnitario: p.precioCompra }] });
      expect(e.status).toBe(201);
    }
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test('escanear suma renglones; repetir incrementa; 3* multiplica; granel pide los kg', async () => {
    await escanear(page, '7501000000011');
    await expect(page.getByTestId(`cantidad-${ids[SHAMPOO]}`)).toHaveText('1');
    await escanear(page, '7501000000011');
    await expect(page.getByTestId(`cantidad-${ids[SHAMPOO]}`)).toHaveText('2');

    await escanear(page, '3*7501000000028');
    await expect(page.getByTestId(`cantidad-${ids[LATA]}`)).toHaveText('3');

    await escanear(page, '2000000000015');
    await expect(page.getByTestId('cantidad-dialog')).toBeVisible();
    await page.getByTestId('cantidad-input').fill('1.25');
    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-granel-kg.png') });
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`cantidad-${ids[GRANEL]}`)).toHaveText('1,25kg');
    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-caja-granel.png') });

    await expect(page.getByTestId('caja-total')).toHaveText('$ 61.850');
  });

  test('aunque se haga clic en otro lado, el siguiente escaneo llega al campo', async () => {
    await page.getByTestId('caja-total').click();
    await escanear(page, '7501000000011');
    await expect(page.getByTestId(`cantidad-${ids[SHAMPOO]}`)).toHaveText('3');
    // y se quita con el botón −
    await page.getByTestId(`renglon-${ids[SHAMPOO]}`).getByLabel('Quitar uno').click();
    await expect(page.getByTestId(`cantidad-${ids[SHAMPOO]}`)).toHaveText('2');
  });

  test('código desconocido: crear producto nuevo y agregarlo a la venta', async () => {
    await escanear(page, '7509999999990');
    const dialogo = page.getByTestId('codigo-desconocido-dialog');
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText('7509999999990');
    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-codigo-desconocido.png') });
    await page.getByTestId('opcion-crear-producto').click();
    await page.getByTestId('nuevo-nombre').fill('Collar Reflectivo Mediano');
    await page.getByTestId('nuevo-categoria').selectOption({ label: 'Alimentos y cuidado' });
    await page.getByTestId('nuevo-precio').fill('25000');
    await page.getByTestId('nuevo-existencia').fill('4');
    await page.getByTestId('nuevo-guardar').click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByTestId('tabla-carrito')).toContainText('Collar Reflectivo Mediano');
    await expect(page.getByTestId('caja-total')).toHaveText('$ 86.850');
  });

  test('buscar por nombre (sin acentos) agrega el producto', async () => {
    await escanear(page, 'premium');
    await expect(page.getByTestId(`cantidad-${ids[PREMIUM]}`)).toHaveText('1');
    await expect(page.getByTestId('caja-total')).toHaveText('$ 175.850');
    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-caja.png') });
  });

  test('no deja cobrar más de lo que hay en stock', async () => {
    // El renglón seleccionado es el último agregado (Premium, stock 5)
    for (let i = 0; i < 5; i++) await page.keyboard.press('+');
    await expect(page.getByTestId(`cantidad-${ids[PREMIUM]}`)).toHaveText('6');
    await expect(page.getByTestId(`renglon-${ids[PREMIUM]}`)).toContainText('Solo hay 5');
    await expect(page.getByTestId('boton-cobrar')).toBeDisabled();
    for (let i = 0; i < 5; i++) await page.keyboard.press('-');
    await expect(page.getByTestId(`cantidad-${ids[PREMIUM]}`)).toHaveText('1');
    await expect(page.getByTestId('boton-cobrar')).toBeEnabled();
  });

  test('cobrar en efectivo (F2) calcula el cambio, guarda la venta, descuenta stock e imprime', async () => {
    await page.keyboard.press('F2');
    await expect(page.getByTestId('cobrar-dialog')).toBeVisible();
    await expect(page.getByTestId('cobrar-total')).toHaveText('$ 175.850');
    await page.getByTestId('pago-con').fill('200000');
    await expect(page.getByTestId('cobrar-cambio')).toHaveText('$ 24.150');
    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-cobrar.png') });
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('ultima-venta')).toContainText('Folio #1');
    await expect(page.getByTestId('ultima-cambio')).toHaveText('Cambio: $ 24.150');
    await expect(page.getByTestId('caja-total')).toHaveText('$ 0');

    const venta = await api(page, 'GET', '/ventas/1');
    expect(venta.status).toBe(200);
    expect(Number(venta.body.data.total)).toBe(175850);
    expect(Number(venta.body.data.cambio)).toBe(24150);
    expect(venta.body.data.renglones).toHaveLength(5);

    expect(await stock(page, SHAMPOO)).toBe(8);
    expect(await stock(page, LATA)).toBe(21);
    expect(await stock(page, GRANEL)).toBe(18.75);
    expect(await stock(page, PREMIUM)).toBe(4);
    expect(await stock(page, 'Collar Reflectivo Mediano')).toBe(3);

    await expect.poll(async () => (await impresiones(app)).length).toBe(1);
    const [ticket] = await impresiones(app);
    guardarEvidencia('ticket-venta-1', ticket);
    expect(ticket.desborda).toEqual([]);
    expect(ticket.options.silent).toBe(true);
    expect(ticket.options.copies).toBe(1);
    expect(ticket.options.pageSize.width).toBe(80000);
    expect(ticket.options.margins).toEqual({ marginType: 'none' });
    const medida = medidaPdfMm(ticket.pdf);
    expect(Math.round(medida.ancho)).toBe(80);
    expect(medida.alto).toBeGreaterThan(100);
    for (const texto of ['000001', SHAMPOO, LATA, PREMIUM, 'Collar Reflectivo Mediano', cop('1,25 kg x $ 9.800/kg'), cop('$ 175.850'), cop('$ 200.000'), cop('$ 24.150'), 'Dra. Laura Méndez', 'no es una factura electrónica']) {
      expect(ticket.texto).toContain(texto);
    }
  });

  test('código desconocido: asignarlo a un producto existente', async () => {
    await escanear(page, '7508888888885');
    await page.getByRole('button', { name: /Asignar a un producto existente/ }).click();
    await page.getByPlaceholder('Buscar producto por nombre…').fill('desparas');
    await page.getByRole('button', { name: new RegExp(DESPARASITANTE) }).click();
    await expect(page.getByTestId(`cantidad-${ids[DESPARASITANTE]}`)).toHaveText('1');
    const p = await api(page, 'GET', `/productos/codigo/7508888888885`);
    expect(p.body.data.nombre).toBe(DESPARASITANTE);
    // Vaciar sin vender (doble clic de confirmación)
    await page.getByRole('button', { name: 'Cancelar venta' }).click();
    await page.getByRole('button', { name: 'Clic otra vez para vaciar' }).click();
    await expect(page.getByTestId('caja-total')).toHaveText('$ 0');
  });

  test('ventas: aparece el folio y se puede reimprimir', async () => {
    await page.getByRole('link', { name: 'Ventas' }).click();
    await expect(page.getByTestId('venta-1')).toContainText('$ 175.850');
    await page.getByTestId('reimprimir-1').click();
    await expect.poll(async () => (await impresiones(app)).length).toBe(2);
    expect((await impresiones(app))[1].texto).toContain('000001');
  });

  test('entrada de mercancía por escáner suma stock con proveedor y factura', async () => {
    await page.getByRole('link', { name: 'Entrada de mercancía' }).click();
    await expect(page.getByTestId('pagina-entrada')).toBeVisible();
    await escanear(page, '12*7501000000011');
    await expect(page.getByTestId(`cantidad-${ids[SHAMPOO]}`)).toHaveText('12');
    await escanear(page, '2000000000015');
    await page.getByTestId('cantidad-input').fill('25.5');
    await page.keyboard.press('Enter');
    await page.fill('#factura', 'F-2026-118');
    await page.getByTestId('boton-registrar-entrada').click();
    await expect(page.getByText('Entrada registrada', { exact: true })).toBeVisible();
    expect(await stock(page, SHAMPOO)).toBe(20);
    expect(await stock(page, GRANEL)).toBe(44.25);
  });

  test('productos: se busca escaneando y el código queda visible', async () => {
    await page.getByRole('link', { name: 'Productos' }).click();
    await page.getByPlaceholder(/Buscar por nombre o código/).fill('7501000000028');
    await expect(page.getByRole('cell', { name: LATA })).toBeVisible();
    await expect(page.getByRole('cell', { name: '7501000000028' })).toBeVisible();
  });

  test('configuración: datos del ticket, letra extra grande y ticket de prueba', async () => {
    await page.getByRole('link', { name: 'Configuración' }).click();
    await page.fill('#direccion', 'CL 4 #5-32 Cincelada - Coromoro');
    await page.fill('#telefono', '310 555 1234');
    await page.fill('#nit', '900.123.456-7');
    await page.fill('#mensajePie', '¡Gracias! Cuidamos a tu mascota');
    await page.getByRole('button', { name: 'Extra grande' }).click();
    await page.getByTestId('guardar-configuracion').click();
    await expect(page.getByText('Configuración guardada', { exact: true })).toBeVisible();

    await page.screenshot({ path: path.join(RESULTADOS, 'pantalla-configuracion.png'), fullPage: true });
    const vista = page.frameLocator('[data-testid=vista-previa-ticket]');
    await expect(vista.locator('body')).toContainText('CL 4 #5-32 Cincelada - Coromoro');

    await page.getByTestId('ticket-prueba').click();
    await expect.poll(async () => (await impresiones(app)).length).toBe(3);
    const prueba = (await impresiones(app))[2];
    guardarEvidencia('ticket-prueba-extra-grande', prueba);
    expect(prueba.desborda).toEqual([]);
    expect(prueba.texto).toContain('TICKET DE PRUEBA');
    expect(prueba.texto).toContain('CL 4 #5-32 Cincelada - Coromoro');
    expect(prueba.texto).toContain('Tel: 310 555 1234');
    expect(prueba.texto).toContain('NIT: 900.123.456-7');

    // Las ventas siguientes usan la nueva configuración
    const conf = await api(page, 'GET', '/configuracion');
    expect(conf.body.data.tamanoLetra).toBe('EXTRA');
  });

  test('respaldo manual y restauración de un respaldo', async () => {
    await page.getByRole('button', { name: 'Crear respaldo ahora' }).click();
    await expect(page.getByText('Respaldo creado', { exact: true })).toBeVisible();
    const manuales = fs.readdirSync(entorno.backupsDir).filter((f) => f.startsWith('manual-'));
    expect(manuales).toHaveLength(1);
    // El respaldo automático del día también existe
    expect(fs.readdirSync(entorno.backupsDir).some((f) => f.startsWith('respaldo-'))).toBe(true);

    // Una venta DESPUÉS del respaldo: al restaurar debe desaparecer
    const despues = await api(page, 'POST', '/ventas', { items: [{ productoId: ids[LATA], cantidad: 1 }], metodoPago: 'TARJETA' });
    expect(despues.body.data.id).toBe(2);

    // Archivo inválido: se rechaza sin tocar nada
    const invalido = path.join(entorno.backupsDir, 'no-es-respaldo.db');
    fs.writeFileSync(invalido, 'hola');
    await app.evaluate(({ dialog }, archivo) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [archivo] })) as typeof dialog.showOpenDialog;
    }, invalido);
    await page.getByRole('button', { name: 'Restaurar un respaldo…' }).click();
    await page.getByRole('button', { name: 'Elegir respaldo…' }).click();
    await expect(page.getByText('El archivo elegido no es un respaldo válido.', { exact: true })).toBeVisible();

    // Una base SQLite que no es de esta app (p. ej. la de desarrollo): también se rechaza
    const ajena = path.join(entorno.backupsDir, 'otra-base.db');
    const otra = new PrismaClient({ datasources: { db: { url: `file:${ajena.replace(/\\/g, '/')}` } } });
    for (const tabla of ['users', 'productos', 'movimientos_inventario']) {
      await otra.$executeRawUnsafe(`CREATE TABLE "${tabla}" ("id" INTEGER PRIMARY KEY)`);
    }
    await otra.$disconnect();
    await app.evaluate(({ dialog }, archivo) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [archivo] })) as typeof dialog.showOpenDialog;
    }, ajena);
    await page.getByRole('button', { name: 'Restaurar un respaldo…' }).click();
    await page.getByRole('button', { name: 'Elegir respaldo…' }).click();
    await expect(page.getByText('El archivo no contiene datos de Veterinaria La Villa.', { exact: true })).toBeVisible();
    expect((await api(page, 'GET', '/ventas')).body.data).toHaveLength(2);

    // Respaldo válido: la app se reinicia sola (aquí se evita el reinicio para retomarla en la prueba)
    const valido = path.join(entorno.backupsDir, manuales[0]);
    await app.evaluate(({ dialog, app: a }, archivo) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [archivo] })) as typeof dialog.showOpenDialog;
      a.relaunch = () => undefined;
    }, valido);
    await page.getByRole('button', { name: 'Restaurar un respaldo…' }).click();
    const cerrada = app.waitForEvent('close');
    await page.getByRole('button', { name: 'Elegir respaldo…' }).click();
    await cerrada;

    ({ app, page } = await abrirApp(entorno));
    await interceptarImpresion(app);
    // Sesión conservada (mismo puerto) → entra directo a la caja
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
    const ventas = await api(page, 'GET', '/ventas');
    expect(ventas.body.data.map((v: { id: number }) => v.id)).toEqual([1]);
    expect(fs.readdirSync(entorno.backupsDir).some((f) => f.startsWith('antes-de-restaurar-'))).toBe(true);
  });

  test('los datos persisten al cerrar y abrir, y la memoria se mantiene baja', async () => {
    expect(await stock(page, SHAMPOO)).toBe(20);
    await escanear(page, '7501000000011');
    await expect(page.getByTestId(`cantidad-${ids[SHAMPOO]}`)).toHaveText('1');
    await page.waitForTimeout(1500);
    const mem = await memoriaMb(app);
    const reporte = `Caja abierta con productos. Memoria privada total: ${mem.privada} MB (${mem.procesos}). Working set sumado: ${mem.workingSet} MB.\n`;
    fs.mkdirSync(RESULTADOS, { recursive: true });
    fs.writeFileSync(path.join(RESULTADOS, 'memoria.txt'), reporte);
    console.log(reporte);
    expect(mem.privada).toBeLessThan(350);
  });

  test('las pantallas existentes siguen funcionando con la base local', async () => {
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));
    const origen = new URL(page.url()).origin;
    const pantallas: [string, RegExp][] = [
      ['/dashboard', /Panel|Inventario|Ventas/],
      ['/productos', /Productos/],
      ['/movimientos', /Movimientos/],
      ['/categorias', /Categor/],
      ['/distribuidores', /Proveedores|Distribuidores/],
      ['/inventario', /Inventario/],
      ['/ventas', /Ventas/],
    ];
    for (const [ruta, titulo] of pantallas) {
      await page.goto(`${origen}${ruta}`);
      await expect(page.locator('main')).toContainText(titulo);
      await page.waitForTimeout(800);
      await expect(page.getByText(/No se pudieron cargar|Error al cargar/)).toHaveCount(0);
      await page.screenshot({ path: path.join(RESULTADOS, `pantalla${ruta.replace('/', '-')}.png`) });
    }
    expect(errores).toEqual([]);
  });
});
