import { describe, expect, it } from 'vitest';
import { textoImportados } from './textoImportacion';

describe('textoImportados', () => {
  it('en singular cuando es uno', () => {
    expect(textoImportados({ crear: 1, actualizar: 1, problemas: [{}] })).toBe(
      '1 nuevo, 1 actualizado. 1 fila con problemas no se importó'
    );
  });

  it('en plural cuando son varios o ninguno', () => {
    expect(textoImportados({ crear: 3, actualizar: 0, problemas: [{}, {}] })).toBe(
      '3 nuevos, 0 actualizados. 2 filas con problemas no se importaron'
    );
  });

  it('sin problemas no los menciona', () => {
    expect(textoImportados({ crear: 636, actualizar: 0, problemas: [] })).toBe('636 nuevos, 0 actualizados');
  });
});
