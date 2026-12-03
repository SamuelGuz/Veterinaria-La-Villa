import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * Crea una carpeta temporal con espacios y acentos (como un usuario de Windows
 * "José Pérez") y devuelve la URL de SQLite para una base nueva dentro de ella.
 */
export function createTempDb(): { dir: string; file: string; url: string } {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv prueba ñ '));
  const file = path.join(base, 'veterinaria.db');
  return { dir: base, file, url: toSqliteUrl(file) };
}

export function toSqliteUrl(file: string): string {
  return `file:${file.replace(/\\/g, '/')}`;
}

export const MIGRATIONS_DIR = path.resolve(__dirname, '../../prisma/migrations');
