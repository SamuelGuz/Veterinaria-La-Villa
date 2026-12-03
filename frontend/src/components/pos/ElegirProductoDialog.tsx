import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatCurrency, cn } from '@/lib/utils';
import { ProductoCaja, formatoCantidad, unidadCorta } from './cart';

interface ElegirProductoDialogProps {
  productos: ProductoCaja[] | null;
  busqueda: string;
  onElegir: (producto: ProductoCaja) => void;
  onCancelar: () => void;
}

// Cuando la búsqueda por nombre da varios resultados: elegir con flechas + Enter o con clic
export function ElegirProductoDialog({ productos, busqueda, onElegir, onCancelar }: ElegirProductoDialogProps) {
  const [indice, setIndice] = useState(0);
  const [aviso, setAviso] = useState(false);
  const listaRef = useRef<HTMLDivElement>(null);
  // Momento de la última tecla de texto: el lector "teclea" un código y termina con Enter
  const ultimaTeclaTexto = useRef(0);

  useEffect(() => {
    setIndice(0);
    setAviso(false);
  }, [productos]);

  useEffect(() => {
    listaRef.current?.querySelector(`[data-indice="${indice}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [indice]);

  if (!productos) return null;

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCancelar()}>
      <DialogContent
        className="max-w-2xl"
        data-testid="elegir-producto-dialog"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setIndice((i) => Math.min(i + 1, productos.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setIndice((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            // Enter al final de un escaneo: no elegir nada por accidente
            if (Date.now() - ultimaTeclaTexto.current < 500) {
              setAviso(true);
              return;
            }
            onElegir(productos[indice]);
          } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
            ultimaTeclaTexto.current = Date.now();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-2xl">Elige el producto</DialogTitle>
          <DialogDescription className="text-base">
            {productos.length} resultados para “{busqueda}”. Usa ↑ ↓ y Enter, o haz clic.
          </DialogDescription>
        </DialogHeader>
        {aviso && (
          <p className="rounded-lg bg-amber-100 px-4 py-2 text-base font-semibold text-amber-800" data-testid="elegir-aviso">
            Se recibió un escaneo. Elige el producto de la lista con ↑ ↓ y Enter, o cierra este recuadro (Esc) y vuelve a escanear.
          </p>
        )}
        <div ref={listaRef} className="max-h-[60vh] space-y-1 overflow-y-auto" tabIndex={-1}>
          {productos.map((p, i) => (
            <button
              key={p.id}
              data-indice={i}
              autoFocus={i === 0}
              onMouseEnter={() => setIndice(i)}
              onClick={() => onElegir(p)}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-4 py-3 text-left text-lg transition',
                i === indice ? 'bg-primary text-white' : 'hover:bg-muted'
              )}
            >
              <span className="font-semibold">{p.nombre}</span>
              <span className="ml-4 shrink-0 text-base">
                {formatCurrency(p.precio)}
                {p.ventaGranel ? `/${unidadCorta(p.unidadMedida)}` : ''} · Stock {formatoCantidad(p.stock, p.ventaGranel)}
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
