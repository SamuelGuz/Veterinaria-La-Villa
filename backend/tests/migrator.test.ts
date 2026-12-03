import { describe, it, expect, afterEach } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { applyMigrations, splitSqlStatements } from '../src/db/migrator';
import { createTempDb, MIGRATIONS_DIR } from './helpers/tempDb';

describe('splitSqlStatements', () => {
  it('separa sentencias, ignora comentarios y líneas vacías', () => {
    const sql = [
      '-- CreateTable',
      'CREATE TABLE "a" (',
      '    "id" INTEGER NOT NULL PRIMARY KEY',
      ');',
      '',
      '-- CreateIndex',
      'CREATE UNIQUE INDEX "a_id_key" ON "a"("id");',
      '',
    ].join('\r\n');

    expect(splitSqlStatements(sql)).toEqual([
      'CREATE TABLE "a" (\r\n    "id" INTEGER NOT NULL PRIMARY KEY\r\n)',
      'CREATE UNIQUE INDEX "a_id_key" ON "a"("id")',
    ]);
  });
});

describe('applyMigrations', () => {
  let prisma: PrismaClient | undefined;

  afterEach(async () => {
    await prisma?.$disconnect();
  });

  it('crea todas las tablas en una base vacía (ruta con espacios y ñ)', async () => {
    const db = createTempDb();
    prisma = new PrismaClient({ datasources: { db: { url: db.url } } });

    const applied = await applyMigrations(prisma, MIGRATIONS_DIR);

    expect(applied.length).toBeGreaterThan(0);
    const tables = await prisma.$queryRawUnsafe<{ name: string }[]>(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    );
    const names = tables.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'users',
        'productos',
        'ventas',
        'movimientos_inventario',
        'inventario_actual',
        'configuracion_negocio',
        '_app_migrations',
      ])
    );
    // La base es usable con el cliente de Prisma
    expect(await prisma.producto.count()).toBe(0);
  });

  it('es idempotente: la segunda vez no aplica nada', async () => {
    const db = createTempDb();
    prisma = new PrismaClient({ datasources: { db: { url: db.url } } });

    await applyMigrations(prisma, MIGRATIONS_DIR);
    const second = await applyMigrations(prisma, MIGRATIONS_DIR);

    expect(second).toEqual([]);
  });
});
