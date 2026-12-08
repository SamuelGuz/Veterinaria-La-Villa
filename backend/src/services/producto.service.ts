import prisma from '../config/database';
import { CreateProductoInput, UpdateProductoInput, QueryProductosInput } from '../validators';
import { NotFoundError, ConflictError, BadRequestError } from '../middleware/errorHandler';
import { redondearCantidad } from '../utils/cantidades';
import { AjustarExistenciaInput } from '../validators';
import { Prisma } from '@prisma/client';

// Tipo para producto con relaciones
interface ProductoConStock {
  id: number;
  nombre: string;
  descripcion: string | null;
  categoriaId: number;
  stockMinimo: number;
  unidadMedida: string | null;
  precioCompra: Prisma.Decimal | null;
  precioVenta: Prisma.Decimal | null;
  activo: boolean;
  createdAt: Date;
  updatedAt: Date;
  categoria: {
    id: number;
    nombre: string;
  };
  inventarioActual: {
    cantidadActual: number;
    ultimaActualizacion: Date;
  } | null;
}

// Obtener todos los productos con paginación y filtros
export const getProductos = async (query: QueryProductosInput) => {
  const { page, limit, search, categoriaId, stockBajo, activo, orderBy, order } = query;
  const skip = (page - 1) * limit;

  // Construir condiciones de filtro
  const where: Prisma.ProductoWhereInput = {
    activo,
    ...(search && {
      OR: [
        { nombre: { contains: search } },
        { descripcion: { contains: search } },
        { codigoBarras: { contains: search } },
      ],
    }),
    ...(categoriaId && { categoriaId }),
  };

  // Obtener productos con el último movimiento de compra
  let productos = await prisma.producto.findMany({
    where,
    include: {
      categoria: {
        select: { id: true, nombre: true },
      },
      inventarioActual: {
        select: { cantidadActual: true, ultimaActualizacion: true },
      },
      movimientos: {
        where: { tipoMovimiento: 'COMPRA' },
        orderBy: { fecha: 'desc' },
        take: 1,
        select: { fecha: true, distribuidorId: true, distribuidor: { select: { nombre: true } } },
      },
    },
    orderBy: { [orderBy]: order },
    skip,
    take: limit,
  });

  // Filtrar por stock bajo si es necesario
  if (stockBajo) {
    productos = productos.filter(
      (p) => (p.inventarioActual?.cantidadActual || 0) <= p.stockMinimo
    );
  }

  // Contar total
  const total = await prisma.producto.count({ where });

  return {
    data: productos.map((p) => {
      const ultimaCompra = p.movimientos[0] || null;
      return {
        ...p,
        stockActual: p.inventarioActual?.cantidadActual || 0,
        stockBajo: (p.inventarioActual?.cantidadActual || 0) <= p.stockMinimo,
        ultimaFechaCompra: ultimaCompra?.fecha || null,
        ultimoDistribuidor: ultimaCompra?.distribuidor?.nombre || null,
        movimientos: undefined, // No enviar la lista completa de movimientos
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Obtener producto por ID
export const getProductoById = async (id: number): Promise<ProductoConStock> => {
  const producto = await prisma.producto.findUnique({
    where: { id },
    include: {
      categoria: {
        select: { id: true, nombre: true },
      },
      inventarioActual: {
        select: { cantidadActual: true, ultimaActualizacion: true },
      },
    },
  });

  if (!producto) {
    throw new NotFoundError('Producto no encontrado');
  }

  return producto;
};

// Verificar que un código de barras no esté asignado a otro producto
const verificarCodigoLibre = async (codigoBarras: string | null | undefined, productoId?: number) => {
  if (!codigoBarras) return;
  const otro = await prisma.producto.findUnique({ where: { codigoBarras } });
  if (otro && otro.id !== productoId) {
    throw new ConflictError(`El código ${codigoBarras} ya está asignado a "${otro.nombre}"`);
  }
};

// Obtener producto por código de barras (incluye inactivos: la caja decide)
export const getProductoByCodigo = async (codigo: string) => {
  const producto = await prisma.producto.findUnique({
    where: { codigoBarras: codigo.trim() },
    include: {
      categoria: {
        select: { id: true, nombre: true },
      },
      inventarioActual: {
        select: { cantidadActual: true, ultimaActualizacion: true },
      },
    },
  });

  if (!producto) {
    throw new NotFoundError('Código de barras no registrado');
  }

  return {
    ...producto,
    stockActual: producto.inventarioActual?.cantidadActual || 0,
  };
};

// Empaque de compra: sin empaque vale 1; por unidad, entero de 2 o más; por kilo, cualquier cantidad > 0
const normalizarEmpaque = (final: { empaque: string | null; unidadesPorEmpaque: number; ventaGranel: boolean }) => {
  if (!final.empaque) return { empaque: null, unidadesPorEmpaque: 1 };
  const nombre = final.empaque.toLowerCase();
  if (!final.ventaGranel && (!Number.isInteger(final.unidadesPorEmpaque) || final.unidadesPorEmpaque < 2)) {
    throw new BadRequestError(`Se vende por unidad: la ${nombre} debe traer 2 o más unidades enteras`);
  }
  if (final.ventaGranel && !(final.unidadesPorEmpaque > 0)) {
    throw new BadRequestError(`Escribe cuántos kilos trae el ${nombre}`);
  }
  return { empaque: final.empaque, unidadesPorEmpaque: redondearCantidad(final.unidadesPorEmpaque) };
};

// Crear producto
export const createProducto = async (data: CreateProductoInput) => {
  await verificarCodigoLibre(data.codigoBarras);
  const empaque = normalizarEmpaque({
    empaque: data.empaque ?? null,
    unidadesPorEmpaque: data.unidadesPorEmpaque ?? 1,
    ventaGranel: data.ventaGranel ?? false,
  });

  // Verificar que la categoría existe
  const categoria = await prisma.categoria.findUnique({
    where: { id: data.categoriaId },
  });

  if (!categoria) {
    throw new NotFoundError('Categoría no encontrada');
  }

  // Crear producto con inventario inicial
  const producto = await prisma.producto.create({
    data: {
      nombre: data.nombre,
      descripcion: data.descripcion,
      codigoBarras: data.codigoBarras ?? null,
      categoriaId: data.categoriaId,
      stockMinimo: data.stockMinimo || 0,
      unidadMedida: data.unidadMedida || 'unidades',
      precioCompra: data.precioCompra || 0,
      precioVenta: data.precioVenta || 0,
      ventaGranel: data.ventaGranel ?? false,
      ...empaque,
      activo: data.activo ?? true,
      inventarioActual: {
        create: {
          cantidadActual: 0,
        },
      },
    },
    include: {
      categoria: {
        select: { id: true, nombre: true },
      },
      inventarioActual: true,
    },
  });

  return producto;
};

// Actualizar producto
export const updateProducto = async (id: number, data: UpdateProductoInput) => {
  // Verificar que el producto existe
  const existingProducto = await prisma.producto.findUnique({
    where: { id },
  });

  if (!existingProducto) {
    throw new NotFoundError('Producto no encontrado');
  }

  await verificarCodigoLibre(data.codigoBarras, id);

  // Si se cambia la categoría, verificar que existe
  if (data.categoriaId) {
    const categoria = await prisma.categoria.findUnique({
      where: { id: data.categoriaId },
    });

    if (!categoria) {
      throw new NotFoundError('Categoría no encontrada');
    }
  }

  // Se valida el empaque como quedaría guardado (lo enviado sobre lo que ya había)
  const tocaEmpaque = data.empaque !== undefined || data.unidadesPorEmpaque !== undefined || data.ventaGranel !== undefined;
  const empaque = tocaEmpaque
    ? normalizarEmpaque({
        empaque: data.empaque !== undefined ? data.empaque : existingProducto.empaque,
        unidadesPorEmpaque: data.unidadesPorEmpaque ?? existingProducto.unidadesPorEmpaque,
        ventaGranel: data.ventaGranel ?? existingProducto.ventaGranel,
      })
    : {};

  const producto = await prisma.producto.update({
    where: { id },
    data: { ...data, ...empaque },
    include: {
      categoria: {
        select: { id: true, nombre: true },
      },
      inventarioActual: true,
    },
  });

  return producto;
};

const MOTIVOS_AJUSTE: Record<AjustarExistenciaInput['motivo'], string> = {
  CONTEO: 'Conteo físico',
  DANO_VENCIDO: 'Dañado o vencido',
  CORRECCION: 'Corrección de un error',
  OTRO: 'Otro motivo',
};

// Fijar la existencia real: el servidor calcula la diferencia y la registra como AJUSTE
export const ajustarExistencia = async (id: number, data: AjustarExistenciaInput, usuarioId?: number) => {
  return prisma.$transaction(async (tx) => {
    const producto = await tx.producto.findUnique({ where: { id }, include: { inventarioActual: true } });
    if (!producto) {
      throw new NotFoundError('Producto no encontrado');
    }

    const nueva = redondearCantidad(data.cantidad);
    if (!producto.ventaGranel && !Number.isInteger(nueva)) {
      throw new BadRequestError(`"${producto.nombre}" se vende por unidad: la existencia debe ser un número entero`);
    }
    const anterior = redondearCantidad(producto.inventarioActual?.cantidadActual ?? 0);
    const diferencia = redondearCantidad(nueva - anterior);
    if (diferencia === 0) {
      throw new BadRequestError(`La existencia de "${producto.nombre}" ya es ${anterior}`);
    }

    const precioUnitario = new Prisma.Decimal(producto.precioCompra ?? 0);
    const notas = [`${MOTIVOS_AJUSTE[data.motivo]} (${anterior} → ${nueva})`, data.nota].filter(Boolean).join('. ');
    await tx.movimientoInventario.create({
      data: {
        productoId: id,
        tipoMovimiento: 'AJUSTE',
        cantidad: diferencia,
        precioUnitario,
        total: precioUnitario.mul(diferencia).toDecimalPlaces(2),
        notas,
        usuarioId,
      },
    });
    await tx.inventarioActual.upsert({
      where: { productoId: id },
      update: { cantidadActual: nueva },
      create: { productoId: id, cantidadActual: nueva },
    });

    return { id, nombre: producto.nombre, stockAnterior: anterior, stockActual: nueva, diferencia };
  });
};

// Eliminar producto (soft delete)
export const deleteProducto = async (id: number) => {
  const producto = await prisma.producto.findUnique({
    where: { id },
  });

  if (!producto) {
    throw new NotFoundError('Producto no encontrado');
  }

  // Soft delete (libera el código de barras para poder usarlo en otro producto)
  await prisma.producto.update({
    where: { id },
    data: { activo: false, codigoBarras: null },
  });

  return { message: 'Producto eliminado correctamente' };
};

// Obtener productos con stock bajo
export const getProductosStockBajo = async () => {
  const productos = await prisma.producto.findMany({
    where: { activo: true },
    include: {
      categoria: {
        select: { id: true, nombre: true },
      },
      inventarioActual: {
        select: { cantidadActual: true },
      },
    },
  });

  return productos
    .filter((p) => (p.inventarioActual?.cantidadActual || 0) <= p.stockMinimo)
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      categoria: p.categoria.nombre,
      stockActual: p.inventarioActual?.cantidadActual || 0,
      stockMinimo: p.stockMinimo,
      diferencia: p.stockMinimo - (p.inventarioActual?.cantidadActual || 0),
    }));
};
