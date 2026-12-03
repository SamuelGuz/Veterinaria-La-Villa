import prisma from '../config/database';
import { CreateMovimientoInput, CreateLoteInput, QueryMovimientosInput } from '../validators';
import { NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { Prisma } from '@prisma/client';
import { redondearCantidad, redondearDinero, validarCantidad } from '../utils/cantidades';

// Obtener movimientos con paginación y filtros
export const getMovimientos = async (query: QueryMovimientosInput) => {
  const {
    page,
    limit,
    productoId,
    tipoMovimiento,
    distribuidorId,
    fechaInicio,
    fechaFin,
    orderBy,
    order,
  } = query;

  const skip = (page - 1) * limit;

  // Construir condiciones de filtro
  const where: Prisma.MovimientoInventarioWhereInput = {
    ...(productoId && { productoId }),
    ...(tipoMovimiento && { tipoMovimiento }),
    ...(distribuidorId && { distribuidorId }),
    ...(fechaInicio || fechaFin
      ? {
          fecha: {
            ...(fechaInicio && { gte: fechaInicio }),
            ...(fechaFin && { lte: fechaFin }),
          },
        }
      : {}),
  };

  const movimientos = await prisma.movimientoInventario.findMany({
    where,
    include: {
      producto: {
        select: { id: true, nombre: true, unidadMedida: true },
      },
      distribuidor: {
        select: { id: true, nombre: true },
      },
      usuario: {
        select: { id: true, nombre: true },
      },
    },
    orderBy: { [orderBy]: order },
    skip,
    take: limit,
  });

  const total = await prisma.movimientoInventario.count({ where });

  return {
    data: movimientos,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Obtener movimiento por ID
export const getMovimientoById = async (id: number) => {
  const movimiento = await prisma.movimientoInventario.findUnique({
    where: { id },
    include: {
      producto: {
        select: { id: true, nombre: true, unidadMedida: true },
      },
      distribuidor: {
        select: { id: true, nombre: true },
      },
      usuario: {
        select: { id: true, nombre: true },
      },
    },
  });

  if (!movimiento) {
    throw new NotFoundError('Movimiento no encontrado');
  }

  return movimiento;
};

// Crear movimiento de inventario
export const createMovimiento = async (
  data: CreateMovimientoInput,
  usuarioId?: number
) => {
  // Verificar que el producto existe
  const producto = await prisma.producto.findUnique({
    where: { id: data.productoId },
    include: { inventarioActual: true },
  });

  if (!producto) {
    throw new NotFoundError('Producto no encontrado');
  }

  // Verificar distribuidor si se proporciona
  if (data.distribuidorId) {
    const distribuidor = await prisma.distribuidor.findUnique({
      where: { id: data.distribuidorId },
    });

    if (!distribuidor) {
      throw new NotFoundError('Distribuidor no encontrado');
    }
  }

  const stockActual = producto.inventarioActual?.cantidadActual || 0;

  // Decimales solo para productos a granel (el ajuste puede ser negativo)
  const cantidad =
    data.tipoMovimiento === 'AJUSTE'
      ? Math.sign(data.cantidad) * validarCantidad(producto, Math.abs(data.cantidad))
      : validarCantidad(producto, data.cantidad);

  // Validar stock para ventas
  if (data.tipoMovimiento === 'VENTA') {
    if (cantidad > redondearCantidad(stockActual)) {
      throw new BadRequestError(
        `Stock insuficiente. Disponible: ${redondearCantidad(stockActual)}, Solicitado: ${cantidad}`
      );
    }
  }

  // Calcular total
  const total = redondearDinero(new Prisma.Decimal(data.precioUnitario).mul(cantidad));

  // Crear movimiento
  const movimiento = await prisma.movimientoInventario.create({
    data: {
      productoId: data.productoId,
      tipoMovimiento: data.tipoMovimiento,
      cantidad,
      precioUnitario: data.precioUnitario,
      total,
      distribuidorId: data.distribuidorId,
      factura: data.factura,
      fecha: data.fecha || new Date(),
      usuarioId,
    },
    include: {
      producto: {
        select: { id: true, nombre: true },
      },
      distribuidor: {
        select: { id: true, nombre: true },
      },
    },
  });

  // Actualizar inventario actual
  let nuevoStock = stockActual;

  if (data.tipoMovimiento === 'COMPRA') {
    nuevoStock = redondearCantidad(stockActual + cantidad);
  } else if (data.tipoMovimiento === 'VENTA') {
    nuevoStock = redondearCantidad(stockActual - cantidad);
  } else if (data.tipoMovimiento === 'AJUSTE') {
    // El ajuste puede ser positivo o negativo
    nuevoStock = redondearCantidad(stockActual + cantidad);
  }

  // Upsert inventario actual
  await prisma.inventarioActual.upsert({
    where: { productoId: data.productoId },
    update: { cantidadActual: nuevoStock },
    create: { productoId: data.productoId, cantidadActual: nuevoStock },
  });

  return {
    ...movimiento,
    stockAnterior: stockActual,
    stockNuevo: nuevoStock,
  };
};

// Entrada de mercancía: varias compras en una transacción (todo o nada)
export const createMovimientosLote = async (data: CreateLoteInput, usuarioId?: number) => {
  return prisma.$transaction(async (tx) => {
    if (data.distribuidorId) {
      const distribuidor = await tx.distribuidor.findUnique({
        where: { id: data.distribuidorId },
      });
      if (!distribuidor) {
        throw new NotFoundError('Distribuidor no encontrado');
      }
    }

    const fecha = new Date();
    let movimientos = 0;

    for (const item of data.items) {
      const producto = await tx.producto.findUnique({
        where: { id: item.productoId },
        include: { inventarioActual: true },
      });
      if (!producto) {
        throw new NotFoundError(`Producto ${item.productoId} no encontrado`);
      }

      const cantidad = validarCantidad(producto, item.cantidad);
      const precioUnitario = new Prisma.Decimal(item.precioUnitario);

      await tx.movimientoInventario.create({
        data: {
          productoId: producto.id,
          tipoMovimiento: 'COMPRA',
          cantidad,
          precioUnitario,
          total: redondearDinero(precioUnitario.mul(cantidad)),
          distribuidorId: data.distribuidorId,
          factura: data.factura,
          notas: data.notas,
          fecha,
          usuarioId,
        },
      });

      const stockActual = producto.inventarioActual?.cantidadActual || 0;
      await tx.inventarioActual.upsert({
        where: { productoId: producto.id },
        update: { cantidadActual: redondearCantidad(stockActual + cantidad) },
        create: { productoId: producto.id, cantidadActual: cantidad },
      });
      movimientos++;
    }

    return { movimientos };
  });
};

// Obtener movimientos por producto
export const getMovimientosByProducto = async (
  productoId: number,
  limit: number = 10
) => {
  const movimientos = await prisma.movimientoInventario.findMany({
    where: { productoId },
    include: {
      distribuidor: {
        select: { id: true, nombre: true },
      },
      usuario: {
        select: { id: true, nombre: true },
      },
    },
    orderBy: { fecha: 'desc' },
    take: limit,
  });

  return movimientos;
};

// Resumen de movimientos por periodo
export const getResumenMovimientos = async (
  fechaInicio: Date,
  fechaFin: Date
) => {
  const movimientos = await prisma.movimientoInventario.groupBy({
    by: ['tipoMovimiento'],
    where: {
      fecha: {
        gte: fechaInicio,
        lte: fechaFin,
      },
    },
    _count: { id: true },
    _sum: { total: true, cantidad: true },
  });

  return movimientos.map((m) => ({
    tipo: m.tipoMovimiento,
    totalMovimientos: m._count.id,
    montoTotal: m._sum.total || 0,
    unidadesTotales: m._sum.cantidad || 0,
  }));
};
