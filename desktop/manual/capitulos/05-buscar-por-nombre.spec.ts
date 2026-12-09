import { test } from '@playwright/test';
import { Director } from '../lib/director';

const G = {
  intro: 'No todos los productos traen código de barras. Esos se venden buscándolos por el nombre.',
  escribir: 'Escriba una parte del nombre en el recuadro de escaneo. Por ejemplo: comedero.',
  enter: 'Y presione Enter.',
  unico: 'Como solo hay un producto con ese nombre, entra directo a la lista.',
  varios: 'Si varios productos coinciden, la app le muestra una lista para elegir. Escribamos: perro.',
  lista: 'Aquí están todos los que dicen perro, con su precio y cuántos quedan.',
  flechas: 'Muévase con las flechas del teclado, hacia abajo o hacia arriba, y presione Enter. O simplemente haga clic en el que quiere.',
  agregado: 'Listo, el collar quedó en la lista.',
  tildes: 'No importa si escribe con tilde o sin tilde, con mayúscula o con minúscula.',
  noExiste: 'Si escribe algo que no existe, la app le avisa en rojo, abajo a la derecha.',
  revisar: 'Revise cómo lo escribió, pruebe con menos letras, o regístrelo en Productos.',
  escape: 'Para borrar lo que escribió en el recuadro, presione la tecla Escape.',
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

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.escribir, () => d.escribir(scan, 'comedero', { letrero: 'Escriba el nombre', velocidad: 150 }), { retraso: 2.5 });
  await d.di(G.enter, () => d.tecla('Enter'), { retraso: 0.2 });
  await d.di(G.unico, () => d.apuntar(p.getByTestId('tabla-carrito').locator('tbody tr').first(), 'Comedero agregado'));
  await d.soltar();
  await d.di(G.varios, async () => {
    await d.escribir(scan, 'perro', { velocidad: 170 });
    await d.tecla('Enter');
  }, { retraso: 3.2 });
  const dialogo = p.getByTestId('elegir-producto-dialog');
  await d.di(G.lista, () => d.apuntar(dialogo, 'Elija uno'));
  await d.captura('elegir', 'Varios productos coinciden: elija uno');
  await d.soltar();
  await d.di(G.flechas, async () => {
    await d.tecla('ArrowDown', 'Bajar', '↓');
    await d.pausa(1.6);
    await d.tecla('Enter', 'Elegir');
  }, { retraso: 2.5 });
  await d.di(G.agregado, () => d.apuntar(p.getByTestId(`renglon-${d.negocio.ids['Collar antipulgas perro']}`), 'Collar agregado'));
  await d.soltar();
  await d.di(G.tildes, () => d.aviso('Da igual: <b>penicilina</b>, <b>Penicilina</b> o <b>PENICILINA</b>.'));
  await d.aviso(null);
  await d.di(G.noExiste, async () => {
    await d.escribir(scan, 'tijeras', { velocidad: 150 });
    await d.tecla('Enter');
    await d.apuntar(p.getByRole('region', { name: /Notifications/ }).getByText('No encontrado', { exact: true }).locator('xpath=..'), 'Aviso');
  }, { retraso: 0.5 });
  await d.captura('no-encontrado', 'Aviso cuando ningún producto coincide');
  await d.di(G.revisar);
  await d.soltar();
  await d.di(G.escape, async () => {
    await d.escribir(scan, 'alimnto', { velocidad: 150 });
    await d.pausa(0.6);
    await d.tecla('Escape', 'Borrar', 'Esc');
  }, { retraso: 1.5 });
  await d.terminar(
    [
      'Escriba parte del nombre y presione Enter.',
      'Si hay varios, elija con las flechas y Enter, o con un clic.',
      'Esc borra lo que escribió.',
    ],
    G.despedida
  );
});
