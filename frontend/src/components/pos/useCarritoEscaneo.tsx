import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';
import { Producto } from '@/lib/api';
import { useCarritosStore } from '@/store/carritos.store';
import { AccionCarrito, ProductoCaja, interpretarEntrada } from './cart';
import { resolverEntrada } from './resolverEntrada';
import { sugerirProductos } from './sugerencias';
import { aProductoCaja, ModoPrecio, useCatalogo } from './useCatalogo';
import { useEnfoqueEscaner } from './useEnfoqueEscaner';
import { CantidadDialog } from './CantidadDialog';
import { ElegirProductoDialog } from './ElegirProductoDialog';
import { CodigoDesconocidoDialog } from './CodigoDesconocidoDialog';
import { AjustarExistenciaDialog } from '@/components/inventario/AjustarExistenciaDialog';

/**
 * Todo lo que comparten la Caja y la Entrada de mercancía:
 * catálogo, carrito, campo de escaneo y diálogos (granel, varios, código nuevo, cantidad).
 */
export function useCarritoEscaneo(modo: ModoPrecio, opciones: { dialogoExternoAbierto?: boolean } = {}) {
  const { toast } = useToast();
  const { productos, catalogo, categorias, cargando, error, recargar, buscarCodigoRemoto } = useCatalogo(modo);
  const carrito = useCarritosStore((s) => s.carritos[modo]);
  const despachar = useCarritosStore((s) => s.despachar);
  const dispatch = useCallback((accion: AccionCarrito) => despachar(modo, accion), [despachar, modo]);

  // Al volver a la pantalla, los renglones guardados toman el stock y precio actuales
  // (en la entrada de mercancía se respeta el costo que se haya corregido a mano)
  useEffect(() => {
    if (!productos.length) return;
    dispatch({
      type: 'actualizarProductos',
      productos: productos.map((p) => aProductoCaja(p, modo)),
      conservarPrecio: modo === 'compra',
    });
  }, [productos, modo, dispatch]);
  const [entrada, setEntrada] = useState('');
  const [buscando, setBuscando] = useState(false);
  const sugerencias = useMemo(() => sugerirProductos(entrada, catalogo), [entrada, catalogo]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Diálogos
  const [granel, setGranel] = useState<ProductoCaja | null>(null);
  const [varios, setVarios] = useState<{ productos: ProductoCaja[]; busqueda: string; cantidad: number | null } | null>(null);
  const [desconocido, setDesconocido] = useState<{ codigo: string; cantidad: number | null } | null>(null);
  const [editando, setEditando] = useState<ProductoCaja | null>(null);
  const [corrigiendo, setCorrigiendo] = useState<ProductoCaja | null>(null);

  const hayDialogo = Boolean(granel || varios || desconocido || editando || corrigiendo || opciones.dialogoExternoAbierto);

  const agregarTexto = useCallback((t: string) => setEntrada((prev) => prev + t), []);
  useEnfoqueEscaner(inputRef, !hayDialogo, agregarTexto);

  const enfocar = () => setTimeout(() => inputRef.current?.focus(), 0);

  const agregar = useCallback(
    (producto: ProductoCaja, cantidad: number | null) => {
      if (!producto.activo) {
        toast({ title: 'Producto desactivado', description: `"${producto.nombre}" está dado de baja y no se puede usar.`, variant: 'destructive' });
        return;
      }
      if (cantidad === null) {
        if (producto.ventaGranel) {
          setGranel(producto);
          return;
        }
        cantidad = 1;
      }
      if (!producto.ventaGranel && !Number.isInteger(cantidad)) {
        toast({ title: 'Cantidad inválida', description: `"${producto.nombre}" se vende por unidad (sin decimales).`, variant: 'destructive' });
        return;
      }
      dispatch({ type: 'agregar', producto, cantidad });
    },
    [toast]
  );

  // elegido: el producto seleccionado en la lista al presionar Enter. Un código exacto le gana.
  const procesarEntrada = useCallback(
    async (texto: string, elegido?: ProductoCaja) => {
      if (!texto.trim() || buscando) return;
      if (elegido) {
        const { cantidad, texto: codigo } = interpretarEntrada(texto);
        if (!catalogo.some((p) => p.codigoBarras === codigo)) {
          agregar(elegido, cantidad);
          setEntrada('');
          return;
        }
      }
      setBuscando(true);
      try {
        const r = await resolverEntrada(texto, catalogo, buscarCodigoRemoto);
        switch (r.tipo) {
          case 'vacio':
            break;
          case 'producto':
            agregar(r.producto, r.cantidad);
            break;
          case 'varios':
            setVarios({ productos: r.productos, busqueda: texto.trim(), cantidad: r.cantidad });
            break;
          case 'desconocido':
            setDesconocido({ codigo: r.codigo, cantidad: r.cantidad });
            break;
          case 'noEncontrado':
            toast({ title: 'No encontrado', description: `Ningún producto coincide con "${r.texto}".`, variant: 'destructive' });
            break;
        }
      } finally {
        setEntrada('');
        setBuscando(false);
      }
    },
    [agregar, buscando, buscarCodigoRemoto, catalogo, toast]
  );

  // Clic en la lista: se agrega justo ese producto, con la cantidad del prefijo ("3*")
  const elegirSugerencia = (producto: ProductoCaja) => {
    agregar(producto, interpretarEntrada(entrada).cantidad);
    setEntrada('');
  };

  const editarCantidad = (productoId: number) => {
    const r = carrito.renglones.find((x) => x.producto.id === productoId);
    if (r) setEditando(r.producto);
  };

  const corregirExistencia = (productoId: number) => {
    const r = carrito.renglones.find((x) => x.producto.id === productoId);
    if (r) setCorrigiendo(r.producto);
  };

  const etiquetaPrecio = modo === 'venta' ? 'Precio' : 'Costo';

  const dialogos = (
    <>
      <AjustarExistenciaDialog
        producto={corrigiendo ? { id: corrigiendo.id, nombre: corrigiendo.nombre, stock: corrigiendo.stock, ventaGranel: corrigiendo.ventaGranel, unidadMedida: corrigiendo.unidadMedida } : null}
        onCancelar={() => {
          setCorrigiendo(null);
          enfocar();
        }}
        onListo={(nueva) => {
          toast({ title: 'Existencia actualizada', description: `${corrigiendo?.nombre}: ahora hay ${nueva}`, variant: 'success' });
          setCorrigiendo(null);
          // El catálogo recargado actualiza la existencia de los renglones de la venta
          recargar();
          enfocar();
        }}
      />
      <CantidadDialog
        producto={granel}
        etiquetaPrecio={etiquetaPrecio}
        onConfirmar={(cantidad) => {
          if (granel) dispatch({ type: 'agregar', producto: granel, cantidad });
          setGranel(null);
          enfocar();
        }}
        onCancelar={() => {
          setGranel(null);
          enfocar();
        }}
      />
      <CantidadDialog
        producto={editando}
        etiquetaPrecio={etiquetaPrecio}
        valorInicial={editando ? carrito.renglones.find((x) => x.producto.id === editando.id)?.cantidad : null}
        onConfirmar={(cantidad) => {
          if (editando) dispatch({ type: 'fijarCantidad', productoId: editando.id, cantidad });
          setEditando(null);
          enfocar();
        }}
        onCancelar={() => {
          setEditando(null);
          enfocar();
        }}
      />
      <ElegirProductoDialog
        productos={varios?.productos ?? null}
        busqueda={varios?.busqueda ?? ''}
        onElegir={(p) => {
          const cantidad = varios?.cantidad ?? null;
          setVarios(null);
          agregar(p, cantidad);
          enfocar();
        }}
        onCancelar={() => {
          setVarios(null);
          enfocar();
        }}
      />
      <CodigoDesconocidoDialog
        key={desconocido?.codigo ?? 'ninguno'}
        codigo={desconocido?.codigo ?? null}
        productos={productos}
        categorias={categorias}
        onListo={(producto: Producto) => {
          const cantidad = desconocido?.cantidad ?? null;
          setDesconocido(null);
          toast({ title: 'Código registrado', description: `${producto.codigoBarras} → ${producto.nombre}`, variant: 'success' });
          recargar();
          agregar(aProductoCaja(producto, modo), cantidad);
          enfocar();
        }}
        onCancelar={() => {
          setDesconocido(null);
          enfocar();
        }}
      />
    </>
  );

  return {
    carrito,
    dispatch,
    entrada,
    setEntrada,
    procesarEntrada,
    sugerencias,
    elegirSugerencia,
    buscando,
    inputRef,
    hayDialogo,
    editarCantidad,
    corregirExistencia,
    dialogos,
    cargando,
    error,
    recargar,
    enfocar,
  };
}
