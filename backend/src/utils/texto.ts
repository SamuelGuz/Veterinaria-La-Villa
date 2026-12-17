// Para comparar nombres sin importar mayúsculas, tildes ni espacios de más ("Champú  Perro" = "champu perro")
export const normalizarTexto = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
