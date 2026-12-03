import fs from 'fs';
import os from 'os';
import path from 'path';
import { esArchivoSqlite } from './respaldos';

interface BaseConsultable {
  $queryRawUnsafe<T = unknown>(consulta: string, ...valores: unknown[]): Promise<T>;
  $disconnect(): Promise<void>;
}

type CrearCliente<C> = (archivo: string) => C;
type AplicarMigraciones<C> = (cliente: C, carpeta: string) => Promise<string[]>;

/**
 * Revisa un respaldo antes de restaurarlo. Devuelve null si sirve, o el motivo si no.
 * Trabaja sobre una copia temporal: el archivo elegido nunca se modifica.
 */
export async function validarRespaldo<C extends BaseConsultable>(
  archivo: string,
  migrationsDir: string,
  crearCliente: CrearCliente<C>,
  aplicarMigraciones: AplicarMigraciones<C>
): Promise<string | null> {
  if (!esArchivoSqlite(archivo)) return 'El archivo elegido no es un respaldo válido.';

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vlv-validar-'));
  const copia = path.join(dir, 'respaldo.db');
  fs.copyFileSync(archivo, copia);
  const cliente = crearCliente(copia);
  try {
    const tablas = await cliente.$queryRawUnsafe<{ name: string }[]>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('productos','movimientos_inventario','users','_app_migrations')"
    );
    if (tablas.length < 4) return 'El archivo no contiene datos de Veterinaria La Villa.';

    const integridad = await cliente.$queryRawUnsafe<{ integrity_check: string }[]>('PRAGMA integrity_check');
    if (integridad[0]?.integrity_check !== 'ok') return 'El respaldo está dañado y no se puede usar.';

    try {
      await aplicarMigraciones(cliente, migrationsDir);
    } catch {
      return 'El respaldo no se puede usar con esta versión del programa.';
    }
    return null;
  } catch {
    return 'No se pudo leer el respaldo elegido.';
  } finally {
    await cliente.$disconnect().catch(() => undefined);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Pone el respaldo en lugar de la base actual: copia a un archivo temporal junto a la base
 * y luego lo renombra (así nunca queda una base a medio copiar).
 */
export async function reemplazarBase(respaldo: string, dbFile: string): Promise<void> {
  const temporal = `${dbFile}.nuevo`;
  fs.copyFileSync(respaldo, temporal);
  for (const extra of ['-wal', '-shm', '-journal']) {
    fs.rmSync(`${dbFile}${extra}`, { force: true });
  }
  fs.renameSync(temporal, dbFile);
}
