import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { api } from '../../e2e/helpers';

const G = {
  intro: 'No todo se vende por unidad. Unos productos se pesan, y otros, como los líquidos, se miden. En este video verá cómo usar cada medida.',
  abrir: 'Entre a Productos, y haga clic en "Nuevo producto".',
  nombre: 'Creemos una ivermectina que se vende por centímetros. Escriba el nombre y elija la categoría.',
  grupos: 'En "¿Cómo se vende?" las opciones están en tres grupos. Mire cuál le corresponde a su producto.',
  cuenta: 'Se cuenta: por unidad. Es lo que se vende por piezas, como un collar. Las vacunas que se venden por dosis también van aquí.',
  pesa: 'Se pesa: por kilo, por libra o por gramo. Es lo que se pone en la báscula, como el concentrado, la sal o las semillas.',
  mide: 'Se mide: por mililitro, o por centímetro, que es lo mismo que {cc|ce ce}. Es para los líquidos que se sirven con jeringa.',
  elegir: 'Esta ivermectina se vende por centímetros: elija "Por centímetro".',
  frasco: 'Se compra en frasco de quinientos centímetros. Elija "Frasco", y escriba quinientos.',
  costo: 'Escriba lo que le costó el frasco completo: {$ 60.000|sesenta mil pesos}. Debajo sale cuánto le cuesta cada {cc|ce ce}.',
  precio: 'Y el precio de venta de cada {cc|ce ce}: {$ 300|trescientos pesos}. La app le muestra lo que gana.',
  crear: 'Haga clic en "Crear producto". Cuando lleguen los frascos, regístrelos en Entrada de mercancía, y la app los suma en {cc|ce ce}.',
  caja: 'Ahora vendamos. Vaya a la Caja y escriba "iver".',
  lista: 'En la lista sale cada producto con su precio. Elija la ivermectina por {cc|ce ce}.',
  cuantosCc: 'Como se vende por centímetros, la app pregunta: ¿Cuántos {cc|ce ce}? Escriba veinte, y Enter.',
  libra: 'Con lo que se vende por libra pasa igual. Escriba "gato", Enter, y la app pregunta: ¿Cuántas libras? Escriba dos.',
  gramo: 'Y por gramo: escriba "cilantro", Enter, y a la pregunta ¿Cuántos gramos?, escriba cincuenta.',
  renglones: 'En la lista cada producto sale con su medida: {cc|ce ce}, libras y gramos.',
  cobrar: 'Cobre como siempre: {F2|efe dos}, "Exacto", y "Cobrar e imprimir".',
  recibo: 'En el recibo sale cuánto llevó de cada cosa, y el precio por {cc|ce ce}, por libra o por gramo.',
  despedida: 'Con esto ya sabe usar toda la app. ¡Muchos éxitos con sus ventas!',
};

const IVER = 'Ivermectina 1% por cc';
const GATO = 'Concentrado gato por libra';
const CILANTRO = 'Semilla de cilantro por gramo';

test('Capítulo 20: Kilo, libra, gramo, ml y cc', async () => {
  const d = new Director({
    numero: 20,
    id: '20-unidades-de-medida',
    titulo: 'Kilo, libra, gramo, ml y cc',
    resumen: 'Cómo vender lo que se cuenta, lo que se pesa y lo que se mide.',
  });
  await d.empezar(Object.values(G), {
    // Un producto por libra y otro por gramo, ya con existencia
    datos: async (dir) => {
      const { categorias } = dir.negocio;
      const nuevos = [
        { nombre: GATO, categoriaId: categorias['Mascotas'], unidadMedida: 'lb', precioCompra: 4500, precioVenta: 6000, stock: 40 },
        { nombre: CILANTRO, categoriaId: categorias['Insumos'], unidadMedida: 'g', precioCompra: 25, precioVenta: 40, stock: 2000 },
      ];
      for (const { stock, ...p } of nuevos) {
        const r = await api(dir.page, 'POST', '/productos', { ...p, ventaGranel: true, stockMinimo: 0, activo: true });
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
        await api(dir.page, 'POST', '/movimientos/lote', { items: [{ productoId: r.body.data.id, cantidad: stock, precioUnitario: p.precioCompra }] });
      }
    },
  });
  const p = d.page;
  const fila = (grupo: string) => p.getByText(grupo, { exact: true }).locator('xpath=../..');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, async () => {
    await d.clic(p.getByRole('link', { name: 'Productos' }), 'Productos');
    await d.pausa(0.6);
    await d.clic(p.getByRole('button', { name: 'Nuevo producto' }), 'Nuevo producto');
  }, { retraso: 0.6 });
  const dialogo = p.getByRole('dialog');
  await d.di(G.nombre, async () => {
    await d.escribir(dialogo.locator('#nombre'), IVER, { velocidad: 80 });
    await d.clic(dialogo.getByRole('combobox').filter({ hasText: 'Seleccionar categoría' }), 'Categoría', { espera: 0.4 });
    await d.clic(p.getByRole('option', { name: 'Antiparasitarios' }), undefined, { resaltar: false });
  }, { retraso: 0.3 });
  await d.di(G.grupos, () => d.apuntar(p.getByRole('radiogroup', { name: '¿Cómo se vende?' }), '¿Cómo se vende?'), { retraso: 0.6 });
  await d.di(G.cuenta, () => d.apuntar(fila('Se cuenta'), 'Se cuenta: por unidad'), { retraso: 0.3 });
  await d.di(G.pesa, () => d.apuntar(fila('Se pesa'), 'Se pesa: kilo, libra, gramo'), { retraso: 0.3 });
  await d.di(G.mide, () => d.apuntar(fila('Se mide'), 'Se mide: ml o cc'), { retraso: 0.3 });
  await d.captura('como-se-vende', 'Las tres formas de vender: se cuenta, se pesa o se mide');
  await d.soltar();
  await d.di(G.elegir, () => d.clic(p.getByTestId('producto-se-vende-cc'), 'Por centímetro (cc)'), { retraso: 1.6 });
  await d.di(G.frasco, async () => {
    await d.elegir(p.getByTestId('producto-empaque'), 'Frasco');
    await d.escribir(p.getByTestId('producto-por-empaque'), '500', { velocidad: 250 });
  }, { retraso: 0.6 });
  await d.di(G.costo, async () => {
    await d.escribir(p.getByTestId('producto-costo'), '60000', { letrero: 'Costo del frasco', velocidad: 160 });
    await d.apuntar(p.getByTestId('producto-costo-unidad'), 'Cada cc');
  }, { retraso: 1 });
  await d.soltar();
  await d.di(G.precio, async () => {
    await d.escribir(p.getByTestId('producto-precio'), '300', { letrero: 'Precio del cc', velocidad: 200 });
    await d.apuntar(p.getByTestId('producto-ganancia'), 'Ganancia por cc');
  }, { retraso: 1.2 });
  await d.captura('producto-por-cc', 'Ivermectina por cc, comprada en frasco de 500');
  await d.soltar();
  await d.di(G.crear, () => d.clic(p.getByRole('button', { name: 'Crear Producto' }), 'Crear producto'), { retraso: 0.4 });
  await dialogo.waitFor({ state: 'hidden' });
  // Llegan dos frascos (sin mostrarlo): 1.000 cc para vender
  const iver = (await api(p, 'GET', `/productos?limit=10&search=${encodeURIComponent(IVER)}`)).body.data[0];
  await api(p, 'POST', '/movimientos/lote', { items: [{ productoId: iver.id, cantidad: 1000, precioUnitario: 120 }] });

  await d.di(G.caja, async () => {
    await d.clic(p.getByRole('link', { name: 'Caja' }), 'Caja');
    await d.pausa(0.8);
    await d.escribir(p.getByTestId('scan-input'), 'iver', { velocidad: 180 });
  }, { retraso: 0.6 });
  await d.di(G.lista, () => d.clic(p.getByTestId('sugerencia').filter({ hasText: 'por cc' }), 'Ivermectina por cc'), { retraso: 2.2 });
  const dialogoCantidad = p.getByTestId('cantidad-dialog');
  await d.di(G.cuantosCc, async () => {
    await d.apuntar(dialogoCantidad.getByRole('heading'), '¿Cuántos cc?');
    await d.escribir(p.getByTestId('cantidad-input'), '20', { velocidad: 260 });
    await d.pausa(0.5);
    await d.tecla('Enter', 'Aceptar');
  }, { retraso: 1.2 });
  await d.di(G.libra, async () => {
    await d.escribir(p.getByTestId('scan-input'), 'gato', { velocidad: 180 });
    await d.tecla('Enter');
    await d.apuntar(dialogoCantidad.getByRole('heading'), '¿Cuántas libras?');
    await d.escribir(p.getByTestId('cantidad-input'), '2', { velocidad: 260 });
    await d.pausa(0.4);
    await d.tecla('Enter', 'Aceptar');
  }, { retraso: 1.2 });
  await d.di(G.gramo, async () => {
    await d.escribir(p.getByTestId('scan-input'), 'cilantro', { velocidad: 180 });
    await d.tecla('Enter');
    await d.apuntar(dialogoCantidad.getByRole('heading'), '¿Cuántos gramos?');
    await d.escribir(p.getByTestId('cantidad-input'), '50', { velocidad: 260 });
    await d.pausa(0.4);
    await d.tecla('Enter', 'Aceptar');
  }, { retraso: 0.6 });
  await d.di(G.renglones, () => d.apuntar(p.getByTestId('tabla-carrito'), 'cc, libras y gramos'), { retraso: 0.3 });
  await d.captura('caja-medidas', 'En la Caja cada producto con su medida');
  await d.soltar();
  await d.di(G.cobrar, async () => {
    await d.tecla('F2', 'Cobrar');
    await d.pausa(1.2);
    await d.clic(p.getByTestId('cobrar-dialog').getByRole('button', { name: 'Exacto' }), 'Exacto');
    await d.clic(p.getByTestId('cobrar-confirmar'), 'Cobrar e imprimir', { espera: 0.6 });
  }, { retraso: 1.2 });
  await d.di(G.recibo, () => d.ticketSale(), { retraso: 0.2, pausa: 1.5 });
  await d.captura('recibo-medidas', 'El recibo con cc, libras y gramos');
  await d.guardarTicket();
  await d.terminar(
    [
      'Se cuenta → Por unidad (también las dosis).',
      'Se pesa → Por kilo, por libra o por gramo.',
      'Se mide → Por mililitro o por cc (líquidos).',
      'Los líquidos se compran en «Frasco»: el costo es el del frasco.',
      'En la Caja la app pregunta cuánto lleva en esa medida.',
    ],
    G.despedida
  );
});
