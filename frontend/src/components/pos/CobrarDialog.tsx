import { useEffect, useState } from 'react';
import { Banknote, CreditCard, Landmark, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MetodoPago } from '@/lib/api';
import { formatCurrency, cn } from '@/lib/utils';
import { redondearDinero, errorDePago, sugerenciasDePago } from './cart';

interface CobrarDialogProps {
  abierto: boolean;
  total: number;
  articulos: number;
  procesando: boolean;
  onConfirmar: (datos: { metodoPago: MetodoPago; pagoCon: number | null }) => void;
  onCancelar: () => void;
}

const METODOS: { valor: MetodoPago; etiqueta: string; icono: typeof Banknote }[] = [
  { valor: 'EFECTIVO', etiqueta: 'Efectivo', icono: Banknote },
  { valor: 'TARJETA', etiqueta: 'Tarjeta', icono: CreditCard },
  { valor: 'TRANSFERENCIA', etiqueta: 'Transferencia', icono: Landmark },
];


export function CobrarDialog({ abierto, total, articulos, procesando, onConfirmar, onCancelar }: CobrarDialogProps) {
  const [metodo, setMetodo] = useState<MetodoPago>('EFECTIVO');
  const [pagoTexto, setPagoTexto] = useState('');

  useEffect(() => {
    if (abierto) {
      setMetodo('EFECTIVO');
      setPagoTexto('');
    }
  }, [abierto]);

  const pago = Number(pagoTexto.trim().replace(',', '.'));
  const error = metodo === 'EFECTIVO' ? errorDePago(pagoTexto, total) : null;
  const hayPago = metodo === 'EFECTIVO' && pagoTexto.trim() !== '' && Number.isFinite(pago) && !error;
  const falta = hayPago && pago < total ? redondearDinero(total - pago) : 0;
  const cambio = hayPago && pago >= total ? redondearDinero(pago - total) : null;
  const valido = !procesando && !error && (metodo !== 'EFECTIVO' || pagoTexto.trim() === '' || (hayPago && falta === 0));

  const confirmar = () => {
    if (!valido) return;
    // Sin "pagó con" se toma como pago exacto
    const pagoCon = metodo === 'EFECTIVO' ? (hayPago ? pago : total) : null;
    onConfirmar({ metodoPago: metodo, pagoCon });
  };

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (!abrir && !procesando) onCancelar();
      }}
    >
      <DialogContent
        className="max-w-xl"
        data-testid="cobrar-dialog"
        onKeyDown={(e) => {
          // Enter cobra desde cualquier parte del diálogo (el campo "pagó con" lo maneja él mismo)
          if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) {
            e.preventDefault();
            confirmar();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-2xl">Cobrar</DialogTitle>
        </DialogHeader>

        <div className="rounded-lg border bg-muted/40 px-5 py-4">
          <p className="text-sm text-muted-foreground">Total a cobrar · {articulos} artículo{articulos === 1 ? '' : 's'}</p>
          <p className="text-5xl font-semibold tracking-tight tabular-nums" data-testid="cobrar-total">{formatCurrency(total)}</p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {METODOS.map(({ valor, etiqueta, icono: Icono }) => (
            <button
              key={valor}
              type="button"
              data-testid={`metodo-${valor}`}
              onClick={() => setMetodo(valor)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-lg border py-3 text-base font-medium transition-colors',
                metodo === valor ? 'border-primary bg-accent text-primary-strong ring-1 ring-primary' : 'hover:bg-muted'
              )}
            >
              <Icono className="h-6 w-6" strokeWidth={1.8} />
              {etiqueta}
            </button>
          ))}
        </div>

        {metodo === 'EFECTIVO' && (
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="pago-con">
              Pagó con
            </label>
            <input
              id="pago-con"
              data-testid="pago-con"
              autoFocus
              inputMode="decimal"
              value={pagoTexto}
              onChange={(e) => setPagoTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  confirmar();
                }
              }}
              placeholder={String(total)}
              className="h-16 w-full rounded-lg border border-input px-4 text-right text-4xl font-semibold tabular-nums outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/15"
            />
            <div className="flex flex-wrap gap-2">
              {sugerenciasDePago(total).map((b) => (
                <Button key={b} type="button" variant="outline" className="tabular-nums" onClick={() => setPagoTexto(String(b))}>
                  {formatCurrency(b)}
                </Button>
              ))}
              <Button type="button" variant="outline" onClick={() => setPagoTexto(String(total))}>
                Exacto
              </Button>
            </div>
            {cambio !== null && (
              <div className="flex items-center justify-between rounded-lg bg-accent px-4 py-3">
                <span className="text-lg font-medium text-primary-strong">Cambio</span>
                <span className="text-4xl font-semibold tabular-nums text-primary-strong" data-testid="cobrar-cambio">{formatCurrency(cambio)}</span>
              </div>
            )}
            {error && (
              <p className="rounded-lg bg-red-50 px-4 py-3 text-base font-medium text-red-700" data-testid="cobrar-error">
                {error}
              </p>
            )}
            {falta > 0 && (
              <p className="rounded-lg bg-red-50 px-4 py-3 text-xl font-semibold text-red-700 tabular-nums">Faltan {formatCurrency(falta)}</p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" size="lg" onClick={onCancelar} disabled={procesando}>
            Cancelar (Esc)
          </Button>
          <Button size="lg" className="h-12 px-6 text-base font-semibold" onClick={confirmar} disabled={!valido} data-testid="cobrar-confirmar">
            {procesando && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
            Cobrar e imprimir (Enter)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
