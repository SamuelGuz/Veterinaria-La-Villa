// Lógica pura del carrito de la caja (sin React), probada en cart.test.ts
import type { Empaque } from './empaque';

export interface ProductoCaja {
  id: number;
  nombre: string;
  codigoBarras: string | null;
  precio: number; // precio de venta (o costo en la entrada de mercancía: el del empaque si lo tiene)
  ventaGranel: boolean;
  unidadMedida: string | null;
  stock: number;
  activo: boolean;
  // Solo en la entrada de mercancía: la cantidad se cuenta en empaques de porEmpaque unidades
  empaque?: Empaque | null;
  porEmpaque?: number;
}

export interface RenglonCarrito {
  producto: ProductoCaja;
  cantidad: number;
}

export interface Carrito {
  renglones: RenglonCarrito[];
  seleccionado: number | null; // id del producto seleccionado
}

export type AccionCarrito =
  | { type: 'agregar'; producto: ProductoCaja; cantidad: number }
  | { type: 'fijarCantidad'; productoId: number; cantidad: number }
  | { type: 'incrementar'; productoId: number; delta: number }
  | { type: 'fijarPrecio'; productoId: number; precio: number }
  // Refresca stock/precio de los renglones con el catálogo recién cargado
  | { type: 'actualizarProductos'; productos: ProductoCaja[]; conservarPrecio?: boolean }
  | { type: 'quitar'; productoId: number }
  | { type: 'seleccionar'; productoId: number }
  | { type: 'vaciar' };

export const carritoVacio: Carrito = { renglones: [], seleccionado: null };

export const redondearCantidad = (n: number): number => Math.round(n * 1000) / 1000;
export const redondearDinero = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const conCantidad = (c: Carrito, productoId: number, cantidad: number): Carrito => {
  const redondeada = redondearCantidad(cantidad);
  if (redondeada <= 0) return carritoReducer(c, { type: 'quitar', productoId });
  return {
    ...c,
    renglones: c.renglones.map((r) => (r.producto.id === productoId ? { ...r, cantidad: redondeada } : r)),
    seleccionado: productoId,
  };
};

export function carritoReducer(c: Carrito, accion: AccionCarrito): Carrito {
  switch (accion.type) {
    case 'agregar': {
      const existente = c.renglones.find((r) => r.producto.id === accion.producto.id);
      if (existente) {
        return conCantidad(c, accion.producto.id, existente.cantidad + accion.cantidad);
      }
      const cantidad = redondearCantidad(accion.cantidad);
      if (cantidad <= 0) return c;
      return {
        renglones: [...c.renglones, { producto: accion.producto, cantidad }],
        seleccionado: accion.producto.id,
      };
    }
    case 'fijarCantidad':
      return conCantidad(c, accion.productoId, accion.cantidad);
    case 'incrementar': {
      const r = c.renglones.find((x) => x.producto.id === accion.productoId);
      return r ? conCantidad(c, accion.productoId, r.cantidad + accion.delta) : c;
    }
    case 'fijarPrecio':
      return {
        ...c,
        renglones: c.renglones.map((r) =>
          r.producto.id === accion.productoId
            ? { ...r, producto: { ...r.producto, precio: Math.max(0, accion.precio) } }
            : r
        ),
      };
    case 'actualizarProductos': {
      const porId = new Map(accion.productos.map((p) => [p.id, p]));
      return {
        ...c,
        renglones: c.renglones.map((r) => {
          const nuevo = porId.get(r.producto.id);
          if (!nuevo) return r;
          if (!accion.conservarPrecio) return { ...r, producto: nuevo };
          // Entrada de mercancía: el renglón conserva su costo y el empaque con el que se contó
          const { empaque, porEmpaque, precio, ventaGranel } = r.producto;
          return { ...r, producto: { ...nuevo, precio, empaque, porEmpaque, ventaGranel } };
        }),
      };
    }
    case 'quitar': {
      const renglones = c.renglones.filter((r) => r.producto.id !== accion.productoId);
      const seleccionado =
        c.seleccionado === accion.productoId
          ? renglones.length
            ? renglones[renglones.length - 1].producto.id
            : null
          : c.seleccionado;
      return { renglones, seleccionado };
    }
    case 'seleccionar':
      return { ...c, seleccionado: accion.productoId };
    case 'vaciar':
      return carritoVacio;
  }
}

// "3*7501234" → cantidad 3 y código "7501234". Acepta decimales con punto o coma.
export function interpretarEntrada(entrada: string): { cantidad: number | null; texto: string } {
  const texto = entrada.trim();
  const m = /^(\d+(?:[.,]\d+)?)\s*\*\s*(.+)$/.exec(texto);
  if (m) {
    const cantidad = Number(m[1].replace(',', '.'));
    if (cantidad > 0) return { cantidad, texto: m[2].trim() };
  }
  return { cantidad: null, texto };
}

export const subtotalRenglon = (r: RenglonCarrito): number =>
  redondearDinero(r.producto.precio * r.cantidad);

export function totalesCarrito(c: Carrito): { total: number; articulos: number } {
  return {
    total: redondearDinero(c.renglones.reduce((s, r) => s + subtotalRenglon(r), 0)),
    // Cada renglón a granel cuenta como 1 artículo; los demás por unidades
    articulos: c.renglones.reduce((n, r) => n + (r.producto.ventaGranel ? 1 : r.cantidad), 0),
  };
}

export function problemasDeStock(c: Carrito) {
  return c.renglones
    .filter((r) => r.cantidad > redondearCantidad(r.producto.stock))
    .map((r) => ({
      productoId: r.producto.id,
      nombre: r.producto.nombre,
      disponible: redondearCantidad(r.producto.stock),
      solicitado: r.cantidad,
    }));
}

// Formato de cantidades: enteros sin decimales; por kilo hasta 3 decimales sin ceros de más (12,5)
export function formatoCantidad(cantidad: number, granel: boolean): string {
  if (!granel) return String(Math.round(cantidad));
  return cantidad.toLocaleString('es-CO', { maximumFractionDigits: 3 });
}

// Búsqueda por nombre sin importar mayúsculas ni acentos
export const normalizarTexto = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Unidad abreviada para mostrar junto a cantidades a granel ("1.500 kg")
const ABREVIATURAS: Record<string, string> = {
  kilogramo: 'kg',
  kilogramos: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  libra: 'lb',
  libras: 'lb',
  lbs: 'lb',
  gramo: 'g',
  gramos: 'g',
  gr: 'g',
  grs: 'g',
  litro: 'L',
  litros: 'L',
  mililitro: 'ml',
  mililitros: 'ml',
  centimetro: 'cc',
  centimetros: 'cc',
  'centímetro': 'cc',
  'centímetros': 'cc',
  'c.c.': 'cc',
};

export const unidadCorta = (unidad: string | null | undefined): string => {
  const u = (unidad ?? '').trim();
  if (!u) return 'kg';
  return ABREVIATURAS[u.toLowerCase()] ?? u;
};

// Lo que se puede escoger en "¿Cómo se vende?" además de "Por unidad": lo que se pesa y lo que se mide (líquidos)
export const UNIDADES_PESO = ['kg', 'lb', 'g'] as const;
export const UNIDADES_LIQUIDO = ['ml', 'cc'] as const;
export const UNIDADES_MEDIDA: readonly string[] = [...UNIDADES_PESO, ...UNIDADES_LIQUIDO];

const NOMBRES_MEDIDA: Record<string, [string, string]> = {
  kg: ['kilo', 'kilos'],
  lb: ['libra', 'libras'],
  g: ['gramo', 'gramos'],
  ml: ['mililitro', 'mililitros'],
  cc: ['cc', 'cc'],
};

// "kilo", "libras", "gramo", "mililitro", "cc"; otra unidad guardada sale abreviada
export const nombreUnidad = (unidad: string | null | undefined, plural = false): string => {
  const corta = unidadCorta(unidad);
  return NOMBRES_MEDIDA[corta]?.[plural ? 1 : 0] ?? corta;
};

// "cuántos kg", "cuántas libras", "cuántos gramos"
export const cuantosDe = (unidad: string | null | undefined): string => {
  const corta = unidadCorta(unidad);
  if (corta === 'lb') return 'cuántas libras';
  if (corta === 'g') return 'cuántos gramos';
  return `cuántos ${corta}`;
};

// ===== Protección contra escaneos en campos numéricos de los diálogos =====

export const CANTIDAD_MAXIMA = 9999;
// Pesos colombianos: nadie paga con más de 2 millones por encima del total
export const EXCEDENTE_MAXIMO_PAGO = 2_000_000;

const leerNumero = (texto: string): number => Number(texto.trim().replace(',', '.'));

// 8 o más dígitos seguidos: casi seguro es un código de barras, no un monto ni una cantidad
export const pareceCodigoDeBarras = (texto: string): boolean => /^[0-9]{8,}$/.test(texto.trim());

export function errorDeCantidad(texto: string, granel: boolean, unidad?: string | null): string | null {
  if (texto.trim() === '') return null;
  if (pareceCodigoDeBarras(texto)) {
    return 'Eso parece un código de barras. Borra el campo y escribe la cantidad (escanea el producto después de cerrar este recuadro).';
  }
  const valor = leerNumero(texto);
  if (!Number.isFinite(valor) || valor <= 0) return 'Escribe una cantidad mayor a 0';
  // En gramos, mililitros y cc el tope equivale a 9999 kilos o litros
  const maxima = granel && ['g', 'ml', 'cc'].includes(unidadCorta(unidad)) ? CANTIDAD_MAXIMA * 1000 : CANTIDAD_MAXIMA;
  if (valor > maxima) return `La cantidad es demasiado grande (máximo ${maxima})`;
  if (!granel && !Number.isInteger(valor)) return 'Este producto se vende por unidad (sin decimales)';
  return null;
}

export function errorDePago(texto: string, total: number): string | null {
  if (texto.trim() === '') return null;
  if (pareceCodigoDeBarras(texto)) {
    return 'Eso parece un código de barras, no un monto. Borra el campo; para agregar el producto cierra este recuadro y escanéalo.';
  }
  const valor = leerNumero(texto);
  if (!Number.isFinite(valor) || valor < 0) return 'Escribe un monto válido';
  if (valor > total + EXCEDENTE_MAXIMO_PAGO) return 'El monto es demasiado grande; revísalo';
  return null;
}

// Montos sugeridos para "Pagó con": billetes colombianos y el total redondeado hacia arriba
const BILLETES_COP = [2000, 5000, 10000, 20000, 50000, 100000];

export function sugerenciasDePago(total: number): number[] {
  const redondeos = [5000, 10000, 50000, 100000].map((m) => Math.ceil(total / m) * m);
  const candidatos = [...BILLETES_COP, ...redondeos].filter((v) => v > total);
  return [...new Set(candidatos)].sort((a, b) => a - b).slice(0, 4);
}
