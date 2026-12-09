import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { COD } from '../lib/datos';

const G = {
  intro: 'Cuando pasa por el lector un producto que nunca se ha vendido, la app todavía no lo conoce. En este video aprenderá a registrarlo ahí mismo, sin salir de la caja.',
  escanear: 'Pasemos un producto nuevo: una caja de Avicur.',
  aviso: 'La app le avisa: Código no registrado, y le muestra el número que leyó.',
  opciones: 'Tiene dos opciones. La de la izquierda es para un producto que ya existe pero no tenía código. Esa la verá en el siguiente video.',
  crear: 'Como Avicur es nuevo, elija "Crear producto nuevo".',
  nombre: 'Escriba el nombre del producto.',
  categoria: 'Elija la categoría. Si no está, al final de la lista está "Nueva categoría", para escribirla.',
  seVende: 'Ahora lo más importante. ¿Cómo se vende? Avicur se vende por unidad, así que se deja "Por unidad".',
  pista: 'Fíjese en el aviso debajo del costo: si lo compra en caja, hay que elegir Caja arriba.',
  compra: '¿Cómo lo compra? Avicur llega en caja. Elija Caja en la lista.',
  cuantas: 'Escriba cuántas unidades trae la caja: cincuenta.',
  costo: 'Ahora el campo dice "Costo de la caja". Escriba lo que le costó la caja completa: {$ 1.000|mil pesos}. No haga la división: la app la hace sola.',
  cadaUna: 'Debajo aparece cuánto le cuesta cada unidad: veinte pesos.',
  precio: 'En "Precio de venta por unidad", escriba a cuánto vende cada una: {$ 500|quinientos pesos}.',
  ganancia: 'Y la app le muestra cuánto gana por cada unidad.',
  existencia: 'Por último, escriba cuánto tiene ahora en el estante. Por ejemplo, una caja cerrada y doce sueltas.',
  guardar: 'Haga clic en "Crear y agregar".',
  listo: 'Listo. El producto quedó registrado con su código, y ya está en la venta, a quinientos pesos la unidad.',
  proxima: 'La próxima vez que lo pase por el lector, la app ya lo reconoce.',
  despedida: 'Así de fácil se registra un producto nuevo. En el siguiente video verá cómo ponerle código a un producto que ya existe.',
};

test('Capítulo 7: Producto nuevo desde la caja', async () => {
  const d = new Director({
    numero: 7,
    id: '07-producto-nuevo-desde-caja',
    titulo: 'Producto nuevo desde la caja',
    resumen: 'Cuando el lector dice «Código no registrado»: crear el producto ahí mismo.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const dialogo = p.getByTestId('codigo-desconocido-dialog');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.escanear, () => d.escanear(COD.avicur, 'Avicur'), { retraso: 0.4 });
  await d.di(G.aviso, () => d.apuntar(dialogo.getByRole('heading', { name: 'Código no registrado' }).locator('xpath=..'), 'Código no registrado'));
  await d.captura('no-registrado', 'Código no registrado: dos opciones');
  await d.di(G.opciones, () => d.apuntar(dialogo.getByRole('button', { name: /Asignar a un producto existente/ }), 'Producto que ya existe'), { retraso: 1.5 });
  await d.soltar();
  await d.di(G.crear, () => d.clic(p.getByTestId('opcion-crear-producto'), 'Crear producto nuevo'), { retraso: 1 });
  await d.di(G.nombre, () => d.escribir(p.getByTestId('nuevo-nombre'), 'Avicur', { velocidad: 150 }));
  await d.di(G.categoria, () => d.elegir(p.getByTestId('nuevo-categoria'), 'Antiparasitarios'), { retraso: 0.6 });
  await d.di(G.seVende, () => d.apuntar(p.getByTestId('nuevo-se-vende-unidad'), 'Por unidad'), { retraso: 3.5 });
  await d.soltar();
  await d.di(G.pista, () => d.apuntar(p.getByTestId('nuevo-pista-empaque'), 'Si viene en caja'), { retraso: 1.2 });
  await d.soltar();
  await d.di(G.compra, () => d.elegir(p.getByTestId('nuevo-empaque'), 'Caja'), { retraso: 2 });
  await d.di(G.cuantas, () => d.escribir(p.getByTestId('nuevo-por-empaque'), '50', { letrero: 'Unidades por caja', velocidad: 250 }));
  await d.di(G.costo, () => d.escribir(p.getByTestId('nuevo-costo'), '1000', { letrero: 'Costo de la caja', velocidad: 220 }), { retraso: 2.5 });
  await d.di(G.cadaUna, () => d.apuntar(p.getByTestId('nuevo-costo-unidad'), 'Cada unidad: $ 20'));
  await d.soltar();
  await d.di(G.precio, () => d.escribir(p.getByTestId('nuevo-precio'), '500', { letrero: 'Precio por unidad', velocidad: 220 }), { retraso: 1.5 });
  await d.di(G.ganancia, () => d.apuntar(p.getByTestId('nuevo-ganancia'), 'Ganancia'));
  await d.captura('campos', 'Cómo se vende, cómo se compra, costo de la caja y precio');
  await d.soltar();
  await d.di(G.existencia, async () => {
    await d.escribir(p.getByTestId('nuevo-existencia-empaques'), '1', { letrero: 'Cajas cerradas' });
    await d.escribir(p.getByTestId('nuevo-existencia'), '12', { letrero: 'Sueltas' });
  }, { retraso: 2 });
  await d.captura('existencia', 'Lo que hay en el estante: cajas y sueltas');
  await d.di(G.guardar, () => d.clic(p.getByTestId('nuevo-guardar'), 'Crear y agregar'));
  await dialogo.waitFor({ state: 'hidden' });
  const renglon = p.getByTestId('tabla-carrito').locator('tbody tr').first();
  await d.di(G.listo, () => d.apuntar(renglon, 'Avicur a $ 500'));
  await d.soltar();
  await d.di(G.proxima, () => d.escanear(COD.avicur, 'Avicur'), { retraso: 1.5 });
  await d.pausa(0.6);
  await d.terminar(
    [
      '«Código no registrado» → «Crear producto nuevo».',
      'Diga cómo se vende (unidad o kilo) y cómo lo compra (suelto, caja, bulto).',
      'Si viene en caja: escriba el costo de la CAJA completa. La app divide.',
      'Escriba cuánto hay en el estante y «Crear y agregar».',
    ],
    G.despedida
  );
});
