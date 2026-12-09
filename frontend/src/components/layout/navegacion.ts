import {
  LayoutDashboard,
  Package,
  ArrowRightLeft,
  Tags,
  Truck,
  MessageCircle,
  ShoppingCart,
  PackagePlus,
  Receipt,
  Settings,
  HelpCircle,
  LucideIcon,
} from 'lucide-react';
import { esEscritorio } from '@/lib/desktop';

export interface ItemMenu {
  titulo: string;
  icono: LucideIcon;
  ruta: string;
}

export interface GrupoMenu {
  titulo: string;
  items: ItemMenu[];
}

// Menú agrupado por tarea: primero lo que se usa en el mostrador todo el día
export const gruposMenu: GrupoMenu[] = [
  {
    titulo: 'Mostrador',
    items: [
      { titulo: 'Caja', icono: ShoppingCart, ruta: '/caja' },
      { titulo: 'Entrada de mercancía', icono: PackagePlus, ruta: '/entrada-mercancia' },
      { titulo: 'Ventas', icono: Receipt, ruta: '/ventas' },
    ],
  },
  {
    titulo: 'Inventario',
    items: [
      { titulo: 'Productos', icono: Package, ruta: '/productos' },
      { titulo: 'Movimientos', icono: ArrowRightLeft, ruta: '/movimientos' },
      { titulo: 'Categorías', icono: Tags, ruta: '/categorias' },
      { titulo: 'Proveedores', icono: Truck, ruta: '/distribuidores' },
    ],
  },
  {
    titulo: 'Resumen',
    items: [
      { titulo: 'Panel principal', icono: LayoutDashboard, ruta: '/dashboard' },
      // El bot de WhatsApp necesita un servidor en internet: no existe en la app de escritorio
      ...(esEscritorio() ? [] : [{ titulo: 'WhatsApp Bot', icono: MessageCircle, ruta: '/whatsapp-numeros' }]),
    ],
  },
];

export const itemConfiguracion: ItemMenu = { titulo: 'Configuración', icono: Settings, ruta: '/configuracion' };

// Manual de uso con videos
export const itemAyuda: ItemMenu = { titulo: 'Ayuda', icono: HelpCircle, ruta: '/ayuda' };

// Nombre de la sección actual para la barra superior
export function grupoDeRuta(ruta: string): string {
  if (ruta.startsWith('/configuracion')) return 'Ajustes';
  if (ruta.startsWith('/ayuda')) return 'Ayuda';
  if (ruta.startsWith('/inventario')) return 'Inventario';
  return gruposMenu.find((g) => g.items.some((i) => ruta.startsWith(i.ruta)))?.titulo ?? '';
}
