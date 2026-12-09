import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore, useUIStore } from '@/store';
import LogoImg from '../../../utils/Logo.png';
import { gruposMenu, itemAyuda, itemConfiguracion, ItemMenu } from './navegacion';

function EnlaceMenu({ item, activo, abierto }: { item: ItemMenu; activo: boolean; abierto: boolean }) {
  const Icono = item.icono;
  return (
    <Link
      to={item.ruta}
      title={abierto ? undefined : item.titulo}
      aria-current={activo ? 'page' : undefined}
      className={cn(
        'relative flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors',
        activo
          ? 'bg-accent font-semibold text-primary-strong before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-primary'
          : 'text-foreground/75 hover:bg-muted hover:text-foreground',
        !abierto && 'justify-center px-0'
      )}
    >
      <Icono className="h-[18px] w-[18px] shrink-0" strokeWidth={activo ? 2.2 : 1.8} />
      {abierto && <span className="truncate">{item.titulo}</span>}
    </Link>
  );
}

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { sidebarOpen, toggleSidebar, mobileMenuOpen, setMobileMenuOpen } = useUIStore();
  const { user, logout } = useAuthStore();
  const abierto = sidebarOpen || mobileMenuOpen;

  // Cerrar el menú móvil al cambiar de pantalla
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, setMobileMenuOpen]);

  const activo = (ruta: string) => location.pathname === ruta || location.pathname.startsWith(`${ruta}/`);

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-40 h-screen border-r bg-white',
        'hidden lg:block',
        sidebarOpen ? 'lg:w-60' : 'lg:w-16',
        mobileMenuOpen && 'block w-64 shadow-xl'
      )}
    >
      <div className="flex h-full flex-col">
        {/* Marca */}
        <div className={cn('flex h-16 items-center gap-2.5 border-b px-3', !abierto && 'justify-center px-0')}>
          <img src={LogoImg} alt="" className="h-10 w-10 shrink-0 object-contain" />
          {abierto && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold">Agroveterinaria La Villa</p>
              <p className="truncate text-xs text-muted-foreground">Caja e inventario</p>
            </div>
          )}
        </div>

        {/* Navegación */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
          {gruposMenu.map((grupo) => (
            <div key={grupo.titulo} className="space-y-0.5">
              {abierto ? (
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{grupo.titulo}</p>
              ) : (
                <div className="mx-3 mb-1 border-t" />
              )}
              {grupo.items.map((item) => (
                <EnlaceMenu key={item.ruta} item={item} activo={activo(item.ruta)} abierto={abierto} />
              ))}
            </div>
          ))}
        </nav>

        {/* Ajustes y sesión */}
        <div className="space-y-1 border-t px-2 py-3">
          <EnlaceMenu item={itemAyuda} activo={activo(itemAyuda.ruta)} abierto={abierto} />
          <EnlaceMenu item={itemConfiguracion} activo={activo(itemConfiguracion.ruta)} abierto={abierto} />
          {abierto && user && (
            <div className="flex items-center justify-between gap-2 rounded-md px-3 py-2">
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-medium">{user.nombre}</p>
                <p className="text-xs text-muted-foreground">{user.rol === 'ADMIN' ? 'Administrador' : 'Cajero'}</p>
              </div>
              <button
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
          <button
            onClick={toggleSidebar}
            // Cerrado solo queda el dibujito: el nombre sirve al pasar el puntero y a los lectores de pantalla
            aria-label={abierto ? undefined : 'Mostrar menú'}
            title={abierto ? undefined : 'Mostrar menú'}
            className={cn(
              'hidden h-8 w-full items-center gap-2 rounded-md px-3 text-xs text-muted-foreground hover:bg-muted lg:flex',
              !abierto && 'justify-center px-0'
            )}
          >
            {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            {abierto && <span>Ocultar menú</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
