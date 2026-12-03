import { ProductoCaja, interpretarEntrada, normalizarTexto } from './cart';

export type ResultadoEntrada =
  | { tipo: 'vacio' }
  | { tipo: 'producto'; producto: ProductoCaja; cantidad: number | null }
  | { tipo: 'varios'; productos: ProductoCaja[]; cantidad: number | null }
  | { tipo: 'desconocido'; codigo: string; cantidad: number | null }
  | { tipo: 'noEncontrado'; texto: string };

// Un código de barras: sin espacios y con al menos un número
const pareceCodigo = (texto: string): boolean => /^\S+$/.test(texto) && /\d/.test(texto);

/**
 * Decide qué hacer con lo que llegó del lector (o se tecleó):
 * código exacto → servidor (incluye desactivados) → nombre → desconocido / no encontrado.
 */
export async function resolverEntrada(
  entrada: string,
  catalogo: ProductoCaja[],
  buscarCodigoRemoto: (codigo: string) => Promise<ProductoCaja | null>
): Promise<ResultadoEntrada> {
  const { cantidad, texto } = interpretarEntrada(entrada);
  if (!texto) return { tipo: 'vacio' };

  const porCodigo = catalogo.find((p) => p.codigoBarras === texto);
  if (porCodigo) return { tipo: 'producto', producto: porCodigo, cantidad };

  if (pareceCodigo(texto)) {
    const remoto = await buscarCodigoRemoto(texto);
    if (remoto) return { tipo: 'producto', producto: remoto, cantidad };
  }

  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean);
  const coincidencias = catalogo
    .filter((p) => {
      const nombre = normalizarTexto(p.nombre);
      return palabras.every((w) => nombre.includes(w));
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  if (coincidencias.length === 1) return { tipo: 'producto', producto: coincidencias[0], cantidad };
  if (coincidencias.length > 1) return { tipo: 'varios', productos: coincidencias.slice(0, 30), cantidad };

  if (pareceCodigo(texto)) return { tipo: 'desconocido', codigo: texto, cantidad };
  return { tipo: 'noEncontrado', texto };
}
