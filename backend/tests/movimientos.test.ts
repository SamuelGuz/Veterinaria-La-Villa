import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb, crearUsuario, crearCategoria, crearProducto, stockDe, prisma } from './helpers/api';

const app = createApp({ desktop: true });
let auth: string;
let usuarioId: number;
let categoriaId: number;

beforeEach(async () => {
  await resetDb();
  const u = await crearUsuario();
  auth = u.auth;
  usuarioId = u.user.id;
  categoriaId = (await crearCategoria()).id;
});

const lote = (body: object) => request(app).post('/api/movimientos/lote').set('Authorization', auth).send(body);

describe('POST /api/movimientos/lote (entrada de mercancía)', () => {
  it('registra varias compras con proveedor y factura y suma el stock', async () => {
    const dist = await prisma.distribuidor.create({ data: { nombre: 'Distribuidora Norte' } });
    const shampoo = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, stock: 2 });
    const croqueta = await crearProducto({ nombre: 'Croqueta Granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', stock: 1.25 });

    const res = await lote({
      distribuidorId: dist.id,
      factura: 'F-1001',
      items: [
        { productoId: shampoo.id, cantidad: 12, precioUnitario: 40 },
        { productoId: croqueta.id, cantidad: 20.5, precioUnitario: 35 },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.data.movimientos).toBe(2);
    expect(await stockDe(shampoo.id)).toBe(14);
    expect(await stockDe(croqueta.id)).toBe(21.75);

    const movs = await prisma.movimientoInventario.findMany({ orderBy: { id: 'asc' } });
    expect(movs.map((m) => m.tipoMovimiento)).toEqual(['COMPRA', 'COMPRA']);
    expect(movs.every((m) => m.factura === 'F-1001' && m.distribuidorId === dist.id && m.usuarioId === usuarioId)).toBe(true);
    expect(Number(movs[1].total)).toBe(717.5);
  });

  it('recibe un bulto de 40.000 gramos de un producto que se vende por gramo', async () => {
    const semilla = await crearProducto({ nombre: 'Semilla de pasto', categoriaId, ventaGranel: true, unidadMedida: 'g', stock: 0 });

    const res = await lote({ items: [{ productoId: semilla.id, cantidad: 40000, precioUnitario: 20 }] });

    expect(res.status).toBe(201);
    expect(await stockDe(semilla.id)).toBe(40000);
  });

  it('si un renglón es inválido no registra ninguno', async () => {
    const shampoo = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, stock: 2 });
    const collar = await crearProducto({ nombre: 'Collar', categoriaId, stock: 0 });

    const res = await lote({
      items: [
        { productoId: shampoo.id, cantidad: 5, precioUnitario: 40 },
        { productoId: collar.id, cantidad: 1.5, precioUnitario: 10 },
      ],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Collar');
    expect(await stockDe(shampoo.id)).toBe(2);
    expect(await prisma.movimientoInventario.count()).toBe(0);
  });

  it('responde 404 si el proveedor no existe', async () => {
    const shampoo = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, stock: 2 });

    const res = await lote({ distribuidorId: 999, items: [{ productoId: shampoo.id, cantidad: 1, precioUnitario: 40 }] });

    expect(res.status).toBe(404);
    expect(await stockDe(shampoo.id)).toBe(2);
  });

  it('el mismo producto en dos renglones suma ambas cantidades', async () => {
    const shampoo = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, stock: 0 });

    const res = await lote({
      items: [
        { productoId: shampoo.id, cantidad: 3, precioUnitario: 40 },
        { productoId: shampoo.id, cantidad: 4, precioUnitario: 41 },
      ],
    });

    expect(res.status).toBe(201);
    expect(await stockDe(shampoo.id)).toBe(7);
  });
});

describe('POST /api/movimientos con decimales', () => {
  it('permite un ajuste negativo con decimales en un producto a granel', async () => {
    const croqueta = await crearProducto({ nombre: 'Croqueta Granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', stock: 5 });

    const res = await request(app)
      .post('/api/movimientos')
      .set('Authorization', auth)
      .send({ productoId: croqueta.id, tipoMovimiento: 'AJUSTE', cantidad: -0.75, precioUnitario: 0 });

    expect(res.status).toBe(201);
    expect(await stockDe(croqueta.id)).toBe(4.25);
  });

  it('rechaza decimales en un producto por unidad', async () => {
    const collar = await crearProducto({ nombre: 'Collar', categoriaId, stock: 5 });

    const res = await request(app)
      .post('/api/movimientos')
      .set('Authorization', auth)
      .send({ productoId: collar.id, tipoMovimiento: 'COMPRA', cantidad: 1.5, precioUnitario: 10 });

    expect(res.status).toBe(400);
    expect(await stockDe(collar.id)).toBe(5);
  });
});

describe('entrada con cantidad absurda', () => {
  it('rechaza un código escaneado en el campo de kilos', async () => {
    const croqueta = await crearProducto({ nombre: 'Croqueta Granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', stock: 5 });
    const res = await lote({ items: [{ productoId: croqueta.id, cantidad: 7501234567890, precioUnitario: 35 }] });
    expect(res.status).toBe(400);
    expect(await stockDe(croqueta.id)).toBe(5);
  });
});
