import { test } from '@playwright/test';
import { Director } from '../lib/director';

const G = {
  intro: 'No todos los productos traen código de barras. Esos se venden buscándolos por el nombre.',
  escribir: 'Escriba una parte del nombre en el recuadro de escaneo. Por ejemplo: comedero.',
  lista: 'Mientras escribe, debajo sale una lista con los productos que coinciden, con su precio y cuántos quedan.',
  enter: 'El primero ya viene marcado en verde. Presione Enter para agregarlo.',
  unico: 'Listo, el comedero entró a la venta.',
  lector: 'El lector de códigos sigue igual: la lista solo sale cuando usted escribe letras.',
  varios: 'Si varios productos coinciden, salen todos en la lista. Escribamos: perro.',
  flechas: 'Muévase con las flechas del teclado, hacia abajo o hacia arriba, y presione Enter. O simplemente haga clic en el que quiere.',
  agregado: 'Listo, el collar quedó en la venta.',
  tildes: 'No importa si escribe con tilde o sin tilde, con mayúscula o con minúscula.',
  noExiste: 'Si escribe algo que no existe, la lista no sale. Al presionar Enter, la app le avisa en rojo, abajo a la derecha.',
  revisar: 'Revise cómo lo escribió, pruebe con menos letras, o regístrelo en Productos.',
  escape: 'Para borrar lo que escribió y cerrar la lista, presione la tecla Escape.',
  despedida: 'Así se venden los productos sin código. En el siguiente video verá las formas de pago.',
};

test('Capítulo 5: Productos sin código: buscar por nombre', async () => {
  const d = new Director({
    numero: 5,
    id: '05-buscar-por-nombre',
    titulo: 'Productos sin código: buscar por nombre',
    resumen: 'Escribir parte del nombre, elegir de la lista y seguir vendiendo.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const scan = p.getByTestId('scan-input');
  const lista = p.getByTestId('sugerencias');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.escribir, () => d.escribir(scan, 'comedero', { letrero: 'Escriba el nombre', velocidad: 150 }), { retraso: 2.5 });
  await d.di(G.lista, () => d.apuntar(lista, 'Productos que coinciden'));
  await d.captura('lista', 'Mientras escribe sale la lista de productos');
  await d.soltar();
  await d.di(G.enter, async () => {
    await d.apuntar(p.getByTestId('sugerencia').first(), 'Marcado', { resaltar: false });
    // Enter cuando la voz dice "Presione Enter"
    await d.pausa(2.1);
    await d.tecla('Enter', 'Agregar');
  }, { retraso: 0.6 });
  await d.di(G.unico, () => d.apuntar(p.getByTestId('tabla-carrito').locator('tbody tr').first(), 'Comedero agregado'));
  await d.soltar();
  await d.di(G.lector);
  await d.di(G.varios, () => d.escribir(scan, 'perro', { velocidad: 170 }), { retraso: 3.2 });
  // (el puntero no pasa por la lista: pasar el mouse por encima también cambia el marcado)
  await d.di(G.flechas, async () => {
    await d.tecla('ArrowDown', 'Bajar', '↓');
    await d.pausa(1.6);
    await d.captura('elegir', 'Con las flechas elige cuál agregar');
    await d.tecla('Enter', 'Agregar');
  }, { retraso: 2.5 });
  await d.di(G.agregado, () => d.apuntar(p.getByTestId(`renglon-${d.negocio.ids['Collar antipulgas perro']}`), 'Collar agregado'));
  await d.soltar();
  await d.di(G.tildes, () => d.aviso('Da igual: <b>penicilina</b>, <b>Penicilina</b> o <b>PENICILINA</b>.'));
  await d.aviso(null);
  await d.di(G.noExiste, async () => {
    await d.escribir(scan, 'tijeras', { velocidad: 150 });
    await d.pausa(0.8);
    await d.tecla('Enter');
    await d.apuntar(p.getByRole('region', { name: /Notifications/ }).getByText('No encontrado', { exact: true }).locator('xpath=..'), 'Aviso');
  }, { retraso: 0.5 });
  await d.captura('no-encontrado', 'Aviso cuando ningún producto coincide');
  await d.di(G.revisar);
  await d.soltar();
  await d.di(G.escape, async () => {
    await d.escribir(scan, 'alim', { velocidad: 150 });
    await d.pausa(0.8);
    await d.tecla('Escape', 'Borrar', 'Esc');
  }, { retraso: 1.5 });
  await d.terminar(
    [
      'Escriba parte del nombre: debajo sale la lista.',
      'Enter agrega el marcado; las flechas cambian cuál. También puede hacer clic.',
      'Esc borra lo que escribió.',
    ],
    G.despedida
  );
});
