import LogoImg from '../../utils/Logo.png';
import { configuracionApi, Configuracion } from '@/lib/api';
import { imprimirHtml, Resultado } from '@/lib/desktop';
import { generarTicketHtml, VentaTicket } from '@/components/ticket/ticketHtml';

let logoCache: Promise<string | null> | null = null;

// El logo por defecto embebido como data URL (el ticket se imprime sin acceso a la app)
export function logoPorDefecto(): Promise<string | null> {
  if (!logoCache) {
    logoCache = fetch(LogoImg)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          })
      )
      .catch(() => null);
  }
  return logoCache;
}

export async function htmlDeTicket(venta: VentaTicket, config: Configuracion, prueba = false): Promise<string> {
  return generarTicketHtml({ venta, config, logoPorDefecto: await logoPorDefecto(), prueba });
}

// Imprime el ticket de una venta con la configuración guardada
export async function imprimirTicket(
  venta: VentaTicket,
  config?: Configuracion,
  prueba = false
): Promise<Resultado> {
  try {
    const cfg = config ?? (await configuracionApi.get()).data.data!;
    const html = await htmlDeTicket(venta, cfg, prueba);
    return await imprimirHtml(html, {
      silent: cfg.impresionSilenciosa,
      deviceName: cfg.impresora,
      copies: cfg.copias,
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'No se pudo imprimir el ticket' };
  }
}
