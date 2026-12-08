import fs from 'fs';
import path from 'path';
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

  it('empaques: lo marcado "a granel" con unidad "unidades" y existencia entera pasa a venderse por unidad', async () => {
    const db = createTempDb();
    prisma = new PrismaClient({ datasources: { db: { url: db.url } } });

    // Base como estaba antes de la migración de empaques
    const anteriores = path.join(db.dir, 'migraciones-anteriores');
    for (const nombre of fs.readdirSync(MIGRATIONS_DIR)) {
      if (nombre.endsWith('_empaques')) continue;
      fs.cpSync(path.join(MIGRATIONS_DIR, nombre), path.join(anteriores, nombre), { recursive: true });
    }
    await applyMigrations(prisma, anteriores);

    await prisma.$executeRawUnsafe(`INSERT INTO "categorias" ("id", "nombre", "updated_at") VALUES (1, 'Varios', CURRENT_TIMESTAMP)`);
    const productos: [number, string, string | null, number][] = [
      [1, 'Avicur', 'unidades', 50],
      [2, 'Concentrado', 'kg', 12.5],
      [3, 'Raro', 'unidades', 3.5],
      [4, 'Chunky Libra', 'gramo', 99490],
      [5, 'Sin unidad', null, 7],
    ];
    for (const [id, nombre, unidad, stock] of productos) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "productos" ("id", "nombre", "categoria_id", "unidad_medida", "venta_granel", "updated_at") VALUES (?, ?, 1, ?, 1, CURRENT_TIMESTAMP)`,
        id,
        nombre,
        unidad
      );
      await prisma.$executeRawUnsafe(`INSERT INTO "inventario_actual" ("producto_id", "cantidad_actual") VALUES (?, ?)`, id, stock);
    }

    expect(await applyMigrations(prisma, MIGRATIONS_DIR)).toEqual([expect.stringMatching(/_empaques$/)]);

    const filas = await prisma.$queryRawUnsafe<{ nombre: string; granel: number; empaque: string | null; por: number }[]>(
      `SELECT "nombre", CAST("venta_granel" AS INTEGER) AS "granel", "empaque", "unidades_por_empaque" AS "por" FROM "productos" ORDER BY "id"`
    );
    expect(filas.map((p) => [p.nombre, Number(p.granel)])).toEqual([
      ['Avicur', 0],
      ['Concentrado', 1],
      ['Raro', 1],
      ['Chunky Libra', 1],
      ['Sin unidad', 0],
    ]);
    expect(filas.every((p) => p.empaque === null && Number(p.por) === 1)).toBe(true);
  });
});
