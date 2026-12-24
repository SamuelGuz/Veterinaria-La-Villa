// Lógica pura de empaques: comprar por caja/bulto/paquete/bolsa/frasco y vender por unidad, peso o medida.
// precioCompra del producto es siempre el costo por unidad (o por kilo); en pantalla se escribe el del empaque.
import { RenglonCarrito, cuantosDe, formatoCantidad, redondearCantidad, redondearDinero, unidadCorta } from './cart';

export const EMPAQUES = ['Caja', 'Bulto', 'Paquete', 'Bolsa', 'Frasco'] as const;
export type Empaque = (typeof EMPAQUES)[number];

const esEmpaque = (valor: unknown): valor is Empaque => EMPAQUES.includes(valor as Empaque);

// Empaque guardado del producto; null si se compra suelto
export function empaqueDe(p: { empaque?: string | null; unidadesPorEmpaque?: number }): { empaque: Empaque | null; porEmpaque: number } {
  const porEmpaque = Number(p.unidadesPorEmpaque) || 0;
  if (!esEmpaque(p.empaque) || porEmpaque <= 0) return { empaque: null, porEmpaque: 1 };
  return { empaque: p.empaque, porEmpaque };
}

// "la caja", "el bulto"
export const conArticulo = (empaque: Empaque): string =>
  `${empaque === 'Caja' || empaque === 'Bolsa' ? 'la' : 'el'} ${empaque.toLowerCase()}`;

// "1 caja", "2 cajas", "3 bultos"
export function textoEmpaques(empaque: Empaque, n: number): string {
  return `${formatoCantidad(n, !Number.isInteger(n))} ${empaque.toLowerCase()}${n === 1 ? '' : 's'}`;
}

// "1 caja + 12", "1 bulto + 12,5 kg"; null sin empaque o si no alcanza para uno completo
export function desgloseExistencia(
  stock: number,
  empaque: Empaque | null,
  porEmpaque: number,
  porKilo: boolean,
  unidad: string | null
): string | null {
  if (!empaque || !(porEmpaque > 0)) return null;
  const completos = Math.floor(redondearCantidad(stock / porEmpaque));
  if (completos < 1) return null;
  const resto = redondearCantidad(stock - completos * porEmpaque);
  if (resto <= 0) return textoEmpaques(empaque, completos);
  return `${textoEmpaques(empaque, completos)} + ${formatoCantidad(resto, porKilo)}${porKilo ? ` ${unidadCorta(unidad)}` : ''}`;
}

// Lo que se escribe en el formulario (texto tal cual, para no pelear con lo que teclea la persona)
export interface CamposProducto {
  porKilo: boolean;
  unidadPeso: string; // 'kg', 'lb' o 'g'; se conserva otra unidad de peso si el producto ya la tenía
  empaque: Empaque | null; // null = suelto
  porEmpaque: string;
  costo: string; // del empaque (o de cada unidad/kilo si es suelto)
  precio: string; // de venta por unidad o por kilo
}

type Dinero = number | string | null | undefined;

interface ProductoConEmpaque {
  ventaGranel: boolean;
  unidadMedida: string | null;
  empaque?: string | null;
  unidadesPorEmpaque?: number;
  precioCompra: Dinero;
  precioVenta: Dinero;
}

const conComa = (n: number): string => String(n).replace('.', ',');

// Pesos: "1.000" y "120.000" son miles; "333,33" lleva coma decimal
export const leerPesos = (texto: string): number => {
  const t = texto.replace(/[\s$]/g, '');
  if (t === '') return 0;
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
  return Number(t.replace(',', '.'));
};

// Cantidades (unidades o kilos): coma o punto decimal
export const leerCantidad = (texto: string): number => {
  const t = texto.trim();
  return t === '' ? 0 : Number(t.replace(',', '.'));
};

export function aCamposProducto(p?: ProductoConEmpaque): CamposProducto {
  if (!p) return { porKilo: false, unidadPeso: 'kg', empaque: null, porEmpaque: '', costo: '', precio: '' };
  const porKilo = Boolean(p.ventaGranel);
  const empaque = esEmpaque(p.empaque) ? p.empaque : null;
  const n = empaque ? Number(p.unidadesPorEmpaque) || 1 : 1;
  const costoUnidad = Number(p.precioCompra) || 0;
  return {
    porKilo,
    unidadPeso: porKilo && p.unidadMedida && p.unidadMedida !== 'unidades' ? p.unidadMedida : 'kg',
    empaque,
    porEmpaque: empaque ? conComa(n) : '',
    costo: empaque ? String(Math.round(costoUnidad * n)) : conComa(costoUnidad),
    precio: conComa(Number(p.precioVenta) || 0),
  };
}

const unidadesPorEmpaque = (c: CamposProducto): number => (c.empaque ? leerCantidad(c.porEmpaque) : 1);

const empaqueValido = (c: CamposProducto): boolean => {
  const n = unidadesPorEmpaque(c);
  if (!Number.isFinite(n)) return false;
  return c.porKilo ? n > 0 : Number.isInteger(n) && n >= 2;
};

export function errorCamposProducto(c: CamposProducto): string | null {
  if (c.empaque && !empaqueValido(c)) {
    return c.porKilo
      ? `Escribe ${cuantosDe(c.unidadPeso)} trae ${conArticulo(c.empaque)}`
      : `Escribe cuántas unidades trae ${conArticulo(c.empaque)} (2 o más, sin decimales)`;
  }
  const costo = leerPesos(c.costo);
  if (!Number.isFinite(costo) || costo < 0) return 'El costo no es un número válido';
  const precio = leerPesos(c.precio);
  if (c.precio.trim() === '' || !Number.isFinite(precio) || precio <= 0) return 'Escribe el precio de venta';
  return null;
}

export function aPayloadProducto(c: CamposProducto) {
  const n = unidadesPorEmpaque(c);
  return {
    ventaGranel: c.porKilo,
    unidadMedida: c.porKilo ? c.unidadPeso || 'kg' : 'unidades',
    empaque: c.empaque,
    unidadesPorEmpaque: c.empaque ? redondearCantidad(n) : 1,
    precioCompra: redondearDinero((leerPesos(c.costo) || 0) / n),
    precioVenta: leerPesos(c.precio) || 0,
  };
}

export function resumenCostos(c: CamposProducto): { costoUnidad: number | null; ganancia: number | null; perdida: boolean } {
  if (!empaqueValido(c)) return { costoUnidad: null, ganancia: null, perdida: false };
  const { precioCompra, precioVenta } = aPayloadProducto(c);
  if (!(precioVenta > 0)) return { costoUnidad: precioCompra, ganancia: null, perdida: false };
  const ganancia = redondearDinero(precioVenta - precioCompra);
  return { costoUnidad: precioCompra, ganancia, perdida: ganancia < 0 };
}

// Existencia al crear: "Tienes [1] cajas y [12] sueltas" = 62. Devuelve el número o el mensaje de error
export function existenciaInicial(c: CamposProducto, empaques: string, sueltas: string): number | string {
  const sueltasN = leerCantidad(sueltas);
  if (!Number.isFinite(sueltasN) || sueltasN < 0) return 'La existencia no es un número válido';
  if (!c.porKilo && !Number.isInteger(sueltasN)) return 'Se vende por unidad: la existencia va sin decimales';
  if (!c.empaque) return redondearCantidad(sueltasN);

  const empaquesN = leerCantidad(empaques);
  if (!Number.isFinite(empaquesN) || empaquesN < 0) return 'La existencia no es un número válido';
  if (!Number.isInteger(empaquesN)) return `Escribe cuántos empaques completos hay (sin decimales); lo demás va en sueltas`;
  return redondearCantidad(empaquesN * unidadesPorEmpaque(c) + sueltasN);
}

// Entrada de mercancía: el backend recibe unidades (o kilos) y costo por unidad
export function itemsDeEntrada(renglones: RenglonCarrito[]): { productoId: number; cantidad: number; precioUnitario: number }[] {
  return renglones.map(({ producto: p, cantidad }) => {
    const n = p.empaque && p.porEmpaque ? p.porEmpaque : 1;
    return {
      productoId: p.id,
      cantidad: redondearCantidad(cantidad * n),
      precioUnitario: n === 1 ? p.precio : redondearDinero(p.precio / n),
    };
  });
}
