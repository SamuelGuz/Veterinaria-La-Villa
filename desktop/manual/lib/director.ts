import type { ElectronApplication, Locator, Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { abrirParaGrabar, nuevoEntorno, Entorno, SALIDA, ALTO, ticketsImpresos } from './app';
import { prepararNegocio, Negocio } from './datos';
import { instalarEscena } from './escena';
import { Grabadora } from './grabadora';
import { efecto, montar, Sonido, Subtitulo, ordenarSubtitulos } from './montaje';
import { narrarTodas, Narracion, narrar, textoSubtitulo } from './voz';

export interface Capitulo {
  numero: number;
  /** Nombre del archivo: "02-primera-venta" */
  id: string;
  titulo: string;
  /** Una línea: para qué sirve (portada y lista del manual) */
  resumen: string;
}

export interface Captura {
  archivo: string;
  titulo: string;
}

const esperar = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

/**
 * Dirige un capítulo: abre la app con la tienda de muestra, graba, narra con voz,
 * mueve el puntero, simula lector e impresora y al final arma el video.
 */
export class Director {
  page!: Page;
  app!: ElectronApplication;
  entorno!: Entorno;
  negocio!: Negocio;
  private g!: Grabadora;
  private voces = new Map<string, Narracion>();
  private sonidos: Sonido[] = [];
  private subs: Subtitulo[] = [];
  private capturas: Captura[] = [];
  private ticketsVistos = 0;
  private origen = '';

  constructor(readonly cap: Capitulo) {}

  get dirTrabajo(): string {
    return path.join(SALIDA, 'trabajo', this.cap.id);
  }

  /**
   * Prepara todo antes de grabar (voces, app, datos) y empieza con la portada en pantalla.
   * guion: todos los textos que se van a narrar (se generan antes para que no haya esperas).
   */
  async empezar(guion: string[], opciones: { ruta?: string; sinSesion?: boolean; datos?: (d: Director) => Promise<void>; ventas?: boolean } = {}): Promise<void> {
    this.voces = await narrarTodas([`Capítulo ${this.cap.numero}. ${this.cap.titulo}.`, ...guion]);
    this.entorno = nuevoEntorno();
    ({ app: this.app, page: this.page } = await abrirParaGrabar(this.entorno));
    this.origen = `http://127.0.0.1:${this.entorno.puerto}`;
    this.negocio = await prepararNegocio(this.page, { ventas: opciones.ventas });
    if (opciones.datos) await opciones.datos(this);
    if (opciones.sinSesion) await this.page.evaluate(() => localStorage.removeItem('token'));
    await this.page.goto(`${this.origen}${opciones.sinSesion ? '/login' : opciones.ruta ?? '/caja'}`);
    await this.page.waitForLoadState('networkidle');
    await this.prepararEscena();
    await this.ocultarPuntero(true);
    await this.page.evaluate((c) => (window as any).__esc.portada(c), {
      cap: `Capítulo ${this.cap.numero}`,
      titulo: this.cap.titulo,
      sub: this.cap.resumen,
    });
    await esperar(0.8);
    this.g = new Grabadora(this.page, path.join(this.dirTrabajo, 'cuadros'));
    await this.g.iniciar();
    await esperar(0.3);
    await this.di(`Capítulo ${this.cap.numero}. ${this.cap.titulo}.`);
  }

  /** Vuelve a poner la capa de grabación (después de recargar la página) */
  async prepararEscena(): Promise<void> {
    await this.page.evaluate(instalarEscena);
    await this.page.evaluate(() => document.fonts.ready);
  }

  /** Quita la portada y deja ver la app */
  async abrirTelon(): Promise<void> {
    await this.page.evaluate(() => (window as any).__esc.quitarPortada());
    await this.ocultarPuntero(false);
    await esperar(0.2);
  }

  ahora(): number {
    return this.g.ahora();
  }

  /**
   * Narra un texto. Si hay acción, se hace mientras habla (empieza a los `retraso` segundos).
   * Sigue cuando terminan las dos cosas, con una pausa corta para respirar.
   */
  async di(texto: string, accion?: () => Promise<unknown>, opciones: { retraso?: number; pausa?: number } = {}): Promise<void> {
    const n = this.voces.get(texto) ?? (await narrar(texto));
    const inicio = this.ahora();
    this.sonidos.push({ archivo: n.archivo, inicio });
    for (const f of n.frases) this.subs.push({ texto: f.texto, inicio: inicio + f.inicio, fin: inicio + f.fin });
    if (accion) {
      await esperar(opciones.retraso ?? 0.35);
      await accion();
    }
    const falta = inicio + n.duracion + (opciones.pausa ?? 0.45) - this.ahora();
    if (falta > 0) await esperar(falta);
  }

  async pausa(segundos: number): Promise<void> {
    await esperar(segundos);
  }

  private async efecto(nombre: 'bip' | 'impresora' | 'clic', volumen = 1): Promise<void> {
    this.sonidos.push({ archivo: await efecto(nombre), inicio: this.ahora(), volumen });
  }

  private async caja(loc: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
    // Si hay que desplazar la página, el recuadro anterior quedaría flotando sobre otra cosa
    const antes = await loc.boundingBox();
    if (!antes || antes.y < 0 || antes.y + antes.height > ALTO) await this.soltar();
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    if (!b) throw new Error(`No se ve en pantalla: ${loc}`);
    return b;
  }

  async moverA(x: number, y: number): Promise<void> {
    const desde = await this.page.evaluate(() => {
      const t = getComputedStyle(document.querySelector('.esc-cursor')!).transform;
      const m = /matrix\(([^)]+)\)/.exec(t);
      return m ? { x: Number(m[1].split(',')[4]), y: Number(m[1].split(',')[5]) } : { x: 640, y: 420 };
    });
    const distancia = Math.hypot(x - desde.x, y - desde.y);
    const ms = Math.round(Math.min(950, Math.max(320, distancia * 1.15)));
    await this.page.evaluate(([x, y, ms]) => (window as any).__esc.cursor(x, y, ms), [x, y, ms]);
    await esperar(ms / 1000 + 0.05);
    await this.page.mouse.move(x, y);
  }

  /** Lleva el puntero al elemento y lo resalta con un recuadro amarillo (y un letrero opcional) */
  async apuntar(loc: Locator, letrero?: string, opciones: { resaltar?: boolean } = {}): Promise<void> {
    const b = await this.caja(loc);
    await this.moverA(b.x + b.width / 2, b.y + b.height / 2);
    if (opciones.resaltar !== false) {
      await this.page.evaluate(([r, t]) => (window as any).__esc.resaltar(r, t), [b, letrero ?? null] as const);
    }
  }

  async soltar(): Promise<void> {
    await this.page.evaluate(() => (window as any).__esc.resaltar(null));
  }

  /** Clic con puntero visible, círculo amarillo y sonido */
  async clic(loc: Locator, letrero?: string, opciones: { resaltar?: boolean; espera?: number } = {}): Promise<void> {
    await this.apuntar(loc, letrero, opciones);
    if (opciones.resaltar !== false) await esperar(opciones.espera ?? 0.7);
    await this.page.evaluate(() => (window as any).__esc.onda());
    await this.efecto('clic', 0.8);
    // Se quita el recuadro antes del clic: si el clic cambia de pantalla, no queda flotando sobre la nueva
    await this.soltar();
    await loc.click();
  }

  /** Escribe como una persona (tecla por tecla) */
  async escribir(loc: Locator, texto: string, opciones: { letrero?: string; borrar?: boolean; velocidad?: number } = {}): Promise<void> {
    await this.clic(loc, opciones.letrero, { espera: 0.5 });
    if (opciones.borrar) {
      await loc.press('Control+A');
      await loc.press('Backspace');
    }
    await this.page.keyboard.type(texto, { delay: opciones.velocidad ?? 95 });
  }

  /** Muestra la tecla en pantalla y la presiona */
  async tecla(tecla: string, letrero = '', mostrar?: string): Promise<void> {
    await this.page.evaluate(([t, l]) => (window as any).__esc.tecla(t, l), [[mostrar ?? tecla], letrero] as const);
    await esperar(0.45);
    await this.efecto('clic', 0.6);
    await this.page.keyboard.press(tecla);
    await esperar(0.3);
  }

  /** Escribe tecla por tecla mostrando cada tecla en pantalla (para "3*") */
  async teclear(texto: string): Promise<void> {
    for (const c of texto) {
      await this.page.evaluate((t) => (window as any).__esc.tecla([t], ''), c);
      await esperar(0.4);
      await this.efecto('clic', 0.6);
      await this.page.keyboard.type(c);
      await esperar(0.5);
    }
  }

  /** Cifra de la franja de arriba ("Stock bajo", "Total vendido"…) */
  cifra(etiqueta: string): Locator {
    return this.page.locator('div.px-5.py-4', { has: this.page.getByText(etiqueta, { exact: true }) }).first();
  }

  /** Recuadro con título (Panel principal) */
  seccion(titulo: string): Locator {
    return this.page.locator('section', { has: this.page.getByRole('heading', { name: titulo, exact: true }) }).first();
  }

  /** Botón de los tres puntitos del renglón de una tabla */
  puntitos(nombre: string | RegExp): Locator {
    return this.page.getByRole('row', { name: nombre }).getByRole('button').last();
  }

  /** Pasa un producto por el lector: se ve el código, suena el bip y el lector "teclea" el código + Enter */
  async escanear(codigo: string, nombre: string): Promise<void> {
    await this.page.evaluate(([n, c]) => (window as any).__esc.lector(n, c), [nombre, codigo]);
    await esperar(1.45);
    await this.efecto('bip');
    await this.page.keyboard.type(codigo, { delay: 8 });
    await this.page.keyboard.press('Enter');
    await esperar(0.6);
  }

  /** Igual que escanear, pero con otra ventana adelante: el código cae en esa ventana y la app no recibe nada */
  async escanearAfuera(codigo: string, nombre: string): Promise<void> {
    await this.page.evaluate(([n, c]) => (window as any).__esc.lector(n, c), [nombre, codigo]);
    await esperar(1.45);
    await this.efecto('bip');
    await this.page.evaluate((c) => (window as any).__esc.ventanaEscribir(c), codigo);
    await esperar(0.6);
  }

  /** Lista desplegable: se dibuja abierta, el puntero baja a la opción y se elige */
  async elegir(select: Locator, opcion: string): Promise<void> {
    const b = await this.caja(select);
    await this.moverA(b.x + b.width / 2, b.y + b.height / 2);
    await this.page.evaluate(([r]) => (window as any).__esc.resaltar(r), [b]);
    await esperar(0.5);
    await this.page.evaluate(() => (window as any).__esc.onda());
    await this.efecto('clic', 0.8);
    await this.soltar();
    const opciones: string[] = await select.locator('option').allTextContents();
    const actual = await select.evaluate((s: HTMLSelectElement) => s.selectedIndex);
    const indice = opciones.findIndex((o) => o.trim() === opcion);
    if (indice < 0) throw new Error(`La lista no tiene "${opcion}": ${opciones.join(', ')}`);
    const filas: { x: number; y: number; width: number; height: number }[] = await this.page.evaluate(
      ([r, o, a]) => (window as any).__esc.lista(r, o, a),
      [b, opciones.map((o) => o.trim()), actual] as const
    );
    await esperar(0.45);
    const f = filas[indice];
    await this.moverA(f.x + Math.min(70, f.width / 2), f.y + f.height / 2);
    await this.page.evaluate((i) => (window as any).__esc.marcarOpcion(i), indice);
    await esperar(0.35);
    await this.page.evaluate(() => (window as any).__esc.onda());
    await this.efecto('clic', 0.8);
    await this.page.evaluate(() => (window as any).__esc.cerrarLista());
    await select.selectOption({ label: opcion });
    await esperar(0.2);
  }

  /** El ticket que se acaba de "imprimir" sale de la impresora simulada */
  async ticketSale(): Promise<string> {
    let tickets: string[] = [];
    for (let i = 0; i < 60; i++) {
      tickets = await ticketsImpresos(this.app);
      if (tickets.length > this.ticketsVistos) break;
      await esperar(0.1);
    }
    if (tickets.length <= this.ticketsVistos) throw new Error('No salió ningún ticket');
    this.ticketsVistos = tickets.length;
    const html = tickets[tickets.length - 1];
    await this.efecto('impresora');
    await this.page.evaluate(([h, alto]) => (window as any).__esc.imprimir(h, alto), [html, ALTO - 130] as const);
    return html;
  }

  async guardarTicket(): Promise<void> {
    await this.page.evaluate(() => (window as any).__esc.cerrarImpresora());
  }

  /** Cuadro amarillo de consejo arriba en el centro (null lo quita). Admite <b>negritas</b>. */
  async aviso(html: string | null): Promise<void> {
    await this.page.evaluate((h) => (window as any).__esc.aviso(h), html);
  }

  async ocultarPuntero(ocultar = true): Promise<void> {
    await this.page.evaluate((o) => (window as any).__esc.ocultarCursor(o), ocultar);
  }

  /** Foto de la pantalla para el manual escrito */
  async captura(nombre: string, titulo: string): Promise<void> {
    const dir = path.join(SALIDA, 'capturas');
    fs.mkdirSync(dir, { recursive: true });
    const archivo = path.join(dir, `${this.cap.id}--${nombre}.png`);
    await this.page.screenshot({ path: archivo });
    this.capturas.push({ archivo: path.basename(archivo), titulo });
  }

  /** Recarga o navega con la dirección (para cambiar de pantalla sin mostrarlo) */
  async irA(ruta: string): Promise<void> {
    await this.page.goto(`${this.origen}${ruta}`);
    await this.page.waitForLoadState('networkidle');
    await this.prepararEscena();
  }

  /** Cierre del capítulo con lo más importante para recordar, y arma el video */
  async terminar(puntos: string[], despedida: string): Promise<void> {
    await this.soltar();
    await this.ocultarPuntero(true);
    await this.page.evaluate((p) => (window as any).__esc.portada({ cap: 'Para recordar', titulo: '¡Listo!', puntos: p }), puntos);
    await esperar(0.3);
    await this.di(despedida, undefined, { pausa: 1.6 });
    await this.g.detener();
    await this.app.close().catch(() => undefined);

    const videos = path.join(SALIDA, 'videos');
    const mp4 = path.join(videos, `${this.cap.id}.mp4`);
    await montar({ grabadora: this.g, sonidos: this.sonidos, subtitulos: this.subs, trabajo: this.dirTrabajo, salida: mp4 });
    fs.writeFileSync(
      path.join(videos, `${this.cap.id}.json`),
      JSON.stringify(
        {
          ...this.cap,
          duracion: Math.round(this.g.duracion),
          video: `${this.cap.id}.mp4`,
          portada: `${this.cap.id}.jpg`,
          subtitulos: `${this.cap.id}.vtt`,
          capturas: this.capturas,
          puntos,
          transcripcion: ordenarSubtitulos(this.subs).map((s) => textoSubtitulo(s.texto)),
        },
        null,
        2
      ),
      'utf8'
    );
    // Los cuadros ocupan mucho: ya están dentro del video
    fs.rmSync(path.join(this.dirTrabajo, 'cuadros'), { recursive: true, force: true });
  }
}
