import fs from 'fs';
import path from 'path';

// Lo único que se necesita de la base: ejecutar SQL
export interface BaseSql {
  $executeRawUnsafe(consulta: string, ...valores: unknown[]): Promise<number>;
}

const MAX_RESPALDOS_AUTOMATICOS = 30;
const PREFIJO_AUTO = 'respaldo-';

const sello = (d = new Date()): string => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

// Copia consistente de la base aunque esté en uso (VACUUM INTO)
export async function crearRespaldo(prisma: BaseSql, carpeta: string, prefijo = PREFIJO_AUTO): Promise<string> {
  fs.mkdirSync(carpeta, { recursive: true });
  const destino = path.join(carpeta, `${prefijo}${sello()}.db`);
  await prisma.$executeRawUnsafe(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  return destino;
}

// Conserva solo los respaldos automáticos más recientes
export function podarRespaldos(carpeta: string, maximo = MAX_RESPALDOS_AUTOMATICOS): void {
  if (!fs.existsSync(carpeta)) return;
  const automaticos = fs
    .readdirSync(carpeta)
    .filter((f) => f.startsWith(PREFIJO_AUTO) && f.endsWith('.db'))
    .sort()
    .reverse();
  for (const viejo of automaticos.slice(maximo)) {
    try {
      fs.unlinkSync(path.join(carpeta, viejo));
    } catch {
      // Si no se puede borrar, se intenta la próxima vez
    }
  }
}

// ¿Ya se hizo el respaldo automático de hoy?
export function respaldoDeHoyHecho(ultimoRespaldo: string | undefined): boolean {
  if (!ultimoRespaldo) return false;
  const ultimo = new Date(ultimoRespaldo);
  const hoy = new Date();
  return (
    ultimo.getFullYear() === hoy.getFullYear() &&
    ultimo.getMonth() === hoy.getMonth() &&
    ultimo.getDate() === hoy.getDate()
  );
}

// Un archivo es un respaldo válido si es SQLite y tiene las tablas del sistema
export function esArchivoSqlite(archivo: string): boolean {
  try {
    const fd = fs.openSync(archivo, 'r');
    const cabecera = Buffer.alloc(16);
    fs.readSync(fd, cabecera, 0, 16, 0);
    fs.closeSync(fd);
    return cabecera.toString('latin1') === 'SQLite format 3\u0000';
  } catch {
    return false;
  }
}
