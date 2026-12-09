import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'A veces lo que dice la app no coincide con lo que hay en el estante. Por ejemplo, porque algo se dañó, o porque se contó mal. Así se corrige.',
  abrir: 'Entre a Productos, y busque el producto. Por ejemplo, el collar antipulgas.',
  tocar: 'La app dice que hay tres. Pero usted contó y hay cinco. Haga clic en la existencia.',
  dialogo: 'Se abre "Ajustar existencia". Arriba le recuerda cuántos tiene el sistema.',
  escribir: 'Escriba cuántos hay en realidad: cinco. Debajo, la app le dice cuántos va a sumar.',
  motivo: 'Elija el motivo. Aquí fue un conteo físico, que ya viene marcado.',
  guardar: 'Y haga clic en "Guardar existencia".',
  listo: 'Listo, ahora dice cinco.',
  danado: 'Otro caso: se venció una penicilina. Busque la penicilina, y haga clic en su existencia.',
  uno: 'Había dos, y queda una. Escriba uno.',
  vencido: 'Marque el motivo "Dañado o vencido", y si quiere, escriba una nota corta.',
  guardar2: 'Guarde.',
  movimientos: 'Cada ajuste queda anotado en Movimientos, con la fecha, quién lo hizo, y el motivo.',
  menos: 'Fíjese: la penicilina sale con menos uno, porque se restó, y el collar con más dos.',
  caja: 'También se puede corregir desde la Caja, sin perder la venta. Por ejemplo, un cliente lleva seis collares.',
  rojo: 'El renglón sale en rojo: la app dice que solo hay cinco, y no deja cobrar.',
  corregir: 'Si usted sabe que sí hay, porque le llegaron y no se registraron, haga clic en "Corregir existencia".',
  ocho: 'Escriba cuántos hay de verdad, por ejemplo ocho, y guarde.',
  sigue: 'El renglón vuelve a la normalidad, y ya puede cobrar como siempre.',
  consejo: 'Si llegó un pedido completo, es mejor registrarlo en Entrada de mercancía, porque así queda el costo y el proveedor.',
  despedida: 'Ya sabe corregir la existencia. En el siguiente video verá las ventas del día y cómo reimprimir un ticket.',
};

test('Capítulo 11: Corregir la existencia', async () => {
  const d = new Director({
    numero: 11,
    id: '11-ajustar-existencia',
    titulo: 'Cuando no cuadra: corregir la existencia',
    resumen: 'Ajustar cuánto hay de un producto, desde Productos o desde la Caja.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const ids = d.negocio.ids;
  const buscador = p.getByPlaceholder('Buscar por nombre o código');
  const dialogo = p.getByTestId('ajustar-dialog');
  const cantidad = p.getByTestId('ajustar-cantidad');
  const COLLAR = 'Collar antipulgas perro';
  const PENICILINA = 'Penicilina 4 millones';

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, async () => {
    await d.clic(p.getByRole('link', { name: 'Productos' }), 'Productos');
    await d.escribir(buscador, 'collar', { velocidad: 150 });
  }, { retraso: 0.2 });
  await d.di(G.tocar, async () => {
    await d.apuntar(p.getByTestId(`existencia-${ids[COLLAR]}`), 'Existencia');
    await d.pausa(2.6);
    await d.clic(p.getByTestId(`existencia-${ids[COLLAR]}`), 'Existencia', { espera: 0.2 });
  }, { retraso: 0.4 });
  await dialogo.waitFor();
  await d.di(G.dialogo, () => d.apuntar(dialogo.getByText('El sistema tiene'), 'Lo que dice la app'), { retraso: 1.6 });
  await d.soltar();
  await d.di(G.escribir, async () => {
    await d.escribir(cantidad, '5', { borrar: true, letrero: 'Lo que hay de verdad' });
    await d.apuntar(p.getByTestId('ajustar-diferencia'), 'Se sumarán 2');
  }, { retraso: 1.2 });
  await d.soltar();
  await d.di(G.motivo, () => d.apuntar(dialogo.getByRole('button', { name: 'Conteo físico' }), 'Motivo'), { retraso: 0.6 });
  await d.captura('ajustar', 'Ajustar existencia: se escribe lo que hay de verdad');
  await d.soltar();
  await d.di(G.guardar, () => d.clic(p.getByTestId('ajustar-guardar'), 'Guardar existencia'));
  await dialogo.waitFor({ state: 'hidden' });
  await d.di(G.listo, () => d.apuntar(p.getByTestId(`existencia-${ids[COLLAR]}`), '5 unidades'), { retraso: 0.1 });
  await d.soltar();

  await d.di(G.danado, async () => {
    await d.escribir(buscador, 'penicilina', { borrar: true, velocidad: 140 });
    await d.clic(p.getByTestId(`existencia-${ids[PENICILINA]}`), 'Existencia', { espera: 0.4 });
  }, { retraso: 1.2 });
  await dialogo.waitFor();
  await d.di(G.uno, () => d.escribir(cantidad, '1', { borrar: true }), { retraso: 0.8 });
  await d.di(G.vencido, async () => {
    await d.clic(dialogo.getByRole('button', { name: 'Dañado o vencido' }), 'Motivo');
    await d.escribir(dialogo.getByPlaceholder('Nota (opcional)'), 'Se venció', { velocidad: 110 });
  }, { retraso: 0.5 });
  await d.di(G.guardar2, () => d.clic(p.getByTestId('ajustar-guardar'), 'Guardar existencia', { espera: 0.4 }), { retraso: 0.1 });
  await dialogo.waitFor({ state: 'hidden' });

  await d.di(G.movimientos, () => d.clic(p.getByRole('link', { name: 'Movimientos' }), 'Movimientos'), { retraso: 0.4 });
  const ajustes = p.getByRole('row', { name: /Ajuste/ });
  await d.di(G.menos, async () => {
    await d.apuntar(ajustes.filter({ hasText: PENICILINA }), 'Se restó 1');
    await d.pausa(2.2);
    await d.apuntar(ajustes.filter({ hasText: COLLAR }), 'Se sumaron 2');
  }, { retraso: 0.5 });
  await d.captura('movimientos', 'Los ajustes quedan en Movimientos con su motivo');
  await d.soltar();

  await d.di(G.caja, async () => {
    await d.clic(p.getByRole('link', { name: 'Caja' }), 'Caja');
    await d.clic(p.getByTestId('scan-input'), 'Recuadro de escaneo', { espera: 0.3 });
    await d.teclear('6*');
    await d.escanear(COD.collar, COLLAR);
  }, { retraso: 1.6 });
  const renglon = p.getByTestId(`renglon-${ids[COLLAR]}`);
  await d.di(G.rojo, () => d.apuntar(renglon, 'Solo hay 5'), { retraso: 0.4 });
  await d.captura('caja-sin-existencia', 'En la Caja: no alcanza la existencia');
  await d.soltar();
  await d.di(G.corregir, () => d.clic(renglon.getByRole('button', { name: 'Corregir existencia' }), 'Corregir existencia'), { retraso: 2.6 });
  await dialogo.waitFor();
  await d.di(G.ocho, async () => {
    await d.escribir(cantidad, '8', { borrar: true });
    await d.pausa(0.6);
    await d.clic(p.getByTestId('ajustar-guardar'), 'Guardar existencia', { espera: 0.4 });
  }, { retraso: 1.4 });
  await dialogo.waitFor({ state: 'hidden' });
  await d.di(G.sigue, async () => {
    await d.apuntar(renglon, 'Ya alcanza');
    await d.pausa(1.2);
    await d.apuntar(p.getByTestId('boton-cobrar'), 'Ya puede cobrar');
  }, { retraso: 0.2 });
  await d.soltar();
  await d.di(G.consejo, () => d.aviso('¿Llegó un pedido? Mejor en <b>Entrada de mercancía</b>: así queda el costo y el proveedor.'));
  await d.aviso(null);
  await d.terminar(
    [
      'Haga clic en la existencia del producto (en Productos).',
      'Escriba cuántos hay de verdad y elija el motivo.',
      'Todo ajuste queda en Movimientos con su motivo.',
      'En la Caja, un renglón rojo se arregla con «Corregir existencia».',
    ],
    G.despedida
  );
});
