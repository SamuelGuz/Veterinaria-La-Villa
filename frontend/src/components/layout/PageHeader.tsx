import { ReactNode } from 'react';

// Encabezado de cada pantalla: título claro a la izquierda, acciones a la derecha
export function PageHeader({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descripcion && <p className="mt-0.5 text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

export interface Cifra {
  etiqueta: string;
  valor: ReactNode;
  detalle?: ReactNode;
  tono?: 'normal' | 'alerta' | 'peligro' | 'bien';
}

const TONOS: Record<NonNullable<Cifra['tono']>, string> = {
  normal: 'text-foreground',
  alerta: 'text-amber-700',
  peligro: 'text-red-700',
  bien: 'text-primary-strong',
};

// Franja de cifras: un solo bloque dividido (no tarjetas sueltas); el color solo indica estado
export function FranjaCifras({ cifras }: { cifras: Cifra[] }) {
  return (
    <div className="mb-5 grid grid-cols-2 divide-x divide-y overflow-hidden rounded-lg border bg-white sm:divide-y-0 md:grid-flow-col md:auto-cols-fr md:grid-cols-none">
      {cifras.map((c) => (
        <div key={c.etiqueta} className="px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.etiqueta}</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${TONOS[c.tono ?? 'normal']}`}>{c.valor}</p>
          {c.detalle && <p className="mt-0.5 text-xs text-muted-foreground">{c.detalle}</p>}
        </div>
      ))}
    </div>
  );
}
