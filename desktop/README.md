# Veterinaria La Villa — App de escritorio (Caja)

Programa para Windows con caja por código de barras, tickets de 80 mm, inventario y respaldos.
Todo funciona **en la misma PC, sin internet**: los datos viven en un archivo local (SQLite).
Montos en pesos colombianos; el ticket no es factura electrónica (DIAN) y así lo indica al pie.

## 1. Generar el instalador (desarrollo)

Requisitos: Node.js 22 y Windows 10/11.

```bash
cd backend  && npm install
cd ../frontend && npm install
cd ../desktop  && npm install
npm run dist
```

Resultado: `desktop/release/Veterinaria-La-Villa-Instalador-<versión>.exe`.

## 2. Instalar en la PC de la caja

1. Copia el instalador a la PC (USB) y dale doble clic.
2. No pide permisos de administrador. Queda el ícono **Veterinaria La Villa** en el escritorio.
3. Como el instalador no está firmado, la primera vez Windows puede mostrar *"Windows protegió su PC"*:
   clic en **Más información → Ejecutar de todas formas**.
4. Al abrir por primera vez:
   - **Base nueva:** pide crear la cuenta del administrador.
   - **Traer los datos de la versión web:** ver la sección 5.

## 3. Impresora térmica de 80 mm

1. Instala el driver del fabricante y conéctala por USB.
2. En Windows → *Impresoras y escáneres* → la impresora → *Preferencias de impresión*:
   papel **80 mm (72 mm imprimible)**, rollo continuo y corte automático al final del documento, si lo tiene.
3. En la app: **Configuración → Impresora de tickets**. Elige la impresora y pulsa **Imprimir ticket de prueba**.
4. Si el ticket sale muy chico, cortado o en blanco, desmarca **"Imprimir directo, sin preguntar"**.
   Así sale la ventana de impresión de Windows y ahí se ajusta el papel. Luego vuelve a intentarlo directo.

## 4. Lector de código de barras

- Los lectores USB funcionan como un teclado: "escriben" el código y presionan **Enter**.
  Casi todos vienen así de fábrica.
- Prueba: abre el Bloc de notas y escanea un producto. Debe aparecer el número completo y saltar de línea.
  Si no salta de línea, configura el sufijo **CR/Enter** con las hojas de códigos del manual del lector.
- En la **Caja** el cursor siempre está listo para escanear, aunque hayas hecho clic en otro lado.

### Uso rápido de la caja

| Acción | Cómo |
|---|---|
| Agregar producto | Escanear (o escribir parte del nombre + Enter) |
| Varias piezas | Escanear el mismo producto otra vez, o escribir `3*` y luego escanear |
| A granel (kg) | Al escanear sale un recuadro para teclear los kilos (ej. `1.5`) |
| Cambiar cantidad | Botones − / +, teclas `+` / `−`, o clic en la cantidad |
| Quitar renglón | Ícono de bote o tecla `Supr` |
| Cobrar | **F2** → método de pago → "Pagó con" → Enter (imprime el ticket) |
| Código nuevo | Al escanear un código desconocido: asignarlo a un producto o crear el producto |
| Reimprimir | Panel "Última venta" o la pantalla **Ventas** |

Para marcar un producto **a granel**: Productos → Editar → *Se vende a granel*, unidad **kg**.
El precio de venta es por kg.

## 5. Traer los datos de la versión web (Neon)

Desde la carpeta `backend`, con la URL de conexión de Neon:

```bash
npm run importar:postgres -- "postgresql://USUARIO:CLAVE@HOST/BASE?sslmode=require" veterinaria-importada.db
```

- Copia usuarios (con sus contraseñas), productos, proveedores, movimientos y stock.
- Muestra un **reporte de diferencias de stock**: productos cuyo stock guardado no coincide con sus movimientos.
  Pasa, por ejemplo, con ventas registradas por el bot de WhatsApp.
  Para usar el stock calculado con los movimientos, agrega `--usar-stock-de-movimientos`.
- En la PC de la caja: **Configuración → Respaldos → Restaurar un respaldo…** y elige `veterinaria-importada.db`.

## 6. Respaldos

- Automático: uno por día al abrir la app, en `Documentos\Veterinaria La Villa\Respaldos` (se guardan los últimos 30).
- Manual: **Configuración → Crear respaldo ahora**.
- Antes de restaurar o de actualizar a una versión nueva se guarda una copia automática.
- Recomendación: copia esa carpeta a una USB o a OneDrive de vez en cuando.
- Datos en uso: `%APPDATA%\Veterinaria La Villa\veterinaria.db`.

## 7. Pruebas

```bash
cd backend  && npm test            # API: ventas, códigos, granel, lotes, configuración, migraciones, importación
cd frontend && npm test            # carrito, lectura del escáner, diseño del ticket
cd desktop  && npm run test:e2e    # unitarias del proceso principal + la app real de punta a punta
```

Para probar el programa instalado:
`VLV_EXE="%LOCALAPPDATA%\Programs\veterinaria-la-villa-desktop\Veterinaria La Villa.exe" npx playwright test`.
Las pruebas guardan evidencia (tickets en PDF/PNG, capturas, memoria) en `desktop/test-results/evidencia`.

## Notas

- El bot de WhatsApp necesita un servidor en internet, por eso no aparece en la app de escritorio.
- Los archivos de despliegue en la nube (`docker-compose.yml`, `backend/fly.toml`, Dockerfiles)
  quedaron de la versión web y ya no se usan.
