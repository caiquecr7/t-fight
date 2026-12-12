// Placar lateral de jogadores agrupado por confronto da rodada:
// - Cada jogador tem uma cor única fixa (paleta de 12 cores vivas na faixa esquerda).
// - Duplas que estão se enfrentando ficam juntas num card com borda + mini badge ⚔️/👻 sobre a divisória (0px extras!).
// - Seu confronto sempre aparece no topo; eliminados ficam separados embaixo.
// - Modo ultra-compacto automático quando há 7 a 12 jogadores.

import type { RoundPairing } from './matchmaking';

export const PLAYER_COLORS = [
  '#38bdf8', // Azul Celeste
  '#ffd43b', // Dourado
  '#fb7185', // Rosa Coral
  '#a78bfa', // Roxo
  '#4ade80', // Verde Esmeralda
  '#fb923c', // Laranja
  '#22d3ee', // Ciano Neon
  '#f472b6', // Magenta
  '#a3e635', // Lima
  '#60a5fa', // Azul Royal
  '#facc15', // Amarelo
  '#2dd4bf', // Turquesa
] as const;

export interface StandingEntry {
  id: string;
  nome: string;
  hp: number;
  gold: number;
  level: number;
  streak: number;
  eliminated: boolean;
  eliminatedOrder: number;
  ready?: boolean;
}

interface Props {
  title: string;
  players: readonly StandingEntry[];
  pairings: readonly RoundPairing[];
  myId: string;
  startHp: number;
  showReady?: boolean;
  activeViewId?: string;
  isScouting?: boolean;
  onReturnHome?: () => void;
  /** Clique no bloco inteiro de um confronto para assistir/espionar aquele duelo. */
  onSelectDuel?: (duelAnchorId: string) => void;
}

export function StandingsPanel({
  title,
  players,
  pairings,
  myId,
  startHp,
  showReady = false,
  activeViewId,
  isScouting = false,
  onReturnHome,
  onSelectDuel,
}: Props) {
  const colorById = new Map<string, string>();
  players.forEach((p, idx) => colorById.set(p.id, PLAYER_COLORS[idx % PLAYER_COLORS.length]));

  const byId = new Map(players.map((p) => [p.id, p]));
  const alivePairings = pairings.filter((pair) => {
    const a = byId.get(pair.a);
    const b = byId.get(pair.b);
    return a && !a.eliminated && b && !b.eliminated;
  });

  // Seu confronto sempre no topo!
  const sortedPairings = alivePairings.slice().sort((p1, p2) => {
    const mine1 = p1.a === myId || (!p1.bIsGhost && p1.b === myId) ? 0 : 1;
    const mine2 = p2.a === myId || (!p2.bIsGhost && p2.b === myId) ? 0 : 1;
    return mine1 - mine2;
  });

  const pairedAliveIds = new Set<string>();
  for (const pair of sortedPairings) {
    pairedAliveIds.add(pair.a);
    if (!pair.bIsGhost) pairedAliveIds.add(pair.b);
  }
  const unpairedAlive = players.filter((p) => !p.eliminated && !pairedAliveIds.has(p.id));
  const eliminated = players
    .filter((p) => p.eliminated)
    .sort((a, b) => b.eliminatedOrder - a.eliminatedOrder);

  const isMany = players.length > 6;

  const renderRow = (p: StandingEntry, isGhostClone = false) => {
    const color = colorById.get(p.id) ?? '#38bdf8';
    const isMe = p.id === myId && !isGhostClone;
    return (
      <div
        key={isGhostClone ? `${p.id}-ghost` : p.id}
        className="tft-st-row"
        style={{ '--p-color': color } as React.CSSProperties}
        data-me={isMe || undefined}
        data-dead={p.eliminated || undefined}
        data-ghost={isGhostClone || undefined}
      >
        <div className="tft-standings__top">
          <span className="tft-standings__name">
            <span className="tft-st-dot" />
            {p.eliminated ? '💀 ' : isGhostClone ? '👻 ' : showReady && p.ready ? '✅ ' : ''}
            {p.nome}
          </span>
          <span className="tft-standings__meta">
            Nv.{p.level} · 🪙{p.gold}
            {p.streak >= 2 && ` 🔥${p.streak}`}
            {p.streak <= -2 && ` ❄️${Math.abs(p.streak)}`}
          </span>
        </div>
        <div className="tft-standings__hpbar">
          <div className="tft-standings__hpfill" style={{ width: `${Math.max(0, Math.min(100, (p.hp / startHp) * 100))}%` }} />
          <span className="tft-standings__hpval">{p.hp}</span>
        </div>
      </div>
    );
  };

  return (
    <aside className="tft-standings" data-many={isMany || undefined} aria-label="Confrontos e placar de vida">
      {isScouting && onReturnHome ? (
        <button
          type="button"
          className="tft-st-return-btn"
          onClick={onReturnHome}
          title="Voltar para o seu tabuleiro (Atalho: Espaço)"
        >
          ↩ Voltar pro meu campo
        </button>
      ) : (
        <div className="tft-panel-head">{title}</div>
      )}
      <div className="tft-st-groups">
        {sortedPairings.map((pair, idx) => {
          const pA = byId.get(pair.a);
          const pB = byId.get(pair.b);
          if (!pA || !pB) return null;
          const isMyDuel = pA.id === myId || (!pair.bIsGhost && pB.id === myId);
          const isViewingDuel = activeViewId === pA.id || (!pair.bIsGhost && activeViewId === pB.id);
          const clickable = Boolean(onSelectDuel);
          return (
            <div
              key={`${pair.a}-${pair.b}-${idx}`}
              className="tft-st-match"
              data-mine={isMyDuel || undefined}
              data-viewing={isViewingDuel || undefined}
              data-clickable={clickable || undefined}
              onClick={clickable ? () => onSelectDuel?.(isMyDuel ? myId : pA.id) : undefined}
              title={clickable ? (isMyDuel ? 'Voltar pro seu duelo' : `Assistir ${pA.nome} × ${pB.nome}`) : undefined}
            >
              {renderRow(pA)}
              <div className="tft-st-vs" aria-hidden="true">
                <span>{pair.bIsGhost ? '👻' : '⚔️'}</span>
              </div>
              {renderRow(pB, pair.bIsGhost)}
            </div>
          );
        })}

        {unpairedAlive.map((p) => (
          <div key={p.id} className="tft-st-match">
            {renderRow(p)}
          </div>
        ))}

        {eliminated.length > 0 && (
          <div className="tft-st-dead-list">
            {eliminated.map((p) => renderRow(p))}
          </div>
        )}
      </div>
    </aside>
  );
}
