import { FormEvent, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { authApi, mensajeError } from '@/lib/api';
import { useAuthStore } from '@/store';

// Primer arranque de la app: no hay usuarios, se crea el administrador
export function PrimerAdministrador({ onListo }: { onListo: () => void }) {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirmacion) return setError('Las contraseñas no coinciden');
    setGuardando(true);
    setError(null);
    try {
      const res = await authApi.setup(nombre.trim(), email.trim(), password);
      const { user, token } = res.data.data!;
      localStorage.setItem('token', token);
      useAuthStore.setState({ user, token, isAuthenticated: true, isLoading: false, error: null });
      onListo();
    } catch (err) {
      setError(mensajeError(err, 'No se pudo crear el administrador'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Card className="w-full max-w-md" data-testid="primer-administrador">
      <CardHeader className="space-y-1 text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-accent">
          <ShieldCheck className="h-6 w-6 text-primary-strong" />
        </div>
        <CardTitle className="text-xl font-semibold">Bienvenido</CardTitle>
        <CardDescription>Es la primera vez que se abre el sistema. Crea la cuenta del administrador.</CardDescription>
      </CardHeader>
      <form onSubmit={enviar}>
        <CardContent className="space-y-3">
          {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</div>}
          <div className="space-y-1.5">
            <Label htmlFor="setup-nombre">Nombre</Label>
            <Input id="setup-nombre" required minLength={2} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="setup-email">Correo (para iniciar sesión)</Label>
            <Input id="setup-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="setup-password">Contraseña (mínimo 6 caracteres)</Label>
            <Input id="setup-password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="setup-confirmacion">Repite la contraseña</Label>
            <Input id="setup-confirmacion" type="password" required minLength={6} value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} />
          </div>
        </CardContent>
        <CardFooter>
          <Button type="submit" className="w-full" disabled={guardando} data-testid="setup-crear">
            {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Crear administrador y entrar
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
