import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ShoppingCart, PackagePlus, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader, FranjaCifras } from '@/components/layout/PageHeader';
import { estadisticasApi, ventasApi, DashboardData, ComparativaMensual, VentaResumen } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { formatoCantidad } from '@/components/pos/cart';

interface StockBajo {
  id: number;
  nombre: string;
  stockActual: number;
  stockMinimo: number;
}

interface MasVendido {
  productoId: number;
  nombre: string;
  totalVendido: number;
  ingresos: number;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const etiquetaMes = (clave: string) => {
  const [anio, mes] = clave.split('-').map(Number);
  return mes ? `${MESES[mes - 1]} ${String(anio).slice(2)}` : clave;
};

// $1,2 M / $350 mil: ejes legibles sin llenar de ceros
const pesosCortos = (v: number) =>
  v >= 1_000_000 ? `$${(v / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M` : v >= 1000 ? `$${Math.round(v / 1000)} mil` : `$${v}`;

const hora = (iso: string) => new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));

function Seccion({ titulo, accion, children }: { titulo: string; accion?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border bg-white">
      <div className="flex items-center justify-between border-b px-5 py-3">
        <h2 className="text-sm font-semibold">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [resumen, setResumen] = useState<DashboardData | null>(null);
  const [hoy, setHoy] = useState({ tickets: 0, monto: 0 });
  const [ultimas, setUltimas] = useState<VentaResumen[]>([]);
  const [meses, setMeses] = useState<ComparativaMensual[]>([]);
  const [stockBajo, setStockBajo] = useState<StockBajo[]>([]);
  const [masVendidos, setMasVendidos] = useState<MasVendido[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    Promise.all([
      estadisticasApi.getDashboard(),
      ventasApi.getAll({ fechaInicio: inicio.toISOString(), limit: 6 }),
      estadisticasApi.getComparativaMensual(),
      estadisticasApi.getStockBajo(),
      estadisticasApi.getTopVendidos(30, 5),
    ])
      .then(([d, v, c, s, t]) => {
        setResumen(d.data.data ?? null);
        setHoy({ tickets: v.data.resumen.totalVentas, monto: Number(v.data.resumen.montoTotal) });
        setUltimas(v.data.data);
        setMeses((c.data.data ?? []).slice(-6));
        setStockBajo(((s.data.data as StockBajo[]) ?? []).slice(0, 8));
        setMasVendidos((t.data.data as MasVendido[]) ?? []);
      })
      .catch(() => setError(true));
  }, []);

  return (
    <div data-testid="pagina-panel">
      <PageHeader
        titulo="Panel principal"
        descripcion="Cómo va el negocio hoy y en el mes"
        acciones={
          <>
            <Button variant="outline" onClick={() => navigate('/entrada-mercancia')}>
              <PackagePlus className="mr-2 h-4 w-4" /> Registrar entrada
            </Button>
            <Button onClick={() => navigate('/caja')}>
              <ShoppingCart className="mr-2 h-4 w-4" /> Ir a la caja
            </Button>
          </>
        }
      />

      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">No se pudieron cargar las cifras del panel.</p>}

      <FranjaCifras
        cifras={[
          { etiqueta: 'Vendido hoy', valor: formatCurrency(hoy.monto), detalle: `${hoy.tickets} ticket${hoy.tickets === 1 ? '' : 's'}`, tono: 'bien' },
          { etiqueta: 'Ventas del mes', valor: formatCurrency(resumen?.ventasMes.monto ?? 0), detalle: `${resumen?.ventasMes.total ?? 0} renglones vendidos` },
          { etiqueta: 'Compras del mes', valor: formatCurrency(resumen?.comprasMes.monto ?? 0), detalle: `${resumen?.comprasMes.total ?? 0} entradas` },
          { etiqueta: 'Inventario', valor: formatCurrency(resumen?.inventario.valorTotal ?? 0), detalle: 'a precio de compra' },
          {
            etiqueta: 'Stock bajo',
            valor: resumen?.productos.stockBajo ?? 0,
            detalle: `de ${resumen?.productos.total ?? 0} productos`,
            tono: (resumen?.productos.stockBajo ?? 0) > 0 ? 'peligro' : 'normal',
          },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Seccion titulo="Ventas y compras por mes">
          <div className="h-72 px-2 py-4">
            {meses.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={meses.map((m) => ({ ...m, etiqueta: etiquetaMes(m.mes) }))} barGap={3} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tickFormatter={pesosCortos} tickLine={false} axisLine={false} width={84} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted))' }}
                    formatter={(v: number, nombre: string) => [formatCurrency(v), nombre === 'ventas' ? 'Ventas' : 'Compras']}
                    contentStyle={{ borderRadius: 8, border: '1px solid hsl(var(--border))', fontSize: 13 }}
                  />
                  <Bar dataKey="ventas" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} barSize={28} />
                  <Bar dataKey="compras" fill="hsl(150 6% 72%)" radius={[3, 3, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Aún no hay movimientos para graficar.</p>
            )}
          </div>
          <div className="flex gap-5 border-t px-5 py-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Ventas</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[hsl(150_6%_72%)]" /> Compras</span>
          </div>
        </Seccion>

        <Seccion
          titulo="Por agotarse"
          accion={
            <Link to="/productos" className="flex items-center gap-1 text-xs font-medium text-primary-strong hover:underline">
              Ver productos <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {stockBajo.length ? (
            <ul className="divide-y">
              {stockBajo.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                  <span className="truncate">{p.nombre}</span>
                  <span className="shrink-0 tabular-nums">
                    <b className={p.stockActual <= 0 ? 'text-red-700' : 'text-amber-700'}>{formatoCantidad(p.stockActual, !Number.isInteger(p.stockActual))}</b>
                    <span className="text-muted-foreground"> / mín. {p.stockMinimo}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Todo el inventario está por encima del mínimo.</p>
          )}
        </Seccion>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Seccion
          titulo="Últimas ventas de hoy"
          accion={
            <Link to="/ventas" className="flex items-center gap-1 text-xs font-medium text-primary-strong hover:underline">
              Ver todas <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {ultimas.length ? (
            <table className="w-full text-sm">
              <tbody className="divide-y">
                {ultimas.map((v) => (
                  <tr key={v.id}>
                    <td className="px-5 py-2.5 font-mono text-xs text-muted-foreground">#{String(v.id).padStart(6, '0')}</td>
                    <td className="py-2.5 text-muted-foreground">{hora(v.fecha)}</td>
                    <td className="py-2.5">{v.usuario?.nombre ?? ''}</td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(Number(v.total))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Todavía no hay ventas hoy.</p>
          )}
        </Seccion>

        <Seccion titulo="Lo más vendido (30 días)">
          {masVendidos.length ? (
            <table className="w-full text-sm">
              <tbody className="divide-y">
                {masVendidos.map((p, i) => (
                  <tr key={p.productoId}>
                    <td className="w-8 py-2.5 pl-5 text-muted-foreground tabular-nums">{i + 1}</td>
                    <td className="py-2.5 pr-3">{p.nombre}</td>
                    <td className="py-2.5 text-right text-muted-foreground tabular-nums">{formatoCantidad(p.totalVendido, !Number.isInteger(p.totalVendido))}</td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(p.ingresos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">Sin ventas en los últimos 30 días.</p>
          )}
        </Seccion>
      </div>
    </div>
  );
}
