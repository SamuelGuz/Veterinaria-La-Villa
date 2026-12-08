import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb, crearUsuario, prisma } from './helpers/api';

const app = createApp({ desktop: true });
let admin: string;
let cajero: string;

beforeEach(async () => {
  await resetDb();
  admin = (await crearUsuario('ADMIN')).auth;
  cajero = (await crearUsuario('USER')).auth;
});

const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

describe('configuración del ticket', () => {
  it('devuelve valores por defecto la primera vez', async () => {
    const res = await request(app).get('/api/configuracion').set('Authorization', cajero);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      nombreNegocio: 'Agroveterinaria La Villa',
      nit: '37548617-1',
      direccion: 'CL 4 #5-32 Cincelada - Coromoro',
      telefono: '315 323 0412',
      mensajePie: 'Salud y bienestar animal',
      mostrarLogo: true,
      tamanoLetra: 'GRANDE',
      impresora: null,
      impresionSilenciosa: true,
      copias: 1,
    });
  });

  it('el administrador guarda los datos del negocio y quedan en una sola fila', async () => {
    const res = await request(app)
      .put('/api/configuracion')
      .set('Authorization', admin)
      .send({
        nombreNegocio: 'Veterinaria La Villa',
        direccion: 'Calle Hidalgo 12, Centro',
        telefono: '55 1234 5678',
        mensajePie: 'Vuelva pronto',
        logo: LOGO,
        tamanoLetra: 'EXTRA',
        impresora: 'POS-80C',
        impresionSilenciosa: false,
        copias: 2,
      });

    expect(res.status).toBe(200);
    const get = await request(app).get('/api/configuracion').set('Authorization', cajero);
    expect(get.body.data).toMatchObject({
      direccion: 'Calle Hidalgo 12, Centro',
      telefono: '55 1234 5678',
      logo: LOGO,
      tamanoLetra: 'EXTRA',
      impresora: 'POS-80C',
      impresionSilenciosa: false,
      copias: 2,
    });
    expect(await prisma.configuracionNegocio.count()).toBe(1);
  });

  it('se puede quitar el logo personalizado', async () => {
    await request(app).put('/api/configuracion').set('Authorization', admin).send({ logo: LOGO });
    const res = await request(app).put('/api/configuracion').set('Authorization', admin).send({ logo: null });
    expect(res.body.data.logo).toBeNull();
  });

  it('un cajero no puede cambiar la configuración', async () => {
    const res = await request(app).put('/api/configuracion').set('Authorization', cajero).send({ copias: 2 });
    expect(res.status).toBe(403);
  });

  it('rechaza valores inválidos', async () => {
    const logoMalo = await request(app).put('/api/configuracion').set('Authorization', admin).send({ logo: 'http://x/logo.png' });
    expect(logoMalo.status).toBe(400);
    const copias = await request(app).put('/api/configuracion').set('Authorization', admin).send({ copias: 9 });
    expect(copias.status).toBe(400);
    const letra = await request(app).put('/api/configuracion').set('Authorization', admin).send({ tamanoLetra: 'GIGANTE' });
    expect(letra.status).toBe(400);
  });
});

describe('datos fiscales de Colombia', () => {
  it('guarda el NIT del negocio', async () => {
    const res = await request(app).put('/api/configuracion').set('Authorization', admin).send({ nit: '900.123.456-7' });
    expect(res.status).toBe(200);
    expect(res.body.data.nit).toBe('900.123.456-7');
    expect(res.body.data).not.toHaveProperty('rfc');
  });
});
