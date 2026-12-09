import { test } from '@playwright/test';
import { Director } from '../lib/director';

const G = {
  intro: 'Las categorías agrupan sus productos, y los proveedores son a quienes les compra. Así se crean.',
  abrir: 'Entre a Categorías desde el menú.',
  lista: 'Aquí están sus categorías, y cuántos productos tiene cada una.',
  nueva: 'Para crear una, haga clic en "Nueva categoría".',
  nombre: 'Escriba el nombre. Por ejemplo, Herramientas.',
  descripcion: 'Si quiere, escriba una descripción corta.',
  crear: 'Y haga clic en "Crear categoría".',
  lista2: 'Ya aparece en la lista, y la podrá elegir al crear un producto.',
  proveedores: 'Los proveedores funcionan igual. Entre a Proveedores.',
  nuevo: 'Haga clic en "Nuevo proveedor".',
  datos: 'Escriba el nombre de la empresa, la persona con quien habla, y el teléfono. Lo demás es opcional.',
  crear2: 'Y haga clic en "Crear proveedor".',
  listo: 'Listo. Ahora lo puede elegir en Entrada de mercancía, cuando le llegue un pedido.',
  editar: 'Para corregir algo, use los tres puntitos del renglón, y elija Editar.',
  despedida: 'Ya sabe crear categorías y proveedores. En el siguiente video verá el Panel principal, con el resumen de su negocio.',
};

test('Capítulo 14: Categorías y proveedores', async () => {
  const d = new Director({
    numero: 14,
    id: '14-categorias-y-proveedores',
    titulo: 'Categorías y proveedores',
    resumen: 'Crear categorías para ordenar los productos, y registrar a quién le compra.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const dialogo = p.getByRole('dialog');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Categorías' }), 'Categorías'));
  await p.locator('tbody tr').first().waitFor();
  await d.di(G.lista, () => d.apuntar(p.locator('table'), 'Sus categorías'), { retraso: 0.4 });
  await d.soltar();
  await d.di(G.nueva, () => d.clic(p.getByRole('button', { name: 'Nueva categoría' }), 'Nueva categoría'));
  await dialogo.waitFor();
  await d.di(G.nombre, () => d.escribir(dialogo.locator('#nombre'), 'Herramientas', { velocidad: 110 }), { retraso: 0.5 });
  await d.di(G.descripcion, () => d.escribir(dialogo.locator('#descripcion'), 'Machetes, palas y repuestos', { velocidad: 70 }), { retraso: 0.3 });
  await d.captura('nueva-categoria', 'Crear una categoría');
  await d.di(G.crear, () => d.clic(dialogo.getByRole('button', { name: 'Crear Categoría' }), 'Crear categoría'));
  await dialogo.waitFor({ state: 'hidden' });
  await d.di(G.lista2, () => d.apuntar(p.getByRole('row', { name: /Herramientas/ }), 'Categoría nueva'), { retraso: 0.3 });
  await d.soltar();

  await d.di(G.proveedores, () => d.clic(p.getByRole('link', { name: 'Proveedores' }), 'Proveedores'), { retraso: 0.6 });
  await p.locator('tbody tr').first().waitFor();
  await d.di(G.nuevo, () => d.clic(p.getByRole('button', { name: 'Nuevo proveedor' }), 'Nuevo proveedor'));
  await dialogo.waitFor();
  await d.di(G.datos, async () => {
    await d.escribir(dialogo.locator('#nombre'), 'Agroinsumos del Oriente', { velocidad: 70 });
    await d.escribir(dialogo.locator('#contacto'), 'Carlos Pérez', { velocidad: 80 });
    await d.escribir(dialogo.locator('#telefono'), '311 555 0123', { velocidad: 90 });
  }, { retraso: 0.4 });
  await d.captura('nuevo-proveedor', 'Registrar un proveedor');
  await d.di(G.crear2, () => d.clic(dialogo.getByRole('button', { name: 'Crear Proveedor' }), 'Crear proveedor'));
  await dialogo.waitFor({ state: 'hidden' });
  await d.di(G.listo, () => d.apuntar(p.getByRole('row', { name: /Agroinsumos del Oriente/ }), 'Proveedor nuevo'), { retraso: 0.3 });
  await d.soltar();
  await d.di(G.editar, () => d.apuntar(d.puntitos(/Agroinsumos del Oriente/), 'Tres puntitos'), { retraso: 1 });
  await d.soltar();
  await d.terminar(
    [
      '«Nueva categoría»: nombre y, si quiere, descripción.',
      '«Nuevo proveedor»: empresa, contacto y teléfono.',
      'Para corregir: ⋯ → Editar.',
    ],
    G.despedida
  );
});
