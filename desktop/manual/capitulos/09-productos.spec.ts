import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'En la pantalla Productos está todo su catálogo: los precios, los códigos y cuánto hay de cada cosa.',
  abrir: 'Entre a Productos desde el menú.',
  cifras: 'Arriba hay un resumen: cuántos productos tiene, cuántos están por acabarse, y cuántos no tienen código.',
  tabla: 'Abajo está la lista. Cada renglón muestra el código, la categoría, el costo, el precio y la existencia, o sea, cuánto hay.',
  rojo: 'Cuando la existencia sale en rojo, quiere decir que llegó al mínimo, y toca pedir más.',
  desglose: 'En los productos que se compran por caja o por bulto, debajo se ve a cuántas cajas equivale.',
  buscar: 'Para encontrar un producto rápido, escriba en el buscador. Por ejemplo: vitamina.',
  nuevo: 'Ahora creemos un producto nuevo. Haga clic en "Nuevo producto".',
  nombre: 'Escriba el nombre.',
  codigo: 'Haga clic en "Código de barras", y pase el producto por el lector.',
  categoria: 'Elija la categoría.',
  kilo: 'Este concentrado se vende por kilo: elija "Por kilo".',
  bulto: 'Y se compra en bulto de cuarenta kilos.',
  costo: 'Escriba lo que cuesta el bulto completo: {$ 104.000|ciento cuatro mil pesos}. Debajo sale cuánto le cuesta cada kilo.',
  precio: 'Y el precio de venta del kilo: {$ 3.400|tres mil cuatrocientos pesos}. La app le muestra lo que gana por kilo.',
  minimo: 'En "Stock mínimo", escriba con cuántos kilos quiere que la app le avise que se está acabando. Por ejemplo, cuarenta.',
  crear: 'Y haga clic en "Crear producto".',
  cero: 'El producto queda creado, con existencia en cero. La existencia se suma cuando llega la mercancía, en Entrada de mercancía, o con Ajustar existencia.',
  editar: 'Para cambiar un precio, abra los tres puntitos del producto, y elija Editar.',
  cambiar: 'Cambie el precio de venta, y haga clic en "Guardar cambios".',
  activo: 'Si deja de vender un producto, mejor quítele la marca de "Producto activo" en vez de eliminarlo. Así no se pierde su historia.',
  despedida: 'Ya sabe manejar su catálogo. En el siguiente video verá qué hacer cuando llega un pedido del proveedor.',
};

test('Capítulo 9: Productos', async () => {
  const d = new Director({
    numero: 9,
    id: '09-productos',
    titulo: 'Productos: crear, buscar y cambiar precios',
    resumen: 'El catálogo completo: existencias, productos nuevos y precios.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const ids = d.negocio.ids;
  const buscador = p.getByPlaceholder('Buscar por nombre o código');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Productos' }), 'Productos'));
  await d.di(G.cifras, async () => {
    await d.apuntar(d.cifra('Productos'));
    await d.pausa(1.3);
    await d.apuntar(d.cifra('Stock bajo'), 'Por acabarse');
    await d.pausa(1.6);
    await d.apuntar(d.cifra('Sin código de barras'), 'Sin código');
  }, { retraso: 1.5 });
  await d.soltar();
  await d.di(G.tabla, () => d.apuntar(p.locator('thead'), 'Columnas'), { retraso: 1 });
  await d.captura('lista', 'La lista de productos con su existencia');
  await d.soltar();
  await d.di(G.rojo, () => d.apuntar(p.getByTestId(`existencia-${ids['Penicilina 4 millones']}`), 'En el mínimo'));
  await d.soltar();
  await d.di(G.desglose, () => d.apuntar(p.getByTestId(`desglose-${ids['Jeringa desechable 5 ml']}`), 'Equivale en cajas'), { retraso: 1.5 });
  await d.soltar();
  await d.di(G.buscar, () => d.escribir(buscador, 'vitamina', { velocidad: 150 }), { retraso: 2 });
  await d.pausa(0.8);
  await buscador.fill('');

  await d.di(G.nuevo, () => d.clic(p.getByRole('button', { name: 'Nuevo producto' }), 'Nuevo producto'), { retraso: 1.5 });
  const dialogo = p.getByRole('dialog');
  await d.di(G.nombre, () => d.escribir(dialogo.locator('#nombre'), 'Concentrado cerdo levante', { velocidad: 80 }));
  await d.di(G.codigo, async () => {
    await d.clic(p.locator('#codigoBarras'), 'Código de barras');
    await d.escanear(COD.cerdo, 'Concentrado cerdo levante');
  }, { retraso: 0.3 });
  await d.di(G.categoria, async () => {
    await d.clic(dialogo.getByRole('combobox').filter({ hasText: 'Seleccionar categoría' }), 'Categoría', { espera: 0.4 });
    await d.clic(p.getByRole('option', { name: 'Alimentos y concentrados' }), undefined, { resaltar: false });
  }, { retraso: 0.2 });
  await d.di(G.kilo, () => d.clic(p.getByTestId('producto-se-vende-kilo'), 'Por kilo'), { retraso: 1.5 });
  await d.di(G.bulto, async () => {
    await d.elegir(p.getByTestId('producto-empaque'), 'Bulto');
    await d.escribir(p.getByTestId('producto-por-empaque'), '40', { velocidad: 250 });
  }, { retraso: 0.4 });
  await d.di(G.costo, async () => {
    await d.escribir(p.getByTestId('producto-costo'), '104000', { letrero: 'Costo del bulto', velocidad: 160 });
    await d.apuntar(p.getByTestId('producto-costo-unidad'), 'Cada kilo');
  }, { retraso: 1 });
  await d.soltar();
  await d.di(G.precio, async () => {
    await d.escribir(p.getByTestId('producto-precio'), '3400', { letrero: 'Precio del kilo', velocidad: 200 });
    await d.apuntar(p.getByTestId('producto-ganancia'), 'Ganancia por kilo');
  }, { retraso: 1.2 });
  await d.captura('nuevo-producto', 'Producto nuevo por kilo, comprado en bulto de 40 kg');
  await d.soltar();
  await d.di(G.minimo, () => d.escribir(p.locator('#stockMinimo'), '40', { borrar: true, letrero: 'Stock mínimo' }), { retraso: 2.5 });
  await d.di(G.crear, () => d.clic(p.getByRole('button', { name: 'Crear Producto' }), 'Crear producto'));
  await dialogo.waitFor({ state: 'hidden' });
  await d.di(G.cero, async () => {
    await buscador.fill('cerdo');
    await d.apuntar(p.getByRole('row', { name: /Concentrado cerdo levante/ }), 'Producto creado');
  }, { retraso: 0.6 });
  await d.soltar();
  await buscador.fill('');

  await d.di(G.editar, async () => {
    await d.clic(d.puntitos(/Ivermectina/), 'Tres puntitos');
    await d.clic(p.getByRole('menuitem', { name: 'Editar' }), 'Editar', { espera: 0.5 });
  }, { retraso: 1.4 });
  await d.di(G.cambiar, async () => {
    await d.escribir(p.getByTestId('producto-precio'), '15000', { borrar: true, letrero: 'Precio nuevo', velocidad: 160 });
    await d.clic(p.getByRole('button', { name: 'Guardar Cambios' }), 'Guardar cambios', { espera: 0.6 });
  }, { retraso: 0.5 });
  await d.di(G.activo, () => d.aviso('¿Ya no lo vende? Quite la marca de <b>Producto activo</b> en vez de eliminarlo.'));
  await d.aviso(null);
  await d.terminar(
    [
      'Existencia en rojo = llegó al mínimo, toca pedir.',
      '«Nuevo producto»: nombre, código, categoría, cómo se vende y cómo se compra.',
      'Para cambiar precios: ⋯ → Editar → Guardar cambios.',
      'Producto que ya no vende: quite «Producto activo».',
    ],
    G.despedida
  );
});
