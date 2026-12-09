import fs from 'fs';
import path from 'path';
import type { CDPSession, Page } from '@playwright/test';

export interface Cuadro {
  archivo: string;
  /** Segundos desde que empezó la grabación */
  t: number;
}

/**
 * Graba la ventana cuadro por cuadro con el screencast de Chromium (sin capturar la pantalla de Windows:
 * no importa si hay otras ventanas encima).
 */
export class Grabadora {
  private cdp: CDPSession | null = null;
  private n = 0;
  private inicioEpoch = 0;
  cuadros: Cuadro[] = [];
  duracion = 0;

  constructor(private page: Page, private dir: string) {}

  async iniciar(): Promise<void> {
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', (f) => {
      const archivo = path.join(this.dir, `c${String(++this.n).padStart(6, '0')}.jpg`);
      fs.writeFileSync(archivo, Buffer.from(f.data, 'base64'));
      const epoch = f.metadata.timestamp ?? Date.now() / 1000;
      this.cuadros.push({ archivo, t: Math.max(0, epoch - this.inicioEpoch) });
      this.cdp?.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
    });
    this.inicioEpoch = Date.now() / 1000;
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1 });
  }

  /** Segundos transcurridos desde el inicio */
  ahora(): number {
    return Date.now() / 1000 - this.inicioEpoch;
  }

  async detener(): Promise<void> {
    this.duracion = this.ahora();
    await this.cdp?.send('Page.stopScreencast').catch(() => undefined);
    await this.cdp?.detach().catch(() => undefined);
    this.cdp = null;
  }

  /** Lista para el demuxer concat de ffmpeg: cada cuadro dura hasta que llega el siguiente */
  escribirLista(archivoLista: string): void {
    const c = [...this.cuadros].sort((a, b) => a.t - b.t);
    if (!c.length) throw new Error('La grabación no tiene cuadros');
    const lineas = ['ffconcat version 1.0'];
    for (let i = 0; i < c.length; i++) {
      const desde = i === 0 ? 0 : c[i].t;
      const hasta = i + 1 < c.length ? c[i + 1].t : this.duracion;
      lineas.push(`file '${c[i].archivo.replace(/\\/g, '/')}'`, `duration ${Math.max(0.001, hasta - desde).toFixed(4)}`);
    }
    // El último cuadro se repite para que ffmpeg respete su duración
    lineas.push(`file '${c[c.length - 1].archivo.replace(/\\/g, '/')}'`);
    fs.writeFileSync(archivoLista, lineas.join('\n') + '\n', 'utf8');
  }
}
