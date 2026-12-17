import { KeyboardEvent, useEffect, useState } from 'react';
import { Loader2, PackageCheck, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { distribuidoresApi, movimientosApi, mensajeError, Distribuidor } from '@/lib/api';
import { formatCurrency, cn } from '@/lib/utils';
import { ScanInput } from '@/components/pos/ScanInput';
import { TablaCarrito } from '@/components/pos/TablaCarrito';
import { Atajos } from '@/components/pos/Atajos';
import { useCarritoEscaneo } from '@/components/pos/useCarritoEscaneo';
import { totalesCarrito, formatoCantidad } from '@/components/pos/cart';
import { itemsDeEntrada } from '@/components/pos/empaque';

export default function EntradaMercancia() {
  const { toast } = useToast();
  const [distribuidores, setDistribuidores] = useState<Distribuidor[]>([]);
  const [distribuidorId, setDistribuidorId] = useState('');
  const [factura, setFactura] = useState('');
  const [guardando, setGuardando] = useState(false);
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
    editarCantidad,
    dialogos,
    cargando,
    error,
    recargar,
    enfocar,
  } = useCarritoEscaneo('compra');

  useEffect(() => {
    distribuidoresApi
      .getAll()
      .then((r) => setDistribuidores(r.data.data || []))
      .catch(() => setDistribuidores([]));
  }, []);

  const { total, articulos } = totalesCarrito(carrito);

  const registrar = async () => {
    if (!carrito.renglones.length) return;
    setGuardando(true);
    try {
      const res = await movimientosApi.createLote({
        distribuidorId: distribuidorId ? Number(distribuidorId) : null,
        factura: factura.trim() || null,
        // Lo que viene en empaque se envía en unidades (o kilos) y a costo por unidad
        items: itemsDeEntrada(carrito.renglones),
      });
      toast({
        title: 'Entrada registrada',
        description: `${res.data.data?.movimientos ?? carrito.renglones.length} productos sumados al inventario (${formatCurrency(total)}).`,
        variant: 'success',
      });
      dispatch({ type: 'vaciar' });
      setFactura('');
      recargar();
      enfocar();
    } catch (e) {
      toast({ title: 'No se pudo registrar la entrada', description: mensajeError(e), variant: 'destructive' });
    } finally {
      setGuardando(false);
    }
  };

  const cancelar = () => {
    if (!confirmarCancelar) {
      setConfirmarCancelar(true);
      setTimeout(() => setConfirmarCancelar(false), 3000);
      return;
    }
    dispatch({ type: 'vaciar' });
    setConfirmarCancelar(false);
    enfocar();
  };

  const atajos = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && entrada) {
      setEntrada('');
      return;
    }
    if (entrada) return;
    const sel = carrito.renglones.find((r) => r.producto.id === carrito.seleccionado);
    if (e.key === 'Delete' && sel) {
      e.preventDefault();
      dispatch({ type: 'quitar', productoId: sel.producto.id });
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
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]" data-testid="pagina-entrada">
      <div className="flex min-h-[calc(100vh-7.5rem)] flex-col gap-3">
        <ScanInput
          ref={inputRef}
          value={entrada}
          onChange={setEntrada}
          onSubmit={procesarEntrada}
          onKeyDown={atajos}
          ocupado={buscando}
          placeholder="Escanea los productos que llegaron"
          sugerencias={sugerencias}
          modo="compra"
          onElegir={elegirSugerencia}
        />
        {error && <p className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border bg-white">
          <div className="flex-1 overflow-y-auto">
            <TablaCarrito carrito={carrito} dispatch={dispatch} modo="compra" onEditarCantidad={editarCantidad} />
          </div>
          <Atajos
            items={[
              ['3*', 'varias piezas'],
              ['+ −', 'cantidad'],
              ['Supr', 'quitar'],
              ['Costo', 'se corrige en cada renglón'],
            ]}
          />
        </div>
      </div>

      <aside className="flex flex-col gap-3">
        <section className="rounded-lg border bg-white">
          <div className="border-b px-5 py-3">
            <h2 className="text-sm font-semibold">Entrada de mercancía</h2>
            <p className="text-xs text-muted-foreground">Suma al inventario lo que llegó del proveedor</p>
          </div>
          <div className="space-y-3 px-5 py-4">
            <div className="space-y-1">
              <Label htmlFor="proveedor">Proveedor</Label>
              <select
                id="proveedor"
                value={distribuidorId}
                onChange={(e) => setDistribuidorId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
              >
                <option value="">Sin proveedor</option>
                {distribuidores.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="factura">Factura o remisión</Label>
              <Input id="factura" value={factura} onChange={(e) => setFactura(e.target.value)} className="h-10" />
            </div>
          </div>
          <div className="flex items-center justify-between border-t px-5 py-3 text-sm">
            <span className="text-muted-foreground">Artículos</span>
            <span className="font-medium tabular-nums">{formatoCantidad(articulos, false)}</span>
          </div>
          <div className="px-5 pb-2">
            <p className="text-sm text-muted-foreground">Costo total</p>
            <p className="mt-1 break-all text-4xl font-semibold tracking-tight tabular-nums">{formatCurrency(total)}</p>
          </div>
          <div className="p-5">
            <Button
              onClick={registrar}
              disabled={!carrito.renglones.length || guardando}
              data-testid="boton-registrar-entrada"
              className="h-14 w-full text-lg font-semibold"
            >
              {guardando ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <PackageCheck className="mr-2 h-5 w-5" />}
              Registrar entrada
            </Button>
          </div>
        </section>

        <Button
          variant="outline"
          onClick={cancelar}
          disabled={carrito.renglones.length === 0}
          className={cn('h-11', confirmarCancelar && 'border-red-300 bg-red-50 text-red-700 hover:bg-red-50')}
        >
          <XCircle className="mr-2 h-4 w-4" />
          {confirmarCancelar ? 'Clic otra vez para vaciar' : 'Cancelar'}
        </Button>
      </aside>

      {dialogos}
    </div>
  );
}
