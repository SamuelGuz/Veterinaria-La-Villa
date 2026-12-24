import { ChangeEvent, useEffect, useState, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  ColumnDef,
  SortingState,
  ColumnFiltersState,
} from '@tanstack/react-table';
import { productosApi, categoriasApi, mensajeError, ResultadoImportacion } from '@/lib/api';
import { crearPlantilla, filaDeProducto, leerPlantilla, FilaPlantilla } from '@/lib/plantillaProductos';
import { ImportarExcelDialog } from '@/components/productos/ImportarExcelDialog';
import { textoImportados } from '@/components/productos/textoImportacion';
import { format } from 'date-fns';
import { formatoCantidad, nombreUnidad, unidadCorta } from '@/components/pos/cart';
import { CamposProducto, aCamposProducto, aPayloadProducto, desgloseExistencia, empaqueDe, errorCamposProducto } from '@/components/pos/empaque';
import { CamposVentaCompra } from '@/components/productos/CamposVentaCompra';
import { AjustarExistenciaDialog, ProductoExistencia } from '@/components/inventario/AjustarExistenciaDialog';
import { Producto, Categoria } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Plus,
  MoreHorizontal,
  Pencil,
  PackageSearch,
  Trash2,
  Loader2,
  ArrowUpDown,
  ScanBarcode,
  Download,
  Upload,
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { PageHeader, FranjaCifras } from '@/components/layout/PageHeader';
import { TablaDatos, Buscador, Derecha } from '@/components/layout/TablaDatos';


const productoSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido'),
  codigoBarras: z.string().max(64, 'Máximo 64 caracteres').optional(),
  descripcion: z.string().optional(),
  categoriaId: z.string().min(1, 'La categoría es requerida'),
  stockMinimo: z.number().int().min(0, 'El stock mínimo debe ser mayor o igual a 0'),
  activo: z.boolean(),
});

type ProductoFormData = z.infer<typeof productoSchema>;

export default function Productos() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingProducto, setEditingProducto] = useState<Producto | null>(null);
  const [deletingProducto, setDeletingProducto] = useState<Producto | null>(null);
  const [ajustando, setAjustando] = useState<ProductoExistencia | null>(null);
  // Cómo se vende y se compra, costo y precio (fuera de react-hook-form: son textos que se convierten al guardar)
  const [campos, setCampos] = useState<CamposProducto>(aCamposProducto());
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  // Plantilla de Excel: exportar y importar
  const archivoRef = useRef<HTMLInputElement>(null);
  const [exportando, setExportando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [importacion, setImportacion] = useState<{ archivo: string; filas: FilaPlantilla[]; resultado: ResultadoImportacion } | null>(null);
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProductoFormData>({
    resolver: zodResolver(productoSchema),
    defaultValues: {
      activo: true,
      codigoBarras: '',
      stockMinimo: 10,
    },
  });

  const fetchData = async () => {
    try {
      const [productosRes, categoriasRes] = await Promise.all([
        productosApi.getAll({ limit: 1000 }),
        categoriasApi.getAll(),
      ]);
      setProductos(productosRes.data.data || []);
      setCategorias(categoriasRes.data.data || []);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'No se pudieron cargar los datos',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const exportarExcel = async () => {
    setExportando(true);
    try {
      const res = await productosApi.getAll({ activo: true, limit: 10000 });
      const lista = [...(res.data.data || [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      const datos = await crearPlantilla(lista.map(filaDeProducto));
      const url = URL.createObjectURL(new Blob([datos], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `Productos La Villa ${format(new Date(), 'yyyy-MM-dd')}.xlsx`;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast({ title: 'Excel listo', description: `${lista.length} productos en la plantilla`, variant: 'success' });
    } catch (error) {
      toast({ title: 'No se pudo exportar', description: mensajeError(error), variant: 'destructive' });
    } finally {
      setExportando(false);
    }
  };

  // Lee el archivo y pide el resumen (sin guardar nada todavía)
  const elegirArchivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setImportando(true);
    try {
      const leido = await leerPlantilla(await archivo.arrayBuffer());
      if ('error' in leido) {
        toast({ title: 'No se puede importar', description: leido.error, variant: 'destructive' });
        return;
      }
      if (!leido.filas.length) {
        toast({ title: 'No se puede importar', description: 'El archivo no trae productos.', variant: 'destructive' });
        return;
      }
      const res = await productosApi.importar(leido.filas, false);
      setImportacion({ archivo: archivo.name, filas: leido.filas, resultado: res.data.data! });
    } catch (error) {
      toast({ title: 'No se pudo leer el Excel', description: mensajeError(error), variant: 'destructive' });
    } finally {
      setImportando(false);
    }
  };

  const confirmarImportacion = async () => {
    if (!importacion) return;
    setImportando(true);
    try {
      const r = (await productosApi.importar(importacion.filas, true)).data.data!;
      setImportacion(null);
      toast({ title: 'Productos importados', description: textoImportados(r), variant: 'success' });
      await fetchData();
    } catch (error) {
      toast({ title: 'No se pudo importar', description: mensajeError(error), variant: 'destructive' });
    } finally {
      setImportando(false);
    }
  };

  const openCreateModal = () => {
    setEditingProducto(null);
    reset({
      nombre: '',
      codigoBarras: '',
      descripcion: '',
      categoriaId: '',
      stockMinimo: 10,
      activo: true,
    });
    setCampos(aCamposProducto());
    setIsModalOpen(true);
  };

  const openEditModal = (producto: Producto) => {
    setEditingProducto(producto);
    reset({
      nombre: producto.nombre,
      codigoBarras: producto.codigoBarras ?? '',
      descripcion: producto.descripcion || '',
      categoriaId: String(producto.categoriaId),
      stockMinimo: producto.stockMinimo,
      activo: producto.activo,
    });
    setCampos(aCamposProducto(producto));
    setIsModalOpen(true);
  };

  const openDeleteModal = (producto: Producto) => {
    setDeletingProducto(producto);
    setIsDeleteModalOpen(true);
  };

  const onSubmit = async (data: ProductoFormData) => {
    const errorCampos = errorCamposProducto(campos);
    if (errorCampos) {
      toast({ title: 'Revisa el producto', description: errorCampos, variant: 'destructive' });
      return;
    }
    try {
      // Preparar datos para el backend (solo campos que acepta)
      const payload = {
        nombre: data.nombre,
        // Vacío = sin código de barras
        codigoBarras: data.codigoBarras?.trim() ?? '',
        descripcion: data.descripcion || null,
        categoriaId: parseInt(data.categoriaId),
        stockMinimo: data.stockMinimo,
        ...aPayloadProducto(campos),
        activo: data.activo,
      };
      
      if (editingProducto) {
        await productosApi.update(parseInt(editingProducto.id as any), payload as unknown as Partial<Producto>);
        toast({
          title: 'Éxito',
          description: 'Producto actualizado correctamente',
        });
      } else {
        await productosApi.create(payload as unknown as Partial<Producto>);
        toast({
          title: 'Éxito',
          description: 'Producto creado correctamente',
        });
      }
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: mensajeError(error, 'Error al guardar el producto'),
        variant: 'destructive',
      });
    }
  };

  const handleDelete = async () => {
    if (!deletingProducto) return;
    try {
      await productosApi.delete(parseInt(deletingProducto.id as any));
      toast({
        title: 'Éxito',
        description: 'Producto eliminado correctamente',
      });
      setIsDeleteModalOpen(false);
      setDeletingProducto(null);
      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: mensajeError(error, 'Error al eliminar el producto'),
        variant: 'destructive',
      });
    }
  };

  const columns = useMemo<ColumnDef<Producto>[]>(() => [
    {
      accessorKey: 'nombre',
      header: ({ column }) => (
        <button type="button" className="-ml-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-foreground" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>Nombre<ArrowUpDown className="h-3 w-3" /></button>
      ),
    },
    {
      accessorKey: 'codigoBarras',
      header: 'Código',
      cell: ({ row }) =>
        row.original.codigoBarras ? (
          <span className="font-mono text-sm">{row.original.codigoBarras}</span>
        ) : (
          <span className="text-sm text-muted-foreground">Sin código</span>
        ),
    },
    {
      accessorKey: 'categoria',
      header: 'Categoría',
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.categoria?.nombre}</span>
      ),
    },
    {
      accessorKey: 'precioCompra',
      header: () => <Derecha>Costo</Derecha>,
      cell: ({ row }) => <Derecha>{formatCurrency(Number(row.getValue('precioCompra')))}</Derecha>,
    },
    {
      accessorKey: 'precioVenta',
      header: () => <Derecha>Precio</Derecha>,
      cell: ({ row }) => <Derecha><span className="font-medium">{formatCurrency(Number(row.getValue('precioVenta')))}</span></Derecha>,
    },
    {
      accessorKey: 'stockActual',
      header: () => <Derecha>Existencia</Derecha>,
      cell: ({ row }) => {
        const cantidad = row.original.stockActual ?? row.original.inventarioActual?.cantidadActual ?? 0;
        const stockMinimo = row.original.stockMinimo;
        const isLow = cantidad <= stockMinimo;
        const porKilo = Boolean(row.original.ventaGranel);
        const { empaque, porEmpaque } = empaqueDe(row.original);
        const desglose = desgloseExistencia(Number(cantidad), empaque, porEmpaque, porKilo, row.original.unidadMedida);
        // Tocar la existencia abre "Ajustar existencia"
        return (
          <Derecha>
            <button
              type="button"
              data-testid={`existencia-${row.original.id}`}
              title="Ajustar existencia"
              onClick={() =>
                setAjustando({
                  id: Number(row.original.id),
                  nombre: row.original.nombre,
                  stock: Number(cantidad),
                  ventaGranel: Boolean(row.original.ventaGranel),
                  unidadMedida: row.original.unidadMedida,
                })
              }
              className={`group -mr-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 tabular-nums hover:bg-accent hover:text-primary-strong ${isLow ? 'font-semibold text-red-700' : ''}`}
            >
              {formatoCantidad(Number(cantidad), porKilo)}{' '}
              {porKilo ? unidadCorta(row.original.unidadMedida) : Number(cantidad) === 1 ? 'unidad' : 'unidades'}
              <Pencil className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary-strong" />
            </button>
            {desglose && (
              <p className="text-xs text-muted-foreground" data-testid={`desglose-${row.original.id}`}>
                {desglose}
              </p>
            )}
          </Derecha>
        );
      },
    },
    {
      accessorKey: 'ultimaFechaCompra',
      header: 'Últ. Compra',
      cell: ({ row }) => {
        const fecha = row.original.ultimaFechaCompra;
        if (!fecha) return <span className="text-muted-foreground text-sm">-</span>;
        return (
          <span className="text-sm">
            {formatDate(fecha)}
          </span>
        );
      },
    },
    {
      accessorKey: 'activo',
      header: 'Estado',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-sm">
          <span className={row.getValue('activo') ? 'h-1.5 w-1.5 rounded-full bg-primary' : 'h-1.5 w-1.5 rounded-full bg-muted-foreground/50'} />
          {row.getValue('activo') ? 'Activo' : 'Inactivo'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openEditModal(row.original)}>
              <Pencil className="mr-2 h-4 w-4" />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                setAjustando({
                  id: Number(row.original.id),
                  nombre: row.original.nombre,
                  stock: Number(row.original.stockActual ?? row.original.inventarioActual?.cantidadActual ?? 0),
                  ventaGranel: Boolean(row.original.ventaGranel),
                  unidadMedida: row.original.unidadMedida,
                })
              }
            >
              <PackageSearch className="mr-2 h-4 w-4" />
              Ajustar existencia
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => openDeleteModal(row.original)}
              className="text-red-600"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ], []);

  const table = useReactTable({
    data: productos,
    columns,
    state: {
      sorting,
      columnFilters,
      globalFilter,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Calcular estadísticas
  const stats = {
    total: productos.length,
    stockBajo: productos.filter(p => (p.stockActual ?? p.inventarioActual?.cantidadActual ?? 0) <= p.stockMinimo).length,
    stockNormal: productos.filter(p => {
      const stock = p.stockActual ?? p.inventarioActual?.cantidadActual ?? 0;
      return stock > p.stockMinimo && stock <= p.stockMinimo * 3;
    }).length,
    stockAlto: productos.filter(p => (p.stockActual ?? p.inventarioActual?.cantidadActual ?? 0) > p.stockMinimo * 3).length,
    valorTotal: productos.reduce((acc, p) => acc + ((p.stockActual ?? p.inventarioActual?.cantidadActual ?? 0) * (Number(p.precioVenta) || 0)), 0),
  };

  return (
    <div>
      <PageHeader
        titulo="Productos"
        descripcion="Catálogo, precios, códigos de barras y existencias"
        acciones={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportarExcel} disabled={exportando} data-testid="exportar-excel">
              {exportando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Exportar a Excel
            </Button>
            <Button variant="outline" onClick={() => archivoRef.current?.click()} disabled={importando} data-testid="importar-excel">
              {importando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
              Importar desde Excel
            </Button>
            <input
              ref={archivoRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              data-testid="importar-archivo"
              onChange={elegirArchivo}
            />
            <Button onClick={openCreateModal}>
              <Plus className="mr-2 h-4 w-4" />
              Nuevo producto
            </Button>
          </div>
        }
      />

      <ImportarExcelDialog
        archivo={importacion?.archivo ?? ''}
        resultado={importacion?.resultado ?? null}
        guardando={importando}
        onConfirmar={confirmarImportacion}
        onCancelar={() => setImportacion(null)}
      />

      <FranjaCifras
        cifras={[
          { etiqueta: 'Productos', valor: stats.total },
          { etiqueta: 'Stock bajo', valor: stats.stockBajo, detalle: 'en el mínimo o por debajo', tono: stats.stockBajo > 0 ? 'peligro' : 'normal' },
          { etiqueta: 'Sin código de barras', valor: productos.filter((p) => !p.codigoBarras).length, detalle: 'asígnalo escaneando', tono: productos.some((p) => !p.codigoBarras) ? 'alerta' : 'normal' },
          { etiqueta: 'Valor del inventario', valor: formatCurrency(stats.valorTotal), detalle: 'a precio de compra' },
        ]}
      />

      <TablaDatos
        table={table}
        total={productos.length}
        unidad="productos"
        vacio="No se encontraron productos."
        barra={<Buscador valor={globalFilter ?? ''} onCambio={setGlobalFilter} placeholder="Buscar por nombre o código" />}
      />

      {/* Create/Edit Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg sm:text-xl">
              {editingProducto ? 'Editar Producto' : 'Nuevo Producto'}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {editingProducto
                ? 'Modifica los datos del producto'
                : 'Completa el formulario para crear un nuevo producto'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="nombre">Nombre *</Label>
                <Input id="nombre" {...register('nombre')} />
                {errors.nombre && (
                  <p className="text-sm text-red-500">{errors.nombre.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="codigoBarras">Código de barras</Label>
                <div className="relative">
                  <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary" />
                  <Input
                    id="codigoBarras"
                    autoComplete="off"
                    placeholder="Haz clic aquí y escanea el producto"
                    className="pl-10 font-mono"
                    {...register('codigoBarras')}
                    onKeyDown={(e) => {
                      // El lector manda Enter al final: no guardar el formulario todavía
                      if (e.key === 'Enter') e.preventDefault();
                    }}
                  />
                </div>
                {errors.codigoBarras && (
                  <p className="text-sm text-red-500">{errors.codigoBarras.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="descripcion">Descripción</Label>
                <Input id="descripcion" {...register('descripcion')} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="categoriaId">Categoría *</Label>
                <Select
                  value={watch('categoriaId')}
                  onValueChange={(value) => setValue('categoriaId', value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    {categorias.map((cat) => (
                      <SelectItem key={cat.id} value={String(cat.id)}>
                        {cat.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.categoriaId && (
                  <p className="text-sm text-red-500">{errors.categoriaId.message}</p>
                )}
              </div>

              <CamposVentaCompra valor={campos} onChange={setCampos} prefijo="producto-" />

              <div className="space-y-2">
                <Label htmlFor="stockMinimo">Stock mínimo *</Label>
                <Input
                  id="stockMinimo"
                  type="number"
                  className="w-40"
                  {...register('stockMinimo', { valueAsNumber: true })}
                />
                <p className="text-xs text-muted-foreground">
                  En {campos.porKilo ? nombreUnidad(campos.unidadPeso, true) : 'unidades'}: avisa cuando la existencia llegue a este número.
                </p>
                {errors.stockMinimo && (
                  <p className="text-sm text-red-500">{errors.stockMinimo.message}</p>
                )}
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="activo"
                  {...register('activo')}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="activo">Producto activo</Label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingProducto ? 'Guardar Cambios' : 'Crear Producto'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AjustarExistenciaDialog
        producto={ajustando}
        onCancelar={() => setAjustando(null)}
        onListo={(nueva) => {
          toast({ title: 'Existencia actualizada', description: `${ajustando?.nombre}: ahora hay ${nueva}`, variant: 'success' });
          setAjustando(null);
          fetchData();
        }}
      />

      {/* Delete Confirmation Modal */}
      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar Eliminación</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar el producto "{deletingProducto?.nombre}"?
              Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
