// Barra superior de Estágios estilo TFT (estágio atual, ícones das rodadas + eventos 🐺 Monstros / 🧠 Contexto / 🐉 Dragão, contador e barra de tempo).
// Usada tanto no modo Online (até 12 jogadores) quanto no modo Offline.

import { stageEventFor } from '../battle/pve';
import { stageOfRound } from '../economy/economy';

export type TimelinePhase = 'prep' | 'combat' | 'minigame' | 'result' | 'fim';

interface Props {
  round: number;
  phase: TimelinePhase;
  /** True quando estamos no encontro PvE de fim de estágio (1-4 Monstros, 3-4 Dragão, 5-4 Dragão Ancião...). */
  isPveEvent?: boolean;
  /** Segundos restantes (ou decorridos no combate offline). Null quando não há timer fixo (ex.: prep offline). */
  seconds: number | null;
  /** Progresso de 0 a 1 da barra azul de tempo abaixo do painel (null = barra cheia estática). */
  progress: number | null;
  /** Texto curto extra opcional (ex.: 'PREPARE-SE' no Contexto ou 'BOSS 3D'). */
  subLabel?: string;
}

interface TimelineNode {
  key: string;
  stage: number;
  slot: number; // 1, 2, 3 = combate, 4 = evento de estágio (Monstros / Contexto / Dragão / Lava / Hidra)
  kind: 'bar' | 'combat' | 'item' | 'monsters' | 'contexto' | 'dragon' | 'lava' | 'hydra';
  title: string;
  state: 'done' | 'active' | 'next';
  nextStage?: boolean;
}

function NodeIcon({ kind }: { kind: TimelineNode['kind'] }) {
  if (kind === 'hydra') {
    // Ícone de Hidra de 3 Cabeças (três cabeças + coroa elemental)
    return (
      <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2l2.2 3.4-1.2 4.6 3.6-2.8L20 5l-1.4 4.8c1.5 1.3 2.4 3.2 2.4 5.2 0 3.3-3.2 6-9 6s-9-2.7-9-6c0-2 .9-3.9 2.4-5.2L4 5l3.4 2.2 3.6 2.8-1.2-4.6L12 2Zm-4.5 12a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm4.5-1a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm4.5 1a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z"
        />
      </svg>
    );
  }
  if (kind === 'lava') {
    // Ícone de Chama / Chão é Lava
    return (
      <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
        <path
          fill="currentColor"
          d="M13.5 2.2c.4 2.8-1.4 4.6-2.9 6.1-1.3 1.3-2.1 2.5-2.1 4.2 0 1.9 1.5 3.4 3.5 3.4 2.2 0 3.7-1.7 3.7-4 0-1.4-.6-2.7-1.4-3.7 2.8 1.2 5.2 4 5.2 7.5 0 3.8-3.2 6.3-7.5 6.3S4.5 19.3 4.5 15.2c0-3.7 2.2-6.5 4.8-8.8 1.7-1.5 3.1-2.8 4.2-4.2Z"
        />
      </svg>
    );
  }
  if (kind === 'dragon') {
    // Ícone de Dragão Boss (asas abertas + chifres)
    return (
      <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 3c-1.4 0-2.6.8-3.2 2L6.5 3.5 7 6.8C4.4 7.6 2 10.2 2 13.5c0 1.2.4 2.4 1 3.3l3.2-2.2c.3 1.4 1.2 2.6 2.5 3.3L7.5 21h9l-1.2-3.1c1.3-.7 2.2-1.9 2.5-3.3l3.2 2.2c.6-.9 1-2.1 1-3.3 0-3.3-2.4-5.9-5-6.7l.5-3.3L15.2 5c-.6-1.2-1.8-2-3.2-2Zm-2 7.5a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Zm4 0a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z"
        />
      </svg>
    );
  }
  if (kind === 'monsters') {
    // Ícone de Lobo/Monstro PvE (igual ao print do TFT!)
    return (
      <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
        <path
          fill="currentColor"
          d="M4 3l4.2 4.2A7.5 7.5 0 0 1 12 6.2c1.4 0 2.7.4 3.8 1L20 3l-.8 6.5c.5 1 .8 2.1.8 3.3 0 4.5-3.6 8.2-8 8.2s-8-3.7-8-8.2c0-1.2.3-2.3.8-3.3L4 3Zm5.2 9.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5.6 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM10 17.5h4l-2 1.8-2-1.8Z"
        />
      </svg>
    );
  }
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
  return (
    <svg viewBox="0 0 24 24" className="tft-tl-svg" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.9 5H5v1.9l5.2 5.2-1.8 1.8-1.4-1.4-1.4 1.4 2.1 2.1-2.2 2.2 1.4 1.4 2.2-2.2 2.1 2.1 1.4-1.4-1.4-1.4 1.8-1.8 1.8 1.8-1.4 1.4 1.4 1.4 2.1-2.1 2.2 2.2 1.4-1.4-2.2-2.2 2.1-2.1-1.4-1.4-1.4 1.4-1.8-1.8L19 6.9V5h-1.9L12 10.1 6.9 5Z"
      />
    </svg>
  );
}

export function StageTimelineBar({ round, phase, isPveEvent, seconds, progress, subLabel }: Props) {
  const stage = stageOfRound(round);
  const subRound = phase === 'minigame' || isPveEvent ? 4 : ((round - 1) % 3) + 1;
  const stageLabel = `${stage}-${subRound}`;
  const curStageEvent = stageEventFor(stage);

  const roundOf = (st: number, sl: number) => (st - 1) * 3 + sl;
  const nodeKind = (st: number, sl: number): TimelineNode['kind'] => {
    if (sl === 4) return stageEventFor(st);
    const r = roundOf(st, sl);
    if (r === 1) return 'bar';
    if (r === 2 || r === 3 || r === 4 || (r >= 6 && r % 2 === 0)) return 'item';
    return 'combat';
  };
  const nodeTitle = (st: number, sl: number, kind: TimelineNode['kind']): string => {
    if (kind === 'monsters') return `${st}-4 · Horda de 3 Monstros PvE (Baú de Itens + Ouro!)`;
    if (kind === 'contexto') return `${st}-4 · Minigame CONTEXTO (Prêmio Único pro 1º lugar!)`;
    if (kind === 'dragon') return st >= 7 ? `${st}-4 · BOSS DRAGÃO ANCIÃO 3D!` : `${st}-4 · BOSS DRAGÃO INFERNAL 3D!`;
    if (kind === 'lava') return `${st}-4 · Minigame 3D O CHÃO É LAVA (WASD + ESPAÇO · Eliminados podem RENASCER!)`;
    if (kind === 'hydra') return `${st}-4 · MEGA BOSS: HIDRA ABISSAL DE 3 CABEÇAS (Fogo + Gelo + Raio)!`;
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

  const stageIco =
    phase === 'minigame'
      ? curStageEvent === 'lava'
        ? '🔥'
        : '🧠'
      : isPveEvent
        ? curStageEvent === 'hydra'
          ? '🐍'
          : curStageEvent === 'dragon'
            ? '🐉'
            : '🐺'
        : '⚔️';

  const phaseText =
    subLabel ??
    (phase === 'minigame'
      ? curStageEvent === 'lava'
        ? 'LAVA 3D'
        : 'CONTEXTO'
      : isPveEvent
        ? curStageEvent === 'hydra'
          ? phase === 'combat'
            ? 'BOSS HIDRA'
            : 'PREP HIDRA'
          : curStageEvent === 'dragon'
            ? phase === 'combat'
              ? 'BOSS DRAGÃO'
              : 'PREP DRAGÃO'
            : phase === 'combat'
              ? 'MONSTROS'
              : 'PREP PvE'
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
      data-phase={
        isPveEvent
          ? curStageEvent === 'hydra'
            ? 'hydra'
            : curStageEvent === 'dragon'
              ? 'dragon'
              : 'monsters'
          : phase === 'minigame' && curStageEvent === 'lava'
            ? 'lava'
            : phase
      }
      data-warn={warn || undefined}
      data-urgent={urgent || undefined}
      aria-label={`Estágio ${stageLabel}`}
    >
      <div className="tft-timeline__body">
        <div className="tft-timeline__stage" title={`Estágio ${stage} · Rodada ${subRound} de 4`}>
          <span className="tft-timeline__stage-ico" aria-hidden="true">
            {stageIco}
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
