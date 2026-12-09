import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { app } from 'electron';

export interface Rutas {
  dataDir: string;
  dbFile: string;
  configFile: string;
  backupsDir: string;
  frontendDir: string;
  migrationsDir: string;
  /** Manual de uso (páginas y videos). VLV_MANUAL_DIR permite usar otro en pruebas. */
  manualDir: string;
}

// Dónde vive cada cosa. VLV_DATA_DIR / VLV_BACKUPS_DIR permiten aislar pruebas.
export function obtenerRutas(): Rutas {
  const dataDir = process.env.VLV_DATA_DIR || app.getPath('userData');
  const backupsDir =
    process.env.VLV_BACKUPS_DIR || path.join(app.getPath('documents'), 'Veterinaria La Villa', 'Respaldos');
  const recursos = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', '..');

  return {
    dataDir,
    dbFile: path.join(dataDir, 'veterinaria.db'),
    configFile: path.join(dataDir, 'config.json'),
    backupsDir,
    frontendDir: app.isPackaged ? path.join(recursos, 'frontend') : path.join(recursos, 'frontend', 'dist'),
    migrationsDir: app.isPackaged ? path.join(recursos, 'migrations') : path.join(recursos, 'backend', 'prisma', 'migrations'),
    manualDir:
      process.env.VLV_MANUAL_DIR ||
      (app.isPackaged ? path.join(recursos, 'manual') : path.join(recursos, 'desktop', 'manual', 'salida', 'sitio')),
  };
}

export interface ConfigLocal {
  jwtSecret: string;
  ultimaVersion?: string;
  ultimoRespaldo?: string;
}

// config.json local: secreto de sesión (generado una vez por instalación) y estado
export function leerConfigLocal(configFile: string): ConfigLocal {
  let datos: Partial<ConfigLocal> = {};
  try {
    datos = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  } catch {
    datos = {};
  }
  if (!datos.jwtSecret) {
    datos.jwtSecret = crypto.randomBytes(48).toString('base64url');
    guardarConfigLocal(configFile, datos as ConfigLocal);
  }
  return datos as ConfigLocal;
}

export function guardarConfigLocal(configFile: string, datos: ConfigLocal): void {
  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify(datos, null, 2), 'utf8');
}

export const urlSqlite = (dbFile: string): string =>
  `file:${dbFile.replace(/\\/g, '/')}?connection_limit=1&socket_timeout=20`;
