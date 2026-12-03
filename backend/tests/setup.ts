// Cada archivo de prueba corre en su propio proceso con una base SQLite nueva.
import { PrismaClient } from '@prisma/client';
import { applyMigrations } from '../src/db/migrator';
import { createTempDb, MIGRATIONS_DIR } from './helpers/tempDb';

const db = createTempDb();
process.env.DATABASE_URL = db.url;
process.env.JWT_SECRET = 'secreto_de_pruebas';
process.env.NODE_ENV = 'test';

const setupClient = new PrismaClient({ datasources: { db: { url: db.url } } });
await applyMigrations(setupClient, MIGRATIONS_DIR);
await setupClient.$disconnect();
