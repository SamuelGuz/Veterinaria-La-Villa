import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

/**
 * Migrador para la app de escritorio: aplica en orden los `migration.sql`
 * generados por Prisma (SQLite) sin necesitar el CLI de Prisma.
 * Registra lo aplicado en la tabla `_app_migrations`.
 */

// Separa un script SQL de Prisma en sentencias individuales.
export function splitSqlStatements(sql: string): string[] {
  // Quitar líneas de comentario conservando los saltos de línea del resto
  const withoutComments = sql
    .split(/(?<=\n)/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('');

  // Prisma termina cada sentencia con ';' al final de la línea
  return withoutComments
    .split(/;[ \t]*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// Aplica las migraciones pendientes. Devuelve los nombres aplicados.
export async function applyMigrations(
  prisma: PrismaClient,
  migrationsDir: string
): Promise<string[]> {
  await prisma.$executeRawUnsafe(
    'CREATE TABLE IF NOT EXISTS "_app_migrations" ("name" TEXT NOT NULL PRIMARY KEY, "applied_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)'
  );

  const rows = await prisma.$queryRawUnsafe<{ name: string }[]>(
    'SELECT "name" FROM "_app_migrations"'
  );
  const done = new Set(rows.map((r) => r.name));

  const pending = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, 'migration.sql')))
    .map((d) => d.name)
    .sort()
    .filter((name) => !done.has(name));

  const applied: string[] = [];
  for (const name of pending) {
    const sql = fs.readFileSync(path.join(migrationsDir, name, 'migration.sql'), 'utf8');
    for (const statement of splitSqlStatements(sql)) {
      if (/^PRAGMA/i.test(statement)) {
        await prisma.$queryRawUnsafe(statement);
      } else {
        await prisma.$executeRawUnsafe(statement);
      }
    }
    await prisma.$executeRawUnsafe('INSERT INTO "_app_migrations" ("name") VALUES (?)', name);
    applied.push(name);
  }
  return applied;
}
