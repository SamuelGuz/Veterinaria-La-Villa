# Diseño: comprar por empaque, vender por unidad o por kilo

## Por qué

La veterinaria compra casi todo en empaques grandes y vende en pedazos: la caja de Avicur trae 50 unidades y se vende cada unidad; el bulto de concentrado se compra entero y se vende por kilo. Hoy la app solo sabe "se vende por unidad" o "se vende a granel (por peso)", y el costo se escribe **por unidad**. La dueña marcó "a granel" pensando que era "comprado por caja", escribió el costo de la caja como costo unitario, y la existencia se ve como "50,000 unidades" (50 con tres decimales, que se lee como cincuenta mil). Pidió que sea "súper intuitivo, o si no, explicar bien en el panel cómo hacerlo".

Las unidades sueltas normalmente **no traen código propio**: para vender una unidad se escanea el código de la caja.

## Objetivos

- Registrar un producto como se lee en la factura: "caja de 50, me costó $1.000, vendo cada una a $500".
- La app hace las cuentas: costo por unidad, existencia en unidades y su equivalente en empaques.
- En **Entrada de mercancía**, escanear la caja suma **un empaque completo** (50 unidades) y el costo se escribe **por empaque**.
- En **Caja**, escanear el mismo código vende **una unidad** (o pide los kilos si se vende por kilo), igual que hoy.
- Textos de ayuda con ejemplos reales en el formulario, para que no haga falta explicar nada aparte.

## No objetivos

- Vender el empaque completo con otro precio (por ejemplo "caja con descuento"). Para vender una caja entera se usa `50*` antes de escanear, que ya existe.
- Productos con varios códigos (uno para la caja y otro para la unidad).
- Convertir la existencia cuando se cambia el tamaño del empaque: la existencia siempre está en unidades (o kilos) y no se toca.

## Anti-objetivos (sería un fracaso aunque funcione)

- Que haya que hacer cuentas a mano (dividir el costo de la caja, multiplicar cajas por unidades).
- Que la palabra "granel" siga apareciendo con un significado distinto al que entiende la dueña.
- Que la caja (ventas) se vuelva más lenta o pida datos nuevos al vender.

## Enfoques considerados

- **A. Empaque de compra dentro del producto (elegido).** Cada producto dice cómo se vende (unidad o kilo) y en qué empaque se compra (caja/bulto/paquete/bolsa de N). El costo se escribe por empaque y la app guarda el costo por unidad. Es lo más intuitivo; toca producto, diálogos de escaneo, entrada de mercancía y tablas.
- **B. Calculadora y textos de ayuda, sin cambiar el modelo.** Más barato, pero en cada entrada de mercancía habría que escribir 50 en vez de "1 caja" y hacer la cuenta del costo. Descartado: va contra "súper intuitivo".
- **C. Dos productos (caja y unidad).** Descartado: comparten el mismo código de barras, el lector no sabría cuál es.

## Diseño

### Datos (`Producto`)

- Nuevo `empaque String?`: nombre del empaque (`Caja`, `Bulto`, `Paquete`, `Bolsa`). `null` = se compra suelto.
- Nuevo `unidadesPorEmpaque Float @default(1)`: cuántas unidades (o kilos) trae el empaque. Con `empaque = null` vale 1.
- `precioCompra` **sigue siendo el costo por unidad de venta** (por unidad o por kilo): así no cambian el inventario valorizado, los movimientos ni los reportes. La pantalla muestra y recibe el **costo del empaque** = `precioCompra × unidadesPorEmpaque` (redondeado a pesos).
- `ventaGranel` sigue existiendo con el significado "se vende por kilo" (se pesa en la báscula); `unidadMedida` queda `unidades` o `kg`.
- Validación: con empaque, `unidadesPorEmpaque` ≥ 2 y entero si se vende por unidad; > 0 (decimales permitidos, ej. 22,7 kg) si se vende por kilo.
- Migración SQL: agrega las dos columnas. Corrige datos creados con la casilla vieja: productos con `venta_granel = 1` y unidad `unidades` (o vacía) cuya existencia es entera pasan a `venta_granel = 0` (se venden por unidad).

### Formulario del producto (crear desde el escaneo y Productos → Nuevo/Editar)

Un mismo bloque de campos en los dos lugares:

```
¿Cómo se vende?   (•) Por unidad     ( ) Por kilo (se pesa en la báscula)
¿Cómo lo compras? [Caja ▾] de [ 50 ] unidades        (opciones: Suelto, Caja, Bulto, Paquete, Bolsa)
Costo de la caja        $ [ 1.000 ]   → cada unidad te cuesta $ 20
Precio de venta por unidad  $ [ 500 ]   → ganas $ 480 por unidad
```

- Con "Suelto" desaparece "de N" y el costo es "Costo por unidad" (o "por kilo").
- Ayuda corta debajo, con los dos ejemplos de la tienda: *Avicur: se vende por unidad, se compra en caja de 50, costo de la caja $1.000, precio por unidad $500.* / *Concentrado: se vende por kilo, se compra en bulto de 40 kg, costo del bulto $120.000, precio por kilo $4.000.*
- Al crear desde el escaneo, la existencia se pide así: `Tienes [ 1 ] cajas y [ 12 ] sueltas` (= 62). Sin empaque: `[ 62 ] unidades` / `[ 12,5 ] kg`.
- Aviso suave (no bloquea) si el precio de venta por unidad es menor que el costo por unidad.

### Entrada de mercancía

- Para productos con empaque, cada renglón se cuenta **en empaques**: escanear la caja suma 1 caja; la columna dice `2 cajas (100 und)`; el costo del renglón es **por caja**.
- Productos sin empaque se comportan como hoy (por unidad; por kilo pide los kilos).
- Al confirmar se envía al backend lo mismo que hoy, en unidades: `cantidad = cajas × N`, `precioUnitario = costo de la caja ÷ N`. El backend de movimientos no cambia.

### Caja (ventas)

Sin cambios de comportamiento: escanear vende 1 unidad (o pide kilos). El ticket sigue igual.

### Dónde se ve la existencia

En Productos e Inventario: `62 unidades` y debajo, pequeño, `1 caja + 12`. Por kilo: `52 kg` y `1 bulto + 12 kg`. Las cantidades por kilo se muestran sin ceros de más (`12,5 kg`, no `12,500`). Movimientos queda en unidades.

## Restricciones

- App de escritorio local (Electron + Express + SQLite/Prisma); migraciones SQL aplicadas por el migrador propio.
- Español de Colombia: pesos sin decimales, coma decimal en kilos.
- Pruebas con TDD: backend (Vitest), lógica pura del frontend (Vitest) y E2E con la app real (Playwright); las pruebas nunca imprimen en la impresora real.

## Decisiones del constructor (mías, para revisar)

- Nombres de empaque fijos (Suelto, Caja, Bulto, Paquete, Bolsa) en vez de texto libre: menos errores de escritura y frases correctas ("2 cajas", "1 bulto").
- En Entrada de mercancía los empaques se cuentan enteros; si llega algo suelto se corrige con "Ajustar existencia".
- El Avicur que ya existe queda como "por unidad" con la migración; su caja (50, costo $1.000) se ajusta editándolo en el formulario nuevo.

## Lo que queda para el plan

Orden de los cambios, archivos exactos, pruebas de cada paso y la verificación final (incluido el instalador nuevo).
