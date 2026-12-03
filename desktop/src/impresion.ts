import fs from 'fs';
import os from 'os';
import path from 'path';
import { BrowserWindow } from 'electron';
import { opcionesDeImpresion, OpcionesImpresion, conTiempoLimite } from './opcionesImpresion';

// Sin diálogo, una impresora sana responde en segundos; con diálogo la persona necesita más tiempo
const LIMITE_SILENCIOSO_MS = 45_000;
const LIMITE_CON_DIALOGO_MS = 5 * 60_000;

export type { OpcionesImpresion };

// Carga el ticket en una ventana oculta y espera a que se pinten las imágenes.
async function cargarTicket(html: string, padre?: BrowserWindow): Promise<{ ventana: BrowserWindow; altoPx: number; archivo: string }> {
  const archivo = path.join(os.tmpdir(), `vlv-ticket-${process.pid}-${Date.now()}.html`);
  fs.writeFileSync(archivo, html, 'utf8');
  const ventana = new BrowserWindow({
    show: false,
    // Con el diálogo de Windows, la ventana de impresión queda encima de la app
    ...(padre ? { parent: padre } : {}),
    width: 320,
    height: 900,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  await ventana.loadFile(archivo);
  const altoPx: number = await ventana.webContents.executeJavaScript(`
    Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))
      .then(() => Math.ceil(document.documentElement.scrollHeight))
  `);
  return { ventana, altoPx, archivo };
}

const limpiar = (ventana: BrowserWindow, archivo: string) => {
  if (!ventana.isDestroyed()) ventana.destroy();
  fs.unlink(archivo, () => undefined);
};

const traducirError = (motivo: string, deviceName: string | null): string => {
  const m = (motivo || '').toLowerCase();
  if (m.includes('cancel')) return 'Impresión cancelada';
  if (m.includes('invalid deviceName'.toLowerCase()) || m.includes('printer')) {
    return deviceName
      ? `No se encontró la impresora "${deviceName}". Revisa que esté conectada y elegida en Configuración.`
      : 'No hay una impresora disponible. Conéctala y elígela en Configuración.';
  }
  return motivo || 'Error desconocido al imprimir';
};

export async function imprimirTicket(
  html: string,
  opciones: OpcionesImpresion,
  padre?: BrowserWindow
): Promise<{ ok: boolean; error?: string }> {
  let ventana: BrowserWindow | null = null;
  let archivo = '';
  try {
    const cargado = await cargarTicket(html, opciones.silent ? undefined : padre);
    ventana = cargado.ventana;
    archivo = cargado.archivo;
    const opcionesPrint = opcionesDeImpresion(opciones, cargado.altoPx);
    await conTiempoLimite(
      new Promise<void>((resolve, reject) => {
        ventana!.webContents.print(opcionesPrint, (exito, motivo) => (exito ? resolve() : reject(new Error(motivo))));
      }),
      opciones.silent ? LIMITE_SILENCIOSO_MS : LIMITE_CON_DIALOGO_MS,
      'La impresora no respondió. Revisa que esté encendida, conectada y con papel.'
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, error: traducirError(e instanceof Error ? e.message : String(e), opciones.deviceName) };
  } finally {
    if (ventana) limpiar(ventana, archivo);
  }
}
