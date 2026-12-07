// Foto do personagem dentro de uma moldura: aparece inteira (sem cortar), sobre a própria foto desfocada,
// e dois cliques na foto (ou Enter, com o teclado) abrem em tela cheia. O visualizador é um só, montado uma vez no main.tsx.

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
  const load = {
    ...(priority ? ({ fetchPriority: 'high' } as const) : ({ loading: 'lazy' } as const)),
    // Foto que não existe mais (personagem removido no meio da partida) some, sem ícone de quebrada.
    onError: (e: { currentTarget: HTMLImageElement }) => void (e.currentTarget.style.visibility = 'hidden'),
  };
  return (
    <>
      <img className="photo-bg" src={src} alt="" aria-hidden="true" {...load} />
      {zoom ? (
        <img
          className="photo-main"
          data-zoom
          src={src}
          alt=""
          width="240"
          height="240"
          draggable={false}
          role="button"
          tabIndex={0}
          aria-label={`Ver a foto de ${nome} em tela cheia`}
          title="Dois cliques para ampliar"
          onDoubleClick={() => show({ src, nome })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              show({ src, nome });
            }
          }}
          {...load}
        />
      ) : (
        <img className="photo-main" src={src} alt="" width="240" height="240" {...load} />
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
