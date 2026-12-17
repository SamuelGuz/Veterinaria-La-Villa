import { KeyboardEvent, useEffect, useState } from 'react';
import { Loader2, Printer, ShoppingCart, XCircle, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { ventasApi, mensajeError, Venta, MetodoPago } from '@/lib/api';
import { imprimirTicket } from '@/lib/impresion';
import { formatCurrency, cn } from '@/lib/utils';
import { ScanInput } from '@/components/pos/ScanInput';
import { TablaCarrito } from '@/components/pos/TablaCarrito';
import { Atajos } from '@/components/pos/Atajos';
import { CobrarDialog } from '@/components/pos/CobrarDialog';
import { useCarritoEscaneo } from '@/components/pos/useCarritoEscaneo';
import { problemasDeStock, totalesCarrito, formatoCantidad } from '@/components/pos/cart';

export default function Caja() {
  const { toast } = useToast();
  const [cobrando, setCobrando] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [ultimaVenta, setUltimaVenta] = useState<Venta | null>(null);
  const [reimprimiendo, setReimprimiendo] = useState(false);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);

  const {
    carrito,
    dispatch,
    entrada,
    setEntrada,
    procesarEntrada,
    sugerencias,
    elegirSugerencia,
    buscando,
    inputRef,
    hayDialogo,
    editarCantidad,
    corregirExistencia,
    dialogos,
    cargando,
    error,
    recargar,
    enfocar,
  } = useCarritoEscaneo('venta', { dialogoExternoAbierto: cobrando });

  const { total, articulos } = totalesCarrito(carrito);
  const faltantes = problemasDeStock(carrito);
  const puedeCobrar = carrito.renglones.length > 0 && faltantes.length === 0;

  const abrirCobro = () => {
    if (!puedeCobrar) {
      if (faltantes.length) {
        toast({ title: 'Stock insuficiente', description: `No hay suficiente de "${faltantes[0].nombre}".`, variant: 'destructive' });
      }
      return;
    }
    setCobrando(true);
  };

  // F2 = cobrar, desde cualquier parte de la caja
  useEffect(() => {
    const alTeclear = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'F2' && !hayDialogo) {
        e.preventDefault();
        abrirCobro();
      }
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  });

  const imprimir = async (venta: Venta) => {
    const r = await imprimirTicket(venta);
    if (!r.ok) {
      toast({
        title: 'No se pudo imprimir el ticket',
        description: `La venta #${venta.id} sí quedó guardada. ${r.error ?? ''}`,
        variant: 'destructive',
        // El aviso tapa el botón de "Última venta" (y no se cierra mientras el puntero esté encima):
        // trae su propio botón y dura más, para leerlo con calma
        duration: 15_000,
        action: (
          <ToastAction altText="Reimprimir ticket" onClick={() => void reimprimir(venta)}>
            Reimprimir ticket
          </ToastAction>
        ),
      });
    }
  };

  const cobrar = async ({ metodoPago, pagoCon }: { metodoPago: MetodoPago; pagoCon: number | null }) => {
    setProcesando(true);
    let venta: Venta;
    try {
      const res = await ventasApi.create({
        items: carrito.renglones.map((r) => ({ productoId: r.producto.id, cantidad: r.cantidad })),
        metodoPago,
        pagoCon,
      });
      venta = res.data.data!;
    } catch (e) {
      toast({ title: 'No se pudo registrar la venta', description: mensajeError(e), variant: 'destructive' });
      setProcesando(false);
      return;
    }
    // La venta ya está guardada: la caja queda libre para el siguiente cliente
    setUltimaVenta(venta);
    dispatch({ type: 'vaciar' });
    setCobrando(false);
    setProcesando(false);
    toast({ title: `Venta #${venta.id} registrada`, description: `Total ${formatCurrency(Number(venta.total))}`, variant: 'success' });
    recargar();
    enfocar();
    // El ticket se imprime en segundo plano (si la impresora tarda o falla, no bloquea la caja)
    void imprimir(venta);
  };

  // La venta va explícita: el botón del aviso se crea al cobrar, antes de que ultimaVenta cambie
  const reimprimir = async (venta: Venta | null = ultimaVenta) => {
    if (!venta) return;
    setReimprimiendo(true);
    await imprimir(venta);
    setReimprimiendo(false);
    enfocar();
  };

  const cancelarVenta = () => {
    if (!confirmarCancelar) {
      setConfirmarCancelar(true);
      setTimeout(() => setConfirmarCancelar(false), 3000);
      return;
    }
    dispatch({ type: 'vaciar' });
    setConfirmarCancelar(false);
    enfocar();
  };

  // Atajos en el campo de escaneo cuando está vacío
  const atajos = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && entrada) {
      setEntrada('');
      return;
    }
    if (entrada) return;
    const indice = carrito.renglones.findIndex((r) => r.producto.id === carrito.seleccionado);
    const sel = indice >= 0 ? carrito.renglones[indice] : null;
    if (e.key === 'Delete' && sel) {
      e.preventDefault();
      dispatch({ type: 'quitar', productoId: sel.producto.id });
    } else if (e.key === 'ArrowUp' && indice > 0) {
      e.preventDefault();
      dispatch({ type: 'seleccionar', productoId: carrito.renglones[indice - 1].producto.id });
    } else if (e.key === 'ArrowDown' && indice >= 0 && indice < carrito.renglones.length - 1) {
      e.preventDefault();
      dispatch({ type: 'seleccionar', productoId: carrito.renglones[indice + 1].producto.id });
    } else if ((e.key === '+' || e.key === '-') && sel) {
      e.preventDefault();
      if (sel.producto.ventaGranel) editarCantidad(sel.producto.id);
      else dispatch({ type: 'incrementar', productoId: sel.producto.id, delta: e.key === '+' ? 1 : -1 });
    }
  };

  if (cargando) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" data-testid="pagina-caja">
      {/* Escaneo y productos */}
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col gap-3">
        <ScanInput
          ref={inputRef}
          value={entrada}
          onChange={setEntrada}
          onSubmit={procesarEntrada}
          onKeyDown={atajos}
          ocupado={buscando}
          sugerencias={sugerencias}
          modo="venta"
          onElegir={elegirSugerencia}
        />
        {error && <p className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border bg-white">
          <div className="flex-1 overflow-y-auto">
            <TablaCarrito carrito={carrito} dispatch={dispatch} modo="venta" onEditarCantidad={editarCantidad} onCorregirExistencia={corregirExistencia} />
          </div>
          <Atajos
            items={[
              ['F2', 'cobrar'],
              ['3*', 'varias piezas'],
              ['+ −', 'cantidad'],
              ['↑ ↓', 'elegir renglón'],
              ['Supr', 'quitar'],
              ['Esc', 'borrar lo escrito'],
            ]}
          />
        </div>
      </div>

      {/* Total y cobro */}
      <aside className="flex flex-col gap-3">
        <section className="rounded-lg border bg-white">
          <div className="flex items-center justify-between border-b px-5 py-3 text-sm">
            <span className="text-muted-foreground">Artículos</span>
            <span className="font-medium tabular-nums">{formatoCantidad(articulos, false)}</span>
          </div>
          <div className="px-5 pt-4">
            <p className="text-sm text-muted-foreground">Total a cobrar</p>
            <p className="mt-1 break-all text-5xl font-semibold tracking-tight tabular-nums" data-testid="caja-total">
              {formatCurrency(total)}
            </p>
          </div>
          <div className="p-5">
            <Button
              onClick={abrirCobro}
              disabled={!puedeCobrar || procesando}
              data-testid="boton-cobrar"
              className="h-14 w-full text-lg font-semibold"
            >
              <ShoppingCart className="mr-2 h-5 w-5" /> Cobrar
              <kbd className="ml-3 rounded bg-white/20 px-1.5 py-0.5 font-mono text-xs">F2</kbd>
            </Button>
            {faltantes.length > 0 && (
              <p className="mt-3 flex items-start gap-2 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                Hay productos sin existencia suficiente. Ajusta las cantidades para poder cobrar.
              </p>
            )}
          </div>
        </section>

        <Button
          variant="outline"
          onClick={cancelarVenta}
          disabled={carrito.renglones.length === 0}
          className={cn('h-11', confirmarCancelar && 'border-red-300 bg-red-50 text-red-700 hover:bg-red-50')}
        >
          <XCircle className="mr-2 h-4 w-4" />
          {confirmarCancelar ? 'Clic otra vez para vaciar' : 'Cancelar venta'}
        </Button>

        {ultimaVenta && (
          <section className="rounded-lg border bg-white" data-testid="ultima-venta">
            <div className="flex items-center justify-between border-b px-5 py-2.5 text-sm">
              <span className="font-medium">Última venta</span>
              <span className="font-mono text-xs text-muted-foreground">Folio #{ultimaVenta.id}</span>
            </div>
            <div className="space-y-1 px-5 py-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-lg font-semibold tabular-nums">{formatCurrency(Number(ultimaVenta.total))}</span>
              </div>
              {ultimaVenta.cambio !== null && (
                <p className="rounded-md bg-accent px-3 py-2 text-xl font-semibold text-primary-strong tabular-nums" data-testid="ultima-cambio">
                  Cambio: {formatCurrency(Number(ultimaVenta.cambio))}
                </p>
              )}
            </div>
            <div className="px-5 pb-4">
              <Button variant="outline" className="w-full" onClick={() => reimprimir()} disabled={reimprimiendo}>
                {reimprimiendo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                Reimprimir ticket
              </Button>
            </div>
          </section>
        )}
      </aside>

      {dialogos}
      <CobrarDialog
        abierto={cobrando}
        total={total}
        articulos={articulos}
        procesando={procesando}
        onConfirmar={cobrar}
        onCancelar={() => {
          setCobrando(false);
          enfocar();
        }}
      />
    </div>
  );
}
