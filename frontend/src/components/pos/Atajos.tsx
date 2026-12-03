// Pie del carrito con los atajos de teclado (discretos, siempre a la vista)
export function Atajos({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t bg-muted/30 px-5 py-2 text-xs text-muted-foreground">
      {items.map(([tecla, accion]) => (
        <span key={tecla} className="flex items-center gap-1.5">
          <kbd className="rounded border border-border bg-white px-1.5 py-0.5 font-mono text-[11px] text-foreground">{tecla}</kbd>
          {accion}
        </span>
      ))}
    </div>
  );
}
