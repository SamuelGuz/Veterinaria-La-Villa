import { _electron as electron, ElectronApplication, Page, expect } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

export const DESKTOP_DIR = path.resolve(__dirname, '..');
export const RESULTADOS = path.join(DESKTOP_DIR, 'test-results', 'evidencia');

export interface Entorno {
  dataDir: string;
  backupsDir: string;
  puerto: string;
}

export function nuevoEntorno(): Entorno {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv e2e ñ '));
  return {
    dataDir: path.join(base, 'datos'),
    backupsDir: path.join(base, 'Respaldos'),
    puerto: String(47400 + Math.floor(Math.random() * 400)),
  };
}

// Abre la app real. Con VLV_EXE se prueba el .exe instalado; si no, el build de desarrollo.
export async function abrirApp(entorno: Entorno, envExtra: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const env = {
    ...process.env,
    VLV_DATA_DIR: entorno.dataDir,
    VLV_BACKUPS_DIR: entorno.backupsDir,
    VLV_PORT: entorno.puerto,
    // Las pruebas nunca usan la impresora USB real (salvo que una prueba ponga la suya)
    VLV_USB_IMPRESORAS: '[]',
    ...envExtra,
  } as Record<string, string>;
  delete env.ELECTRON_RUN_AS_NODE;

  const inicio = Date.now();
  const app = process.env.VLV_EXE
    ? await electron.launch({ executablePath: process.env.VLV_EXE, env })
    : await electron.launch({ args: ['.'], cwd: DESKTOP_DIR, env });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.locator('input').first().waitFor();
  fs.mkdirSync(RESULTADOS, { recursive: true });
  fs.appendFileSync(
    path.join(RESULTADOS, 'arranque.txt'),
    `${process.env.VLV_EXE ? 'exe' : 'desarrollo'}: ${((Date.now() - inicio) / 1000).toFixed(1)} s hasta la pantalla lista
`
  );
  return { app, page };
}

export interface ImpresionCapturada {
  options: { silent: boolean; deviceName?: string; copies: number; pageSize: { width: number; height: number }; margins: unknown };
  texto: string;
  /** Textos que se salen del ancho imprimible (72 mm); debe quedar vacío */
  desborda: string[];
  png: string;
  pdf: string;
}

/**
 * Reemplaza webContents.print en el proceso principal: en vez de mandar a la impresora,
 * guarda las opciones recibidas, el texto, una imagen y el PDF del ticket con esas medidas.
 */
export async function interceptarImpresion(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    const g = globalThis as unknown as { __vlvImpresiones: unknown[] };
    g.__vlvImpresiones = [];
    const temporal = new BrowserWindow({ show: false });
    const proto = Object.getPrototypeOf(temporal.webContents);
    temporal.destroy();
    proto.print = function (options: any, callback: (ok: boolean, motivo: string) => void) {
      const wc = this;
      (async () => {
        const texto: string = await wc.executeJavaScript('document.body.innerText');
        const desborda: string[] = await wc.executeJavaScript(`(() => {
          const limite = document.body.getBoundingClientRect().right + 0.5;
          return [...document.body.querySelectorAll('*')]
            .filter((e) => e.getBoundingClientRect().right > limite)
            .map((e) => e.textContent.trim().slice(0, 40));
        })()`);
        const alto: number = await wc.executeJavaScript('document.documentElement.scrollHeight');
        const ventana = BrowserWindow.fromWebContents(wc);
        ventana?.setContentSize(320, Math.ceil(alto) + 10);
        await new Promise((r) => setTimeout(r, 300));
        const imagen = await wc.capturePage();
        const pdf = await wc.printToPDF({
          printBackground: true,
          margins: { top: 0, bottom: 0, left: 0, right: 0 },
          pageSize: { width: options.pageSize.width / 25400, height: options.pageSize.height / 25400 },
        });
        g.__vlvImpresiones.push({
          options,
          texto,
          desborda,
          png: imagen.toPNG().toString('base64'),
          pdf: Buffer.from(pdf).toString('base64'),
        });
        callback(true, '');
      })().catch((e) => callback(false, String(e)));
    };
  });
}

export async function impresiones(app: ElectronApplication): Promise<ImpresionCapturada[]> {
  return app.evaluate(() => (globalThis as unknown as { __vlvImpresiones: ImpresionCapturada[] }).__vlvImpresiones);
}

export function guardarEvidencia(nombre: string, impresion: ImpresionCapturada): void {
  fs.mkdirSync(RESULTADOS, { recursive: true });
  fs.writeFileSync(path.join(RESULTADOS, `${nombre}.png`), Buffer.from(impresion.png, 'base64'));
  fs.writeFileSync(path.join(RESULTADOS, `${nombre}.pdf`), Buffer.from(impresion.pdf, 'base64'));
  fs.writeFileSync(path.join(RESULTADOS, `${nombre}.txt`), impresion.texto, 'utf8');
}

// Tamaño de la página del PDF en mm (MediaBox en puntos)
export function medidaPdfMm(pdfBase64: string): { ancho: number; alto: number } {
  const texto = Buffer.from(pdfBase64, 'base64').toString('latin1');
  const m = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(texto);
  if (!m) throw new Error('El PDF no tiene MediaBox');
  const pt = (v: string) => (Number(v) * 25.4) / 72;
  return { ancho: pt(m[3]) - pt(m[1]), alto: pt(m[4]) - pt(m[2]) };
}

// El lector de código de barras "teclea" muy rápido y termina con Enter
export async function escanear(page: Page, codigo: string): Promise<void> {
  await page.keyboard.type(codigo, { delay: 5 });
  await page.keyboard.press('Enter');
}

// Llamada directa a la API local con la sesión de la ventana (para preparar y verificar datos)
export async function api<T = any>(page: Page, metodo: string, ruta: string, cuerpo?: unknown): Promise<{ status: number; body: T }> {
  return page.evaluate(
    async ([metodo, ruta, cuerpo]) => {
      const token = localStorage.getItem('token');
      const r = await fetch(`/api${ruta}`, {
        method: metodo as string,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      return { status: r.status, body: await r.json() };
    },
    [metodo, ruta, cuerpo] as const
  );
}

export async function stock(page: Page, nombre: string): Promise<number> {
  const r = await api(page, 'GET', `/productos?limit=1000&search=${encodeURIComponent(nombre)}`);
  const p = r.body.data.find((x: { nombre: string }) => x.nombre === nombre);
  expect(p, `producto ${nombre}`).toBeTruthy();
  return p.stockActual;
}

// Memoria privada (lo que la app realmente reserva, como el Administrador de tareas) y working set
// (que además cuenta varias veces las DLL compartidas entre procesos de Chromium)
export async function memoriaMb(app: ElectronApplication): Promise<{ privada: number; workingSet: number; procesos: string }> {
  const metricas = await app.evaluate(({ app: a }) =>
    a.getAppMetrics().map((p) => ({
      tipo: p.type,
      privada: (p.memory as { privateBytes?: number }).privateBytes ?? p.memory.workingSetSize,
      ws: p.memory.workingSetSize,
    }))
  );
  return {
    privada: Math.round(metricas.reduce((s, m) => s + m.privada, 0) / 1024),
    workingSet: Math.round(metricas.reduce((s, m) => s + m.ws, 0) / 1024),
    procesos: metricas.map((m) => `${m.tipo}: ${Math.round(m.privada / 1024)} MB`).join(', '),
  };
}
