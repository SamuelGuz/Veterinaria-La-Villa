import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'Algunos productos, como el concentrado o la sal, se venden por kilo. Primero se pesan en la báscula, y luego se escribe el peso en la caja.',
  escanear: 'Pase por el lector el código del bulto, o el de la etiqueta del producto.',
  pregunta: 'Como se vende por kilo, la app le pregunta: ¿Cuántos kilos?',
  peso: 'Escriba lo que marcó la báscula. Por ejemplo, dos coma cinco, que son dos kilos y medio.',
  coma: 'Use la coma para los decimales: medio kilo es cero coma cinco.',
  valor: 'Abajo se ve el precio del kilo y cuánto vale lo que va a llevar.',
  enter: 'Presione Enter, o haga clic en Aceptar.',
  renglon: 'En la lista aparece con los kilos y el precio por kilo.',
  corregir: 'Si se equivocó en el peso, haga clic sobre los kilos y escriba el peso correcto. Por ejemplo, tres.',
  sinCodigo: 'Si el producto no tiene código, escriba parte del nombre y presione Enter. Por ejemplo: sal.',
  kiloYMedio: 'Sale la misma pregunta. Escriba uno coma cinco, para un kilo y medio, y Enter.',
  cobrar: 'Ahora cobremos. Abra el cobro con {F2|efe dos}, y como le pagan justo, use el botón "Exacto".',
  confirmar: 'Y "Cobrar e imprimir".',
  recibo: 'En el recibo sale el peso de cada producto y su precio por kilo.',
  despedida: 'Así se venden los productos por kilo. En el siguiente video verá cómo vender productos que no tienen código de barras.',
};

test('Capítulo 4: Vender por kilo', async () => {
  const d = new Director({
    numero: 4,
    id: '04-por-kilo',
    titulo: 'Vender por kilo',
    resumen: 'Concentrado, sal y todo lo que se pesa en la báscula.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const concentradoId = d.negocio.ids['Concentrado pollo engorde'];

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.escanear, () => d.escanear(COD.concentrado, 'Concentrado pollo engorde'), { retraso: 1.5 });
  const dialogo = p.getByTestId('cantidad-dialog');
  await d.di(G.pregunta, () => d.apuntar(dialogo.getByRole('heading'), '¿Cuántos kilos?'));
  await d.soltar();
  await d.di(G.peso, () => d.escribir(p.getByTestId('cantidad-input'), '2,5', { velocidad: 260 }), { retraso: 2.5 });
  await d.di(G.coma, () => d.aviso('Medio kilo: <b>0,5</b> · Un cuarto: <b>0,25</b> · Kilo y medio: <b>1,5</b>'));
  await d.aviso(null);
  await d.di(G.valor, () => d.apuntar(dialogo.getByText(/Precio:/).locator('xpath=..'), 'Precio del kilo y total'));
  await d.captura('kilos', 'La caja pregunta cuántos kilos');
  await d.soltar();
  await d.di(G.enter, () => d.tecla('Enter', 'Aceptar'));
  await d.di(G.renglon, () => d.apuntar(p.getByTestId(`renglon-${concentradoId}`), '2,5 kg'));
  await d.soltar();
  await d.di(G.corregir, async () => {
    await d.clic(p.getByTestId(`cantidad-${concentradoId}`), 'Clic en los kilos');
    await d.escribir(p.getByTestId('cantidad-input'), '3', { borrar: true });
    await d.pausa(0.4);
    await d.tecla('Enter', 'Aceptar');
  }, { retraso: 2.5 });
  await d.di(G.sinCodigo, async () => {
    await d.escribir(p.getByTestId('scan-input'), 'sal', { velocidad: 180 });
    await d.tecla('Enter');
  }, { retraso: 3 });
  await d.di(G.kiloYMedio, async () => {
    await d.escribir(p.getByTestId('cantidad-input'), '1,5', { velocidad: 260 });
    await d.tecla('Enter', 'Aceptar');
  }, { retraso: 1.5 });
  await d.captura('lista-kilos', 'Productos por kilo en la lista');
  await d.di(G.cobrar, async () => {
    await d.tecla('F2', 'Cobrar');
    await d.pausa(1.5);
    await d.clic(p.getByTestId('cobrar-dialog').getByRole('button', { name: 'Exacto' }), 'Exacto');
  }, { retraso: 1.5 });
  await d.di(G.confirmar, () => d.clic(p.getByTestId('cobrar-confirmar'), 'Cobrar e imprimir', { espera: 0.6 }), { retraso: 0.1 });
  await d.di(G.recibo, () => d.ticketSale(), { retraso: 0.2, pausa: 1.5 });
  await d.captura('recibo-kilos', 'El recibo con el peso de cada producto');
  await d.guardarTicket();
  await d.terminar(
    [
      'Pese primero en la báscula.',
      'Pase el código, o escriba el nombre y Enter.',
      'Escriba los kilos con coma: 2,5 = dos kilos y medio.',
      'Para corregir el peso, clic sobre los kilos.',
    ],
    G.despedida
  );
});
