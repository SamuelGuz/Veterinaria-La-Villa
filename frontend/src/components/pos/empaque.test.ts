import { describe, it, expect } from 'vitest';
import {
  CamposProducto,
  aCamposProducto,
  aPayloadProducto,
  desgloseExistencia,
  errorCamposProducto,
  existenciaInicial,
  itemsDeEntrada,
  resumenCostos,
  textoEmpaques,
} from './empaque';
import { aProductoCaja } from './useCatalogo';
import { ProductoCaja } from './cart';
import { Producto } from '@/lib/api';

const avicur: CamposProducto = { porKilo: false, unidadPeso: 'kg', empaque: 'Caja', porEmpaque: '50', costo: '1000', precio: '500' };
const concentrado: CamposProducto = { porKilo: true, unidadPeso: 'kg', empaque: 'Bulto', porEmpaque: '40', costo: '120000', precio: '4000' };
const suelto: CamposProducto = { porKilo: false, unidadPeso: 'kg', empaque: null, porEmpaque: '', costo: '200', precio: '3000' };

describe('textoEmpaques', () => {
  it('nombra los empaques en singular y plural', () => {
    expect(textoEmpaques('Caja', 1)).toBe('1 caja');
    expect(textoEmpaques('Caja', 2)).toBe('2 cajas');
    expect(textoEmpaques('Bulto', 3)).toBe('3 bultos');
    expect(textoEmpaques('Paquete', 2)).toBe('2 paquetes');
    expect(textoEmpaques('Bolsa', 1)).toBe('1 bolsa');
  });
});

describe('desgloseExistencia', () => {
  it('muestra empaques completos y lo que sobra', () => {
    expect(desgloseExistencia(62, 'Caja', 50, false, 'unidades')).toBe('1 caja + 12');
    expect(desgloseExistencia(100, 'Caja', 50, false, 'unidades')).toBe('2 cajas');
    expect(desgloseExistencia(52.5, 'Bulto', 40, true, 'kg')).toBe('1 bulto + 12,5 kg');
    expect(desgloseExistencia(45.4, 'Bulto', 22.7, true, 'kg')).toBe('2 bultos');
  });

  it('no muestra nada sin empaque o si no alcanza para uno completo', () => {
    expect(desgloseExistencia(12, 'Caja', 50, false, 'unidades')).toBeNull();
    expect(desgloseExistencia(62, null, 1, false, 'unidades')).toBeNull();
    expect(desgloseExistencia(-3, 'Caja', 50, false, 'unidades')).toBeNull();
  });
});

describe('aPayloadProducto', () => {
  it('Avicur: caja de 50 a $1.000 → cada unidad cuesta $20', () => {
    expect(aPayloadProducto(avicur)).toEqual({
      ventaGranel: false,
      unidadMedida: 'unidades',
      empaque: 'Caja',
      unidadesPorEmpaque: 50,
      precioCompra: 20,
      precioVenta: 500,
    });
  });

  it('Concentrado: bulto de 40 kg a $120.000 → el kilo cuesta $3.000', () => {
    expect(aPayloadProducto(concentrado)).toEqual({
      ventaGranel: true,
      unidadMedida: 'kg',
      empaque: 'Bulto',
      unidadesPorEmpaque: 40,
      precioCompra: 3000,
      precioVenta: 4000,
    });
  });

  it('suelto: el costo escrito es el de cada unidad', () => {
    expect(aPayloadProducto(suelto)).toMatchObject({ empaque: null, unidadesPorEmpaque: 1, precioCompra: 200, precioVenta: 3000 });
  });

  it('entiende los puntos de miles en pesos y la coma decimal en kilos', () => {
    expect(aPayloadProducto({ ...concentrado, costo: '120.000', precio: '$ 4.000', porEmpaque: '22,7' })).toMatchObject({
      unidadesPorEmpaque: 22.7,
      precioCompra: 5286.34,
      precioVenta: 4000,
    });
  });

  it('el número escrito en el costo pasa a ser el de la caja al elegir un empaque (no se multiplica)', () => {
    const antes = aCamposProducto({ ventaGranel: false, unidadMedida: 'unidades', empaque: null, unidadesPorEmpaque: 1, precioCompra: 1000, precioVenta: 500 });
    expect(antes.costo).toBe('1000');
    expect(aPayloadProducto({ ...antes, empaque: 'Caja', porEmpaque: '50' }).precioCompra).toBe(20);
  });
});

describe('aCamposProducto', () => {
  it('producto nuevo: por unidad, suelto y sin precios', () => {
    expect(aCamposProducto()).toEqual({ porKilo: false, unidadPeso: 'kg', empaque: null, porEmpaque: '', costo: '', precio: '' });
  });

  it('muestra el costo del empaque y vuelve al mismo costo por unidad', () => {
    const campos = aCamposProducto({ ventaGranel: false, unidadMedida: 'unidades', empaque: 'Caja', unidadesPorEmpaque: 3, precioCompra: '333.33', precioVenta: '500' });
    expect(campos).toMatchObject({ empaque: 'Caja', porEmpaque: '3', costo: '1000', precio: '500' });
    expect(aPayloadProducto(campos).precioCompra).toBe(333.33);
  });

  it('por kilo con bulto de 22,7 escribe la coma decimal', () => {
    expect(aCamposProducto({ ventaGranel: true, unidadMedida: 'kg', empaque: 'Bulto', unidadesPorEmpaque: 22.7, precioCompra: 3000, precioVenta: 4000 }).porEmpaque).toBe('22,7');
  });

  it('conserva la unidad de un producto por peso que no es kg', () => {
    const campos = aCamposProducto({ ventaGranel: true, unidadMedida: 'gramo', empaque: null, unidadesPorEmpaque: 1, precioCompra: 200, precioVenta: 2000 });
    expect(campos.unidadPeso).toBe('gramo');
    expect(aPayloadProducto(campos).unidadMedida).toBe('gramo');
  });

  it('un empaque desconocido se trata como suelto', () => {
    expect(aCamposProducto({ ventaGranel: false, unidadMedida: 'unidades', empaque: 'Caneca', unidadesPorEmpaque: 5, precioCompra: 10, precioVenta: 20 }).empaque).toBeNull();
  });
});

describe('errorCamposProducto', () => {
  it('acepta los ejemplos de la tienda', () => {
    expect(errorCamposProducto(avicur)).toBeNull();
    expect(errorCamposProducto(concentrado)).toBeNull();
    expect(errorCamposProducto(suelto)).toBeNull();
    expect(errorCamposProducto({ ...concentrado, porEmpaque: '22,7' })).toBeNull();
  });

  it('por unidad, la caja trae 2 o más unidades enteras', () => {
    expect(errorCamposProducto({ ...avicur, porEmpaque: '1' })).toContain('caja');
    expect(errorCamposProducto({ ...avicur, porEmpaque: '2,5' })).toContain('caja');
    expect(errorCamposProducto({ ...avicur, porEmpaque: '' })).toContain('caja');
  });

  it('por kilo, el bulto trae más de 0 kg', () => {
    expect(errorCamposProducto({ ...concentrado, porEmpaque: '0' })).toContain('bulto');
  });

  it('por libra o por gramo, el aviso del empaque dice libras o gramos', () => {
    expect(errorCamposProducto({ ...concentrado, porEmpaque: '' })).toBe('Escribe cuántos kg trae el bulto');
    expect(errorCamposProducto({ ...concentrado, unidadPeso: 'lb', porEmpaque: '' })).toBe('Escribe cuántas libras trae el bulto');
    expect(errorCamposProducto({ ...concentrado, unidadPeso: 'g', porEmpaque: '' })).toBe('Escribe cuántos gramos trae el bulto');
  });

  it('un líquido por cc se compra en frasco', () => {
    const iver: CamposProducto = { porKilo: true, unidadPeso: 'cc', empaque: 'Frasco', porEmpaque: '500', costo: '60000', precio: '300' };
    expect(errorCamposProducto(iver)).toBeNull();
    expect(errorCamposProducto({ ...iver, porEmpaque: '' })).toBe('Escribe cuántos cc trae el frasco');
    expect(aPayloadProducto(iver)).toMatchObject({ ventaGranel: true, unidadMedida: 'cc', empaque: 'Frasco', unidadesPorEmpaque: 500, precioCompra: 120 });
    expect(textoEmpaques('Frasco', 2)).toBe('2 frascos');
    expect(aCamposProducto({ ventaGranel: true, unidadMedida: 'cc', empaque: 'Frasco', unidadesPorEmpaque: 500, precioCompra: 120, precioVenta: 300 })).toMatchObject({
      unidadPeso: 'cc',
      empaque: 'Frasco',
      porEmpaque: '500',
      costo: '60000',
    });
  });

  it('pide el precio de venta y números válidos', () => {
    expect(errorCamposProducto({ ...avicur, precio: '' })).toContain('precio');
    expect(errorCamposProducto({ ...avicur, costo: 'abc' })).toContain('costo');
    expect(errorCamposProducto({ ...avicur, costo: '' })).toBeNull();
  });
});

describe('resumenCostos', () => {
  it('calcula el costo por unidad y la ganancia', () => {
    expect(resumenCostos(avicur)).toEqual({ costoUnidad: 20, ganancia: 480, perdida: false });
  });

  it('avisa si se vende por debajo del costo', () => {
    expect(resumenCostos({ ...avicur, precio: '10' })).toEqual({ costoUnidad: 20, ganancia: -10, perdida: true });
  });

  it('sin unidades por empaque todavía no hay cuentas', () => {
    expect(resumenCostos({ ...avicur, porEmpaque: '' })).toEqual({ costoUnidad: null, ganancia: null, perdida: false });
  });
});

describe('existenciaInicial', () => {
  it('cajas completas más sueltas', () => {
    expect(existenciaInicial(avicur, '1', '12')).toBe(62);
    expect(existenciaInicial(avicur, '2', '')).toBe(100);
    expect(existenciaInicial(avicur, '', '')).toBe(0);
  });

  it('bultos más kilos sueltos', () => {
    expect(existenciaInicial(concentrado, '1', '12,5')).toBe(52.5);
  });

  it('sin empaque se usa solo la cantidad suelta', () => {
    expect(existenciaInicial({ ...concentrado, empaque: null }, '', '12,5')).toBe(12.5);
    expect(existenciaInicial(suelto, '', '62')).toBe(62);
  });

  it('rechaza decimales donde se cuenta por unidad y números inválidos', () => {
    expect(typeof existenciaInicial(suelto, '', '2,5')).toBe('string');
    expect(typeof existenciaInicial(avicur, '1,5', '')).toBe('string');
    expect(typeof existenciaInicial(avicur, '', '-3')).toBe('string');
    expect(typeof existenciaInicial(avicur, 'x', '')).toBe('string');
  });
});

describe('entrada de mercancía por empaques', () => {
  const productoAvicur = {
    id: '4',
    nombre: 'Avicur',
    codigoBarras: '7708589194921',
    ventaGranel: false,
    unidadMedida: 'unidades',
    empaque: 'Caja',
    unidadesPorEmpaque: 50,
    precioCompra: '20',
    precioVenta: '500',
    stockActual: 62,
    activo: true,
  } as unknown as Producto;

  it('en la entrada se cuenta en cajas y el costo es el de la caja', () => {
    expect(aProductoCaja(productoAvicur, 'compra')).toMatchObject({ precio: 1000, ventaGranel: false, empaque: 'Caja', porEmpaque: 50, stock: 62 });
  });

  it('en la caja (ventas) nada cambia: se vende por unidad a su precio', () => {
    const p = aProductoCaja(productoAvicur, 'venta');
    expect(p).toMatchObject({ precio: 500, ventaGranel: false });
    expect(p.empaque ?? null).toBeNull();
  });

  it('un producto por kilo comprado en bulto se cuenta en bultos enteros', () => {
    const concentrado = { ...productoAvicur, ventaGranel: true, unidadMedida: 'kg', empaque: 'Bulto', unidadesPorEmpaque: 40, precioCompra: '3000' } as unknown as Producto;
    expect(aProductoCaja(concentrado, 'compra')).toMatchObject({ precio: 120000, ventaGranel: false, empaque: 'Bulto', porEmpaque: 40 });
  });

  const renglon = (producto: Partial<ProductoCaja>, cantidad: number) => ({
    producto: { id: 1, nombre: 'X', codigoBarras: null, precio: 0, ventaGranel: false, unidadMedida: 'unidades', stock: 0, activo: true, ...producto },
    cantidad,
  });

  it('al registrar convierte cajas a unidades y el costo de la caja a costo por unidad', () => {
    expect(itemsDeEntrada([renglon({ id: 4, empaque: 'Caja', porEmpaque: 50, precio: 1000 }, 2)])).toEqual([
      { productoId: 4, cantidad: 100, precioUnitario: 20 },
    ]);
    expect(itemsDeEntrada([renglon({ id: 7, empaque: 'Bulto', porEmpaque: 40, precio: 120000 }, 1)])).toEqual([
      { productoId: 7, cantidad: 40, precioUnitario: 3000 },
    ]);
  });

  it('los renglones sueltos (o guardados antes de los empaques) se envían igual que antes', () => {
    expect(itemsDeEntrada([renglon({ id: 2, precio: 200 }, 3), renglon({ id: 3, precio: 6000, ventaGranel: true }, 1.25)])).toEqual([
      { productoId: 2, cantidad: 3, precioUnitario: 200 },
      { productoId: 3, cantidad: 1.25, precioUnitario: 6000 },
    ]);
  });
});
