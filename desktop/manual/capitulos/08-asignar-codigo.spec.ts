import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'Si un producto ya está en la app pero no tiene código de barras, se le puede poner con el lector. Así, la próxima vez se vende más rápido.',
  escanear: 'En la caja, pase el producto por el lector. Este es el shampoo medicado.',
  noReg: 'Como ese código no está guardado, sale el aviso de Código no registrado.',
  asignar: 'Esta vez elija "Asignar a un producto existente".',
  buscar: 'Escriba parte del nombre para encontrarlo: shampoo.',
  elegir: 'A la derecha dice "Sin código". Haga clic sobre el producto.',
  listo: 'Listo. El código quedó guardado, y el producto entró a la venta.',
  productos: 'También se puede hacer desde la pantalla Productos.',
  cifra: 'Aquí arriba dice cuántos productos no tienen código de barras.',
  comedero: 'Busquemos el comedero, que tampoco tiene código.',
  editar: 'Abra los tres puntitos de su renglón, y elija Editar.',
  campo: 'Haga clic en el campo "Código de barras", y pase el producto por el lector.',
  escrito: 'El código queda escrito solo.',
  guardar: 'Para terminar, haga clic en "Guardar cambios".',
  tabla: 'Ahora el comedero ya tiene su código.',
  reemplaza: 'Si el producto ya tenía otro código, la app le avisa que lo va a reemplazar.',
  despedida: 'Así se le pone código a los productos que ya existen. En el siguiente video verá todo sobre la pantalla Productos.',
};

test('Capítulo 8: Ponerle código a un producto que ya existe', async () => {
  const d = new Director({
    numero: 8,
    id: '08-asignar-codigo',
    titulo: 'Ponerle código a un producto que ya existe',
    resumen: 'Desde la caja o desde Productos, con el lector.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const dialogo = p.getByTestId('codigo-desconocido-dialog');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.escanear, () => d.escanear(COD.shampoo, 'Shampoo medicado x 250 ml'), { retraso: 1.8 });
  await d.di(G.noReg, () => d.apuntar(dialogo.getByRole('heading', { name: 'Código no registrado' }).locator('xpath=..'), 'Código no registrado'));
  await d.soltar();
  await d.di(G.asignar, () => d.clic(dialogo.getByRole('button', { name: /Asignar a un producto existente/ }), 'Asignar a un producto existente'), { retraso: 0.5 });
  await d.di(G.buscar, () => d.escribir(dialogo.getByPlaceholder('Buscar producto por nombre…'), 'shampoo', { velocidad: 160 }), { retraso: 1.5 });
  const fila = dialogo.getByRole('button', { name: /Shampoo medicado/ });
  await d.di(G.elegir, async () => {
    await d.apuntar(fila.getByText('Sin código'), 'Sin código');
    await d.pausa(1.2);
    await d.captura('asignar', 'Asignar el código a un producto existente');
    await d.clic(fila, 'Shampoo medicado');
  }, { retraso: 0.3 });
  await dialogo.waitFor({ state: 'hidden' });
  await d.di(G.listo, () => d.apuntar(p.getByTestId('tabla-carrito').locator('tbody tr').first(), 'Ya tiene código'));
  await d.soltar();

  await d.di(G.productos, () => d.clic(p.getByRole('link', { name: 'Productos' }), 'Productos'));
  await d.di(G.cifra, () => d.apuntar(d.cifra('Sin código de barras'), 'Sin código'));
  await d.soltar();
  await d.di(G.comedero, () => d.escribir(p.getByPlaceholder('Buscar por nombre o código'), 'comedero', { velocidad: 150 }), { retraso: 0.6 });
  await d.di(G.editar, async () => {
    await d.clic(d.puntitos(/Comedero/), 'Tres puntitos');
    await d.clic(p.getByRole('menuitem', { name: 'Editar' }), 'Editar', { espera: 0.5 });
  }, { retraso: 0.6 });
  await d.di(G.campo, async () => {
    await d.clic(p.locator('#codigoBarras'), 'Código de barras');
    await d.escanear(COD.comedero, 'Comedero plástico mediano');
  }, { retraso: 0.6 });
  await d.di(G.escrito, () => d.apuntar(p.locator('#codigoBarras'), 'Código leído'));
  await d.captura('editar-codigo', 'El código escrito por el lector en Editar producto');
  await d.soltar();
  await d.di(G.guardar, () => d.clic(p.getByRole('button', { name: 'Guardar Cambios' }), 'Guardar cambios'));
  await p.getByRole('dialog').waitFor({ state: 'hidden' });
  await d.di(G.tabla, () => d.apuntar(p.getByRole('row', { name: /Comedero/ }).getByText(COD.comedero), 'Código guardado'));
  await d.soltar();
  await d.di(G.reemplaza);
  await d.terminar(
    [
      'En la caja: «Código no registrado» → «Asignar a un producto existente».',
      'En Productos: ⋯ → Editar → clic en «Código de barras» → pase el producto.',
      'Guarde, y la próxima vez se vende con el lector.',
    ],
    G.despedida
  );
});
