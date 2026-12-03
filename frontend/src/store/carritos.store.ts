import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { AccionCarrito, Carrito, carritoReducer, carritoVacio } from '@/components/pos/cart';

export type ModoCarrito = 'venta' | 'compra';

interface CarritosState {
  carritos: Record<ModoCarrito, Carrito>;
  despachar: (modo: ModoCarrito, accion: AccionCarrito) => void;
}

// El carrito de la caja y el de la entrada de mercancía sobreviven a cambiar de pantalla
// (y a una recarga de la ventana) mientras la app esté abierta.
export const useCarritosStore = create<CarritosState>()(
  persist(
    (set) => ({
      carritos: { venta: carritoVacio, compra: carritoVacio },
      despachar: (modo, accion) =>
        set((s) => ({ carritos: { ...s.carritos, [modo]: carritoReducer(s.carritos[modo], accion) } })),
    }),
    {
      name: 'vlv-carritos',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({ carritos: s.carritos }),
    }
  )
);
