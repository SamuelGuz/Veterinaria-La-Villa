// Impresión directa a una térmica USB (sin driver): el ticket HTML se convierte en imagen de 576 puntos,
// luego en comandos ESC/POS, y el ayudante vlv-usbprint.exe los manda por USB tras revisar tapa y papel.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { app, BrowserWindow } from 'electron';
import { tramar, imagenAEscPos, ANCHO_PUNTOS_80MM } from './escpos';
import { interpretarImpresion, interpretarLista, ImpresoraUsb } from './usbSalida';

export type { ImpresoraUsb };

const ANCHO_VENTANA = 700;
// El cuerpo del ticket mide 72 mm (CSS a 96 dpi); se amplía para que mida exactamente 576 puntos
const ZOOM = ANCHO_PUNTOS_80MM / ((72 * 96) / 25.4);

const rutaAyudante = (): string =>
  app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar.unpacked', 'dist', 'vlv-usbprint.exe')
    : path.join(__dirname, 'vlv-usbprint.exe');

function ejecutarAyudante(args: string[], tiempoMs: number): Promise<{ salida: string; codigo: number | null }> {
  return new Promise((resolve) => {
    execFile(rutaAyudante(), args, { timeout: tiempoMs, windowsHide: true }, (error, stdout) => {
      // code es el código de salida; si no arrancó o se pasó del tiempo no es un número
      const codigo = !error ? 0 : typeof error.code === 'number' ? error.code : null;
      resolve({ salida: String(stdout || ''), codigo });
    });
  });
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// VLV_USB_IMPRESORAS permite fijar la lista (las pruebas la usan para no tocar hardware real)
export async function listarImpresorasUsb(): Promise<ImpresoraUsb[]> {
  if (process.env.VLV_USB_IMPRESORAS !== undefined) return interpretarLista(process.env.VLV_USB_IMPRESORAS);
  if (process.platform !== 'win32') return [];
  const { salida } = await ejecutarAyudante(['listar'], 10_000);
  return interpretarLista(salida);
}

async function rasterizar(html: string): Promise<{ bits: Uint8Array; ancho: number; alto: number }> {
  const archivo = path.join(os.tmpdir(), `vlv-ticket-usb-${process.pid}-${Date.now()}.html`);
  fs.writeFileSync(archivo, html, 'utf8');
  const ventana = new BrowserWindow({
    show: false,
    width: ANCHO_VENTANA,
    height: 900,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  try {
    await ventana.loadFile(archivo);
    await ventana.webContents.insertCSS('html, body { overflow: hidden !important; }');
    ventana.webContents.setZoomFactor(ZOOM);
    await esperar(300);
    const altoCss: number = await ventana.webContents.executeJavaScript(`
      Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))
        .then(() => document.documentElement.scrollHeight)
    `);
    ventana.setContentSize(ANCHO_VENTANA, Math.ceil(altoCss * ZOOM) + 10);
    await esperar(600);
    // Se mide ya con el alto completo (sin barra de desplazamiento el ticket queda centrado)
    const cuerpo: { x: number; w: number } = await ventana.webContents.executeJavaScript(
      '(() => { const r = document.body.getBoundingClientRect(); return { x: r.left, w: r.width }; })()'
    );
    let imagen = await ventana.webContents.capturePage();
    const escala = imagen.getSize().width / ANCHO_VENTANA;
    imagen = imagen
      .crop({
        x: Math.round(cuerpo.x * ZOOM * escala),
        y: 0,
        width: Math.round(cuerpo.w * ZOOM * escala),
        height: Math.round(altoCss * ZOOM * escala),
      })
      .resize({ width: ANCHO_PUNTOS_80MM, quality: 'best' });
    const { width, height } = imagen.getSize();
    return { bits: tramar(imagen.toBitmap(), width, height), ancho: width, alto: height };
  } finally {
    if (!ventana.isDestroyed()) ventana.destroy();
    fs.unlink(archivo, () => undefined);
  }
}

async function imprimir(html: string, ruta: string, copias: number): Promise<{ ok: boolean; error?: string }> {
  try {
    const { bits, ancho, alto } = await rasterizar(html);
    const archivo = path.join(os.tmpdir(), `vlv-ticket-usb-${process.pid}-${Date.now()}.bin`);
    fs.writeFileSync(archivo, imagenAEscPos(bits, ancho, alto, Math.min(Math.max(copias || 1, 1), 5)));
    try {
      const { salida, codigo } = await ejecutarAyudante(['imprimir', ruta, archivo], 60_000);
      return interpretarImpresion(salida, codigo);
    } finally {
      fs.unlink(archivo, () => undefined);
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// Un ticket a la vez: si se reimprime mientras sale otro, espera su turno
let cola: Promise<unknown> = Promise.resolve();
export function imprimirPorUsb(html: string, ruta: string, copias: number): Promise<{ ok: boolean; error?: string }> {
  const tarea = cola.then(() => imprimir(html, ruta, copias));
  cola = tarea.catch(() => undefined);
  return tarea;
}
