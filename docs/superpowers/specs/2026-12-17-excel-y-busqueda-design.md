# Diseño: productos desde Excel (importar y exportar) y lista al escribir en la Caja

## Por qué

La tienda va a instalar la app en un computador todo en uno y necesita entrar sus ~680 productos sin teclearlos uno por uno. Hoy los tiene en un Excel que es un **registro de compras de 2014 a diciembre de 2026** (10 hojas, 745 filas, columnas en distinto orden, fechas y notas entre los productos). Después van a corregir precios y asignar códigos de barras.

El dueño pidió **importar y exportar** con la misma plantilla: "para que lo tengan como plantilla y no tengamos ningún problema luego en recargarla". Quiere cargar él mismo la plantilla con el botón, para comprobar que funciona.

En la Caja, al escribir un nombre no se ve nada hasta oprimir Enter, y si no acierta sale "No encontrado": "me tengo que saber el nombre exacto… nunca sé qué agrego". Pidió que, mientras escribe, vayan saliendo los productos en una lista desplegable.

## Objetivos

1. **Exportar a Excel** desde Productos: descarga la plantilla con los productos de la app.
2. **Importar desde Excel** desde Productos: lee la plantilla, muestra un resumen antes de guardar, crea los nuevos y actualiza los que ya existen.
3. **Convertir una vez** el Excel actual a la plantilla, para que el dueño lo importe con el botón.
4. **Lista al escribir** en la Caja y en Entrada de mercancía.

## Lo que no se hace

- No se importan distribuidor, factura ni historial de compras: el producto no guarda esos datos.
- No se adivinan categorías: quedan en "General" y se pueden cambiar en la plantilla.
- No se adivinan empaques ("X60", "x 200 mts"): esas filas van a una hoja "Revisar".
- La búsqueda no tolera errores de ortografía ("consentrado") en esta versión.
- No se asignan códigos de barras: los ponen después, escaneando en la Caja ("Asignar a producto existente") o en Productos.

## Lo que sería un fracaso aunque funcione

- Que reimportar una plantilla vieja **borre las ventas del día** de la existencia.
- Que el **lector de códigos** se comporte distinto o abra la lista mientras escanea.
- Que entren productos **sin precio de venta** y se vendan a $ 0.
- Que importar **borre** productos o datos que no están en el Excel.
- Que la app arranque más lenta: la librería de Excel se carga solo al exportar o importar.

## Caminos considerados

| Tema | Elegido | Descartado y por qué |
|---|---|---|
| Cómo llegan los productos al todo en uno | **Botones Importar/Exportar en Productos** | Base inicial para "Restaurar respaldo": reemplaza todo lo del equipo, obliga a crear el administrador otra vez y no sirve para recargas futuras. |
| Existencia inicial | **0, o lo que escriban en la columna Existencia** | La cantidad de la última compra: son compras de hace años, casi seguro está mal. |
| Quién convierte el Excel histórico | **El desarrollador, una vez; el dueño lo importa con el botón** (lo pidió así para probar el botón) | Que la app lea el Excel histórico directamente: su formato es irregular y no se repetirá. |
| Dónde se leen y escriben los .xlsx | **Frontend**, con `exceljs` cargado al usarlo (`import()` dinámico). El backend recibe filas en JSON, valida y guarda | Backend con subida de archivos (`multer`): más piezas para lo mismo. La validación queda en el backend de todos modos. |

## La plantilla

Hoja **"Productos"**. La primera fila tiene los encabezados. El orden de las columnas no importa: se reconocen por nombre, sin importar mayúsculas, tildes ni espacios, y las columnas desconocidas se ignoran.

| Columna | ¿Obligatoria? | Qué va |
|---|---|---|
| Nombre | Sí | |
| Código de barras | No | |
| Categoría | No | Vacía → "General" (se crea si no existe). Coincide con una existente sin importar mayúsculas ni tildes. |
| Precio de venta | Sí, mayor que 0 | Por unidad, o por kilo si se vende por kilo. |
| Costo | No | Igual que en el formulario: lo que cuesta la unidad o el kilo, o **el empaque completo** si tiene empaque. La app guarda el costo por unidad. |
| Existencia | No | Solo se usa en **productos nuevos**. Vacía = 0. |
| Se vende por | No | "Unidad" (por defecto) o "Kilo". En Excel es una lista para escoger. |
| Empaque | No | Vacío (suelto), Caja, Bulto, Paquete o Bolsa. En Excel es una lista para escoger. |
| Cantidad por empaque | Si hay empaque | Unidades o kilos que trae el empaque. |

- Hoja **"Instrucciones"**: explica cada columna en palabras sencillas, con los ejemplos del formulario (Avicur en caja de 50 y concentrado en bulto de 40 kg).
- Los números aceptan `4000`, `4.000`, `$ 4.000` y decimales con coma (`1,5`), igual que el formulario.
- **Exportar** escribe esas mismas columnas con los productos **activos**, ordenados por nombre, en el archivo "Productos La Villa AAAA-MM-DD.xlsx".
  - El costo de un producto con empaque se exporta como costo del empaque (costo por unidad × cantidad), redondeado a pesos.
  - La existencia exportada es la actual y sirve de referencia.
  - Con cero productos, el archivo es la plantilla vacía.

## Importar

1. En Productos, el botón "Importar desde Excel" abre el selector de archivo (.xlsx).
2. La app lee el archivo y pide al backend un **resumen sin guardar nada**:
   - "Se crean N · Se actualizan M · Sin cambios K · Con problemas P".
   - La lista de problemas, con fila, nombre y motivo en palabras sencillas.
   - Si hay productos existentes cuya existencia en el Excel es distinta a la de la app: "La existencia de los productos que ya existen no se cambia desde el Excel; usa Ajustar existencia".
3. Con "Importar" se guardan las filas sin problemas en **una sola transacción**. Las filas con problemas se saltan.
4. Importar el mismo archivo otra vez da "Sin cambios" para todo, así que se puede corregir lo que falló y volver a importar sin duplicar nada.

Al confirmar, el backend vuelve a validar todo, por si algo cambió entre el resumen y el guardado.

**Cómo se reconoce un producto existente:**
- Primero por código de barras. Si la fila no trae código, o su código no está en la app, por nombre, sin importar mayúsculas, tildes ni espacios de más.
- Así, una fila con un código nuevo y el nombre de un producto existente **le asigna el código** a ese producto. También se pueden asignar códigos desde el Excel.
- Si el código coincide con un producto y el nombre con otro, gana el código: ese producto queda con el nombre del Excel.

**Producto nuevo:**
- Se crea con todos los campos.
- Si la existencia es mayor que 0, se registra un movimiento AJUSTE con la nota "Existencia inicial (importado de Excel)", igual que lo hace "Ajustar existencia".

**Producto existente:**
- Se actualizan nombre, precio, costo, se vende por, empaque, cantidad por empaque y, si vienen, código y categoría.
- Una celda vacía en Código o Categoría **no borra** el dato que ya tiene.
- Nunca se cambia la existencia, ni la existencia mínima, la descripción o si está activo.

**Problemas (la fila no se importa):**
- Sin nombre.
- Precio de venta vacío o menor o igual a 0.
- Número que no se entiende.
- "Se vende por" o "Empaque" con un valor que no está en la lista.
- Empaque sin cantidad, o con cantidad menor o igual a 0.
- Existencia con decimales en un producto que se vende por unidad.
- El código o el nombre es de un producto **desactivado**: "Actívalo en Productos y vuelve a importar".
- Nombre que coincide con varios productos de la app.
- Nombre o código repetido dentro del mismo archivo (se marca la repetición).

**Archivo que no es la plantilla** (no tiene las columnas Nombre y Precio de venta): "Este archivo no tiene las columnas de la plantilla. Usa Exportar a Excel para descargarla."

Productos y Configuración no tienen restricción por rol hoy; importar y exportar siguen igual.

## Convertir el Excel actual (una vez)

- Es un script fuera del repositorio, porque el formato de ese archivo no se repetirá.
- **Lectura:**
  - Recorre las hojas, reconoce las columnas de cada una por su encabezado y salta fechas, notas y totales.
  - Cada fila toma la fecha de la línea de fecha más cercana por encima. Si no hay, usa la fecha del encabezado de la hoja (por ejemplo, "enero 17 / 2026") y, si tampoco hay, el orden de las hojas.
- **Repetidos:** si un producto aparece varias veces (mismo nombre sin mayúsculas, tildes ni espacios), se queda **la compra más reciente**.
- **Lo que va a "Productos":**
  - Nombre limpio: sin espacios de más y con la primera letra en mayúscula.
  - Costo = PRECIO COMPRA; Precio de venta = VENTA.
  - Existencia y Categoría vacías.
  - Se vende por Unidad, sin empaque.
- **Lo que va a "Revisar"** (no se importa):
  - Filas sin precio de venta.
  - Filas con venta menor que el costo (por ejemplo, el costo es de la caja).
  - Filas con valores que no son números.
  - Cada una con los datos originales y el motivo. Al corregirlas, se pasan a "Productos" y se vuelve a importar.
- **Se escribe con el mismo código de la plantilla de la app**, para que el formato sea idéntico.
- **Salida:** `C:\Users\astrx\Downloads\Plantilla productos La Villa.xlsx`.

## Lista al escribir (Caja y Entrada de mercancía)

```
[▮] conc pol
 ▶ Concentrado pollo engorde    $ 4.000/kg   Hay 120 kg
   Concentrado pollito inicio   $ 4.200/kg   Sin existencia
```

**Cuándo sale:**
- Sale debajo del recuadro de escaneo cuando el texto (sin el prefijo "3*") tiene **al menos una letra**. El lector solo envía números, así que nunca la abre.

**Qué muestra:**
- Hasta 8 productos activos.
- Primero los que empiezan por lo escrito, luego los que tienen una palabra que empieza así, luego el resto; en cada grupo, en orden alfabético.
- Cada palabra escrita debe aparecer en el nombre, igual que hoy, sin importar mayúsculas ni tildes.
- Cada renglón muestra:
  - el nombre;
  - el precio, o en Entrada de mercancía el costo que usaría la entrada (el del empaque si tiene empaque: "$ 5.500 la caja");
  - "/kg" si se vende por kilo;
  - la existencia, con "Sin existencia" en rojo si es 0.

**Teclas y mouse:**
- ↑ ↓ mueven la selección. El primero viene seleccionado.
- Con la lista abierta, las flechas no mueven los renglones de la venta; hoy solo los mueven con el recuadro vacío, así que no chocan.
- Enter o clic agrega el seleccionado, con la cantidad del prefijo ("3*conc" agrega 3).
- Esc cierra la lista y borra el texto, como hoy.

**Lo que no cambia:**
- En Enter, un **código exacto** sigue ganando, como hoy.
- Sin lista (por ejemplo, solo números que coinciden con varios nombres), sigue el flujo de hoy con "Elige el producto".

## Manual de uso

- Se regraba el capítulo 05 (buscar por nombre) con la lista nueva.
- Se agrega el capítulo 19 "Productos en Excel": exportar, llenar y importar.
- Como la grabación es automática, se regraban los 19 capítulos para que todos muestren "Agroveterinaria La Villa". Se revisan a fondo el 05 y el 19, y se hace un muestreo del resto.
- Se regeneran el sitio y el PDF.

## Verificación

- **Backend:**
  - El resumen no guarda nada.
  - Crea, actualiza y en una segunda importación da "sin cambios".
  - La existencia solo entra en productos nuevos, con su movimiento AJUSTE.
  - Las celdas vacías no borran datos.
  - Reconoce cada problema de la lista y el archivo que no es plantilla.
  - Crea "General" cuando hace falta.
  - Convierte el costo de empaque a costo por unidad.
- **Frontend:** el orden de la lista al escribir, y que exportar y volver a leer la plantilla dé las mismas filas.
- **E2E (Electron):**
  - Exportar y reimportar da "sin cambios".
  - Importar una plantilla con problemas los muestra y guarda las demás.
  - En la Caja, escribir muestra la lista, Enter y clic agregan, y el escaneo de un código no la abre.
- **Datos reales:** importar la plantilla convertida en una copia temporal de la app y revisar los conteos contra el resumen del script.
- **Instalador 1.0.7:** sin imprimir en la impresora real.

## Lo que queda a criterio de quien lo construye

- El diseño visual del resumen de importación y de la lista, siguiendo el estilo actual.
- Si `exceljs` no empaqueta bien en Vite, se puede cambiar por otra librería de Excel que permita listas para escoger en celdas.
- Los nombres internos de funciones y endpoints.
