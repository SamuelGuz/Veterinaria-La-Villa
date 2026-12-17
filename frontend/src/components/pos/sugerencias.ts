import { ProductoCaja, interpretarEntrada, normalizarTexto } from './cart';

export const MAX_SUGERENCIAS = 8;

// Hay al menos una letra: el lector de códigos solo manda números, así que nunca abre la lista
const tieneLetra = (s: string): boolean => /\p{L}/u.test(s);

/**
 * Productos que se ofrecen mientras se escribe en el recuadro de escaneo.
 * Cada palabra escrita debe estar en el nombre (sin importar mayúsculas ni tildes).
 * Primero los que empiezan por lo escrito, luego los que tienen una palabra que empieza así, luego el resto.
 */
export function sugerirProductos(entrada: string, catalogo: ProductoCaja[], max = MAX_SUGERENCIAS): ProductoCaja[] {
  const { texto } = interpretarEntrada(entrada);
  if (!tieneLetra(texto)) return [];
  const consulta = normalizarTexto(texto);
  const palabras = consulta.split(/\s+/).filter(Boolean);
  const grupo = (nombre: string): number => {
    if (nombre.startsWith(consulta)) return 0;
    return nombre.split(/\s+/).some((w) => w.startsWith(palabras[0])) ? 1 : 2;
  };

  return catalogo
    .filter((p) => p.activo)
    .map((p) => ({ p, nombre: normalizarTexto(p.nombre) }))
    .filter(({ nombre }) => palabras.every((w) => nombre.includes(w)))
    .map((x) => ({ ...x, grupo: grupo(x.nombre) }))
    .sort((a, b) => a.grupo - b.grupo || a.p.nombre.localeCompare(b.p.nombre, 'es'))
    .slice(0, max)
    .map((x) => x.p);
}
