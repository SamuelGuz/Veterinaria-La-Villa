# Plan: Caja con escáner + tickets grandes + app de escritorio local

## Contexto

La veterinaria compró un **lector de código de barras** y una **impresora térmica de 80mm USB**. Hoy el sistema es una app web (React en Cloudflare Pages + Express/Prisma en Fly.io + PostgreSQL en Neon) donde cada movimiento es de **un solo producto**. No existe código de barras en `Producto` (el frontend muestra un `codigo` fantasma que el backend nunca guarda) ni existe el concepto de "venta" con varios renglones ni de ticket.

Lo que pidió el usuario (decidido en la conversación):
- **Escanear para vender** → descontar stock → **imprimir ticket personalizado, grande y legible** (80mm).
- **Escanear para entradas de mercancía** (compras a proveedor).
- **Asignar códigos** a productos existentes escaneándolos.
- **Cantidades**: varias unidades del mismo producto **y venta a granel por peso** (se pesa en báscula normal y se teclean los kg).
- **Datos del ticket editables** en el sistema (nombre, dirección, teléfono, mensaje, logo).
- **Ya no será app web: aplicación de escritorio**, fácil de abrir (.exe), optimizada para PCs de 8 GB.
- **Todo local en la PC** (sin nube) y **todo dentro del .exe**.
- No se da por terminado sin verificación completa.

Consecuencias aceptadas de "todo local": el **bot de WhatsApp deja de funcionar** (necesita servidor público) y se oculta; los datos viven en **una sola PC** → los **respaldos automáticos** pasan a ser obligatorios.

El negocio (Agroveterinaria La Villa) está en Cincelada - Coromoro (Colombia): montos en **pesos colombianos** (sin centavos), NIT en lugar de RFC. El ticket es un **documento de venta no fiscal** (no es factura electrónica DIAN) y lo dice al pie.

Revisión posterior a la implementación: la interfaz se rediseñó para que no se vea "de plantilla". Tipografía IBM Plex incluida en el programa, superficies planas con borde fino, menú agrupado, franjas de cifras y tablas en una sola superficie. Se conservó la paleta verde.

## Decisiones técnicas (con fuente)

| Tema | Decisión | Por qué |
|---|---|---|
| Escritorio | **Electron** (versión estable actual, fijada) | En Windows Tauri usa WebView2 (Chromium) → RAM casi igual (~140-150 MB ambos). Electron trae `webContents.print({silent, deviceName})` y `getPrintersAsync()` probados, y es TS/Node como el resto del proyecto. Tauri requeriría Rust + cableado propio de `PrintAsync` sin ejemplos probados. |
| Base de datos | **SQLite** (archivo en `%APPDATA%`), mismo **Prisma 5** | El backend casi no tiene SQL específico de Postgres: solo 4 usos de `mode: 'insensitive'` y atributos `@db.*`. Se reutilizan todos los servicios. |
| Backend | El Express existente corre **dentro del proceso de Electron** en `127.0.0.1:47321` y **sirve también el frontend** (mismo origen → sin CORS, `BrowserRouter` y `baseURL '/api'` siguen igual) | Mínima reescritura. Puerto fijo para que `localStorage` (token) persista; si está ocupado, se usa un puerto libre (solo pide login de nuevo). |
| Impresión | Ticket en **HTML/CSS propio** → ventana oculta → `webContents.print({ silent:true, deviceName, margins:{marginType:'none'}, pageSize:{width:80000, height:auto-calculada}, dpi })` | Libertad total de diseño (logo, letras grandes). Riesgos conocidos de Electron en modo silencioso (ignora `pageSize`, imprime chiquito a 72 DPI) → se mitigan con márgenes/DPI explícitos, papel 80mm fijado en el driver, botón **"Ticket de prueba"** y respaldo **"con diálogo"** configurable. |
| Escáner | Lectores USB = **teclado (keyboard wedge)**: teclean el código + Enter. **Campo de escaneo grande siempre enfocado** en la caja; sin librerías | Patrón más robusto; también sirve para teclear a mano. Se re-enfoca al cerrar diálogos/ganar foco. |
| Cantidades | Re-escanear = +1 en el mismo renglón; botones +/–; cantidad editable; prefijo **`3*`** + escaneo = 3. Granel: al escanear sale diálogo grande "¿Cuántos kg?" | Patrones estándar de POS (acumular escaneos, cantidad previa). |
| Cantidades decimales | `cantidad`/`cantidadActual` pasan a **Float** redondeado a 3 decimales al guardar; enteros obligatorios si el producto no es granel | `Float` llega al frontend como `number` (Decimal llegaría como string y rompería cálculos en todas las pantallas). |
| Migraciones en runtime | Migrador propio: aplica los `migration.sql` de Prisma (SQLite) en orden, registrando en tabla `_app_migrations` | Evita empaquetar el schema-engine de Prisma CLI. |
| Instalador | **electron-builder NSIS** `oneClick: true`, `perMachine: false` (sin admin), `createDesktopShortcut: true` | Doble clic → instalado con ícono "Veterinaria La Villa" en el escritorio. Sin firma de código → Windows SmartScreen mostrará "Más información → Ejecutar de todas formas" la primera vez. |
| Empaquetado | **esbuild** agrupa main + backend en un JS; `@prisma/client` y `.prisma` quedan externos; motor `query_engine-windows.dll.node` en `asarUnpack` (+ `PRISMA_QUERY_ENGINE_LIBRARY` si hace falta) | Patrón documentado para Prisma ≤6 en Electron. |
| RAM (8 GB) | Una sola ventana, backend en el mismo proceso, **páginas con `React.lazy`** (Recharts y ApexCharts solo cargan en el Dashboard), sin DevTools en producción | Objetivo medido: **< 350 MB** total con la caja abierta. |

## Modelo de datos (`backend/prisma/schema.prisma`)

- `provider = "sqlite"`; quitar todos los `@db.*`; `binaryTargets = ["native"]`.
- `Producto`: + `codigoBarras String? @unique @map("codigo_barras")`, + `ventaGranel Boolean @default(false) @map("venta_granel")` (usa `unidadMedida`, p. ej. "kg").
- `MovimientoInventario.cantidad` e `InventarioActual.cantidadActual` → `Float`. + `ventaId Int?` (relación a `Venta`).
- **Nuevo `Venta`**: `id` (= folio), `fecha`, `usuarioId`, `total Decimal`, `metodoPago` (EFECTIVO/TARJETA/TRANSFERENCIA), `pagoCon Decimal?`, `cambio Decimal?`, `movimientos[]`.
- **Nuevo `ConfiguracionNegocio`** (una fila, id=1): `nombreNegocio`, `direccion?`, `telefono?`, `rfc?`, `mensajePie?`, `logo?` (data URL, ≤300 KB), `mostrarLogo`, `tamanoLetra` (NORMAL/GRANDE/EXTRA, default GRANDE), `impresora?` (nombre del dispositivo), `impresionSilenciosa` (default true), `copias` (default 1).
- Migraciones Postgres actuales → se mueven a `prisma/migrations-postgres-legacy/` (referencia); nueva migración inicial SQLite en `prisma/migrations/`.
- Modelos del bot (`NumeroAutorizado`, etc.) se conservan para no romper compilación.

## Cambios por área

### Backend (`backend/src`)
- `app.ts`: exportar `createApp({ desktop, frontendDir })` y `startServer(port)`; solo autoarrancar si `require.main === module` (sigue funcionando `npm run dev`). En modo escritorio: no montar rutas de WhatsApp ni `initCleanupJobs()`, y servir `frontendDir` con fallback SPA a `index.html`.
- `config/database.ts`: textos "PostgreSQL" → genérico; lanzar error en vez de `process.exit` (en Electron cerraría la app sin mensaje).
- `services/producto.service.ts` y `services/whatsapp.service.ts`: quitar `mode: 'insensitive'` (en SQLite `LIKE` ya ignora mayúsculas en ASCII); búsqueda también por `codigoBarras`; nuevo `getProductoByCodigo(codigo)`; código duplicado → 409 con mensaje claro (Prisma P2002).
- **Nuevo `services/venta.service.ts`**: `createVenta` en `prisma.$transaction` interactiva: valida producto activo, stock suficiente por renglón (sumando renglones repetidos), entero vs. granel; crea `Venta` + movimientos `VENTA` (con `ventaId`) + descuenta `InventarioActual`; calcula total y cambio en el servidor. Si algo falla, no se escribe nada. `getVentas` (por rango de fechas) y `getVentaById` (con renglones, para reimprimir).
- `services/movimiento.service.ts`: nuevo `createMovimientosLote` (entrada de mercancía: N renglones `COMPRA` con proveedor + factura, una transacción); reglas de decimales para granel.
- **Nuevo `services/configuracion.service.ts`**: `get` (crea la fila por defecto si no existe) y `update`.
- `services/auth.service.ts` + rutas: `GET /auth/setup-status` y `POST /auth/setup` (crea el primer ADMIN **solo** si no hay usuarios). El registro público sigue deshabilitado como hoy.
- Validadores Zod nuevos/ajustados: `venta.validator.ts`, `configuracion.validator.ts`, producto (`codigoBarras`, `ventaGranel`), movimiento (cantidad decimal, esquema de lote).
- Rutas nuevas: `GET /api/productos/codigo/:codigo`, `POST/GET /api/ventas`, `GET /api/ventas/:id`, `POST /api/movimientos/lote`, `GET/PUT /api/configuracion`.

### Frontend (`frontend/src`)
- **`pages/Caja.tsx`** (pantalla principal, primera del menú):
  - Campo de escaneo XL siempre enfocado. El Enter busca primero por código en el catálogo cargado en memoria (`Map`), y si no hay coincidencia busca por nombre.
  - Lista de renglones con letra grande: nombre, cantidad con +/–, precio y subtotal. Total gigante.
  - Si el código no existe: diálogo "Código 750… no registrado" con dos opciones, **Asignar a producto existente** (buscador) o **Crear producto** (código ya llenado).
  - Producto granel: diálogo numérico grande de kg.
  - **Cobrar (F2)**: método de pago; si es efectivo, "pagó con" y el cambio en grande. Al confirmar se registra la venta, se imprime el ticket y la caja queda limpia lista para el siguiente cliente. Atajos: Esc cancela el diálogo, Supr quita el renglón seleccionado.
- **`pages/EntradaMercancia.tsx`**: mismo escáner y lista. Pide proveedor y número de factura; costo unitario prellenado con `precioCompra` y editable. Confirmar hace `POST /movimientos/lote`.
- **`pages/Ventas.tsx`**: historial por fecha (folio, hora, total, método) y botón **Reimprimir**.
- **`pages/Configuracion.tsx`**: datos del negocio, logo (subir/quitar), tamaño de letra y **vista previa en vivo del ticket**. Impresora: lista de `getPrintersAsync`, silencioso o con diálogo, copias y **Ticket de prueba**. Respaldos: crear ahora, abrir carpeta y restaurar.
- Componentes compartidos:
  - `components/pos/ScanInput.tsx`.
  - `components/pos/cart.ts`: reducer puro con agregar, incrementar, multiplicador `3*`, granel, quitar y totales (con pruebas unitarias).
  - `components/ticket/Ticket.tsx` y `ticketHtml.ts`: `renderToStaticMarkup`, CSS embebido y logo en data URL.
  - `lib/desktop.ts`: puente tipado a `window.desktop`. En navegador (desarrollo) usa un iframe con `window.print()`.
- **Diseño del ticket (80mm)**:
  - Solo negro puro (la térmica no imprime grises) y fuente sans del sistema en negrita.
  - Nombre del negocio ~22pt; cada producto en bloque con nombre en ~14pt negrita (se parte en líneas, nunca se corta) y debajo `3 x $45.00 …… $135.00` (granel: `1.500 kg x $60.00/kg`); **TOTAL ~26pt**.
  - Lleva folio, fecha y hora, quién atendió, método de pago y pagó con/cambio.
  - Al pie: mensaje personalizado y "Este documento no es una factura electrónica de venta", más espacio en blanco final para el cortador.
  - El tamaño de letra escala ×1.0 / ×1.15 / ×1.3.
- `pages/Productos.tsx`: campo "Código de barras" (se escanea dentro), casilla "Se vende a granel" + unidad; columna y búsqueda por código. `pages/Inventario.tsx` y `pages/Movimientos.tsx`: `codigo` fantasma pasa a `codigoBarras`; cantidades con decimales para granel. `lib/api.ts`: tipos y APIs nuevas.
- `App.tsx`: rutas nuevas con `React.lazy`; primera vez (sin usuarios) aparece la pantalla "Crear administrador". `Sidebar.tsx`: Caja, Entrada de mercancía y Ventas arriba, Configuración abajo; se oculta "WhatsApp Bot".

### Escritorio (nuevo `desktop/`)
- `src/main.ts`:
  - Instancia única (`requestSingleInstanceLock`).
  - Rutas en `app.getPath('userData')`: `veterinaria.db`, `config.json` con `JWT_SECRET` generado al primer arranque.
  - Fija las variables de entorno, ejecuta el migrador, arranca el backend y abre una `BrowserWindow` maximizada a `http://127.0.0.1:<puerto>/`.
  - Muestra pantalla de error amigable si algo falla al arrancar.
- `src/preload.ts`: `contextBridge` con lista blanca `printTicket(html, opts)`, `listPrinters()`, `backupNow()`, `openBackupsFolder()`, `restoreBackup()`, `appInfo()`. `contextIsolation: true`, `nodeIntegration: false`, y se verifica el origen del emisor en cada IPC.
- `src/printing.ts`: carga el HTML en una ventana oculta, espera a que cargue (incluidas las imágenes) e imprime en silencio o con diálogo. También expone `printToPDF` para vista previa y pruebas.
- `src/migrate.ts`, `src/backup.ts`:
  - Respaldo automático al abrir la app (máximo uno por día) con `VACUUM INTO` en `Documentos\Veterinaria La Villa\Respaldos\`; se conservan los últimos 30.
  - Restaurar: elegir un `.db`, validarlo, sacar un respaldo previo del actual, reemplazar y reiniciar.
- `scripts/build.mjs` (esbuild), `electron-builder.yml` (NSIS per-user, ícono desde `frontend/utils/Logo.png` → `.ico`, `asarUnpack` del motor Prisma, frontend en `resources/frontend`).
- `package.json` con scripts: `dev` (backend + frontend compilados y Electron), `dist` (genera el `.exe`), `test:e2e`.

### Migración de datos actuales (una vez)
- `backend/scripts/export-neon-to-sqlite.ts` (dependencia de desarrollo `pg`): lee Neon (URL que el usuario dará en su momento) y escribe un `veterinaria.db` con todas las tablas, incluidos usuarios con sus contraseñas ya cifradas.
- Imprime un **reporte de diferencias de stock**: `inventario_actual` contra lo que suman los movimientos. Sirve porque hoy el bot de WhatsApp registra movimientos **sin actualizar el stock**, mientras que la web sí lo actualiza; hay que revisarlo antes de confiar en el stock importado.
- En la PC de la caja: Configuración → **Restaurar respaldo** → elegir ese `.db` (es el mismo mecanismo que los respaldos).

## Fuera de alcance (v1)
Factura electrónica DIAN; báscula etiquetadora (códigos que empiezan con 2); cancelación/devolución de ventas ya cobradas (se corrige con un AJUSTE); descuentos e IVA desglosado; cajón de dinero; varias PCs compartiendo datos; firma de código del `.exe`; auto-actualización. Los archivos de despliegue en la nube (Fly, Docker, Pages) quedan en el repo sin tocar (se mencionan como obsoletos, no se borran).

## Ejecución por fases (cada una con su verificación)

Trabajo en rama `feature/caja-escritorio`. Primer paso: guardar este diseño en `docs/superpowers/specs/2026-12-03-caja-escritorio-design.md`. No se hace commit sin que lo pidas.

1. **Backend a SQLite + modelos nuevos.** Agregar **Vitest + supertest** (dev) con base SQLite temporal por prueba. TDD con estas pruebas:
   - Búsqueda por código y 409 si el código está duplicado.
   - Venta de varios renglones: stock descontado, total y cambio correctos, folio consecutivo.
   - **Stock insuficiente → 400 y nada escrito** (rollback).
   - Granel 1.5 kg se acepta; 1.5 en producto por unidad se rechaza.
   - El lote de entrada suma stock.
   - Configuración por defecto.
   - Setup del primer admin (solo con 0 usuarios).
   - El migrador sobre base vacía funciona y es idempotente.

   → verificar: `npm test` todo en verde y `npm run build` sin errores.
2. **Frontend** (Caja, Entrada, Ventas, Configuración, Productos) contra el backend local en el navegador. Pruebas unitarias del reducer del carrito (incremento, `3*`, granel, totales).
   → verificar: `npm run build` (tsc + vite) limpio y pruebas en verde.
3. **Shell Electron** (arranque, migraciones, impresión, respaldos). **Pruebas E2E con Playwright `_electron`** sobre la app real:
   - Login y creación del primer admin.
   - Simular el escáner tecleando un código con 5 ms entre teclas + Enter: el producto entra a la lista, re-escanear lo incrementa y `3*` también.
   - Granel 1.25 kg.
   - Código desconocido → crear producto.
   - Cobrar en efectivo con cambio: verificar en la base el stock y la venta.
   - Reimprimir desde Ventas.
   - Entrada de mercancía que sube el stock.
   - Respaldo creado y restaurado.

   El ticket se genera con **el mismo HTML y ajustes en `printToPDF` a 80mm**, se convierte a PNG y **se revisa visualmente** (tamaños, cortes de línea, nombres largos, granel, logo).
   → verificar: E2E en verde y capturas del ticket revisadas.
4. **Instalador** (`npm run dist`):
   - Instalarlo en esta PC (por usuario) y abrirlo desde el ícono del escritorio.
   - Repetir el E2E contra el `.exe` instalado.
   - Medir RAM con `Get-Process` (suma de procesos de la app; objetivo < 350 MB) y tiempo de arranque.
   - Probar cerrar y reabrir: los datos persisten.

   → verificar: números de RAM y arranque reportados, y E2E en verde sobre el instalado.
5. **Importar datos de Neon** (cuando me pases la URL) → restaurar en la app → revisar conteos y el reporte de stock.
6. **Prueba con el hardware real en la PC de la caja (contigo).** Aquí no hay impresora térmica conectada (solo PDF/XPS), así que esto no lo puedo comprobar por mi cuenta. Checklist:
   - Driver de la impresora con papel 80mm.
   - Elegir la impresora en Configuración y sacar el **Ticket de prueba**.
   - Escanear productos reales: código EAN completo y sufijo Enter (configurable en el lector).
   - Venta completa con ticket impreso y cortado.
   - Si en modo silencioso sale chico o en blanco: ajustar DPI/tamaño o usar "con diálogo".

## Verificación (resumen)
- Automática: backend `npm test`; frontend con pruebas del carrito y `npm run build`; `desktop` con `npm run test:e2e` (Playwright Electron) contra el código en desarrollo **y** contra el `.exe` instalado.
- Visual: PNG del ticket a 80mm generado por la misma ruta de impresión.
- Rendimiento: RAM y tiempo de arranque medidos en esta PC.
- Hardware: checklist de la fase 6 en la PC de la caja. Solo cuando pase se da por terminado al 100%.

## Riesgos
- Impresión silenciosa de Electron con drivers térmicos (tamaño/DPI). Mitigación: ticket de prueba, ajustes explícitos y modo "con diálogo".
- Empaquetar el motor de Prisma en Electron. Mitigación: `asarUnpack` + `PRISMA_QUERY_ENGINE_LIBRARY`, probado en la fase 4 sobre el `.exe` real.
- Datos en una sola PC. Mitigación: respaldo diario automático; recomendar que la carpeta de respaldos esté en OneDrive o USB.

## Fuentes
- Escáner USB como teclado: [Zebra Keyboard Wedge](https://docs.zebra.com/us/en/scanners/general/sm72-ig/keyboard-wedge-interface.html), [onScan.js](https://unpkg.com/onscan.js@1.5.2/README.md)
- Cantidades en POS: [Striven – acumular escaneos](https://striven.atlassian.net/wiki/spaces/SD/pages/2687959045/Accumulate+scanned+items+in+POS), [Moneris – cantidad antes de escanear](https://mymorris.moneris.com/help/en_CA/moneris_pos/conducting_a_sale/adjusting_product_quantities.htm)
- Ticket 80mm con CSS: [MDN Printing](https://developer.mozilla.org/docs/Web/CSS/Guides/Media_queries/Printing), [react-to-print](https://github.com/rluncasu/react-to-print)
- Problemas de impresión silenciosa en Electron: [electron#31705](https://github-redirect.dependabot.com/electron/electron/issues/31705), [electron#39179](https://github-redirect.dependabot.com/electron/electron/issues/39179), [electron-pos-printer](https://npmjs.com/package/electron-pos-printer)
- WebUSB en Windows requiere Zadig (descartado): [WebUSBReceiptPrinter](https://www.github.com/NielsLeenheer/WebUSBReceiptPrinter), [WebZLP driver conflicts](https://cellivar.github.io/WebZLP/docs/windows_driver)
- Electron vs Tauri en Windows: [tauri#5889](https://github.com/tauri-apps/tauri/issues/5889), [tech-insider 2026](https://tech-insider.org/tauri-vs-electron-desktop-app-framework-2026/)
- Tauri sin impresión silenciosa nativa: [WebView2 PrintAsync](https://learn.microsoft.com/es-es/microsoft-edge/webview2/how-to/print)
- Prisma en Electron: [Prisma engines](https://www.prisma.io/docs/orm/v6/more/internals/engines), [Prisma migrate en Electron](https://dev.to/awohletz/running-prisma-migrate-in-an-electron-app-1ehm), [electron-prisma](https://github.com/florianbepunkt/electron-prisma)
- Instalador NSIS: [electron-builder NSIS](https://electron.build/configuration/nsis)
