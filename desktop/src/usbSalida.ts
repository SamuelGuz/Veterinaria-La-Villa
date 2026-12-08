// Traduce la respuesta (una línea JSON) del ayudante vlv-usbprint.exe a resultados para la caja.

export interface ImpresoraUsb {
  ruta: string;
  nombre: string;
}

interface EstadoImpresora {
  respondio: boolean;
  tapaAbierta: boolean;
  sinPapel: boolean;
  error: boolean;
}

const leerJson = (salida: string): any => {
  try {
    return JSON.parse(salida.trim().split(/\r?\n/).pop() || '');
  } catch {
    return null;
  }
};

export function interpretarImpresion(salida: string, codigo: number | null): { ok: boolean; error?: string } {
  const r = leerJson(salida);
  if (codigo === 0 && r?.ok) return { ok: true };
  const estado: EstadoImpresora | undefined = r?.estado;
  if (estado?.tapaAbierta) {
    return { ok: false, error: 'La impresora tiene la tapa abierta. Ciérrala apretando hasta que haga clic y reimprime.' };
  }
  if (estado?.sinPapel) {
    return { ok: false, error: 'La impresora no detecta papel. Revisa que el rollo esté puesto y salga por la ranura.' };
  }
  if (estado?.error) {
    return { ok: false, error: 'La impresora reporta un error (luz roja). Revisa la tapa y el papel y reimprime.' };
  }
  return { ok: false, error: typeof r?.error === 'string' ? r.error : 'No se pudo imprimir por USB' };
}

export function interpretarLista(salida: string): ImpresoraUsb[] {
  const r = leerJson(salida);
  return Array.isArray(r) ? r.filter((x) => typeof x?.ruta === 'string').map((x) => ({ ruta: x.ruta, nombre: String(x.nombre || 'Impresora USB') })) : [];
}

export const PREFIJO_USB = 'usb:';

// A qué térmica USB mandar el ticket según lo elegido en Configuración (null = imprimir por Windows).
// Si la USB elegida cambió de puerto (su ruta cambia), se usa la que esté conectada.
export function elegirDestinoUsb(elegida: string | null, conectadas: ImpresoraUsb[]): string | null {
  if (elegida === null) return conectadas[0]?.ruta ?? null;
  if (!elegida.startsWith(PREFIJO_USB)) return null;
  const ruta = elegida.slice(PREFIJO_USB.length);
  return conectadas.find((u) => u.ruta === ruta)?.ruta ?? conectadas[0]?.ruta ?? ruta;
}
