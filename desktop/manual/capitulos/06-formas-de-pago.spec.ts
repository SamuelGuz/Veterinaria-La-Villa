import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'En este video verá todas las formas de cobrar: con billetes, con el pago exacto, con tarjeta y con transferencia.',
  escanear: 'Pasemos dos productos por el lector.',
  f2: 'Esta vez abrimos el cobro con la tecla {F2|efe dos}.',
  billetes: 'Debajo de "Pagó con", la app le sugiere billetes. Si el cliente le da uno de esos, solo haga clic en él. Por ejemplo, {$ 60.000|sesenta mil pesos}.',
  cambio: 'Y el cambio aparece de una vez: {$ 9.500|nueve mil quinientos pesos}.',
  falta: 'Si escribe un valor menor que el total, la app le dice cuánto falta, y no deja cobrar hasta que lo corrija.',
  exacto: 'Si le pagan justo, use el botón "Exacto". Si deja "Pagó con" vacío, también se toma como pago exacto.',
  escape: 'Si abrió el cobro por error, presione la tecla Escape. Vuelve a la lista sin perder nada.',
  otraVez: 'Abrámoslo otra vez.',
  tarjeta: 'Si le pagan con tarjeta, haga clic en "Tarjeta". Ya no se pregunta con cuánto pagó.',
  cobrar: 'Y cobre como siempre, con "Cobrar e imprimir".',
  recibo: 'En el recibo queda escrito que se pagó con tarjeta.',
  transfer: 'Con transferencia, por ejemplo Nequi o Daviplata, es igual. Pasemos otro producto y abramos el cobro.',
  elegir: 'Elija "Transferencia". Revise en su celular que la plata sí llegó, y luego presione Enter para cobrar.',
  ventas: 'En la pantalla Ventas puede ver después cómo se pagó cada recibo.',
  despedida: 'Ya conoce todas las formas de pago. En el siguiente video aprenderá a registrar un producto nuevo desde la caja.',
};

test('Capítulo 6: Formas de pago', async () => {
  const d = new Director({
    numero: 6,
    id: '06-formas-de-pago',
    titulo: 'Formas de pago',
    resumen: 'Efectivo con cambio, pago exacto, tarjeta y transferencia.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const dialogo = p.getByTestId('cobrar-dialog');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.escanear, async () => {
    await d.escanear(COD.purgante, 'Purgante bovino x 500 ml');
    await d.escanear(COD.vitamina, 'Vitamina AD3E x 100 ml');
  }, { retraso: 0.3 });
  await d.di(G.f2, () => d.tecla('F2', 'Cobrar'), { retraso: 1.8 });
  await d.di(G.billetes, async () => {
    await d.apuntar(dialogo.getByRole('button', { name: 'Exacto' }).locator('xpath=..'), 'Billetes sugeridos');
    await d.pausa(3.5);
    await d.clic(dialogo.getByRole('button', { name: /60\.000/ }), '$ 60.000');
  }, { retraso: 2.5 });
  await d.di(G.cambio, () => d.apuntar(p.getByTestId('cobrar-cambio'), 'Cambio'));
  await d.captura('billetes', 'Billetes sugeridos y el cambio');
  await d.soltar();
  await d.di(G.falta, async () => {
    await d.escribir(p.getByTestId('pago-con'), '50000', { borrar: true });
    await d.apuntar(dialogo.getByText(/^Faltan/), 'Falta plata');
  }, { retraso: 1.5 });
  await d.captura('faltan', 'Si el pago no alcanza, la app dice cuánto falta');
  await d.soltar();
  await d.di(G.exacto, () => d.clic(dialogo.getByRole('button', { name: 'Exacto' }), 'Exacto'), { retraso: 1.2 });
  await d.di(G.escape, () => d.tecla('Escape', 'Cerrar', 'Esc'), { retraso: 2.5 });
  await d.di(G.otraVez, () => d.tecla('F2', 'Cobrar'));
  await d.di(G.tarjeta, () => d.clic(p.getByTestId('metodo-TARJETA'), 'Tarjeta'), { retraso: 1.5 });
  await d.captura('tarjeta', 'Pago con tarjeta');
  await d.di(G.cobrar, () => d.clic(p.getByTestId('cobrar-confirmar'), 'Cobrar e imprimir', { espera: 0.5 }), { retraso: 0.4 });
  await d.di(G.recibo, () => d.ticketSale(), { retraso: 0.1, pausa: 1.2 });
  await d.guardarTicket();
  await d.di(G.transfer, async () => {
    await d.escanear(COD.collar, 'Collar antipulgas perro');
    await d.tecla('F2', 'Cobrar');
  }, { retraso: 2.4 });
  await d.di(G.elegir, async () => {
    await d.clic(p.getByTestId('metodo-TRANSFERENCIA'), 'Transferencia');
    await d.pausa(3.2);
    await d.tecla('Enter', 'Cobrar');
  }, { retraso: 0.5 });
  await d.ticketSale();
  await d.pausa(1.5);
  await d.guardarTicket();
  await d.di(G.ventas, () => d.apuntar(p.getByRole('link', { name: 'Ventas' }), 'Ventas'));
  await d.soltar();
  await d.terminar(
    [
      'Billetes sugeridos: un clic y sale el cambio.',
      '«Exacto», o «Pagó con» vacío = pago exacto.',
      'Tarjeta o Transferencia: elíjalo antes de cobrar.',
      'Esc cierra el cobro sin perder la lista.',
    ],
    G.despedida
  );
});
