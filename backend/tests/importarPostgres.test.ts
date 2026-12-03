import { describe, it, expect, beforeEach } from 'vitest';
import { importarPostgres, OrigenPostgres } from '../src/db/importarPostgres';
import { resetDb, prisma } from './helpers/api';

const f = (s: string) => new Date(s);

// Filas como las devuelve el paquete "pg" (DECIMAL llega como texto)
const filasBase = (): Record<string, Record<string, unknown>[]> => ({
  users: [
    { id: 4, email: 'ana@vet.mx', password: '$2a$10$hashdeprueba', nombre: 'Ana', rol: 'ADMIN', created_at: f('2026-01-01T10:00:00Z'), updated_at: f('2026-01-02T10:00:00Z') },
  ],
  categorias: [{ id: 3, nombre: 'Alimentos', descripcion: null, activo: true, created_at: f('2026-01-01'), updated_at: f('2026-01-01') }],
  distribuidores: [
    { id: 2, nombre: 'Distribuidora Norte', contacto: 'Luis', telefono: '555', email: null, direccion: null, activo: true, created_at: f('2026-01-01'), updated_at: f('2026-01-01') },
  ],
  productos: [
    { id: 10, nombre: 'Croqueta 20 kg', descripcion: null, categoria_id: 3, stock_minimo: 5, unidad_medida: 'unidades', precio_compra: '400.00', precio_venta: '655.50', activo: true, created_at: f('2026-01-01'), updated_at: f('2026-01-01') },
    { id: 11, nombre: 'Shampoo', descripcion: 'Avena', categoria_id: 3, stock_minimo: 2, unidad_medida: 'unidades', precio_compra: '40.00', precio_venta: '85.00', activo: false, created_at: f('2026-01-01'), updated_at: f('2026-01-01') },
  ],
  inventario_actual: [
    { producto_id: 10, cantidad_actual: 7, ultima_actualizacion: f('2026-01-05') },
    // El bot de WhatsApp registró una venta sin descontar: el stock guardado quedó en 5
    { producto_id: 11, cantidad_actual: 5, ultima_actualizacion: f('2026-01-05') },
  ],
  movimientos_inventario: [
    { id: 1, producto_id: 10, tipo_movimiento: 'COMPRA', cantidad: 10, precio_unitario: '400.00', total: '4000.00', distribuidor_id: 2, factura: 'F-1', fecha: f('2026-01-02'), usuario_id: 4, notas: null, created_at: f('2026-01-02') },
    { id: 2, producto_id: 10, tipo_movimiento: 'VENTA', cantidad: 3, precio_unitario: '655.50', total: '1966.50', distribuidor_id: null, factura: null, fecha: f('2026-01-03'), usuario_id: 4, notas: null, created_at: f('2026-01-03') },
    { id: 3, producto_id: 11, tipo_movimiento: 'COMPRA', cantidad: 5, precio_unitario: '40.00', total: '200.00', distribuidor_id: null, factura: null, fecha: f('2026-01-02'), usuario_id: null, notas: null, created_at: f('2026-01-02') },
    { id: 4, producto_id: 11, tipo_movimiento: 'VENTA', cantidad: 2, precio_unitario: '85.00', total: '170.00', distribuidor_id: null, factura: null, fecha: f('2026-01-04'), usuario_id: null, notas: 'Registrado vía WhatsApp Bot', created_at: f('2026-01-04') },
  ],
  numeros_autorizados: [{ id: 1, telefono: '5215512345678', nombre: 'Dueño', activo: true, created_at: f('2026-01-01'), updated_at: f('2026-01-01') }],
  mensajes_procesados: [],
  confirmaciones_pendientes: [],
});

const origenFalso = (filas: Record<string, Record<string, unknown>[]>): OrigenPostgres => ({
  query: async (sql: string) => {
    const tabla = /FROM\s+"?(\w+)"?/i.exec(sql)?.[1] ?? '';
    return { rows: filas[tabla] ?? [] };
  },
});

beforeEach(async () => {
  await resetDb();
});

describe('importarPostgres', () => {
  it('copia todas las tablas conservando ids, contraseñas cifradas, precios y fechas', async () => {
    const r = await importarPostgres(origenFalso(filasBase()), prisma);

    expect(r.conteos).toMatchObject({ users: 1, categorias: 1, distribuidores: 1, productos: 2, inventario_actual: 2, movimientos_inventario: 4, numeros_autorizados: 1 });

    const user = await prisma.user.findUnique({ where: { id: 4 } });
    expect(user).toMatchObject({ email: 'ana@vet.mx', password: '$2a$10$hashdeprueba', rol: 'ADMIN' });
    expect(user?.createdAt.toISOString()).toBe('2026-01-01T10:00:00.000Z');

    const croqueta = await prisma.producto.findUnique({ where: { id: 10 } });
    expect(Number(croqueta?.precioVenta)).toBe(655.5);
    expect(croqueta).toMatchObject({ codigoBarras: null, ventaGranel: false, categoriaId: 3, stockMinimo: 5 });
    expect((await prisma.producto.findUnique({ where: { id: 11 } }))?.activo).toBe(false);

    const mov = await prisma.movimientoInventario.findUnique({ where: { id: 1 } });
    expect(mov).toMatchObject({ distribuidorId: 2, factura: 'F-1', usuarioId: 4, cantidad: 10, ventaId: null });
    expect(Number(mov?.total)).toBe(4000);
  });

  it('los nuevos registros continúan después de los ids importados', async () => {
    await importarPostgres(origenFalso(filasBase()), prisma);
    const nuevo = await prisma.producto.create({ data: { nombre: 'Nuevo', categoriaId: 3 } });
    expect(nuevo.id).toBe(12);
  });

  it('reporta los productos cuyo stock guardado no coincide con sus movimientos', async () => {
    const r = await importarPostgres(origenFalso(filasBase()), prisma);

    expect(r.diferencias).toEqual([{ productoId: 11, nombre: 'Shampoo', stockGuardado: 5, segunMovimientos: 3 }]);
    // Por defecto conserva el stock guardado
    expect((await prisma.inventarioActual.findUnique({ where: { productoId: 11 } }))?.cantidadActual).toBe(5);
  });

  it('con usarStockDeMovimientos corrige el stock según los movimientos', async () => {
    await importarPostgres(origenFalso(filasBase()), prisma, { usarStockDeMovimientos: true });
    expect((await prisma.inventarioActual.findUnique({ where: { productoId: 11 } }))?.cantidadActual).toBe(3);
    expect((await prisma.inventarioActual.findUnique({ where: { productoId: 10 } }))?.cantidadActual).toBe(7);
  });

  it('se niega a importar sobre una base que ya tiene datos', async () => {
    await importarPostgres(origenFalso(filasBase()), prisma);
    await expect(importarPostgres(origenFalso(filasBase()), prisma)).rejects.toThrow(/ya tiene datos/);
  });
});
