import { ReactNode } from 'react';
import { flexRender, Table as TablaTanstack } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

// Campo de búsqueda para la barra de herramientas de una tabla
export function Buscador({ valor, onCambio, placeholder }: { valor: string; onCambio: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-80">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-md border border-input bg-white pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
    </div>
  );
}

/**
 * Tabla en una sola superficie: barra (búsqueda/filtros) arriba, filas y paginación abajo.
 * Sin tarjetas dentro de tarjetas.
 */
export function TablaDatos<T>({
  table,
  total,
  unidad,
  vacio,
  barra,
}: {
  table: TablaTanstack<T>;
  total: number;
  unidad: string;
  vacio: string;
  barra?: ReactNode;
}) {
  const filas = table.getRowModel().rows;
  const columnas = table.getAllLeafColumns().length;
  return (
    <div className="overflow-hidden rounded-lg border bg-white">
      {barra && <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center">{barra}</div>}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((grupo) => (
              <TableRow key={grupo.id} className="hover:bg-transparent">
                {grupo.headers.map((h) => (
                  <TableHead key={h.id} className="whitespace-nowrap">
                    {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {filas.length ? (
              filas.map((fila) => (
                <TableRow key={fila.id}>
                  {fila.getVisibleCells().map((celda) => (
                    <TableCell key={celda.id}>{flexRender(celda.column.columnDef.cell, celda.getContext())}</TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columnas} className="h-28 text-center text-muted-foreground">
                  {vacio}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-between border-t px-4 py-2 text-sm text-muted-foreground">
        <span className="tabular-nums">
          {filas.length} de {total} {unidad}
        </span>
        {table.getPageCount() > 1 && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 w-8 p-0" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Página anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="tabular-nums">
              {table.getState().pagination.pageIndex + 1} / {table.getPageCount()}
            </span>
            <Button variant="outline" size="sm" className="h-8 w-8 p-0" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Página siguiente">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// Encabezados y celdas numéricas alineadas a la derecha (cifras comparables)
export const Derecha = ({ children }: { children: ReactNode }) => <div className="text-right tabular-nums">{children}</div>;
