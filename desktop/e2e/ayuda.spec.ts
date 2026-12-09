import { test, expect, ElectronApplication, Page } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { abrirApp, api, nuevoEntorno } from './helpers';

// El manual de uso (páginas y videos) viene con la app y se abre desde el menú
const entorno = nuevoEntorno();
const manualDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv manual ñ '));
let app: ElectronApplication;
let page: Page;

test.describe.serial('Ayuda: el manual de uso dentro de la app', () => {
  test.beforeAll(async () => {
    fs.writeFileSync(path.join(manualDir, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Manual</title><h1>Manual de uso de prueba</h1>');
    ({ app, page } = await abrirApp(entorno, { VLV_MANUAL_DIR: manualDir }));
    const setup = await api(page, 'POST', '/auth/setup', { nombre: 'Cajera', email: 'caja@lavilla.local', password: 'gatos123' });
    await page.evaluate((token) => localStorage.setItem('token', token), setup.body.data.token);
    await page.reload();
    await expect(page.getByTestId('pagina-caja')).toBeVisible();
  });

  test.afterAll(async () => {
    await app?.close();
  });

  test('el menú tiene "Ayuda" y ahí se ve el manual', async () => {
    await page.getByRole('link', { name: 'Ayuda' }).click();
    await expect(page.getByTestId('pagina-ayuda')).toBeVisible();
    await expect(page.frameLocator('[data-testid="manual-marco"]').getByRole('heading', { name: 'Manual de uso de prueba' })).toBeVisible();
  });

  test('si el manual no está en la computadora, lo dice con palabras sencillas', async () => {
    fs.rmSync(path.join(manualDir, 'index.html'));
    await page.reload();
    await expect(page.getByTestId('pagina-ayuda')).toContainText('El manual no está instalado en esta computadora');
    await expect(page.getByTestId('manual-marco')).toHaveCount(0);
  });
});
