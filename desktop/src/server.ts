// Punto de entrada del backend dentro de la app de escritorio.
// Se carga DESPUÉS de fijar las variables de entorno (DATABASE_URL, JWT_SECRET),
// porque la configuración del backend las lee al importarse.
export { startServer } from '../../backend/src/app';
export { applyMigrations } from '../../backend/src/db/migrator';
export { prisma } from '../../backend/src/config/database';
