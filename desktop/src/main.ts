import fs from 'fs';
import path from 'path';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { app, BrowserWindow, dialog, ipcMain, IpcMainInvokeEvent, Menu, shell } from 'electron';
import { obtenerRutas, leerConfigLocal, guardarConfigLocal, urlSqlite, Rutas, ConfigLocal } from './rutas';
import { crearRespaldo, podarRespaldos, respaldoDeHoyHecho } from './respaldos';
import { validarRespaldo, reemplazarBase } from './restauracion';
import { imprimirTicket, OpcionesImpresion } from './impresion';
import { imprimirPorUsb, listarImpresorasUsb } from './impresoraUsb';
import { elegirDestinoUsb, PREFIJO_USB } from './usbSalida';

type Backend = typeof import('./server');

const PUERTO_PREFERIDO = 47321;

let ventana: BrowserWindow | null = null;
let servidor: Server | null = null;
let backend: Backend | null = null;
let origen = '';

// Interfaz de formularios: sin aceleración por GPU se ahorran ~100 MB de RAM (equipos de 8 GB)
app.disableHardwareAcceleration();

// Español latinoamericano: calendarios con día/mes/año y textos del sistema en español
app.commandLine.appendSwitch('lang', 'es-419');

// Pruebas aisladas: perfil del navegador (sesión, localStorage) dentro de la carpeta de datos de prueba
if (process.env.VLV_DATA_DIR) {
  app.setPath('userData', path.join(process.env.VLV_DATA_DIR, 'perfil'));
}

function errorFatal(error: unknown): void {
  const mensaje = error instanceof Error ? error.message : String(error);
  console.error('[inicio]', error);
  dialog.showErrorBox(
    'Veterinaria La Villa no pudo iniciar',
    `${mensaje}\n\nCierra la app y vuelve a abrirla. Si el problema continúa, toma una foto de este mensaje.`
  );
  app.exit(1);
}

if (!app.requestSingleInstanceLock()) {
  // Ya hay una ventana abierta: se enfoca esa (evento second-instance)
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!ventana) return;
    if (ventana.isMinimized()) ventana.restore();
    ventana.focus();
  });
  app.whenReady().then(iniciar).catch(errorFatal);
}

async function iniciar(): Promise<void> {
  Menu.setApplicationMenu(null);
  const rutas = obtenerRutas();
  fs.mkdirSync(rutas.dataDir, { recursive: true });
  const config = leerConfigLocal(rutas.configFile);
  const existiaBase = fs.existsSync(rutas.dbFile);

  // El backend lee estas variables al cargarse
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_URL = urlSqlite(rutas.dbFile);
  process.env.JWT_SECRET = config.jwtSecret;
  process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '30d';
  if (app.isPackaged) {
    process.env.PRISMA_QUERY_ENGINE_LIBRARY = path.join(
      process.resourcesPath,
      'app.asar.unpacked',
      'node_modules',
      '.prisma',
      'client',
      'query_engine-windows.dll.node'
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  backend = require(path.join(__dirname, 'server.js')) as Backend;
  const { prisma, applyMigrations } = backend;

  await prisma.$connect();
  await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL');

  // Antes de cambiar la estructura de una base existente, se guarda una copia
  if (existiaBase && config.ultimaVersion !== app.getVersion()) {
    await crearRespaldo(prisma, rutas.backupsDir, 'antes-de-actualizar-');
  }
  await applyMigrations(prisma, rutas.migrationsDir);
  config.ultimaVersion = app.getVersion();
  guardarConfigLocal(rutas.configFile, config);

  servidor = await escuchar(rutas.frontendDir, rutas.manualDir);
  origen = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;

  registrarIpc(rutas, config);
  crearVentana();

  // Respaldo del día al abrir y, si la PC se queda prendida, revisión cada hora
  const respaldar = () => respaldoAutomatico(rutas, config).catch((e) => console.error('[respaldo automático]', e));
  respaldar();
  setInterval(respaldar, 60 * 60 * 1000);
}

async function escuchar(frontendDir: string, manualDir: string): Promise<Server> {
  const { startServer } = backend!;
  const opciones = { desktop: true, frontendDir, manualDir, host: '127.0.0.1' };
  const puerto = process.env.VLV_PORT ? Number(process.env.VLV_PORT) : PUERTO_PREFERIDO;
  try {
    return await startServer(puerto, opciones);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
    // Puerto ocupado por otro programa: se usa uno libre (solo pedirá iniciar sesión de nuevo)
    return startServer(0, opciones);
  }
}

function crearVentana(): void {
  ventana = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'Veterinaria La Villa',
    backgroundColor: '#f9fafb',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });

  // Solo se navega dentro de la app; enlaces externos se abren en el navegador
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !url.startsWith(origen)) shell.openExternal(url);
    return { action: 'deny' };
  });
  ventana.webContents.on('will-navigate', (evento, url) => {
    if (!url.startsWith(origen)) evento.preventDefault();
  });
  // Descargas (el Excel de Productos): "Guardar como" en la carpeta Descargas. VLV_DESCARGAS_DIR guarda sin preguntar (pruebas)
  ventana.webContents.session.on('will-download', (_evento, item) => {
    const carpeta = process.env.VLV_DESCARGAS_DIR;
    if (carpeta) item.setSavePath(path.join(carpeta, item.getFilename()));
    else item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) });
  });

  ventana.once('ready-to-show', () => {
    ventana?.maximize();
    ventana?.show();
  });
  ventana.on('closed', () => {
    ventana = null;
  });
  ventana.loadURL(`${origen}/`);
}

async function respaldoAutomatico(rutas: Rutas, config: ConfigLocal): Promise<void> {
  if (respaldoDeHoyHecho(config.ultimoRespaldo)) return;
  await crearRespaldo(backend!.prisma, rutas.backupsDir);
  config.ultimoRespaldo = new Date().toISOString();
  guardarConfigLocal(rutas.configFile, config);
  podarRespaldos(rutas.backupsDir);
}

// Solo la propia app (servida desde 127.0.0.1) puede usar estas funciones
function validarOrigen(evento: IpcMainInvokeEvent): void {
  const url = evento.senderFrame?.url ?? '';
  if (!origen || !url.startsWith(`${origen}/`)) {
    throw new Error('Origen no permitido');
  }
}

function registrarIpc(rutas: Rutas, config: ConfigLocal): void {
  ipcMain.handle('vlv:imprimir-ticket', async (evento, html: unknown, opciones: OpcionesImpresion) => {
    validarOrigen(evento);
    if (typeof html !== 'string' || html.length > 5_000_000) throw new Error('Ticket inválido');
    const deviceName = typeof opciones?.deviceName === 'string' ? opciones.deviceName : null;
    const copies = Number(opciones?.copies) || 1;
    // Térmica USB: directo, sin driver ni ventana de Windows
    const usb = elegirDestinoUsb(deviceName, await listarImpresorasUsb());
    if (usb) return imprimirPorUsb(html, usb, copies);
    return imprimirTicket(
      html,
      { silent: Boolean(opciones?.silent), deviceName, copies },
      BrowserWindow.fromWebContents(evento.sender) ?? undefined
    );
  });

  ipcMain.handle('vlv:listar-impresoras', async (evento) => {
    validarOrigen(evento);
    const [usb, windows] = await Promise.all([listarImpresorasUsb(), evento.sender.getPrintersAsync()]);
    return [
      ...usb.map((u) => ({ name: PREFIJO_USB + u.ruta, displayName: `${u.nombre} (USB directo)`, usb: true })),
      ...windows.map((i) => ({ name: i.name, displayName: i.displayName || i.name })),
    ];
  });

  ipcMain.handle('vlv:respaldar', async (evento) => {
    validarOrigen(evento);
    try {
      const archivo = await crearRespaldo(backend!.prisma, rutas.backupsDir, 'manual-');
      config.ultimoRespaldo = new Date().toISOString();
      guardarConfigLocal(rutas.configFile, config);
      return { ok: true, path: archivo };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });

  ipcMain.handle('vlv:abrir-respaldos', async (evento) => {
    validarOrigen(evento);
    fs.mkdirSync(rutas.backupsDir, { recursive: true });
    await shell.openPath(rutas.backupsDir);
  });

  ipcMain.handle('vlv:info', (evento) => {
    validarOrigen(evento);
    return {
      version: app.getVersion(),
      dataDir: rutas.dataDir,
      backupsDir: rutas.backupsDir,
      lastBackup: config.ultimoRespaldo ?? null,
    };
  });

  ipcMain.handle('vlv:restaurar', async (evento) => {
    validarOrigen(evento);
    const eleccion = await dialog.showOpenDialog(ventana!, {
      title: 'Elegir respaldo para restaurar',
      defaultPath: rutas.backupsDir,
      filters: [{ name: 'Respaldo de Veterinaria La Villa', extensions: ['db'] }],
      properties: ['openFile'],
    });
    if (eleccion.canceled || !eleccion.filePaths[0]) return { ok: false, canceled: true };
    return restaurar(eleccion.filePaths[0], rutas);
  });
}

async function restaurar(archivo: string, rutas: Rutas): Promise<{ ok: boolean; error?: string }> {
  if (path.resolve(archivo) === path.resolve(rutas.dbFile)) {
    return { ok: false, error: 'Ese es el archivo de datos en uso; elige un respaldo.' };
  }

  // Revisar el respaldo (sobre una copia): que sea de esta app, que no esté dañado y que se pueda actualizar
  const { PrismaClient } = require('@prisma/client') as typeof import('@prisma/client');
  type Cliente = InstanceType<typeof PrismaClient>;
  const error = await validarRespaldo<Cliente>(
    archivo,
    rutas.migrationsDir,
    (f) => new PrismaClient({ datasources: { db: { url: urlSqlite(f) } } }),
    backend!.applyMigrations as unknown as (c: Cliente, dir: string) => Promise<string[]>
  );
  if (error) return { ok: false, error };

  await crearRespaldo(backend!.prisma, rutas.backupsDir, 'antes-de-restaurar-');

  // A partir de aquí la app se reinicia pase lo que pase: con el respaldo o, si algo falla, con sus datos de antes
  try {
    await new Promise<void>((resolve) => {
      if (!servidor) return resolve();
      servidor.close(() => resolve());
      servidor.closeAllConnections();
    });
    await backend!.prisma.$disconnect();
    await reemplazarBase(archivo, rutas.dbFile);
  } catch (e) {
    dialog.showErrorBox(
      'No se pudo restaurar el respaldo',
      `${e instanceof Error ? e.message : String(e)}

La app se reiniciará con los datos que tenía. Hay una copia en la carpeta de respaldos (antes-de-restaurar).`
    );
  }
  app.relaunch();
  app.exit(0);
  return { ok: true };
}

app.on('window-all-closed', () => {
  app.quit();
});

app.on('will-quit', () => {
  backend?.prisma.$disconnect().catch(() => undefined);
});
