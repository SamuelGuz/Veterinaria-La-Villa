import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'A veces el cliente lleva varias unidades, o cambia de opinión. En este video verá cómo corregir la lista antes de cobrar.',
  escanear: 'Pasemos unas jeringas por el lector.',
  mas: 'Para sumar una más, haga clic en el botón con el signo más.',
  menos: 'Para quitar una, use el botón con el signo menos.',
  numero: 'Si son muchas, es más fácil escribir la cantidad. Haga clic sobre el número.',
  escribir: 'Escriba cuántas lleva, por ejemplo diez, y presione Enter.',
  diez: 'Listo, ahora son diez jeringas, y el total ya cambió.',
  truco: 'Hay otro truco: antes de pasar el producto, escriba la cantidad y un asterisco. Por ejemplo, tres asterisco.',
  estrella: 'El asterisco es la estrellita. Está en la tecla del signo más, junto con la tecla Mayúscula, o en el teclado de números.',
  tres: 'Ahora pase el producto por el lector. Entran tres de una vez.',
  basura: 'Para quitar un producto de la lista, haga clic en el botecito de basura de su renglón.',
  supr: 'Otra forma: haga clic en el renglón, y presione la tecla Suprimir.',
  vacia: 'Ahora la lista está vacía.',
  cancelarIntro: 'Si el cliente ya no va a llevar nada, no tiene que quitar uno por uno. Pasemos dos productos para verlo.',
  cancelar: 'Haga clic en "Cancelar venta". Para evitar errores, el botón le pide un segundo clic.',
  otraVez: 'Haga clic otra vez, y la lista queda vacía.',
  nada: 'No se guardó ninguna venta, y el inventario no cambia.',
  atajos: 'Debajo de la lista siempre tiene un recordatorio de las teclas rápidas.',
  despedida: 'Con esto ya puede corregir cualquier venta antes de cobrar. En el siguiente video verá cómo vender por kilo.',
};

test('Capítulo 3: Cambiar cantidades y quitar productos', async () => {
  const d = new Director({
    numero: 3,
    id: '03-cantidades',
    titulo: 'Cambiar cantidades y quitar productos',
    resumen: 'Corregir la lista antes de cobrar: más, menos, escribir la cantidad, quitar y cancelar.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const jeringaId = d.negocio.ids['Jeringa desechable 5 ml'];
  const renglonJeringa = p.getByTestId(`renglon-${jeringaId}`);

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.escanear, () => d.escanear(COD.jeringa, 'Jeringa desechable 5 ml'), { retraso: 0.5 });
  await d.di(G.mas, async () => {
    await d.clic(renglonJeringa.getByRole('button', { name: 'Agregar uno' }), 'Más uno');
    await d.pausa(0.5);
    await d.clic(renglonJeringa.getByRole('button', { name: 'Agregar uno' }), undefined, { resaltar: false });
  }, { retraso: 1.5 });
  await d.di(G.menos, () => d.clic(renglonJeringa.getByRole('button', { name: 'Quitar uno' }), 'Menos uno'), { retraso: 1.2 });
  await d.captura('mas-menos', 'Botones más y menos del renglón');
  await d.di(G.numero, () => d.clic(p.getByTestId(`cantidad-${jeringaId}`), 'Clic en el número'), { retraso: 2.5 });
  await d.di(G.escribir, async () => {
    await d.escribir(p.getByTestId('cantidad-input'), '10', { borrar: true });
    await d.pausa(0.8);
    await d.tecla('Enter', 'Aceptar');
  }, { retraso: 1.2 });
  await d.di(G.diez, () => d.apuntar(renglonJeringa, '10 jeringas'));
  await d.soltar();

  await d.di(G.truco, async () => {
    await d.apuntar(p.getByTestId('scan-input'), 'Recuadro de escaneo');
    await d.pausa(2.2);
    await d.teclear('3*');
  }, { retraso: 1.5 });
  await d.di(G.estrella, () => d.aviso('El asterisco <b>*</b> es la estrellita: <b>Mayúscula + tecla del +</b>, o en el teclado de números.'));
  await d.aviso(null);
  await d.soltar();
  const despId = d.negocio.ids['Desparasitante perro tableta'];
  await d.di(G.tres, async () => {
    await d.escanear(COD.desparasitante, 'Desparasitante perro tableta');
    await d.apuntar(p.getByTestId(`cantidad-${despId}`), '¡Entraron 3!');
  });
  await d.captura('tres-asterisco', 'Con 3* entran tres de una vez');
  await d.soltar();
  await d.di(G.basura, () => d.clic(p.getByRole('button', { name: 'Quitar Desparasitante perro tableta' }), 'Quitar'), { retraso: 2.2 });
  await d.di(G.supr, async () => {
    await d.clic(renglonJeringa.locator('td').first(), 'Clic en el renglón');
    await d.pausa(0.6);
    await d.tecla('Delete', 'Quitar', 'Supr');
  }, { retraso: 1 });
  await d.di(G.vacia);

  await d.di(G.cancelarIntro, async () => {
    await d.escanear(COD.alimentoPerro, 'Alimento perro adulto x 2 kg');
    await d.escanear(COD.vitamina, 'Vitamina AD3E x 100 ml');
  }, { retraso: 2.5 });
  // El segundo clic tiene que llegar antes de 3 segundos (si no, el botón vuelve a "Cancelar venta")
  await d.di(G.cancelar, () => d.apuntar(p.getByRole('button', { name: 'Cancelar venta' }), 'Cancelar venta'));
  await d.clic(p.getByRole('button', { name: 'Cancelar venta' }), 'Cancelar venta', { espera: 0.2 });
  // Sin foto aquí: tomarla demora y el botón vuelve a "Cancelar venta" a los 3 segundos
  await d.di(G.otraVez, () => d.clic(p.getByRole('button', { name: 'Clic otra vez para vaciar' }), 'Clic otra vez', { espera: 0.4 }), { retraso: 0.1 });
  await d.di(G.nada);
  await d.di(G.atajos, () => d.apuntar(p.locator('div.border-t.flex-wrap', { hasText: 'varias piezas' }), 'Teclas rápidas'));
  await d.soltar();
  await d.terminar(
    [
      'Botones + y − para sumar o quitar de a uno.',
      'Clic en el número para escribir la cantidad.',
      '3* y luego el producto: entran 3 de una vez.',
      'Basurita o tecla Supr para quitar un producto.',
      '«Cancelar venta» (dos clics) vacía la lista sin guardar nada.',
    ],
    G.despedida
  );
});
