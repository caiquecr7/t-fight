// Torcida nas margens da tela: só luz, sem desenho. Um brilho suave na cor de cada time em cada
// lateral, fora do conteúdo. Respira devagar, fica mais forte e mais rápido conforme a luta
// esquenta (turnos e K.O.), acende no K.O. do time e, no fim, o lado do vencedor fica aceso.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { BattleEvent } from '../engine/battle';

interface Props {
  eventos: BattleEvent[];
  step: number;
  /** Lutadores por time, para medir o placar como fração. */
  sizes: [number, number];
}

export function CrowdLights({ eventos, step, sizes }: Props) {
  const shown = eventos.slice(0, step);
  let turno = 0;
  const kos: [number, number] = [0, 0]; // K.O. feitos por cada lado
  let fim: Extract<BattleEvent, { tipo: 'fim' }> | undefined;
  for (const e of shown) {
    if (e.tipo === 'rodada') turno = e.n;
    else if (e.tipo === 'ko') kos[e.alvo.startsWith('0-') ? 1 : 0]++;
    else if (e.tipo === 'fim') fim = e;
  }

  // Clarão: só para K.O. que acabaram de acontecer (abrir uma luta no meio não dispara).
  const [flare, setFlare] = useState<{ side: 0 | 1; n: number } | null>(null);
  const seen = useRef(step);
  const n = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const fresh = eventos.slice(seen.current, step);
    seen.current = step;
    const ko = [...fresh].reverse().find((e) => e.tipo === 'ko');
    const end = fresh.find((e) => e.tipo === 'fim');
    let side: 0 | 1 | null = null;
    if (end && end.tipo === 'fim' && end.vencedor !== null) side = end.vencedor;
    else if (ko && ko.tipo === 'ko') side = ko.alvo.startsWith('0-') ? 1 : 0;
    if (side === null) return;
    setFlare({ side, n: ++n.current });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFlare(null), 1200);
  }, [eventos, step]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const heat = Math.min(0.4, (turno / 12) * 0.4);
  const hype = ([0, 1] as const).map((s) => {
    const won = fim && fim.vencedor === s;
    return Math.min(1, 0.06 + heat + (kos[s] / Math.max(1, sizes[s === 0 ? 1 : 0])) * 0.5 + (won ? 0.5 : 0));
  });

  // Vai direto no <body>, fora do conteúdo: fica sempre atrás de tabela, jogos, arena e painéis.
  return createPortal(
    <div className="crowd-lights" aria-hidden="true">
      {([0, 1] as const).map((s) => (
        <div key={s} className="crowd-lights__side" data-side={s}>
          <span
            className="crowd-glow"
            style={{ opacity: 0.12 + hype[s] * 0.5, animationDuration: `${(4.5 - hype[s] * 3).toFixed(1)}s` } as CSSProperties}
          />
          {flare?.side === s && <span key={flare.n} className="crowd-glow crowd-glow--flare" />}
        </div>
      ))}
    </div>,
    document.body,
  );
}
