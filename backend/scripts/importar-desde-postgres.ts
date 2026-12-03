/**
 * Pasa los datos de la versión web (PostgreSQL / Neon) a un archivo SQLite
 * que la app de escritorio puede abrir con Configuración → Restaurar un respaldo.
 *
 * Uso (desde la carpeta backend):
 *   npx ts-node scripts/importar-desde-postgres.ts "<URL de PostgreSQL>" [salida.db] [--usar-stock-de-movimientos]
 */
import fs from 'fs';
import path from 'path';
import { Client } from 'pg';
import { PrismaClient } from '@prisma/client';
import { applyMigrations } from '../src/db/migrator';
import { importarPostgres } from '../src/db/importarPostgres';

async function main() {
  const args = process.argv.slice(2);
  const usarStockDeMovimientos = args.includes('--usar-stock-de-movimientos');
  const [urlPostgres, salidaArg] = args.filter((a) => !a.startsWith('--'));
  if (!urlPostgres) {
    console.error('Uso: npx ts-node scripts/importar-desde-postgres.ts "<URL de PostgreSQL>" [salida.db] [--usar-stock-de-movimientos]');
    process.exit(1);
  }

  const salida = path.resolve(salidaArg || 'veterinaria-importada.db');
  if (fs.existsSync(salida)) {
    console.error(`Ya existe ${salida}. Bórralo o elige otro nombre.`);
    process.exit(1);
  }

  const origen = new Client({ connectionString: urlPostgres });
  const destino = new PrismaClient({ datasources: { db: { url: `file:${salida.replace(/\\/g, '/')}` } } });

  try {
    await origen.connect();
    await applyMigrations(destino, path.resolve(__dirname, '../prisma/migrations'));
    const r = await importarPostgres(origen, destino, { usarStockDeMovimientos });

    console.log(`\n✅ Datos copiados a ${salida}\n`);
    console.table(r.conteos);
    if (r.diferencias.length) {
      console.log(
        `\n⚠️  ${r.diferencias.length} producto(s) con stock guardado distinto a lo que suman sus movimientos` +
          (usarStockDeMovimientos ? ' (se usó el de los movimientos):' : ' (se conservó el guardado):')
      );
      console.table(r.diferencias);
      if (!usarStockDeMovimientos) {
        console.log('Para usar el stock calculado con los movimientos, repite con --usar-stock-de-movimientos');
      }
    } else {
      console.log('\nEl stock de todos los productos coincide con sus movimientos.');
    }
  } finally {
    await origen.end().catch(() => undefined);
    await destino.$disconnect();
  }
}

main().catch((e) => {
  console.error('❌ No se pudo importar:', e instanceof Error ? e.message : e);
  process.exit(1);
});
