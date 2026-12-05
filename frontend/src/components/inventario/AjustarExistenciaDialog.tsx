import { useEffect, useState } from 'react';
import { Loader2, PackageSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { productosApi, mensajeError, MotivoAjuste } from '@/lib/api';
import { cn } from '@/lib/utils';
import { formatoCantidad, unidadCorta } from '@/components/pos/cart';
import { errorDeExistencia, leerExistencia, textoDiferencia } from './existencia';

export interface ProductoExistencia {
  id: number;
  nombre: string;
  stock: number;
  ventaGranel: boolean;
  unidadMedida: string | null;
}

const MOTIVOS: { valor: MotivoAjuste; etiqueta: string }[] = [
  { valor: 'CONTEO', etiqueta: 'Conteo físico' },
  { valor: 'DANO_VENCIDO', etiqueta: 'Dañado o vencido' },
  { valor: 'CORRECCION', etiqueta: 'Corrección de un error' },
  { valor: 'OTRO', etiqueta: 'Otro' },
];

// "¿Cuántas hay en realidad?": se escribe la existencia real y el sistema registra la diferencia
export function AjustarExistenciaDialog({
  producto,
  onListo,
  onCancelar,
}: {
  producto: ProductoExistencia | null;
  onListo: (nuevaExistencia: number) => void;
  onCancelar: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState<MotivoAjuste>('CONTEO');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);

  useEffect(() => {
    if (producto) {
      setTexto(String(producto.stock));
      setMotivo('CONTEO');
      setNota('');
      setErrorServidor(null);
    }
  }, [producto]);

  if (!producto) return null;

  const unidad = producto.ventaGranel ? unidadCorta(producto.unidadMedida) : 'unidades';
  const error = errorDeExistencia(texto, producto.ventaGranel);
  const valor = leerExistencia(texto);
  const valida = texto.trim() !== '' && !error;
  const diferencia = valida ? textoDiferencia(producto.stock, valor, producto.ventaGranel, producto.unidadMedida) : null;
  const puedeGuardar = valida && diferencia !== 'Sin cambios' && !guardando;

  const guardar = async () => {
    if (!puedeGuardar) return;
    setGuardando(true);
    setErrorServidor(null);
    try {
      const res = await productosApi.ajustarExistencia(producto.id, { cantidad: valor, motivo, nota: nota.trim() || null });
      onListo(res.data.data!.stockActual);
    } catch (e) {
      setErrorServidor(mensajeError(e, 'No se pudo guardar la existencia'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && onCancelar()}>
      <DialogContent className="max-w-md" data-testid="ajustar-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <PackageSearch className="h-5 w-5 text-primary" /> Ajustar existencia
          </DialogTitle>
          <DialogDescription className="text-base font-medium text-foreground">{producto.nombre}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            El sistema tiene{' '}
            <b className="tabular-nums text-foreground">
              {formatoCantidad(producto.stock, producto.ventaGranel)} {unidad}
            </b>
            . ¿Cuántas hay en realidad?
          </p>

          <div className="flex items-center gap-3">
            <input
              autoFocus
              data-testid="ajustar-cantidad"
              inputMode="decimal"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  guardar();
                }
              }}
              className="h-16 w-full rounded-lg border border-input px-4 text-right text-4xl font-semibold tabular-nums outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/15"
            />
            <span className="text-lg text-muted-foreground">{unidad}</span>
          </div>

          {error ? (
            <p className="text-sm font-medium text-red-700">{error}</p>
          ) : (
            diferencia && (
              <p
                data-testid="ajustar-diferencia"
                className={cn(
                  'rounded-md px-3 py-2 text-sm font-semibold',
                  diferencia.startsWith('Se restarán') ? 'bg-amber-50 text-amber-800' : diferencia.startsWith('Se sumarán') ? 'bg-accent text-primary-strong' : 'bg-muted text-muted-foreground'
                )}
              >
                {diferencia}
              </p>
            )
          )}

          <div>
            <p className="mb-1.5 text-sm font-medium">Motivo</p>
            <div className="grid grid-cols-2 gap-2">
              {MOTIVOS.map((m) => (
                <button
                  key={m.valor}
                  type="button"
                  onClick={() => setMotivo(m.valor)}
                  className={cn(
                    'rounded-md border px-3 py-2 text-sm transition-colors',
                    motivo === m.valor ? 'border-primary bg-accent font-medium text-primary-strong ring-1 ring-primary' : 'hover:bg-muted'
                  )}
                >
                  {m.etiqueta}
                </button>
              ))}
            </div>
          </div>

          <input
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Nota (opcional): por ejemplo, se rompieron en bodega"
            maxLength={200}
            className="h-10 w-full rounded-md border border-input px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />

          {errorServidor && <p className="text-sm font-medium text-red-700">{errorServidor}</p>}
          <p className="text-xs text-muted-foreground">Queda registrado en Movimientos como ajuste, con el motivo y la cantidad anterior.</p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onCancelar} disabled={guardando}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={!puedeGuardar} data-testid="ajustar-guardar">
            {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Guardar existencia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
