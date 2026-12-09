import { test } from '@playwright/test';
import { api } from '../../e2e/helpers';
import { Director } from '../lib/director';

const G = {
  intro: 'Movimientos es el historial de todo lo que entra y sale del inventario: lo que compró, lo que vendió, y cada corrección.',
  abrir: 'Entre a Movimientos desde el menú.',
  columnas: 'Cada renglón dice la fecha y la hora, qué pasó, el producto, la cantidad, el precio, y quién lo hizo.',
  colores: 'Las compras salen en verde, con más, porque suman. Las ventas salen en rojo, con menos, porque restan. Y los ajustes, en azul.',
  tipo: 'Para ver solo un tipo, abra esta lista, y elija, por ejemplo, Compras.',
  buscar: 'Para ver un solo producto, escriba su nombre en el buscador. Por ejemplo, concentrado.',
  compras: 'Ahora se ven solo las compras de concentrado: cuándo llegaron, cuántos kilos, y a qué precio.',
  fechas: 'Con "Desde" y "Hasta" puede ver un rango de fechas, por ejemplo, un mes.',
  limpiar: 'Para volver a ver todo, haga clic en "Limpiar".',
  nuevo: 'El botón "Nuevo movimiento" es para casos especiales. Para el día a día, use mejor Entrada de mercancía y Ajustar existencia, que son más fáciles.',
  despedida: 'Así se consulta el historial. En el siguiente video verá cómo crear categorías y proveedores.',
};

test('Capítulo 13: Movimientos', async () => {
  const d = new Director({
    numero: 13,
    id: '13-movimientos',
    titulo: 'Movimientos: el historial del inventario',
    resumen: 'Ver todo lo que entró, salió o se corrigió, y filtrarlo.',
  });
  // Un ajuste para que se vean los tres colores
  await d.empezar(Object.values(G), {
    datos: async (dd) => {
      await api(dd.page, 'POST', `/productos/${dd.negocio.ids['Guantes de palpación']}/existencia`, {
        cantidad: 136,
        motivo: 'DANO_VENCIDO',
        nota: 'Se rompieron en bodega',
      });
    },
  });
  const p = d.page;
  const buscador = p.getByPlaceholder('Buscar producto o usuario...');
  const fila = (tipo: string) => p.getByRole('row', { name: new RegExp(tipo) }).first();

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Movimientos' }), 'Movimientos'));
  await p.locator('tbody tr').first().waitFor();
  await d.di(G.columnas, () => d.apuntar(p.locator('thead'), 'Columnas'), { retraso: 0.8 });
  await d.captura('lista', 'El historial de movimientos');
  await d.soltar();
  await d.di(G.colores, async () => {
    await d.apuntar(fila('Compra'), 'Compra: suma');
    await d.pausa(2.4);
    await d.apuntar(fila('Venta'), 'Venta: resta');
    await d.pausa(4.2);
    await d.apuntar(fila('Ajuste'), 'Ajuste');
  }, { retraso: 0.6 });
  await d.soltar();
  await d.di(G.tipo, async () => {
    await d.clic(p.getByLabel('Tipo de movimiento'), 'Tipo', { espera: 0.4 });
    await d.pausa(0.6);
    await d.clic(p.getByRole('option', { name: 'Compras' }), undefined, { resaltar: false });
  }, { retraso: 0.6 });
  await d.di(G.buscar, () => d.escribir(buscador, 'concentrado', { velocidad: 130 }), { retraso: 1.2 });
  await d.di(G.compras, () => d.apuntar(p.locator('tbody'), 'Compras de concentrado'), { retraso: 0.4 });
  await d.captura('filtrado', 'Filtrar por tipo y por producto');
  await d.soltar();
  await d.di(G.fechas, async () => {
    await d.apuntar(p.locator('label', { hasText: 'Desde' }), 'Desde');
    await d.pausa(1);
    await d.apuntar(p.locator('label', { hasText: 'Hasta' }), 'Hasta');
  }, { retraso: 0.4 });
  await d.soltar();
  await d.di(G.limpiar, () => d.clic(p.getByRole('button', { name: 'Limpiar' }), 'Limpiar'), { retraso: 0.6 });
  await d.di(G.nuevo, async () => {
    await d.apuntar(p.getByRole('button', { name: 'Nuevo movimiento' }), 'Casos especiales');
    await d.aviso('Para el día a día: <b>Entrada de mercancía</b> y <b>Ajustar existencia</b>.');
  }, { retraso: 0.8 });
  await d.soltar();
  await d.aviso(null);
  await d.terminar(
    [
      'Verde (+) suma, rojo (−) resta, azul es un ajuste.',
      'Filtre por tipo, por producto o por fechas.',
      '«Limpiar» vuelve a mostrar todo.',
      'Para el día a día: Entrada de mercancía y Ajustar existencia.',
    ],
    G.despedida
  );
});
