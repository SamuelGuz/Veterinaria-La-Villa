import { useCallback, useEffect, useState } from 'react';
import { productosApi, categoriasApi, Producto, Categoria } from '@/lib/api';
import { ProductoCaja } from './cart';

export type ModoPrecio = 'venta' | 'compra';

export function aProductoCaja(p: Producto, modo: ModoPrecio): ProductoCaja {
  return {
    id: Number(p.id),
    nombre: p.nombre,
    codigoBarras: p.codigoBarras ?? null,
    precio: Number(modo === 'venta' ? p.precioVenta : p.precioCompra) || 0,
    ventaGranel: Boolean(p.ventaGranel),
    unidadMedida: p.unidadMedida,
    stock: Number(p.stockActual ?? p.inventarioActual?.cantidadActual ?? 0),
    activo: p.activo,
  };
}

// Catálogo completo en memoria para que cada escaneo sea instantáneo
export function useCatalogo(modo: ModoPrecio) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        productosApi.getAll({ activo: true, limit: 10000 }),
        categoriasApi.getAll(),
      ]);
      setProductos(prodRes.data.data || []);
      setCategorias(catRes.data.data || []);
      setError(null);
    } catch {
      setError('No se pudo cargar el catálogo de productos');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  const catalogo = productos.map((p) => aProductoCaja(p, modo));

  const buscarCodigoRemoto = useCallback(
    async (codigo: string): Promise<ProductoCaja | null> => {
      try {
        const res = await productosApi.getByCodigo(codigo);
        return res.data.data ? aProductoCaja(res.data.data, modo) : null;
      } catch {
        return null;
      }
    },
    [modo]
  );

  return { productos, catalogo, categorias, cargando, error, recargar, buscarCodigoRemoto };
}
