import { useEffect, useState, useMemo } from 'react';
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
} from '@tanstack/react-table';
import { distribuidoresApi } from '@/lib/api';
import { Distribuidor } from '@/lib/api';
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
  Trash2,
  Loader2,
  Truck,
  ArrowUpDown,
  Phone,
  Mail,
  Building2,
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { PageHeader } from '@/components/layout/PageHeader';
import { TablaDatos, Buscador } from '@/components/layout/TablaDatos';


const distribuidorSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido').max(100, 'Máximo 100 caracteres'),
  contacto: z.string().max(100, 'Máximo 100 caracteres').optional(),
  telefono: z.string().max(20, 'Máximo 20 caracteres').optional(),
  email: z.string().email('Email inválido').optional().or(z.literal('')),
  direccion: z.string().max(255, 'Máximo 255 caracteres').optional(),
  notas: z.string().max(500, 'Máximo 500 caracteres').optional(),
  activo: z.boolean(),
});

type DistribuidorFormData = z.infer<typeof distribuidorSchema>;

export default function Distribuidores() {
  const [distribuidores, setDistribuidores] = useState<Distribuidor[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingDistribuidor, setEditingDistribuidor] = useState<Distribuidor | null>(null);
  const [deletingDistribuidor, setDeletingDistribuidor] = useState<Distribuidor | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DistribuidorFormData>({
    resolver: zodResolver(distribuidorSchema),
    defaultValues: {
      activo: true,
    },
  });

  const fetchData = async () => {
    try {
      const response = await distribuidoresApi.getAll();
      setDistribuidores(response.data.data || []);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'No se pudieron cargar los proveedores',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openCreateModal = () => {
    setEditingDistribuidor(null);
    reset({
      nombre: '',
      contacto: '',
      telefono: '',
      email: '',
      direccion: '',
      notas: '',
      activo: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (distribuidor: Distribuidor) => {
    setEditingDistribuidor(distribuidor);
    reset({
      nombre: distribuidor.nombre,
      contacto: distribuidor.contacto || '',
      telefono: distribuidor.telefono || '',
      email: distribuidor.email || '',
      direccion: distribuidor.direccion || '',
      notas: '',
      activo: distribuidor.activo,
    });
    setIsModalOpen(true);
  };

  const openDeleteModal = (distribuidor: Distribuidor) => {
    setDeletingDistribuidor(distribuidor);
    setIsDeleteModalOpen(true);
  };

  const onSubmit = async (data: DistribuidorFormData) => {
    try {
      // Clean empty strings
      const cleanData = {
        ...data,
        email: data.email || undefined,
        contacto: data.contacto || undefined,
        telefono: data.telefono || undefined,
        direccion: data.direccion || undefined,
        notas: data.notas || undefined,
      };

      if (editingDistribuidor) {
        await distribuidoresApi.update(editingDistribuidor.id, cleanData);
        toast({
          title: 'Éxito',
          description: 'Proveedor actualizado correctamente',
        });
      } else {
        await distribuidoresApi.create(cleanData);
        toast({
          title: 'Éxito',
          description: 'Proveedor creado correctamente',
        });
      }
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.response?.data?.error || 'Error al guardar el proveedor',
        variant: 'destructive',
      });
    }
  };

  const handleDelete = async () => {
    if (!deletingDistribuidor) return;
    try {
      await distribuidoresApi.delete(deletingDistribuidor.id);
      toast({
        title: 'Éxito',
        description: 'Proveedor eliminado correctamente',
      });
      setIsDeleteModalOpen(false);
      setDeletingDistribuidor(null);
      fetchData();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.response?.data?.error || 'Error al eliminar el proveedor',
        variant: 'destructive',
      });
    }
  };

  const columns = useMemo<ColumnDef<Distribuidor>[]>(() => [
    {
      accessorKey: 'nombre',
      header: ({ column }) => (
        <button type="button" className="-ml-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-foreground" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>Nombre<ArrowUpDown className="h-3 w-3" /></button>
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Truck className="h-4 w-4 text-primary" />
          </div>
          <span className="font-medium">{row.getValue('nombre')}</span>
        </div>
      ),
    },
    {
      accessorKey: 'contacto',
      header: 'Contacto',
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-muted-foreground" />
          <span>{row.getValue('contacto') || '-'}</span>
        </div>
      ),
    },
    {
      accessorKey: 'telefono',
      header: 'Teléfono',
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-muted-foreground" />
          <span>{row.getValue('telefono') || '-'}</span>
        </div>
      ),
    },
    {
      accessorKey: 'email',
      header: 'Email',
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm">{row.getValue('email') || '-'}</span>
        </div>
      ),
    },
    {
      accessorKey: '_count',
      header: 'Productos',
      cell: ({ row }) => {
        const count = (row.original as any)._count?.productos || 0;
        return (
          <Badge variant="secondary">
            {count} producto{count !== 1 ? 's' : ''}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'activo',
      header: 'Estado',
      cell: ({ row }) => (
        <Badge variant={row.getValue('activo') ? 'default' : 'secondary'}>
          {row.getValue('activo') ? 'Activo' : 'Inactivo'}
        </Badge>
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
    data: distribuidores,
    columns,
    state: {
      sorting,
      globalFilter,
    },
    onSortingChange: setSorting,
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

  return (
    <div>
      <PageHeader
        titulo="Proveedores"
        descripcion="Distribuidores a quienes se les compra mercancía"
        acciones={
          <Button onClick={openCreateModal}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo proveedor
          </Button>
        }
      />

      <TablaDatos
        table={table}
        total={distribuidores.length}
        unidad="proveedores"
        vacio="No se encontraron proveedores."
        barra={<Buscador valor={globalFilter ?? ''} onCambio={setGlobalFilter} placeholder="Buscar proveedores..." />}
      />

      {/* Create/Edit Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-[95vw] sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg">
              {editingDistribuidor ? 'Editar Proveedor' : 'Nuevo Proveedor'}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {editingDistribuidor
                ? 'Modifica los datos del distribuidor'
                : 'Completa el formulario para crear un nuevo distribuidor'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="grid gap-3 sm:gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="nombre" className="text-sm">Nombre *</Label>
                <Input id="nombre" {...register('nombre')} className="text-sm" />
                {errors.nombre && (
                  <p className="text-xs sm:text-sm text-red-500">{errors.nombre.message}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="space-y-2">
                  <Label htmlFor="contacto" className="text-sm">Persona de Contacto</Label>
                  <Input id="contacto" {...register('contacto')} className="text-sm" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="telefono" className="text-sm">Teléfono</Label>
                  <Input id="telefono" {...register('telefono')} className="text-sm" />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm">Email</Label>
                <Input id="email" type="email" {...register('email')} className="text-sm" />
                {errors.email && (
                  <p className="text-xs sm:text-sm text-red-500">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="direccion" className="text-sm">Dirección</Label>
                <Input id="direccion" {...register('direccion')} className="text-sm" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="notas" className="text-sm">Notas</Label>
                <Input id="notas" {...register('notas')} className="text-sm" />
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="activo"
                  {...register('activo')}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="activo" className="text-sm">Proveedor activo</Label>
              </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)} className="w-full sm:w-auto">
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingDistribuidor ? 'Guardar Cambios' : 'Crear Proveedor'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg">Confirmar Eliminación</DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              ¿Estás seguro de que deseas eliminar el proveedor "{deletingDistribuidor?.nombre}"?
              Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setIsDeleteModalOpen(false)} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} className="w-full sm:w-auto">
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
