// Compila todo lo que necesita la app de escritorio:
// 1) backend: cliente de Prisma (SQLite)   2) frontend: build de Vite
// 3) main/preload/server con esbuild         4) copia el cliente de Prisma a desktop/node_modules
import { build } from 'esbuild';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raiz = path.resolve(desktop, '..');
const backend = path.join(raiz, 'backend');
const frontend = path.join(raiz, 'frontend');
const saltarFrontend = process.argv.includes('--sin-frontend');

const correr = (cmd, cwd) => {
  console.log(`\n> ${cmd}   (${path.relative(raiz, cwd) || '.'})`);
  execSync(cmd, { cwd, stdio: 'inherit' });
};

// 1) Cliente de Prisma para SQLite
correr('npx prisma generate', backend);

// 2) Interfaz
if (!saltarFrontend) {
  correr('npx vite build', frontend);
}

// 3) Procesos de Electron
fs.rmSync(path.join(desktop, 'dist'), { recursive: true, force: true });
const comun = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: false,
  minify: false,
  logLevel: 'warning',
  external: ['electron', '@prisma/client', '.prisma/client'],
};
await build({ ...comun, entryPoints: [path.join(desktop, 'src', 'main.ts')], outfile: path.join(desktop, 'dist', 'main.js') });
await build({ ...comun, entryPoints: [path.join(desktop, 'src', 'preload.ts')], outfile: path.join(desktop, 'dist', 'preload.js') });
await build({ ...comun, entryPoints: [path.join(desktop, 'src', 'server.ts')], outfile: path.join(desktop, 'dist', 'server.js') });

// 4) Cliente de Prisma generado (incluye el motor de Windows) junto a @prisma/client de desktop
const origenPrisma = path.join(backend, 'node_modules', '.prisma', 'client');
const destinoPrisma = path.join(desktop, 'node_modules', '.prisma', 'client');
fs.rmSync(destinoPrisma, { recursive: true, force: true });
fs.cpSync(origenPrisma, destinoPrisma, { recursive: true });

// 5) Ayudante de impresión USB directa. El compilador de C# viene con Windows (.NET Framework 4).
const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
if (!fs.existsSync(csc)) throw new Error(`No se encontró el compilador de C# en ${csc}`);
correr(`"${csc}" /nologo /optimize+ /target:exe /out:dist\\vlv-usbprint.exe native\\vlv-usbprint.cs`, desktop);

console.log('\n✔ Build de escritorio listo en desktop/dist');
