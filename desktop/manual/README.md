# Manual de uso con videos

Cada capítulo de `capitulos/` abre la app real con una tienda de muestra, la maneja con un puntero
visible, narra con voz y arma un video con subtítulos. El lector de códigos y la impresora son
simulados: no se imprime nada de verdad y no se toca la base de datos real (cada capítulo usa una
carpeta temporal).

## Requisitos (una vez)

- Python 3 con `edge-tts` para la voz (necesita internet al generar la voz; el texto narrado no lleva datos privados):

  ```
  python -m venv manual/.venv
  manual/.venv/Scripts/pip install edge-tts==7.4.2
  ```

- `npm install` en `desktop/` (trae `ffmpeg-static` y `ffprobe-static`).

## Generar

Desde `desktop/`:

```
npm run manual          # graba los 18 capítulos (~1 hora) y arma el sitio y el PDF
npm run manual:grabar   # solo grabar
npm run manual:sitio    # solo armar el sitio y el PDF con los videos ya grabados
npx playwright test -c manual/playwright.config.ts 11-   # grabar un solo capítulo
```

Resultado en `manual/salida/` (no se sube al repositorio):

- `videos/`: un `.mp4` (1600×1000, voz y subtítulos ya dentro), su portada `.jpg`, los subtítulos `.vtt` y un `.json` con los pasos.
- `capturas/`: fotos de pantalla para el manual escrito.
- `sitio/`: el manual completo (`index.html`, una página por capítulo, instalación, preguntas frecuentes y `manual.pdf`).

El instalador (`npm run dist`) mete `manual/salida/sitio` dentro de la app; se abre desde el menú **Ayuda**.
Por eso hay que correr `npm run manual` antes de `npm run dist`.

## Cómo está hecho

- `lib/director.ts`: dirige un capítulo (narrar, apuntar, clic, escribir, escanear, imprimir, fotos, armar el video).
- `lib/escena.ts`: la capa que se dibuja encima de la app al grabar (puntero, recuadro amarillo, teclas, lector, impresora, portadas).
- `lib/voz.ts`: voz `es-CO-SalomeNeural` con edge-tts. En el texto, `{F2|efe dos}` muestra «F2» en el subtítulo y dice «efe dos».
- `lib/grabadora.ts` y `lib/montaje.ts`: graban la pantalla y arman el video con ffmpeg.
- `lib/datos.ts`: la tienda de muestra (productos, proveedores, ventas del día).
- `sitio/generar.mjs` y `sitio/pdf.cjs`: arman el manual HTML y el PDF.
