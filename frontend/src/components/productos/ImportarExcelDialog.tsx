import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResultadoImportacion } from '@/lib/api';
import { cn } from '@/lib/utils';

interface ImportarExcelDialogProps {
  archivo: string;
  resultado: ResultadoImportacion | null;
  guardando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}

// Resumen antes de importar: qué se crea, qué se actualiza y qué filas tienen problemas (no se guarda nada hasta confirmar)
export function ImportarExcelDialog({ archivo, resultado, guardando, onConfirmar, onCancelar }: ImportarExcelDialogProps) {
  if (!resultado) return null;
  const { crear, actualizar, sinCambios, problemas, categoriasNuevas, existenciaIgnorada } = resultado;
  const aGuardar = crear + actualizar;
  const cifras: { etiqueta: string; valor: number; tono?: 'peligro' }[] = [
    { etiqueta: 'Se crean', valor: crear },
    { etiqueta: 'Se actualizan', valor: actualizar },
    { etiqueta: 'Sin cambios', valor: sinCambios },
    { etiqueta: 'Con problemas', valor: problemas.length, tono: problemas.length ? 'peligro' : undefined },
  ];

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && onCancelar()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl">Importar productos desde Excel</DialogTitle>
          <DialogDescription>
            {archivo}. Revisa el resumen; no se guarda nada hasta que oprimas Importar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="importar-resumen">
          {cifras.map((c) => (
            <div key={c.etiqueta} className="rounded-lg border px-3 py-2">
              <span className="block text-sm text-muted-foreground">{c.etiqueta} </span>
              <span className={cn('text-2xl font-semibold tabular-nums', c.tono === 'peligro' && 'text-destructive')}>{c.valor}</span>
            </div>
          ))}
        </div>

        {categoriasNuevas.length > 0 && (
          <p className="text-sm">
            Categorías nuevas: <b>{categoriasNuevas.join(', ')}</b>
          </p>
        )}

        {existenciaIgnorada > 0 && (
          <p className="flex gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {existenciaIgnorada === 1 ? 'Un producto que ya existe tiene' : `${existenciaIgnorada} productos que ya existen tienen`} otra
            existencia en el Excel. La existencia de los productos que ya existen no se cambia desde el Excel; usa Ajustar existencia.
          </p>
        )}

        {problemas.length > 0 && (
          <div>
            <p className="mb-1 text-sm font-medium">Estas filas no se importan (corrígelas en el Excel y vuelve a importar):</p>
            <ul className="max-h-60 divide-y overflow-y-auto rounded-md border text-sm" data-testid="importar-problemas">
              {problemas.map((p) => (
                <li key={p.fila} className="px-3 py-1.5">
                  <span className="font-medium">Fila {p.fila}</span> · {p.nombre} — <span className="text-destructive">{p.motivo}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onCancelar} disabled={guardando} data-testid="importar-cancelar">
            Cancelar
          </Button>
          <Button onClick={onConfirmar} disabled={guardando || aGuardar === 0} data-testid="importar-confirmar">
            {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {aGuardar === 0 ? 'Nada para importar' : `Importar ${aGuardar} producto${aGuardar === 1 ? '' : 's'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
