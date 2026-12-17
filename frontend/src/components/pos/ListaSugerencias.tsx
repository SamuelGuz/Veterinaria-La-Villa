import { useEffect, useRef } from 'react';
import { formatCurrency, cn } from '@/lib/utils';
import { ProductoCaja, formatoCantidad, unidadCorta } from './cart';
import { conArticulo } from './empaque';
import type { ModoPrecio } from './useCatalogo';

interface ListaSugerenciasProps {
  id: string;
  sugerencias: ProductoCaja[];
  indice: number;
  modo: ModoPrecio;
  onElegir: (producto: ProductoCaja) => void;
  onResaltar: (indice: number) => void;
}

// Productos que coinciden con lo escrito, debajo del recuadro de escaneo
export function ListaSugerencias({ id, sugerencias, indice, modo, onElegir, onResaltar }: ListaSugerenciasProps) {
  const listaRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    listaRef.current?.querySelector(`[data-indice="${indice}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [indice]);

  return (
    <ul
      ref={listaRef}
      id={id}
      role="listbox"
      data-testid="sugerencias"
      className="absolute left-0 right-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-lg border bg-white py-1 shadow-lg"
    >
      {sugerencias.map((p, i) => {
        const unidad = p.ventaGranel ? unidadCorta(p.unidadMedida) : '';
        const precioDe = modo === 'compra' && p.empaque ? ` ${conArticulo(p.empaque)}` : unidad ? `/${unidad}` : '';
        return (
          <li
            key={p.id}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === indice}
            data-testid="sugerencia"
            data-indice={i}
            // Que el clic no le quite el foco al recuadro de escaneo
            onMouseDown={(e) => e.preventDefault()}
            // Solo si el mouse se mueve: un puntero quieto donde aparece la lista no cambia el marcado
            onMouseMove={() => onResaltar(i)}
            onClick={() => onElegir(p)}
            className={cn(
              'flex cursor-pointer items-center justify-between gap-4 px-4 py-2.5 text-lg',
              i === indice ? 'bg-primary text-white' : 'hover:bg-muted'
            )}
          >
            <span className="min-w-0 truncate font-semibold">{p.nombre}</span>
            <span className="flex shrink-0 items-center gap-4 text-base tabular-nums">
              <span>
                {formatCurrency(p.precio)}
                {precioDe}
              </span>
              {p.stock > 0 ? (
                <span className={i === indice ? 'text-white/90' : 'text-muted-foreground'}>
                  Hay {formatoCantidad(p.stock, p.ventaGranel)}
                  {unidad && ` ${unidad}`}
                </span>
              ) : (
                <span className={cn('font-semibold', i === indice ? 'text-white' : 'text-red-600')}>Sin existencia</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
