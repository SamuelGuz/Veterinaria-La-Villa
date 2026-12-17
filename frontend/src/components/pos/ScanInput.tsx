import { forwardRef, KeyboardEvent, useEffect, useId, useState } from 'react';
import { ScanBarcode, Loader2 } from 'lucide-react';
import { ProductoCaja } from './cart';
import { ListaSugerencias } from './ListaSugerencias';
import type { ModoPrecio } from './useCatalogo';

interface ScanInputProps {
  value: string;
  onChange: (value: string) => void;
  // elegido: el producto seleccionado en la lista al presionar Enter (si la lista estaba abierta)
  onSubmit: (value: string, elegido?: ProductoCaja) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  ocupado?: boolean;
  placeholder?: string;
  sugerencias?: ProductoCaja[];
  modo?: ModoPrecio;
  // Clic en un producto de la lista
  onElegir?: (producto: ProductoCaja) => void;
}

// Campo grande donde escribe el lector de código de barras (o el teclado)
export const ScanInput = forwardRef<HTMLInputElement, ScanInputProps>(
  ({ value, onChange, onSubmit, onKeyDown, ocupado = false, placeholder, sugerencias = [], modo = 'venta', onElegir }, ref) => {
    const idLista = useId();
    const [indice, setIndice] = useState(0);
    const abierta = sugerencias.length > 0;
    const claveSugerencias = sugerencias.map((p) => p.id).join(',');

    // Lista nueva: el primero vuelve a quedar seleccionado
    useEffect(() => setIndice(0), [claveSugerencias]);

    return (
      <div className="relative">
        <ScanBarcode className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-primary" />
        <input
          ref={ref}
          data-testid="scan-input"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={abierta}
          aria-controls={idLista}
          aria-autocomplete="list"
          aria-activedescendant={abierta ? `${idLista}-${indice}` : undefined}
          value={value}
          placeholder={placeholder ?? 'Escanea el código o escribe el nombre del producto'}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSubmit(value, abierta ? sugerencias[Math.min(indice, sugerencias.length - 1)] : undefined);
              return;
            }
            if (abierta && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault();
              setIndice((i) => (e.key === 'ArrowDown' ? Math.min(i + 1, sugerencias.length - 1) : Math.max(i - 1, 0)));
              return;
            }
            onKeyDown?.(e);
          }}
          className="h-14 w-full rounded-lg border border-input bg-white pl-14 pr-12 text-xl font-medium outline-none transition-colors placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground focus:border-primary focus:ring-[3px] focus:ring-primary/15"
        />
        {ocupado && <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-muted-foreground" />}
        {abierta && (
          <ListaSugerencias
            id={idLista}
            sugerencias={sugerencias}
            indice={indice}
            modo={modo}
            onResaltar={setIndice}
            onElegir={(p) => onElegir?.(p)}
          />
        )}
      </div>
    );
  }
);
ScanInput.displayName = 'ScanInput';
