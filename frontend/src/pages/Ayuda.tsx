import { useEffect, useState } from 'react';
import { BookOpen, Loader2 } from 'lucide-react';

// El manual de uso (páginas y videos) viene con la app y el servidor local lo entrega en /manual
export default function Ayuda() {
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'falta'>('cargando');

  useEffect(() => {
    fetch('/manual/index.html', { method: 'HEAD', cache: 'no-store' })
      .then((r) => setEstado(r.ok ? 'listo' : 'falta'))
      .catch(() => setEstado('falta'));
  }, []);

  if (estado === 'cargando') {
    return (
      <div className="flex h-[60vh] items-center justify-center" data-testid="pagina-ayuda">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (estado === 'falta') {
    return (
      <div className="mx-auto mt-16 max-w-lg rounded-lg border bg-white p-8 text-center" data-testid="pagina-ayuda">
        <BookOpen className="mx-auto h-10 w-10 text-muted-foreground" strokeWidth={1.5} />
        <p className="mt-3 text-lg font-semibold">El manual no está instalado en esta computadora.</p>
        <p className="mt-1 text-muted-foreground">Vuelva a instalar la app con el instalador más reciente para tener el manual con sus videos.</p>
      </div>
    );
  }

  // Ocupa todo el espacio debajo de la barra superior
  return (
    <div className="-mx-4 -my-5 lg:-mx-6" data-testid="pagina-ayuda">
      <iframe data-testid="manual-marco" title="Manual de uso" src="/manual/index.html" className="block h-[calc(100vh-3rem)] w-full border-0 bg-white" />
    </div>
  );
}
