import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency, cn } from '@/lib/utils';
import { UNIDADES_LIQUIDO, UNIDADES_MEDIDA, nombreUnidad, unidadCorta } from '@/components/pos/cart';
import { CamposProducto, EMPAQUES, Empaque, conArticulo, leerPesos, resumenCostos } from '@/components/pos/empaque';

interface CamposVentaCompraProps {
  valor: CamposProducto;
  onChange: (valor: CamposProducto) => void;
  // Prefijo de los data-testid (ej. "nuevo-" → "nuevo-precio")
  prefijo?: string;
}

const SUELTO = '';

// Nombre de lo que se vende: "unidad", "kilo", "libra", "gramo", "mililitro", "cc" (u otra unidad ya guardada)
export const nombreUnidadVenta = (c: CamposProducto): string => (!c.porKilo ? 'unidad' : nombreUnidad(c.unidadPeso));

// "de la caja", "del bulto"
const delEmpaque = (empaque: Empaque): string => conArticulo(empaque).replace(/^el /, 'del ').replace(/^la /, 'de la ');

// Opciones de "¿Cómo se vende?" en tres grupos, para que se entienda solo cuál escoger
const GRUPOS: { titulo: string; ayuda: string; opciones: { unidad: string | null; texto: string; id: string }[] }[] = [
  { titulo: 'Se cuenta', ayuda: 'piezas o dosis', opciones: [{ unidad: null, texto: 'Por unidad', id: 'unidad' }] },
  {
    titulo: 'Se pesa',
    ayuda: 'en la báscula',
    opciones: [
      { unidad: 'kg', texto: 'Por kilo', id: 'kilo' },
      { unidad: 'lb', texto: 'Por libra', id: 'libra' },
      { unidad: 'g', texto: 'Por gramo', id: 'gramo' },
    ],
  },
  {
    titulo: 'Se mide',
    ayuda: 'líquidos, con jeringa o medidor',
    opciones: [
      { unidad: 'ml', texto: 'Por mililitro (ml)', id: 'mililitro' },
      { unidad: 'cc', texto: 'Por centímetro (cc)', id: 'cc' },
    ],
  },
];

// Cómo se vende (unidad, peso o medida) y cómo se compra (suelto o en empaque), con costo y precio
export function CamposVentaCompra({ valor: c, onChange, prefijo = '' }: CamposVentaCompraProps) {
  const cambiar = (parcial: Partial<CamposProducto>) => onChange({ ...c, ...parcial });
  const unidad = nombreUnidadVenta(c);
  const { costoUnidad, ganancia, perdida } = resumenCostos(c);
  const hayCosto = leerPesos(c.costo) > 0;
  const unidadPeso = unidadCorta(c.unidadPeso);
  const esLiquido = c.porKilo && (UNIDADES_LIQUIDO as readonly string[]).includes(unidadPeso);
  // Una unidad que no está en la lista (guardada antes): se muestra para no perderla
  const otraUnidad = c.porKilo && !UNIDADES_MEDIDA.includes(unidadPeso) ? unidadPeso : null;
  const activa = (unidad: string | null) => (unidad === null ? !c.porKilo : c.porKilo && unidadPeso === unidad);
  const opcion = (activa: boolean) =>
    cn(
      'flex-1 rounded-md border-2 px-3 py-2 text-left text-base',
      activa ? 'border-primary bg-accent font-semibold' : 'border-input bg-background hover:bg-muted'
    );

  return (
    <div className="space-y-4 rounded-lg border p-4" data-testid={`${prefijo}campos-venta-compra`}>
      <div className="space-y-2">
        <Label>¿Cómo se vende?</Label>
        <div className="space-y-2" role="radiogroup" aria-label="¿Cómo se vende?">
          {GRUPOS.map((g) => (
            <div key={g.titulo} className="flex items-center gap-3">
              <div className="w-28 shrink-0 leading-tight">
                <p className="text-sm font-medium">{g.titulo}</p>
                <p className="text-xs text-muted-foreground">{g.ayuda}</p>
              </div>
              <div className="grid flex-1 grid-cols-3 gap-2">
                {g.opciones.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={activa(o.unidad)}
                    data-testid={`${prefijo}se-vende-${o.id}`}
                    className={opcion(activa(o.unidad))}
                    onClick={() => cambiar(o.unidad === null ? { porKilo: false } : { porKilo: true, unidadPeso: o.unidad })}
                  >
                    {o.texto}
                  </button>
                ))}
                {g.titulo === 'Se pesa' && otraUnidad && (
                  <button type="button" role="radio" aria-checked className={opcion(true)}>
                    Por {otraUnidad}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${prefijo}empaque`}>¿Cómo lo compras?</Label>
        <div className="flex items-center gap-2">
          <select
            id={`${prefijo}empaque`}
            data-testid={`${prefijo}empaque`}
            value={c.empaque ?? SUELTO}
            onChange={(e) => cambiar({ empaque: (e.target.value || null) as Empaque | null })}
            className="h-11 w-40 rounded-md border border-input bg-background px-3 text-base"
          >
            <option value={SUELTO}>Suelto</option>
            {EMPAQUES.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
          {c.empaque && (
            <>
              <span className="text-base">de</span>
              <Input
                data-testid={`${prefijo}por-empaque`}
                aria-label={`Cuántas trae ${conArticulo(c.empaque)}`}
                inputMode="decimal"
                value={c.porEmpaque}
                onChange={(e) => cambiar({ porEmpaque: e.target.value })}
                placeholder={esLiquido ? '500' : c.porKilo ? '40' : '50'}
                className="h-11 w-24 text-lg"
              />
              <span className="text-base">{c.porKilo ? unidadCorta(c.unidadPeso) : 'unidades'}</span>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${prefijo}costo`}>{c.empaque ? `Costo ${delEmpaque(c.empaque)}` : `Costo por ${unidad}`}</Label>
          <Input
            id={`${prefijo}costo`}
            data-testid={`${prefijo}costo`}
            inputMode="decimal"
            value={c.costo}
            onChange={(e) => cambiar({ costo: e.target.value })}
            placeholder="$"
            className="h-11 text-lg"
          />
          {!c.empaque && (
            <p className="text-sm text-muted-foreground" data-testid={`${prefijo}pista-empaque`}>
              {esLiquido
                ? '¿Lo compras en frasco? Elige «Frasco» arriba y escribe aquí lo que te costó el frasco.'
                : c.porKilo
                  ? '¿Lo compras en bulto? Elige «Bulto» arriba y escribe aquí lo que te costó el bulto.'
                  : '¿Lo compras en caja? Elige «Caja» arriba y escribe aquí lo que te costó la caja.'}
            </p>
          )}
          {c.empaque && hayCosto && costoUnidad !== null && (
            <p className="text-sm text-muted-foreground" data-testid={`${prefijo}costo-unidad`}>
              → cada {unidad} te cuesta <span className="font-semibold text-foreground">{formatCurrency(costoUnidad)}</span>
            </p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${prefijo}precio`}>Precio de venta por {unidad} *</Label>
          <Input
            id={`${prefijo}precio`}
            data-testid={`${prefijo}precio`}
            inputMode="decimal"
            value={c.precio}
            onChange={(e) => cambiar({ precio: e.target.value })}
            placeholder="$"
            className="h-11 text-lg"
          />
          {hayCosto && ganancia !== null && !perdida && (
            <p className="text-sm text-muted-foreground" data-testid={`${prefijo}ganancia`}>
              → ganas <span className="font-semibold text-foreground">{formatCurrency(ganancia)}</span> por {unidad}
            </p>
          )}
          {hayCosto && perdida && ganancia !== null && (
            <p className="text-sm font-medium text-amber-700" data-testid={`${prefijo}aviso-perdida`}>
              Ojo: vendes por debajo del costo (pierdes {formatCurrency(-ganancia)} por {unidad})
            </p>
          )}
        </div>
      </div>

      <div className="rounded-md bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">Ejemplos</p>
        <p>
          <span className="font-medium">Avicur:</span> se vende por unidad, se compra en caja de 50, costo de la caja $ 1.000, precio por
          unidad $ 500.
        </p>
        <p>
          <span className="font-medium">Concentrado:</span> se vende por kilo, se compra en bulto de 40 kg, costo del bulto $ 120.000,
          precio por kilo $ 4.000.
        </p>
        <p>
          <span className="font-medium">Ivermectina:</span> se vende por centímetro (cc), se compra en frasco de 500 cc, costo del frasco $
          60.000, precio por cc $ 300.
        </p>
      </div>
    </div>
  );
}
