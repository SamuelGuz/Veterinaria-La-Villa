import { test } from '@playwright/test';
import { Director } from '../lib/director';

const G = {
  intro: 'El Panel principal es el resumen de su negocio en una sola pantalla. Sirve para ver de un vistazo cómo va.',
  abrir: 'Entre a "Panel principal" desde el menú.',
  hoy: 'Primero, lo que ha vendido hoy, y en cuántos tickets.',
  mes: 'Luego, lo que ha vendido en el mes, y lo que ha comprado en el mes.',
  inventario: 'Aquí, cuánto vale todo lo que tiene en el inventario, a lo que usted lo compró.',
  bajo: 'Y aquí, cuántos productos están por acabarse.',
  grafica: 'La gráfica compara, mes por mes, lo que vende y lo que compra.',
  agotarse: 'A la derecha está la lista de los productos por agotarse. Es su lista de pedidos: lo que toca pedirle al proveedor.',
  ultimas: 'Abajo ve las últimas ventas de hoy,',
  masVendido: 'y lo que más se ha vendido en los últimos treinta días.',
  ver: 'Desde cada recuadro puede ir directo a la pantalla completa. Por ejemplo, "Ver productos".',
  despedida: 'Ese es su Panel principal. En el siguiente video verá cómo poner los datos de su negocio en el ticket, y cómo escoger la impresora.',
};

test('Capítulo 15: Panel principal', async () => {
  const d = new Director({
    numero: 15,
    id: '15-panel-principal',
    titulo: 'El Panel principal: cómo va el negocio',
    resumen: 'Ventas, compras, inventario y lo que hay que pedir, en una sola pantalla.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Panel principal' }), 'Panel principal'));
  await p.getByTestId('pagina-panel').waitFor();
  await p.waitForLoadState('networkidle');
  await d.di(G.hoy, () => d.apuntar(d.cifra('Vendido hoy'), 'Vendido hoy'), { retraso: 0.3 });
  await d.di(G.mes, async () => {
    await d.apuntar(d.cifra('Ventas del mes'), 'Ventas del mes');
    await d.pausa(1.6);
    await d.apuntar(d.cifra('Compras del mes'), 'Compras del mes');
  }, { retraso: 0.2 });
  await d.di(G.inventario, () => d.apuntar(d.cifra('Inventario'), 'Lo que vale su inventario'), { retraso: 0.2 });
  await d.di(G.bajo, () => d.apuntar(d.cifra('Stock bajo'), 'Por acabarse'), { retraso: 0.2 });
  await d.captura('cifras', 'El Panel principal');
  await d.soltar();
  await d.di(G.grafica, () => d.apuntar(d.seccion('Ventas y compras por mes'), 'Ventas y compras'), { retraso: 0.4 });
  await d.soltar();
  await d.di(G.agotarse, () => d.apuntar(d.seccion('Por agotarse'), 'Lista de pedidos'), { retraso: 1 });
  await d.soltar();
  await d.di(G.ultimas, () => d.apuntar(d.seccion('Últimas ventas de hoy'), 'Últimas ventas'), { retraso: 0.2, pausa: 0.2 });
  await d.di(G.masVendido, () => d.apuntar(d.seccion('Lo más vendido (30 días)'), 'Lo más vendido'), { retraso: 0.1 });
  await d.captura('secciones', 'Lo más vendido y las últimas ventas');
  await d.soltar();
  await d.di(G.ver, async () => {
    await d.apuntar(p.getByRole('link', { name: 'Ver productos' }), 'Ver productos');
    await d.pausa(1.2);
    await d.clic(p.getByRole('link', { name: 'Ver productos' }), 'Ver productos', { espera: 0.2 });
  }, { retraso: 2.2 });
  await d.terminar(
    [
      'Arriba: vendido hoy, ventas y compras del mes, inventario y stock bajo.',
      '«Por agotarse» es su lista de pedidos.',
      'Desde cada recuadro va directo a la pantalla completa.',
    ],
    G.despedida
  );
});
