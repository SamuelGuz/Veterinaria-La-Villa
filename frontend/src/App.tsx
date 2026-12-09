import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Toaster } from '@/components/ui/toast';
import { useAuthStore } from '@/store';
import { esEscritorio } from '@/lib/desktop';
import Login from '@/pages/Login';

// Cada pantalla se carga solo cuando se abre (menos memoria en equipos modestos)
const Caja = lazy(() => import('@/pages/Caja'));
const EntradaMercancia = lazy(() => import('@/pages/EntradaMercancia'));
const Ventas = lazy(() => import('@/pages/Ventas'));
const Configuracion = lazy(() => import('@/pages/Configuracion'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Productos = lazy(() => import('@/pages/Productos'));
const Inventario = lazy(() => import('@/pages/Inventario'));
const Movimientos = lazy(() => import('@/pages/Movimientos'));
const Categorias = lazy(() => import('@/pages/Categorias'));
const Distribuidores = lazy(() => import('@/pages/Distribuidores'));
const NumerosAutorizados = lazy(() => import('@/pages/NumerosAutorizados'));
const Ayuda = lazy(() => import('@/pages/Ayuda'));

const Cargando = () => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
  </div>
);

function App() {
  const { checkAuth, isAuthenticated, isLoading } = useAuthStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<Cargando />}>
        <Routes>
          {/* Public Routes */}
          <Route
            path="/login"
            element={
              isAuthenticated ? <Navigate to="/caja" replace /> : <Login />
            }
          />

          {/* Protected Routes */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/caja" element={<Caja />} />
            <Route path="/entrada-mercancia" element={<EntradaMercancia />} />
            <Route path="/ventas" element={<Ventas />} />
            <Route path="/configuracion" element={<Configuracion />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/productos" element={<Productos />} />
            <Route path="/inventario" element={<Inventario />} />
            <Route path="/movimientos" element={<Movimientos />} />
            <Route path="/categorias" element={<Categorias />} />
            <Route path="/distribuidores" element={<Distribuidores />} />
            <Route path="/ayuda" element={<Ayuda />} />
            {/* El bot de WhatsApp necesita un servidor en internet: no existe en la app de escritorio */}
            {!esEscritorio() && <Route path="/whatsapp-numeros" element={<NumerosAutorizados />} />}
          </Route>

          {/* Redirect root to caja or login */}
          <Route
            path="/"
            element={
              <Navigate to={isAuthenticated ? '/caja' : '/login'} replace />
            }
          />

          {/* 404 - Redirect to caja or login */}
          <Route
            path="*"
            element={
              <Navigate to={isAuthenticated ? '/caja' : '/login'} replace />
            }
          />
        </Routes>
      </Suspense>
      <Toaster />
    </BrowserRouter>
  );
}

export default App;
