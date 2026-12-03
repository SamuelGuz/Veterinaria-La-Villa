import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb, prisma } from './helpers/api';

const app = createApp({ desktop: true });

beforeEach(async () => {
  await resetDb();
});

const admin = { nombre: 'Dra. Laura', email: 'Laura@LaVilla.local', password: 'perros123' };

describe('primer arranque: crear administrador', () => {
  it('indica que hace falta configurar cuando no hay usuarios', async () => {
    const res = await request(app).get('/api/auth/setup-status');
    expect(res.status).toBe(200);
    expect(res.body.data.necesitaConfiguracion).toBe(true);
  });

  it('crea el primer usuario como ADMIN y devuelve un token válido', async () => {
    const res = await request(app).post('/api/auth/setup').send(admin);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ nombre: 'Dra. Laura', email: 'laura@lavilla.local', rol: 'ADMIN' });

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.data.token}`);
    expect(me.status).toBe(200);

    const status = await request(app).get('/api/auth/setup-status');
    expect(status.body.data.necesitaConfiguracion).toBe(false);
  });

  it('no permite volver a usarse cuando ya existe un usuario', async () => {
    await request(app).post('/api/auth/setup').send(admin);

    const res = await request(app).post('/api/auth/setup').send({ ...admin, email: 'intruso@x.com' });

    expect(res.status).toBe(409);
    expect(await prisma.user.count()).toBe(1);
  });

  it('valida los datos (contraseña corta)', async () => {
    const res = await request(app).post('/api/auth/setup').send({ ...admin, password: '123' });
    expect(res.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });
});
