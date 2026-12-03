import { useCallback, useEffect, useState } from 'react';
import { Loader2, Printer, Receipt, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader, FranjaCifras } from '@/components/layout/PageHeader';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { ventasApi, configuracionApi, mensajeError, Venta, VentaResumen } from '@/lib/api';
import { htmlDeTicket, imprimirTicket } from '@/lib/impresion';
import { formatCurrency } from '@/lib/utils';
import { formatoCantidad } from '@/components/pos/cart';

const METODOS: Record<string, string> = { EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia' };

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const hora = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));

export default function Ventas() {
  const { toast } = useToast();
  const [dia, setDia] = useState(hoyLocal());
  const [ventas, setVentas] = useState<VentaResumen[]>([]);
  const [resumen, setResumen] = useState({ totalVentas: 0, montoTotal: '0' });
  const [cargando, setCargando] = useState(true);
  const [detalle, setDetalle] = useState<{ venta: Venta; html: string } | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [a, m, d] = dia.split('-').map(Number);
      const res = await ventasApi.getAll({
        fechaInicio: new Date(a, m - 1, d, 0, 0, 0).toISOString(),
        fechaFin: new Date(a, m - 1, d, 23, 59, 59, 999).toISOString(),
        limit: 1000,
      });
      setVentas(res.data.data);
      setResumen(res.data.resumen);
    } catch (e) {
      toast({ title: 'No se pudieron cargar las ventas', description: mensajeError(e), variant: 'destructive' });
    } finally {
      setCargando(false);
    }
  }, [dia, toast]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const ver = async (id: number) => {
    setOcupado(id);
    try {
      const [v, c] = await Promise.all([ventasApi.getById(id), configuracionApi.get()]);
      setDetalle({ venta: v.data.data!, html: await htmlDeTicket(v.data.data!, c.data.data!) });
    } catch (e) {
      toast({ title: 'No se pudo abrir la venta', description: mensajeError(e), variant: 'destructive' });
    } finally {
      setOcupado(null);
    }
  };

  const reimprimir = async (venta: Venta) => {
    const r = await imprimirTicket(venta);
    toast(
      r.ok
        ? { title: `Ticket #${venta.id} enviado a la impresora`, variant: 'success' }
        : { title: 'No se pudo imprimir', description: r.error, variant: 'destructive' }
    );
  };

  const reimprimirPorId = async (id: number) => {
    setOcupado(id);
    try {
      const v = await ventasApi.getById(id);
      await reimprimir(v.data.data!);
    } catch (e) {
      toast({ title: 'No se pudo imprimir', description: mensajeError(e), variant: 'destructive' });
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div data-testid="pagina-ventas">
      <PageHeader
        titulo="Ventas"
        descripcion="Tickets de la caja: consulta y reimpresión"
        acciones={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Día
            <Input id="dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} className="h-9 w-44" />
          </label>
        }
      />

      <FranjaCifras
        cifras={[
          { etiqueta: 'Tickets', valor: resumen.totalVentas },
          { etiqueta: 'Total vendido', valor: formatCurrency(Number(resumen.montoTotal)), tono: 'bien' },
          { etiqueta: 'Ticket promedio', valor: formatCurrency(Math.round(resumen.totalVentas ? Number(resumen.montoTotal) / resumen.totalVentas : 0)) },
        ]}
      />

      <div className="overflow-hidden rounded-lg border bg-white">
        {cargando ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : ventas.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <Receipt className="h-8 w-8 opacity-40" strokeWidth={1.5} />
            No hay ventas este día
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-2.5 font-medium">Folio</th>
                  <th className="px-3 py-2.5 font-medium">Hora</th>
                  <th className="px-3 py-2.5 text-right font-medium">Artículos</th>
                  <th className="px-3 py-2.5 font-medium">Pago</th>
                  <th className="px-3 py-2.5 font-medium">Atendió</th>
                  <th className="px-3 py-2.5 text-right font-medium">Total</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {ventas.map((v) => (
                  <tr key={v.id} className="hover:bg-muted/40" data-testid={`venta-${v.id}`}>
                    <td className="px-5 py-2.5 font-mono text-xs">#{String(v.id).padStart(6, '0')}</td>
                    <td className="px-3 py-2.5 tabular-nums text-muted-foreground">{hora(v.fecha)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatoCantidad(v.articulos, false)}</td>
                    <td className="px-3 py-2.5">{METODOS[v.metodoPago] ?? v.metodoPago}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{v.usuario?.nombre ?? '—'}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(Number(v.total))}</td>
                    <td className="px-5 py-2">
                      <div className="flex justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => ver(v.id)} disabled={ocupado === v.id}>
                          <Eye className="mr-1.5 h-4 w-4" /> Ver
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => reimprimirPorId(v.id)} disabled={ocupado === v.id} data-testid={`reimprimir-${v.id}`}>
                          {ocupado === v.id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Printer className="mr-1.5 h-4 w-4" />}
                          Reimprimir
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={!!detalle} onOpenChange={(abierto) => !abierto && setDetalle(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ticket #{detalle?.venta.id}</DialogTitle>
          </DialogHeader>
          {detalle && (
            <iframe
              title="Vista del ticket"
              srcDoc={detalle.html}
              className="h-[60vh] w-full rounded-lg border bg-white"
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetalle(null)}>
              Cerrar
            </Button>
            <Button onClick={() => detalle && reimprimir(detalle.venta)}>
              <Printer className="mr-2 h-4 w-4" /> Reimprimir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
