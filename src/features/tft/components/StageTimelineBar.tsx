// Barra superior de Estágios estilo TFT (estágio atual, ícones das rodadas + minigame Contexto, contador e barra de tempo).
// Usada tanto no modo Online (até 12 jogadores) quanto no modo Offline.

import { stageOfRound } from '../economy/economy';

export type TimelinePhase = 'prep' | 'combat' | 'minigame' | 'result' | 'fim';

interface Props {
  round: number;
  phase: TimelinePhase;
  /** Segundos restantes (ou decorridos no combate offline). Null quando não há timer fixo (ex.: prep offline). */
  seconds: number | null;
  /** Progresso de 0 a 1 da barra azul de tempo abaixo do painel (null = barra cheia estática). */
  progress: number | null;
  /** Texto curto extra opcional (ex.: 'REVELAÇÃO' no Contexto). */
  subLabel?: string;
}

interface TimelineNode {
  key: string;
  stage: number;
  slot: number; // 1, 2, 3 = combate, 4 = contexto
  kind: 'bar' | 'combat' | 'item' | 'contexto';
  title: string;
  state: 'done' | 'active' | 'next';
  nextStage?: boolean;
}

function NodeIcon({ kind }: { kind: TimelineNode['kind'] }) {
  if (kind === 'contexto') {
    return (
      <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2a7 7 0 0 0-7 7c0 2.5 1.3 4.7 3.3 5.9.5.3.7.8.7 1.3V18h6v-1.8c0-.5.3-1 .7-1.3A7 7 0 0 0 12 2Zm-2.5 17.5V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1.5h-5Zm2.5-14a3.5 3.5 0 0 1 3.5 3.5h-2A1.5 1.5 0 0 0 12 7.5V5.5Z"
        />
      </svg>
    );
  }
  if (kind === 'bar') {
    return (
      <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
        <path
          fill="currentColor"
          d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 4.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM8 13.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"
        />
      </svg>
    );
  }
  if (kind === 'item') {
    return (
      <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
        <path
          fill="currentColor"
          d="M20 7h-2.2A3 3 0 0 0 12 4.6 3 3 0 0 0 6.2 7H4a1 1 0 0 0-1 1v3h8V7h2v4h8V8a1 1 0 0 0-1-1ZM4 13v7a1 1 0 0 0 1 1h6v-8H4Zm9 0v8h6a1 1 0 0 0 1-1v-7h-7Z"
        />
      </svg>
    );
  }
  // Espadas cruzadas (combate PvP)
  return (
    <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.9 5H5v1.9l5.2 5.2-1.8 1.8-1.4-1.4-1.4 1.4 2.1 2.1-2.2 2.2 1.4 1.4 2.2-2.2 2.1 2.1 1.4-1.4-1.4-1.4 1.8-1.8 1.8 1.8-1.4 1.4 1.4 1.4 2.1-2.1 2.2 2.2 1.4-1.4-2.2-2.2 2.1-2.1-1.4-1.4-1.4 1.4-1.8-1.8L19 6.9V5h-1.9L12 10.1 6.9 5Z"
      />
    </svg>
  );
}

export function StageTimelineBar({ round, phase, seconds, progress, subLabel }: Props) {
  const stage = stageOfRound(round);
  const subRound = phase === 'minigame' ? 4 : ((round - 1) % 3) + 1;
  const stageLabel = `${stage}-${subRound}`;

  const roundOf = (st: number, sl: number) => (st - 1) * 3 + sl;
  const nodeKind = (st: number, sl: number): TimelineNode['kind'] => {
    if (sl === 4) return 'contexto';
    const r = roundOf(st, sl);
    if (r === 1) return 'bar';
    if (r === 2 || r === 3 || r === 4 || (r >= 6 && r % 2 === 0)) return 'item';
    return 'combat';
  };
  const nodeTitle = (st: number, sl: number, kind: TimelineNode['kind']): string => {
    if (kind === 'contexto') return `${st}-4 · Minigame CONTEXTO (Prêmios e Duplicadores!)`;
    if (kind === 'bar') return `${st}-1 · Duelo inicial do Liar's Bar`;
    if (kind === 'item') return `${st}-${sl} · Combate (+Item na Forja)`;
    return `${st}-${sl} · Combate PvP`;
  };

  const nodes: TimelineNode[] = [];
  for (let sl = 1; sl <= 4; sl++) {
    const kind = nodeKind(stage, sl);
    const state: TimelineNode['state'] = sl < subRound ? 'done' : sl === subRound ? 'active' : 'next';
    nodes.push({
      key: `${stage}-${sl}`,
      stage,
      slot: sl,
      kind,
      title: nodeTitle(stage, sl, kind),
      state,
    });
  }
  // Preview das 2 primeiras rodadas do próximo estágio (igual ao TFT!)
  for (let sl = 1; sl <= 2; sl++) {
    const kind = nodeKind(stage + 1, sl);
    nodes.push({
      key: `${stage + 1}-${sl}`,
      stage: stage + 1,
      slot: sl,
      kind,
      title: nodeTitle(stage + 1, sl, kind),
      state: 'next',
      nextStage: true,
    });
  }

  const urgent = seconds !== null && phase !== 'combat' && seconds <= 5;
  const warn = seconds !== null && phase !== 'combat' && seconds > 5 && seconds <= 10;
  const pct = progress === null ? 100 : Math.max(0, Math.min(100, progress * 100));

  const phaseText =
    subLabel ??
    (phase === 'minigame'
      ? 'CONTEXTO'
      : phase === 'combat'
        ? 'COMBATE'
        : phase === 'result'
          ? 'RESULTADO'
          : phase === 'fim'
            ? 'FIM'
            : 'PREP');

  return (
    <div
      className="tft-timeline"
      data-phase={phase}
      data-warn={warn || undefined}
      data-urgent={urgent || undefined}
      aria-label={`Estágio ${stageLabel}`}
    >
      <div className="tft-timeline__body">
        <div className="tft-timeline__stage" title={`Estágio ${stage} · Rodada ${subRound} de 4`}>
          <span className="tft-timeline__stage-ico" aria-hidden="true">
            {phase === 'minigame' ? '🧠' : '⚔️'}
          </span>
          <strong>{stageLabel}</strong>
        </div>

        <div className="tft-timeline__track">
          {nodes.map((n, idx) => (
            <div key={n.key} className="tft-timeline__group">
              {idx === 4 && <span className="tft-timeline__sep" aria-hidden="true" />}
              <span
                className="tft-timeline__node"
                data-state={n.state}
                data-kind={n.kind}
                data-next-stage={n.nextStage || undefined}
                title={n.title}
              >
                <NodeIcon kind={n.kind} />
              </span>
            </div>
          ))}
        </div>

        <div className="tft-timeline__timer" title={`Fase atual: ${phaseText}`}>
          <span className="tft-timeline__clock" aria-hidden="true">
            ⏱
          </span>
          <strong>{seconds !== null ? seconds : phaseText}</strong>
          {seconds !== null && <small>{phaseText}</small>}
        </div>
      </div>

      <div className="tft-timeline__bar" aria-hidden="true">
        <div className="tft-timeline__bar-fill" style={{ width: `${pct.toFixed(1)}%` }} />
      </div>
    </div>
  );
}
