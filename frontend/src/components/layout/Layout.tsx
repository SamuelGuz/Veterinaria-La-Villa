import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useUIStore } from '@/store';
import { cn } from '@/lib/utils';

export function Layout() {
  const { sidebarOpen, mobileMenuOpen, setMobileMenuOpen } = useUIStore();

  return (
    <div className="min-h-screen bg-canvas">
      {/* Fondo para cerrar el menú en pantallas chicas */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}

      <Sidebar />
      <div className={cn('min-h-screen', sidebarOpen ? 'lg:ml-60' : 'lg:ml-16')}>
        <Header />
        <main className="px-4 py-5 lg:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
