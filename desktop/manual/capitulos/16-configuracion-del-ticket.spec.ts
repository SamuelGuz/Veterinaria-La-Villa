import { test } from '@playwright/test';
import { Director } from '../lib/director';

const G = {
  intro: 'En Configuración se ponen los datos que salen en el ticket, y se escoge la impresora. Solo un administrador puede cambiarlos.',
  abrir: 'Entre a Configuración, abajo en el menú.',
  datos: 'Aquí van el nombre del negocio, la dirección, el teléfono y el NIT. Salen arriba, en cada ticket.',
  vista: 'A la derecha ve cómo queda el ticket. Cambia mientras usted escribe.',
  mensaje: 'Abajo está el mensaje que sale al final del ticket. Por ejemplo, agreguemos: ¡Vuelva pronto!',
  pie: 'Y así sale al pie del ticket.',
  logo: 'Aquí está el logo. Puede subir el suyo con "Subir otro logo", o quitar la marca de "Imprimir logo" si no lo quiere.',
  letra: 'Si a sus clientes les cuesta leer, escoja una letra más grande. Mire cómo cambia el ticket con "Extra grande".',
  grande: 'Nosotros lo dejamos en "Grande", que se lee bien y gasta menos papel.',
  impresora: 'En Impresora, deje "Automática". La app encuentra sola la impresora térmica conectada por USB.',
  copias: 'En "Copias por venta" escoja cuántos tickets salen por cada venta. Casi siempre, uno.',
  prueba: 'Para revisar que todo salga bien, haga clic en "Imprimir ticket de prueba".',
  sale: 'Revise que se lea bien, y que no salga cortado.',
  guardar: 'Al terminar, no olvide hacer clic en "Guardar cambios", arriba a la derecha.',
  despedida: 'Ya tiene su ticket a su gusto. En el siguiente video verá los respaldos, para que nunca pierda sus datos.',
};

test('Capítulo 16: Configurar el ticket y la impresora', async () => {
  const d = new Director({
    numero: 16,
    id: '16-configuracion-del-ticket',
    titulo: 'Configurar el ticket y la impresora',
    resumen: 'Datos del negocio, mensaje, logo, tamaño de letra e impresora.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const vistaPrevia = p.getByTestId('vista-previa-ticket');
  const bajarVista = (arriba = false) =>
    vistaPrevia.evaluate((el: HTMLIFrameElement, a) => el.contentWindow?.scrollTo({ top: a ? 0 : 99999, behavior: 'smooth' }), arriba);
  const tarjeta = (titulo: string) => p.locator('div.rounded-lg.border', { has: p.getByText(titulo, { exact: true }) }).last();

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Configuración' }), 'Configuración'));
  await p.getByTestId('pagina-configuracion').waitFor();
  await d.di(G.datos, () => d.apuntar(tarjeta('Datos del negocio'), 'Datos del ticket'), { retraso: 0.4 });
  await d.soltar();
  await d.di(G.vista, () => d.apuntar(vistaPrevia, 'Vista previa'), { retraso: 0.4 });
  await d.soltar();
  await d.di(G.mensaje, async () => {
    await d.clic(p.locator('#mensajePie'), 'Mensaje al pie', { espera: 0.5 });
    await p.keyboard.press('End');
    await p.keyboard.type('. ¡Vuelva pronto!', { delay: 100 });
  }, { retraso: 1.2 });
  await d.di(G.pie, async () => {
    await d.pausa(0.3);
    await bajarVista();
    await d.pausa(0.8);
    await d.apuntar(vistaPrevia, 'Pie del ticket');
  }, { retraso: 0 });
  await d.captura('mensaje', 'El mensaje al pie, en la vista previa');
  await d.soltar();
  await d.di(G.logo, () => d.apuntar(tarjeta('Logo y tamaño de letra').locator('div.flex.flex-wrap.items-center').first(), 'Logo'), { retraso: 0.6 });
  await d.soltar();
  await d.di(G.letra, async () => {
    await d.clic(p.getByRole('button', { name: 'Extra grande' }), 'Extra grande');
    await d.pausa(0.3);
    await bajarVista(true);
    await d.apuntar(vistaPrevia, 'Letra más grande');
  }, { retraso: 2 });
  await d.captura('letra', 'Tamaño de letra Extra grande');
  await d.soltar();
  await d.di(G.grande, () => d.clic(p.getByRole('button', { name: 'Grande', exact: true }), 'Grande'), { retraso: 0.8 });
  await d.di(G.impresora, () => d.elegir(p.locator('#impresora'), 'Automática: térmica USB conectada'), { retraso: 0.8 });
  await d.di(G.copias, () => d.apuntar(p.locator('#copias'), 'Copias'), { retraso: 0.8 });
  await d.soltar();
  await d.di(G.prueba, () => d.clic(p.getByTestId('ticket-prueba'), 'Ticket de prueba'), { retraso: 1.2 });
  await d.di(G.sale, () => d.ticketSale(), { retraso: 0, pausa: 1.4 });
  await d.guardarTicket();
  await d.di(G.guardar, () => d.clic(p.getByTestId('guardar-configuracion'), 'Guardar cambios'), { retraso: 1.4 });
  await d.captura('configuracion', 'Configuración del ticket y la impresora');
  await d.terminar(
    [
      'Los datos del negocio y el mensaje salen en cada ticket.',
      'La vista previa muestra cómo queda.',
      'Impresora: «Automática» encuentra la térmica USB.',
      'Pruebe con «Imprimir ticket de prueba» y luego «Guardar cambios».',
    ],
    G.despedida
  );
});
