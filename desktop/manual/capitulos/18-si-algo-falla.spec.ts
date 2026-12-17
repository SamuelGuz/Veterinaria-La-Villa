import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';
import { fallarProximaImpresion } from '../lib/app';

const G = {
  intro: 'En este último video verá qué hacer cuando algo no sale como esperaba. No se preocupe: casi siempre tiene una solución fácil.',
  lector: 'Primer caso: pasa el lector y no aparece nada en la caja. Casi siempre es porque hay otra ventana adelante, por ejemplo WhatsApp o el navegador.',
  nada: 'Fíjese: el lector pitó, pero el código se fue para la otra ventana.',
  solucion: 'La solución: haga clic en la app, por ejemplo en el recuadro de escaneo, y vuelva a pasar el producto.',
  ventana: 'Ahora sí entró a la venta. Si el código quedó escrito en la otra ventana, bórrelo allá para no enviarlo por error.',
  noEncontrado: 'Segundo caso: escribe un nombre y sale "No encontrado". Revise cómo lo escribió, o busque con una palabra más corta.',
  nuevo: 'Si el producto de verdad no existe, créelo como vio en el capítulo siete.',
  existencia: 'Tercer caso: el renglón sale en rojo. Quiere decir que está vendiendo más de lo que dice la app. Por ejemplo, veinticinco purgantes, cuando solo hay seis.',
  existencia2: 'Baje la cantidad, quite el renglón, o corrija la existencia si de verdad los tiene, como vio en el capítulo once.',
  quitar: 'Aquí lo quitamos con la caneca.',
  pago: 'Cuarto caso: al cobrar, pasa un producto por el lector sin querer. El código cae en "Pagó con", y la app le avisa que eso no es plata.',
  borrar: 'Borre el campo y escriba lo que le pagaron. Si le faltaba un producto, cierre el recuadro y escanéelo primero.',
  papel: 'Quinto caso: la impresora no tiene papel. La venta sí queda guardada, y la app le dice qué revisar.',
  rollo: 'Ponga el rollo de papel, cierre la tapa, y haga clic en "Reimprimir ticket", en el mismo aviso.',
  sale: 'Y el ticket sale.',
  despues: 'Si el aviso ya se cerró, use el botón "Reimprimir ticket" de la última venta.',
  cerro: 'Sexto caso: la app se cerró, o se ve rara. Ciérrela, y vuelva a abrirla con doble clic en el ícono del escritorio. Sus datos no se pierden.',
  ayuda: 'Y recuerde: estos videos siempre están en Ayuda, en el menú. Puede verlos las veces que quiera.',
  despedida: 'En el último video verá cómo cargar muchos productos de una vez con Excel.',
};

test('Capítulo 18: Si algo falla', async () => {
  const d = new Director({
    numero: 18,
    id: '18-si-algo-falla',
    titulo: 'Si algo falla',
    resumen: 'Soluciones rápidas: el lector no responde, no encontrado, sin existencia, sin papel.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const ids = d.negocio.ids;
  const escaneo = p.getByTestId('scan-input');
  const IVERMECTINA = 'Ivermectina 1% x 50 ml';
  const PURGANTE = 'Purgante bovino x 500 ml';

  await d.di(G.intro, () => d.abrirTelon());

  // 1. Otra ventana adelante: el lector escribe allá. (Dentro de la Caja no pasa: la app
  //    devuelve al recuadro todo lo que teclee el lector, aunque se haya hecho clic en otra parte.)
  await d.di(G.lector, async () => {
    await d.pausa(3.5);
    await p.evaluate(() => (window as any).__esc.ventana(true));
  }, { retraso: 0.5 });
  await d.di(G.nada, async () => {
    await d.escanearAfuera(COD.ivermectina, IVERMECTINA);
    await d.apuntar(p.locator('.esc-ventana-campo'), 'El código cayó aquí');
  }, { retraso: 0 });
  await d.captura('otra-ventana', 'Otra ventana adelante: el código se fue para allá');
  await d.soltar();
  await d.di(G.solucion, async () => {
    await d.clic(escaneo, 'Clic en la app', { espera: 0.2 });
    await p.evaluate(() => (window as any).__esc.ventana(false));
    await d.pausa(0.8);
    await d.escanear(COD.ivermectina, IVERMECTINA);
  }, { retraso: 1.8 });
  await d.di(G.ventana, () => d.apuntar(p.getByTestId(`renglon-${ids[IVERMECTINA]}`), 'Ahora sí'), { retraso: 0.2 });
  await d.soltar();

  // 2. No encontrado
  await d.di(G.noEncontrado, async () => {
    await d.escribir(escaneo, 'tijeras', { velocidad: 140 });
    await d.tecla('Enter');
    await d.apuntar(p.getByRole('region', { name: /Notifications/ }).getByText('No encontrado', { exact: true }).locator('xpath=..'), 'No encontrado');
  }, { retraso: 1.2 });
  await d.captura('no-encontrado', 'No encontrado: revise cómo lo escribió');
  await d.soltar();
  await d.di(G.nuevo);

  // 3. No alcanza la existencia
  const renglonPurgante = p.getByTestId(`renglon-${ids[PURGANTE]}`);
  await d.di(G.existencia, async () => {
    await d.clic(escaneo, 'Recuadro de escaneo', { espera: 0.2 });
    await d.teclear('25*');
    await d.escanear(COD.purgante, PURGANTE);
    await d.apuntar(renglonPurgante, 'Solo hay 6');
  }, { retraso: 2.5 });
  await d.captura('sin-existencia', 'Renglón en rojo: no alcanza la existencia');
  await d.di(G.existencia2, () => d.apuntar(p.getByTestId('boton-cobrar'), 'No deja cobrar'), { retraso: 0.6 });
  await d.soltar();
  await d.di(G.quitar, () => d.clic(p.getByRole('button', { name: `Quitar ${PURGANTE}` }), 'Quitar'), { retraso: 0.4 });

  // 4. Un código en "Pagó con"
  const pagoCon = p.getByTestId('pago-con');
  await d.di(G.pago, async () => {
    await d.tecla('F2', 'Cobrar');
    await pagoCon.waitFor();
    await d.pausa(0.6);
    await d.escanear(COD.vitamina, 'Vitamina AD3E x 100 ml');
    await d.apuntar(p.getByTestId('cobrar-error'), 'Eso no es un monto');
  }, { retraso: 2.2 });
  await d.captura('codigo-en-pago', 'Un código de barras cayó en «Pagó con»');
  await d.soltar();
  await d.di(G.borrar, async () => {
    await d.escribir(pagoCon, '20000', { borrar: true, letrero: 'Pagó con', velocidad: 160 });
    await d.apuntar(p.getByTestId('cobrar-cambio'), 'Cambio');
  }, { retraso: 0.3 });
  await d.soltar();

  // 5. Sin papel
  await fallarProximaImpresion(d.app, 'La impresora no detecta papel. Revisa que el rollo esté puesto y salga por la ranura.');
  // Dentro de la región de avisos: el texto también va, un momento, en un anuncio oculto para lectores de pantalla
  const avisoPapel = p.getByRole('region', { name: /Notifications/ }).locator('li').filter({ hasText: 'No se pudo imprimir el ticket' });
  await d.di(G.papel, async () => {
    await d.tecla('Enter', 'Cobrar');
    await d.apuntar(avisoPapel, 'Falta papel');
  }, { retraso: 1 });
  await d.captura('sin-papel', 'La impresora no tiene papel: la venta sí quedó guardada');
  await d.soltar();
  // El aviso dura 15 segundos: se reimprime desde él antes de que se cierre
  await d.di(G.rollo, () => d.clic(avisoPapel.getByRole('button', { name: 'Reimprimir ticket' }), 'Reimprimir ticket'), { retraso: 1.6 });
  await d.di(G.sale, () => d.ticketSale(), { retraso: 0, pausa: 1.4 });
  await d.guardarTicket();
  await d.di(G.despues, () => d.apuntar(p.getByTestId('ultima-venta').getByRole('button', { name: 'Reimprimir ticket' }), 'También aquí'), { retraso: 1.2 });
  await d.soltar();

  // 6. La app se cerró
  const icono = await p.evaluate(() => (window as any).__esc.escritorio(true));
  await p.evaluate(() => {
    const e = document.querySelector('.esc-escritorio') as HTMLElement;
    e.style.zIndex = '2147483350';
  });
  await d.di(G.cerro, async () => {
    await d.pausa(3.2);
    await d.moverA(icono.x + icono.width / 2, icono.y + 34);
    await d.pausa(0.8);
    for (let i = 0; i < 2; i++) {
      await p.evaluate(() => (window as any).__esc.onda());
      await p.evaluate(() => (window as any).__esc.marcarIcono());
      await d.pausa(0.16);
    }
  }, { retraso: 0.4 });
  await p.evaluate(() => (window as any).__esc.escritorio(false));
  await d.pausa(0.9);

  // Ayuda
  await d.di(G.ayuda, () => d.apuntar(p.getByRole('link', { name: 'Ayuda' }), 'Manual y videos'), { retraso: 0.6 });
  await d.soltar();
  await d.terminar(
    [
      'El lector no responde: clic en la app y vuelva a pasarlo.',
      '«No encontrado»: revise cómo lo escribió.',
      'Renglón rojo: baje la cantidad o corrija la existencia.',
      'Sin papel: ponga el rollo y «Reimprimir ticket».',
      'La app se cerró: ábrala otra vez; los datos no se pierden.',
    ],
    G.despedida
  );
});
