import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'Cuando llega un pedido del proveedor, hay que sumarlo al inventario. Para eso está Entrada de mercancía.',
  abrir: 'Abra "Entrada de mercancía" en el menú.',
  parecida: 'Se parece a la Caja, pero aquí los productos se suman al inventario, en vez de restarse.',
  proveedor: 'A la derecha, elija el proveedor que le trajo el pedido.',
  factura: 'Y escriba el número de la factura o de la remisión.',
  jeringas: 'Ahora haga clic en el recuadro de escaneo, y pase por el lector cada caja que llegó. Empecemos con las jeringas.',
  cajas: 'Como las jeringas se compran por caja, cada pasada cuenta una caja completa, de cien unidades.',
  otra: 'Llegó otra caja: pásela también.',
  tres: 'Del concentrado llegaron tres bultos. Escriba tres asterisco, y pase un bulto por el lector.',
  costo: 'Aquí está el costo del bulto. Si el proveedor le cambió el precio, corríjalo en el renglón. Por ejemplo, {$ 98.000|noventa y ocho mil pesos}, y Enter.',
  total: 'A la derecha se ve el costo total del pedido. Compárelo con la factura.',
  registrar: 'Si todo está bien, haga clic en "Registrar entrada".',
  listo: 'Listo. Lo que llegó ya quedó sumado al inventario.',
  revisar: 'Revisemos en Productos. Busquemos las jeringas.',
  subio: 'Antes había doscientas treinta. Ahora hay cuatrocientas treinta: cuatro cajas completas y treinta sueltas.',
  sueltos: 'Los productos que no vienen en caja se cuentan de a uno: cada pasada por el lector suma una unidad.',
  despedida: 'Así se registra lo que llega. En el siguiente video verá cómo corregir la existencia cuando algo no cuadra.',
};

test('Capítulo 10: Llegó el pedido (entrada de mercancía)', async () => {
  const d = new Director({
    numero: 10,
    id: '10-entrada-de-mercancia',
    titulo: 'Llegó el pedido: entrada de mercancía',
    resumen: 'Sumar al inventario lo que trae el proveedor, por cajas y bultos.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const ids = d.negocio.ids;

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Entrada de mercancía' }), 'Entrada de mercancía'));
  await p.getByTestId('pagina-entrada').waitFor();
  await d.di(G.parecida);
  await d.di(G.proveedor, () => d.elegir(p.locator('#proveedor'), 'Distribuidora El Campo'), { retraso: 0.6 });
  await d.di(G.factura, () => d.escribir(p.locator('#factura'), 'FAC-2041', { velocidad: 160 }));
  await d.di(G.jeringas, async () => {
    // El cursor quedó en la factura: primero se vuelve al recuadro de escaneo
    await d.clic(p.getByTestId('scan-input'), 'Recuadro de escaneo', { espera: 0.4 });
    await d.escanear(COD.jeringa, 'Jeringa desechable 5 ml');
  }, { retraso: 1.2 });
  await d.di(G.cajas, () => d.apuntar(p.getByTestId(`cantidad-${ids['Jeringa desechable 5 ml']}`), '1 caja = 100 unidades'), { retraso: 0.8 });
  await d.soltar();
  await d.di(G.otra, () => d.escanear(COD.jeringa, 'Jeringa desechable 5 ml'), { retraso: 0.6 });
  await d.di(G.tres, async () => {
    await d.apuntar(p.getByTestId('scan-input'), 'Recuadro de escaneo', { resaltar: false });
    await d.teclear('3*');
    await d.escanear(COD.concentrado, 'Concentrado pollo engorde');
  }, { retraso: 2.6 });
  const costoBulto = p.getByLabel('Costo de Concentrado pollo engorde');
  await d.di(G.costo, async () => {
    await d.apuntar(costoBulto, 'Costo por bulto');
    await d.pausa(2.5);
    await d.escribir(costoBulto, '98.000', { borrar: true, velocidad: 170 });
    await d.tecla('Enter');
  }, { retraso: 0.4 });
  await d.captura('entrada', 'Entrada de mercancía: cajas, bultos y costos');
  await d.di(G.total, () => d.apuntar(p.getByText('Costo total').locator('xpath=..'), 'Costo total'));
  await d.soltar();
  await d.di(G.registrar, () => d.clic(p.getByTestId('boton-registrar-entrada'), 'Registrar entrada'));
  await d.di(G.listo, () => d.apuntar(p.getByRole('region', { name: /Notifications/ }).getByText('Entrada registrada').locator('xpath=..'), 'Entrada registrada'), { retraso: 0.2 });
  await d.soltar();
  await d.di(G.revisar, async () => {
    await d.clic(p.getByRole('link', { name: 'Productos' }), 'Productos');
    await d.escribir(p.getByPlaceholder('Buscar por nombre o código'), 'jeringa', { velocidad: 150 });
  }, { retraso: 0.3 });
  await d.di(G.subio, () => d.apuntar(p.getByTestId(`existencia-${ids['Jeringa desechable 5 ml']}`).locator('xpath=..'), '430 unidades'));
  await d.captura('existencia-subio', 'La existencia subió con la entrada');
  await d.soltar();
  await d.di(G.sueltos);
  await d.terminar(
    [
      'Elija el proveedor y escriba la factura.',
      'Pase cada caja o bulto por el lector (3* para tres de una vez).',
      'Si cambió el costo, corríjalo en el renglón.',
      '«Registrar entrada» lo suma todo al inventario.',
    ],
    G.despedida
  );
});
