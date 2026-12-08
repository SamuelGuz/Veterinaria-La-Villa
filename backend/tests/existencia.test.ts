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
  const u = await crearUsuario('USER');
  auth = u.auth;
  usuarioId = u.user.id;
  categoriaId = (await crearCategoria()).id;
});

const ajustar = (id: number, body: object) =>
  request(app).post(`/api/productos/${id}/existencia`).set('Authorization', auth).send(body);

describe('POST /api/productos/:id/existencia (fijar la existencia real)', () => {
  it('baja la existencia a lo que hay en el anaquel y registra el ajuste con su motivo', async () => {
    const p = await crearProducto({ nombre: 'Shampoo', categoriaId, precioCompra: 11000, stock: 10 });

    const res = await ajustar(p.id, { cantidad: 7, motivo: 'DANO_VENCIDO', nota: 'Tres botellas rotas' });

    expect(res.status).toBe(200);
    expect(res.body.data.stockActual).toBe(7);
    expect(await stockDe(p.id)).toBe(7);
    const [mov] = await prisma.movimientoInventario.findMany();
    expect(mov).toMatchObject({ tipoMovimiento: 'AJUSTE', cantidad: -3, usuarioId });
    expect(mov.notas).toContain('Dañado o vencido');
    expect(mov.notas).toContain('10 → 7');
    expect(mov.notas).toContain('Tres botellas rotas');
  });

  it('sube la existencia (por ejemplo, después de un conteo)', async () => {
    const p = await crearProducto({ nombre: 'Lata', categoriaId, stock: 5 });

    const res = await ajustar(p.id, { cantidad: 12, motivo: 'CONTEO' });

    expect(res.status).toBe(200);
    expect(await stockDe(p.id)).toBe(12);
    const [mov] = await prisma.movimientoInventario.findMany();
    expect(mov.cantidad).toBe(7);
    expect(mov.notas).toContain('Conteo físico');
  });

  it('acepta dejarla en cero', async () => {
    const p = await crearProducto({ nombre: 'Collar', categoriaId, stock: 4 });
    expect((await ajustar(p.id, { cantidad: 0 })).status).toBe(200);
    expect(await stockDe(p.id)).toBe(0);
  });

  it('si la existencia es la misma no registra nada', async () => {
    const p = await crearProducto({ nombre: 'Lata', categoriaId, stock: 5 });

    const res = await ajustar(p.id, { cantidad: 5 });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('ya es 5');
    expect(await prisma.movimientoInventario.count()).toBe(0);
  });

  it('a granel acepta decimales; por unidad no', async () => {
    const granel = await crearProducto({ nombre: 'Concentrado granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', stock: 20 });
    const unidad = await crearProducto({ nombre: 'Lata', categoriaId, stock: 5 });

    expect((await ajustar(granel.id, { cantidad: 12.5 })).status).toBe(200);
    expect(await stockDe(granel.id)).toBe(12.5);
    expect((await ajustar(unidad.id, { cantidad: 2.5 })).status).toBe(400);
    expect(await stockDe(unidad.id)).toBe(5);
  });

  it('rechaza cantidades negativas y productos que no existen', async () => {
    const p = await crearProducto({ nombre: 'Lata', categoriaId, stock: 5 });
    expect((await ajustar(p.id, { cantidad: -1 })).status).toBe(400);
    expect((await ajustar(999, { cantidad: 3 })).status).toBe(404);
  });
});
