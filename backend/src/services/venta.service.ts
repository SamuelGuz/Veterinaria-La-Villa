import { Prisma } from '@prisma/client';
import prisma from '../config/database';
import { CreateVentaInput, QueryVentasInput } from '../validators';
import { NotFoundError, BadRequestError } from '../middleware/errorHandler';
import { redondearCantidad, redondearDinero, validarCantidad } from '../utils/cantidades';

// "Pagó con" no puede exceder el total por más de esto (un código escaneado ahí sería absurdo)
// (pesos colombianos: 2 millones por encima del total ya es imposible en mostrador)
const EXCEDENTE_MAXIMO_PAGO = 2_000_000;

const ventaInclude = {
  usuario: { select: { id: true, nombre: true } },
  movimientos: {
    orderBy: { id: 'asc' },
    include: {
      producto: {
        select: { id: true, nombre: true, unidadMedida: true, ventaGranel: true, codigoBarras: true },
      },
    },
  },
} satisfies Prisma.VentaInclude;

type VentaConRenglones = Prisma.VentaGetPayload<{ include: typeof ventaInclude }>;

// Forma pensada para el ticket: cada renglón con los datos del producto
const formatearVenta = (venta: VentaConRenglones) => {
  const { movimientos, ...resto } = venta;
  return {
    ...resto,
    renglones: movimientos.map((m) => ({
      productoId: m.productoId,
      nombre: m.producto.nombre,
      codigoBarras: m.producto.codigoBarras,
      unidadMedida: m.producto.unidadMedida,
      ventaGranel: m.producto.ventaGranel,
      cantidad: m.cantidad,
      precioUnitario: m.precioUnitario,
      total: m.total,
    })),
  };
};

// Registrar una venta completa (todo o nada)
export const createVenta = async (data: CreateVentaInput, usuarioId?: number) => {
  // Juntar renglones repetidos del mismo producto, respetando el orden de escaneo
  const cantidades = new Map<number, number>();
  for (const item of data.items) {
    cantidades.set(item.productoId, (cantidades.get(item.productoId) || 0) + item.cantidad);
  }

  const ventaId = await prisma.$transaction(async (tx) => {
    const productos = await tx.producto.findMany({
      where: { id: { in: [...cantidades.keys()] } },
      include: { inventarioActual: true },
    });
    const porId = new Map(productos.map((p) => [p.id, p]));

    const renglones = [...cantidades.entries()].map(([productoId, cantidadPedida]) => {
      const producto = porId.get(productoId);
      if (!producto) {
        throw new NotFoundError(`Producto ${productoId} no encontrado`);
      }
      if (!producto.activo) {
        throw new BadRequestError(`"${producto.nombre}" está desactivado y no se puede vender`);
      }
      const cantidad = validarCantidad(producto, cantidadPedida);
      const stockActual = producto.inventarioActual?.cantidadActual || 0;
      if (cantidad > redondearCantidad(stockActual)) {
        throw new BadRequestError(
          `Stock insuficiente de "${producto.nombre}". Disponible: ${redondearCantidad(stockActual)}, solicitado: ${cantidad}`
        );
      }
      const precioUnitario = new Prisma.Decimal(producto.precioVenta ?? 0);
      const total = redondearDinero(precioUnitario.mul(cantidad));
      return { producto, cantidad, stockActual, precioUnitario, total };
    });

    const total = renglones.reduce((sum, r) => sum.add(r.total), new Prisma.Decimal(0));

    let pagoCon: Prisma.Decimal | null = null;
    let cambio: Prisma.Decimal | null = null;
    if (data.metodoPago === 'EFECTIVO' && data.pagoCon !== undefined && data.pagoCon !== null) {
      pagoCon = redondearDinero(new Prisma.Decimal(data.pagoCon));
      if (pagoCon.greaterThan(total.add(EXCEDENTE_MAXIMO_PAGO))) {
        throw new BadRequestError(
          `El pago (${pagoCon.toFixed(2)}) no parece correcto. ¿Se escaneó un código en "Pagó con"?`
        );
      }
      if (pagoCon.lessThan(total)) {
        throw new BadRequestError(`El pago ($${pagoCon.toFixed(2)}) es menor al total ($${total.toFixed(2)})`);
      }
      cambio = pagoCon.sub(total);
    }

    const fecha = new Date();
    const venta = await tx.venta.create({
      data: {
        fecha,
        usuarioId,
        total,
        metodoPago: data.metodoPago,
        pagoCon,
        cambio,
        notas: data.notas,
      },
    });

    for (const r of renglones) {
      await tx.movimientoInventario.create({
        data: {
          productoId: r.producto.id,
          tipoMovimiento: 'VENTA',
          cantidad: r.cantidad,
          precioUnitario: r.precioUnitario,
          total: r.total,
          ventaId: venta.id,
          factura: `Ticket ${venta.id}`,
          fecha,
          usuarioId,
        },
      });
      await tx.inventarioActual.upsert({
        where: { productoId: r.producto.id },
        update: { cantidadActual: redondearCantidad(r.stockActual - r.cantidad) },
        create: { productoId: r.producto.id, cantidadActual: redondearCantidad(r.stockActual - r.cantidad) },
      });
    }

    return venta.id;
  });

  return getVentaById(ventaId);
};

// Obtener una venta con sus renglones (para el ticket)
export const getVentaById = async (id: number) => {
  const venta = await prisma.venta.findUnique({
    where: { id },
    include: ventaInclude,
  });

  if (!venta) {
    throw new NotFoundError('Venta no encontrada');
  }

  return formatearVenta(venta);
};

// Listar ventas por rango de fechas, con resumen del periodo
export const getVentas = async (query: QueryVentasInput) => {
  const { page, limit, fechaInicio, fechaFin } = query;

  const where: Prisma.VentaWhereInput =
    fechaInicio || fechaFin
      ? {
          fecha: {
            ...(fechaInicio && { gte: fechaInicio }),
            ...(fechaFin && { lte: fechaFin }),
          },
        }
      : {};

  const [ventas, total, suma] = await Promise.all([
    prisma.venta.findMany({
      where,
      include: {
        usuario: { select: { id: true, nombre: true } },
        movimientos: { select: { cantidad: true, producto: { select: { ventaGranel: true } } } },
      },
      orderBy: { id: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.venta.count({ where }),
    prisma.venta.aggregate({ where, _sum: { total: true } }),
  ]);

  return {
    data: ventas.map(({ movimientos, ...v }) => ({
      ...v,
      // Artículos: unidades sueltas + 1 por cada renglón a granel
      articulos: movimientos.reduce(
        (n, m) => n + (m.producto.ventaGranel ? 1 : m.cantidad),
        0
      ),
    })),
    resumen: {
      totalVentas: total,
      montoTotal: suma._sum.total ?? new Prisma.Decimal(0),
    },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};
