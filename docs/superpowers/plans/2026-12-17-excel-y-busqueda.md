# Productos en Excel y lista al escribir: plan de implementación

> **Para quien lo ejecute:** sub-skill requerida: superpowers:executing-plans (se ejecuta en esta sesión). Los pasos usan casillas (`- [ ]`).

**Objetivo:**
- Importar y exportar productos con una plantilla de Excel desde Productos.
- Convertir el Excel histórico de la tienda a esa plantilla.
- Mostrar una lista de productos mientras se escribe en la Caja y en la Entrada de mercancía.

**Arquitectura:**
- El frontend lee y escribe los `.xlsx` con `exceljs`, cargado con `import()` solo al usarlo.
- El backend recibe filas en JSON (`POST /api/productos/importar`), interpreta números y listas, valida, y crea o actualiza en una transacción.
- La lista al escribir es una función pura (`sugerirProductos`) sobre el catálogo en memoria, que se pinta debajo de `ScanInput`.

**Tecnologías:** Express + Prisma 5 (SQLite), React + Vite, Vitest, Playwright `_electron`, `exceljs`.

**Diseño:** [docs/superpowers/specs/2026-12-17-excel-y-busqueda-design.md](../specs/2026-12-17-excel-y-busqueda-design.md)

## Restricciones globales

- **Impresora:** nunca imprimir en la impresora real. Pruebas y grabaciones con `VLV_USB_IMPRESORAS='[]'` y la impresión interceptada.
- **Datos:** solo carpetas temporales (`VLV_DATA_DIR`). Nunca la base real.
- **Textos prohibidos:**
  - En ningún texto: otra ciudad u otro departamento. El negocio es Agroveterinaria La Villa, de Cincelada - Coromoro.
  - Ninguna mención de herramientas de asistencia en código, documentación ni commits.
- **Idioma:** los textos de la interfaz van en español de tú, como el resto de la app ("Escribe…", "Actívalo…"). La narración del manual va en usted.
- **Commits:** solo cuando el dueño lo pida, nunca con `frontend/tsconfig.tsbuildinfo`.
- **Arranque:** `exceljs` solo con `import()` dinámico; no puede entrar al paquete principal (se verifica en la Tarea 7).
- **Encabezados exactos de la plantilla:** `Nombre`, `Código de barras`, `Categoría`, `Precio de venta`, `Costo`, `Existencia`, `Se vende por`, `Empaque`, `Cantidad por empaque`.
- **Valores de las listas:** "Se vende por" = `Unidad` | `Kilo`. Empaque = vacío | `Caja` | `Bulto` | `Paquete` | `Bolsa`.
- **Nota del ajuste inicial:** `Existencia inicial (importado de Excel)`.

## Puntos a vigilar

1. **Excel convierte códigos de barras en números** (`7.70E+12`) o les quita los ceros a la izquierda. La columna se escribe como texto, y al leer un número de 13 dígitos se vuelve el código exacto. Prueba en la Tarea 2.
2. **Archivos editados a mano:**
   - Fila de título encima de los encabezados.
   - Encabezados en mayúsculas, sin tildes o con espacios.
   - Fórmulas.
   - Números escritos como texto (`$ 4.000`).
   - Celdas con solo espacios.

   Todos se leen bien. Prueba en la Tarea 2.
3. **Importar el Excel histórico directamente** (no es la plantilla): mensaje claro y nada guardado. Pruebas en las Tareas 2 y 3.
4. **Importar ~800 filas de una vez** en un PC lento: no debe vencer la transacción. Prueba en la Tarea 1 con `timeout` de 60 s.
5. **Escanear con texto ya escrito o un código con letras igual a lo escrito:** el código exacto gana y nunca se agrega un producto equivocado. Prueba E2E en la Tarea 4.

---

### Tarea 0: Rama

- [ ] `git fetch origin && git switch -c feature/excel-productos origin/master`. Los archivos del diseño y del plan pasan sin cambios a la rama nueva.

### Tarea 1: Backend: importar productos

**Archivos:**
- Crear: `backend/src/services/importarProductos.service.ts`, `backend/src/validators/importar.validator.ts`, `backend/tests/importar.test.ts`
- Modificar:
  - `backend/src/validators/index.ts`: exportar el esquema nuevo.
  - `backend/src/controllers/producto.controller.ts`: agregar `importar`.
  - `backend/src/routes/producto.routes.ts`: `router.post('/importar', validateBody(importarProductosSchema), productoController.importar)`, **antes** de las rutas con `/:id`.

**Interfaces:**
- Produce:
  - `type Celda = string | number | null`.
  - `interface FilaImportar { fila: number; nombre?: Celda; codigoBarras?: Celda; categoria?: Celda; precioVenta?: Celda; costo?: Celda; existencia?: Celda; seVendePor?: Celda; empaque?: Celda; cantidadPorEmpaque?: Celda }`.
  - `interface ResultadoImportacion { guardado: boolean; crear: number; actualizar: number; sinCambios: number; problemas: { fila: number; nombre: string; motivo: string }[]; categoriasNuevas: string[]; existenciaIgnorada: number }`.
  - `importarProductos(filas: FilaImportar[], opciones: { confirmar: boolean; usuarioId?: number }): Promise<ResultadoImportacion>`.
- HTTP:
  - `POST /api/productos/importar` con cuerpo `{ filas: FilaImportar[] (1..5000), confirmar?: boolean }` y respuesta `200 { success: true, data: ResultadoImportacion }`.
  - Sin sesión responde 401; con más de 5000 filas, 400.

**Reglas (del diseño):**
- **Interpretar las celdas:**
  - Dinero con la misma lógica que `leerPesos` del frontend (`4.000`, `$ 4.000`, `333,33`).
  - Cantidades como `leerCantidad`.
  - Nombre recortado y con espacios repetidos reducidos a uno.
- **Reconocer el producto:** por código; si la fila no trae código o el código no está en la app, por nombre normalizado (NFD sin diacríticos, minúsculas, espacios colapsados). El código gana sobre el nombre.
- **Costo por unidad:** `redondear2(costo / cantidadPorEmpaque)` si hay empaque.
- **Unidad de medida:** `unidadMedida` = `'kg'` al pasar a Kilo y `'unidades'` al pasar a Unidad. Si ya era por kilo, se conserva la que tenía.
- **Validar empaques** con la misma regla de `normalizarEmpaque` (mismos mensajes).
- **"Sin cambios"** = todos los campos del Excel iguales a lo guardado (dinero con tolerancia de 0,005).
- **Confirmar:**
  - Todo en una sola `prisma.$transaction(fn, { timeout: 60_000 })`.
  - Las categorías nuevas se crean una sola vez.
  - Los productos nuevos con existencia > 0 crean `InventarioActual` y un movimiento `AJUSTE` (cantidad = existencia, `precioUnitario` = costo por unidad, nota fija, `usuarioId`).

**Pasos:**
- [ ] **Escribir `backend/tests/importar.test.ts`.** Cada caso usa `resetDb` y `crearUsuario` de `tests/helpers/api.ts`, y llama a `request(app).post('/api/productos/importar')`:
  - `sin confirmar solo resume y no guarda nada`: 2 filas nuevas → `crear: 2`, `guardado: false`, `prisma.producto.count() === 0`.
  - `confirmar crea con categoría General, costo por unidad y existencia inicial con su ajuste`:
    - Fila Avicur: `{fila:2, nombre:'Avicur', precioVenta:'$ 500', costo:'1.000', existencia:12, empaque:'Caja', cantidadPorEmpaque:50}`. Queda `precioCompra` 20, `empaque` 'Caja', `unidadesPorEmpaque` 50, categoría 'General', existencia 12, y un movimiento `AJUSTE` de 12 con la nota fija.
    - Fila Collar, sin existencia: existencia 0 y sin movimiento.
  - `importar el mismo archivo otra vez da sin cambios`: se confirma dos veces; la segunda da `{crear:0, actualizar:0, sinCambios:2}`.
  - `actualiza un producto existente reconocido por nombre sin tildes ni mayúsculas y no toca su existencia`:
    - Existe 'Champú Perro' con existencia 5 y precio 1000; la fila es `'champu  perro'`, precio 1200, existencia 99.
    - Da `actualizar:1, existenciaIgnorada:1`. La existencia sigue en 5 y el precio queda en 1200.
  - `una fila con código nuevo y el nombre de un producto existente le asigna el código`.
  - `si el código es de un producto y el nombre de otro, gana el código y se renombra`.
  - `celdas vacías de código y categoría no borran lo que ya tenía`.
  - `categoría escrita: reutiliza la existente sin importar tildes y crea las nuevas`: existe 'Alimentos'; las filas dicen 'alimentos' y 'Vacunas' → `categoriasNuevas: ['Vacunas']`.
  - `por kilo: precio por kilo, unidad kg y existencia con decimales`: `seVendePor:'kilo'`, `existencia:'12,5'` → `ventaGranel: true`, `unidadMedida: 'kg'`, existencia 12,5.
  - `las filas con problemas se saltan, las demás se guardan`. Una fila por caso, cada `motivo` comparado con su expresión regular:
    - falta el nombre → `/nombre/i`;
    - sin precio y con precio 0 → `/precio de venta/i`;
    - costo `'abc'` → `/costo/i`;
    - `seVendePor:'Litro'` → `/Unidad o Kilo/`;
    - `empaque:'Caja'` sin cantidad → `/unidades trae/`;
    - existencia 1,5 en un producto por unidad → `/sin decimales/`;
    - nombre repetido en el archivo → `/fila 2/`;
    - producto desactivado → `/Actívalo/`;
    - nombre igual a dos productos de la app → `/varios productos/`.

    Además, una fila buena se crea.
  - `importa 800 filas de una vez` (punto 4): `crear: 800` y `prisma.producto.count() === 800`.
  - `requiere sesión` → 401. `más de 5000 filas` → 400.
- [ ] Correr `cd backend && npx vitest run tests/importar.test.ts`. Esperado: falla (la ruta no existe, 404).
- [ ] Implementar el esquema Zod, el servicio, el controlador y la ruta según las interfaces y reglas de arriba.
- [ ] Correr `cd backend && npx vitest run` → todo en verde. Correr `npx tsc --noEmit` → sin errores.

### Tarea 2: Frontend: la plantilla (leer y escribir)

**Archivos:**
- Crear: `frontend/src/lib/plantillaProductos.ts` (solo imports relativos, para que también lo use el script de conversión con `vite-node`) y `frontend/src/lib/plantillaProductos.test.ts`.
- Modificar: `frontend/package.json`: agregar `exceljs` (versión exacta, `npm i exceljs`).

**Interfaces:**
- Consume: `FilaImportar` (misma forma que en la Tarea 1).
- Produce:
  - `type ClaveColumna = 'nombre' | 'codigoBarras' | 'categoria' | 'precioVenta' | 'costo' | 'existencia' | 'seVendePor' | 'empaque' | 'cantidadPorEmpaque'`.
  - `ENCABEZADOS: Record<ClaveColumna, string>`, con los textos exactos de las restricciones globales.
  - `type FilaExcel = Record<ClaveColumna, string | number | null>`.
  - `filaDeProducto(p: { nombre; codigoBarras; categoria?: { nombre }; precioVenta; precioCompra; stockActual?; ventaGranel; empaque?; unidadesPorEmpaque? }): FilaExcel`.
  - `crearPlantilla(filas: FilaExcel[]): Promise<ArrayBuffer>`. Crea las hojas "Productos" e "Instrucciones" y pone listas para escoger en "Se vende por" y "Empaque" en las filas 2 a `filas.length + 1000`. La columna "Código de barras" queda con formato texto (`numFmt '@'`) y el encabezado en negrita y congelado.
  - `leerPlantilla(datos: ArrayBuffer): Promise<{ filas: FilaImportar[] } | { error: string }>`:
    - Lee la hoja "Productos" o, si no existe, la primera.
    - El encabezado se busca en las primeras 10 filas.
    - `fila` es el número de fila de Excel.
    - Salta las filas vacías.
    - Fórmulas → su resultado. Texto enriquecido → texto plano. Celdas solo con espacios → `null`. Código numérico → `String(Math.round(n))`.

**Pasos:**
- [ ] **Escribir las pruebas:**
  - `exportar y volver a leer da las mismas filas`: incluye 'Guantes guadaña', un producto por kilo con existencia 12,5 y un código '0123'.
  - `filaDeProducto: costo del empaque redondeado a pesos`: costo por unidad 91,67 en caja de 60 → `costo: 5500` y `seVendePor: 'Unidad'`. Uno por kilo → `'Kilo'`.
  - `reconoce las columnas en otro orden, en mayúsculas o sin tildes, con fila de título arriba`: libro armado con `ExcelJS` directamente, encabezados en la fila 3 (`'PRECIO DE VENTA'`, `' nombre '`, `'Codigo de barras'`).
  - `lee fórmulas, números como texto y códigos guardados como número sin perder dígitos`: `7702001234567` numérico → `'7702001234567'`.
  - `salta filas vacías y conserva el número de fila de Excel`.
  - `un archivo sin las columnas Nombre y Precio de venta da error` → `{ error: /Exportar a Excel/ }`.
  - `la plantilla trae listas para escoger en Se vende por y Empaque`: al releer el libro, la validación de la columna G contiene `"Unidad,Kilo"` y la de H contiene `"Caja,Bulto,Paquete,Bolsa"`.
- [ ] Correr `cd frontend && npx vitest run src/lib/plantillaProductos.test.ts`. Esperado: falla (el módulo no existe).
- [ ] Implementar `plantillaProductos.ts`. La hoja "Instrucciones" explica cada columna con los ejemplos de Avicur (caja de 50, costo $ 1.000, precio $ 500) y del concentrado (bulto de 40 kg, $ 120.000, $ 4.000 por kilo).
- [ ] Correr `npx vitest run` → todo en verde.

### Tarea 3: Botones en Productos y descargas en el escritorio

**Archivos:**
- Crear:
  - `frontend/src/components/productos/ImportarExcelDialog.tsx`
  - `desktop/e2e/excel.spec.ts`
- Modificar:
  - `frontend/src/lib/api.ts`: agregar `productosApi.importar(filas: FilaImportar[], confirmar: boolean)` y el tipo `ResultadoImportacion`.
  - `frontend/src/pages/Productos.tsx`: botones "Exportar a Excel" (`data-testid="exportar-excel"`) e "Importar desde Excel" (`data-testid="importar-excel"`, con un `<input type="file" accept=".xlsx">` oculto, `data-testid="importar-archivo"`).
  - `desktop/src/main.ts`: manejar `will-download` en la sesión de la ventana. Con `VLV_DESCARGAS_DIR`, `item.setSavePath(path.join(dir, item.getFilename()))`. Sin ella, `item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) })`.
  - `desktop/package.json`: `exceljs` como devDependency (solo para crear archivos de prueba).

**Interfaces:**
- Consume: `crearPlantilla`, `leerPlantilla` y `filaDeProducto` de la Tarea 2; `POST /api/productos/importar` de la Tarea 1.
- Diálogo de resumen:
  - `data-testid`: `importar-resumen` (el texto "Se crean N · Se actualizan M · Sin cambios K · Con problemas P"), `importar-problemas` (una fila por problema: "Fila 7 · Nombre · motivo"), `importar-confirmar`.
  - Si `crear + actualizar === 0`, el botón Importar queda deshabilitado.
  - Si `existenciaIgnorada > 0`, sale el aviso de "Ajustar existencia".
- Exportar:
  - Pide todos los productos activos y descarga "Productos La Villa AAAA-MM-DD.xlsx".
  - Al terminar, un toast "Excel listo".
- Importar:
  - Lee el archivo y muestra el resumen (`confirmar:false`). Con "Importar" envía `confirmar:true`.
  - Muestra el toast "Productos importados: N nuevos, M actualizados" y recarga la lista.
  - Si `leerPlantilla` devuelve un error, sale en un toast rojo y no se llama al backend.

**Pasos:**
- [ ] **Escribir `desktop/e2e/excel.spec.ts`:**
  - Usa `abrirApp(entorno, { VLV_DESCARGAS_DIR: dir })` y los productos creados por API con `api()` de `e2e/helpers.ts`.
  - `exportar guarda la plantilla y reimportarla da "Sin cambios"`: clic en Exportar → aparece el `.xlsx` en `dir` → `setInputFiles` con ese archivo → `importar-resumen` contiene "Sin cambios 2" e Importar está deshabilitado.
  - `importar muestra los problemas y guarda las filas buenas`:
    - Archivo armado con `exceljs` en la prueba: 3 filas buenas (una con existencia 7) y 2 con problemas (sin precio; "Se vende por" = Litro).
    - El resumen dice "Se crean 3" y "Con problemas 2", con las filas 5 y 6 listadas.
    - Tras Importar, la tabla muestra los 3 productos, la existencia es 7 y en Movimientos hay un Ajuste "Existencia inicial (importado de Excel)".
  - `un Excel que no es la plantilla avisa y no guarda nada`: archivo con encabezados PRODUCTO/CANTIDAD/VENTA → toast con "Exportar a Excel"; el conteo de productos no cambia.
- [ ] Correr `cd desktop && npm run build && npx playwright test e2e/excel.spec.ts`. Esperado: falla (no hay botones).
- [ ] Implementar la API, el diálogo, los botones y `will-download`.
- [ ] Correr `cd frontend && npm run build && cd ../desktop && npm run build && npx playwright test e2e/excel.spec.ts` → en verde.

### Tarea 4: Lista al escribir (Caja y Entrada de mercancía)

**Archivos:**
- Crear:
  - `frontend/src/components/pos/sugerencias.ts`
  - `frontend/src/components/pos/sugerencias.test.ts`
  - `frontend/src/components/pos/ListaSugerencias.tsx`
  - `desktop/e2e/sugerencias.spec.ts`
- Modificar:
  - `frontend/src/components/pos/ScanInput.tsx`: props opcionales `sugerencias?: ProductoCaja[]`, `modo?: ModoPrecio`, `onElegir?: (p: ProductoCaja) => void`. Con la lista abierta, ↑ ↓ mueven el índice y no se reenvían; Enter llama `onSubmit(value, sugerencias[indice])`. El índice vuelve a 0 cuando cambian las sugerencias. Lleva `role="combobox"`, `aria-expanded` y `aria-controls`.
  - `frontend/src/components/pos/useCarritoEscaneo.tsx`: `sugerencias = useMemo(() => sugerirProductos(entrada, catalogo), …)`. `procesarEntrada(texto, elegido?)`: si `elegido` existe y no hay un producto del catálogo cuyo código sea exactamente el texto (sin prefijo), agrega `elegido` con la cantidad del prefijo; si no, sigue el flujo actual de `resolverEntrada`. Devuelve `sugerencias`.
  - `frontend/src/pages/Caja.tsx` y `frontend/src/pages/EntradaMercancia.tsx`: pasan `sugerencias`, `modo` y el `onSubmit` de dos argumentos.

**Interfaces:**
- Produce: `sugerirProductos(entrada: string, catalogo: ProductoCaja[], max = 8): ProductoCaja[]`.
- `ListaSugerencias`:
  - `data-testid`: `sugerencias` en la lista y `sugerencia` en cada fila.
  - El seleccionado lleva `aria-selected="true"`.
  - Cada fila muestra el nombre y `formatCurrency(precio)`. Si se vende por kilo, `/kg`. En modo compra con empaque: "la caja" (con `conArticulo`).
  - La existencia sale como "Hay N" (con `formatoCantidad` y la unidad si es por kilo) o "Sin existencia" en rojo.
  - Clic → `onElegir`.

**Pasos:**
- [ ] **Escribir `sugerencias.test.ts`:**
  - `sin letras no sugiere nada`: `''`, `'7702001'`, `'3*'` → `[]`.
  - `quita el prefijo de cantidad`: `'3*conc'` encuentra 'Concentrado pollo'.
  - `ordena: empieza por, luego palabra que empieza, luego contiene`: catálogo `['Repollo semilla','Concentrado pollo','Pollito inicio','Bebedero pollo']` con `'poll'` → `['Pollito inicio','Bebedero pollo','Concentrado pollo','Repollo semilla']`.
  - `todas las palabras deben aparecer, sin tildes ni mayúsculas`: `'CHAMPU perr'` → 'Champú perro'.
  - `máximo 8 y sin desactivados`.
- [ ] Correr `npx vitest run src/components/pos/sugerencias.test.ts` → falla.
- [ ] Implementar `sugerencias.ts` → en verde.
- [ ] **Escribir `desktop/e2e/sugerencias.spec.ts`:**
  - Catálogo por API: 'Concentrado pollo engorde' (kilo), 'Concentrado pollito inicio' (kilo), 'Collar perro' (código `7703000000011`), 'Comedero aves'.
  - `escribir muestra la lista y Enter agrega el primero`: `'conc'` → 2 sugerencias, la primera seleccionada → Enter → se abre el diálogo de kilos (por kilo) → 2 → renglón agregado → recuadro vacío y sin lista.
  - `flecha abajo y Enter agrega el segundo; clic agrega el que se toca`.
  - `"2*com" agrega dos comederos`.
  - `el lector no abre la lista y su código entra directo`: con el helper `escanear` del E2E, la lista nunca es visible y entra 'Collar perro'.
  - `con texto escrito y luego un escaneo, no se agrega un producto equivocado`: `'conc'` + escaneo → "No encontrado" y el carrito sin cambios (punto 5).
  - `Esc borra el texto y cierra la lista`.
  - `en Entrada de mercancía la lista muestra el costo`.
- [ ] Implementar `ListaSugerencias`, `ScanInput`, el hook y las páginas.
- [ ] Correr `cd frontend && npx vitest run && npm run build && cd ../desktop && npm run build && npx playwright test` → todo en verde (incluye `caja.spec`, `escaneos-y-fallas.spec` y los demás sin cambios).

### Tarea 5: Convertir el Excel de la tienda (fuera del repositorio)

**Archivos (scratchpad):**
- `analizar_excel.py`, que ya existe: se amplía a `extraer_productos.py`.
- `convertir-plantilla.ts`, que se corre con `npx vite-node`.

**Pasos:**
- [ ] **`extraer_productos.py <xlsx> <salida.json>`:**
  - Usa las mismas reglas de lectura del diseño (encabezados por hoja, saltar fechas, notas y totales).
  - Cada fila lleva su fecha. Por nombre normalizado se queda la compra más reciente: fecha, luego hoja (orden cronológico: Hoja3, Hoja2, Hoja4, HOJA 2, hoja 3, HOJA 4, Hoja5, Hoja6, Hoja1 de enero de 2026, Hoja7) y luego la fila.
  - Va a `revisar` si: no tiene venta numérica, la venta es menor que el costo, o la cantidad, el costo o la venta no son números. Cada caso lleva hoja, fila, valores originales y motivo.
  - Lo demás va a `productos`, con el nombre recortado, los espacios reducidos y la primera letra en mayúscula; costo y precio de venta, y existencia, categoría y empaque vacíos.
- [ ] **`convertir-plantilla.ts <json> <destino.xlsx>`:**
  - Importa `crearPlantilla` desde `E:/dev/Veterinaria-La-Villa/frontend/src/lib/plantillaProductos.ts`.
  - Carga el resultado con `exceljs` y agrega la hoja "Revisar" con las columnas Hoja, Fila, Producto, Cantidad, Precio compra, Venta y Motivo.
  - Escribe en `C:\Users\astrx\Downloads\Plantilla productos La Villa.xlsx`.
- [ ] **Verificar:**
  - `leerPlantilla` del archivo da tantas filas como `productos` del JSON.
  - Abrir la app de desarrollo con datos temporales e importar el archivo por la interfaz. El resumen da `Se crean = len(productos)` y `Con problemas 0`.
  - Tras importar, contar los productos por API.
  - Mirar 10 productos al azar contra el Excel original: nombre, costo y venta.

### Tarea 6: Manual de uso

**Archivos:**
- Modificar:
  - `desktop/manual/capitulos/05-buscar-por-nombre.spec.ts`: narración y pasos con la lista al escribir (escribir "comedero" → la lista → Enter; escribir "perro" → la lista → flecha abajo → Enter; tildes; que no existe → la lista vacía y Enter → aviso; Esc).
  - `desktop/manual/lib/datos.ts`, si hace falta.
  - `desktop/manual/sitio/generar.mjs`, si la lista de capítulos no es automática (agregar el 19 y una pregunta frecuente "¿Cómo cargo muchos productos de una vez?").
  - `desktop/manual/README.md`: 19 capítulos.
- Crear: `desktop/manual/capitulos/19-productos-en-excel.spec.ts`, que muestra:
  - exportar (con `VLV_DESCARGAS_DIR` en el entorno de grabación; el aviso dice dónde quedó);
  - la plantilla, con un aviso en HTML que imita las columnas;
  - importar el archivo (`setInputFiles`, con el letrero "Elija el archivo");
  - el resumen con un problema;
  - Importar;
  - el producto nuevo en la tabla;
  - la existencia que solo cuenta en productos nuevos.

**Pasos:**
- [ ] Grabar el 05 y el 19 (`npx playwright test -c manual/playwright.config.ts 05- 19-`). Revisar a fondo los cuadros: sincronía voz-resaltado, la lista visible, sin textos cortados.
- [ ] Grabar el resto (`npm run manual:grabar`) y revisar un muestreo de cuadros de cada capítulo. El nombre "Agroveterinaria La Villa" se ve en el menú.
- [ ] `npm run manual:sitio`. Revisar el índice, el capítulo 19 y el PDF: páginas nuevas, sin encabezados huérfanos.

### Tarea 7: Cierre

- [ ] Versión de escritorio `1.0.7` en `desktop/package.json`.
- [ ] **Pruebas completas:**
  - Backend: `cd backend && npx vitest run`.
  - Frontend: `cd frontend && npx vitest run && npm run build`.
  - Escritorio: `cd desktop && npm run build && npx playwright test`.
- [ ] Comprobar que `exceljs` no está en el paquete principal: `grep -l "ExcelJS" frontend/dist/assets/index-*.js` no da resultados.
- [ ] `cd desktop && npm run dist`. Correr el E2E contra `release/win-unpacked` con `VLV_EXE` y medir el arranque y la RAM con `medir-arranque.ps1`, igual que en la 1.0.6.
- [ ] Revisar textos prohibidos en los archivos cambiados (otra ciudad o departamento, menciones de herramientas de asistencia).
- [ ] Informar al dueño: dónde está la plantilla, cómo importarla y los resultados. Preguntar antes de hacer commit, PR o merge.
