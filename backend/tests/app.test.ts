import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { createApp } from '../src/app';

let frontendDir: string;

beforeAll(() => {
  frontendDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv frontend '));
  fs.writeFileSync(path.join(frontendDir, 'index.html'), '<!doctype html><title>Caja</title>');
  fs.mkdirSync(path.join(frontendDir, 'assets'));
  fs.writeFileSync(path.join(frontendDir, 'assets', 'app.js'), 'console.log(1)');
});

describe('createApp en modo escritorio', () => {
  it('sirve el frontend en la raíz', async () => {
    const app = createApp({ desktop: true, frontendDir });
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Caja</title>');
  });

  it('devuelve index.html para rutas del frontend (SPA)', async () => {
    const app = createApp({ desktop: true, frontendDir });
    const res = await request(app).get('/caja');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Caja</title>');
  });

  it('sirve archivos estáticos', async () => {
    const app = createApp({ desktop: true, frontendDir });
    const res = await request(app).get('/assets/app.js');
    expect(res.status).toBe(200);
    expect(res.text).toBe('console.log(1)');
  });

  it('la API sigue respondiendo JSON y las rutas API inexistentes dan 404 JSON', async () => {
    const app = createApp({ desktop: true, frontendDir });
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);

    const missing = await request(app).get('/api/no-existe');
    expect(missing.status).toBe(404);
    expect(missing.body.success).toBe(false);
  });

  it('sirve el manual de uso en /manual, con videos que se pueden adelantar', async () => {
    const manualDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv manual '));
    fs.writeFileSync(path.join(manualDir, 'index.html'), '<!doctype html><title>Manual de uso</title>');
    fs.mkdirSync(path.join(manualDir, 'videos'));
    fs.writeFileSync(path.join(manualDir, 'videos', 'cap.mp4'), Buffer.alloc(1000, 7));
    const app = createApp({ desktop: true, frontendDir, manualDir });

    const indice = await request(app).get('/manual/');
    expect(indice.status).toBe(200);
    expect(indice.text).toContain('<title>Manual de uso</title>');

    const trozo = await request(app).get('/manual/videos/cap.mp4').set('Range', 'bytes=0-99');
    expect(trozo.status).toBe(206);
    expect(trozo.headers['content-length']).toBe('100');
  });

  it('si el manual no está, /manual da 404 (no la pantalla de la caja)', async () => {
    const app = createApp({ desktop: true, frontendDir, manualDir: path.join(os.tmpdir(), 'vlv-no-existe-manual') });
    const res = await request(app).get('/manual/index.html');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('<title>Caja</title>');
    // La pantalla /ayuda de la app sigue siendo parte del frontend
    const ayuda = await request(app).get('/ayuda');
    expect(ayuda.text).toContain('<title>Caja</title>');
  });

  it('no monta las rutas del bot de WhatsApp', async () => {
    const app = createApp({ desktop: true, frontendDir });
    const webhook = await request(app).post('/webhook/whatsapp').send({});
    expect(webhook.status).toBe(404);
    const numeros = await request(app).get('/api/numeros-autorizados');
    expect(numeros.status).toBe(404);
  });
});

describe('createApp en modo servidor', () => {
  it('mantiene la respuesta JSON en la raíz', async () => {
    const app = createApp();
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('API Veterinaria La Villa');
  });
});
