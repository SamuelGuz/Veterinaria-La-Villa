import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ALTO, ANCHO, ESCALA, SALIDA } from './app';
import type { Grabadora } from './grabadora';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const ffmpeg: string = require('ffmpeg-static');

export type Efecto = 'bip' | 'impresora' | 'clic';

export interface Sonido {
  archivo: string;
  /** Segundos desde el inicio del video */
  inicio: number;
  volumen?: number;
}

export interface Subtitulo {
  texto: string;
  inicio: number;
  fin: number;
}

/** Imagen de la app (1920×1020) + franja de subtítulos debajo = 1920×1200 */
const VIDEO_ANCHO = ANCHO * ESCALA;
const APP_ALTO = ALTO * ESCALA;
const FRANJA = 180;
const VIDEO_ALTO = APP_ALTO + FRANJA;
const SALIDA_ANCHO = 1600;
const SALIDA_ALTO = Math.round((VIDEO_ALTO * SALIDA_ANCHO) / VIDEO_ANCHO);

const correr = (args: string[], cwd?: string): Promise<void> =>
  new Promise((resolve, reject) =>
    execFile(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd, windowsHide: true, maxBuffer: 50 * 1024 * 1024 }, (error, _o, stderr) =>
      error ? reject(new Error(`ffmpeg: ${stderr || error.message}`)) : resolve()
    )
  );

const DIR_EFECTOS = path.join(SALIDA, 'efectos');

// Sonidos cortos hechos con ffmpeg (sin descargar nada)
const RECETAS: Record<Efecto, string[]> = {
  bip: ['-f', 'lavfi', '-i', 'sine=f=2900:d=0.12:sample_rate=48000', '-af', 'afade=t=in:d=0.005,afade=t=out:st=0.09:d=0.03,volume=0.28'],
  impresora: [
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=d=2.9:c=pink:r=48000:a=0.5',
    '-af',
    'highpass=f=900,lowpass=f=5200,tremolo=f=24:d=0.85,afade=t=in:d=0.05,afade=t=out:st=2.6:d=0.3,volume=0.2',
  ],
  clic: ['-f', 'lavfi', '-i', 'anoisesrc=d=0.035:c=white:r=48000:a=0.7', '-af', 'highpass=f=1800,lowpass=f=7000,afade=t=out:st=0.004:d=0.03,volume=0.3'],
};

export async function efecto(nombre: Efecto): Promise<string> {
  fs.mkdirSync(DIR_EFECTOS, { recursive: true });
  const archivo = path.join(DIR_EFECTOS, `${nombre}.wav`);
  if (!fs.existsSync(archivo)) await correr([...RECETAS[nombre], '-ac', '1', archivo]);
  return archivo;
}

const tiempoAss = (s: number): string => {
  const cs = Math.max(0, Math.round(s * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const seg = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};

const tiempoVtt = (s: number): string => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const seg = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
};

/** Cada subtítulo se queda hasta que llega el siguiente (máximo 0.8 s después de que termina la voz) */
export function ordenarSubtitulos(subs: Subtitulo[]): Subtitulo[] {
  const s = [...subs].sort((a, b) => a.inicio - b.inicio);
  return s.map((x, i) => ({ ...x, fin: Math.min(i + 1 < s.length ? s[i + 1].inicio : Infinity, x.fin + 0.8) }));
}

function escribirAss(subs: Subtitulo[], archivo: string): void {
  const centroFranja = APP_ALTO + FRANJA / 2;
  const lineas = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${VIDEO_ANCHO}`,
    `PlayResY: ${VIDEO_ALTO}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Sub,Segoe UI Semibold,52,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,110,110,0,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...subs.map(
      (s) =>
        `Dialogue: 0,${tiempoAss(s.inicio)},${tiempoAss(s.fin)},Sub,,0,0,0,,{\\an5\\pos(${VIDEO_ANCHO / 2},${centroFranja})}${s.texto
          .replace(/[{}]/g, '')
          .replace(/\n/g, '\\N')}`
    ),
  ];
  fs.writeFileSync(archivo, lineas.join('\n') + '\n', 'utf8');
}

export function escribirVtt(subs: Subtitulo[], archivo: string): void {
  const bloques = subs.map((s) => `${tiempoVtt(s.inicio)} --> ${tiempoVtt(s.fin)}\n${s.texto}`);
  fs.writeFileSync(archivo, `WEBVTT\n\n${bloques.join('\n\n')}\n`, 'utf8');
}

/**
 * Junta todo: cuadros grabados + voz + sonidos + subtítulos en la franja de abajo.
 * Deja el .mp4, una imagen de portada (.jpg) y los subtítulos (.vtt).
 */
export async function montar(opciones: { grabadora: Grabadora; sonidos: Sonido[]; subtitulos: Subtitulo[]; trabajo: string; salida: string }): Promise<void> {
  const { grabadora, sonidos, trabajo, salida } = opciones;
  fs.mkdirSync(trabajo, { recursive: true });
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  const duracion = grabadora.duracion;
  const subs = ordenarSubtitulos(opciones.subtitulos);

  // 1) Cuadros
  grabadora.escribirLista(path.join(trabajo, 'cuadros.ffconcat'));

  // 2) Subtítulos (la letra va junto al trabajo para que ffmpeg la encuentre)
  fs.mkdirSync(path.join(trabajo, 'letras'), { recursive: true });
  fs.copyFileSync(path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts', 'seguisb.ttf'), path.join(trabajo, 'letras', 'seguisb.ttf'));
  escribirAss(subs, path.join(trabajo, 'subtitulos.ass'));
  escribirVtt(subs, salida.replace(/\.mp4$/, '.vtt'));

  // 3) Audio: cada voz y sonido en su segundo exacto
  const audio = path.join(trabajo, 'audio.wav');
  const entradas = sonidos.flatMap((s) => ['-i', s.archivo]);
  const filtros = sonidos.map(
    (s, i) => `[${i}:a]aformat=sample_rates=48000:channel_layouts=mono,volume=${s.volumen ?? 1},adelay=${Math.round(s.inicio * 1000)}:all=1[a${i}]`
  );
  const mezcla = `${sonidos.map((_s, i) => `[a${i}]`).join('')}amix=inputs=${sonidos.length}:normalize=0:dropout_transition=0,apad,atrim=0:${duracion.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[mix]`;
  fs.writeFileSync(path.join(trabajo, 'audio.filtro'), [...filtros, mezcla].join(';\n'), 'utf8');
  await correr([...entradas, '-filter_complex_script', 'audio.filtro', '-map', '[mix]', '-ar', '48000', '-ac', '1', audio], trabajo);

  // 4) Video final
  const filtroVideo = [
    `[0:v]fps=30,scale=${VIDEO_ANCHO}:${APP_ALTO}:flags=lanczos,setsar=1,pad=${VIDEO_ANCHO}:${VIDEO_ALTO}:0:0:color=0x111827`,
    `drawbox=x=0:y=${APP_ALTO}:w=${VIDEO_ANCHO}:h=5:color=0x18b46b@1:t=fill`,
    `subtitles=subtitulos.ass:fontsdir=letras`,
    // Tamaño final: nítido en cualquier pantalla de laptop y la mitad de pesado
    `scale=${SALIDA_ANCHO}:${SALIDA_ALTO}:flags=lanczos[v]`,
  ].join(',');
  fs.writeFileSync(path.join(trabajo, 'video.filtro'), filtroVideo, 'utf8');
  await correr(
    [
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'cuadros.ffconcat',
      '-i',
      'audio.wav',
      '-filter_complex_script',
      'video.filtro',
      '-map',
      '[v]',
      '-map',
      '1:a',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '25',
      '-g',
      '90',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-t',
      duracion.toFixed(3),
      '-movflags',
      '+faststart',
      salida,
    ],
    trabajo
  );

  // 5) Imagen de portada para la lista de videos
  await correr(['-ss', '1.5', '-i', salida, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '3', salida.replace(/\.mp4$/, '.jpg')]);
}
