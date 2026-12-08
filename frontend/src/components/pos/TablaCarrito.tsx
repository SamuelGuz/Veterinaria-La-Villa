import { Dispatch } from 'react';
import { Minus, Plus, Trash2, AlertTriangle, ScanBarcode } from 'lucide-react';
import { formatCurrency, cn } from '@/lib/utils';
import { AccionCarrito, Carrito, formatoCantidad, redondearCantidad, subtotalRenglon, unidadCorta } from './cart';
import { leerPesos, textoEmpaques } from './empaque';

interface TablaCarritoProps {
  carrito: Carrito;
  dispatch: Dispatch<AccionCarrito>;
  modo: 'venta' | 'compra';
  onEditarCantidad: (productoId: number) => void;
  // Solo en la caja: corregir la existencia cuando no alcanza
  onCorregirExistencia?: (productoId: number) => void;
}

// Botones que no roban el foco del campo de escaneo
const sinFoco = (e: React.MouseEvent) => e.preventDefault();

const botonPaso =
  'flex h-9 w-9 items-center justify-center rounded-md border border-input bg-white text-foreground/80 hover:bg-muted';

export function TablaCarrito({ carrito, dispatch, modo, onEditarCantidad, onCorregirExistencia }: TablaCarritoProps) {
  if (carrito.renglones.length === 0) {
    return (
      <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 px-6 text-center">
        <ScanBarcode className="h-10 w-10 text-muted-foreground/60" strokeWidth={1.5} />
        <p className="text-lg font-medium">{modo === 'venta' ? 'Escanea un producto para empezar' : 'Escanea los productos que llegaron'}</p>
        <p className="text-sm text-muted-foreground">
          También puedes escribir parte del nombre y presionar Enter. Para varias piezas: <kbd className="rounded border bg-muted px-1.5 font-mono text-xs">3*</kbd> y luego el código.
        </p>
      </div>
    );
  }

  return (
    <table className="w-full text-sm" data-testid="tabla-carrito">
      <thead className="sticky top-0 z-10 bg-white">
        <tr className="border-b text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <th className="py-2.5 pl-5 pr-3 font-medium">Producto</th>
          <th className="px-3 py-2.5 text-center font-medium">Cantidad</th>
          <th className="px-3 py-2.5 text-right font-medium">{modo === 'venta' ? 'Precio' : 'Costo'}</th>
          <th className="px-3 py-2.5 text-right font-medium">Subtotal</th>
          <th className="w-12" />
        </tr>
      </thead>
      <tbody className="divide-y">
        {carrito.renglones.map((r) => {
          const { producto: p } = r;
          const seleccionado = carrito.seleccionado === p.id;
          const sinStock = modo === 'venta' && r.cantidad > redondearCantidad(p.stock);
          const unidad = p.ventaGranel ? unidadCorta(p.unidadMedida) : '';
          // Entrada de mercancía: "2 cajas" y debajo lo que suman en unidades o kilos
          const enEmpaques = p.empaque && p.porEmpaque ? p.empaque : null;
          const unidadesSumadas = enEmpaques
            ? `${formatoCantidad(redondearCantidad(r.cantidad * (p.porEmpaque ?? 1)), true)} ${!p.unidadMedida || p.unidadMedida === 'unidades' ? 'und' : unidadCorta(p.unidadMedida)}`
            : null;
          return (
            <tr
              key={p.id}
              data-testid={`renglon-${p.id}`}
              onClick={() => dispatch({ type: 'seleccionar', productoId: p.id })}
              className={cn(
                'relative cursor-pointer align-middle transition-colors',
                seleccionado ? 'bg-accent/60' : 'hover:bg-muted/40',
                sinStock && 'bg-red-50 hover:bg-red-50'
              )}
            >
              <td className="relative py-3 pl-5 pr-3">
                {seleccionado && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-primary" />}
                <p className="text-base font-semibold leading-snug">{p.nombre}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {p.codigoBarras ? <span className="font-mono">{p.codigoBarras}</span> : 'Sin código'}
                  {modo === 'venta' && (
                    <span className="tabular-nums">
                      {' · '}Existencia {formatoCantidad(p.stock, p.ventaGranel)} {unidad}
                    </span>
                  )}
                </p>
                {sinStock && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> Solo hay {formatoCantidad(p.stock, p.ventaGranel)} {unidad}
                    {onCorregirExistencia && (
                      <button
                        type="button"
                        onMouseDown={sinFoco}
                        onClick={(e) => { e.stopPropagation(); onCorregirExistencia(p.id); }}
                        className="ml-2 rounded border border-red-300 bg-white px-1.5 py-0.5 font-medium text-red-700 hover:bg-red-50"
                      >
                        Corregir existencia
                      </button>
                    )}
                  </p>
                )}
              </td>
              <td className="px-3 py-3">
                <div className="flex items-center justify-center gap-1.5">
                  {!p.ventaGranel && (
                    <button
                      onMouseDown={sinFoco}
                      onClick={(e) => { e.stopPropagation(); dispatch({ type: 'incrementar', productoId: p.id, delta: -1 }); }}
                      className={botonPaso}
                      aria-label="Quitar uno"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onMouseDown={sinFoco}
                    onClick={(e) => { e.stopPropagation(); onEditarCantidad(p.id); }}
                    data-testid={`cantidad-${p.id}`}
                    className="min-w-[4rem] rounded-md px-2 py-1 text-center text-xl font-semibold tabular-nums hover:bg-muted"
                    title="Cambiar cantidad"
                  >
                    {enEmpaques ? textoEmpaques(enEmpaques, r.cantidad) : formatoCantidad(r.cantidad, p.ventaGranel)}
                    {unidad && <span className="ml-1 text-sm font-medium text-muted-foreground">{unidad}</span>}
                    {unidadesSumadas && (
                      <span className="block text-xs font-medium text-muted-foreground">({unidadesSumadas})</span>
                    )}
                  </button>
                  {!p.ventaGranel && (
                    <button
                      onMouseDown={sinFoco}
                      onClick={(e) => { e.stopPropagation(); dispatch({ type: 'incrementar', productoId: p.id, delta: 1 }); }}
                      className={botonPaso}
                      aria-label="Agregar uno"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </td>
              <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                {modo === 'venta' ? (
                  <>
                    {formatCurrency(p.precio)}
                    {unidad && <span className="text-xs">/{unidad}</span>}
                  </>
                ) : (
                  <input
                    inputMode="decimal"
                    aria-label={`Costo de ${p.nombre}`}
                    defaultValue={p.precio}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={(e) => dispatch({ type: 'fijarPrecio', productoId: p.id, precio: leerPesos(e.target.value) || 0 })}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    className="h-9 w-28 rounded-md border border-input bg-white px-2 text-right text-sm font-medium text-foreground tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                )}
                {modo === 'compra' && enEmpaques && <span className="block text-xs">por {enEmpaques.toLowerCase()}</span>}
              </td>
              <td className="px-3 py-3 text-right text-lg font-semibold tabular-nums">{formatCurrency(subtotalRenglon(r))}</td>
              <td className="py-3 pr-3">
                <button
                  onMouseDown={sinFoco}
                  onClick={(e) => { e.stopPropagation(); dispatch({ type: 'quitar', productoId: p.id }); }}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-700"
                  aria-label={`Quitar ${p.nombre}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
