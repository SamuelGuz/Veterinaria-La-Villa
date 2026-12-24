import { Prisma } from '@prisma/client';
import prisma from '../config/database';
import { EMPAQUES, FilaImportar } from '../validators';
import { UnidadMedida, redondearCantidad, unidadDeMedida } from '../utils/cantidades';
import { normalizarTexto } from '../utils/texto';

// Importa la plantilla de Excel de Productos: crea los nuevos, actualiza los que ya existen,
// nunca borra nada y nunca cambia la existencia de un producto que ya existe.

type Celda = string | number | null | undefined;
type ProductoApp = Prisma.ProductoGetPayload<{ include: { inventarioActual: true } }>;
type CategoriaPlan = { id: number } | { nueva: string };

export interface ProblemaImportacion {
  fila: number;
  nombre: string;
  motivo: string;
}

export interface ResultadoImportacion {
  guardado: boolean;
  crear: number;
  actualizar: number;
  sinCambios: number;
  problemas: ProblemaImportacion[];
  categoriasNuevas: string[];
  // Filas de productos que ya existen cuya existencia en el Excel no coincide con la de la app (no se cambia)
  existenciaIgnorada: number;
}

export const NOTA_EXISTENCIA_INICIAL = 'Existencia inicial (importado de Excel)';
const CATEGORIA_POR_DEFECTO = 'General';
const EXISTENCIA_MAXIMA = 1_000_000;

type Plan =
  | {
      tipo: 'crear';
      datos: {
        nombre: string;
        codigoBarras: string | null;
        precioVenta: number;
        precioCompra: number;
        ventaGranel: boolean;
        unidadMedida: string;
        empaque: string | null;
        unidadesPorEmpaque: number;
      };
      categoria: CategoriaPlan;
      existencia: number;
    }
  | { tipo: 'actualizar'; productoId: number; cambios: Prisma.ProductoUncheckedUpdateInput; categoria: CategoriaPlan | null }
  | { tipo: 'igual' };

// Un problema de una fila: la fila se salta y el mensaje se muestra tal cual
class Problema extends Error {}

const texto = (c: Celda): string => (c === null || c === undefined ? '' : String(c)).replace(/\s+/g, ' ').trim();

// Pesos como en el formulario: "4000", "4.000", "$ 4.000", "333,33", "1.500,50". null = vacía; NaN = no se entiende
const leerPesos = (c: Celda): number | null => {
  if (typeof c === 'number') return Number.isFinite(c) ? c : NaN;
  const t = texto(c).replace(/[\s$]/g, '');
  if (t === '') return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d+([.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return NaN;
};

// Cantidades (unidades o kilos): coma o punto decimal
const leerCantidad = (c: Celda): number | null => {
  if (typeof c === 'number') return Number.isFinite(c) ? c : NaN;
  const t = texto(c);
  if (t === '') return null;
  return /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
};

const redondear2 = (n: number): number => Math.round(n * 100) / 100;
const mismoDinero = (a: number, b: number): boolean => Math.abs(a - b) < 0.005;

// 'unidades', o la unidad de peso o medida (kg, lb, g, ml, cc); null = celda vacía
type UnidadVenta = 'unidades' | UnidadMedida;
const leerSeVendePor = (c: Celda): UnidadVenta | null => {
  const t = normalizarTexto(texto(c));
  if (t === '') return null;
  if (['unidad', 'unidades', 'und'].includes(t)) return 'unidades';
  const medida = unidadDeMedida(t);
  if (medida) return medida;
  throw new Problema('En "Se vende por" escribe Unidad, Kilo, Libra, Gramo, Mililitro o Centímetro (cc)');
};

// Un producto por peso con una unidad que no está en la lista se trata como kilo
const unidadVentaDe = (p: ProductoApp): UnidadVenta => (p.ventaGranel ? unidadDeMedida(p.unidadMedida) ?? 'kg' : 'unidades');

const CUANTOS: Record<UnidadMedida, string> = {
  kg: 'cuántos kilos',
  lb: 'cuántas libras',
  g: 'cuántos gramos',
  ml: 'cuántos mililitros',
  cc: 'cuántos cc',
};

const leerEmpaque = (c: Celda): string | null => {
  const t = normalizarTexto(texto(c));
  if (t === '' || t === 'suelto') return null;
  const empaque = EMPAQUES.find((e) => normalizarTexto(e) === t);
  if (!empaque) throw new Problema('El empaque debe ser Caja, Bulto, Paquete, Bolsa o Frasco (o vacío si se compra suelto)');
  return empaque;
};

const conArticulo = (empaque: string): string => `${empaque === 'Caja' || empaque === 'Bolsa' ? 'la' : 'el'} ${empaque.toLowerCase()}`;

export const importarProductos = async (
  filas: FilaImportar[],
  opciones: { confirmar: boolean; usuarioId?: number }
): Promise<ResultadoImportacion> => {
  const [productos, categorias] = await Promise.all([
    prisma.producto.findMany({ include: { inventarioActual: true } }),
    prisma.categoria.findMany(),
  ]);
  const porCodigo = new Map<string, ProductoApp>();
  const porNombre = new Map<string, ProductoApp[]>();
  for (const p of productos) {
    if (p.codigoBarras) porCodigo.set(p.codigoBarras, p);
    const clave = normalizarTexto(p.nombre);
    porNombre.set(clave, [...(porNombre.get(clave) ?? []), p]);
  }
  const categoriaPorNombre = new Map(categorias.map((c) => [normalizarTexto(c.nombre), c.id]));
  const categoriasNuevas = new Map<string, string>(); // normalizada → como se escribió la primera vez

  const resultado: ResultadoImportacion = {
    guardado: false,
    crear: 0,
    actualizar: 0,
    sinCambios: 0,
    problemas: [],
    categoriasNuevas: [],
    existenciaIgnorada: 0,
  };
  const vistos = new Map<string, number>(); // producto o código → fila donde apareció
  const planes: Plan[] = [];

  const resolverCategoria = (nombre: string): CategoriaPlan => {
    const clave = normalizarTexto(nombre);
    const id = categoriaPorNombre.get(clave);
    return id ? { id } : { nueva: categoriasNuevas.get(clave) ?? nombre };
  };

  for (const f of filas) {
    const nombre = texto(f.nombre);
    try {
      if (!nombre) throw new Problema('Falta el nombre');
      if (nombre.length < 2) throw new Problema('El nombre debe tener al menos 2 letras');
      if (nombre.length > 300) throw new Problema('El nombre es demasiado largo (máximo 300 letras)');

      const codigo = texto(f.codigoBarras) || null;
      if (codigo && codigo.length > 64) throw new Problema('El código de barras es demasiado largo');

      const precioVenta = leerPesos(f.precioVenta);
      if (precioVenta === null) throw new Problema('Falta el precio de venta');
      if (Number.isNaN(precioVenta)) throw new Problema(`El precio de venta "${texto(f.precioVenta)}" no es un número`);
      if (precioVenta <= 0) throw new Problema('El precio de venta debe ser mayor que 0');

      const costo = leerPesos(f.costo);
      if (costo !== null && Number.isNaN(costo)) throw new Problema(`El costo "${texto(f.costo)}" no es un número`);
      if (costo !== null && costo < 0) throw new Problema('El costo no puede ser negativo');

      const unidadHoja = leerSeVendePor(f.seVendePor);
      const empaque = leerEmpaque(f.empaque);
      const porEmpaque = leerCantidad(f.cantidadPorEmpaque);
      if (porEmpaque !== null && Number.isNaN(porEmpaque)) {
        throw new Problema(`La cantidad por empaque "${texto(f.cantidadPorEmpaque)}" no es un número`);
      }
      const existencia = leerCantidad(f.existencia);

      // ¿Ya existe? Primero por código; si no, por nombre (sin mayúsculas, tildes ni espacios de más)
      let existente = codigo ? porCodigo.get(codigo) : undefined;
      if (!existente) {
        const candidatos = porNombre.get(normalizarTexto(nombre)) ?? [];
        const activos = candidatos.filter((p) => p.activo);
        if (activos.length > 1) {
          throw new Problema('El nombre coincide con varios productos de la app: ponle el código de barras en el Excel o cambia el nombre de uno en Productos');
        }
        existente = activos[0] ?? candidatos[0];
      }
      if (existente && !existente.activo) {
        throw new Problema(`"${existente.nombre}" está desactivado. Actívalo en Productos y vuelve a importar`);
      }

      const claves = [existente ? `id:${existente.id}` : `nombre:${normalizarTexto(nombre)}`];
      if (codigo) claves.push(`codigo:${codigo}`);
      const filaRepetida = claves.map((k) => vistos.get(k)).find((x) => x !== undefined);
      if (filaRepetida !== undefined) throw new Problema(`Repetido: este producto ya está en la fila ${filaRepetida}`);

      // Una celda vacía en "Se vende por" deja lo que tenía (o Unidad si es nuevo)
      const unidad = unidadHoja ?? (existente ? unidadVentaDe(existente) : 'unidades');
      const porKilo = unidad !== 'unidades';
      let unidadesPorEmpaque = 1;
      if (empaque) {
        const valido = porKilo
          ? porEmpaque !== null && porEmpaque > 0
          : porEmpaque !== null && Number.isInteger(porEmpaque) && porEmpaque >= 2;
        if (!valido) {
          throw new Problema(
            porKilo
              ? `Escribe ${CUANTOS[unidad as UnidadMedida]} trae ${conArticulo(empaque)}`
              : `Escribe cuántas unidades trae ${conArticulo(empaque)} (2 o más, sin decimales)`
          );
        }
        if (porEmpaque! > 100_000) throw new Problema('El empaque es demasiado grande');
        unidadesPorEmpaque = redondearCantidad(porEmpaque!);
      }
      // El costo de la plantilla es el del empaque (o de la unidad/kilo si es suelto); se guarda por unidad
      const precioCompra = costo === null ? null : redondear2(costo / unidadesPorEmpaque);
      const categoriaTexto = texto(f.categoria);

      let plan: Plan;
      if (!existente) {
        if (existencia !== null && Number.isNaN(existencia)) throw new Problema(`La existencia "${texto(f.existencia)}" no es un número`);
        if (existencia !== null && existencia < 0) throw new Problema('La existencia no puede ser negativa');
        if (existencia !== null && existencia > EXISTENCIA_MAXIMA) throw new Problema('La existencia es demasiado grande');
        const existenciaFinal = redondearCantidad(existencia ?? 0);
        if (!porKilo && !Number.isInteger(existenciaFinal)) throw new Problema('Se vende por unidad: la existencia va sin decimales');
        plan = {
          tipo: 'crear',
          datos: {
            nombre,
            codigoBarras: codigo,
            precioVenta,
            precioCompra: precioCompra ?? 0,
            ventaGranel: porKilo,
            unidadMedida: unidad,
            empaque,
            unidadesPorEmpaque,
          },
          categoria: resolverCategoria(categoriaTexto || CATEGORIA_POR_DEFECTO),
          existencia: existenciaFinal,
        };
      } else {
        const cambios: Prisma.ProductoUncheckedUpdateInput = {};
        if (nombre !== existente.nombre) cambios.nombre = nombre;
        if (codigo && codigo !== existente.codigoBarras) cambios.codigoBarras = codigo;
        if (unidad !== unidadVentaDe(existente)) {
          cambios.ventaGranel = porKilo;
          cambios.unidadMedida = unidad;
        }
        const empaqueActual = existente.empaque ?? null;
        const porEmpaqueActual = empaqueActual ? existente.unidadesPorEmpaque : 1;
        if (empaque !== empaqueActual || Math.abs(unidadesPorEmpaque - porEmpaqueActual) > 0.0005) {
          cambios.empaque = empaque;
          cambios.unidadesPorEmpaque = unidadesPorEmpaque;
        }
        if (!mismoDinero(precioVenta, Number(existente.precioVenta ?? 0))) cambios.precioVenta = precioVenta;
        if (precioCompra !== null && !mismoDinero(precioCompra, Number(existente.precioCompra ?? 0))) {
          cambios.precioCompra = precioCompra;
        }
        // Categoría vacía: se queda con la que tenía
        let categoria: CategoriaPlan | null = categoriaTexto ? resolverCategoria(categoriaTexto) : null;
        if (categoria && 'id' in categoria && categoria.id === existente.categoriaId) categoria = null;

        plan = Object.keys(cambios).length || categoria ? { tipo: 'actualizar', productoId: existente.id, cambios, categoria } : { tipo: 'igual' };
      }

      // La fila es válida: se cuenta
      for (const k of claves) vistos.set(k, f.fila);
      if (plan.tipo !== 'igual' && plan.categoria && 'nueva' in plan.categoria) {
        const clave = normalizarTexto(plan.categoria.nueva);
        if (!categoriasNuevas.has(clave)) categoriasNuevas.set(clave, plan.categoria.nueva);
      }
      if (existente && existencia !== null && Number.isFinite(existencia)) {
        const actual = existente.inventarioActual?.cantidadActual ?? 0;
        if (Math.abs(redondearCantidad(existencia) - actual) > 0.0005) resultado.existenciaIgnorada++;
      }
      if (plan.tipo === 'crear') resultado.crear++;
      else if (plan.tipo === 'actualizar') resultado.actualizar++;
      else resultado.sinCambios++;
      planes.push(plan);
    } catch (e) {
      if (!(e instanceof Problema)) throw e;
      resultado.problemas.push({ fila: f.fila, nombre: nombre || '(sin nombre)', motivo: e.message });
    }
  }
  resultado.categoriasNuevas = [...categoriasNuevas.values()];

  if (opciones.confirmar && resultado.crear + resultado.actualizar > 0) {
    await prisma.$transaction(
      async (tx) => {
        const idsNuevas = new Map<string, number>();
        for (const [clave, nombre] of categoriasNuevas) {
          idsNuevas.set(clave, (await tx.categoria.create({ data: { nombre } })).id);
        }
        const idDe = (c: CategoriaPlan): number => ('id' in c ? c.id : idsNuevas.get(normalizarTexto(c.nueva))!);

        for (const plan of planes) {
          if (plan.tipo === 'crear') {
            const p = await tx.producto.create({
              data: {
                ...plan.datos,
                categoriaId: idDe(plan.categoria),
                inventarioActual: { create: { cantidadActual: plan.existencia } },
              },
            });
            if (plan.existencia > 0) {
              const precioUnitario = new Prisma.Decimal(plan.datos.precioCompra);
              await tx.movimientoInventario.create({
                data: {
                  productoId: p.id,
                  tipoMovimiento: 'AJUSTE',
                  cantidad: plan.existencia,
                  precioUnitario,
                  total: precioUnitario.mul(plan.existencia).toDecimalPlaces(2),
                  notas: NOTA_EXISTENCIA_INICIAL,
                  usuarioId: opciones.usuarioId,
                },
              });
            }
          } else if (plan.tipo === 'actualizar') {
            await tx.producto.update({
              where: { id: plan.productoId },
              data: { ...plan.cambios, ...(plan.categoria ? { categoriaId: idDe(plan.categoria) } : {}) },
            });
          }
        }
      },
      // Cientos de productos en un PC lento: más que los 5 s por defecto
      { timeout: 60_000, maxWait: 10_000 }
    );
    resultado.guardado = true;
  }

  return resultado;
};
