import { describe, it, expect, vi } from 'vitest';
import { resolverEntrada } from './resolverEntrada';
import { ProductoCaja } from './cart';

const p = (id: number, nombre: string, codigoBarras: string | null, extra: Partial<ProductoCaja> = {}): ProductoCaja => ({
  id,
  nombre,
  codigoBarras,
  precio: 10,
  ventaGranel: false,
  unidadMedida: 'unidades',
  stock: 5,
  activo: true,
  ...extra,
});

const catalogo = [
  p(1, 'Shampoo Perro Avena', '7501111'),
  p(2, 'Champú Gato', '7502222'),
  p(3, 'Croqueta Adulto Granel', null, { ventaGranel: true, unidadMedida: 'kg' }),
  p(4, 'Croqueta Cachorro Granel', null, { ventaGranel: true, unidadMedida: 'kg' }),
];

const sinRemoto = vi.fn(async () => null);

describe('resolverEntrada', () => {
  it('entrada vacía', async () => {
    expect(await resolverEntrada('   ', catalogo, sinRemoto)).toEqual({ tipo: 'vacio' });
  });

  it('encuentra por código de barras exacto en el catálogo (sin consultar al servidor)', async () => {
    const remoto = vi.fn(async () => null);
    const r = await resolverEntrada('7501111', catalogo, remoto);
    expect(r).toEqual({ tipo: 'producto', producto: catalogo[0], cantidad: null });
    expect(remoto).not.toHaveBeenCalled();
  });

  it('respeta el multiplicador 3*código', async () => {
    const r = await resolverEntrada('3*7502222', catalogo, sinRemoto);
    expect(r).toEqual({ tipo: 'producto', producto: catalogo[1], cantidad: 3 });
  });

  it('si el código no está en el catálogo lo busca en el servidor (p. ej. producto desactivado)', async () => {
    const inactivo = p(9, 'Viejo', '7509999', { activo: false });
    const remoto = vi.fn(async (codigo: string) => (codigo === '7509999' ? inactivo : null));
    const r = await resolverEntrada('7509999', catalogo, remoto);
    expect(r).toEqual({ tipo: 'producto', producto: inactivo, cantidad: null });
  });

  it('busca por nombre sin importar acentos ni mayúsculas; un resultado lo agrega directo', async () => {
    const r = await resolverEntrada('champu', catalogo, sinRemoto);
    expect(r).toEqual({ tipo: 'producto', producto: catalogo[1], cantidad: null });
  });

  it('varias palabras deben coincidir todas', async () => {
    const r = await resolverEntrada('croq cach', catalogo, sinRemoto);
    expect(r).toEqual({ tipo: 'producto', producto: catalogo[3], cantidad: null });
  });

  it('varios resultados por nombre devuelve la lista ordenada', async () => {
    const r = await resolverEntrada('croqueta', catalogo, sinRemoto);
    expect(r).toEqual({ tipo: 'varios', productos: [catalogo[2], catalogo[3]], cantidad: null });
  });

  it('un código con números que no existe en ningún lado es "desconocido"', async () => {
    const r = await resolverEntrada('2*7503333', catalogo, sinRemoto);
    expect(r).toEqual({ tipo: 'desconocido', codigo: '7503333', cantidad: 2 });
  });

  it('un texto sin números que no coincide con nada es "no encontrado"', async () => {
    const r = await resolverEntrada('collar', catalogo, sinRemoto);
    expect(r).toEqual({ tipo: 'noEncontrado', texto: 'collar' });
  });
});
