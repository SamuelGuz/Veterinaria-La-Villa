import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { MANUAL_DIR, SALIDA } from './app';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const ffprobe: string = require('ffprobe-static').path;

/** Voz colombiana (neural) y un poco más pausada de lo normal */
export const VOZ = process.env.VLV_VOZ ?? 'es-CO-SalomeNeural';
export const VELOCIDAD = process.env.VLV_VOZ_VELOCIDAD ?? '-6%';
const CACHE = path.join(SALIDA, 'voz');

export interface Frase {
  texto: string;
  /** Segundos dentro del audio */
  inicio: number;
  fin: number;
}

export interface Narracion {
  texto: string;
  archivo: string;
  duracion: number;
  frases: Frase[];
}

/**
 * Un texto puede decir una cosa en pantalla y otra en voz: "{F2|efe dos}" muestra "F2" en el
 * subtítulo y la voz dice "efe dos" (números, teclas, signos que la voz leería mal).
 */
const MARCA = /\{([^|}]*)\|([^}]*)\}/g;
export const textoVoz = (t: string): string => t.replace(MARCA, '$2');
export const textoSubtitulo = (t: string): string => t.replace(MARCA, '$1');

const correr = (exe: string, args: string[]): Promise<string> =>
  new Promise((resolve, reject) =>
    execFile(exe, args, { windowsHide: true, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) =>
      error ? reject(new Error(`${path.basename(exe)}: ${stderr || error.message}`)) : resolve(String(stdout))
    )
  );

function python(): string {
  const venv = path.join(MANUAL_DIR, '.venv', 'Scripts', 'python.exe');
  return fs.existsSync(venv) ? venv : process.env.VLV_PYTHON ?? 'python';
}

export async function duracionDe(archivo: string): Promise<number> {
  const salida = await correr(ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', archivo]);
  return Number(salida.trim());
}

const aSegundos = (t: string): number => {
  const [h, m, s] = t.replace(',', '.').split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
};

function leerSrt(archivo: string): { inicio: number; fin: number }[] {
  return fs
    .readFileSync(archivo, 'utf8')
    .split(/\r?\n\r?\n/)
    .map((bloque) => /(\d\d:\d\d:\d\d[,.]\d+)\s*-->\s*(\d\d:\d\d:\d\d[,.]\d+)/.exec(bloque))
    .filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ inicio: aSegundos(m[1]), fin: aSegundos(m[2]) }));
}

// Oraciones: se corta después de . ! ? … (el subtítulo y la voz tienen las mismas)
export const oraciones = (t: string): string[] =>
  t
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

const MAX_RENGLON = 84;

// Una oración larga se parte en trozos (por comas o "y") para que el subtítulo no pase de 2 renglones
function partir(texto: string): string[] {
  if (texto.length <= MAX_RENGLON * 1.6) return [texto];
  const mitad = texto.length / 2;
  const cortes = [...texto.matchAll(/, |; | y | o | que /g)].map((m) => (m.index ?? 0) + (m[0].startsWith(',') || m[0].startsWith(';') ? 1 : 0));
  if (!cortes.length) return [texto];
  const corte = cortes.reduce((a, b) => (Math.abs(b - mitad) < Math.abs(a - mitad) ? b : a));
  return [...partir(texto.slice(0, corte).trim()), ...partir(texto.slice(corte).trim())];
}

/** Reparte los tiempos de la voz entre los trozos del subtítulo */
export function alinear(subtitulo: string, limites: { inicio: number; fin: number }[], duracion: number): Frase[] {
  const frases = oraciones(subtitulo);
  const tramos =
    limites.length === frases.length
      ? limites
      : (() => {
          // Si la voz partió distinto, se reparte por largo del texto
          const total = frases.reduce((s, f) => s + f.length, 0);
          let t = 0.1;
          return frases.map((f) => {
            const d = ((duracion - 0.2) * f.length) / total;
            const tramo = { inicio: t, fin: t + d };
            t += d;
            return tramo;
          });
        })();
  const salida: Frase[] = [];
  frases.forEach((f, i) => {
    const trozos = partir(f);
    const total = trozos.reduce((s, x) => s + x.length, 0);
    let t = tramos[i].inicio;
    const largo = tramos[i].fin - tramos[i].inicio;
    for (const trozo of trozos) {
      const d = (largo * trozo.length) / total;
      salida.push({ texto: trozo, inicio: t, fin: t + d });
      t += d;
    }
  });
  return salida;
}

async function sintetizar(texto: string, mp3: string, srt: string): Promise<void> {
  let ultimoError: unknown;
  for (let intento = 1; intento <= 4; intento++) {
    try {
      await correr(python(), [
        '-m',
        'edge_tts',
        '--voice',
        VOZ,
        `--rate=${VELOCIDAD}`,
        '--text',
        texto,
        '--write-media',
        `${mp3}.tmp`,
        '--write-subtitles',
        `${srt}.tmp`,
      ]);
      fs.renameSync(`${mp3}.tmp`, mp3);
      fs.renameSync(`${srt}.tmp`, srt);
      return;
    } catch (e) {
      ultimoError = e;
      await new Promise((r) => setTimeout(r, 1500 * intento));
    }
  }
  throw ultimoError;
}

/** Voz de un texto (queda guardada: la siguiente vez sale de la caché) */
export async function narrar(texto: string): Promise<Narracion> {
  fs.mkdirSync(CACHE, { recursive: true });
  const voz = textoVoz(texto);
  const clave = crypto.createHash('sha1').update(`${VOZ}|${VELOCIDAD}|${voz}`).digest('hex').slice(0, 16);
  const mp3 = path.join(CACHE, `${clave}.mp3`);
  const srt = path.join(CACHE, `${clave}.srt`);
  if (!fs.existsSync(mp3) || !fs.existsSync(srt)) await sintetizar(voz, mp3, srt);
  const duracion = await duracionDe(mp3);
  return { texto, archivo: mp3, duracion, frases: alinear(textoSubtitulo(texto), leerSrt(srt), duracion) };
}

/** Prepara varias voces a la vez (antes de grabar, para que no haya esperas en el video) */
export async function narrarTodas(textos: string[]): Promise<Map<string, Narracion>> {
  const mapa = new Map<string, Narracion>();
  const pendientes = [...new Set(textos)];
  const trabajador = async () => {
    for (let t = pendientes.shift(); t !== undefined; t = pendientes.shift()) mapa.set(t, await narrar(t));
  };
  await Promise.all([trabajador(), trabajador(), trabajador(), trabajador()]);
  return mapa;
}
