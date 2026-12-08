import { setMuted, useMuted } from './sound';

export const STEP_LABELS = ['Sala', 'Formação', 'Leilão', 'Cartas', 'Campeonato'];

/** Barra do topo: marca (volta ao início), as cinco etapas da partida e o som. */
export function Topbar({ current, onHome, homeLabel, semFormacao }: { current: number; onHome: () => void; homeLabel: string; semFormacao?: boolean }) {
  const muted = useMuted();
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <button type="button" className="wordmark" onClick={onHome} aria-label={homeLabel}>
          T-Fight
        </button>
        <ol className="steps" aria-label="Etapas da partida">
          {STEP_LABELS.map((label, i) =>
            semFormacao && label === 'Formação' ? null : (
              <li key={label} className="steps__item" aria-current={i === current ? 'step' : undefined}>
                {label}
              </li>
            ),
          )}
        </ol>
        <button type="button" className="sound-toggle" aria-pressed={!muted} onClick={() => setMuted(!muted)} title={muted ? 'Ligar o som' : 'Desligar o som'}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" shapeRendering="crispEdges">
            <path d="M2 7h4l5-4v14l-5-4H2z" fill="currentColor" stroke="none" />
            {muted ? <path d="M13.5 7.5l5 5M18.5 7.5l-5 5" /> : <path d="M14 7v6M17 4v12" />}
          </svg>
          <span className="visually-hidden">Som</span>
        </button>
      </div>
    </header>
  );
}
