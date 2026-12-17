// Aviso al terminar de importar: "1 nuevo, 3 actualizados. 2 filas con problemas no se importaron"
export function textoImportados(r: { crear: number; actualizar: number; problemas: unknown[] }): string {
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  const texto = `${plural(r.crear, 'nuevo', 'nuevos')}, ${plural(r.actualizar, 'actualizado', 'actualizados')}`;
  const n = r.problemas.length;
  if (!n) return texto;
  return `${texto}. ${plural(n, 'fila con problemas no se importó', 'filas con problemas no se importaron')}`;
}
