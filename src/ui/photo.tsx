// Foto do personagem dentro de uma moldura: aparece inteira (sem cortar), sobre a própria foto desfocada,
// e o botão de lupa abre a foto em tela cheia. O visualizador é um só, montado uma vez no main.tsx.

import { useEffect, useRef, useSyncExternalStore } from 'react';

type Shown = { src: string; nome: string } | null;

let shown: Shown = null;
const subs = new Set<() => void>();
const subscribe = (fn: () => void) => {
  subs.add(fn);
  return () => void subs.delete(fn);
};
function show(next: Shown) {
  if (next === shown) return;
  shown = next;
  subs.forEach((fn) => fn());
}

/** Preenche a moldura pai (que precisa ser `position: relative` e `overflow: hidden`). */
export function Photo({ src, nome, zoom = true, priority = false }: { src: string; nome: string; zoom?: boolean; priority?: boolean }) {
  const load = priority ? ({ fetchPriority: 'high' } as const) : ({ loading: 'lazy' } as const);
  return (
    <>
      <img className="photo-bg" src={src} alt="" aria-hidden="true" {...load} />
      <img className="photo-main" src={src} alt="" width="240" height="240" {...load} />
      {zoom && (
        <button type="button" className="photo-zoom" aria-label={`Ver a foto de ${nome} em tela cheia`} onClick={() => show({ src, nome })}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" aria-hidden="true">
            <circle cx="10" cy="10" r="6" />
            <path d="M15 15l6 6M10 7.5v5M7.5 10h5" />
          </svg>
        </button>
      )}
    </>
  );
}

export function PhotoViewer() {
  const cur = useSyncExternalStore(subscribe, () => shown);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (cur && !d.open) d.showModal();
    if (!cur && d.open) d.close();
  }, [cur]);

  return (
    <dialog ref={ref} className="photo-viewer" aria-label={cur ? `Foto de ${cur.nome}` : undefined} onClose={() => show(null)} onClick={() => show(null)}>
      {cur && (
        <figure className="photo-viewer__fig">
          <img
            key={cur.src}
            src={cur.src}
            alt={cur.nome}
            onLoad={(e) => e.currentTarget.style.setProperty('--ar', String(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight))}
          />
          <figcaption>{cur.nome}</figcaption>
        </figure>
      )}
      <button type="button" className="photo-viewer__close" aria-label="Fechar a foto" autoFocus onClick={() => show(null)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
          <path d="M5 5l14 14M19 5L5 19" />
        </svg>
      </button>
    </dialog>
  );
}
