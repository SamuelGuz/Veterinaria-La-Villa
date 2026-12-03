import { forwardRef, KeyboardEvent } from 'react';
import { ScanBarcode, Loader2 } from 'lucide-react';

interface ScanInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  ocupado?: boolean;
  placeholder?: string;
}

// Campo grande donde escribe el lector de código de barras (o el teclado)
export const ScanInput = forwardRef<HTMLInputElement, ScanInputProps>(
  ({ value, onChange, onSubmit, onKeyDown, ocupado = false, placeholder }, ref) => (
    <div className="relative">
      <ScanBarcode className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-primary" />
      <input
        ref={ref}
        data-testid="scan-input"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder={placeholder ?? 'Escanea el código o escribe el nombre del producto'}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSubmit(value);
            return;
          }
          onKeyDown?.(e);
        }}
        className="h-14 w-full rounded-lg border border-input bg-white pl-14 pr-12 text-xl font-medium outline-none transition-colors placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground focus:border-primary focus:ring-[3px] focus:ring-primary/15"
      />
      {ocupado && <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-muted-foreground" />}
    </div>
  )
);
ScanInput.displayName = 'ScanInput';
