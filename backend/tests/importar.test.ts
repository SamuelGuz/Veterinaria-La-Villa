import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb, crearUsuario, crearCategoria, crearProducto, stockDe, prisma } from './helpers/api';

const app = createApp({ desktop: true });
let auth: string;
let usuarioId: number;

beforeEach(async () => {
  await resetDb();
  const u = await crearUsuario('USER');
  auth = u.auth;
  usuarioId = u.user.id;
});

type Fila = Record<string, string | number | null> & { fila: number };

const importar = (filas: Fila[], confirmar = false) =>
  request(app).post('/api/productos/importar').set('Authorization', auth).send({ filas, confirmar });

const buscar = (nombre: string) =>
  prisma.producto.findFirstOrThrow({ where: { nombre }, include: { categoria: true } });

describe('POST /api/productos/importar', () => {
  it('sin confirmar solo resume y no guarda nada', async () => {
    const res = await importar([
      { fila: 2, nombre: 'Avicur', precioVenta: 500 },
      { fila: 3, nombre: 'Collar', precioVenta: 7000 },
    ]);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ guardado: false, crear: 2, actualizar: 0, sinCambios: 0, problemas: [] });
    expect(await prisma.producto.count()).toBe(0);
  });

  it('confirmar crea con categoría General, costo por unidad y existencia inicial con su ajuste', async () => {
    const res = await importar(
      [
        { fila: 2, nombre: 'Avicur', precioVenta: '$ 500', costo: '1.000', existencia: 12, empaque: 'Caja', cantidadPorEmpaque: 50 },
        { fila: 3, nombre: 'Collar', precioVenta: 7000, costo: 5000, existencia: null },
      ],
      true
    );

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ guardado: true, crear: 2, categoriasNuevas: ['General'] });

    const avicur = await buscar('Avicur');
    expect(Number(avicur.precioCompra)).toBe(20);
    expect(Number(avicur.precioVenta)).toBe(500);
    expect(avicur).toMatchObject({ empaque: 'Caja', unidadesPorEmpaque: 50, ventaGranel: false, unidadMedida: 'unidades' });
    expect(avicur.categoria.nombre).toBe('General');
    expect(await stockDe(avicur.id)).toBe(12);
    const movs = await prisma.movimientoInventario.findMany();
    expect(movs).toHaveLength(1);
    expect(movs[0]).toMatchObject({ productoId: avicur.id, tipoMovimiento: 'AJUSTE', cantidad: 12, usuarioId });
    expect(movs[0].notas).toBe('Existencia inicial (importado de Excel)');

    const collar = await buscar('Collar');
    expect(await stockDe(collar.id)).toBe(0);
    expect(collar.empaque).toBeNull();
  });

  it('importar el mismo archivo otra vez da sin cambios', async () => {
    const filas: Fila[] = [
      { fila: 2, nombre: 'Avicur', precioVenta: 500, costo: 1000, empaque: 'Caja', cantidadPorEmpaque: 60, existencia: 3 },
      { fila: 3, nombre: 'Concentrado', precioVenta: 4000, costo: 120000, seVendePor: 'Kilo', empaque: 'Bulto', cantidadPorEmpaque: 40 },
    ];
    await importar(filas, true);

    const res = await importar(filas, true);

    expect(res.body.data).toMatchObject({ crear: 0, actualizar: 0, sinCambios: 2, problemas: [] });
    expect(await prisma.producto.count()).toBe(2);
  });

  it('actualiza un producto existente reconocido por nombre sin tildes ni mayúsculas y no toca su existencia', async () => {
    const cat = await crearCategoria();
    const p = await crearProducto({ nombre: 'Champú Perro', categoriaId: cat.id, precioVenta: 1000, stock: 5 });

    const res = await importar([{ fila: 2, nombre: 'champu  perro', precioVenta: 1200, existencia: 99 }], true);

    expect(res.body.data).toMatchObject({ crear: 0, actualizar: 1, existenciaIgnorada: 1 });
    const despues = await prisma.producto.findUniqueOrThrow({ where: { id: p.id } });
    expect(Number(despues.precioVenta)).toBe(1200);
    expect(despues.categoriaId).toBe(cat.id);
    expect(await stockDe(p.id)).toBe(5);
    expect(await prisma.movimientoInventario.count()).toBe(0);
  });

  it('una fila con código nuevo y el nombre de un producto existente le asigna el código', async () => {
    const cat = await crearCategoria();
    const p = await crearProducto({ nombre: 'Comedero aves', categoriaId: cat.id, precioVenta: 20000 });

    const res = await importar([{ fila: 2, nombre: 'Comedero aves', codigoBarras: '7702001234567', precioVenta: 20000 }], true);

    expect(res.body.data).toMatchObject({ crear: 0, actualizar: 1 });
    expect((await prisma.producto.findUniqueOrThrow({ where: { id: p.id } })).codigoBarras).toBe('7702001234567');
    expect(await prisma.producto.count()).toBe(1);
  });

  it('si el código es de un producto y el nombre de otro, gana el código y se renombra', async () => {
    const cat = await crearCategoria();
    const a = await crearProducto({ nombre: 'Viejo', categoriaId: cat.id, codigoBarras: '111', precioVenta: 100 });
    const b = await crearProducto({ nombre: 'Nuevo', categoriaId: cat.id, precioVenta: 200 });

    const res = await importar([{ fila: 2, nombre: 'Nuevo', codigoBarras: '111', precioVenta: 150 }], true);

    expect(res.body.data).toMatchObject({ crear: 0, actualizar: 1 });
    const aDespues = await prisma.producto.findUniqueOrThrow({ where: { id: a.id } });
    expect(aDespues.nombre).toBe('Nuevo');
    expect(Number(aDespues.precioVenta)).toBe(150);
    expect(Number((await prisma.producto.findUniqueOrThrow({ where: { id: b.id } })).precioVenta)).toBe(200);
  });

  it('celdas vacías de código y categoría no borran lo que ya tenía', async () => {
    const cat = await crearCategoria('Accesorios');
    const p = await crearProducto({ nombre: 'Collar', categoriaId: cat.id, codigoBarras: '7703', precioVenta: 7000 });

    const res = await importar([{ fila: 2, nombre: 'Collar', codigoBarras: null, categoria: '  ', precioVenta: 7500 }], true);

    expect(res.body.data).toMatchObject({ actualizar: 1, categoriasNuevas: [] });
    const despues = await prisma.producto.findUniqueOrThrow({ where: { id: p.id } });
    expect(despues.codigoBarras).toBe('7703');
    expect(despues.categoriaId).toBe(cat.id);
    expect(Number(despues.precioVenta)).toBe(7500);
  });

  it('categoría escrita: reutiliza la existente sin importar tildes y crea las nuevas', async () => {
    const cat = await crearCategoria('Alimentos');

    const res = await importar(
      [
        { fila: 2, nombre: 'Concentrado', categoria: 'alimentos', precioVenta: 4000 },
        { fila: 3, nombre: 'Vacuna triple', categoria: 'Vacunas', precioVenta: 30000 },
        { fila: 4, nombre: 'Vacuna rabia', categoria: 'VACUNAS', precioVenta: 25000 },
      ],
      true
    );

    expect(res.body.data).toMatchObject({ crear: 3, categoriasNuevas: ['Vacunas'] });
    expect((await buscar('Concentrado')).categoriaId).toBe(cat.id);
    expect((await buscar('Vacuna triple')).categoria.nombre).toBe('Vacunas');
    expect((await buscar('Vacuna rabia')).categoria.nombre).toBe('Vacunas');
    expect(await prisma.categoria.count()).toBe(2);
  });

  it('por kilo: precio por kilo, unidad kg y existencia con decimales', async () => {
    const res = await importar([{ fila: 2, nombre: 'Concentrado pollo', seVendePor: 'kilo', precioVenta: 4000, existencia: '12,5' }], true);

    expect(res.body.data).toMatchObject({ crear: 1, problemas: [] });
    const p = await buscar('Concentrado pollo');
    expect(p).toMatchObject({ ventaGranel: true, unidadMedida: 'kg' });
    expect(await stockDe(p.id)).toBe(12.5);
  });

  it('por libra y por gramo: guarda la unidad lb o g (acepta Libra, lb, gramos, gr)', async () => {
    const res = await importar(
      [
        { fila: 2, nombre: 'Sal mineralizada', seVendePor: 'Libra', precioVenta: 2500, existencia: '20,5' },
        { fila: 3, nombre: 'Semilla de pasto', seVendePor: 'gramos', precioVenta: 30, costo: 20000, empaque: 'Bolsa', cantidadPorEmpaque: 1000, existencia: 50000 },
        { fila: 4, nombre: 'Sal yodada', seVendePor: 'lb', precioVenta: 1000 },
        { fila: 5, nombre: 'Semilla de maíz', seVendePor: 'Gr', precioVenta: 10 },
      ],
      true
    );

    expect(res.body.data).toMatchObject({ crear: 4, problemas: [] });
    const sal = await buscar('Sal mineralizada');
    expect(sal).toMatchObject({ ventaGranel: true, unidadMedida: 'lb' });
    expect(await stockDe(sal.id)).toBe(20.5);
    const semilla = await buscar('Semilla de pasto');
    expect(semilla).toMatchObject({ ventaGranel: true, unidadMedida: 'g', empaque: 'Bolsa', unidadesPorEmpaque: 1000 });
    expect(Number(semilla.precioCompra)).toBe(20);
    expect(await stockDe(semilla.id)).toBe(50000);
    expect((await buscar('Sal yodada')).unidadMedida).toBe('lb');
    expect((await buscar('Semilla de maíz')).unidadMedida).toBe('g');
  });

  it('por mililitro y por cc, comprado en frasco (acepta Mililitro, ml, Centímetro (cc), cc)', async () => {
    const res = await importar(
      [
        { fila: 2, nombre: 'Ivermectina 1%', seVendePor: 'Centímetro (cc)', precioVenta: 300, costo: 60000, empaque: 'Frasco', cantidadPorEmpaque: 500, existencia: 1000 },
        { fila: 3, nombre: 'Melaza', seVendePor: 'Mililitro', precioVenta: 5 },
        { fila: 4, nombre: 'Vitamina B12', seVendePor: 'cc', precioVenta: 400 },
        { fila: 5, nombre: 'Yodo', seVendePor: 'ml', precioVenta: 50 },
        { fila: 6, nombre: 'Oxitetraciclina', seVendePor: 'centimetros', precioVenta: 350 },
      ],
      true
    );

    expect(res.body.data).toMatchObject({ crear: 5, problemas: [] });
    const iver = await buscar('Ivermectina 1%');
    expect(iver).toMatchObject({ ventaGranel: true, unidadMedida: 'cc', empaque: 'Frasco', unidadesPorEmpaque: 500 });
    expect(Number(iver.precioCompra)).toBe(120);
    expect(await stockDe(iver.id)).toBe(1000);
    expect((await buscar('Melaza')).unidadMedida).toBe('ml');
    expect((await buscar('Vitamina B12')).unidadMedida).toBe('cc');
    expect((await buscar('Yodo')).unidadMedida).toBe('ml');
    expect((await buscar('Oxitetraciclina')).unidadMedida).toBe('cc');
  });

  it('pasar de Kilo a Libra cambia la unidad; volver a importar igual no cambia nada', async () => {
    await importar([{ fila: 2, nombre: 'Concentrado', seVendePor: 'Kilo', precioVenta: 4000 }], true);

    const res = await importar([{ fila: 2, nombre: 'Concentrado', seVendePor: 'Libra', precioVenta: 2000 }], true);

    expect(res.body.data).toMatchObject({ crear: 0, actualizar: 1, problemas: [] });
    expect(await buscar('Concentrado')).toMatchObject({ ventaGranel: true, unidadMedida: 'lb' });
    const otraVez = await importar([{ fila: 2, nombre: 'Concentrado', seVendePor: 'Libra', precioVenta: 2000 }], true);
    expect(otraVez.body.data).toMatchObject({ actualizar: 0, sinCambios: 1 });
  });

  it('un producto guardado como "kilogramos" con "Kilo" en el Excel queda sin cambios', async () => {
    const cat = await crearCategoria();
    await crearProducto({ nombre: 'Croqueta', categoriaId: cat.id, ventaGranel: true, unidadMedida: 'kilogramos', precioVenta: 100 });

    const res = await importar([{ fila: 2, nombre: 'Croqueta', seVendePor: 'Kilo', precioVenta: 100 }], true);

    expect(res.body.data).toMatchObject({ actualizar: 0, sinCambios: 1 });
  });

  it('las filas con problemas se saltan, las demás se guardan', async () => {
    const cat = await crearCategoria();
    await crearProducto({ nombre: 'Dado de baja', categoriaId: cat.id, precioVenta: 100, activo: false });
    await crearProducto({ nombre: 'Gemelo', categoriaId: cat.id, precioVenta: 100 });
    await crearProducto({ nombre: 'gemelo', categoriaId: cat.id, precioVenta: 100 });

    const casos: [Fila, RegExp][] = [
      [{ fila: 3, nombre: null, precioVenta: 100 }, /nombre/i],
      [{ fila: 4, nombre: 'Sin precio', precioVenta: null }, /precio de venta/i],
      [{ fila: 5, nombre: 'Precio cero', precioVenta: 0 }, /precio de venta/i],
      [{ fila: 6, nombre: 'Costo raro', precioVenta: 100, costo: 'abc' }, /costo/i],
      [{ fila: 7, nombre: 'Por litro', precioVenta: 100, seVendePor: 'Litro' }, /Unidad, Kilo, Libra, Gramo, Mililitro o Centímetro/],
      [{ fila: 8, nombre: 'Caja sin cantidad', precioVenta: 100, empaque: 'Caja' }, /unidades trae/],
      [{ fila: 9, nombre: 'Media unidad', precioVenta: 100, existencia: 1.5 }, /sin decimales/],
      [{ fila: 10, nombre: 'Bueno', precioVenta: 900 }, /fila 2/],
      [{ fila: 11, nombre: 'Dado de baja', precioVenta: 100 }, /Actívalo/],
      [{ fila: 12, nombre: 'GEMELO', precioVenta: 100 }, /varios productos/],
      [{ fila: 13, nombre: 'Empaque raro', precioVenta: 100, empaque: 'Costal', cantidadPorEmpaque: 10 }, /Caja, Bulto, Paquete, Bolsa o Frasco/],
    ];
    const res = await importar([{ fila: 2, nombre: 'Bueno', precioVenta: 1000 }, ...casos.map(([f]) => f)], true);

    expect(res.status).toBe(200);
    expect(res.body.data.crear).toBe(1);
    const problemas: { fila: number; motivo: string }[] = res.body.data.problemas;
    expect(problemas.map((p) => p.fila)).toEqual(casos.map(([f]) => f.fila));
    for (const [f, motivo] of casos) {
      expect(problemas.find((p) => p.fila === f.fila)?.motivo).toMatch(motivo);
    }
    expect(Number((await buscar('Bueno')).precioVenta)).toBe(1000);
    expect(await prisma.producto.count()).toBe(4);
  });

  it('importa 800 filas de una vez', async () => {
    const filas: Fila[] = Array.from({ length: 800 }, (_, i) => ({
      fila: i + 2,
      nombre: `Producto ${i + 1}`,
      precioVenta: 1000 + i,
      costo: 500,
      existencia: i % 3,
    }));

    const res = await importar(filas, true);

    expect(res.status).toBe(200);
    expect(res.body.data.crear).toBe(800);
    expect(await prisma.producto.count()).toBe(800);
  }, 120_000);

  it('requiere sesión', async () => {
    const res = await request(app).post('/api/productos/importar').send({ filas: [{ fila: 2, nombre: 'X', precioVenta: 1 }] });
    expect(res.status).toBe(401);
  });

  it('rechaza más de 5000 filas', async () => {
    const filas = Array.from({ length: 5001 }, (_, i) => ({ fila: i + 2, nombre: `P${i}`, precioVenta: 1 }));
    const res = await importar(filas);
    expect(res.status).toBe(400);
  });
});
