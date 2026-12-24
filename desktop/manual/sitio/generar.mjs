// Arma el manual de uso (páginas HTML) con los videos ya grabados.
// Uso: node manual/sitio/generar.mjs   (desde desktop/; antes se graban los videos)
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ffmpeg = require('ffmpeg-static');

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const MANUAL = path.dirname(AQUI);
const DESKTOP = path.dirname(MANUAL);
const SALIDA = path.join(MANUAL, 'salida');
const VIDEOS = path.join(SALIDA, 'videos');
const CAPTURAS = path.join(SALIDA, 'capturas');
const SITIO = path.join(SALIDA, 'sitio');
const VERSION = JSON.parse(fs.readFileSync(path.join(DESKTOP, 'package.json'), 'utf8')).version;
const INSTALADOR = `Veterinaria-La-Villa-Instalador-${VERSION}.exe`;
const NEGOCIO = 'Agroveterinaria La Villa';

const PARTES = [
  { titulo: 'Vender en la caja', desde: 1, hasta: 6 },
  { titulo: 'Productos e inventario', desde: 7, hasta: 11 },
  { titulo: 'Consultas y catálogo', desde: 12, hasta: 15 },
  { titulo: 'Ajustes, respaldos y problemas', desde: 16, hasta: 18 },
  { titulo: 'Muchos productos de una vez', desde: 19, hasta: 19 },
  { titulo: 'Kilo, libra, gramo, ml y cc', desde: 20, hasta: 20 },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// «comillas» → negrita, como los nombres de botones en pantalla
const conBotones = (s) => esc(s).replace(/«([^»]+)»/g, '<b>«$1»</b>');
const duracion = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`);

function capitulos() {
  if (!fs.existsSync(VIDEOS)) throw new Error('No hay videos: primero grabe el manual (npx playwright test -c manual/playwright.config.ts)');
  const lista = fs
    .readdirSync(VIDEOS)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(VIDEOS, f), 'utf8')))
    .filter((c) => fs.existsSync(path.join(VIDEOS, c.video)))
    .sort((a, b) => a.numero - b.numero);
  if (!lista.length) throw new Error('No hay capítulos grabados');
  return lista;
}

// El video dice las cosas en frases cortas: se juntan en párrafos para leerlas
function parrafos(c) {
  const cabecera = `Capítulo ${c.numero}. ${c.titulo}.`;
  // El "$" no se separa de su número al partir la línea
  let texto = c.transcripcion.join(' ').replace(/\s+/g, ' ').trim().replace(/\$ (?=\d)/g, '$ ');
  if (texto.startsWith(cabecera)) texto = texto.slice(cabecera.length).trim();
  // Una oración termina en . ! ? seguido de espacio o del final (así "$ 104.000" no se parte)
  const oraciones = (texto.match(/.+?(?:[.!?]+["»”]?(?=\s|$)|$)/g) ?? [texto]).map((o) => o.trim());
  const salida = [];
  for (let i = 0; i < oraciones.length; i += 3) salida.push(oraciones.slice(i, i + 3).join(' ').trim());
  return salida;
}

const ICONO_RELOJ =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICONO_PLAY =
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="12" fill="rgba(0,0,0,.55)"/><path d="M10 8l6 4-6 4z" fill="#fff"/></svg>';

function pagina({ titulo, cuerpo, raiz = '', clase = '' }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} · Manual de ${NEGOCIO}</title>
<link rel="stylesheet" href="${raiz}estilos.css">
</head>
<body class="${clase}">
<header class="barra">
  <a class="marca" href="${raiz}index.html"><img src="${raiz}logo.png" alt="" width="44" height="44"><span><b>Manual de uso</b><small>${NEGOCIO}</small></span></a>
  <nav><a href="${raiz}index.html">Todos los temas</a><a href="${raiz}instalacion.html">Instalar</a><a href="${raiz}preguntas.html">Preguntas</a></nav>
</header>
<main>
${cuerpo}
</main>
<footer class="pie">${NEGOCIO} · Manual de la caja · Versión ${VERSION}</footer>
</body>
</html>
`;
}

const foto = (archivo) => `fotos/${archivo.replace(/\.png$/, '.jpg')}`;

function tarjeta(c) {
  // Miniatura: una foto de la app en ese tema (la portada del video repite el título)
  const miniatura = c.capturas.length ? foto(c.capturas[0].archivo) : `videos/${c.portada}`;
  return `<a class="tarjeta" href="${c.id}.html">
  <span class="miniatura"><img src="${miniatura}" alt="" loading="lazy">${ICONO_PLAY}</span>
  <span class="texto">
    <span class="numero">Capítulo ${c.numero}</span>
    <span class="titulo">${esc(c.titulo)}</span>
    <span class="resumen">${esc(c.resumen)}</span>
    <span class="tiempo">${ICONO_RELOJ} ${duracion(c.duracion)}</span>
  </span>
</a>`;
}

function inicio(caps) {
  const partes = PARTES.map((p) => {
    const suyos = caps.filter((c) => c.numero >= p.desde && c.numero <= p.hasta);
    if (!suyos.length) return '';
    return `<section class="parte"><h2>${esc(p.titulo)}</h2><div class="rejilla">${suyos.map(tarjeta).join('\n')}</div></section>`;
  }).join('\n');
  const total = caps.reduce((s, c) => s + c.duracion, 0);
  return pagina({
    titulo: 'Inicio',
    clase: 'inicio',
    cuerpo: `<section class="portada">
  <div>
    <h1>Cómo usar la caja de ${NEGOCIO}</h1>
    <p class="entrada">Cada tema tiene un video corto, con voz y subtítulos, que muestra paso a paso cómo se hace. Haga clic en un tema y mire el video. Debajo de cada video están los pasos por escrito.</p>
    <p class="botones"><a class="boton" href="${caps[0].id}.html">${ICONO_PLAY} Empezar por el capítulo 1</a><a class="boton secundario" href="manual.pdf" download="Manual ${NEGOCIO}.pdf">Guardar el manual en PDF</a></p>
    <p class="nota">${caps.length} videos · ${Math.round(total / 60)} minutos en total. Puede verlos las veces que quiera.</p>
  </div>
</section>
<section class="consejos">
  <div><b>Para pausar</b> un video, haga clic sobre él o presione la barra espaciadora.</div>
  <div><b>Para verlo más grande</b>, haga doble clic sobre el video. Para salir, presione Esc.</div>
  <div><b>¿Primera vez?</b> Vea primero <a href="instalacion.html">cómo instalar la app</a>.</div>
</section>
${partes}
<section class="parte"><h2>Más ayuda</h2><div class="enlaces">
  <a href="instalacion.html"><b>Instalar la app</b><span>Instalación, primer ingreso, lector e impresora.</span></a>
  <a href="preguntas.html"><b>Preguntas frecuentes</b><span>Internet, contraseña, datos, devoluciones y más.</span></a>
</div></section>`,
  });
}

function paginaCapitulo(c, anterior, siguiente) {
  const fotos = c.capturas
    .map((f) => `<figure><img src="fotos/${f.archivo.replace(/\.png$/, '.jpg')}" alt="${esc(f.titulo)}" loading="lazy"><figcaption>${esc(f.titulo)}</figcaption></figure>`)
    .join('\n');
  const texto = parrafos(c).map((p) => `<p>${esc(p)}</p>`).join('\n');
  const nav = `<nav class="navegar">
  ${anterior ? `<a class="boton secundario" href="${anterior.id}.html">← Capítulo ${anterior.numero}</a>` : '<span></span>'}
  <a class="boton secundario" href="index.html">Todos los temas</a>
  ${siguiente ? `<a class="boton" href="${siguiente.id}.html">Capítulo ${siguiente.numero} →</a>` : '<span></span>'}
</nav>`;
  return pagina({
    titulo: `Capítulo ${c.numero}: ${c.titulo}`,
    clase: 'capitulo',
    cuerpo: `<p class="miga"><a href="index.html">← Todos los temas</a></p>
<h1><span class="numero">Capítulo ${c.numero}</span>${esc(c.titulo)}</h1>
<p class="entrada">${esc(c.resumen)}</p>
<div class="video"><video controls preload="metadata" poster="videos/${c.portada}" src="videos/${c.video}"></video></div>
<p class="tiempo">${ICONO_RELOJ} Dura ${duracion(c.duracion)}. Tiene voz y subtítulos.</p>
<section class="recordar"><h2>Para recordar</h2><ul>${c.puntos.map((p) => `<li>${conBotones(p)}</li>`).join('')}</ul></section>
${fotos ? `<section><h2>En fotos</h2><div class="fotos">${fotos}</div></section>` : ''}
<details class="transcripcion"><summary>Leer lo que dice el video</summary>${texto}</details>
${nav}`,
  });
}

const INSTALACION = [
  {
    titulo: 'Instalar la app (solo la primera vez)',
    pasos: [
      `Copie el archivo <b>${INSTALADOR}</b> a la computadora de la caja, por ejemplo con una memoria USB.`,
      'Haga doble clic sobre el archivo.',
      'Si Windows muestra <b>«Windows protegió su PC»</b>, haga clic en <b>«Más información»</b> y luego en <b>«Ejecutar de todas formas»</b>. Ese aviso es normal: sale con los programas nuevos.',
      'La instalación se hace sola, en menos de un minuto. No pide contraseña de Windows.',
      'Al terminar, la app se abre, y en el escritorio queda el ícono verde <b>«Veterinaria La Villa»</b>. Desde ahí la abre siempre, con doble clic.',
    ],
  },
  {
    titulo: 'La primera vez que la abre: crear el administrador',
    pasos: [
      'La primera vez sale la pantalla <b>«Bienvenido»</b>, para crear la cuenta del administrador.',
      'Escriba su nombre, un correo (con él va a entrar) y una contraseña de mínimo 6 letras o números. Repita la contraseña.',
      'Haga clic en <b>«Crear administrador y entrar»</b>.',
      '<b>Anote el correo y la contraseña en un lugar seguro.</b> Los va a necesitar cada vez que entre.',
    ],
  },
  {
    titulo: 'Conectar el lector y la impresora',
    pasos: [
      '<b>Lector de código de barras:</b> conéctelo a un puerto USB. No hay que instalar nada: funciona como un teclado. Pruébelo en la Caja, pasando un producto.',
      '<b>Impresora de tickets (térmica de 80 mm):</b> conéctela por USB, póngale el rollo de papel y préndala.',
      'En la app, entre a <b>Configuración</b>. En «Impresora» debe salir <b>«Automática: térmica USB conectada»</b>.',
      'Haga clic en <b>«Imprimir ticket de prueba»</b> y revise que se lea bien. Vea el <a href="16-configuracion-del-ticket.html">capítulo 16</a>.',
    ],
  },
  {
    titulo: 'Instalar una versión nueva',
    pasos: [
      'Cierre la app.',
      'Haga doble clic en el instalador nuevo, igual que la primera vez.',
      '<b>Sus datos no se borran:</b> productos, ventas y configuración quedan como estaban.',
    ],
  },
];

const PREGUNTAS = [
  ['¿Necesito internet para usar la app?', 'No. La app funciona completa sin internet. Todos los datos están en esta computadora.'],
  [
    '¿Dónde quedan guardados mis datos?',
    'En esta computadora. Además, la app hace un respaldo cada día en la carpeta <b>Documentos › Veterinaria La Villa › Respaldos</b>. Copie esa carpeta a una memoria USB o a OneDrive de vez en cuando. Vea el <a href="17-respaldos.html">capítulo 17</a>.',
  ],
  [
    'Se me olvidó la contraseña, ¿qué hago?',
    'Por ahora la app no tiene un botón para recuperarla. Pida ayuda a la persona que le instaló la app. Por eso es importante anotarla en un lugar seguro.',
  ],
  ['El lector pita pero no aparece nada', 'Casi siempre hay otra ventana adelante (WhatsApp, el navegador…) y el código se fue para allá. Haga clic en la app, por ejemplo en el recuadro de escaneo arriba en la Caja, y vuelva a pasar el producto. Si el código quedó escrito en la otra ventana, bórrelo allá. Vea el <a href="18-si-algo-falla.html">capítulo 18</a>.'],
  ['El ticket no salió', 'La venta sí quedó guardada. Revise el papel y la tapa de la impresora, y haga clic en <b>«Reimprimir ticket»</b>. También puede reimprimir cualquier venta desde <b>Ventas</b>.'],
  [
    'Un cliente devolvió un producto',
    'Las ventas no se borran. Devuelva el producto al inventario con <b>Ajustar existencia</b> (en Productos, clic en la existencia) y el motivo <b>«Corrección de un error»</b>. Vea el <a href="11-ajustar-existencia.html">capítulo 11</a>.',
  ],
  ['¿El ticket sirve como factura electrónica?', 'No. El ticket es un comprobante de la venta para el cliente, y así lo dice al final: «Este documento no es una factura electrónica de venta».'],
  [
    '¿Cómo cargo muchos productos de una vez?',
    'Con Excel. En <b>Productos</b>, haga clic en <b>«Exportar a Excel»</b>: sale una plantilla con todos sus productos. Cambie precios o agregue una fila por cada producto nuevo, guarde el archivo y haga clic en <b>«Importar desde Excel»</b>. Antes de guardar, la app le muestra qué productos se crean, cuáles cambian y cuáles filas tienen problemas. Vea el <a href="19-productos-en-excel.html">capítulo 19</a>.',
  ],
  [
    '¿Cómo vendo por libra, por gramo, por mililitro o por cc?',
    'Al crear o editar el producto, en <b>«¿Cómo se vende?»</b> elija la medida: <b>Se cuenta</b> (por unidad, también las dosis), <b>Se pesa</b> (kilo, libra o gramo) o <b>Se mide</b> (mililitro o cc, para líquidos). En la Caja, la app le pregunta cuántos lleva en esa medida. Los líquidos se compran en <b>«Frasco»</b>. Vea el <a href="20-unidades-de-medida.html">capítulo 20</a>.',
  ],
  ['¿Cuánto debo escribir en «Costo»: lo de una unidad o lo de la caja?', 'Si lo compra por caja o por bulto, elija «Caja» o «Bulto» y escriba lo que le costó la caja o el bulto completo. La app calcula sola cuánto le cuesta cada unidad o cada kilo. Vea el <a href="09-productos.html">capítulo 9</a>.'],
  ['¿Puedo usar la app en dos computadoras?', 'No. Los datos viven en una sola computadora, la de la caja.'],
  ['La app se cerró o se ve rara', 'Ciérrela y vuelva a abrirla con doble clic en el ícono del escritorio. Sus datos no se pierden.'],
];

function instalacion() {
  return pagina({
    titulo: 'Instalar la app',
    cuerpo: `<p class="miga"><a href="index.html">← Todos los temas</a></p>
<h1>Instalar la app</h1>
<p class="entrada">Esto se hace una sola vez, en la computadora de la caja.</p>
${INSTALACION.map((s) => `<section class="pasos"><h2>${s.titulo}</h2><ol>${s.pasos.map((p) => `<li>${p}</li>`).join('')}</ol></section>`).join('\n')}
<p class="botones"><a class="boton" href="01-conozca-la-app.html">Siguiente: conozca la app →</a></p>`,
  });
}

function preguntas() {
  return pagina({
    titulo: 'Preguntas frecuentes',
    cuerpo: `<p class="miga"><a href="index.html">← Todos los temas</a></p>
<h1>Preguntas frecuentes</h1>
${PREGUNTAS.map(([p, r]) => `<details class="pregunta"><summary>${esc(p)}</summary><p>${r}</p></details>`).join('\n')}`,
  });
}

// Todo junto, para el PDF (sin videos: fotos, pasos y lo que dice cada video)
function imprimible(caps) {
  const indice = caps.map((c) => `<li><span>Capítulo ${c.numero}. ${esc(c.titulo)}</span></li>`).join('');
  const temas = caps
    .map(
      (c) => `<section class="tema">
<h2><span class="numero">Capítulo ${c.numero}</span>${esc(c.titulo)}</h2>
<p class="entrada">${esc(c.resumen)}</p>
<div class="recordar"><h3>Para recordar</h3><ul>${c.puntos.map((p) => `<li>${conBotones(p)}</li>`).join('')}</ul></div>
${c.capturas.map((f) => `<figure><img src="fotos/${f.archivo.replace(/\.png$/, '.jpg')}" alt=""><figcaption>${esc(f.titulo)}</figcaption></figure>`).join('')}
<h3>Paso a paso</h3>
${parrafos(c).map((p) => `<p>${esc(p)}</p>`).join('')}
</section>`
    )
    .join('\n');
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Manual de uso · ${NEGOCIO}</title><link rel="stylesheet" href="estilos.css"></head>
<body class="imprimible">
<section class="tapa"><img src="logo.png" alt="" width="140" height="140"><h1>Manual de uso de la caja</h1><p>${NEGOCIO}</p><p class="nota">Versión ${VERSION}. Los videos de cada tema están en la app, en el menú <b>Ayuda</b>.</p></section>
<section class="tema"><h2>Contenido</h2><ol class="indice"><li><span>Instalar la app</span></li>${indice}<li><span>Preguntas frecuentes</span></li></ol></section>
<section class="tema"><h2>Instalar la app</h2>${INSTALACION.map((s) => `<h3>${s.titulo}</h3><ol>${s.pasos.map((p) => `<li>${p}</li>`).join('')}</ol>`).join('')}</section>
${temas}
<section class="tema"><h2>Preguntas frecuentes</h2>${PREGUNTAS.map(([p, r]) => `<h3>${esc(p)}</h3><p>${r}</p>`).join('')}</section>
</body></html>`;
}

function copiar(desde, hasta) {
  fs.mkdirSync(path.dirname(hasta), { recursive: true });
  fs.copyFileSync(desde, hasta);
}

function main() {
  const caps = capitulos();
  fs.rmSync(SITIO, { recursive: true, force: true });
  fs.mkdirSync(path.join(SITIO, 'videos'), { recursive: true });
  fs.mkdirSync(path.join(SITIO, 'fotos'), { recursive: true });

  for (const c of caps) {
    copiar(path.join(VIDEOS, c.video), path.join(SITIO, 'videos', c.video));
    copiar(path.join(VIDEOS, c.portada), path.join(SITIO, 'videos', c.portada));
    for (const f of c.capturas) {
      const origen = path.join(CAPTURAS, f.archivo);
      if (!fs.existsSync(origen)) throw new Error(`Falta la foto ${f.archivo}`);
      const destino = path.join(SITIO, 'fotos', f.archivo.replace(/\.png$/, '.jpg'));
      execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', origen, '-vf', 'scale=1440:-2', '-q:v', '4', destino]);
    }
  }
  copiar(path.join(AQUI, 'estilos.css'), path.join(SITIO, 'estilos.css'));
  copiar(path.join(DESKTOP, '..', 'frontend', 'utils', 'Logo.png'), path.join(SITIO, 'logo.png'));

  const escribir = (nombre, html) => fs.writeFileSync(path.join(SITIO, nombre), html, 'utf8');
  escribir('index.html', inicio(caps));
  escribir('instalacion.html', instalacion());
  escribir('preguntas.html', preguntas());
  escribir('imprimible.html', imprimible(caps));
  caps.forEach((c, i) => escribir(`${c.id}.html`, paginaCapitulo(c, caps[i - 1], caps[i + 1])));

  const faltan = [...Array(20)].map((_, i) => i + 1).filter((n) => !caps.some((c) => c.numero === n));
  console.log(`Manual listo en ${path.relative(DESKTOP, SITIO)}: ${caps.length} capítulos${faltan.length ? ` (faltan: ${faltan.join(', ')})` : ''}`);
}

main();
