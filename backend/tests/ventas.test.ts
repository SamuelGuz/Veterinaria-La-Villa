import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb, crearUsuario, crearCategoria, crearProducto, stockDe, prisma } from './helpers/api';

const app = createApp({ desktop: true });
let auth: string;
let usuarioId: number;
let categoriaId: number;

beforeEach(async () => {
  await resetDb();
  const u = await crearUsuario('USER');
  auth = u.auth;
  usuarioId = u.user.id;
  categoriaId = (await crearCategoria()).id;
});

const vender = (body: object) => request(app).post('/api/ventas').set('Authorization', auth).send(body);

describe('POST /api/ventas', () => {
  it('registra una venta de varios productos, descuenta stock y numera el folio', async () => {
    const shampoo = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, precioVenta: 85.5, stock: 10 });
    const collar = await crearProducto({ nombre: 'Collar', categoriaId, precioVenta: 120, stock: 3 });

    const res = await vender({
      items: [
        { productoId: shampoo.id, cantidad: 2 },
        { productoId: collar.id, cantidad: 1 },
      ],
      metodoPago: 'TARJETA',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBe(1);
    expect(Number(res.body.data.total)).toBe(291);
    expect(res.body.data.metodoPago).toBe('TARJETA');
    expect(res.body.data.usuario.nombre).toBe('Carlos Cajero');
    expect(res.body.data.renglones).toHaveLength(2);
    expect(await stockDe(shampoo.id)).toBe(8);
    expect(await stockDe(collar.id)).toBe(2);

    const movs = await prisma.movimientoInventario.findMany({ where: { ventaId: 1 } });
    expect(movs).toHaveLength(2);
    expect(movs.every((m) => m.tipoMovimiento === 'VENTA' && m.usuarioId === usuarioId)).toBe(true);

    const segunda = await vender({ items: [{ productoId: collar.id, cantidad: 1 }] });
    expect(segunda.body.data.id).toBe(2);
  });

  it('calcula el cambio cuando se paga en efectivo', async () => {
    const p = await crearProducto({ nombre: 'Croqueta 2kg', categoriaId, precioVenta: 349.9, stock: 5 });

    const res = await vender({ items: [{ productoId: p.id, cantidad: 1 }], metodoPago: 'EFECTIVO', pagoCon: 500 });

    expect(res.status).toBe(201);
    expect(Number(res.body.data.pagoCon)).toBe(500);
    expect(Number(res.body.data.cambio)).toBe(150.1);
  });

  it('rechaza un pago en efectivo menor al total y no registra nada', async () => {
    const p = await crearProducto({ nombre: 'Croqueta 2kg', categoriaId, precioVenta: 349.9, stock: 5 });

    const res = await vender({ items: [{ productoId: p.id, cantidad: 1 }], metodoPago: 'EFECTIVO', pagoCon: 300 });

    expect(res.status).toBe(400);
    expect(await prisma.venta.count()).toBe(0);
    expect(await stockDe(p.id)).toBe(5);
  });

  it('con stock insuficiente responde 400 y deshace todo (ningún renglón se descuenta)', async () => {
    const shampoo = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, precioVenta: 85, stock: 10 });
    const collar = await crearProducto({ nombre: 'Collar', categoriaId, precioVenta: 120, stock: 1 });

    const res = await vender({
      items: [
        { productoId: shampoo.id, cantidad: 2 },
        { productoId: collar.id, cantidad: 2 },
      ],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Collar');
    expect(await stockDe(shampoo.id)).toBe(10);
    expect(await stockDe(collar.id)).toBe(1);
    expect(await prisma.venta.count()).toBe(0);
    expect(await prisma.movimientoInventario.count()).toBe(0);
  });

  it('junta renglones repetidos del mismo producto y valida el stock con la suma', async () => {
    const p = await crearProducto({ nombre: 'Lata Gato', categoriaId, precioVenta: 30, stock: 3 });

    const excede = await vender({ items: [{ productoId: p.id, cantidad: 2 }, { productoId: p.id, cantidad: 2 }] });
    expect(excede.status).toBe(400);

    const ok = await vender({ items: [{ productoId: p.id, cantidad: 1 }, { productoId: p.id, cantidad: 2 }] });
    expect(ok.status).toBe(201);
    expect(ok.body.data.renglones).toHaveLength(1);
    expect(ok.body.data.renglones[0].cantidad).toBe(3);
    expect(await stockDe(p.id)).toBe(0);
  });

  it('vende a granel por peso con decimales', async () => {
    const p = await crearProducto({ nombre: 'Croqueta Granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', precioVenta: 60, stock: 10 });

    const res = await vender({ items: [{ productoId: p.id, cantidad: 1.5 }] });

    expect(res.status).toBe(201);
    expect(Number(res.body.data.total)).toBe(90);
    expect(res.body.data.renglones[0].cantidad).toBe(1.5);
    expect(res.body.data.renglones[0].unidadMedida).toBe('kg');
    expect(await stockDe(p.id)).toBe(8.5);
  });

  it('vende por libra y por gramo, cada uno con su unidad (12.000 g no es una cantidad absurda)', async () => {
    const sal = await crearProducto({ nombre: 'Sal mineralizada', categoriaId, ventaGranel: true, unidadMedida: 'lb', precioVenta: 2500, stock: 20 });
    const semilla = await crearProducto({ nombre: 'Semilla de pasto', categoriaId, ventaGranel: true, unidadMedida: 'g', precioVenta: 30, stock: 50000 });

    const res = await vender({ items: [{ productoId: sal.id, cantidad: 2.5 }, { productoId: semilla.id, cantidad: 12000 }] });

    expect(res.status).toBe(201);
    expect(Number(res.body.data.total)).toBe(6250 + 360000);
    expect(res.body.data.renglones.map((r: { unidadMedida: string }) => r.unidadMedida)).toEqual(['lb', 'g']);
    expect(await stockDe(sal.id)).toBe(17.5);
    expect(await stockDe(semilla.id)).toBe(38000);
  });

  it('vende líquidos por cc y por mililitro (12.000 ml no es una cantidad absurda)', async () => {
    const iver = await crearProducto({ nombre: 'Ivermectina 1%', categoriaId, ventaGranel: true, unidadMedida: 'cc', precioVenta: 300, stock: 500 });
    const melaza = await crearProducto({ nombre: 'Melaza', categoriaId, ventaGranel: true, unidadMedida: 'ml', precioVenta: 5, stock: 20000 });

    const res = await vender({ items: [{ productoId: iver.id, cantidad: 20 }, { productoId: melaza.id, cantidad: 12000 }] });

    expect(res.status).toBe(201);
    expect(Number(res.body.data.total)).toBe(6000 + 60000);
    expect(res.body.data.renglones.map((r: { unidadMedida: string }) => r.unidadMedida)).toEqual(['cc', 'ml']);
    expect(await stockDe(iver.id)).toBe(480);
    expect(await stockDe(melaza.id)).toBe(8000);
  });

  it('12.000 kg o 12.000 libras sí son demasiado', async () => {
    const kilo = await crearProducto({ nombre: 'Croqueta Granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', precioVenta: 60, stock: 50000 });
    const libra = await crearProducto({ nombre: 'Sal mineralizada', categoriaId, ventaGranel: true, unidadMedida: 'lb', precioVenta: 60, stock: 50000 });

    expect((await vender({ items: [{ productoId: kilo.id, cantidad: 12000 }] })).status).toBe(400);
    expect((await vender({ items: [{ productoId: libra.id, cantidad: 12000 }] })).status).toBe(400);
    expect(await prisma.venta.count()).toBe(0);
  });

  it('no deja errores de redondeo en el stock a granel', async () => {
    const p = await crearProducto({ nombre: 'Croqueta Granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', precioVenta: 60, stock: 0.3 });

    expect((await vender({ items: [{ productoId: p.id, cantidad: 0.1 }] })).status).toBe(201);
    expect((await vender({ items: [{ productoId: p.id, cantidad: 0.2 }] })).status).toBe(201);
    expect(await stockDe(p.id)).toBe(0);
  });

  it('rechaza decimales en un producto que se vende por unidad', async () => {
    const p = await crearProducto({ nombre: 'Collar', categoriaId, precioVenta: 120, stock: 5 });

    const res = await vender({ items: [{ productoId: p.id, cantidad: 1.5 }] });

    expect(res.status).toBe(400);
    expect(await stockDe(p.id)).toBe(5);
  });

  it('rechaza productos desactivados', async () => {
    const p = await crearProducto({ nombre: 'Viejo', categoriaId, precioVenta: 10, stock: 5, activo: false });

    const res = await vender({ items: [{ productoId: p.id, cantidad: 1 }] });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Viejo');
  });

  it('rechaza una venta sin productos', async () => {
    const res = await vender({ items: [] });
    expect(res.status).toBe(400);
  });
});

describe('consulta de ventas', () => {
  it('GET /api/ventas/:id devuelve los renglones para reimprimir el ticket', async () => {
    const p = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, precioVenta: 85, stock: 10, codigoBarras: '750111' });
    await vender({ items: [{ productoId: p.id, cantidad: 2 }], metodoPago: 'EFECTIVO', pagoCon: 200 });

    const res = await request(app).get('/api/ventas/1').set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.data.renglones[0]).toMatchObject({
      productoId: p.id,
      nombre: 'Shampoo Perro',
      cantidad: 2,
      ventaGranel: false,
    });
    expect(Number(res.body.data.renglones[0].precioUnitario)).toBe(85);
    expect(Number(res.body.data.renglones[0].total)).toBe(170);
    expect(Number(res.body.data.cambio)).toBe(30);
  });

  it('GET /api/ventas/:id responde 404 si no existe', async () => {
    const res = await request(app).get('/api/ventas/99').set('Authorization', auth);
    expect(res.status).toBe(404);
  });

  it('GET /api/ventas lista las ventas del rango con su resumen', async () => {
    const p = await crearProducto({ nombre: 'Shampoo Perro', categoriaId, precioVenta: 50, stock: 10 });
    await vender({ items: [{ productoId: p.id, cantidad: 1 }] });
    await vender({ items: [{ productoId: p.id, cantidad: 2 }] });

    const hoy = new Date();
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).toISOString();
    const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 23, 59, 59).toISOString();
    const res = await request(app)
      .get('/api/ventas')
      .query({ fechaInicio: inicio, fechaFin: fin })
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.data.map((v: { id: number }) => v.id)).toEqual([2, 1]);
    expect(res.body.data[0].articulos).toBe(2);
    expect(res.body.resumen.totalVentas).toBe(2);
    expect(Number(res.body.resumen.montoTotal)).toBe(150);
  });
});

describe('valores imposibles (un código escaneado en el campo equivocado)', () => {
  it('rechaza un "pagó con" que es en realidad un código de barras', async () => {
    const p = await crearProducto({ nombre: 'Lata', categoriaId, precioVenta: 30, stock: 5 });
    const res = await vender({ items: [{ productoId: p.id, cantidad: 1 }], metodoPago: 'EFECTIVO', pagoCon: 7501234567890 });
    expect(res.status).toBe(400);
    expect(await prisma.venta.count()).toBe(0);
  });

  it('rechaza cantidades absurdas aunque haya stock', async () => {
    const p = await crearProducto({ nombre: 'Croqueta Granel', categoriaId, ventaGranel: true, unidadMedida: 'kg', precioVenta: 60, stock: 1e13 });
    const res = await vender({ items: [{ productoId: p.id, cantidad: 7501234567890 }] });
    expect(res.status).toBe(400);
    const gramos = await crearProducto({ nombre: 'Semilla de pasto', categoriaId, ventaGranel: true, unidadMedida: 'g', precioVenta: 30, stock: 1e13 });
    expect((await vender({ items: [{ productoId: gramos.id, cantidad: 7501234567890 }] })).status).toBe(400);
    expect(await prisma.venta.count()).toBe(0);
  });
});

describe('pagos en pesos colombianos', () => {
  it('acepta pagar $5.000 con un billete de $100.000', async () => {
    const p = await crearProducto({ nombre: 'Jeringa 5 ml', categoriaId, precioVenta: 5000, stock: 10 });
    const res = await vender({ items: [{ productoId: p.id, cantidad: 1 }], metodoPago: 'EFECTIVO', pagoCon: 100000 });
    expect(res.status).toBe(201);
    expect(Number(res.body.data.cambio)).toBe(95000);
  });
});
