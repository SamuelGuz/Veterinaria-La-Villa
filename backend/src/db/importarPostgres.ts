import { PrismaClient } from '@prisma/client';

/**
 * Copia los datos de la base PostgreSQL (versión web en Neon) a la base SQLite local.
 * Conserva ids, contraseñas cifradas, precios y fechas.
 */

export interface OrigenPostgres {
  query: (sql: string) => Promise<{ rows: Record<string, unknown>[] }>;
}

export interface DiferenciaStock {
  productoId: number;
  nombre: string;
  stockGuardado: number;
  segunMovimientos: number;
}

export interface ResultadoImportacion {
  conteos: Record<string, number>;
  diferencias: DiferenciaStock[];
}

type Fila = Record<string, any>;

const LOTE = 500;
const redondear = (n: number) => Math.round(n * 1000) / 1000;

async function leer(origen: OrigenPostgres, tabla: string, orden: string): Promise<Fila[]> {
  const { rows } = await origen.query(`SELECT * FROM "${tabla}" ORDER BY ${orden}`);
  return rows;
}

async function enLotes<T>(datos: T[], guardar: (lote: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < datos.length; i += LOTE) {
    await guardar(datos.slice(i, i + LOTE));
  }
}

export async function importarPostgres(
  origen: OrigenPostgres,
  destino: PrismaClient,
  opciones: { usarStockDeMovimientos?: boolean } = {}
): Promise<ResultadoImportacion> {
  const existentes = (await destino.user.count()) + (await destino.producto.count());
  if (existentes > 0) {
    throw new Error('La base de destino ya tiene datos; usa una base nueva para importar');
  }

  const users = await leer(origen, 'users', 'id');
  const categorias = await leer(origen, 'categorias', 'id');
  const distribuidores = await leer(origen, 'distribuidores', 'id');
  const productos = await leer(origen, 'productos', 'id');
  const inventario = await leer(origen, 'inventario_actual', 'producto_id');
  const movimientos = await leer(origen, 'movimientos_inventario', 'id');
  const numeros = await leer(origen, 'numeros_autorizados', 'id');
  const mensajes = await leer(origen, 'mensajes_procesados', 'id');
  const confirmaciones = await leer(origen, 'confirmaciones_pendientes', 'id');

  // Stock según los movimientos (COMPRA y AJUSTE suman, VENTA resta)
  const porMovimientos = new Map<number, number>();
  for (const m of movimientos) {
    const signo = m.tipo_movimiento === 'VENTA' ? -1 : 1;
    porMovimientos.set(m.producto_id, (porMovimientos.get(m.producto_id) || 0) + signo * Number(m.cantidad));
  }
  const guardado = new Map<number, number>(inventario.map((i) => [i.producto_id, Number(i.cantidad_actual)]));
  const diferencias: DiferenciaStock[] = productos
    .map((p) => ({
      productoId: p.id as number,
      nombre: p.nombre as string,
      stockGuardado: redondear(guardado.get(p.id) ?? 0),
      segunMovimientos: redondear(porMovimientos.get(p.id) ?? 0),
    }))
    .filter((d) => d.stockGuardado !== d.segunMovimientos);

  await enLotes(users, (lote) =>
    destino.user.createMany({
      data: lote.map((u) => ({ id: u.id, email: u.email, password: u.password, nombre: u.nombre, rol: u.rol, createdAt: u.created_at, updatedAt: u.updated_at })),
    })
  );
  await enLotes(categorias, (lote) =>
    destino.categoria.createMany({
      data: lote.map((c) => ({ id: c.id, nombre: c.nombre, descripcion: c.descripcion, activo: c.activo, createdAt: c.created_at, updatedAt: c.updated_at })),
    })
  );
  await enLotes(distribuidores, (lote) =>
    destino.distribuidor.createMany({
      data: lote.map((d) => ({
        id: d.id,
        nombre: d.nombre,
        contacto: d.contacto,
        telefono: d.telefono,
        email: d.email,
        direccion: d.direccion,
        activo: d.activo,
        createdAt: d.created_at,
        updatedAt: d.updated_at,
      })),
    })
  );
  await enLotes(productos, (lote) =>
    destino.producto.createMany({
      data: lote.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        descripcion: p.descripcion,
        categoriaId: p.categoria_id,
        stockMinimo: p.stock_minimo,
        unidadMedida: p.unidad_medida,
        precioCompra: p.precio_compra,
        precioVenta: p.precio_venta,
        activo: p.activo,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      })),
    })
  );
  await enLotes(productos, (lote) =>
    destino.inventarioActual.createMany({
      data: lote.map((p) => {
        const fila = inventario.find((i) => i.producto_id === p.id);
        const cantidad = opciones.usarStockDeMovimientos
          ? redondear(porMovimientos.get(p.id) ?? 0)
          : redondear(guardado.get(p.id) ?? 0);
        return { productoId: p.id, cantidadActual: cantidad, ultimaActualizacion: fila?.ultima_actualizacion ?? new Date() };
      }),
    })
  );
  await enLotes(movimientos, (lote) =>
    destino.movimientoInventario.createMany({
      data: lote.map((m) => ({
        id: m.id,
        productoId: m.producto_id,
        tipoMovimiento: m.tipo_movimiento,
        cantidad: Number(m.cantidad),
        precioUnitario: m.precio_unitario,
        total: m.total,
        distribuidorId: m.distribuidor_id,
        factura: m.factura,
        fecha: m.fecha,
        usuarioId: m.usuario_id,
        notas: m.notas,
        createdAt: m.created_at,
      })),
    })
  );
  await enLotes(numeros, (lote) =>
    destino.numeroAutorizado.createMany({
      data: lote.map((n) => ({ id: n.id, telefono: n.telefono, nombre: n.nombre, activo: n.activo, createdAt: n.created_at, updatedAt: n.updated_at })),
    })
  );
  await enLotes(mensajes, (lote) =>
    destino.mensajeProcesado.createMany({
      data: lote.map((m) => ({ id: m.id, messageId: m.message_id, telefono: m.telefono, hashMensaje: m.hash_mensaje, resultado: m.resultado, procesadoAt: m.procesado_at })),
    })
  );
  await enLotes(confirmaciones, (lote) =>
    destino.confirmacionPendiente.createMany({
      data: lote.map((c) => ({
        id: c.id,
        token: c.token,
        telefono: c.telefono,
        tipoOperacion: c.tipo_operacion,
        productoId: c.producto_id,
        cantidad: c.cantidad,
        precioUnitario: c.precio_unitario,
        distribuidorId: c.distribuidor_id,
        notas: c.notas,
        expiresAt: c.expires_at,
        createdAt: c.created_at,
      })),
    })
  );

  return {
    conteos: {
      users: users.length,
      categorias: categorias.length,
      distribuidores: distribuidores.length,
      productos: productos.length,
      inventario_actual: productos.length,
      movimientos_inventario: movimientos.length,
      numeros_autorizados: numeros.length,
      mensajes_procesados: mensajes.length,
      confirmaciones_pendientes: confirmaciones.length,
    },
    diferencias,
  };
}
