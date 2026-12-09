import { normalizarTexto } from '@/components/pos/cart';

type Tipo = 'COMPRA' | 'VENTA' | 'AJUSTE';

export interface MovimientoFiltrable {
  tipoMovimiento: string;
  fecha: string;
  producto: { nombre: string; codigoBarras?: string | null } | null;
  usuario: { nombre: string } | null;
  factura: string | null;
  notas: string | null;
}

export interface FiltrosMovimientos {
  tipo: Tipo | 'all';
  /** "2026-12-08" (del campo de fecha) o vacío */
  desde: string;
  hasta: string;
  /** Lo que se escribe en el buscador */
  texto: string;
}

// "2026-12-08" es un día en la hora de la computadora, no en UTC
// (new Date("2026-12-08") sería las 7 p. m. del día anterior en Colombia)
function diaLocal(valor: string, finDelDia: boolean): Date {
  const [a, m, d] = valor.split('-').map(Number);
  return finDelDia ? new Date(a, m - 1, d, 23, 59, 59, 999) : new Date(a, m - 1, d, 0, 0, 0, 0);
}

export function filtrarMovimientos<T extends MovimientoFiltrable>(movimientos: T[], filtros: FiltrosMovimientos): T[] {
  const desde = filtros.desde ? diaLocal(filtros.desde, false) : null;
  const hasta = filtros.hasta ? diaLocal(filtros.hasta, true) : null;
  const palabras = normalizarTexto(filtros.texto).split(/\s+/).filter(Boolean);

  return movimientos.filter((mov) => {
    if (filtros.tipo !== 'all' && mov.tipoMovimiento !== filtros.tipo) return false;
    const fecha = new Date(mov.fecha);
    if (desde && fecha < desde) return false;
    if (hasta && fecha > hasta) return false;
    if (palabras.length) {
      const donde = normalizarTexto(
        [mov.producto?.nombre, mov.producto?.codigoBarras, mov.usuario?.nombre, mov.factura, mov.notas].filter(Boolean).join(' ')
      );
      if (!palabras.every((p) => donde.includes(p))) return false;
    }
    return true;
  });
}
