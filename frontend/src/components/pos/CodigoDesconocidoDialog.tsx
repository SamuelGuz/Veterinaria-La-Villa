import { useMemo, useState } from 'react';
import { Link2, PackagePlus, ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { productosApi, movimientosApi, categoriasApi, mensajeError, Producto, Categoria } from '@/lib/api';
import { cn } from '@/lib/utils';
import { CamposVentaCompra } from '@/components/productos/CamposVentaCompra';
import { normalizarTexto, unidadCorta } from './cart';
import { aCamposProducto, aPayloadProducto, errorCamposProducto, existenciaInicial } from './empaque';

interface CodigoDesconocidoDialogProps {
  codigo: string | null;
  productos: Producto[];
  categorias: Categoria[];
  onListo: (producto: Producto) => void;
  onCancelar: () => void;
}

type Paso = 'elegir' | 'asignar' | 'crear';

// Opción de la lista para escribir una categoría que todavía no existe
const NUEVA_CATEGORIA = 'nueva';

// Código escaneado que no existe: asignarlo a un producto o crear uno nuevo
export function CodigoDesconocidoDialog({ codigo, productos, categorias, onListo, onCancelar }: CodigoDesconocidoDialogProps) {
  const [paso, setPaso] = useState<Paso>('elegir');
  const [busqueda, setBusqueda] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Categorías creadas desde aquí (si el producto falla y se reintenta, no se duplican)
  const [creadas, setCreadas] = useState<Categoria[]>([]);
  const [form, setForm] = useState({
    nombre: '',
    categoriaId: '',
    nuevaCategoria: '',
    existenciaEmpaques: '',
    existencia: '',
  });
  const [campos, setCampos] = useState(aCamposProducto());

  const resultados = useMemo(() => {
    const palabras = normalizarTexto(busqueda).split(/\s+/).filter(Boolean);
    return productos
      .filter((p) => palabras.every((w) => normalizarTexto(p.nombre).includes(w)))
      .sort((a, b) => Number(Boolean(a.codigoBarras)) - Number(Boolean(b.codigoBarras)) || a.nombre.localeCompare(b.nombre, 'es'))
      .slice(0, 50);
  }, [productos, busqueda]);

  if (!codigo) return null;

  // Sin categorías todavía, o con "+ Nueva categoría…" elegida, se escribe el nombre
  const escribirCategoria = categorias.length === 0 || form.categoriaId === NUEVA_CATEGORIA;

  // Si ya existe una con ese nombre (sin importar mayúsculas ni acentos) se usa esa
  const categoriaPorNombre = async (nombre: string): Promise<number> => {
    const existente = [...categorias, ...creadas].find((c) => normalizarTexto(c.nombre) === normalizarTexto(nombre));
    if (existente) return Number(existente.id);
    const res = await categoriasApi.create({ nombre });
    setCreadas((previas) => [...previas, res.data.data!]);
    return Number(res.data.data!.id);
  };

  const terminar = async () => {
    const res = await productosApi.getByCodigo(codigo);
    onListo(res.data.data!);
  };

  const asignar = async (producto: Producto) => {
    setGuardando(true);
    setError(null);
    try {
      await productosApi.update(Number(producto.id), { codigoBarras: codigo });
      await terminar();
    } catch (e) {
      setError(mensajeError(e, 'No se pudo asignar el código'));
    } finally {
      setGuardando(false);
    }
  };

  const crear = async () => {
    if (form.nombre.trim().length < 2) return setError('Escribe el nombre del producto');
    const nombreCategoria = form.nuevaCategoria.trim();
    if (escribirCategoria && nombreCategoria.length < 2) return setError('Escribe el nombre de la categoría');
    if (!escribirCategoria && !form.categoriaId) return setError('Elige una categoría');
    const errorCampos = errorCamposProducto(campos);
    if (errorCampos) return setError(errorCampos);
    const existencia = existenciaInicial(campos, form.existenciaEmpaques, form.existencia);
    if (typeof existencia === 'string') return setError(existencia);
    const datos = aPayloadProducto(campos);

    setGuardando(true);
    setError(null);
    try {
      const categoriaId = escribirCategoria ? await categoriaPorNombre(nombreCategoria) : Number(form.categoriaId);
      const res = await productosApi.create({
        nombre: form.nombre.trim(),
        categoriaId,
        ...datos,
        codigoBarras: codigo,
        stockMinimo: 0,
      } as unknown as Partial<Producto>);
      if (existencia > 0) {
        await movimientosApi.create({
          productoId: Number(res.data.data!.id),
          tipoMovimiento: 'AJUSTE',
          cantidad: existencia,
          precioUnitario: datos.precioCompra,
        });
      }
      await terminar();
    } catch (e) {
      setError(mensajeError(e, 'No se pudo crear el producto'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && onCancelar()}>
      <DialogContent className="max-h-[94vh] max-w-2xl overflow-y-auto" data-testid="codigo-desconocido-dialog">
        <DialogHeader>
          <DialogTitle className="text-2xl">Código no registrado</DialogTitle>
          <DialogDescription className="text-base">
            El código <span className="font-mono text-xl font-bold text-foreground">{codigo}</span> no pertenece a ningún producto.
          </DialogDescription>
        </DialogHeader>

        {paso === 'elegir' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              autoFocus
              onClick={() => setPaso('asignar')}
              className="flex flex-col items-center gap-2 rounded-xl border-2 p-6 text-center transition hover:border-primary hover:bg-accent"
            >
              <Link2 className="h-10 w-10 text-primary" />
              <span className="text-lg font-bold">Asignar a un producto existente</span>
              <span className="text-sm text-muted-foreground">El producto ya está dado de alta pero sin este código</span>
            </button>
            <button
              onClick={() => setPaso('crear')}
              data-testid="opcion-crear-producto"
              className="flex flex-col items-center gap-2 rounded-xl border-2 p-6 text-center transition hover:border-primary hover:bg-accent"
            >
              <PackagePlus className="h-10 w-10 text-primary" />
              <span className="text-lg font-bold">Crear producto nuevo</span>
              <span className="text-sm text-muted-foreground">Dar de alta el producto con este código</span>
            </button>
          </div>
        )}

        {paso === 'asignar' && (
          <div className="space-y-3">
            <Input
              autoFocus
              placeholder="Buscar producto por nombre…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="h-12 text-lg"
            />
            <div className="max-h-[45vh] space-y-1 overflow-y-auto">
              {resultados.map((p) => (
                <button
                  key={p.id}
                  disabled={guardando}
                  onClick={() => asignar(p)}
                  className="flex w-full items-center justify-between rounded-lg px-4 py-3 text-left hover:bg-muted"
                >
                  <span className="text-lg font-semibold">{p.nombre}</span>
                  <span className={cn('ml-3 shrink-0 text-sm', p.codigoBarras ? 'text-amber-700' : 'text-muted-foreground')}>
                    {p.codigoBarras ? `Reemplaza código ${p.codigoBarras}` : 'Sin código'}
                  </span>
                </button>
              ))}
              {resultados.length === 0 && <p className="p-4 text-center text-muted-foreground">Sin resultados</p>}
            </div>
          </div>
        )}

        {paso === 'crear' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label>Nombre del producto *</Label>
              <Input autoFocus data-testid="nuevo-nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="h-11 text-lg" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Categoría *</Label>
              {categorias.length > 0 && (
                <select
                  data-testid="nuevo-categoria"
                  value={form.categoriaId}
                  onChange={(e) => setForm({ ...form, categoriaId: e.target.value })}
                  className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                >
                  <option value="">Selecciona…</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                  <option value={NUEVA_CATEGORIA}>+ Nueva categoría…</option>
                </select>
              )}
              {escribirCategoria && (
                <Input
                  autoFocus={categorias.length > 0}
                  data-testid="nuevo-categoria-nombre"
                  value={form.nuevaCategoria}
                  onChange={(e) => setForm({ ...form, nuevaCategoria: e.target.value })}
                  placeholder="Ej.: Alimentos, Antipulgas, Accesorios"
                  className="h-11 text-lg"
                />
              )}
              {categorias.length === 0 && (
                <p className="text-sm text-muted-foreground">Todavía no hay categorías: escribe una y se crea al guardar.</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <CamposVentaCompra valor={campos} onChange={setCampos} prefijo="nuevo-" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Existencia actual (lo que hay en el anaquel)</Label>
              {campos.empaque ? (
                <div className="flex flex-wrap items-center gap-2 text-base">
                  <span>Tienes</span>
                  <Input
                    data-testid="nuevo-existencia-empaques"
                    aria-label="Empaques completos"
                    inputMode="numeric"
                    value={form.existenciaEmpaques}
                    onChange={(e) => setForm({ ...form, existenciaEmpaques: e.target.value })}
                    className="h-11 w-20 text-lg"
                    placeholder="0"
                  />
                  <span>{campos.empaque.toLowerCase()}s y</span>
                  <Input
                    data-testid="nuevo-existencia"
                    aria-label="Sueltas"
                    inputMode="decimal"
                    value={form.existencia}
                    onChange={(e) => setForm({ ...form, existencia: e.target.value })}
                    className="h-11 w-24 text-lg"
                    placeholder="0"
                  />
                  <span>{campos.porKilo ? `${unidadCorta(campos.unidadPeso)} sueltos` : 'sueltas'}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-base">
                  <Input
                    data-testid="nuevo-existencia"
                    inputMode="decimal"
                    value={form.existencia}
                    onChange={(e) => setForm({ ...form, existencia: e.target.value })}
                    className="h-11 w-32 text-lg"
                    placeholder="0"
                  />
                  <span>{campos.porKilo ? unidadCorta(campos.unidadPeso) : 'unidades'}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {error && <p className="text-base font-medium text-red-600" data-testid="codigo-error">{error}</p>}

        <DialogFooter className="gap-2">
          {paso !== 'elegir' && (
            <Button variant="ghost" onClick={() => { setPaso('elegir'); setError(null); }} disabled={guardando}>
              <ArrowLeft className="mr-1 h-4 w-4" /> Atrás
            </Button>
          )}
          <Button variant="outline" onClick={onCancelar} disabled={guardando}>
            Cancelar
          </Button>
          {paso === 'crear' && (
            <Button onClick={crear} disabled={guardando} data-testid="nuevo-guardar">
              {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Crear y agregar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
