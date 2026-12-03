import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb, crearUsuario, crearCategoria, crearProducto } from './helpers/api';

const app = createApp({ desktop: true });
let auth: string;
let categoriaId: number;

beforeEach(async () => {
  await resetDb();
  auth = (await crearUsuario()).auth;
  categoriaId = (await crearCategoria()).id;
});

describe('productos con código de barras', () => {
  it('crea un producto con código de barras (sin espacios) y venta a granel', async () => {
    const res = await request(app)
      .post('/api/productos')
      .set('Authorization', auth)
      .send({
        nombre: 'Croqueta Adulto Granel',
        categoriaId,
        codigoBarras: '  7501234567890 ',
        ventaGranel: true,
        unidadMedida: 'kg',
        precioVenta: 60,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.codigoBarras).toBe('7501234567890');
    expect(res.body.data.ventaGranel).toBe(true);
    expect(res.body.data.unidadMedida).toBe('kg');
  });

  it('busca un producto por código y devuelve su stock', async () => {
    const p = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, codigoBarras: '111', precioVenta: 85, stock: 7 });

    const res = await request(app).get('/api/productos/codigo/111').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(p.id);
    expect(res.body.data.stockActual).toBe(7);
  });

  it('responde 404 si el código no está registrado', async () => {
    const res = await request(app).get('/api/productos/codigo/999').set('Authorization', auth);
    expect(res.status).toBe(404);
  });

  it('rechaza con 409 un código ya asignado a otro producto al crear', async () => {
    await crearProducto({ nombre: 'Shampoo Perro', categoriaId, codigoBarras: '111' });

    const res = await request(app)
      .post('/api/productos')
      .set('Authorization', auth)
      .send({ nombre: 'Otro producto', categoriaId, codigoBarras: '111' });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('Shampoo Perro');
  });

  it('rechaza con 409 un código ya asignado a otro producto al editar', async () => {
    await crearProducto({ nombre: 'Shampoo Perro', categoriaId, codigoBarras: '111' });
    const otro = await crearProducto({ nombre: 'Collar', categoriaId });

    const res = await request(app)
      .put(`/api/productos/${otro.id}`)
      .set('Authorization', auth)
      .send({ codigoBarras: '111' });

    expect(res.status).toBe(409);
  });

  it('un código vacío se guarda como "sin código"', async () => {
    const p = await crearProducto({ nombre: 'Collar', categoriaId, codigoBarras: '222' });

    const res = await request(app)
      .put(`/api/productos/${p.id}`)
      .set('Authorization', auth)
      .send({ codigoBarras: '' });

    expect(res.status).toBe(200);
    expect(res.body.data.codigoBarras).toBeNull();
  });

  it('la búsqueda general también encuentra por código de barras', async () => {
    await crearProducto({ nombre: 'Shampoo Perro', categoriaId, codigoBarras: '7509876' });
    await crearProducto({ nombre: 'Collar', categoriaId });

    const res = await request(app)
      .get('/api/productos')
      .query({ search: '7509876' })
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.data.map((p: { nombre: string }) => p.nombre)).toEqual(['Shampoo Perro']);
  });
});

describe('eliminar producto libera su código de barras', () => {
  it('el código de un producto eliminado se puede usar en otro', async () => {
    const viejo = await crearProducto({ nombre: 'Con error de dedo', categoriaId, codigoBarras: '7501112223334' });
    expect((await request(app).delete(`/api/productos/${viejo.id}`).set('Authorization', auth)).status).toBe(200);

    expect((await request(app).get('/api/productos/codigo/7501112223334').set('Authorization', auth)).status).toBe(404);
    const nuevo = await request(app)
      .post('/api/productos')
      .set('Authorization', auth)
      .send({ nombre: 'Nombre correcto', categoriaId, codigoBarras: '7501112223334' });
    expect(nuevo.status).toBe(201);
  });
});
