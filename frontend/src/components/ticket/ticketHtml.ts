// Genera el ticket de venta como un documento HTML completo (80 mm).
// Es la única fuente del diseño: la vista previa (iframe) y la impresión usan este mismo HTML.
import { formatoCantidad, unidadCorta as abreviarUnidad } from '@/components/pos/cart';
import { formatCurrency } from '@/lib/utils';

export type TamanoLetra = 'NORMAL' | 'GRANDE' | 'EXTRA';

export interface ConfigTicket {
  nombreNegocio: string;
  direccion: string | null;
  telefono: string | null;
  nit: string | null;
  mensajePie: string | null;
  logo: string | null;
  mostrarLogo: boolean;
  tamanoLetra: TamanoLetra;
}

type Dinero = number | string;

export interface RenglonTicket {
  nombre: string;
  cantidad: number;
  unidadMedida: string | null;
  ventaGranel: boolean;
  precioUnitario: Dinero;
  total: Dinero;
}

export interface VentaTicket {
  id: number;
  fecha: string;
  total: Dinero;
  metodoPago: string;
  pagoCon: Dinero | null;
  cambio: Dinero | null;
  usuario: { nombre: string } | null;
  renglones: RenglonTicket[];
}

const ESCALAS: Record<TamanoLetra, number> = { NORMAL: 1, GRANDE: 1.15, EXTRA: 1.3 };

const METODOS: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
};

const escapar = (texto: string): string =>
  texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const dinero = (valor: Dinero): string => formatCurrency(Number(valor));

const fechaHora = (iso: string): string =>
  new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));

const unidadCorta = (r: RenglonTicket): string => abreviarUnidad(r.unidadMedida);

const ESTILOS = `
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    width: 72mm;
    margin: 0 auto;
    padding: 1mm 0 0;
    color: #000;
    font-family: Arial, "Segoe UI", Helvetica, sans-serif;
    font-weight: 700;
    /* 25% más pequeña que la primera versión (11pt): legible y gasta menos papel */
    font-size: calc(8.25pt * var(--escala));
    line-height: 1.25;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .centro { text-align: center; }
  .logo { display: block; margin: 0 auto 1.5mm; max-width: 36mm; max-height: 20mm; filter: grayscale(100%) contrast(1.6); }
  .negocio { font-size: 1.6em; font-weight: 900; line-height: 1.1; margin-bottom: 0.8mm; overflow-wrap: anywhere; }
  .dato { font-size: 0.95em; line-height: 1.2; overflow-wrap: anywhere; }
  .sep { border: 0; border-top: 2px dashed #000; margin: 1.8mm 0; }
  .sep-grueso { border: 0; border-top: 3px solid #000; margin: 1.8mm 0; }
  .titulo { font-size: 1.2em; font-weight: 900; letter-spacing: 0.04em; }
  .prueba { font-size: 1.2em; font-weight: 900; border: 3px solid #000; padding: 1mm; margin: 2mm 0; }
  /* Si no cabe en una línea, el importe baja a la siguiente (nunca se corta) */
  .fila { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 2mm; }
  .fila > span:last-child { margin-left: auto; text-align: right; white-space: nowrap; }
  .item { margin: 0 0 1.6mm; }
  .item .nombre { font-size: 1.25em; font-weight: 900; line-height: 1.15; overflow-wrap: anywhere; }
  .item .detalle { font-size: 1.1em; }
  .total { font-size: 2.2em; font-weight: 900; line-height: 1.1; align-items: baseline; }
  .total .etiqueta { font-size: 0.6em; }
  .grande { font-size: 1.4em; font-weight: 900; }
  .pie { margin-top: 1.5mm; font-size: 1.15em; font-weight: 900; overflow-wrap: anywhere; }
  .legal { margin-top: 1mm; font-size: 0.78em; }
  /* Margen antes del corte: la cuchilla ya deja su propio espacio */
  .fin { height: 4mm; }
`;

export function generarTicketHtml(opciones: {
  venta: VentaTicket;
  config: ConfigTicket;
  logoPorDefecto: string | null;
  prueba?: boolean;
}): string {
  const { venta, config, logoPorDefecto, prueba = false } = opciones;
  const escala = ESCALAS[config.tamanoLetra] ?? ESCALAS.GRANDE;
  const logo = config.mostrarLogo ? config.logo || logoPorDefecto : null;

  const articulos = venta.renglones.reduce((n, r) => n + (r.ventaGranel ? 1 : r.cantidad), 0);

  const renglones = venta.renglones
    .map((r) => {
      const detalle = r.ventaGranel
        ? `${formatoCantidad(r.cantidad, true)} ${escapar(unidadCorta(r))} x ${dinero(r.precioUnitario)}/${escapar(unidadCorta(r))}`
        : `${formatoCantidad(r.cantidad, false)} x ${dinero(r.precioUnitario)}`;
      return `
      <div class="item">
        <div class="nombre">${escapar(r.nombre)}</div>
        <div class="fila detalle"><span>${detalle}</span><span>${dinero(r.total)}</span></div>
      </div>`;
    })
    .join('');

  // Orden habitual en Colombia: NIT, dirección y teléfono bajo el nombre
  const lineasNegocio = [config.nit ? `NIT: ${config.nit}` : null, config.direccion, config.telefono ? `Tel: ${config.telefono}` : null]
    .filter((x): x is string => Boolean(x && x.trim()))
    .map((x) => `<div class="dato">${escapar(x)}</div>`)
    .join('');

  const pago =
    venta.pagoCon !== null && venta.pagoCon !== undefined
      ? `
      <div class="fila grande"><span>Pagó con</span><span>${dinero(venta.pagoCon)}</span></div>
      <div class="fila grande"><span>Cambio</span><span>${dinero(venta.cambio ?? 0)}</span></div>`
      : '';

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Ticket ${venta.id}</title>
<style>:root { --escala: ${escala}; }${ESTILOS}</style>
</head>
<body>
  <div class="centro">
    ${logo ? `<img class="logo" src="${escapar(logo)}" alt="">` : ''}
    <div class="negocio">${escapar(config.nombreNegocio)}</div>
    ${lineasNegocio}
  </div>
  <hr class="sep">
  <div class="centro titulo">TICKET DE VENTA</div>
  ${prueba ? '<div class="centro prueba">*** TICKET DE PRUEBA ***</div>' : ''}
  <div class="fila"><span>Folio</span><span>${String(venta.id).padStart(6, '0')}</span></div>
  <div class="fila"><span>Fecha</span><span>${fechaHora(venta.fecha)}</span></div>
  ${venta.usuario ? `<div class="fila"><span>Atendió</span><span>${escapar(venta.usuario.nombre)}</span></div>` : ''}
  <hr class="sep">
  ${renglones}
  <hr class="sep-grueso">
  <div class="fila"><span>Artículos: ${formatoCantidad(articulos, false)}</span><span></span></div>
  <div class="fila total"><span class="etiqueta">TOTAL</span><span>${dinero(venta.total)}</span></div>
  <div class="fila"><span>Pago</span><span>${escapar(METODOS[venta.metodoPago] || venta.metodoPago)}</span></div>
  ${pago}
  <hr class="sep">
  ${config.mensajePie ? `<div class="centro pie">${escapar(config.mensajePie)}</div>` : ''}
  <div class="centro legal">Este documento no es una factura electrónica de venta</div>
  <div class="fin"></div>
</body>
</html>`;
}

// Venta ficticia para el "Ticket de prueba" de la configuración
export function ventaDePrueba(nombreUsuario: string): VentaTicket {
  return {
    id: 0,
    fecha: new Date().toISOString(),
    total: 107150,
    metodoPago: 'EFECTIVO',
    pagoCon: 110000,
    cambio: 2850,
    usuario: { nombre: nombreUsuario },
    renglones: [
      { nombre: 'Alimento Premium Perro Adulto Raza Mediana 4 kg', cantidad: 1, unidadMedida: 'unidades', ventaGranel: false, precioUnitario: 89000, total: 89000 },
      { nombre: 'Concentrado a granel', cantidad: 1.5, unidadMedida: 'kg', ventaGranel: true, precioUnitario: 6500, total: 9750 },
      { nombre: 'Lata Gato Salmón', cantidad: 2, unidadMedida: 'unidades', ventaGranel: false, precioUnitario: 4200, total: 8400 },
    ],
  };
}
