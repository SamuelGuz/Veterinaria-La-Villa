import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb, crearUsuario, crearCategoria } from './helpers/api';

const app = createApp({ desktop: true });
let auth: string;
let categoriaId: number;

beforeEach(async () => {
  await resetDb();
  auth = (await crearUsuario()).auth;
  categoriaId = (await crearCategoria()).id;
});

const crear = (datos: Record<string, unknown>) =>
  request(app).post('/api/productos').set('Authorization', auth).send({ nombre: 'Avicur', categoriaId, ...datos });

describe('productos comprados por empaque', () => {
  it('crea un producto que se vende por unidad y se compra en caja de 50', async () => {
    const res = await crear({ empaque: 'Caja', unidadesPorEmpaque: 50, precioCompra: 20, precioVenta: 500 });

    expect(res.status).toBe(201);
    expect(res.body.data.empaque).toBe('Caja');
    expect(res.body.data.unidadesPorEmpaque).toBe(50);
    expect(res.body.data.ventaGranel).toBe(false);
  });

  it('sin empaque guarda null y 1 unidad por empaque', async () => {
    const res = await crear({ precioVenta: 500 });

    expect(res.status).toBe(201);
    expect(res.body.data.empaque).toBeNull();
    expect(res.body.data.unidadesPorEmpaque).toBe(1);
  });

  it('sin empaque ignora las unidades por empaque enviadas', async () => {
    const res = await crear({ empaque: null, unidadesPorEmpaque: 50 });

    expect(res.status).toBe(201);
    expect(res.body.data.unidadesPorEmpaque).toBe(1);
  });

  it('por kilo acepta un bulto de 22,7 kg', async () => {
    const res = await crear({ nombre: 'Concentrado', ventaGranel: true, unidadMedida: 'kg', empaque: 'Bulto', unidadesPorEmpaque: 22.7 });

    expect(res.status).toBe(201);
    expect(res.body.data.unidadesPorEmpaque).toBe(22.7);
  });

  it('rechaza una caja de 1 o de 2,5 unidades si se vende por unidad', async () => {
    const uno = await crear({ empaque: 'Caja', unidadesPorEmpaque: 1 });
    const decimal = await crear({ empaque: 'Caja', unidadesPorEmpaque: 2.5 });

    expect(uno.status).toBe(400);
    expect(uno.body.message).toContain('caja');
    expect(decimal.status).toBe(400);
  });

  it('un líquido por cc se compra en frasco de 500', async () => {
    const res = await crear({ nombre: 'Ivermectina 1%', ventaGranel: true, unidadMedida: 'cc', empaque: 'Frasco', unidadesPorEmpaque: 500, precioCompra: 120, precioVenta: 300 });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ unidadMedida: 'cc', empaque: 'Frasco', unidadesPorEmpaque: 500 });
  });

  it('rechaza un empaque que no está en la lista', async () => {
    const res = await crear({ empaque: 'Caneca', unidadesPorEmpaque: 10 });
    expect(res.status).toBe(400);
  });

  it('al editar valida contra lo que ya está guardado', async () => {
    const creado = await crear({ empaque: 'Caja', unidadesPorEmpaque: 50 });
    const id = creado.body.data.id;

    const malo = await request(app).put(`/api/productos/${id}`).set('Authorization', auth).send({ unidadesPorEmpaque: 2.5 });
    expect(malo.status).toBe(400);

    const suelto = await request(app).put(`/api/productos/${id}`).set('Authorization', auth).send({ empaque: null });
    expect(suelto.status).toBe(200);
    expect(suelto.body.data.empaque).toBeNull();
    expect(suelto.body.data.unidadesPorEmpaque).toBe(1);
  });

  it('editar otros datos no toca el empaque', async () => {
    const creado = await crear({ empaque: 'Caja', unidadesPorEmpaque: 50 });

    const res = await request(app).put(`/api/productos/${creado.body.data.id}`).set('Authorization', auth).send({ precioVenta: 600 });

    expect(res.status).toBe(200);
    expect(res.body.data.empaque).toBe('Caja');
    expect(res.body.data.unidadesPorEmpaque).toBe(50);
  });
});
