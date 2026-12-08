import { useEffect, useMemo, useState } from 'react';
import { Loader2, Save, Printer, Upload, RotateCcw, FolderOpen, DatabaseBackup, History, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { configuracionApi, mensajeError, Configuracion as ConfiguracionDatos } from '@/lib/api';
import { getDesktop, imprimirHtml, Impresora, InfoApp } from '@/lib/desktop';
import { logoPorDefecto } from '@/lib/impresion';
import { generarTicketHtml, ventaDePrueba, TamanoLetra } from '@/components/ticket/ticketHtml';
import { useAuthStore } from '@/store';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/layout/PageHeader';

const TAMANOS: { valor: TamanoLetra; etiqueta: string; muestra: string }[] = [
  { valor: 'NORMAL', etiqueta: 'Normal', muestra: 'text-base' },
  { valor: 'GRANDE', etiqueta: 'Grande', muestra: 'text-lg' },
  { valor: 'EXTRA', etiqueta: 'Extra grande', muestra: 'text-xl' },
];

const MAX_LOGO_BYTES = 300 * 1024;

export default function Configuracion() {
  const { toast } = useToast();
  const { user } = useAuthStore();
  const esAdmin = user?.rol === 'ADMIN';
  const desktop = getDesktop();

  const [form, setForm] = useState<ConfiguracionDatos | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [logoDefecto, setLogoDefecto] = useState<string | null>(null);
  const [impresoras, setImpresoras] = useState<Impresora[]>([]);
  const [info, setInfo] = useState<InfoApp | null>(null);
  const [probando, setProbando] = useState(false);
  const [respaldando, setRespaldando] = useState(false);
  const [confirmarRestaurar, setConfirmarRestaurar] = useState(false);

  useEffect(() => {
    configuracionApi
      .get()
      .then((r) => setForm(r.data.data!))
      .catch((e) => toast({ title: 'No se pudo cargar la configuración', description: mensajeError(e), variant: 'destructive' }));
    logoPorDefecto().then(setLogoDefecto);
    if (desktop) {
      desktop.listPrinters().then(setImpresoras).catch(() => setImpresoras([]));
      desktop.appInfo().then(setInfo).catch(() => setInfo(null));
    }
  }, [desktop, toast]);

  const vistaPrevia = useMemo(
    () => (form ? generarTicketHtml({ venta: ventaDePrueba(user?.nombre ?? 'Cajero'), config: form, logoPorDefecto: logoDefecto, prueba: true }) : ''),
    [form, logoDefecto, user?.nombre]
  );

  if (!form) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  const cambiar = <K extends keyof ConfiguracionDatos>(campo: K, valor: ConfiguracionDatos[K]) => setForm({ ...form, [campo]: valor });
  // Sin impresora elegida, la app usa la térmica USB si hay una conectada (misma regla que el proceso principal)
  const hayUsb = impresoras.some((i) => i.usb);
  const usaUsb = form.impresora ? form.impresora.startsWith('usb:') : hayUsb;

  const guardar = async () => {
    setGuardando(true);
    try {
      const { id: _id, ...datos } = form;
      void _id;
      const res = await configuracionApi.update(datos);
      setForm(res.data.data!);
      toast({ title: 'Configuración guardada', variant: 'success' });
    } catch (e) {
      toast({ title: 'No se pudo guardar', description: mensajeError(e), variant: 'destructive' });
    } finally {
      setGuardando(false);
    }
  };

  const subirLogo = (archivo: File | undefined) => {
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) {
      toast({ title: 'El archivo no es una imagen', variant: 'destructive' });
      return;
    }
    if (archivo.size > MAX_LOGO_BYTES) {
      toast({ title: 'Imagen demasiado grande', description: 'Usa una imagen de máximo 300 KB.', variant: 'destructive' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' && cambiar('logo', reader.result);
    reader.readAsDataURL(archivo);
  };

  const ticketPrueba = async () => {
    setProbando(true);
    const r = await imprimirHtml(vistaPrevia, { silent: form.impresionSilenciosa, deviceName: form.impresora, copies: 1 });
    setProbando(false);
    toast(
      r.ok
        ? { title: 'Ticket de prueba enviado', description: 'Revisa que se lea bien y que el ancho sea correcto.', variant: 'success' }
        : { title: 'No se pudo imprimir', description: r.error, variant: 'destructive' }
    );
  };

  const respaldar = async () => {
    if (!desktop) return;
    setRespaldando(true);
    const r = await desktop.backupNow();
    setRespaldando(false);
    toast(r.ok ? { title: 'Respaldo creado', description: r.path, variant: 'success' } : { title: 'No se pudo respaldar', description: r.error, variant: 'destructive' });
    desktop.appInfo().then(setInfo).catch(() => undefined);
  };

  const restaurar = async () => {
    if (!desktop) return;
    setConfirmarRestaurar(false);
    try {
      const r = await desktop.restoreBackup();
      if (!r.ok && !r.canceled) toast({ title: 'No se pudo restaurar', description: r.error, variant: 'destructive' });
    } catch (e) {
      toast({ title: 'No se pudo restaurar', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    }
  };

  return (
    <div data-testid="pagina-configuracion">
      <PageHeader
        titulo="Configuración"
        descripcion="Datos del ticket, impresora y respaldos"
        acciones={
          esAdmin ? (
            <Button onClick={guardar} disabled={guardando} data-testid="guardar-configuracion">
              {guardando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Guardar cambios
            </Button>
          ) : (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">Solo un administrador puede cambiar la configuración.</p>
          )
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Datos del negocio</CardTitle>
              <CardDescription>Aparecen en el encabezado y pie de cada ticket</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="nombreNegocio">Nombre del negocio</Label>
                <Input id="nombreNegocio" value={form.nombreNegocio} onChange={(e) => cambiar('nombreNegocio', e.target.value)} className="h-11 text-base" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="direccion">Dirección</Label>
                <Input id="direccion" value={form.direccion ?? ''} onChange={(e) => cambiar('direccion', e.target.value || null)} className="h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="telefono">Teléfono</Label>
                <Input id="telefono" value={form.telefono ?? ''} onChange={(e) => cambiar('telefono', e.target.value || null)} className="h-11 text-base" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="nit">NIT (opcional)</Label>
                <Input id="nit" value={form.nit ?? ''} onChange={(e) => cambiar('nit', e.target.value || null)} className="h-11 text-base" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="mensajePie">Mensaje al pie del ticket</Label>
                <Input id="mensajePie" value={form.mensajePie ?? ''} onChange={(e) => cambiar('mensajePie', e.target.value || null)} className="h-11 text-base" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Logo y tamaño de letra</CardTitle>
              <CardDescription>En impresora térmica el logo sale en blanco y negro</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-20 w-28 items-center justify-center rounded-lg border bg-white p-1">
                  {(form.logo || logoDefecto) && <img src={form.logo || logoDefecto || ''} alt="Logo del ticket" className="max-h-full max-w-full grayscale" />}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" asChild>
                    <label className="cursor-pointer">
                      <Upload className="mr-2 h-4 w-4" /> Subir otro logo
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => subirLogo(e.target.files?.[0])} />
                    </label>
                  </Button>
                  {form.logo && (
                    <Button variant="ghost" onClick={() => cambiar('logo', null)}>
                      <RotateCcw className="mr-2 h-4 w-4" /> Usar el logo original
                    </Button>
                  )}
                </div>
                <label className="flex items-center gap-2 text-base">
                  <input type="checkbox" className="h-5 w-5" checked={form.mostrarLogo} onChange={(e) => cambiar('mostrarLogo', e.target.checked)} />
                  Imprimir logo
                </label>
              </div>

              <div>
                <Label>Tamaño de letra del ticket</Label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {TAMANOS.map((t) => (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() => cambiar('tamanoLetra', t.valor)}
                      className={cn(
                        'rounded-lg border px-3 py-3 font-semibold transition-colors',
                        t.muestra,
                        form.tamanoLetra === t.valor ? 'border-primary bg-accent text-primary-strong ring-1 ring-primary' : 'hover:bg-muted'
                      )}
                    >
                      {t.etiqueta}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Printer className="h-5 w-5" /> Impresora de tickets
              </CardTitle>
              <CardDescription>Impresora térmica de 80 mm</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {desktop ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="impresora">Impresora</Label>
                    <select
                      id="impresora"
                      value={form.impresora ?? ''}
                      onChange={(e) => cambiar('impresora', e.target.value || null)}
                      className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                    >
                      <option value="">{hayUsb ? 'Automática: térmica USB conectada' : 'Predeterminada de Windows'}</option>
                      {impresoras.map((i) => (
                        <option key={i.name} value={i.name}>
                          {i.displayName || i.name}
                          {i.isDefault ? ' (predeterminada)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  {usaUsb ? (
                    <p className="text-sm text-muted-foreground">
                      Imprime directo por USB, sin driver ni ventanas. Si la tapa está abierta o falta papel, la caja te avisa.
                    </p>
                  ) : (
                    <label className="flex items-start gap-2 text-base">
                      <input
                        type="checkbox"
                        className="mt-1 h-5 w-5"
                        checked={form.impresionSilenciosa}
                        onChange={(e) => cambiar('impresionSilenciosa', e.target.checked)}
                      />
                      <span>
                        Imprimir directo, sin preguntar
                        <span className="block text-sm text-muted-foreground">
                          Si el ticket sale muy chico o en blanco, desactívalo para usar la ventana de impresión de Windows.
                        </span>
                      </span>
                    </label>
                  )}
                  <div className="flex items-center gap-3">
                    <Label htmlFor="copias">Copias por venta</Label>
                    <select
                      id="copias"
                      value={form.copias}
                      onChange={(e) => cambiar('copias', Number(e.target.value))}
                      className="h-10 rounded-md border border-input bg-background px-3 text-base"
                    >
                      {[1, 2, 3].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">La impresora se elige desde la app de escritorio. Aquí se usará la ventana de impresión del navegador.</p>
              )}
              <Button variant="outline" onClick={ticketPrueba} disabled={probando} data-testid="ticket-prueba">
                {probando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                Imprimir ticket de prueba
              </Button>
            </CardContent>
          </Card>

          {desktop && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <DatabaseBackup className="h-5 w-5" /> Respaldos
                </CardTitle>
                <CardDescription>
                  Todos los datos viven en esta computadora. Se hace un respaldo automático cada día al abrir la app.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {info && (
                  <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm">
                    <p>
                      <b>Último respaldo:</b> {info.lastBackup ? new Date(info.lastBackup).toLocaleString('es-CO') : 'todavía ninguno'}
                    </p>
                    <p className="break-all">
                      <b>Carpeta:</b> {info.backupsDir}
                    </p>
                    <p className="text-muted-foreground">
                      Recomendación: copia esa carpeta a una USB o a OneDrive de vez en cuando. Versión {info.version}.
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={respaldar} disabled={respaldando}>
                    {respaldando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DatabaseBackup className="mr-2 h-4 w-4" />}
                    Crear respaldo ahora
                  </Button>
                  <Button variant="outline" onClick={() => desktop.openBackupsFolder()}>
                    <FolderOpen className="mr-2 h-4 w-4" /> Abrir carpeta
                  </Button>
                  {esAdmin && (
                    <Button variant="outline" className="text-red-700" onClick={() => setConfirmarRestaurar(true)}>
                      <History className="mr-2 h-4 w-4" /> Restaurar un respaldo…
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <Card className="h-fit xl:sticky xl:top-20">
          <CardHeader>
            <CardTitle>Vista previa del ticket</CardTitle>
            <CardDescription>Así se verá impreso (ancho real 80 mm)</CardDescription>
          </CardHeader>
          <CardContent>
            <iframe title="Vista previa del ticket" srcDoc={vistaPrevia} className="h-[70vh] w-full rounded-lg border bg-white shadow-inner" data-testid="vista-previa-ticket" />
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmarRestaurar} onOpenChange={setConfirmarRestaurar}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="h-5 w-5" /> Restaurar un respaldo
            </DialogTitle>
            <DialogDescription className="text-base">
              Los datos actuales se reemplazarán por los del respaldo que elijas. Antes de hacerlo se guardará una copia de los datos actuales. La app se
              reiniciará.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmarRestaurar(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={restaurar}>
              Elegir respaldo…
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
