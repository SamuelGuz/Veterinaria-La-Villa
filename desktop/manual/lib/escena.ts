/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Capa que se dibuja encima de la app SOLO durante la grabación (no es parte de la app):
 * puntero, círculo amarillo al hacer clic, foco sobre el botón, teclas que se presionan,
 * lector de códigos simulado, impresora simulada y portadas de cada capítulo.
 *
 * Se ejecuta dentro de la ventana (page.evaluate): no puede usar nada de afuera.
 */
export function instalarEscena(): void {
  const w = window as any;
  if (w.__esc) return;

  const raiz = document.createElement('div');
  raiz.id = 'esc-raiz';
  document.documentElement.appendChild(raiz);

  const css = document.createElement('style');
  css.textContent = `
    #esc-raiz, #esc-raiz * { box-sizing: border-box; font-family: 'IBM Plex Sans', 'Segoe UI', sans-serif; }
    #esc-raiz > * { position: fixed; pointer-events: none; z-index: 2147483000; }
    .esc-oculto { opacity: 0 !important; }
    .esc-cursor { left: 0; top: 0; width: 34px; height: 34px; z-index: 2147483600 !important;
      transition-property: transform, opacity; transition-timing-function: cubic-bezier(.45,.05,.25,1), ease;
      filter: drop-shadow(0 3px 4px rgba(0,0,0,.35)); }
    .esc-onda { width: 54px; height: 54px; margin: -27px 0 0 -27px; border-radius: 50%;
      border: 4px solid #facc15; background: rgba(250,204,21,.35); animation: esc-onda .6s ease-out forwards; z-index: 2147483500 !important; }
    @keyframes esc-onda { from { transform: scale(.25); opacity: 1 } to { transform: scale(1.5); opacity: 0 } }
    .esc-foco { border-radius: 12px; opacity: 0; transition: opacity .3s ease, left .3s ease, top .3s ease, width .3s ease, height .3s ease;
      box-shadow: 0 0 0 4px #facc15, 0 0 0 10px rgba(250,204,21,.35), 0 0 0 300vmax rgba(15,23,42,.32); }
    .esc-foco.visible { opacity: 1; animation: esc-pulso 1.2s ease-in-out infinite; }
    @keyframes esc-pulso { 50% { box-shadow: 0 0 0 4px #facc15, 0 0 0 16px rgba(250,204,21,.15), 0 0 0 300vmax rgba(15,23,42,.32); } }
    .esc-etiqueta { background: #facc15; color: #1f2937; font-weight: 700; font-size: 18px; line-height: 1.2; padding: 8px 15px;
      border-radius: 10px; box-shadow: 0 8px 20px rgba(0,0,0,.28); white-space: nowrap; opacity: 0; transition: opacity .3s ease; }
    .esc-etiqueta.visible { opacity: 1; }
    .esc-teclas { left: 50%; bottom: 22px; transform: translateX(-50%); display: flex; gap: 12px; align-items: center;
      background: rgba(17,24,39,.9); color: #fff; padding: 10px 18px 12px; border-radius: 16px; font-size: 19px; font-weight: 600;
      box-shadow: 0 10px 30px rgba(0,0,0,.35); animation: esc-subir .25s ease-out; }
    @keyframes esc-subir { from { transform: translate(-50%, 20px); opacity: 0 } to { transform: translate(-50%, 0); opacity: 1 } }
    .esc-tecla { min-width: 58px; height: 52px; padding: 0 14px; border-radius: 10px; background: linear-gradient(#ffffff, #e5e7eb);
      color: #111827; font: 700 25px 'IBM Plex Mono', Consolas, monospace; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 5px 0 #9ca3af, 0 7px 12px rgba(0,0,0,.45); transition: transform .08s, box-shadow .08s; }
    .esc-tecla.pulsada { transform: translateY(4px); box-shadow: 0 1px 0 #9ca3af, 0 2px 5px rgba(0,0,0,.45); }
    .esc-lector { right: 26px; bottom: 26px; width: 360px; background: #fff; border-radius: 18px; overflow: hidden;
      box-shadow: 0 18px 50px rgba(0,0,0,.35); border: 3px solid #e5e7eb; transition: border-color .2s, opacity .4s; animation: esc-entrar .3s ease-out; }
    @keyframes esc-entrar { from { transform: translateY(30px); opacity: 0 } to { transform: none; opacity: 1 } }
    .esc-lector.leido { border-color: #16a34a; }
    .esc-lector-titulo { display: flex; align-items: center; gap: 8px; padding: 10px 16px; background: #111827; color: #fff; font-size: 16px; font-weight: 600; }
    .esc-lector-caja { position: relative; margin: 16px; padding: 14px 16px 10px; border-radius: 12px; background: #fefce8; border: 2px dashed #d6d3d1; }
    .esc-lector-nombre { font-size: 19px; font-weight: 700; color: #111827; margin-bottom: 8px; }
    .esc-lector-barras { display: block; width: 100%; height: 70px; background: #fff; padding: 4px 8px; border-radius: 4px; }
    .esc-lector-numero { font: 600 16px 'IBM Plex Mono', Consolas, monospace; letter-spacing: 2px; text-align: center; color: #111827; margin-top: 4px; }
    .esc-laser { position: absolute; left: 10px; right: 10px; top: 50px; height: 3px; background: #ef4444;
      box-shadow: 0 0 10px 3px rgba(239,68,68,.75); animation: esc-barrido .45s ease-in-out 3 alternate; opacity: 0; }
    @keyframes esc-barrido { 0% { top: 46px; opacity: 1 } 100% { top: 118px; opacity: 1 } }
    .esc-lector-ok { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0 16px 14px; padding: 9px;
      border-radius: 10px; background: #dcfce7; color: #166534; font-size: 20px; font-weight: 700; opacity: 0; transform: scale(.9); transition: all .2s ease; }
    .esc-lector.leido .esc-lector-ok { opacity: 1; transform: none; }
    .esc-impresora { right: 30px; top: 14px; width: 330px; display: flex; flex-direction: column; align-items: center; transition: opacity .5s ease; animation: esc-entrar .3s ease-out; }
    .esc-imp-cuerpo { position: relative; width: 330px; height: 92px; border-radius: 18px 18px 12px 12px; background: linear-gradient(#374151, #111827);
      box-shadow: 0 14px 34px rgba(0,0,0,.4); color: #e5e7eb; display: flex; align-items: flex-start; justify-content: space-between; padding: 14px 18px; font-size: 15px; font-weight: 600; z-index: 2; }
    .esc-imp-led { width: 12px; height: 12px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 10px #22c55e; margin-top: 4px; animation: esc-parpadeo .5s steps(2) infinite; }
    @keyframes esc-parpadeo { 50% { opacity: .3 } }
    .esc-imp-ranura { position: absolute; left: 30px; right: 30px; bottom: 12px; height: 8px; border-radius: 4px; background: #030712; }
    .esc-imp-papel { position: relative; width: 290px; height: 0; margin-top: -14px; overflow: hidden; transition: height 2.8s steps(34, end);
      filter: drop-shadow(0 10px 16px rgba(0,0,0,.3)); }
    .esc-imp-papel iframe { position: absolute; left: 0; bottom: 0; width: 302px; border: 0; background: #fff; transform-origin: bottom left; }
    .esc-imp-papel::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 8px;
      background: linear-gradient(135deg, transparent 50%, rgba(255,255,255,0) 50%), repeating-linear-gradient(90deg, #fff 0 6px, transparent 6px 12px); opacity: .0; }
    .esc-portada { inset: 0; z-index: 2147483400 !important; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; text-align: center;
      color: #fff; background: radial-gradient(circle at 30% 20%, #1fb873 0%, #128a55 45%, #0b5a38 100%); transition: opacity .7s ease; padding: 40px; }
    .esc-portada img { width: 132px; height: 132px; object-fit: contain; background: #fff; border-radius: 50%; padding: 10px; box-shadow: 0 12px 30px rgba(0,0,0,.25); }
    .esc-portada .esc-cap { font-size: 22px; font-weight: 600; letter-spacing: 3px; text-transform: uppercase; opacity: .9; }
    .esc-portada h1 { margin: 0; font-size: 58px; line-height: 1.1; font-weight: 700; max-width: 1000px; }
    .esc-portada .esc-sub { font-size: 26px; max-width: 900px; opacity: .95; line-height: 1.35; }
    .esc-portada .esc-pie { position: absolute; bottom: 26px; font-size: 18px; opacity: .85; }
    .esc-portada ul { margin: 8px 0 0; padding: 0; list-style: none; text-align: left; font-size: 25px; line-height: 1.35; max-width: 920px; }
    .esc-portada li { display: flex; gap: 14px; align-items: flex-start; margin: 10px 0; background: rgba(255,255,255,.12); border-radius: 12px; padding: 12px 18px; }
    .esc-portada li::before { content: '✓'; flex: none; width: 34px; height: 34px; border-radius: 50%; background: #facc15; color: #1f2937; font-weight: 800; display: flex; align-items: center; justify-content: center; font-size: 20px; }
    .esc-lista { background: #fff; border: 1px solid #d1d5db; border-radius: 8px; box-shadow: 0 14px 34px rgba(0,0,0,.25); padding: 4px; animation: esc-desplegar .15s ease-out; transform-origin: top; z-index: 2147483300 !important; }
    @keyframes esc-desplegar { from { transform: scaleY(.6); opacity: 0 } to { transform: none; opacity: 1 } }
    .esc-op { padding: 8px 12px; font-size: 16px; color: #111827; border-radius: 5px; }
    .esc-op.activa { background: #16a34a; color: #fff; }
    .esc-aviso { left: 50%; top: 70px; transform: translateX(-50%); max-width: 760px; display: flex; gap: 14px; align-items: flex-start;
      background: #fffbeb; color: #1f2937; border: 3px solid #facc15; border-radius: 16px; padding: 16px 22px; font-size: 21px; line-height: 1.35; font-weight: 600;
      box-shadow: 0 18px 50px rgba(0,0,0,.3); animation: esc-entrar .3s ease-out; transition: opacity .4s ease; }
    .esc-aviso b { color: #b45309; }
    .esc-escritorio { inset: 0; z-index: 2147483400 !important; transition: opacity .8s ease;
      background: radial-gradient(ellipse at 70% 60%, #8fc4ff 0%, #2f74d0 35%, #123a7a 70%, #0a1f4a 100%); }
    .esc-icono { position: absolute; width: 104px; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 4px; border-radius: 6px;
      color: #fff; font-size: 14px; text-align: center; line-height: 1.25; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
    .esc-icono.marcado { background: rgba(255,255,255,.25); outline: 1px solid rgba(255,255,255,.5); }
    .esc-icono .esc-ico { width: 56px; height: 56px; display: flex; align-items: center; justify-content: center; }
    .esc-icono img { width: 56px; height: 56px; object-fit: contain; filter: drop-shadow(0 2px 3px rgba(0,0,0,.4)); }
    .esc-barra-tareas { position: absolute; left: 0; right: 0; bottom: 0; height: 48px; background: rgba(32,32,40,.82); backdrop-filter: blur(8px);
      display: flex; align-items: center; justify-content: center; gap: 10px; }
    .esc-barra-tareas span { width: 34px; height: 34px; border-radius: 6px; background: rgba(255,255,255,.14); }
    .esc-barra-tareas .esc-reloj { position: absolute; right: 16px; width: auto; height: auto; background: none; color: #fff; font-size: 13px; text-align: right; line-height: 1.3; }
    .esc-ventana { inset: 0; z-index: 2147482900 !important; background: rgba(15,23,42,.25); transition: opacity .5s ease; animation: esc-aparecer .35s ease-out; }
    @keyframes esc-aparecer { from { opacity: 0 } to { opacity: 1 } }
    .esc-ventana-marco { position: absolute; left: 70px; top: 250px; width: 600px; background: #fff; border-radius: 10px; overflow: hidden;
      border: 1px solid #9ca3af; box-shadow: 0 24px 60px rgba(0,0,0,.45); }
    .esc-ventana-barra { display: flex; align-items: center; justify-content: space-between; height: 40px; padding: 0 16px; background: #e5e7eb; color: #111827; font-size: 15px; font-weight: 600; }
    .esc-ventana-botones { display: flex; gap: 20px; color: #4b5563; font-size: 16px; }
    .esc-ventana-cuerpo { height: 220px; padding: 18px; background: #f9fafb; display: flex; flex-direction: column; justify-content: flex-end; gap: 12px; }
    .esc-ventana-burbuja { align-self: flex-start; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 10px 14px; font-size: 17px; color: #374151; }
    .esc-ventana-campo { display: flex; align-items: center; min-height: 52px; padding: 0 18px; border: 2px solid #3b82f6; border-radius: 26px; background: #fff;
      font: 600 20px 'IBM Plex Mono', Consolas, monospace; color: #111827; }
    .esc-ventana-vacio { font: 400 17px 'Segoe UI', sans-serif; color: #9ca3af; }
    .esc-ventana-caret { width: 2px; height: 26px; background: #111827; margin-left: 2px; animation: esc-parpadeo 1s steps(2) infinite; }
  `;
  raiz.appendChild(css);

  const el = (clase: string, html = '') => {
    const d = document.createElement('div');
    d.className = clase;
    d.innerHTML = html;
    raiz.appendChild(d);
    return d;
  };
  const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const quitarCon = async (d: HTMLElement, ms = 400) => {
    d.classList.add('esc-oculto');
    await esperar(ms);
    d.remove();
  };

  // ---------- Puntero ----------
  const cursor = el(
    'esc-cursor',
    `<svg viewBox="0 0 32 32" width="34" height="34"><path d="M3 2 L3 26 L9.5 20 L14 30 L18.5 28 L14 18.5 L23 18.5 Z" fill="#fff" stroke="#111" stroke-width="2" stroke-linejoin="round"/></svg>`
  );
  let px = 640;
  let py = 420;
  cursor.style.transform = `translate(${px}px, ${py}px)`;

  // ---------- Foco amarillo ----------
  const foco = el('esc-foco');
  const etiqueta = el('esc-etiqueta');

  // ---------- Código de barras EAN-13 de verdad (se ve como el del producto) ----------
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const R = L.map((c) => c.replace(/./g, (b) => (b === '0' ? '1' : '0')));
  const G = R.map((c) => c.split('').reverse().join(''));
  const PARIDAD = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLG', 'LGLGGL', 'LGLGLG', 'LGGLGL'];
  const barrasEan = (codigo: string): string => {
    let bits: string;
    if (/^\d{13}$/.test(codigo)) {
      const d = codigo.split('').map(Number);
      const par = PARIDAD[d[0]];
      bits = '101';
      for (let i = 1; i <= 6; i++) bits += (par[i - 1] === 'L' ? L : G)[d[i]];
      bits += '01010';
      for (let i = 7; i <= 12; i++) bits += R[d[i]];
      bits += '101';
    } else {
      bits = '101' + codigo.split('').map((c) => L[c.charCodeAt(0) % 10]).join('') + '101';
    }
    const rects = bits
      .split('')
      .map((b, i) => (b === '1' ? `<rect x="${i}" y="0" width="1" height="60" fill="#111"/>` : ''))
      .join('');
    return `<svg class="esc-lector-barras" viewBox="0 0 ${bits.length} 60" preserveAspectRatio="none">${rects}</svg>`;
  };

  const logo = () => (document.querySelector('aside img, img[alt=""]') as HTMLImageElement | null)?.src ?? '';
  const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  let portada: HTMLElement | null = null;
  let impresora: HTMLElement | null = null;
  let lista: HTMLElement | null = null;
  let aviso: HTMLElement | null = null;
  let escritorio: HTMLElement | null = null;
  let ventana: HTMLElement | null = null;

  w.__esc = {
    cursor(x: number, y: number, ms: number) {
      cursor.style.transitionDuration = `${ms}ms, 200ms`;
      cursor.style.transform = `translate(${x}px, ${y}px)`;
      px = x;
      py = y;
    },
    ocultarCursor(ocultar: boolean) {
      cursor.style.opacity = ocultar ? '0' : '1';
    },
    onda() {
      const o = el('esc-onda');
      o.style.left = `${px}px`;
      o.style.top = `${py}px`;
      setTimeout(() => o.remove(), 700);
    },
    resaltar(r: { x: number; y: number; width: number; height: number } | null, texto?: string) {
      if (!r) {
        foco.classList.remove('visible');
        etiqueta.classList.remove('visible');
        return;
      }
      const m = 6;
      Object.assign(foco.style, { left: `${r.x - m}px`, top: `${r.y - m}px`, width: `${r.width + 2 * m}px`, height: `${r.height + 2 * m}px` });
      foco.classList.add('visible');
      if (texto) {
        etiqueta.textContent = texto;
        const alto = 40;
        const abajo = r.y + r.height + m + 14 + alto < window.innerHeight;
        const ancho = Math.min(etiqueta.scrollWidth || texto.length * 10, 520);
        let x = r.x + r.width / 2 - ancho / 2;
        x = Math.max(10, Math.min(x, window.innerWidth - ancho - 10));
        Object.assign(etiqueta.style, { left: `${x}px`, top: `${abajo ? r.y + r.height + m + 14 : r.y - m - 14 - alto}px` });
        etiqueta.classList.add('visible');
      } else {
        etiqueta.classList.remove('visible');
      }
    },
    async tecla(teclas: string[], texto: string) {
      const caja = el('esc-teclas', `${teclas.map((t) => `<span class="esc-tecla">${escapar(t)}</span>`).join('<span>+</span>')}${texto ? `<span>${escapar(texto)}</span>` : ''}`);
      await esperar(350);
      caja.querySelectorAll('.esc-tecla').forEach((t) => t.classList.add('pulsada'));
      await esperar(180);
      caja.querySelectorAll('.esc-tecla').forEach((t) => t.classList.remove('pulsada'));
      setTimeout(() => quitarCon(caja), 1300);
    },
    async lector(nombre: string, codigo: string) {
      const panel = el(
        'esc-lector',
        `<div class="esc-lector-titulo"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M8 7v10M12 7v10M16 7v10"/></svg>Lector de código de barras</div>
         <div class="esc-lector-caja"><div class="esc-lector-nombre">${escapar(nombre)}</div>${barrasEan(codigo)}<div class="esc-lector-numero">${escapar(codigo)}</div><div class="esc-laser"></div></div>
         <div class="esc-lector-ok">✔ ¡Bip! Código leído</div>`
      );
      await esperar(1450);
      panel.classList.add('leido');
      setTimeout(() => quitarCon(panel, 450), 1500);
    },
    async imprimir(html: string, maxAlto: number) {
      if (impresora) impresora.remove();
      impresora = el(
        'esc-impresora',
        `<div class="esc-imp-cuerpo"><span>Impresora térmica</span><span class="esc-imp-led"></span><div class="esc-imp-ranura"></div></div><div class="esc-imp-papel"><iframe></iframe></div>`
      );
      const papel = impresora.querySelector('.esc-imp-papel') as HTMLElement;
      const marco = impresora.querySelector('iframe') as HTMLIFrameElement;
      await new Promise<void>((listo) => {
        marco.onload = () => listo();
        marco.srcdoc = html;
      });
      const doc = marco.contentDocument!;
      doc.documentElement.style.overflow = 'hidden';
      await Promise.all([...doc.images].map((i) => (i.complete ? null : new Promise((r) => (i.onload = i.onerror = r)))));
      const alto = doc.documentElement.scrollHeight;
      marco.style.height = `${alto}px`;
      const escala = Math.min(290 / 302, maxAlto / alto);
      marco.style.transform = `scale(${escala})`;
      papel.style.width = `${302 * escala}px`;
      await esperar(60);
      papel.style.height = `${alto * escala}px`;
      await esperar(2900);
    },
    async cerrarImpresora() {
      if (impresora) {
        const i = impresora;
        impresora = null;
        await quitarCon(i, 500);
      }
    },
    portada(datos: { cap: string; titulo: string; sub?: string; puntos?: string[] }) {
      if (portada) portada.remove();
      portada = el(
        'esc-portada',
        `${logo() ? `<img src="${logo()}" alt="">` : ''}<div class="esc-cap">${escapar(datos.cap)}</div><h1>${escapar(datos.titulo)}</h1>${datos.sub ? `<div class="esc-sub">${escapar(datos.sub)}</div>` : ''}${
          datos.puntos ? `<ul>${datos.puntos.map((p) => `<li>${escapar(p)}</li>`).join('')}</ul>` : ''
        }<div class="esc-pie">Agroveterinaria La Villa · Manual de la caja</div>`
      );
    },
    async quitarPortada() {
      if (portada) {
        const p = portada;
        portada = null;
        await quitarCon(p, 750);
      }
    },
    lista(r: { x: number; y: number; width: number; height: number }, opciones: string[], activa: number) {
      if (lista) lista.remove();
      lista = el('esc-lista', opciones.map((o, i) => `<div class="esc-op${i === activa ? ' activa' : ''}">${escapar(o)}</div>`).join(''));
      Object.assign(lista.style, { left: `${r.x}px`, top: `${r.y + r.height + 2}px`, minWidth: `${r.width}px` });
      return [...lista.querySelectorAll('.esc-op')].map((o) => {
        const b = (o as HTMLElement).getBoundingClientRect();
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      });
    },
    marcarOpcion(i: number) {
      lista?.querySelectorAll('.esc-op').forEach((o, j) => o.classList.toggle('activa', i === j));
    },
    cerrarLista() {
      lista?.remove();
      lista = null;
    },
    /** Escritorio de Windows (dibujado) con el ícono de la app; devuelve dónde está el ícono */
    escritorio(mostrar: boolean) {
      if (!mostrar) {
        if (escritorio) {
          const e = escritorio;
          escritorio = null;
          quitarCon(e, 850);
        }
        return null;
      }
      const ahora = new Date();
      const hora = new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true }).format(ahora);
      const fecha = new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(ahora);
      escritorio = el(
        'esc-escritorio',
        `<div class="esc-icono" style="left:18px;top:16px"><div class="esc-ico"><svg width="46" height="46" viewBox="0 0 24 24" fill="#e5e7eb" stroke="#9ca3af"><path d="M5 7h14l-1.2 13.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z"/><path d="M3 7h18M9 7V4h6v3" fill="none"/></svg></div>Papelera de reciclaje</div>
         <div class="esc-icono" style="left:18px;top:136px"><div class="esc-ico"><svg width="46" height="46" viewBox="0 0 24 24" fill="#fcd34d" stroke="#b45309"><path d="M3 6h7l2 2h9v11H3z"/></svg></div>Documentos</div>
         <div class="esc-icono" id="esc-icono-app" style="left:18px;top:256px"><div class="esc-ico"><img src="${logo()}" alt=""></div>Veterinaria La Villa</div>
         <div class="esc-barra-tareas"><span></span><span></span><span></span><span></span><span></span><div class="esc-reloj">${hora}<br>${fecha}</div></div>`
      );
      const r = (escritorio.querySelector('#esc-icono-app') as HTMLElement).getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    },
    marcarIcono() {
      escritorio?.querySelector('#esc-icono-app')?.classList.add('marcado');
    },
    /** Otro programa (un chat) delante de la app: lo que "teclea" el lector cae ahí */
    ventana(mostrar: boolean) {
      if (!mostrar) {
        if (ventana) {
          const v = ventana;
          ventana = null;
          quitarCon(v, 500);
        }
        return;
      }
      ventana = el(
        'esc-ventana',
        `<div class="esc-ventana-marco">
           <div class="esc-ventana-barra"><span>Chat · otra ventana</span><span class="esc-ventana-botones"><span>—</span><span>☐</span><span>✕</span></span></div>
           <div class="esc-ventana-cuerpo">
             <div class="esc-ventana-burbuja">Buenas, ¿tiene concentrado para pollos?</div>
             <div class="esc-ventana-campo"><span class="esc-ventana-texto"><span class="esc-ventana-vacio">Escriba un mensaje</span></span><span class="esc-ventana-caret"></span></div>
           </div>
         </div>`
      );
    },
    async ventanaEscribir(texto: string) {
      const campo = ventana?.querySelector('.esc-ventana-texto');
      if (!campo) return;
      campo.textContent = '';
      for (const c of texto) {
        campo.textContent += c;
        await esperar(8);
      }
    },
    aviso(html: string | null) {
      if (aviso) {
        const a = aviso;
        aviso = null;
        quitarCon(a);
      }
      if (html) aviso = el('esc-aviso', `<span style="font-size:30px;line-height:1">💡</span><div>${html}</div>`);
    },
  };
}
