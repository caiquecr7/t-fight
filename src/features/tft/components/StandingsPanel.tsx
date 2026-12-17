// Barra lateral estilo TFT do LoL (até 12 jogadores):
// - Ordenada por HP decrescente (eliminados no final).
// - Cada jogador aparece compacto: número da vida + foto/avatar redondo com anel radial de HP + bolinha do nível no canto.
// - Micro-indicador ⚔️ / 👻 no seu oponente da rodada e clique na foto para espionar (scouting).
// - Ao segurar o mouse sobre qualquer jogador por 1,5s, abre o Relatório da Última Luta (de cima pra baixo: maior dano -> menor dano)!

import { useContext, useEffect, useRef, useState } from 'react';
import { AvatarContext } from '../../../ui/avatar';
import { imageFor } from '../../../ui/images';
import { streakBonusFor } from '../economy/economy';
import type { LastFightRecap } from '../battle/types';
import type { RoundPairing } from '../battle/matchmaking';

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

const HOVER_RECAP_DELAY_MS = 500;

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
  /** Personagem líder (fallback visual se o jogador não tiver foto/emoji no AvatarContext). */
  leadCharId?: string;
  /** Relatório de dano por boneco da última luta (ordenado do maior pro menor dano). */
  lastFightRecap?: LastFightRecap | null;
}

export interface DuelCombatStatus {
  aId: string;
  bId: string;
  bIsGhost: boolean;
  finished: boolean;
  winnerSide: 0 | 1;
  dmg: number;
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
  /** Clique na foto de um jogador para assistir/espionar o tabuleiro/luta dele. */
  onSelectDuel?: (duelAnchorId: string) => void;
  /** Status ao vivo de cada duelo durante a fase de combate (AO VIVO vs WIN / -dano). */
  duelStatuses?: readonly DuelCombatStatus[];
}

function fmtDmg(n: number): string {
  return Math.round(n).toLocaleString('pt-BR');
}

export function StandingsPanel({
  players,
  pairings,
  myId,
  startHp,
  showReady = false,
  activeViewId,
  isScouting = false,
  onReturnHome,
  onSelectDuel,
  duelStatuses,
}: Props) {
  const avatars = useContext(AvatarContext);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [recapOpenId, setRecapOpenId] = useState<string | null>(null);
  const [recapY, setRecapY] = useState<number>(180);
  const timerRef = useRef<number | null>(null);

  const clearHoverTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearHoverTimer(), []);

  // Identifica o adversário atual do jogador (para borda roxa + micro-badge ⚔️ / 👻 estilo TFT do LoL)
  let myOppId: string | null = null;
  let myOppIsGhost = false;
  for (const pair of pairings) {
    if (pair.a === myId) {
      myOppId = pair.b;
      myOppIsGhost = pair.bIsGhost;
      break;
    }
    if (!pair.bIsGhost && pair.b === myId) {
      myOppId = pair.a;
      myOppIsGhost = false;
      break;
    }
  }

  // Mapa de status de combate ao vivo por jogador
  const statusByPlayer = new Map<string, { live: boolean; kind?: 'win' | 'lose'; dmg?: number }>();
  if (duelStatuses) {
    for (const s of duelStatuses) {
      if (!s.finished) {
        statusByPlayer.set(s.aId, { live: true });
        if (!s.bIsGhost) statusByPlayer.set(s.bId, { live: true });
      } else {
        statusByPlayer.set(
          s.aId,
          s.winnerSide === 0 ? { live: false, kind: 'win' } : { live: false, kind: 'lose', dmg: s.dmg },
        );
        if (!s.bIsGhost) {
          statusByPlayer.set(
            s.bId,
            s.winnerSide === 1 ? { live: false, kind: 'win' } : { live: false, kind: 'lose', dmg: s.dmg },
          );
        }
      }
    }
  }

  // Ordenação estilo TFT do LoL: vivos do maior pro menor HP; eliminados embaixo (mais recente primeiro)
  const sorted = players.slice().sort((a, b) => {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (a.eliminated && b.eliminated) return b.eliminatedOrder - a.eliminatedOrder;
    return b.hp - a.hp || b.level - a.level || a.nome.localeCompare(b.nome);
  });

  const isCompact = sorted.length > 8;
  const ringR = 20;
  const ringC = 2 * Math.PI * ringR;
  const chargeR = 23;
  const chargeC = 2 * Math.PI * chargeR;

  const handleEnter = (p: StandingEntry, el: HTMLElement) => {
    clearHoverTimer();
    const rect = el.getBoundingClientRect();
    const centerY = rect.top + rect.height / 2;
    setHoverId(p.id);
    setRecapOpenId((cur) => (cur === p.id ? cur : null));
    setRecapY(centerY);
    timerRef.current = window.setTimeout(() => {
      setRecapOpenId(p.id);
      timerRef.current = null;
    }, HOVER_RECAP_DELAY_MS);
  };

  const handleLeave = () => {
    clearHoverTimer();
    setHoverId(null);
    setRecapOpenId(null);
  };

  const recapPlayer = recapOpenId ? sorted.find((p) => p.id === recapOpenId) ?? null : null;
  const recap = recapPlayer?.lastFightRecap ?? null;
  const maxUnitDmg = recap?.units.length ? Math.max(1, ...recap.units.map((u) => u.dmg)) : 1;
  const totalUnitDmg = recap?.units.reduce((acc, u) => acc + u.dmg, 0) ?? 0;

  // Garante que o popover nunca vaze pra fora da tela verticalmente
  const clampedTop =
    typeof window !== 'undefined'
      ? Math.max(76, Math.min(window.innerHeight - 310, recapY - 96))
      : 140;

  return (
    <aside
      className="tft-lol-rail"
      data-compact={isCompact || undefined}
      aria-label="Placar de jogadores"
    >
      {isScouting && onReturnHome && (
        <button
          type="button"
          className="tft-lol-return"
          onClick={onReturnHome}
          title="Voltar para o seu tabuleiro (Atalho: Espaço)"
        >
          ↩ Voltar
        </button>
      )}

      <div className="tft-lol-list">
        {sorted.map((p) => {
          const isMe = p.id === myId;
          const isOpp = !p.eliminated && p.id === myOppId;
          const isViewing = activeViewId === p.id;
          const isHovered = hoverId === p.id;
          const isCharging = isHovered && recapOpenId !== p.id;
          // Dourado em você, roxo no seu adversário atual, vermelho nos demais vivos e cinza nos eliminados!
          const color = p.eliminated ? '#475569' : isMe ? '#facc15' : isOpp ? '#a855f7' : '#ef4444';
          const hpFrac = p.eliminated ? 0 : Math.max(0, Math.min(1, p.hp / Math.max(1, startHp)));
          const dashOffset = ringC * (1 - hpFrac);
          const combatSt = statusByPlayer.get(p.id);

          const avatarVal = avatars[p.id];
          const isPhoto = Boolean(avatarVal && avatarVal.startsWith('data:'));
          const leadSrc = !avatarVal && p.leadCharId ? imageFor(p.leadCharId) : null;
          const clickable = Boolean(onSelectDuel);

          return (
            <button
              key={p.id}
              type="button"
              className="tft-lol-row"
              style={{ '--p-color': color } as React.CSSProperties}
              data-me={isMe || undefined}
              data-dead={p.eliminated || undefined}
              data-viewing={isViewing || undefined}
              data-opp={isOpp || undefined}
              data-hover={isHovered || undefined}
              data-charging={isCharging || undefined}
              disabled={!clickable}
              onClick={() => clickable && onSelectDuel?.(isMe ? myId : p.id)}
              onMouseEnter={(e) => handleEnter(p, e.currentTarget)}
              onMouseLeave={handleLeave}
            >
              {/* Nome rápido aparece discretamente no hover antes do relatório abrir */}
              {isHovered && recapOpenId !== p.id && (
                <span className="tft-lol-nametag">
                  {p.nome}
                  {p.streak >= 2 && <em className="tft-lol-st tft-lol-st--w"> 🔥{p.streak}</em>}
                  {p.streak <= -2 && <em className="tft-lol-st tft-lol-st--l"> 💀{Math.abs(p.streak)}</em>}
                </span>
              )}

              {/* Coluna esquerda: indicador de oponente/luta + HP */}
              <div className="tft-lol-hpcol">
                {combatSt?.live ? (
                  <span className="tft-lol-live-dot" title="Em combate agora" />
                ) : combatSt?.kind === 'win' ? (
                  <span className="tft-lol-res tft-lol-res--win">W</span>
                ) : combatSt?.kind === 'lose' ? (
                  <span className="tft-lol-res tft-lol-res--lose">
                    {combatSt.dmg ? `-${combatSt.dmg}` : 'L'}
                  </span>
                ) : isOpp ? (
                  <span
                    className="tft-lol-opp-ico"
                    title={myOppIsGhost ? 'Você enfrenta o Fantasma deste jogador' : 'Seu adversário nesta rodada'}
                  >
                    {myOppIsGhost ? '👻' : '⚔️'}
                  </span>
                ) : null}

                <span
                  className="tft-lol-hp"
                  data-low={!p.eliminated && hpFrac <= 0.25 ? true : undefined}
                >
                  {p.eliminated ? '💀' : p.hp}
                </span>
              </div>

              {/* Avatar circular com anel radial de HP + anel de carga 1,5s + badge de nível */}
              <div className="tft-lol-orb">
                <svg className="tft-lol-rings" viewBox="0 0 50 50" aria-hidden="true">
                  {/* Trilha escura do anel de HP */}
                  <circle className="tft-lol-ring-bg" cx="25" cy="25" r={ringR} />
                  {/* Progresso radial do HP */}
                  <circle
                    className="tft-lol-ring-hp"
                    cx="25"
                    cy="25"
                    r={ringR}
                    strokeDasharray={ringC}
                    strokeDashoffset={dashOffset}
                  />
                  {/* Halo de carregamento 1,5s ao passar o mouse */}
                  {isCharging && (
                    <circle
                      key={`chg-${p.id}`}
                      className="tft-lol-ring-charge keep-motion"
                      cx="25"
                      cy="25"
                      r={chargeR}
                      strokeDasharray={chargeC}
                      strokeDashoffset={chargeC}
                    />
                  )}
                </svg>

                <div className="tft-lol-face">
                  {isPhoto ? (
                    <img src={avatarVal} alt={p.nome} draggable={false} />
                  ) : avatarVal ? (
                    <span className="tft-lol-emoji">{avatarVal}</span>
                  ) : leadSrc ? (
                    <img src={leadSrc} alt={p.nome} draggable={false} />
                  ) : (
                    <span className="tft-lol-mono">{p.nome.trim().slice(0, 1).toUpperCase() || '?'}</span>
                  )}
                </div>

                {showReady && p.ready && !p.eliminated && (
                  <span className="tft-lol-ready" title="Pronto para o combate">
                    ✓
                  </span>
                )}

                <span className="tft-lol-lvl" title={`Nível ${p.level}`}>
                  {p.level}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Popover flutuante de Relatório de Dano da Última Luta (abre após 1,5s de hover!) */}
      {recapPlayer && (
        <div
          className="tft-lol-recap keep-motion"
          style={{ top: `${Math.round(clampedTop)}px` }}
          role="tooltip"
        >
          <div className="tft-lol-recap__head">
            <div className="tft-lol-recap__who">
              <strong>{recapPlayer.nome}</strong>
              <span className="tft-lol-recap__meta">
                Nv.{recapPlayer.level} · 🪙{recapPlayer.gold}
                {!recapPlayer.eliminated && recapPlayer.streak >= 2 && (
                  <em
                    className="tft-lol-st tft-lol-st--w"
                    title={`Win Streak (+${streakBonusFor(recapPlayer.streak)}g)`}
                  >
                    {' '}
                    🔥{recapPlayer.streak}
                  </em>
                )}
                {!recapPlayer.eliminated && recapPlayer.streak <= -2 && (
                  <em
                    className="tft-lol-st tft-lol-st--l"
                    title={`Lose Streak (+${streakBonusFor(recapPlayer.streak)}g)`}
                  >
                    {' '}
                    💀{Math.abs(recapPlayer.streak)}
                  </em>
                )}
              </span>
            </div>
            {recap && (
              <span className="tft-lol-recap__res" data-win={recap.won || undefined}>
                {recap.won ? 'VITÓRIA' : 'DERROTA'}
              </span>
            )}
          </div>

          {recap && recap.units.length > 0 ? (
            <>
              <div className="tft-lol-recap__sub">
                <span>
                  Última luta (R{recap.round}) vs{' '}
                  <strong>
                    {recap.againstGhost ? '👻 ' : ''}
                    {recap.oppName}
                  </strong>
                </span>
              </div>

              <div className="tft-lol-recap__list">
                {recap.units.map((u, idx) => {
                  const pct = Math.max(4, Math.round((u.dmg / maxUnitDmg) * 100));
                  const src = imageFor(u.charId);
                  return (
                    <div
                      key={`${u.charId}-${idx}`}
                      className="tft-lol-dmg-row"
                      data-mvp={idx === 0 && u.dmg > 0 ? true : undefined}
                      data-classe={u.classe}
                    >
                      <div className="tft-lol-dmg-ico">
                        {src ? <img src={src} alt={u.nome} /> : <span>{u.nome.slice(0, 1)}</span>}
                        {u.stars > 0 && (
                          <span className="tft-lol-dmg-stars" data-star={u.stars}>
                            {'★'.repeat(u.stars)}
                          </span>
                        )}
                      </div>

                      <div className="tft-lol-dmg-mid">
                        <div className="tft-lol-dmg-name">
                          <span>
                            {idx === 0 && u.dmg > 0 ? '👑 ' : ''}
                            {u.nome}
                          </span>
                          <strong>{fmtDmg(u.dmg)}</strong>
                        </div>
                        <div className="tft-lol-dmg-track">
                          <div
                            className="tft-lol-dmg-fill"
                            style={{ width: `${u.dmg > 0 ? pct : 0}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="tft-lol-recap__foot">
                <span>Dano total da última luta</span>
                <strong>{fmtDmg(totalUnitDmg)}</strong>
              </div>
            </>
          ) : (
            <div className="tft-lol-recap__empty">
              Nenhuma luta finalizada ainda — o ranking de dano aparece assim que a primeira batalha terminar!
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
