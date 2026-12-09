import { test } from '@playwright/test';
import { Director } from '../lib/director';
import { USUARIO } from '../lib/datos';

const G = {
  intro: 'Le damos la bienvenida. En este primer video aprenderá a abrir la app, entrar con su usuario y moverse por las pantallas.',
  icono: 'Para abrir la app, busque en el escritorio de la computadora el ícono verde que dice Veterinaria La Villa. Haga doble clic sobre él.',
  espere: 'Espere unos segundos mientras abre.',
  login: 'Primero aparece la pantalla para iniciar sesión.',
  correo: 'En "Correo electrónico", escriba su correo de usuario.',
  clave: 'Luego escriba su contraseña. Por seguridad, se ve con puntos.',
  ojo: 'Si quiere ver lo que escribió, haga clic en el ojito de la derecha.',
  entrar: 'Y haga clic en "Entrar".',
  caja: 'Al entrar se abre la Caja, que es la pantalla para vender.',
  menu: 'A la izquierda está el menú. Con él se pasa de una pantalla a otra.',
  mostrador: 'En el grupo Mostrador están las tareas de todos los días: Caja, para vender. Entrada de mercancía, para sumar lo que llega del proveedor. Y Ventas, para ver los recibos del día.',
  inventario: 'En Inventario están los Productos, el historial de Movimientos, las Categorías y los Proveedores.',
  resumen: 'En Resumen está el Panel principal, con las cifras del negocio.',
  ayuda: 'Más abajo está Ayuda, donde encuentra estos mismos videos, por si se le olvida algo.',
  config: 'Y Configuración, para los datos del recibo, la impresora y las copias de seguridad.',
  abrir: 'Para abrir una pantalla, haga clic en su nombre. Por ejemplo, Productos.',
  volver: 'Y para volver a vender, haga clic en Caja.',
  fecha: 'Arriba a la derecha siempre se ven la fecha y la hora.',
  usuario: 'Abajo a la izquierda aparece quién está usando la app.',
  ocultar: 'Si necesita más espacio, use "Ocultar menú". El menú queda solo con los dibujitos.',
  mostrar: 'Para verlo completo otra vez, haga clic en el mismo botón.',
  salir: 'Al terminar el turno, use este botón para cerrar la sesión.',
  cerrar: 'Para cerrar la app, haga clic en la equis de arriba a la derecha de la ventana. Todo lo que hizo queda guardado.',
  despedida: 'Ya conoce la app por dentro. En el siguiente video hará su primera venta.',
};

test('Capítulo 1: Conozca la app', async () => {
  const d = new Director({
    numero: 1,
    id: '01-conozca-la-app',
    titulo: 'Conozca la app',
    resumen: 'Abrir la app, entrar con su usuario y moverse por el menú.',
  });
  await d.empezar(Object.values(G), { sinSesion: true });
  const p = d.page;

  // Escritorio de Windows dibujado (debajo de la portada)
  const icono = await p.evaluate(() => (window as any).__esc.escritorio(true));
  await p.evaluate(() => {
    const e = document.querySelector('.esc-escritorio') as HTMLElement;
    e.style.zIndex = '2147483350';
  });
  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.icono, async () => {
    await d.pausa(2.5);
    await d.moverA(icono.x + icono.width / 2, icono.y + 34);
    await p.evaluate(() => (window as any).__esc.resaltar(null));
    await d.pausa(1.2);
    for (let i = 0; i < 2; i++) {
      await p.evaluate(() => (window as any).__esc.onda());
      await p.evaluate(() => (window as any).__esc.marcarIcono());
      await d.pausa(0.16);
    }
  });
  await d.captura('icono', 'El ícono de la app en el escritorio');
  await d.di(G.espere, () => p.evaluate(() => (window as any).__esc.escritorio(false)), { retraso: 0.6 });

  await d.di(G.login, () => d.apuntar(p.locator('form').locator('xpath=..'), 'Iniciar sesión'));
  await d.soltar();
  await d.di(G.correo, () => d.escribir(p.locator('#email'), USUARIO.email, { letrero: 'Correo electrónico', velocidad: 70 }));
  await d.di(G.clave, () => d.escribir(p.locator('#password'), USUARIO.password, { letrero: 'Contraseña' }));
  await d.di(G.ojo, () => d.clic(p.locator('#password').locator('xpath=..').getByRole('button'), 'Ver la contraseña'));
  await d.captura('login', 'Pantalla para iniciar sesión');
  await d.di(G.entrar, () => d.clic(p.getByRole('button', { name: 'Entrar' }), 'Entrar'));
  await p.getByTestId('pagina-caja').waitFor();
  await d.di(G.caja);

  await d.di(G.menu, () => d.apuntar(p.locator('aside nav'), 'Menú'));
  await d.di(G.mostrador, async () => {
    await d.apuntar(p.getByRole('link', { name: 'Caja' }), 'Para vender');
    await d.pausa(3.2);
    await d.apuntar(p.getByRole('link', { name: 'Entrada de mercancía' }), 'Lo que llega del proveedor');
    await d.pausa(3.4);
    await d.apuntar(p.getByRole('link', { name: 'Ventas' }), 'Recibos del día');
  }, { retraso: 2.6 });
  await d.di(G.inventario, async () => {
    await d.apuntar(p.getByRole('link', { name: 'Productos' }));
    await d.pausa(0.9);
    await d.apuntar(p.getByRole('link', { name: 'Movimientos' }));
    await d.pausa(1.0);
    await d.apuntar(p.getByRole('link', { name: 'Categorías' }));
    await d.pausa(0.6);
    await d.apuntar(p.getByRole('link', { name: 'Proveedores' }));
  }, { retraso: 1.2 });
  await d.di(G.resumen, () => d.apuntar(p.getByRole('link', { name: 'Panel principal' }), 'Cifras del negocio'));
  await d.di(G.ayuda, () => d.apuntar(p.getByRole('link', { name: 'Ayuda' }), 'Manual y videos'));
  await d.di(G.config, () => d.apuntar(p.getByRole('link', { name: 'Configuración' }), 'Recibo, impresora y copias'));
  await d.captura('menu', 'El menú de la izquierda');
  await d.soltar();
  await d.di(G.abrir, () => d.clic(p.getByRole('link', { name: 'Productos' }), 'Productos'), { retraso: 1.8 });
  await d.di(G.volver, () => d.clic(p.getByRole('link', { name: 'Caja' }), 'Caja'));
  await d.di(G.fecha, () => d.apuntar(p.locator('header p'), 'Fecha y hora'));
  await d.di(G.usuario, () => d.apuntar(p.locator('aside').getByText('Administrador').first().locator('xpath=../..'), 'Usuario'));
  await d.soltar();
  await d.di(G.ocultar, () => d.clic(p.getByRole('button', { name: 'Ocultar menú' }), 'Ocultar menú'));
  await d.di(G.mostrar, () => d.clic(p.getByRole('button', { name: 'Mostrar menú' }), 'Mostrar menú'));
  await d.di(G.salir, () => d.apuntar(p.getByRole('button', { name: 'Cerrar sesión' }), 'Cerrar sesión'));
  await d.pausa(0.4);
  await d.clic(p.getByRole('button', { name: 'Cerrar sesión' }), 'Cerrar sesión', { espera: 0.3 });
  await p.locator('#email').waitFor();
  await d.di(G.cerrar, () => d.aviso('Para cerrar la app: la <b>✕</b> de arriba a la derecha de la ventana.<br>Todo lo que hizo queda guardado.'));
  await d.aviso(null);
  await d.terminar(
    [
      'Abra la app con doble clic en el ícono verde del escritorio.',
      'Entre con su correo y su contraseña.',
      'Use el menú de la izquierda para cambiar de pantalla.',
      'Al terminar el turno, cierre la sesión.',
    ],
    G.despedida
  );
});
