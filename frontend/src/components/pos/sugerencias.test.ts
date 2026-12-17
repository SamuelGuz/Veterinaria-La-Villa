import { describe, it, expect } from 'vitest';
import { ProductoCaja } from './cart';
import { sugerirProductos } from './sugerencias';

let siguienteId = 1;
const producto = (nombre: string, extra: Partial<ProductoCaja> = {}): ProductoCaja => ({
  id: siguienteId++,
  nombre,
  codigoBarras: null,
  precio: 1000,
  ventaGranel: false,
  unidadMedida: 'unidades',
  stock: 5,
  activo: true,
  ...extra,
});

const nombres = (lista: ProductoCaja[]) => lista.map((p) => p.nombre);

describe('sugerirProductos (lista al escribir en la caja)', () => {
  const catalogo = [producto('Concentrado pollo'), producto('Collar perro', { codigoBarras: '7703000000011' }), producto('Champú perro')];

  it('sin letras no sugiere nada: el lector de códigos solo manda números', () => {
    expect(sugerirProductos('', catalogo)).toEqual([]);
    expect(sugerirProductos('7703000000011', catalogo)).toEqual([]);
    expect(sugerirProductos('3*', catalogo)).toEqual([]);
    expect(sugerirProductos('  ', catalogo)).toEqual([]);
  });

  it('quita el prefijo de cantidad', () => {
    expect(nombres(sugerirProductos('3*conc', catalogo))).toEqual(['Concentrado pollo']);
  });

  it('ordena: primero los que empiezan así, luego los que tienen una palabra que empieza así, luego el resto', () => {
    const lista = [producto('Repollo semilla'), producto('Concentrado pollo'), producto('Pollito inicio'), producto('Bebedero pollo')];

    expect(nombres(sugerirProductos('poll', lista))).toEqual(['Pollito inicio', 'Bebedero pollo', 'Concentrado pollo', 'Repollo semilla']);
  });

  it('todas las palabras deben aparecer, sin importar tildes ni mayúsculas', () => {
    expect(nombres(sugerirProductos('CHAMPU perr', catalogo))).toEqual(['Champú perro']);
    expect(nombres(sugerirProductos('perro co', catalogo))).toEqual(['Collar perro']);
  });

  it('máximo 8 y sin desactivados', () => {
    const muchos = Array.from({ length: 12 }, (_, i) => producto(`Jeringa ${String(i + 1).padStart(2, '0')} ml`));
    muchos[0].activo = false;

    const lista = sugerirProductos('jer', muchos);

    expect(lista).toHaveLength(8);
    expect(nombres(lista)).not.toContain('Jeringa 01 ml');
    expect(nombres(sugerirProductos('jer', muchos, 3))).toEqual(['Jeringa 02 ml', 'Jeringa 03 ml', 'Jeringa 04 ml']);
  });
});
