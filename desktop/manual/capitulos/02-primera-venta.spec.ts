import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'En este video vamos a hacer una venta completa: pasar los productos por el lector, cobrar y entregar el recibo.',
  pantalla: 'Esta es la pantalla de la Caja. Es la que se abre siempre al entrar a la app.',
  recuadro: 'Arriba está el recuadro de escaneo. Ahí es donde el lector escribe el código de cada producto.',
  escanear: 'Para vender, tome el producto y pase el código de barras por el lector. Escuchará un pitido.',
  aparece: 'Listo. El producto aparece en la lista, con su precio.',
  total: 'A la derecha está el total a cobrar, en letra grande.',
  otroIgual: 'Si el cliente lleva otro igual, vuelva a pasarlo por el lector. La cantidad sube a dos.',
  otro: 'Ahora pasemos otro producto: un alimento para perro.',
  sinCuentas: 'El total se actualiza solo. No tiene que hacer ninguna cuenta.',
  cobrar: 'Cuando el cliente ya tiene todo, haga clic en el botón verde Cobrar. También puede presionar la tecla {F2|efe dos}.',
  ventana: 'Se abre la ventana de cobro. Arriba aparece otra vez el total.',
  efectivo: 'El pago en efectivo ya viene marcado.',
  pagoCon: 'En "Pagó con", escriba con cuánto le pagó el cliente. Por ejemplo, {$ 50.000|cincuenta mil pesos}.',
  cambio: 'La app calcula el cambio sola. Aquí dice cuánto le debe devolver: {$ 1.000|mil pesos}.',
  confirmar: 'Para terminar, haga clic en "Cobrar e imprimir", o presione la tecla Enter.',
  recibo: 'La venta queda guardada y la impresora saca el recibo. Entrégueselo al cliente junto con el cambio.',
  queTrae: 'En el recibo salen los productos, el total, con cuánto pagó y el cambio.',
  ultima: 'Abajo, en "Última venta", queda el cambio a la vista, por si se le olvida.',
  reimprimir: 'Si el recibo no salió, o el cliente quiere otro, use "Reimprimir ticket".',
  siguiente: 'Y la caja queda vacía, lista para el siguiente cliente.',
  despedida: 'Así de fácil se hace una venta. En el siguiente video verá cómo cambiar cantidades y quitar productos de la lista.',
};

test('Capítulo 2: Su primera venta', async () => {
  const d = new Director({
    numero: 2,
    id: '02-primera-venta',
    titulo: 'Su primera venta',
    resumen: 'Pasar los productos por el lector, cobrar en efectivo y entregar el recibo.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.pantalla, () => d.apuntar(p.getByRole('link', { name: 'Caja' }), 'Caja'));
  await d.soltar();
  await d.di(G.recuadro, () => d.apuntar(p.getByTestId('scan-input'), 'Recuadro de escaneo'));
  await d.soltar();
  await d.captura('recuadro', 'El recuadro de escaneo, arriba de la lista');
  await d.di(G.escanear, () => d.escanear(COD.ivermectina, 'Ivermectina 1% x 50 ml'), { retraso: 1.2 });
  const renglon = p.getByTestId('tabla-carrito').locator('tbody tr').first();
  await d.di(G.aparece, () => d.apuntar(renglon, 'Producto agregado'));
  await d.di(G.total, () => d.apuntar(p.getByTestId('caja-total'), 'Total a cobrar'));
  await d.soltar();
  await d.di(G.otroIgual, async () => {
    await d.escanear(COD.ivermectina, 'Ivermectina 1% x 50 ml');
    await d.apuntar(renglon.locator('[data-testid^="cantidad-"]'), 'Cantidad: 2');
  });
  await d.soltar();
  await d.di(G.otro, () => d.escanear(COD.alimentoPerro, 'Alimento perro adulto x 2 kg'), { retraso: 0.8 });
  await d.di(G.sinCuentas, () => d.apuntar(p.getByTestId('caja-total'), 'Se suma solo'));
  await d.captura('lista', 'Productos en la lista y el total a cobrar');
  await d.soltar();
  await d.di(G.cobrar, () => d.clic(p.getByTestId('boton-cobrar'), 'Cobrar (F2)', { espera: 2.2 }));
  await d.di(G.ventana, () => d.apuntar(p.getByTestId('cobrar-total'), 'Total'));
  await d.di(G.efectivo, () => d.apuntar(p.getByTestId('metodo-EFECTIVO'), 'Efectivo'));
  await d.soltar();
  await d.di(G.pagoCon, () => d.escribir(p.getByTestId('pago-con'), '50000', { letrero: 'Pagó con' }), { retraso: 1.5 });
  await d.di(G.cambio, () => d.apuntar(p.getByTestId('cobrar-cambio'), 'Cambio para el cliente'));
  await d.captura('cobrar', 'La ventana de cobro con el cambio calculado');
  await d.soltar();
  await d.di(G.confirmar, () => d.clic(p.getByTestId('cobrar-confirmar'), 'Cobrar e imprimir', { espera: 1.6 }));
  await d.di(G.recibo, () => d.ticketSale(), { retraso: 0.2 });
  await d.di(G.queTrae);
  await d.captura('recibo', 'El recibo sale de la impresora');
  await d.guardarTicket();
  await d.di(G.ultima, () => d.apuntar(p.getByTestId('ultima-cambio'), 'Cambio de la última venta'));
  await d.di(G.reimprimir, () => d.apuntar(p.getByRole('button', { name: 'Reimprimir ticket' }), 'Reimprimir ticket'));
  await d.soltar();
  await d.di(G.siguiente, () => d.apuntar(p.getByTestId('scan-input'), 'Listo para el siguiente'));
  await d.soltar();
  await d.terminar(
    [
      'Pase cada producto por el lector: se agrega solo a la lista.',
      'Para cobrar: botón verde «Cobrar» o tecla F2.',
      'Escriba con cuánto pagó el cliente y la app le dice el cambio.',
      '«Cobrar e imprimir» guarda la venta y saca el recibo.',
    ],
    G.despedida
  );
});
