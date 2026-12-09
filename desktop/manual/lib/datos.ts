import type { Page } from '@playwright/test';
import { api } from '../../e2e/helpers';

/** Código EAN-13 con su dígito de control (como los de los productos de verdad) */
export function ean13(base12: string): string {
  const s = base12.split('').reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return base12 + ((10 - (s % 10)) % 10);
}

export const USUARIO = { nombre: 'Administrador', email: 'admin@lavilla.local', password: 'villa123' };

/** Códigos de barras de la tienda de muestra */
export const COD = {
  ivermectina: ean13('770210000001'),
  desparasitante: ean13('770210000002'),
  vitamina: ean13('770210000003'),
  concentrado: ean13('770210000004'),
  sal: ean13('770210000005'),
  alimentoPerro: ean13('770210000006'),
  collar: ean13('770210000007'),
  jeringa: ean13('770210000008'),
  guantes: ean13('770210000009'),
  penicilina: ean13('770210000010'),
  purgante: ean13('770210000011'),
  // Estos dos NO están registrados: sirven para mostrar "código no registrado"
  shampoo: ean13('770210000012'),
  comedero: ean13('770210000013'),
  avicur: '7708589194921',
  // Producto nuevo que se crea en Productos
  cerdo: ean13('770210000014'),
};

interface ProductoMuestra {
  clave: keyof typeof COD | null;
  nombre: string;
  categoria: string;
  costo: number; // por unidad o por kilo
  precio: number;
  stock: number;
  minimo: number;
  porKilo?: boolean;
  empaque?: 'Caja' | 'Bulto' | 'Paquete' | 'Bolsa';
  porEmpaque?: number;
}

export const CATEGORIAS = ['Antiparasitarios', 'Vitaminas y suplementos', 'Alimentos y concentrados', 'Medicamentos', 'Mascotas', 'Insumos'];

export const PROVEEDORES = [
  { nombre: 'Distribuidora El Campo', contacto: 'Luis Pérez', telefono: '310 000 0001' },
  { nombre: 'Droguería Veterinaria Central', contacto: 'Ana Gómez', telefono: '310 000 0002' },
];

const PRODUCTOS: ProductoMuestra[] = [
  { clave: 'ivermectina', nombre: 'Ivermectina 1% x 50 ml', categoria: 'Antiparasitarios', costo: 9500, precio: 14000, stock: 18, minimo: 5 },
  { clave: 'desparasitante', nombre: 'Desparasitante perro tableta', categoria: 'Antiparasitarios', costo: 2000, precio: 4500, stock: 46, minimo: 10, empaque: 'Caja', porEmpaque: 20 },
  { clave: 'purgante', nombre: 'Purgante bovino x 500 ml', categoria: 'Antiparasitarios', costo: 22000, precio: 32000, stock: 6, minimo: 3 },
  { clave: 'vitamina', nombre: 'Vitamina AD3E x 100 ml', categoria: 'Vitaminas y suplementos', costo: 12000, precio: 18500, stock: 9, minimo: 4 },
  { clave: 'concentrado', nombre: 'Concentrado pollo engorde', categoria: 'Alimentos y concentrados', costo: 2400, precio: 3200, stock: 120, minimo: 40, porKilo: true, empaque: 'Bulto', porEmpaque: 40 },
  { clave: 'sal', nombre: 'Sal mineralizada 8%', categoria: 'Alimentos y concentrados', costo: 1950, precio: 2800, stock: 95.5, minimo: 40, porKilo: true, empaque: 'Bulto', porEmpaque: 40 },
  { clave: 'penicilina', nombre: 'Penicilina 4 millones', categoria: 'Medicamentos', costo: 6500, precio: 9500, stock: 2, minimo: 5 },
  { clave: 'alimentoPerro', nombre: 'Alimento perro adulto x 2 kg', categoria: 'Mascotas', costo: 15000, precio: 21000, stock: 12, minimo: 4 },
  { clave: 'collar', nombre: 'Collar antipulgas perro', categoria: 'Mascotas', costo: 11000, precio: 17000, stock: 3, minimo: 4 },
  { clave: null, nombre: 'Shampoo medicado x 250 ml', categoria: 'Mascotas', costo: 9000, precio: 14500, stock: 7, minimo: 3 },
  { clave: null, nombre: 'Comedero plástico mediano', categoria: 'Mascotas', costo: 6000, precio: 10000, stock: 5, minimo: 2 },
  { clave: 'jeringa', nombre: 'Jeringa desechable 5 ml', categoria: 'Insumos', costo: 350, precio: 800, stock: 230, minimo: 50, empaque: 'Caja', porEmpaque: 100 },
  { clave: 'guantes', nombre: 'Guantes de palpación', categoria: 'Insumos', costo: 280, precio: 600, stock: 140, minimo: 50, empaque: 'Caja', porEmpaque: 100 },
];

export interface Negocio {
  token: string;
  ids: Record<string, number>;
  categorias: Record<string, number>;
  proveedores: number[];
}

async function ok<T = any>(page: Page, metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await api(page, metodo, ruta, cuerpo);
  if (r.status >= 300) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.data as T;
}

/**
 * Tienda de muestra: administrador, categorías, proveedores, productos con existencia
 * (entrada de mercancía de cada proveedor) y algunas ventas del día.
 */
export async function prepararNegocio(page: Page, opciones: { ventas?: boolean } = {}): Promise<Negocio> {
  const setup = await api(page, 'POST', '/auth/setup', USUARIO);
  const token: string = setup.body.data.token;
  await page.evaluate((t) => localStorage.setItem('token', t), token);

  const categorias: Record<string, number> = {};
  for (const nombre of CATEGORIAS) categorias[nombre] = (await ok(page, 'POST', '/catalogo/categorias', { nombre })).id;
  const proveedores: number[] = [];
  for (const p of PROVEEDORES) proveedores.push((await ok(page, 'POST', '/catalogo/distribuidores', { ...p, activo: true })).id);

  const ids: Record<string, number> = {};
  for (const p of PRODUCTOS) {
    const creado = await ok(page, 'POST', '/productos', {
      nombre: p.nombre,
      categoriaId: categorias[p.categoria],
      codigoBarras: p.clave ? COD[p.clave] : '',
      precioCompra: p.costo,
      precioVenta: p.precio,
      stockMinimo: p.minimo,
      ventaGranel: Boolean(p.porKilo),
      unidadMedida: p.porKilo ? 'kg' : 'unidades',
      empaque: p.empaque ?? null,
      unidadesPorEmpaque: p.porEmpaque ?? 1,
      activo: true,
    });
    ids[p.nombre] = creado.id;
  }

  // La existencia llega como dos pedidos de los proveedores
  const mitad = Math.ceil(PRODUCTOS.length / 2);
  for (const [i, grupo] of [PRODUCTOS.slice(0, mitad), PRODUCTOS.slice(mitad)].entries()) {
    await ok(page, 'POST', '/movimientos/lote', {
      distribuidorId: proveedores[i],
      factura: `FAC-${1520 + i}`,
      items: grupo.map((p) => ({ productoId: ids[p.nombre], cantidad: p.stock + (opciones.ventas === false ? 0 : ventasDe(p.nombre)), precioUnitario: p.costo })),
    });
  }

  if (opciones.ventas !== false) {
    for (const v of VENTAS) {
      await ok(page, 'POST', '/ventas', {
        items: v.items.map(([nombre, cantidad]) => ({ productoId: ids[nombre], cantidad })),
        metodoPago: v.metodo,
        pagoCon: v.pagoCon,
      });
    }
  }
  return { token, ids, categorias, proveedores };
}

// Ventas de la mañana (para que Ventas, Movimientos y el Panel tengan qué mostrar)
const VENTAS: { items: [string, number][]; metodo: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'; pagoCon: number | null }[] = [
  { items: [['Concentrado pollo engorde', 10], ['Jeringa desechable 5 ml', 4]], metodo: 'EFECTIVO', pagoCon: 40000 },
  { items: [['Ivermectina 1% x 50 ml', 1]], metodo: 'TRANSFERENCIA', pagoCon: null },
  { items: [['Alimento perro adulto x 2 kg', 2], ['Collar antipulgas perro', 1]], metodo: 'TARJETA', pagoCon: null },
  { items: [['Sal mineralizada 8%', 4.5]], metodo: 'EFECTIVO', pagoCon: 13000 },
  { items: [['Desparasitante perro tableta', 4], ['Vitamina AD3E x 100 ml', 1]], metodo: 'EFECTIVO', pagoCon: 50000 },
];

const ventasDe = (nombre: string): number =>
  VENTAS.reduce((s, v) => s + v.items.filter(([n]) => n === nombre).reduce((a, [, c]) => a + c, 0), 0);
