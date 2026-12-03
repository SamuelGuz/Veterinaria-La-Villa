import { test, expect } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { crearRespaldo, podarRespaldos, respaldoDeHoyHecho, esArchivoSqlite } from '../src/respaldos';

const carpetaTemporal = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vlv respaldos ñ '));

test('respaldoDeHoyHecho: solo si el último respaldo fue hoy', () => {
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  expect(respaldoDeHoyHecho(undefined)).toBe(false);
  expect(respaldoDeHoyHecho(ayer.toISOString())).toBe(false);
  expect(respaldoDeHoyHecho(new Date().toISOString())).toBe(true);
});

test('podarRespaldos conserva los 30 automáticos más recientes y no toca los manuales', () => {
  const dir = carpetaTemporal();
  for (let i = 1; i <= 33; i++) {
    fs.writeFileSync(path.join(dir, `respaldo-2026-11-${String(i).padStart(2, '0')}_090000.db`), 'x');
  }
  fs.writeFileSync(path.join(dir, 'manual-2025-01-01_000000.db'), 'x');
  fs.writeFileSync(path.join(dir, 'antes-de-restaurar-2025-01-01_000000.db'), 'x');

  podarRespaldos(dir);

  const quedan = fs.readdirSync(dir).sort();
  expect(quedan.filter((f) => f.startsWith('respaldo-'))).toHaveLength(30);
  expect(quedan).not.toContain('respaldo-2026-11-01_090000.db');
  expect(quedan).not.toContain('respaldo-2026-11-03_090000.db');
  expect(quedan).toContain('respaldo-2026-11-04_090000.db');
  expect(quedan).toContain('manual-2025-01-01_000000.db');
  expect(quedan).toContain('antes-de-restaurar-2025-01-01_000000.db');
});

test('podarRespaldos no falla si la carpeta no existe', () => {
  expect(() => podarRespaldos(path.join(os.tmpdir(), 'no-existe-vlv-123'))).not.toThrow();
});

test('esArchivoSqlite reconoce la cabecera de SQLite', () => {
  const dir = carpetaTemporal();
  const sqlite = path.join(dir, 'ok.db');
  fs.writeFileSync(sqlite, Buffer.concat([Buffer.from('SQLite format 3\u0000', 'latin1'), Buffer.alloc(100)]));
  const texto = path.join(dir, 'malo.db');
  fs.writeFileSync(texto, 'esto no es una base de datos');

  expect(esArchivoSqlite(sqlite)).toBe(true);
  expect(esArchivoSqlite(texto)).toBe(false);
  expect(esArchivoSqlite(path.join(dir, 'no-existe.db'))).toBe(false);
});

test('crearRespaldo ejecuta VACUUM INTO con la ruta escapada y crea la carpeta', async () => {
  const dir = path.join(carpetaTemporal(), "Respaldos de O'Brien");
  const consultas: string[] = [];
  const base = { $executeRawUnsafe: async (sql: string) => { consultas.push(sql); return 0; } };

  const archivo = await crearRespaldo(base, dir, 'manual-');

  expect(fs.existsSync(dir)).toBe(true);
  expect(path.basename(archivo)).toMatch(/^manual-\d{4}-\d{2}-\d{2}_\d{6}\.db$/);
  expect(consultas).toEqual([`VACUUM INTO '${archivo.replace(/'/g, "''")}'`]);
});
