import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  ColumnDef,
  SortingState,
} from '@tanstack/react-table';
import { movimientosApi, productosApi, distribuidoresApi, categoriasApi, mensajeError } from '@/lib/api';
import { MovimientoInventario, Producto, Distribuidor } from '@/lib/api';
import { formatCurrency, formatDate, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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
  Plus,
  Loader2,
  ArrowUpDown,
  ArrowUpRight,
  ArrowDownRight,
  ArrowLeftRight,
  RefreshCw,
  X,
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { TablaDatos, Buscador, Derecha } from '@/components/layout/TablaDatos';
import { filtrarMovimientos } from '@/components/movimientos/filtro';


type TipoMovimiento = 'COMPRA' | 'VENTA' | 'AJUSTE';

const movimientoSchema = z.object({
  productoId: z.string().optional(),
  nuevoProducto: z.string().optional(),
  categoriaId: z.string().optional(),
  precioVenta: z.number().min(0, 'El precio de venta debe ser mayor o igual a 0').optional(),
  tipoMovimiento: z.enum(['COMPRA', 'VENTA', 'AJUSTE']),
  // Decimales solo para productos a granel (el servidor lo valida)
  cantidad: z.number().positive('La cantidad debe ser mayor a 0'),
  precioUnitario: z.number().min(0, 'El precio debe ser mayor o igual a 0'),
  distribuidorId: z.string().optional(),
}).refine((data) => data.productoId || data.nuevoProducto, {
  message: 'Debes seleccionar un producto o ingresar uno nuevo',
  path: ['productoId'],
});

type MovimientoFormData = z.infer<typeof movimientoSchema>;

const tipoMovimientoConfig: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  COMPRA: { label: 'Compra', icon: ArrowUpRight, color: 'text-green-600', bg: 'bg-green-100' },
  VENTA: { label: 'Venta', icon: ArrowDownRight, color: 'text-red-600', bg: 'bg-red-100' },
  AJUSTE: { label: 'Ajuste', icon: RefreshCw, color: 'text-blue-600', bg: 'bg-blue-100' },
  ENTRADA: { label: 'Entrada', icon: ArrowUpRight, color: 'text-green-600', bg: 'bg-green-100' },
  SALIDA: { label: 'Salida', icon: ArrowDownRight, color: 'text-red-600', bg: 'bg-red-100' },
  DEVOLUCION: { label: 'Devolución', icon: ArrowLeftRight, color: 'text-orange-600', bg: 'bg-orange-100' },
};

export default function Movimientos() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [movimientos, setMovimientos] = useState<MovimientoInventario[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [distribuidores, setDistribuidores] = useState<Distribuidor[]>([]);
  const [categorias, setCategorias] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modoCrearProducto, setModoCrearProducto] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'fecha', desc: true }]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [productoSearch, setProductoSearch] = useState('');
  const [tipoFilter, setTipoFilter] = useState<TipoMovimiento | 'all'>('all');
  const [dateFilter, setDateFilter] = useState({ from: '', to: '' });
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<MovimientoFormData>({
    resolver: zodResolver(movimientoSchema),
    defaultValues: {
      tipoMovimiento: 'COMPRA',
      cantidad: 1,
      precioUnitario: 0,
    },
  });

  const selectedProductoId = watch('productoId');
  const selectedTipoMovimiento = watch('tipoMovimiento');

  useEffect(() => {
    if (selectedProductoId) {
      const producto = productos.find((p) => String(p.id) === selectedProductoId);
      if (producto) {
        if (selectedTipoMovimiento === 'COMPRA') {
          setValue('precioUnitario', Number(producto.precioCompra) || 0);
        } else if (selectedTipoMovimiento === 'VENTA') {
          setValue('precioUnitario', Number(producto.precioVenta) || 0);
        } else {
          setValue('precioUnitario', Number(producto.precioVenta));
        }
      }
    }
  }, [selectedProductoId, selectedTipoMovimiento, productos, setValue]);

  const fetchData = async () => {
    try {
      const [movimientosRes, productosRes, distribuidoresRes, categoriasRes] = await Promise.all([
        movimientosApi.getAll({ limit: 500, orderBy: 'fecha', order: 'desc' }),
        productosApi.getAll({ activo: true, limit: 1000 }),
        distribuidoresApi.getAll(),
        categoriasApi.getAll(),
      ]);
      // Ordenar movimientos por fecha descendente (más recientes primero)
      const movimientosData = movimientosRes.data.data || [];
      const movimientosOrdenados = [...movimientosData].sort((a, b) => {
        return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
      });
      setMovimientos(movimientosOrdenados);
      setProductos(productosRes.data.data || []);
      setDistribuidores(distribuidoresRes.data.data || []);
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

  // Detectar parámetro de URL para abrir modal automáticamente
  useEffect(() => {
    const action = searchParams.get('action');
    if (action && productos.length > 0) {
      const tipoMap: Record<string, TipoMovimiento> = {
        'compra': 'COMPRA',
        'venta': 'VENTA',
        'ajuste': 'AJUSTE'
      };
      const tipo = tipoMap[action.toLowerCase()];
      if (tipo) {
        reset({
          productoId: '',
          tipoMovimiento: tipo,
          cantidad: 1,
          precioUnitario: 0,
          distribuidorId: '',
        });
        setProductoSearch('');
        setIsModalOpen(true);
        // Limpiar el parámetro de URL
        setSearchParams({});
      }
    }
  }, [searchParams, productos]);

  // Filtrar productos por búsqueda
  const productosFiltrados = useMemo(() => {
    if (!productoSearch) return productos;
    const search = productoSearch.toLowerCase();
    return productos.filter(p => 
      p.nombre.toLowerCase().includes(search) || 
      p.codigoBarras?.toLowerCase().includes(search)
    );
  }, [productos, productoSearch]);

  useEffect(() => {
    fetchData();
  }, []);

  // El buscador busca por producto, código, usuario, factura y motivo (la tabla sola no mira dentro del producto)
  const filteredMovimientos = useMemo(
    () => filtrarMovimientos(movimientos, { tipo: tipoFilter, desde: dateFilter.from, hasta: dateFilter.to, texto: globalFilter }),
    [movimientos, tipoFilter, dateFilter, globalFilter]
  );

  const openCreateModal = () => {
    reset({
      productoId: '',
      nuevoProducto: '',
      categoriaId: '',
      precioVenta: 0,
      tipoMovimiento: 'COMPRA',
      cantidad: 1,
      precioUnitario: 0,
      distribuidorId: '',
    });
    setProductoSearch('');
    setModoCrearProducto(false);
    setIsModalOpen(true);
  };

  const onSubmit = async (data: MovimientoFormData) => {
    try {
      let productoId = data.productoId ? parseInt(data.productoId) : null;

      // Si no hay productoId pero hay nuevoProducto, crear el producto primero
      if (!productoId && data.nuevoProducto) {
        const categoriaId = data.categoriaId ? parseInt(data.categoriaId) : categorias[0]?.id;
        
        if (!categoriaId) {
          toast({
            title: 'Error',
            description: 'Debes seleccionar una categoría para el nuevo producto',
            variant: 'destructive',
          });
          return;
        }

        const nuevoProductoData = {
          nombre: data.nuevoProducto.trim(),
          categoriaId: categoriaId,
          stockMinimo: 5,
          precioCompra: data.tipoMovimiento === 'COMPRA' ? data.precioUnitario : 0,
          precioVenta: data.precioVenta || 0,
          activo: true,
        };

        const productoRes = await productosApi.create(nuevoProductoData);
        productoId = productoRes.data.data?.id ? parseInt(productoRes.data.data.id) : null;

        toast({
          title: 'Producto creado',
          description: `El producto "${data.nuevoProducto}" fue creado exitosamente`,
        });
      }

      if (!productoId) {
        toast({
          title: 'Error',
          description: 'Debes seleccionar o crear un producto',
          variant: 'destructive',
        });
        return;
      }

      await movimientosApi.create({
        productoId: productoId,
        tipoMovimiento: data.tipoMovimiento as 'COMPRA' | 'VENTA' | 'AJUSTE',
        cantidad: data.cantidad,
        precioUnitario: data.precioUnitario,
        distribuidorId: data.distribuidorId ? parseInt(data.distribuidorId) : null,
        factura: null,
      });
      
      toast({
        title: 'Éxito',
        description: `${data.tipoMovimiento === 'COMPRA' ? 'Compra' : data.tipoMovimiento === 'VENTA' ? 'Venta' : 'Ajuste'} registrada correctamente`,
      });
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: mensajeError(error, 'Error al registrar el movimiento'),
        variant: 'destructive',
      });
    }
  };

  const clearFilters = () => {
    setTipoFilter('all');
    setDateFilter({ from: '', to: '' });
    setGlobalFilter('');
  };

  const hasActiveFilters = tipoFilter !== 'all' || dateFilter.from || dateFilter.to;

  const columns = useMemo<ColumnDef<MovimientoInventario>[]>(() => [
    {
      accessorKey: 'fecha',
      header: ({ column }) => (
        <button type="button" className="-ml-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-foreground" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>Fecha<ArrowUpDown className="h-3 w-3" /></button>
      ),
      cell: ({ row }) => {
        const fecha = row.getValue('fecha') as string;
        return formatDate(fecha, true);
      },
      sortingFn: (rowA, rowB) => {
        const dateA = new Date(rowA.original.fecha).getTime();
        const dateB = new Date(rowB.original.fecha).getTime();
        return dateA - dateB;
      },
    },
    {
      accessorKey: 'tipoMovimiento',
      header: 'Tipo',
      cell: ({ row }) => {
        const tipo = row.getValue('tipoMovimiento') as string;
        const config = tipoMovimientoConfig[tipo] || tipoMovimientoConfig['AJUSTE'];
        const Icon = config.icon;
        return (
          <div className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium', config.bg, config.color)}>
            <Icon className="h-3 w-3" />
            {config.label}
          </div>
        );
      },
    },
    {
      accessorKey: 'producto',
      header: 'Producto',
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.producto?.nombre}</p>
          <p className="text-xs text-muted-foreground font-mono">
            {row.original.producto?.codigoBarras}
          </p>
          {/* Los ajustes guardan el motivo y la existencia anterior: "Conteo físico (3 → 5)" */}
          {row.original.tipoMovimiento === 'AJUSTE' && row.original.notas && (
            <p className="text-xs text-muted-foreground" data-testid={`notas-${row.original.id}`}>{row.original.notas}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'cantidad',
      header: ({ column }) => (
        <button type="button" className="-ml-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-foreground" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>Cantidad<ArrowUpDown className="h-3 w-3" /></button>
      ),
      cell: ({ row }) => {
        const tipo = row.original.tipoMovimiento;
        const cantidad = row.getValue('cantidad') as number;
        // Las ventas restan; un ajuste resta cuando su cantidad es negativa
        const isNegative = tipo === 'VENTA' || cantidad < 0;
        return (
          <span className={cn('font-medium tabular-nums', isNegative ? 'text-red-700' : 'text-primary-strong')}>
            {isNegative ? '−' : '+'}{Math.abs(cantidad).toLocaleString('es-CO', { maximumFractionDigits: 3 })}
          </span>
        );
      },
    },
    {
      accessorKey: 'precioUnitario',
      header: () => <Derecha>Precio unit.</Derecha>,
      cell: ({ row }) => <Derecha>{formatCurrency(Number(row.getValue('precioUnitario')))}</Derecha>,
    },
    {
      accessorKey: 'total',
      header: () => <Derecha>Total</Derecha>,
      cell: ({ row }) => <Derecha><span className="font-medium">{formatCurrency(Number(row.getValue('total')))}</span></Derecha>,
    },
    {
      accessorKey: 'usuario',
      header: 'Usuario',
      cell: ({ row }) => row.original.usuario?.nombre || '-',
    },
  ], []);

  const table = useReactTable({
    data: filteredMovimientos,
    columns,
    state: {
      sorting,
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    initialState: {
      pagination: {
        pageSize: 15,
      },
      sorting: [{ id: 'fecha', desc: true }],
    },
  });

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        titulo="Movimientos"
        descripcion="Historial de compras, ventas y ajustes de inventario"
        acciones={
          <Button onClick={openCreateModal}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo movimiento
          </Button>
        }
      />

      <TablaDatos
        table={table}
        total={filteredMovimientos.length}
        unidad="movimientos"
        vacio="No se encontraron movimientos."
        barra={
          <>
            <Buscador valor={globalFilter ?? ''} onCambio={setGlobalFilter} placeholder="Buscar producto o usuario..." />
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <Select value={tipoFilter} onValueChange={(value) => setTipoFilter(value as TipoMovimiento | 'all')}>
                <SelectTrigger className="h-9 w-40 text-sm" aria-label="Tipo de movimiento">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los tipos</SelectItem>
                  <SelectItem value="COMPRA">Compras</SelectItem>
                  <SelectItem value="VENTA">Ventas</SelectItem>
                  <SelectItem value="AJUSTE">Ajustes</SelectItem>
                </SelectContent>
              </Select>
              <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
                Desde
                <Input type="date" value={dateFilter.from} onChange={(e) => setDateFilter((prev) => ({ ...prev, from: e.target.value }))} className="h-9 w-40 text-sm" />
              </label>
              <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
                Hasta
                <Input type="date" value={dateFilter.to} onChange={(e) => setDateFilter((prev) => ({ ...prev, to: e.target.value }))} className="h-9 w-40 text-sm" />
              </label>
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="mr-1 h-3.5 w-3.5" />
                  Limpiar
                </Button>
              )}
            </div>
          </>
        }
      />

      {/* Create Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-[95vw] sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg sm:text-xl">Nuevo Movimiento</DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              Registra una compra, venta o ajuste de inventario
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="tipoMovimiento">Tipo de Movimiento *</Label>
                <Select
                  value={watch('tipoMovimiento')}
                  onValueChange={(value) => setValue('tipoMovimiento', value as TipoMovimiento)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="COMPRA">
                      <div className="flex items-center gap-2">
                        <ArrowUpRight className="h-4 w-4 text-green-600" />
                        Compra (Entrada)
                      </div>
                    </SelectItem>
                    <SelectItem value="VENTA">
                      <div className="flex items-center gap-2">
                        <ArrowDownRight className="h-4 w-4 text-red-600" />
                        Venta (Salida)
                      </div>
                    </SelectItem>
                    <SelectItem value="AJUSTE">
                      <div className="flex items-center gap-2">
                        <RefreshCw className="h-4 w-4 text-blue-600" />
                        Ajuste
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Producto *</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setModoCrearProducto(!modoCrearProducto);
                      setValue('productoId', '');
                      setValue('nuevoProducto', '');
                    }}
                    className="h-7 text-xs"
                  >
                    {modoCrearProducto ? 'Seleccionar existente' : '+ Crear nuevo'}
                  </Button>
                </div>

                {!modoCrearProducto ? (
                  <div className="space-y-2">
                    <Input
                      placeholder="Buscar producto..."
                      value={productoSearch}
                      onChange={(e) => setProductoSearch(e.target.value)}
                      className="mb-2"
                    />
                    <Select
                      value={watch('productoId')}
                      onValueChange={(value) => setValue('productoId', value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar producto" />
                      </SelectTrigger>
                      <SelectContent className="max-h-[300px]">
                        {productosFiltrados.length > 0 ? (
                          productosFiltrados.map((producto) => (
                            <SelectItem key={producto.id} value={String(producto.id)}>
                              <div className="flex items-center justify-between gap-4 w-full">
                                <span className="flex-1">{producto.nombre}</span>
                                <Badge variant={
                                  (producto.stockActual || producto.inventarioActual?.cantidadActual || 0) === 0 
                                    ? 'destructive' 
                                    : 'secondary'
                                } className="text-xs">
                                  Stock: {producto.stockActual || producto.inventarioActual?.cantidadActual || 0}
                                </Badge>
                              </div>
                            </SelectItem>
                          ))
                        ) : (
                          <div className="p-2 text-sm text-muted-foreground text-center">
                            No se encontraron productos
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Input
                      placeholder="Nombre del nuevo producto"
                      {...register('nuevoProducto')}
                      className="mb-2"
                    />
                    <Select
                      value={watch('categoriaId')}
                      onValueChange={(value) => setValue('categoriaId', value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar categoría" />
                      </SelectTrigger>
                      <SelectContent>
                        {categorias.map((categoria) => (
                          <SelectItem key={categoria.id} value={String(categoria.id)}>
                            {categoria.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Precio de venta"
                      {...register('precioVenta', { valueAsNumber: true })}
                    />
                  </div>
                )}
                
                {errors.productoId && (
                  <p className="text-sm text-red-500">{errors.productoId.message}</p>
                )}
              </div>

              {selectedProductoId && (
                <div className="rounded-lg bg-muted/50 p-3 space-y-1">
                  {(() => {
                    const producto = productos.find(p => String(p.id) === selectedProductoId);
                    if (!producto) return null;
                    const stock = producto.stockActual || producto.inventarioActual?.cantidadActual || 0;
                    return (
                      <>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Stock actual:</span>
                          <Badge variant={stock === 0 ? 'destructive' : stock <= (producto.stockMinimo || 5) ? 'secondary' : 'default'}>
                            {stock} unidades
                          </Badge>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Precio compra:</span>
                          <span className="font-medium">{formatCurrency(Number(producto.precioCompra) || 0)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Precio venta:</span>
                          <span className="font-medium">{formatCurrency(Number(producto.precioVenta) || 0)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cantidad">Cantidad *</Label>
                  <Input
                    id="cantidad"
                    type="number"
                    min="0"
                    step="any"
                    {...register('cantidad', { valueAsNumber: true })}
                  />
                  {errors.cantidad && (
                    <p className="text-sm text-red-500">{errors.cantidad.message}</p>
                  )}
                </div>
                {(selectedTipoMovimiento === 'COMPRA' || selectedTipoMovimiento === 'VENTA') && (
                  <div className="space-y-2">
                    <Label htmlFor="precioUnitario">
                      Precio {selectedTipoMovimiento === 'COMPRA' ? 'de Compra' : 'de Venta'} *
                    </Label>
                    <Input
                      id="precioUnitario"
                      type="number"
                      step="0.01"
                      min="0"
                      {...register('precioUnitario', { valueAsNumber: true })}
                    />
                    {errors.precioUnitario && (
                      <p className="text-sm text-red-500">{errors.precioUnitario.message}</p>
                    )}
                  </div>
                )}
              </div>

              {selectedTipoMovimiento === 'COMPRA' && (
                <div className="space-y-2">
                  <Label htmlFor="distribuidorId">Distribuidor</Label>
                  <Select
                    value={watch('distribuidorId') || ''}
                    onValueChange={(value) => setValue('distribuidorId', value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar distribuidor (opcional)" />
                    </SelectTrigger>
                    <SelectContent>
                      {distribuidores.map((dist) => (
                        <SelectItem key={dist.id} value={String(dist.id)}>
                          {dist.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Registrar Movimiento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
