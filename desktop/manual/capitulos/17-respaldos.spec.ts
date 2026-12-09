import { test } from '@playwright/test';
import { Director } from '../lib/director';

const G = {
  intro: 'Todos sus datos viven en esta computadora. Por eso la app guarda copias de seguridad, que se llaman respaldos. Así funcionan.',
  abrir: 'Entre a Configuración, y baje hasta Respaldos.',
  automatico: 'La app hace un respaldo sola, una vez al día, cuando usted la abre. Aquí ve cuándo fue el último, y en qué carpeta quedan.',
  ahora: 'Si quiere hacer uno en este momento, por ejemplo, antes de un cambio grande, haga clic en "Crear respaldo ahora".',
  creado: 'Listo: el respaldo quedó guardado.',
  carpeta: 'Con "Abrir carpeta" ve los respaldos en el Explorador de Windows.',
  usb: 'Muy importante: de vez en cuando, copie esa carpeta a una memoria USB, o a OneDrive. Si la computadora se daña, con esa copia recupera todo.',
  restaurar: 'Si algún día necesita volver a un respaldo, use "Restaurar un respaldo".',
  aviso: 'La app le avisa que los datos de ahora se van a reemplazar, aunque antes guarda una copia por si acaso. Luego usted elige el archivo, y la app se reinicia.',
  cancelar: 'Solo hágalo si de verdad lo necesita. Por ahora, haga clic en "Cancelar".',
  despedida: 'Así sus datos siempre estarán seguros. En el último video verá qué hacer si algo falla.',
};

test('Capítulo 17: Respaldos', async () => {
  const d = new Director({
    numero: 17,
    id: '17-respaldos',
    titulo: 'Respaldos: que nunca se pierdan sus datos',
    resumen: 'Copias de seguridad automáticas, cómo hacer una y cómo guardarla fuera del computador.',
  });
  await d.empezar(Object.values(G));
  const p = d.page;
  const tarjeta = p.locator('div.rounded-lg.border', { has: p.getByRole('heading', { name: 'Respaldos' }) }).last();
  const dialogo = p.getByRole('dialog');

  await d.di(G.intro, () => d.abrirTelon());
  await d.di(G.abrir, async () => {
    await d.clic(p.getByRole('link', { name: 'Configuración' }), 'Configuración');
    await p.getByTestId('pagina-configuracion').waitFor();
    await tarjeta.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await d.pausa(0.8);
  }, { retraso: 0.3 });
  await d.di(G.automatico, async () => {
    await d.apuntar(tarjeta.getByText('Último respaldo:').locator('xpath=..'), 'Último respaldo');
    await d.pausa(2.6);
    await d.apuntar(tarjeta.getByText('Carpeta:').locator('xpath=..'), 'Carpeta de respaldos');
  }, { retraso: 1.6 });
  await d.captura('respaldos', 'Los respaldos en Configuración');
  await d.soltar();
  await d.di(G.ahora, () => d.clic(p.getByRole('button', { name: 'Crear respaldo ahora' }), 'Crear respaldo ahora'), { retraso: 3.2 });
  await d.di(G.creado, () => d.apuntar(p.getByRole('region', { name: /Notifications/ }).getByText('Respaldo creado').locator('xpath=..'), 'Respaldo creado'), { retraso: 0.5 });
  await d.soltar();
  await d.di(G.carpeta, () => d.apuntar(p.getByRole('button', { name: 'Abrir carpeta' }), 'Abrir carpeta'), { retraso: 0.3 });
  await d.soltar();
  await d.di(G.usb, () => d.aviso('Copie la carpeta de respaldos a una <b>memoria USB</b> o a <b>OneDrive</b> de vez en cuando.'), { retraso: 0.6 });
  await d.aviso(null);
  await d.di(G.restaurar, () => d.clic(p.getByRole('button', { name: 'Restaurar un respaldo…' }), 'Restaurar un respaldo'), { retraso: 0.6 });
  await dialogo.waitFor();
  await d.di(G.aviso, () => d.apuntar(dialogo, 'Antes guarda una copia'), { retraso: 0.4 });
  await d.captura('restaurar', 'Restaurar un respaldo');
  await d.soltar();
  await d.di(G.cancelar, () => d.clic(dialogo.getByRole('button', { name: 'Cancelar' }), 'Cancelar'), { retraso: 1.6 });
  await d.terminar(
    [
      'La app hace un respaldo sola cada día.',
      '«Crear respaldo ahora» antes de un cambio grande.',
      'Copie la carpeta a una USB o a OneDrive.',
      '«Restaurar» solo si de verdad lo necesita.',
    ],
    G.despedida
  );
});
