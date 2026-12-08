// Puente con la app de escritorio (Electron). En el navegador no existe y se
// usan alternativas (diálogo de impresión del navegador).

export interface Impresora {
  name: string;
  displayName: string;
  isDefault?: boolean;
  /** Térmica conectada por USB a la que la app imprime directo, sin driver */
  usb?: boolean;
}

export interface OpcionesImpresion {
  silent: boolean;
  deviceName: string | null;
  copies: number;
}

export interface Resultado {
  ok: boolean;
  error?: string;
}

export interface InfoApp {
  version: string;
  dataDir: string;
  backupsDir: string;
  lastBackup: string | null;
}

export interface DesktopBridge {
  printTicket: (html: string, opciones: OpcionesImpresion) => Promise<Resultado>;
  listPrinters: () => Promise<Impresora[]>;
  backupNow: () => Promise<Resultado & { path?: string }>;
  openBackupsFolder: () => Promise<void>;
  restoreBackup: () => Promise<Resultado & { canceled?: boolean }>;
  appInfo: () => Promise<InfoApp>;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}

export const getDesktop = (): DesktopBridge | undefined => window.desktop;

export const esEscritorio = (): boolean => Boolean(window.desktop);

// Imprime un documento HTML completo (el ticket)
export async function imprimirHtml(html: string, opciones: OpcionesImpresion): Promise<Resultado> {
  const desktop = getDesktop();
  if (desktop) {
    return desktop.printTicket(html, opciones);
  }
  return imprimirEnNavegador(html);
}

// Respaldo en navegador (desarrollo): iframe oculto + diálogo de impresión
function imprimirEnNavegador(html: string): Promise<Resultado> {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    Object.assign(iframe.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        resolve({ ok: true });
      } catch (e) {
        resolve({ ok: false, error: e instanceof Error ? e.message : 'No se pudo imprimir' });
      } finally {
        setTimeout(() => iframe.remove(), 1000);
      }
    };
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}
