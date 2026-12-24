import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency, cn } from '@/lib/utils';
import { UNIDADES_PESO, nombreUnidad, unidadCorta } from '@/components/pos/cart';
import { CamposProducto, EMPAQUES, Empaque, conArticulo, leerPesos, resumenCostos } from '@/components/pos/empaque';

interface CamposVentaCompraProps {
  valor: CamposProducto;
  onChange: (valor: CamposProducto) => void;
  // Prefijo de los data-testid (ej. "nuevo-" → "nuevo-precio")
  prefijo?: string;
}

const SUELTO = '';

// Nombre de lo que se vende: "unidad", "kilo", "libra", "gramo" (u otra unidad de peso ya guardada)
export const nombreUnidadVenta = (c: CamposProducto): string => (!c.porKilo ? 'unidad' : nombreUnidad(c.unidadPeso));

// "de la caja", "del bulto"
const delEmpaque = (empaque: Empaque): string => conArticulo(empaque).replace(/^el /, 'del ').replace(/^la /, 'de la ');

// Cómo se vende (unidad o kilo) y cómo se compra (suelto o en empaque), con costo y precio
export function CamposVentaCompra({ valor: c, onChange, prefijo = '' }: CamposVentaCompraProps) {
  const cambiar = (parcial: Partial<CamposProducto>) => onChange({ ...c, ...parcial });
  const unidad = nombreUnidadVenta(c);
  const { costoUnidad, ganancia, perdida } = resumenCostos(c);
  const hayCosto = leerPesos(c.costo) > 0;
  const unidadPeso = unidadCorta(c.unidadPeso);
  // Por peso con una unidad que no es kilo, libra ni gramo (guardada antes): se muestra para no perderla
  const otraUnidad = c.porKilo && !(UNIDADES_PESO as readonly string[]).includes(unidadPeso) ? unidadPeso : null;
  const opcion = (activa: boolean) =>
    cn(
      'flex-1 rounded-md border-2 px-3 py-2 text-left text-base',
      activa ? 'border-primary bg-accent font-semibold' : 'border-input bg-background hover:bg-muted'
    );

  return (
    <div className="space-y-4 rounded-lg border p-4" data-testid={`${prefijo}campos-venta-compra`}>
      <div className="space-y-2">
        <Label>¿Cómo se vende?</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup">
          <button
            type="button"
            role="radio"
            aria-checked={!c.porKilo}
            data-testid={`${prefijo}se-vende-unidad`}
            className={opcion(!c.porKilo)}
            onClick={() => cambiar({ porKilo: false })}
          >
            Por unidad
          </button>
          {UNIDADES_PESO.map((u) => {
            const activa = c.porKilo && unidadPeso === u;
            return (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={activa}
                data-testid={`${prefijo}se-vende-${nombreUnidad(u)}`}
                className={opcion(activa)}
                onClick={() => cambiar({ porKilo: true, unidadPeso: u })}
              >
                Por {nombreUnidad(u)}
                <span className="block text-xs font-normal text-muted-foreground">Se pesa en la báscula</span>
              </button>
            );
          })}
          {otraUnidad && (
            <button type="button" role="radio" aria-checked className={opcion(true)}>
              Por peso ({otraUnidad})
            </button>
          )}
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
                placeholder={c.porKilo ? '40' : '50'}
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
              {c.porKilo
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
      </div>
    </div>
  );
}
