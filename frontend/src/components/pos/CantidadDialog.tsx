import { useEffect, useState } from 'react';
import { Scale, Hash } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatCurrency } from '@/lib/utils';
import { ProductoCaja, cuantosDe, redondearCantidad, redondearDinero, unidadCorta, errorDeCantidad } from './cart';

interface CantidadDialogProps {
  producto: ProductoCaja | null;
  valorInicial?: number | null;
  etiquetaPrecio?: string;
  onConfirmar: (cantidad: number) => void;
  onCancelar: () => void;
}

const leerNumero = (texto: string): number => Number(texto.trim().replace(',', '.'));

// Diálogo grande para teclear el peso (kg, libras o gramos) o la cantidad de un renglón
export function CantidadDialog({ producto, valorInicial, etiquetaPrecio = 'Precio', onConfirmar, onCancelar }: CantidadDialogProps) {
  const [texto, setTexto] = useState('');

  useEffect(() => {
    if (producto) setTexto(valorInicial ? String(valorInicial) : '');
  }, [producto, valorInicial]);

  if (!producto) return null;

  // En la entrada de mercancía lo que viene en empaque se cuenta en cajas, bultos…
  const empaques = producto.empaque ? `${producto.empaque.toLowerCase()}s` : null;
  const unidad = producto.ventaGranel ? unidadCorta(producto.unidadMedida) : empaques ?? 'unidades';
  const pregunta = producto.ventaGranel
    ? `¿${cuantosDe(producto.unidadMedida).replace(/^c/, 'C')}?`
    : producto.empaque
      ? `¿Cuánt${producto.empaque === 'Caja' || producto.empaque === 'Bolsa' ? 'as' : 'os'} ${empaques}?`
      : '¿Cuántas unidades?';
  // Gramos, ml y cc se escriben enteros (250 g, 20 cc): la pista no lleva decimales
  const enteros = ['g', 'ml', 'cc'].includes(unidadCorta(producto.unidadMedida));
  const valor = leerNumero(texto);
  const error = errorDeCantidad(texto, producto.ventaGranel, producto.unidadMedida);
  const valida = texto.trim() !== '' && !error;

  const confirmar = () => {
    if (valida) onConfirmar(redondearCantidad(valor));
  };

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCancelar()}>
      <DialogContent className="max-w-md" data-testid="cantidad-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-2xl">
            {producto.ventaGranel ? <Scale className="h-6 w-6 text-primary" /> : <Hash className="h-6 w-6 text-primary" />}
            {pregunta}
          </DialogTitle>
          <DialogDescription className="text-lg font-semibold text-foreground">{producto.nombre}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <input
              autoFocus
              data-testid="cantidad-input"
              inputMode="decimal"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  confirmar();
                }
              }}
              placeholder={producto.ventaGranel ? (enteros ? '0' : '0.000') : '1'}
              className="h-20 w-full rounded-xl border-2 border-primary/40 px-4 text-right text-5xl font-bold outline-none focus:border-primary focus:ring-4 focus:ring-primary/20"
            />
            <span className="text-2xl font-semibold text-muted-foreground">{unidad}</span>
          </div>
          {error && <p className="text-base font-medium text-red-600">{error}</p>}
          <div className="flex justify-between rounded-lg bg-muted/60 px-4 py-3 text-lg">
            <span>
              {etiquetaPrecio}: {formatCurrency(producto.precio)}
              {producto.ventaGranel ? ` / ${unidad}` : producto.empaque ? ` / ${producto.empaque.toLowerCase()}` : ''}
            </span>
            <span className="font-bold">{valida ? formatCurrency(redondearDinero(producto.precio * valor)) : '—'}</span>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="lg" onClick={onCancelar}>
            Cancelar (Esc)
          </Button>
          <Button size="lg" onClick={confirmar} disabled={!valida} data-testid="cantidad-confirmar">
            Aceptar (Enter)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
