import { describe, it, expect } from 'vitest';
import {
  carritoReducer,
  carritoVacio,
  interpretarEntrada,
  totalesCarrito,
  subtotalRenglon,
  problemasDeStock,
  formatoCantidad,
  normalizarTexto,
  unidadCorta,
  nombreUnidad,
  cuantosDe,
  pareceCodigoDeBarras,
  errorDeCantidad,
  errorDePago,
  sugerenciasDePago,
  ProductoCaja,
} from './cart';

const lata: ProductoCaja = { id: 1, nombre: 'Lata Gato', codigoBarras: '111', precio: 30, ventaGranel: false, unidadMedida: 'unidades', stock: 10, activo: true };
const croqueta: ProductoCaja = { id: 2, nombre: 'Croqueta Granel', codigoBarras: '222', precio: 60, ventaGranel: true, unidadMedida: 'kg', stock: 5, activo: true };

describe('interpretarEntrada', () => {
  it('un código solo, sin cantidad', () => {
    expect(interpretarEntrada(' 7501234 ')).toEqual({ cantidad: null, texto: '7501234' });
  });

  it('el prefijo 3* indica la cantidad', () => {
    expect(interpretarEntrada('3*7501234')).toEqual({ cantidad: 3, texto: '7501234' });
  });

  it('acepta decimales con punto o coma en la cantidad (granel)', () => {
    expect(interpretarEntrada('1.5*222')).toEqual({ cantidad: 1.5, texto: '222' });
    expect(interpretarEntrada('1,25*222')).toEqual({ cantidad: 1.25, texto: '222' });
  });

  it('texto sin asterisco se trata como búsqueda por nombre o código', () => {
    expect(interpretarEntrada('croqueta')).toEqual({ cantidad: null, texto: 'croqueta' });
  });

  it('una cantidad inválida (0) no se toma como multiplicador', () => {
    expect(interpretarEntrada('0*111')).toEqual({ cantidad: null, texto: '0*111' });
  });
});

describe('carritoReducer', () => {
  it('agregar un producto nuevo crea un renglón y lo selecciona', () => {
    const c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 1 });
    expect(c.renglones).toEqual([{ producto: lata, cantidad: 1 }]);
    expect(c.seleccionado).toBe(1);
  });

  it('volver a escanear el mismo producto suma en el mismo renglón', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 1 });
    c = carritoReducer(c, { type: 'agregar', producto: croqueta, cantidad: 0.5 });
    c = carritoReducer(c, { type: 'agregar', producto: lata, cantidad: 3 });
    expect(c.renglones.map((r) => [r.producto.id, r.cantidad])).toEqual([
      [1, 4],
      [2, 0.5],
    ]);
    expect(c.seleccionado).toBe(1);
  });

  it('las cantidades a granel se redondean a 3 decimales (sin errores de punto flotante)', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: croqueta, cantidad: 0.1 });
    c = carritoReducer(c, { type: 'agregar', producto: croqueta, cantidad: 0.2 });
    expect(c.renglones[0].cantidad).toBe(0.3);
  });

  it('incrementar y decrementar con +/-; llegar a 0 quita el renglón', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 1 });
    c = carritoReducer(c, { type: 'incrementar', productoId: 1, delta: 1 });
    expect(c.renglones[0].cantidad).toBe(2);
    c = carritoReducer(c, { type: 'incrementar', productoId: 1, delta: -1 });
    c = carritoReducer(c, { type: 'incrementar', productoId: 1, delta: -1 });
    expect(c.renglones).toEqual([]);
    expect(c.seleccionado).toBeNull();
  });

  it('fijar la cantidad reemplaza la anterior', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: croqueta, cantidad: 1 });
    c = carritoReducer(c, { type: 'fijarCantidad', productoId: 2, cantidad: 2.345 });
    expect(c.renglones[0].cantidad).toBe(2.345);
  });

  it('fijar el precio (costo en entrada de mercancía) cambia solo ese renglón y nunca queda negativo', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 2 });
    c = carritoReducer(c, { type: 'agregar', producto: croqueta, cantidad: 1 });
    c = carritoReducer(c, { type: 'fijarPrecio', productoId: 1, precio: 22.5 });
    expect(c.renglones.map((r) => r.producto.precio)).toEqual([22.5, 60]);
    c = carritoReducer(c, { type: 'fijarPrecio', productoId: 1, precio: -5 });
    expect(c.renglones[0].producto.precio).toBe(0);
  });

  it('quitar el renglón seleccionado selecciona el último que queda', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 1 });
    c = carritoReducer(c, { type: 'agregar', producto: croqueta, cantidad: 1 });
    c = carritoReducer(c, { type: 'quitar', productoId: 2 });
    expect(c.renglones.map((r) => r.producto.id)).toEqual([1]);
    expect(c.seleccionado).toBe(1);
  });

  it('vaciar deja el carrito limpio', () => {
    const c = carritoReducer(
      carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 1 }),
      { type: 'vaciar' }
    );
    expect(c).toEqual(carritoVacio);
  });
});

describe('totales', () => {
  it('subtotal redondeado a centavos', () => {
    expect(subtotalRenglon({ producto: { ...croqueta, precio: 59.9 }, cantidad: 1.255 })).toBe(75.17);
  });

  it('total y número de artículos (granel cuenta como 1 artículo)', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 3 });
    c = carritoReducer(c, { type: 'agregar', producto: croqueta, cantidad: 1.5 });
    expect(totalesCarrito(c)).toEqual({ total: 180, articulos: 4 });
  });
});

describe('problemasDeStock', () => {
  it('lista los productos que piden más de lo disponible', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 11 });
    c = carritoReducer(c, { type: 'agregar', producto: croqueta, cantidad: 5 });
    expect(problemasDeStock(c)).toEqual([{ productoId: 1, nombre: 'Lata Gato', disponible: 10, solicitado: 11 }]);
  });
});

describe('formato y búsqueda', () => {
  it('cantidades por unidad sin decimales y por kilo sin ceros de más (hasta 3 decimales)', () => {
    expect(formatoCantidad(3, false)).toBe('3');
    expect(formatoCantidad(1.5, true)).toBe('1,5');
    expect(formatoCantidad(1.25, true)).toBe('1,25');
    expect(formatoCantidad(0.125, true)).toBe('0,125');
    expect(formatoCantidad(50, true)).toBe('50');
  });

  it('normaliza texto para buscar sin acentos ni mayúsculas', () => {
    expect(normalizarTexto('  Champú ANTIPULGAS Ñu ')).toBe('champu antipulgas nu');
  });
});

describe('unidadCorta', () => {
  it('abrevia las unidades de medida para el ticket y la caja', () => {
    expect(unidadCorta('kilogramo')).toBe('kg');
    expect(unidadCorta('Kilogramos')).toBe('kg');
    expect(unidadCorta('kg')).toBe('kg');
    expect(unidadCorta('gramo')).toBe('g');
    expect(unidadCorta('litro')).toBe('L');
    expect(unidadCorta('mililitro')).toBe('ml');
    expect(unidadCorta('costal')).toBe('costal');
    expect(unidadCorta(null)).toBe('kg');
    expect(unidadCorta('  ')).toBe('kg');
  });
});

describe('por kilo, por libra o por gramo', () => {
  it('abrevia libra y gramo', () => {
    expect(unidadCorta('libra')).toBe('lb');
    expect(unidadCorta('Libras')).toBe('lb');
    expect(unidadCorta('lb')).toBe('lb');
    expect(unidadCorta('gr')).toBe('g');
    expect(unidadCorta('g')).toBe('g');
  });

  it('nombra la unidad en singular y en plural', () => {
    expect(nombreUnidad('kg')).toBe('kilo');
    expect(nombreUnidad('kilogramos', true)).toBe('kilos');
    expect(nombreUnidad('lb')).toBe('libra');
    expect(nombreUnidad('lb', true)).toBe('libras');
    expect(nombreUnidad('g')).toBe('gramo');
    expect(nombreUnidad('gramos', true)).toBe('gramos');
    expect(nombreUnidad('L')).toBe('L');
  });

  it('pregunta cuánto lleva con la palabra correcta', () => {
    expect(cuantosDe('kg')).toBe('cuántos kg');
    expect(cuantosDe('lb')).toBe('cuántas libras');
    expect(cuantosDe('g')).toBe('cuántos gramos');
  });

  it('en gramos deja escribir 12.000, pero no un código de barras', () => {
    expect(errorDeCantidad('12000', true, 'g')).toBeNull();
    expect(errorDeCantidad('12000', true, 'kg')).toMatch(/demasiado grande/);
    expect(errorDeCantidad('12000', true, 'lb')).toMatch(/demasiado grande/);
    expect(errorDeCantidad('7702001234567', true, 'g')).toMatch(/código de barras/);
  });
});

describe('por mililitro o por cc (líquidos)', () => {
  it('abrevia mililitros y centímetros', () => {
    expect(unidadCorta('mililitros')).toBe('ml');
    expect(unidadCorta('ml')).toBe('ml');
    expect(unidadCorta('cc')).toBe('cc');
    expect(unidadCorta('Centímetros')).toBe('cc');
    expect(unidadCorta('centimetro')).toBe('cc');
  });

  it('nombra la unidad y pregunta cuánto lleva', () => {
    expect(nombreUnidad('ml')).toBe('mililitro');
    expect(nombreUnidad('ml', true)).toBe('mililitros');
    expect(nombreUnidad('cc')).toBe('cc');
    expect(nombreUnidad('cc', true)).toBe('cc');
    expect(cuantosDe('ml')).toBe('cuántos ml');
    expect(cuantosDe('cc')).toBe('cuántos cc');
  });

  it('en ml y cc deja escribir 12.000', () => {
    expect(errorDeCantidad('12000', true, 'ml')).toBeNull();
    expect(errorDeCantidad('12000', true, 'cc')).toBeNull();
    expect(errorDeCantidad('7702001234567', true, 'cc')).toMatch(/código de barras/);
  });
});

describe('valores tecleados en los diálogos (protección contra escaneos)', () => {
  it('detecta un código de barras escrito en un campo numérico', () => {
    expect(pareceCodigoDeBarras('7501234567890')).toBe(true);
    expect(pareceCodigoDeBarras(' 12345678 ')).toBe(true);
    expect(pareceCodigoDeBarras('500')).toBe(false);
    expect(pareceCodigoDeBarras('1.5')).toBe(false);
  });

  it('errorDeCantidad: vacío, inválido, decimales en unidades, códigos y topes', () => {
    expect(errorDeCantidad('', false)).toBeNull();
    expect(errorDeCantidad('2', false)).toBeNull();
    expect(errorDeCantidad('1.5', true)).toBeNull();
    expect(errorDeCantidad('1,25', true)).toBeNull();
    expect(errorDeCantidad('0', true)).toMatch(/mayor a 0/);
    expect(errorDeCantidad('abc', true)).toMatch(/mayor a 0/);
    expect(errorDeCantidad('1.5', false)).toMatch(/por unidad/);
    expect(errorDeCantidad('7501234567890', true)).toMatch(/código de barras/);
    expect(errorDeCantidad('10000', false)).toMatch(/demasiado grande/);
  });

  it('errorDePago: vacío es pago exacto; un código o un monto absurdo no se aceptan', () => {
    expect(errorDePago('', 12000)).toBeNull();
    expect(errorDePago('100000', 5000)).toBeNull(); // billete de 100 mil por algo de 5 mil
    expect(errorDePago('10000', 12000)).toBeNull(); // falta dinero: se muestra aparte
    expect(errorDePago('abc', 12000)).toMatch(/monto válido/);
    expect(errorDePago('7501234567890', 12000)).toMatch(/código de barras/);
    expect(errorDePago('5000000', 12000)).toMatch(/demasiado grande/);
  });
});

describe('actualizarProductos', () => {
  it('refresca stock y datos de los renglones guardados sin tocar cantidades', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: { ...lata, stock: 0 }, cantidad: 2 });
    c = carritoReducer(c, { type: 'actualizarProductos', productos: [{ ...lata, stock: 30, precio: 31 }] });
    expect(c.renglones[0]).toEqual({ producto: { ...lata, stock: 30, precio: 31 }, cantidad: 2 });
  });

  it('puede conservar el precio editado (costo en la entrada de mercancía)', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 1 });
    c = carritoReducer(c, { type: 'fijarPrecio', productoId: 1, precio: 22 });
    c = carritoReducer(c, { type: 'actualizarProductos', productos: [{ ...lata, stock: 50, precio: 20 }], conservarPrecio: true });
    expect(c.renglones[0].producto).toMatchObject({ stock: 50, precio: 22 });
  });

  it('en la entrada, un renglón conserva el empaque con el que se contó aunque el producto se edite', () => {
    let c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 5 });
    c = carritoReducer(c, { type: 'actualizarProductos', productos: [{ ...lata, empaque: 'Caja', porEmpaque: 24, precio: 48000 }], conservarPrecio: true });
    expect(c.renglones[0].producto.empaque ?? null).toBeNull();
    expect(c.renglones[0].producto.precio).toBe(lata.precio);
  });

  it('deja igual los renglones de productos que ya no están en el catálogo', () => {
    const c = carritoReducer(carritoVacio, { type: 'agregar', producto: lata, cantidad: 1 });
    expect(carritoReducer(c, { type: 'actualizarProductos', productos: [] })).toEqual(c);
  });
});

describe('sugerenciasDePago (botones rápidos de "Pagó con")', () => {
  it('redondea hacia arriba a montos con los que la gente paga', () => {
    expect(sugerenciasDePago(175850)).toEqual([180000, 200000]);
    expect(sugerenciasDePago(5200)).toEqual([10000, 20000, 50000, 100000]);
  });

  it('no repite el total exacto (para eso está "Exacto")', () => {
    expect(sugerenciasDePago(20000)).toEqual([50000, 100000]);
  });

  it('máximo cuatro sugerencias', () => {
    expect(sugerenciasDePago(1500)).toEqual([2000, 5000, 10000, 20000]);
  });
});
