import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../../src/config/database';

export { prisma };

// Deja la base vacía (y reinicia los autoincrementales) entre pruebas.
export async function resetDb(): Promise<void> {
  const tables = [
    'movimientos_inventario',
    'ventas',
    'inventario_actual',
    'productos',
    'categorias',
    'distribuidores',
    'configuracion_negocio',
    'confirmaciones_pendientes',
    'numeros_autorizados',
    'mensajes_procesados',
    'users',
  ];
  for (const t of tables) {
    await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
  }
  await prisma.$executeRawUnsafe('DELETE FROM sqlite_sequence');
}

// Crea un usuario y devuelve el header Authorization listo para supertest.
export async function crearUsuario(rol: 'ADMIN' | 'USER' = 'ADMIN') {
  const user = await prisma.user.create({
    data: {
      email: `${rol.toLowerCase()}${Date.now()}${Math.random()}@prueba.local`,
      password: await bcrypt.hash('secreta123', 4),
      nombre: rol === 'ADMIN' ? 'Ana Admin' : 'Carlos Cajero',
      rol,
    },
  });
  const token = jwt.sign({ userId: user.id, email: user.email, rol: user.rol }, process.env.JWT_SECRET as string);
  return { user, auth: `Bearer ${token}` };
}

export async function crearCategoria(nombre = 'Alimentos') {
  return prisma.categoria.create({ data: { nombre } });
}

export async function crearProducto(data: {
  nombre: string;
  categoriaId: number;
  codigoBarras?: string | null;
  ventaGranel?: boolean;
  unidadMedida?: string;
  precioVenta?: number;
  precioCompra?: number;
  stock?: number;
  activo?: boolean;
}) {
  const { stock = 0, ...rest } = data;
  return prisma.producto.create({
    data: {
      ...rest,
      inventarioActual: { create: { cantidadActual: stock } },
    },
  });
}

export async function stockDe(productoId: number): Promise<number> {
  const inv = await prisma.inventarioActual.findUnique({ where: { productoId } });
  return inv?.cantidadActual ?? 0;
}
