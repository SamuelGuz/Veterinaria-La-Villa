import { test, expect } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { applyMigrations } from '../../backend/src/db/migrator';
import { validarRespaldo, reemplazarBase } from '../src/restauracion';

const MIGRACIONES = path.resolve(__dirname, '../../backend/prisma/migrations');
const carpeta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vlv restaurar ñ '));
const url = (archivo: string) => `file:${archivo.replace(/\\/g, '/')}`;
const cliente = (archivo: string) => new PrismaClient({ datasources: { db: { url: url(archivo) } } });

async function baseValida(archivo: string): Promise<void> {
  const p = cliente(archivo);
  await applyMigrations(p, MIGRACIONES);
  await p.$disconnect();
}

test('acepta un respaldo hecho por la app', async () => {
  const archivo = path.join(carpeta(), 'respaldo.db');
  await baseValida(archivo);
  expect(await validarRespaldo(archivo, MIGRACIONES, cliente, applyMigrations)).toBeNull();
  // no modifica el archivo elegido
  expect(fs.existsSync(archivo)).toBe(true);
});

test('rechaza un archivo que no es SQLite', async () => {
  const archivo = path.join(carpeta(), 'texto.db');
  fs.writeFileSync(archivo, 'hola');
  expect(await validarRespaldo(archivo, MIGRACIONES, cliente, applyMigrations)).toMatch(/no es un respaldo válido/);
});

test('rechaza una base SQLite que no es de esta app (sin registro de migraciones)', async () => {
  const archivo = path.join(carpeta(), 'otra.db');
  const p = cliente(archivo);
  await p.$executeRawUnsafe('CREATE TABLE "users" ("id" INTEGER PRIMARY KEY)');
  await p.$executeRawUnsafe('CREATE TABLE "productos" ("id" INTEGER PRIMARY KEY)');
  await p.$executeRawUnsafe('CREATE TABLE "movimientos_inventario" ("id" INTEGER PRIMARY KEY)');
  await p.$disconnect();
  expect(await validarRespaldo(archivo, MIGRACIONES, cliente, applyMigrations)).toMatch(/no contiene datos de Veterinaria La Villa/);
});

test('rechaza un respaldo que no se puede actualizar a esta versión', async () => {
  const archivo = path.join(carpeta(), 'roto.db');
  await baseValida(archivo);
  const migraciones = path.join(carpeta(), 'migraciones');
  fs.cpSync(MIGRACIONES, migraciones, { recursive: true });
  fs.mkdirSync(path.join(migraciones, '29991231000000_rota'));
  fs.writeFileSync(path.join(migraciones, '29991231000000_rota', 'migration.sql'), 'ALTER TABLE "no_existe" ADD COLUMN "x" TEXT;');
  expect(await validarRespaldo(archivo, migraciones, cliente, applyMigrations)).toMatch(/no se puede usar con esta versión/);
});

test('reemplazarBase copia el respaldo y borra los archivos -wal/-shm viejos', async () => {
  const dir = carpeta();
  const db = path.join(dir, 'veterinaria.db');
  fs.writeFileSync(db, 'VIEJA');
  fs.writeFileSync(`${db}-wal`, 'wal viejo');
  fs.writeFileSync(`${db}-shm`, 'shm viejo');
  const respaldo = path.join(dir, 'respaldo.db');
  fs.writeFileSync(respaldo, 'NUEVA');

  await reemplazarBase(respaldo, db);

  expect(fs.readFileSync(db, 'utf8')).toBe('NUEVA');
  expect(fs.existsSync(`${db}-wal`)).toBe(false);
  expect(fs.existsSync(`${db}-shm`)).toBe(false);
  expect(fs.existsSync(`${db}.nuevo`)).toBe(false);
  expect(fs.readFileSync(respaldo, 'utf8')).toBe('NUEVA');
});
