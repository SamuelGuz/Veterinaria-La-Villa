import { RefObject, useEffect } from 'react';

const esCampoEditable = (el: Element | null): boolean =>
  !!el &&
  (el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el as HTMLElement).isContentEditable);

/**
 * Mantiene el cursor en el campo de escaneo mientras no haya un diálogo abierto.
 * Si el foco está en otro lado (p. ej. un botón) y llega una tecla del lector,
 * la redirige al campo sin perder el carácter.
 */
export function useEnfoqueEscaner(
  inputRef: RefObject<HTMLInputElement>,
  activo: boolean,
  agregarTexto: (texto: string) => void
) {
  useEffect(() => {
    if (!activo) return;

    const enfocar = () => {
      if (!esCampoEditable(document.activeElement)) inputRef.current?.focus();
    };
    const t = setTimeout(enfocar, 50);

    const alTeclear = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (document.activeElement === inputRef.current) return;
      if (esCampoEditable(document.activeElement)) return;
      if (e.key.length === 1) {
        e.preventDefault();
        inputRef.current?.focus();
        agregarTexto(e.key);
      }
    };

    // Después de un clic (en +/-, en la tabla…) el cursor vuelve al campo
    const alSoltarClic = () => setTimeout(enfocar, 0);

    window.addEventListener('keydown', alTeclear, true);
    window.addEventListener('focus', enfocar);
    window.addEventListener('mouseup', alSoltarClic);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', alTeclear, true);
      window.removeEventListener('focus', enfocar);
      window.removeEventListener('mouseup', alSoltarClic);
    };
  }, [activo, inputRef, agregarTexto]);
}
