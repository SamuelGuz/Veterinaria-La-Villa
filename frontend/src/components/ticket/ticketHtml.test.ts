import { describe, it, expect } from 'vitest';
import { generarTicketHtml, ventaDePrueba, ConfigTicket, VentaTicket } from './ticketHtml';

// Intl pone un espacio duro entre "$" y el número en es-CO
const cop = (texto: string) => texto.replace(/\$ /g, '$ ');

const config: ConfigTicket = {
  nombreNegocio: 'Veterinaria La Villa',
  direccion: 'CL 4 #5-32 Cincelada - Coromoro',
  telefono: '310 555 1234',
  nit: null,
  mensajePie: '¡Gracias por su compra!',
  logo: null,
  mostrarLogo: true,
  tamanoLetra: 'GRANDE',
};

const venta: VentaTicket = {
  id: 42,
  fecha: '2026-12-03T16:05:00.000Z',
  total: '51700',
  metodoPago: 'EFECTIVO',
  pagoCon: '60000',
  cambio: '8300',
  usuario: { nombre: 'Carlos Cajero' },
  renglones: [
    { nombre: 'Shampoo <Perro> & Gato', cantidad: 2, unidadMedida: 'unidades', ventaGranel: false, precioUnitario: '18500', total: '37000' },
    { nombre: 'Croqueta Adulto Granel', cantidad: 1.5, unidadMedida: 'kg', ventaGranel: true, precioUnitario: '9800', total: '14700' },
  ],
};

const LOGO = 'data:image/png;base64,AAAA';

describe('generarTicketHtml', () => {
  it('es un documento HTML completo con estilos embebidos', () => {
    const html = generarTicketHtml({ venta, config, logoPorDefecto: LOGO });
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<style>');
  });

  it('incluye datos del negocio, folio y quién atendió', () => {
    const html = generarTicketHtml({ venta, config, logoPorDefecto: LOGO });
    expect(html).toContain('Veterinaria La Villa');
    expect(html).toContain('CL 4 #5-32 Cincelada - Coromoro');
    expect(html).toContain('310 555 1234');
    expect(html).toContain('000042');
    expect(html).toContain('Carlos Cajero');
  });

  it('muestra el NIT cuando está configurado', () => {
    const html = generarTicketHtml({ venta, config: { ...config, nit: '900.123.456-7' }, logoPorDefecto: LOGO });
    expect(html).toContain('NIT: 900.123.456-7');
  });

  it('encabezado ordenado: nombre, NIT, dirección y teléfono', () => {
    const html = generarTicketHtml({ venta, config: { ...config, nit: '900.123.456-7' }, logoPorDefecto: LOGO });
    const posiciones = ['Veterinaria La Villa', 'NIT: 900.123.456-7', 'CL 4 #5-32 Cincelada - Coromoro', 'Tel: 310 555 1234'].map((t) => html.indexOf(t));
    expect(posiciones.every((p) => p > 0)).toBe(true);
    expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones);
  });

  it('escapa el HTML de los nombres de producto', () => {
    const html = generarTicketHtml({ venta, config, logoPorDefecto: LOGO });
    expect(html).toContain('Shampoo &lt;Perro&gt; &amp; Gato');
    expect(html).not.toContain('<Perro>');
  });

  it('muestra cantidad x precio y subtotal en pesos colombianos; granel con coma decimal y unidad', () => {
    const html = generarTicketHtml({ venta, config, logoPorDefecto: LOGO });
    expect(html).toContain(cop('2 x $ 18.500'));
    expect(html).toContain(cop('$ 37.000'));
    expect(html).toContain(cop('1,5 kg x $ 9.800/kg'));
    expect(html).toContain(cop('$ 14.700'));
  });

  it('abrevia la unidad del granel (kilogramo → kg)', () => {
    const html = generarTicketHtml({
      venta: { ...venta, renglones: [{ ...venta.renglones[1], unidadMedida: 'kilogramo' }] },
      config,
      logoPorDefecto: LOGO,
    });
    expect(html).toContain(cop('1,5 kg x $ 9.800/kg'));
    expect(html).not.toContain('kilogramo');
  });

  it('muestra total, pago en efectivo, pagó con y cambio', () => {
    const html = generarTicketHtml({ venta, config, logoPorDefecto: LOGO });
    expect(html).toContain(cop('$ 51.700'));
    expect(html).toContain('Efectivo');
    expect(html).toContain(cop('$ 60.000'));
    expect(html).toContain(cop('$ 8.300'));
  });

  it('cuenta los artículos (granel = 1)', () => {
    const html = generarTicketHtml({ venta, config, logoPorDefecto: LOGO });
    expect(html).toMatch(/Artículos:\s*3/);
  });

  it('incluye el mensaje del pie y la leyenda de que no es factura electrónica', () => {
    const html = generarTicketHtml({ venta, config, logoPorDefecto: LOGO });
    expect(html).toContain('¡Gracias por su compra!');
    expect(html).toContain('no es una factura electrónica');
  });

  it('usa el logo personalizado, el de por defecto, o ninguno', () => {
    expect(generarTicketHtml({ venta, config: { ...config, logo: 'data:image/png;base64,ZZZ' }, logoPorDefecto: LOGO })).toContain('data:image/png;base64,ZZZ');
    expect(generarTicketHtml({ venta, config, logoPorDefecto: LOGO })).toContain(LOGO);
    expect(generarTicketHtml({ venta, config: { ...config, mostrarLogo: false }, logoPorDefecto: LOGO })).not.toContain('<img');
  });

  it('aplica la escala del tamaño de letra', () => {
    expect(generarTicketHtml({ venta, config: { ...config, tamanoLetra: 'NORMAL' }, logoPorDefecto: LOGO })).toContain('--escala: 1;');
    expect(generarTicketHtml({ venta, config, logoPorDefecto: LOGO })).toContain('--escala: 1.15;');
    expect(generarTicketHtml({ venta, config: { ...config, tamanoLetra: 'EXTRA' }, logoPorDefecto: LOGO })).toContain('--escala: 1.3;');
  });

  it('letra base 25% más pequeña que la original (11pt) para gastar menos papel', () => {
    expect(generarTicketHtml({ venta, config, logoPorDefecto: LOGO })).toContain('font-size: calc(8.25pt * var(--escala));');
  });

  it('sin pagoCon (tarjeta) no muestra cambio', () => {
    const html = generarTicketHtml({
      venta: { ...venta, metodoPago: 'TARJETA', pagoCon: null, cambio: null },
      config,
      logoPorDefecto: LOGO,
    });
    expect(html).toContain('Tarjeta');
    expect(html).not.toContain('Cambio');
  });
});

describe('ventaDePrueba', () => {
  it('genera un ticket de prueba marcado como tal, con precios en pesos', () => {
    const html = generarTicketHtml({ venta: ventaDePrueba('Ana'), config, logoPorDefecto: LOGO, prueba: true });
    expect(html).toContain('TICKET DE PRUEBA');
    expect(html).toContain('Ana');
    expect(html).toContain(cop('$ 89.000'));
  });
});
