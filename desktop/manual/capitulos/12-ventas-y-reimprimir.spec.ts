import { test } from '@playwright/test';
import { Director } from '../lib/director';

const G = {
  intro: 'En Ventas queda guardado cada ticket que se cobra. Sirve para revisar cómo va el día, y para sacar otra copia de un ticket.',
  abrir: 'Entre a Ventas desde el menú.',
  cifras: 'Arriba ve cuántos tickets lleva hoy, cuánto ha vendido en total, y cuánto deja en promedio cada cliente.',
  tabla: 'Abajo está cada venta: el número del ticket, la hora, cuántos artículos llevó, cómo pagó, quién lo atendió, y el total.',
  ver: 'Para ver un ticket completo, haga clic en "Ver".',
  vista: 'Aparece el ticket tal como sale impreso.',
  copia: 'Si el cliente le pide otra copia, haga clic en "Reimprimir".',
  sale: 'Y la impresora saca el ticket otra vez.',
  cerrar: 'Para salir, haga clic en "Cerrar".',
  rapido: 'También puede reimprimir directamente con el botón "Reimprimir" de cada renglón, sin abrirlo.',
  dia: 'Para ver las ventas de otro día, cambie la fecha aquí arriba.',
  devolucion: 'Las ventas no se borran. Si un cliente devuelve un producto, devuélvalo al inventario con "Ajustar existencia", con el motivo "Corrección de un error".',
  despedida: 'Así se revisan las ventas. En el siguiente video verá el historial completo de lo que entra y sale: Movimientos.',
};

test('Capítulo 12: Ventas del día y reimprimir', async () => {
  const d = new Director({
    numero: 12,
    id: '12-ventas-y-reimprimir',
    titulo: 'Ventas del día y reimprimir un ticket',
    resumen: 'Revisar los tickets cobrados y sacar otra copia.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const filas = p.locator('[data-testid^="venta-"]');
  const dialogo = p.getByRole('dialog');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Ventas', exact: true }), 'Ventas'));
  await p.getByTestId('pagina-ventas').waitFor();
  await filas.first().waitFor();
  await d.di(G.cifras, async () => {
    await d.apuntar(d.cifra('Tickets'), 'Tickets de hoy');
    await d.pausa(1.4);
    await d.apuntar(d.cifra('Total vendido'), 'Total vendido');
    await d.pausa(1.6);
    await d.apuntar(d.cifra('Ticket promedio'), 'Promedio por cliente');
  }, { retraso: 0.6 });
  await d.soltar();
  await d.di(G.tabla, () => d.apuntar(p.locator('table'), 'Cada venta'), { retraso: 0.8 });
  await d.captura('lista', 'Las ventas del día');
  await d.soltar();
  await d.di(G.ver, () => d.clic(filas.first().getByRole('button', { name: 'Ver' }), 'Ver'), { retraso: 0.6 });
  await dialogo.waitFor();
  await d.di(G.vista, () => d.apuntar(dialogo.locator('iframe'), 'Así sale impreso'), { retraso: 0.5 });
  await d.captura('ver-ticket', 'Ver un ticket antes de reimprimirlo');
  await d.soltar();
  await d.di(G.copia, () => d.clic(dialogo.getByRole('button', { name: 'Reimprimir' }), 'Reimprimir'), { retraso: 0.4 });
  await d.di(G.sale, () => d.ticketSale(), { retraso: 0.1, pausa: 1.6 });
  await d.guardarTicket();
  await d.di(G.cerrar, () => d.clic(dialogo.getByRole('button', { name: 'Cerrar', exact: true }), 'Cerrar'));
  await dialogo.waitFor({ state: 'hidden' });
  await d.di(G.rapido, () => d.apuntar(filas.nth(1).getByRole('button', { name: 'Reimprimir' }), 'Reimprimir directo'), { retraso: 1.4 });
  await d.soltar();
  await d.di(G.dia, () => d.apuntar(p.locator('#dia'), 'Día'), { retraso: 0.6 });
  await d.soltar();
  await d.di(G.devolucion, () =>
    d.aviso('¿Devolución? Las ventas no se borran: devuelva el producto con <b>Ajustar existencia</b>, motivo <b>Corrección de un error</b>.')
  );
  await d.aviso(null);
  await d.terminar(
    [
      'En Ventas está cada ticket cobrado, por día.',
      '«Ver» muestra el ticket como sale impreso.',
      '«Reimprimir» saca otra copia.',
      'Devoluciones: «Ajustar existencia» con motivo «Corrección de un error».',
    ],
    G.despedida
  );
});
