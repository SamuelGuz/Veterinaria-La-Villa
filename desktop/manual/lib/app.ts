import { _electron as electron, ElectronApplication, Page } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

export const DESKTOP_DIR = path.resolve(__dirname, '..', '..');
export const MANUAL_DIR = path.resolve(__dirname, '..');
export const SALIDA = path.join(MANUAL_DIR, 'salida');

/** Tamaño de la ventana en la grabación (una laptop común) y escala de la imagen */
export const ANCHO = 1280;
export const ALTO = 680;
export const ESCALA = 1.5;

export interface Entorno {
  dataDir: string;
  backupsDir: string;
  // Lo que se exporta queda aquí sin abrir el cuadro "Guardar como" de Windows
  descargasDir: string;
  puerto: string;
}

// Datos de mentira en una carpeta temporal: la grabación nunca toca la base real
export function nuevoEntorno(): Entorno {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv-manual-'));
  return {
    dataDir: path.join(base, 'datos'),
    backupsDir: path.join(base, 'Respaldos'),
    descargasDir: path.join(base, 'Descargas'),
    puerto: String(47800 + Math.floor(Math.random() * 150)),
  };
}

/**
 * Abre la app de desarrollo lista para grabar:
 * - ventana de 1280×680 con letra a 1.5× (imagen de 1920×1020)
 * - fuera de la vista y sin recibir clics de Windows (nadie la toca por accidente)
 * - la impresora y el lector están simulados: ningún ticket sale a papel
 */
export async function abrirParaGrabar(entorno: Entorno): Promise<{ app: ElectronApplication; page: Page }> {
  const env = {
    ...process.env,
    VLV_DATA_DIR: entorno.dataDir,
    VLV_BACKUPS_DIR: entorno.backupsDir,
    VLV_PORT: entorno.puerto,
    VLV_USB_IMPRESORAS: '[]',
    VLV_DESCARGAS_DIR: entorno.descargasDir,
  } as Record<string, string>;
  fs.mkdirSync(entorno.descargasDir, { recursive: true });
  delete env.ELECTRON_RUN_AS_NODE;

  const app = await electron.launch({
    args: [
      `--force-device-scale-factor=${ESCALA}`,
      // Que siga dibujando aunque la ventana esté tapada o fuera de la pantalla
      '--disable-features=CalculateNativeWinOcclusion',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '.',
    ],
    cwd: DESKTOP_DIR,
    env,
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.locator('input').first().waitFor();

  await app.evaluate(
    async ({ BrowserWindow }, [ancho, alto]) => {
      const v = BrowserWindow.getAllWindows()[0];
      for (let i = 0; i < 50 && !v.isVisible(); i++) await new Promise((r) => setTimeout(r, 100));
      v.unmaximize();
      v.setMinimumSize(400, 300);
      v.setContentSize(ancho, alto);
      v.setPosition(-30000, 0);
      v.setIgnoreMouseEvents(true);
      v.setFocusable(false);
      v.webContents.setBackgroundThrottling(false);
    },
    [ANCHO, ALTO]
  );
  await simularImpresora(app);
  return { app, page };
}

/**
 * La impresora "conectada" del video: aparece como térmica USB en Configuración y cada ticket
 * queda guardado (para mostrarlo saliendo de la impresora) en vez de imprimirse.
 */
async function simularImpresora(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain, app: a }) => {
    const g = globalThis as unknown as { __tickets: string[]; __fallaImpresion: string | null; __ultimoRespaldo: string | null };
    g.__tickets = [];
    g.__fallaImpresion = null;
    g.__ultimoRespaldo = new Date(Date.now() - 3 * 3600_000).toISOString();
    ipcMain.removeHandler('vlv:imprimir-ticket');
    ipcMain.handle('vlv:imprimir-ticket', async (_e, html: string) => {
      await new Promise((r) => setTimeout(r, 400));
      // Para enseñar qué hacer cuando la impresora falla (una sola vez)
      if (g.__fallaImpresion) {
        const error = g.__fallaImpresion;
        g.__fallaImpresion = null;
        return { ok: false, error };
      }
      g.__tickets.push(html);
      return { ok: true };
    });
    // Respaldos: se muestra la carpeta como en una PC de caja (no la carpeta temporal de la grabación)
    const carpeta = 'C:\\Users\\Caja\\Documents\\Veterinaria La Villa\\Respaldos';
    ipcMain.removeHandler('vlv:info');
    ipcMain.handle('vlv:info', () => ({ version: a.getVersion(), dataDir: '', backupsDir: carpeta, lastBackup: g.__ultimoRespaldo }));
    ipcMain.removeHandler('vlv:respaldar');
    ipcMain.handle('vlv:respaldar', async () => {
      await new Promise((r) => setTimeout(r, 700));
      const d = new Date();
      g.__ultimoRespaldo = d.toISOString();
      const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { ok: true, path: `${carpeta}\\manual-veterinaria-${fecha}.db` };
    });
    ipcMain.removeHandler('vlv:abrir-respaldos');
    ipcMain.handle('vlv:abrir-respaldos', async () => undefined);
    ipcMain.removeHandler('vlv:restaurar');
    ipcMain.handle('vlv:restaurar', async () => ({ ok: false, canceled: true }));
    ipcMain.removeHandler('vlv:listar-impresoras');
    ipcMain.handle('vlv:listar-impresoras', async () => [
      { name: 'usb:simulada', displayName: 'Impresora térmica 80 mm (USB directo)', usb: true },
      { name: 'Microsoft Print to PDF', displayName: 'Microsoft Print to PDF' },
    ]);
  });
}

/** La próxima impresión falla con este mensaje (como lo diría la impresora USB) */
export async function fallarProximaImpresion(app: ElectronApplication, error: string): Promise<void> {
  await app.evaluate((_e, mensaje) => {
    (globalThis as unknown as { __fallaImpresion: string | null }).__fallaImpresion = mensaje;
  }, error);
}

/** Tickets "impresos" hasta ahora */
export async function ticketsImpresos(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => (globalThis as unknown as { __tickets: string[] }).__tickets);
}
