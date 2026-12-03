import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useUIStore } from '@/store';
import { Button } from '@/components/ui/button';
import { grupoDeRuta } from './navegacion';

// "Jueves, 3 de diciembre": mayúscula solo al inicio, como se escribe en español
const fechaLarga = (d: Date) => {
  const texto = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};
const hora = (d: Date) => new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true }).format(d);

// Barra superior sobria: sección actual, fecha y hora (útil en el mostrador)
export function Header() {
  const { toggleMobileMenu } = useUIStore();
  const location = useLocation();
  const [ahora, setAhora] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b bg-white/95 px-4 backdrop-blur">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="h-8 w-8 lg:hidden" onClick={toggleMobileMenu} aria-label="Abrir menú">
          <Menu className="h-5 w-5" />
        </Button>
        <span className="text-sm text-muted-foreground">{grupoDeRuta(location.pathname)}</span>
      </div>
      <p className="text-sm text-muted-foreground">
        <span>{fechaLarga(ahora)}</span>
        <span className="mx-2 text-border">|</span>
        <span className="tabular-nums text-foreground">{hora(ahora)}</span>
      </p>
    </header>
  );
}
