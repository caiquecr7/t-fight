// Partida Online Multiplayer do T-Fight TFT 3D (Leilão Online + Arena 3D sincronizada + Timer + Scouting ao vivo!).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Character } from '../engine/characters';
import { CLASSES, displayStats, tierOf, TIER_NAME, type Tier } from '../engine/classes';
import type { Command, CommandResult, RoomView } from '../shared/protocol';
import { ClassIcon } from '../ui/battleFx';
import { initials } from '../ui/field';
import { imageFor } from '../ui/images';
import { LotCard } from '../ui/LotCard';
import { play as playSound, setMuted, useMuted } from '../ui/sound';
import { Arena3D } from './Arena3D';
import { maxBidFor, minNextBid, TFT_AUCTION_TEAM_SIZE } from './auction';
import {
  baseIncomeForStage,
  computeInterest,
  countCopiesInPlay,
  demandStatusFor,
  sellValueOf,
  shopOddsFor,
  shopProgressFor,
  stageOfRound,
  streakBonusFor,
  TFT_BENCH_SLOTS,
  TFT_MAX_LEVEL,
  TFT_REROLL_COST,
  TFT_XP_COST,
  TFT_XP_GAIN,
  wouldMergeOnBuy,
  XP_TO_NEXT,
} from './economy';
import { computeSynergies, createBattleState, stepBattle, SYNERGY_INFO, unitRangeOf, type BenchPiece, type StarLevel, type TeamSide } from './engine';
import { isPlayerHex, type HexCoord } from './hex';
import { findMatchupFor } from './matchmaking';
import { mirrorBoardPieces, type TftOnlineCombatMatch, type TftOnlinePublicPlayer, type TftOnlineView } from './onlineRoom';
import { CLASS_BASE_ULT, getHeroPower, SUPER_POWERS, type PowerId } from './powers';
import { OvertimeBanner, type OvertimeNotice } from './OvertimeBanner';
import { StandingsPanel } from './StandingsPanel';
import '../styles/tft.css';

interface Props {
  view: RoomView;
  tft: TftOnlineView;
  send: (cmd: Command) => Promise<CommandResult>;
  onGoHome: () => void;
  onCloseRoom?: () => Promise<void> | void;
}

/** Relógio local sincronizado com `view.agora` do servidor para contagens suaves. */
function useServerNow(serverAgora: number): number {
  const [offset, setOffset] = useState(() => serverAgora - Date.now());
  const [now, setNow] = useState(serverAgora);
  useEffect(() => {
    setOffset(serverAgora - Date.now());
    setNow(serverAgora);
  }, [serverAgora]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + offset), 120);
    return () => window.clearInterval(id);
  }, [offset]);
  return now;
}

export function TftOnlineMatch({ view, tft, send, onGoHome, onCloseRoom }: Props) {
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const requestClose = view.voce?.host && onCloseRoom ? () => setConfirmClose(true) : undefined;

  return (
    <>
      {tft.subfase === 'leilao' && tft.auction ? (
        <TftOnlineAuction view={view} tft={tft} send={send} onGoHome={onGoHome} onCloseRoom={requestClose} />
      ) : (
        <TftOnlineArena view={view} tft={tft} send={send} onGoHome={onGoHome} onCloseRoom={requestClose} />
      )}
      {confirmClose && (
        <div
          className="tft-confirm-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="match-close-room-title"
          onClick={() => !closing && setConfirmClose(false)}
        >
          <div className="tft-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="match-close-room-title">Fechar sala {view.code}?</h3>
            <p>A partida será encerrada imediatamente para todos os jogadores na sala e não será possível voltar.</p>
            <div className="tft-confirm-modal__actions">
              <button
                type="button"
                className="tft-hex-btn tft-hex-btn--secondary"
                onClick={() => setConfirmClose(false)}
                disabled={closing}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="tft-hex-btn tft-hex-btn--danger"
                disabled={closing}
                onClick={async () => {
                  if (!onCloseRoom || closing) return;
                  setClosing(true);
                  await onCloseRoom();
                  setClosing(false);
                  setConfirmClose(false);
                }}
              >
                {closing ? 'Fechando…' : 'Sim, fechar sala'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ============================================================================
// 1. LEILÃO INICIAL ONLINE (todos na sala dão lance juntos em tempo real!)
// ============================================================================

function TftOnlineAuction({ view, tft, send, onGoHome, onCloseRoom }: Props) {
  const muted = useMuted();
  const now = useServerNow(view.agora);
  const auc = tft.auction!;
  const myId = view.voce?.id ?? '';
  const isHost = Boolean(view.voce?.host);
  const me = auc.players.find((p) => p.id === myId) ?? null;
  const lot = auc.lot;

  const [exitingLot, setExitingLot] = useState<{ index: number; char: Character } | null>(null);
  const prevLotRef = useRef<{ index: number; char: Character } | null>(null);

  useEffect(() => {
    if (!lot) return;
    if (prevLotRef.current && prevLotRef.current.index !== lot.index) {
      setExitingLot(prevLotRef.current);
      const id = window.setTimeout(() => setExitingLot(null), 550);
      prevLotRef.current = { index: lot.index, char: lot.char };
      return () => window.clearTimeout(id);
    }
    prevLotRef.current = { index: lot.index, char: lot.char };
  }, [lot?.index, lot?.char]);

  const meFull = !me || me.team.length >= TFT_AUCTION_TEAM_SIZE;
  const mePassed = Boolean(lot?.passed.includes(myId));
  const meLeading = Boolean(lot && lot.bidderId === myId);
  const nextMin = lot ? minNextBid(lot) : 1;
  const myCap = me ? maxBidFor(me) : 0;

  const remMs = auc.lotDeadline ? Math.max(0, auc.lotDeadline - now) : 0;
  const timerRatio = Math.max(0, Math.min(1, remMs / Math.max(1000, auc.lotMs)));
  const leaderName = lot?.bidderId ? auc.players.find((p) => p.id === lot.bidderId)?.nome : null;

  const mySynergies = useMemo(() => computeSynergies((me?.team ?? []).map((char) => ({ char }))), [me?.team]);

  const synergyHint = useMemo(() => {
    if (!lot || !me || meFull) return null;
    const sameClass = me.team.filter((c) => c.classe === lot.char.classe).length;
    if (sameClass === 0) return null;
    const nextCount = sameClass + 1;
    const info = SYNERGY_INFO[lot.char.classe];
    const clsName = CLASSES[lot.char.classe].nome;
    if (nextCount === info.thresholds[0]) return `⚡ Ativa ${clsName} (${nextCount}/${info.thresholds[2]}): ${info.desc1}`;
    if (nextCount > info.thresholds[0]) return `🔥 Avança ${clsName} (${nextCount}/${info.thresholds[2]})!`;
    return null;
  }, [lot, me, meFull]);

  const bidButtons = lot?.bidderId
    ? [
        { label: `+1 (🪙 ${nextMin})`, amount: nextMin },
        { label: `+2 (🪙 ${lot.bid + 2})`, amount: lot.bid + 2 },
        { label: `+5 (🪙 ${lot.bid + 5})`, amount: lot.bid + 5 },
      ]
    : [
        { label: `Abrir 🪙 1`, amount: 1 },
        { label: `Dar 🪙 2`, amount: 2 },
        { label: `Dar 🪙 5`, amount: 5 },
      ];

  function handleBid(amount: number) {
    playSound('lance');
    void send({ t: 'tftLance', valor: amount });
  }

  return (
    <div className="tfta-root">
      <header className="tfta-topbar">
        <div className="tft-brand">
          <span className="tft-brand__logo">T-FIGHT</span>
          <span className="tft-brand__tag">ONLINE · SALA {view.code}</span>
          <span className="tft-pill">Lote {(lot?.index ?? 0) + 1}/{auc.totalDeck}</span>
        </div>

        <div className="tfta-rarities" title="Cartas restantes no Leilão (Tiriça & Comum + 3% Raro)">
          <span className="tfta-rar tfta-rar--tirica">⚪ {auc.remainingRarities.tirica}</span>
          <span className="tfta-rar tfta-rar--comum">🟢 {auc.remainingRarities.comum}</span>
          <span className="tfta-rar tfta-rar--raro">🟠 {auc.remainingRarities.raro}</span>
        </div>

        <div className="tft-controls">
          {me && <span className="tft-gold-pill">🪙 {me.gold}</span>}
          {isHost && (
            <button type="button" className="tft-chip-btn" onClick={() => void send({ t: 'tftPularLeilao' })}>
              ⏭ Pular Leilão
            </button>
          )}
          {onCloseRoom && (
            <button type="button" className="tft-chip-btn tft-chip-btn--danger" onClick={() => void onCloseRoom()}>
              ✕ Fechar sala
            </button>
          )}
          <button type="button" className="tft-chip-btn" onClick={onGoHome}>
            🏠 Início
          </button>
          <button type="button" className="tft-chip-btn" onClick={() => setMuted(!muted)}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      <div className="tfta-layout" data-many={auc.players.length > 6 || undefined}>
        <aside className="tfta-panel tfta-players">
          <div className="tft-panel-head">Mesa ({auc.players.length} jogadores)</div>
          <div className="tfta-player-list" data-many={auc.players.length > 6 || undefined}>
            {auc.players.map((p) => {
              const leading = lot?.bidderId === p.id;
              const passed = Boolean(lot?.passed.includes(p.id));
              const full = p.team.length >= TFT_AUCTION_TEAM_SIZE;
              return (
                <div
                  key={p.id}
                  className="tfta-player tfta-player--compact"
                  data-me={p.id === myId || undefined}
                  data-leader={leading || undefined}
                  data-passed={passed || undefined}
                >
                  <div className="tfta-player__meta">
                    <div className="tfta-player__head">
                      <strong>
                        {leading && '👑 '}
                        {p.nome}
                        {p.id === myId && <span className="tfta-me-tag">você</span>}
                      </strong>
                      <span className="tfta-player__gold">🪙 {p.gold}</span>
                    </div>
                    <div className="tfta-player__status">
                      <span>{p.team.length}/{TFT_AUCTION_TEAM_SIZE}</span>
                      {full ? (
                        <span className="tfta-badge tfta-badge--done">✅</span>
                      ) : leading ? (
                        <span className="tfta-badge tfta-badge--lead">Líder</span>
                      ) : passed ? (
                        <span className="tfta-badge tfta-badge--pass">Passou</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="tfta-player__slots">
                    {Array.from({ length: TFT_AUCTION_TEAM_SIZE }, (_, idx) => {
                      const c = p.team[idx];
                      if (!c) return <div key={idx} className="tfta-mini-slot tfta-mini-slot--empty" />;
                      return (
                        <div key={`${c.id}-${idx}`} className="tfta-mini-slot" data-tier={tierOf(c.ovr)} title={`${c.nome} (${c.ovr})`}>
                          <img src={imageFor(c.id)} alt={c.nome} />
                          <span className="tfta-mini-slot__ovr">{c.ovr}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        <main className="tfta-stage">
          {synergyHint && <div className="tfta-synergy-alert">{synergyHint}</div>}
          <div className="tfta-card-arena tfta-card-arena--lg">
            {exitingLot && <LotCard key={`exit-${exitingLot.index}`} char={exitingLot.char} exiting />}
            {lot && <LotCard key={`lot-${lot.index}`} char={lot.char} />}
          </div>

          {lot && !auc.done && (
            <div className="tfta-bidbox tfta-bidbox--compact">
              <div className="tfta-timer">
                <div className="tfta-timer__fill" style={{ width: `${(timerRatio * 100).toFixed(1)}%` }} />
              </div>
              <div className="tfta-bidbox__row">
                <div className="tfta-bidbox__lead">
                  <span className="tfta-bidbox__label">{leaderName ? `👑 ${leaderName}` : 'Sem lances'}</span>
                  <strong className="tfta-bidbox__value">{lot.bidderId ? `🪙 ${lot.bid}` : '🪙 1'}</strong>
                </div>

                {!me ? (
                  <div className="tfta-wait-msg">👀 Assistindo ao leilão</div>
                ) : (
                  <div className="tfta-bidbox__actions">
                    {bidButtons.map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        className="tfta-bid-btn"
                        disabled={meFull || meLeading || mePassed || btn.amount < nextMin || btn.amount > myCap}
                        onClick={() => handleBid(btn.amount)}
                      >
                        {btn.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="tfta-pass-btn"
                      disabled={meFull || meLeading || mePassed}
                      onClick={() => void send({ t: 'tftPassar' })}
                    >
                      Passar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

        <aside className="tfta-panel tfta-right">
          <div className="tft-panel-head">Seu Time ({me?.team.length ?? 0}/{TFT_AUCTION_TEAM_SIZE})</div>
          {!me || me.team.length === 0 ? (
            <p className="tft-muted">{me ? 'Dê lance para arrematar suas 3 cartas iniciais.' : 'Modo espectador ativo.'}</p>
          ) : (
            <ul className="tfta-myteam">
              {me.team.map((c, idx) => (
                <li key={`${c.id}-${idx}`} className="tfta-myteam__item" data-tier={tierOf(c.ovr)}>
                  <img src={imageFor(c.id)} alt={c.nome} className="tfta-myteam__img" />
                  <div className="tfta-myteam__info">
                    <div className="tfta-myteam__top">
                      <strong>{c.nome}</strong>
                      <span className="tfta-myteam__ovr">{c.ovr}</span>
                    </div>
                    <div className="tfta-myteam__cls" data-classe={c.classe}>
                      <ClassIcon classe={c.classe} />
                      <span>{CLASSES[c.classe].nome}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="tft-panel-head" style={{ marginTop: 14 }}>Suas Sinergias</div>
          {mySynergies.length === 0 ? (
            <p className="tft-muted">Arremate cartas da mesma classe para ativar bônus no TFT.</p>
          ) : (
            <ul className="tft-syn-list">
              {mySynergies.map((s) => (
                <li key={s.classe} className="tft-syn-item" data-tier={s.tier}>
                  <span className="tft-syn-icon" data-classe={s.classe}>
                    <ClassIcon classe={s.classe} />
                  </span>
                  <div className="tft-syn-text">
                    <div className="tft-syn-top">
                      <strong>{s.nome}</strong>
                      <span className="tft-syn-count">{s.count}/6</span>
                    </div>
                    <small>{s.desc}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

// ============================================================================
// 2. ARENA 3D ONLINE (Timer sincronizado + Combate determinístico + Scouting!)
// ============================================================================

function TftOnlineArena({ view, tft, send, onGoHome, onCloseRoom }: Props) {
  const muted = useMuted();
  const now = useServerNow(view.agora);
  const myId = view.voce?.id ?? '';
  const me = tft.players.find((p) => p.id === myId) ?? null;

  // Jogador sendo visualizado na Arena 3D (por padrão você mesmo; clique em qualquer amigo no placar pra espionar!)
  const [scoutId, setScoutId] = useState<string | null>(null);
  const activeViewId = scoutId && tft.players.some((p) => p.id === scoutId) ? scoutId : me?.id ?? tft.players[0]?.id ?? '';
  const isScouting = Boolean(me && activeViewId !== me.id);
  const viewedPlayer: TftOnlinePublicPlayer | null = tft.players.find((p) => p.id === activeViewId) ?? tft.players[0] ?? null;

  const [showPoolModal, setShowPoolModal] = useState(false);
  const [forceAwakenOpen, setForceAwakenOpen] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<{
    char: Character;
    stars: StarLevel;
    x: number;
    y: number;
    uid?: string;
    team?: TeamSide;
    onBoard?: boolean;
  } | null>(null);
  const [draggingBench, setDraggingBench] = useState<{ piece: BenchPiece; startX: number; startY: number } | null>(null);
  const [overSellFromBench, setOverSellFromBench] = useState(false);
  const [draggingBoard, setDraggingBoard] = useState<{ uid: string; char: Character; stars: StarLevel; x: number; y: number } | null>(null);
  const [localCombatEnded, setLocalCombatEnded] = useState<TeamSide | null>(null);
  const [overtime, setOvertime] = useState<OvertimeNotice | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const shopDockRef = useRef<HTMLDivElement | null>(null);
  const benchRowRef = useRef<HTMLDivElement | null>(null);
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const arenaRef = useRef<Arena3D | null>(null);

  const sendRef = useRef(send);
  sendRef.current = send;
  const meRef = useRef(me);
  meRef.current = me;
  const subfaseRef = useRef(tft.subfase);
  subfaseRef.current = tft.subfase;
  const isScoutingRef = useRef(isScouting);
  isScoutingRef.current = isScouting;
  const serverNowRef = useRef(now);
  serverNowRef.current = now;

  const pointInEl = (el: HTMLElement | null, x: number, y: number): boolean => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  const handleMoveBoardPiece = useCallback((uid: string, toHex: HexCoord) => {
    if (subfaseRef.current !== 'prep' || isScoutingRef.current) return;
    void sendRef.current({ t: 'tftMoverPeca', uid, toHex });
  }, []);

  const handleBoardDropClient = useCallback((uid: string, clientX: number, clientY: number): boolean => {
    if (subfaseRef.current !== 'prep' || isScoutingRef.current) return false;
    if (pointInEl(shopDockRef.current, clientX, clientY)) {
      playSound('compra');
      void sendRef.current({ t: 'tftVender', uid, onBoard: true });
      return true;
    }
    if (pointInEl(benchRowRef.current, clientX, clientY)) {
      if ((meRef.current?.bench.length ?? 0) >= TFT_BENCH_SLOTS) return true;
      playSound('carta');
      void sendRef.current({ t: 'tftRecolherPeca', uid });
      return true;
    }
    return false;
  }, []);

  // Inicializa a Arena 3D uma única vez
  useEffect(() => {
    const host = canvasHostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) return;
    const arena = new Arena3D(host, overlay, {
      onSelectUnit: () => {},
      onHoverUnit: (info) => {
        setHoveredCard(
          info
            ? { char: info.char, stars: info.stars, x: info.x, y: info.y, uid: info.uid, team: info.team, onBoard: true }
            : null,
        );
      },
      onBoardDragState: (info) => {
        if (isScoutingRef.current) return;
        setDraggingBoard(info);
        if (info) setHoveredCard(null);
      },
      onBoardDropClient: handleBoardDropClient,
      onMoveBoardPiece: handleMoveBoardPiece,
      onSendToBench: (uid) => {
        if (subfaseRef.current === 'prep' && !isScoutingRef.current) {
          void sendRef.current({ t: 'tftRecolherPeca', uid });
        }
      },
      onBattleEnd: (winner) => {
        setLocalCombatEnded(winner);
        setOvertime(null);
        playSound(winner === 0 ? 'vitoria' : 'derrota');
      },
      onOvertime: (tier, bonusPct, atSec) => {
        setOvertime({ tier, bonusPct, atSec });
      },
    });
    arenaRef.current = arena;
    return () => {
      arena.dispose();
      arenaRef.current = null;
    };
  }, [handleBoardDropClient, handleMoveBoardPiece]);

  // Encontra o oponente / combate do jogador sendo visualizado (você ou o amigo que está espionando!)
  const viewedMatchup = useMemo(() => findMatchupFor(tft.pairings, activeViewId), [tft.pairings, activeViewId]);
  const viewedOpp = useMemo(
    () => tft.players.find((p) => p.id === viewedMatchup?.opponentId) ?? null,
    [tft.players, viewedMatchup?.opponentId],
  );
  const viewedCombat: TftOnlineCombatMatch | null = useMemo(() => {
    if (tft.subfase !== 'combat') return null;
    return (
      tft.combats.find((c) => c.aId === activeViewId || (!c.bIsGhost && c.bId === activeViewId)) ??
      tft.combats[0] ??
      null
    );
  }, [tft.subfase, tft.combats, activeViewId]);

  const viewedCombatRef = useRef<TftOnlineCombatMatch | null>(null);
  viewedCombatRef.current = viewedCombat;

  // Sincroniza peças na preparação
  useEffect(() => {
    if (tft.subfase !== 'prep' || !viewedPlayer) return;
    setLocalCombatEnded(null);
    setOvertime(null);
    const enemyMirrored = viewedOpp ? mirrorBoardPieces(viewedOpp.board, 'opp-') : [];
    arenaRef.current?.setPrepPieces(viewedPlayer.board, enemyMirrored);
  }, [tft.subfase, viewedPlayer, viewedOpp]);

  // Inicia combate 3D determinístico 100% IDÊNTICO AO SERVIDOR (sempre boardA × boardB com o mesmo seed!).
  // Usa viewedCombatRef para NUNCA reiniciar o combate no meio da luta quando chegar uma nova RoomView do servidor!
  const activeCombatKey = viewedCombat ? `${tft.round}:${viewedCombat.id}:${isScouting ? 'scout' : 'me'}` : '';
  useEffect(() => {
    const combat = viewedCombatRef.current;
    if (tft.subfase !== 'combat' || !combat) return;
    const viewerIsB = !isScouting && !combat.bIsGhost && combat.bId === myId;
    const state = createBattleState(
      combat.boardA,
      combat.boardB,
      combat.seed,
      combat.powersA,
      combat.powersB,
    );
    const elapsedSec = Math.max(0, (serverNowRef.current - tft.phaseStartedAt) / 1000);
    const fixedStep = 1 / 60;
    const catchupSteps = Math.min(10800, Math.floor(elapsedSec / fixedStep));
    for (let i = 0; i < catchupSteps && !state.finished; i++) {
      stepBattle(state, fixedStep);
    }
    state.events = [];

    if (state.finished && state.winner !== null) {
      const reportedWinner: TeamSide = viewerIsB ? (state.winner === 0 ? 1 : 0) : state.winner;
      setLocalCombatEnded(reportedWinner);
      setOvertime(null);
    } else {
      setLocalCombatEnded(null);
      setOvertime(
        state.overtimeTier === 2
          ? { tier: 2, bonusPct: 80, atSec: 55 }
          : state.overtimeTier === 1
            ? { tier: 1, bonusPct: 40, atSec: 25 }
            : null,
      );
      if (elapsedSec < 1.2) playSound('apito');
    }
    arenaRef.current?.startCombat(state, { flipView: viewerIsB });
  }, [activeCombatKey, tft.subfase, tft.phaseStartedAt, isScouting, myId]);

  // Arraste do banco para o tabuleiro 3D (GPU translate3d sem lag)
  useEffect(() => {
    if (!draggingBench) return;
    const piece = draggingBench.piece;
    arenaRef.current?.setExternalDragHighlight(true);
    const shopRect = shopDockRef.current?.getBoundingClientRect() ?? null;
    let wasOverShop = false;
    let rafPending = false;
    let lastX = draggingBench.startX;
    let lastY = draggingBench.startY;

    const flushMove = () => {
      rafPending = false;
      if (dragGhostRef.current) {
        dragGhostRef.current.style.transform = `translate3d(${lastX}px, ${lastY}px, 0) translate(-50%, -60%)`;
      }
      arenaRef.current?.setHoveredClientPoint(lastX, lastY);
      const isOver = Boolean(shopRect && lastX >= shopRect.left && lastX <= shopRect.right && lastY >= shopRect.top && lastY <= shopRect.bottom);
      if (isOver !== wasOverShop) {
        wasOverShop = isOver;
        setOverSellFromBench(isOver);
      }
    };

    const onMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (!rafPending) {
        rafPending = true;
        window.requestAnimationFrame(flushMove);
      }
    };

    const onUp = (e: PointerEvent) => {
      const hex = arenaRef.current?.clientPointToHex(e.clientX, e.clientY);
      arenaRef.current?.setExternalDragHighlight(false);
      arenaRef.current?.setHoveredClientPoint(null, null);
      setOverSellFromBench(false);
      setDraggingBench(null);
      if (pointInEl(shopDockRef.current, e.clientX, e.clientY)) {
        playSound('compra');
        void sendRef.current({ t: 'tftVender', uid: piece.uid, onBoard: false });
        return;
      }
      if (hex && isPlayerHex(hex)) {
        playSound('carta');
        void sendRef.current({ t: 'tftColocarBanco', uid: piece.uid, targetHex: hex });
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    return () => {
      arenaRef.current?.setExternalDragHighlight(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingBench]);

  // Atalhos TFT: D (Reroll), F (XP), E (Vender)
  const activeAwakening = tft.mePendingAwakenings[0] ?? null;
  const showAwakeningModal = Boolean(activeAwakening && (tft.subfase === 'prep' || forceAwakenOpen));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !me || me.eliminated || showPoolModal || showAwakeningModal) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' && isScouting) {
        e.preventDefault();
        setScoutId(null);
      } else if (k === 'd') {
        e.preventDefault();
        playSound('carta');
        void send({ t: 'tftReroll' });
      } else if (k === 'f') {
        e.preventDefault();
        playSound('lance');
        void send({ t: 'tftComprarXp' });
      } else if (k === 'e' && hoveredCard?.uid && hoveredCard.team === 0 && tft.subfase === 'prep' && !isScouting) {
        playSound('compra');
        void send({ t: 'tftVender', uid: hoveredCard.uid, onBoard: Boolean(hoveredCard.onBoard) });
        setHoveredCard(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [me, showPoolModal, showAwakeningModal, hoveredCard, tft.subfase, isScouting, send]);

  const liveInPlayCounts = useMemo(() => {
    const rosters: Array<ReadonlyArray<{ char: Character; stars: StarLevel; progress?: number }>> = [];
    for (const p of tft.players) if (!p.eliminated) rosters.push(p.board, p.bench);
    return countCopiesInPlay(rosters);
  }, [tft.players]);

  const myBoard = me?.board ?? [];
  const myBench = me?.bench ?? [];
  const myGold = me?.gold ?? 0;
  const myLevel = me?.level ?? 3;
  const myXp = me?.xp ?? 0;
  const xpReq = XP_TO_NEXT[myLevel] ?? 0;
  const nextInterest = computeInterest(myGold);
  const { odds, focus: shopFocus } = shopOddsFor(myLevel, tft.round);
  const boardClasses = useMemo(() => new Set(myBoard.map((p) => p.char.classe)), [myBoard]);
  const viewedSynergies = useMemo(() => computeSynergies(viewedPlayer?.board ?? []), [viewedPlayer?.board]);

  const standings = useMemo(
    () =>
      tft.players
        .slice()
        .sort((a, b) => {
          if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
          if (a.eliminated && b.eliminated) return b.eliminatedOrder - a.eliminatedOrder;
          return b.hp - a.hp || b.level - a.level;
        }),
    [tft.players],
  );

  const timeLeftSec = tft.phaseDeadline ? Math.max(0, Math.ceil((tft.phaseDeadline - now) / 1000)) : 0;
  const activeDrag = draggingBoard
    ? { sellVal: sellValueOf(draggingBoard.char, draggingBoard.stars, 0) }
    : draggingBench
      ? { sellVal: sellValueOf(draggingBench.piece.char, draggingBench.piece.stars, draggingBench.piece.progress ?? 0) }
      : null;
  const overShopSell = Boolean(
    overSellFromBench || (draggingBoard && pointInEl(shopDockRef.current, draggingBoard.x, draggingBoard.y)),
  );
  const overBenchDrop = Boolean(draggingBoard && pointInEl(benchRowRef.current, draggingBoard.x, draggingBoard.y));

  const champion = tft.championId ? tft.players.find((p) => p.id === tft.championId) ?? null : null;

  return (
    <div className="tft-root">
      <div ref={canvasHostRef} className="tft-canvas-host" />
      <div ref={overlayRef} className="tft-overlay-layer" />

      {/* Top HUD */}
      <header className="tft-topbar">
        <div className="tft-brand">
          <span className="tft-brand__logo">T-FIGHT</span>
          <span className="tft-brand__tag">ONLINE · {view.code}</span>
          <span className="tft-pill">
            Estágio {stageOfRound(tft.round)}-{((tft.round - 1) % 3) + 1}
          </span>
          {tft.subfase === 'prep' && (
            <span className="tft-pill" style={{ borderColor: timeLeftSec <= 8 ? '#f87171' : '#38e8d4', color: timeLeftSec <= 8 ? '#fecaca' : '#a5f3fc' }}>
              ⏱ {timeLeftSec}s
            </span>
          )}
        </div>

        <div className="tft-controls">
          {activeAwakening && !showAwakeningModal && (
            <button type="button" className="tft-awaken-pill keep-motion" onClick={() => setForceAwakenOpen(true)}>
              ✨ Escolher Poder ★★★
            </button>
          )}
          {me && (
            <span
              className="tft-gold-pill"
              title={`Estágio ${stageOfRound(tft.round)}: +${baseIncomeForStage(stageOfRound(tft.round))}g base · Juros: +${nextInterest}g · Vitória: +5g · Streak: +${streakBonusFor(me.streak)}g`}
            >
              🪙 {myGold} <small className="tft-gold-pill__int">+{nextInterest}j</small>
              {me.streak >= 2 && (
                <span className="tft-streak-badge tft-streak-badge--win" style={{ marginLeft: 4 }}>
                  🔥{me.streak}
                </span>
              )}
              {me.streak <= -2 && (
                <span className="tft-streak-badge tft-streak-badge--lose" style={{ marginLeft: 4 }}>
                  💀{Math.abs(me.streak)}
                </span>
              )}
            </span>
          )}
          <button type="button" className="tft-chip-btn" onClick={() => setShowPoolModal(true)}>
            📖 Pool ({tft.matchRoster.length})
          </button>
          {onCloseRoom && (
            <button type="button" className="tft-chip-btn tft-chip-btn--danger" onClick={() => void onCloseRoom()}>
              ✕ Fechar sala
            </button>
          )}
          <button type="button" className="tft-chip-btn" onClick={onGoHome}>
            🏠 Início
          </button>
          <button type="button" className="tft-chip-btn" onClick={() => setMuted(!muted)}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* Painel Esquerdo: Fase + Sinergias do tabuleiro visualizado */}
      <aside className="tft-left-hud">
        <div className="tft-phase-card">
          <div className="tft-phase-card__top">
            <span className="tft-phase-card__badge" data-phase={tft.subfase}>
              {tft.subfase === 'prep' ? 'PREPARAÇÃO' : tft.subfase === 'combat' ? '⚔️ COMBATE' : '🏆 FIM'}
            </span>
            <strong className="tft-phase-card__cap">
              {viewedPlayer?.board.length ?? 0}/{viewedPlayer?.level ?? 3}
            </strong>
          </div>
          <div className="tft-phase-card__sub">
            {isScouting && viewedPlayer && viewedOpp
              ? `🔵 ${viewedPlayer.nome} × 🔴 ${viewedMatchup?.againstGhost ? '👻 ' : ''}${viewedOpp.nome}`
              : viewedOpp
                ? `Próx. duelo: ${viewedMatchup?.againstGhost ? '👻 ' : ''}${viewedOpp.nome}`
                : 'Aguardando rodada...'}
          </div>
        </div>

        <div className="tft-synergies">
          <div className="tft-panel-head">Sinergias</div>
          {viewedSynergies.length === 0 ? (
            <p className="tft-muted">Coloque peças no campo para ativar sinergias.</p>
          ) : (
            <ul className="tft-syn-list">
              {viewedSynergies.map((s) => (
                <li key={s.classe} className="tft-syn-item" data-tier={s.tier}>
                  <span className="tft-syn-icon" data-classe={s.classe}>
                    <ClassIcon classe={s.classe} />
                  </span>
                  <div className="tft-syn-text">
                    <div className="tft-syn-top">
                      <strong>{s.nome}</strong>
                    </div>
                    <div className="tft-syn-tiers" aria-label={`Patamar ativo: ${s.count} unidades`}>
                      {s.thresholds.map((t, idx) => (
                        <span
                          key={t}
                          className="tft-syn-pip"
                          data-active={s.tier === idx + 1 || undefined}
                          data-tier={s.tier}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <small>{s.desc}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Painel Direito: Confrontos agrupados + cor única por jogador + clique no duelo p/ assistir! */}
      <StandingsPanel
        title="Confrontos · Clique p/ ver"
        players={tft.players}
        pairings={tft.pairings}
        myId={myId}
        startHp={tft.startHp}
        showReady={tft.subfase === 'prep'}
        activeViewId={activeViewId}
        isScouting={isScouting}
        onReturnHome={() => setScoutId(null)}
        onSelectDuel={(duelId) => setScoutId(duelId === myId ? null : duelId)}
        duelStatuses={
          tft.subfase === 'combat'
            ? tft.combats.map((c) => ({
                aId: c.aId,
                bId: c.bId,
                bIsGhost: c.bIsGhost,
                finished: (now - tft.phaseStartedAt) / 1000 >= c.durationSec,
                winnerSide: c.winnerSide,
                dmg: c.dmg,
              }))
            : undefined
        }
      />

      {/* Hover Card */}
      {hoveredCard && !draggingBench && (() => {
        const cardW = 252;
        const cardH = 350;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        let left = hoveredCard.x + 18;
        if (left + cardW > vw - 12) left = Math.max(12, hoveredCard.x - cardW - 18);
        let top = hoveredCard.y - cardH - 14;
        if (top < 12) top = Math.min(vh - cardH - 12, hoveredCard.y + 18);
        const hStats = displayStats(hoveredCard.char.classe, hoveredCard.char.ovr);
        const hProg = shopProgressFor(myBoard, myBench, hoveredCard.char.id);
        const baseUlt = CLASS_BASE_ULT[hoveredCard.char.classe];
        const powerMapForUnit = hoveredCard.team === 1 ? viewedOpp?.powers : viewedPlayer?.powers;
        const chosenPower = hoveredCard.stars >= 3 ? getHeroPower(hoveredCard.char.id, powerMapForUnit) : null;
        return (
          <aside className="tft-hover-card keep-motion" data-tier={tierOf(hoveredCard.char.ovr)} style={{ left, top }} aria-hidden="true">
            <div className="tft-hover-card__art">
              <img src={imageFor(hoveredCard.char.id)} alt={hoveredCard.char.nome} />
              <span className="tft-shop-card__cls-pill" data-classe={hoveredCard.char.classe}>
                <ClassIcon classe={hoveredCard.char.classe} />
                <span>{CLASSES[hoveredCard.char.classe].nome}</span>
              </span>
              <span className="tft-hover-card__ovr">{hoveredCard.char.ovr}</span>
              {hoveredCard.stars > 0 && <span className="tft-hover-card__stars">{'★'.repeat(hoveredCard.stars)}</span>}
            </div>
            <div className="tft-hover-card__body">
              <strong>{hoveredCard.char.nome}</strong>
              {hProg.label && (
                <div className="tft-hover-card__prog" data-evolve-star={hProg.targetStar ?? undefined}>
                  ✨ {hProg.label}
                </div>
              )}
              <div className="tft-hover-card__stats">
                <span>PV {hStats.vida}</span>
                <span>ATK {hStats.ataque}</span>
                <span>DEF {hStats.defesa}</span>
                <span>VEL {hStats.velocidade}</span>
                <span>Alc {unitRangeOf(hoveredCard.char.classe)}</span>
              </div>
              {chosenPower ? (
                <span className="tft-hover-card__ult3">
                  ★★★ {chosenPower.icon} <strong>{chosenPower.nome}:</strong> {chosenPower.desc}
                </span>
              ) : (
                <>
                  <span className="tft-hover-card__ult">
                    {baseUlt.icon} <strong>{baseUlt.nome}:</strong> {baseUlt.desc}
                  </span>
                  <span className="tft-hover-card__ult3">
                    ★★★ <strong>Despertar 3 Estrelas:</strong> Escolha 1 entre 3 Super Poderes exclusivos!
                  </span>
                </>
              )}
            </div>
          </aside>
        );
      })()}

      {/* Banner cinematográfico de OVERTIME · MORTE SÚBITA (25s +40% / 55s +80%) */}
      <OvertimeBanner overtime={tft.subfase === 'combat' && localCombatEnded === null ? overtime : null} />

      {/* Banner breve quando a sua luta termina antes das outras da rodada */}
      {tft.subfase === 'combat' && localCombatEnded !== null && (
        <div className="tft-result-banner" data-win={localCombatEnded === 0 || undefined}>
          <div className="tft-result-banner__title">{localCombatEnded === 0 ? 'VITÓRIA!' : 'DERROTA!'}</div>
          <p className="tft-result-banner__sub">
            Aguardando as outras lutas terminarem... Clique num amigo no placar pra assistir!
          </p>
        </div>
      )}

      {/* Tela de Campeão / Fim de Partida Online */}
      {tft.subfase === 'fim' && (
        <div className="tft-matchover">
          <div className="tft-matchover__card" data-win={champion?.id === myId || undefined}>
            <div className="tft-matchover__crown">🏆</div>
            <h2>{champion ? `${champion.nome} É CAMPEÃO!` : 'FIM DE PARTIDA!'}</h2>
            <p>A partida terminou na rodada {tft.round}.</p>
            <ol style={{ textAlign: 'left', margin: '12px auto 18px', maxWidth: 320, paddingLeft: 20 }}>
              {standings.map((p) => (
                <li key={p.id} style={{ marginBottom: 4, fontWeight: p.id === myId ? 900 : 600 }}>
                  {p.nome} {p.id === champion?.id ? '👑' : `(${p.hp} HP)`}
                </li>
              ))}
            </ol>
            <button type="button" className="btn" onClick={onGoHome}>
              🏠 Voltar para o Início
            </button>
          </div>
        </div>
      )}

      {/* HUD Inferior (apenas para jogadores vivos; espectadores/eliminados ficam com a tela limpa pra assistir!) */}
      {me && !me.eliminated && tft.subfase !== 'fim' && (
        <footer className="tft-bottom-hud">
          <div
            ref={benchRowRef}
            className="tft-bench-row"
            data-drop-active={Boolean(draggingBoard) || undefined}
            data-drop-hover={overBenchDrop || undefined}
          >
            {draggingBoard && (
              <div
                className={`tft-bench-overlay${myBench.length >= TFT_BENCH_SLOTS ? ' tft-bench-overlay--full' : ''}`}
                data-hover={overBenchDrop || undefined}
              >
                <span>{myBench.length >= TFT_BENCH_SLOTS ? '🚫 BANCO LOTADO' : '📦 GUARDAR NO BANCO'}</span>
              </div>
            )}
            <div className="tft-bench">
              {Array.from({ length: TFT_BENCH_SLOTS }, (_, i) => {
                const b = myBench[i];
                if (!b) return <div key={`empty-${i}`} className="tft-bench-slot tft-bench-slot--empty" />;
                const tier = tierOf(b.char.ovr);
                const src = imageFor(b.char.id);
                const isBeingDragged = draggingBench?.piece.uid === b.uid;
                return (
                  <div
                    key={b.uid}
                    className="tft-bench-slot tft-bench-card"
                    data-tier={tier}
                    data-classe={b.char.classe}
                    data-dragging={isBeingDragged || undefined}
                    onMouseEnter={(e) => setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })}
                    onMouseMove={(e) => setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })}
                    onMouseLeave={() => setHoveredCard(null)}
                    onPointerDown={(e) => {
                      if (tft.subfase !== 'prep' || isScouting || e.button !== 0) return;
                      setHoveredCard(null);
                      setDraggingBench({ piece: b, startX: e.clientX, startY: e.clientY });
                    }}
                    onClick={() => {
                      if (tft.subfase !== 'prep' || isScouting) return;
                      playSound('carta');
                      void send({ t: 'tftColocarBanco', uid: b.uid });
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (tft.subfase === 'prep' && !isScouting) {
                        playSound('compra');
                        void send({ t: 'tftVender', uid: b.uid, onBoard: false });
                      }
                    }}
                  >
                    <div className="tft-bench-card__art">
                      {src ? <img src={src} alt={b.char.nome} draggable={false} /> : <span>{initials(b.char.nome)}</span>}
                      <span className="tft-bench-card__ovr">{b.char.ovr}</span>
                      {b.stars > 0 && <span className="tft-bench-card__stars">{'★'.repeat(b.stars)}</span>}
                      <span className="tft-bench-card__cls" data-classe={b.char.classe}>
                        <ClassIcon classe={b.char.classe} />
                      </span>
                    </div>
                    <span className="tft-bench-card__name">{b.char.nome}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div ref={shopDockRef} className="tft-shop-dock">
            {activeDrag && (
              <div className="tft-sell-overlay" data-hover={overShopSell || undefined}>
                <span>💰 SOLTE AQUI PARA VENDER</span>
                <strong>+🪙 {activeDrag.sellVal}</strong>
              </div>
            )}
            <div className="tft-shop-controls">
              <div className="tft-xp-box">
                <div className="tft-xp-box__top">
                  <strong>Nível {myLevel}</strong>
                  <span>{myLevel >= TFT_MAX_LEVEL ? 'MÁX' : `${myXp}/${xpReq} XP`}</span>
                </div>
                <div className="tft-xp-bar">
                  <div className="tft-xp-bar__fill" style={{ width: `${myLevel >= TFT_MAX_LEVEL ? 100 : (myXp / Math.max(1, xpReq)) * 100}%` }} />
                </div>
                <div className="tft-focus-row">Foco: {shopFocus}</div>
                <div className="tft-odds">
                  <span className="tft-odd tft-odd--tirica">⚪{odds.tirica}%</span>
                  <span className="tft-odd tft-odd--comum">🟢{odds.comum}%</span>
                  <span className="tft-odd tft-odd--raro">🟠{odds.raro}%</span>
                  <span className="tft-odd tft-odd--lendario">🟡{odds.lendario}%</span>
                </div>
              </div>

              <div className="tft-shop-btns">
                <button
                  type="button"
                  className="tft-act-btn tft-act-btn--xp"
                  onClick={() => {
                    playSound('lance');
                    void send({ t: 'tftComprarXp' });
                  }}
                  disabled={myLevel >= TFT_MAX_LEVEL || myGold < TFT_XP_COST}
                  title={`Comprar +${TFT_XP_GAIN} XP por ${TFT_XP_COST}g (Atalho: F)`}
                >
                  <span className="tft-act-btn__ico" aria-hidden="true">⬆</span>
                  <small>🪙{TFT_XP_COST}</small>
                </button>
                <button
                  type="button"
                  className="tft-act-btn tft-act-btn--roll"
                  onClick={() => {
                    playSound('carta');
                    void send({ t: 'tftReroll' });
                  }}
                  disabled={myGold < TFT_REROLL_COST}
                  title={`Atualizar loja por ${TFT_REROLL_COST}g (Atalho: D)`}
                >
                  <span className="tft-act-btn__ico" aria-hidden="true">🎲</span>
                  <small>🪙{TFT_REROLL_COST}</small>
                </button>
                <button
                  type="button"
                  className="tft-lock-btn"
                  data-locked={tft.meShopLocked || undefined}
                  onClick={() => void send({ t: 'tftTravarLoja' })}
                >
                  {tft.meShopLocked ? '🔒' : '🔓'}
                </button>
              </div>
            </div>

            <div className="tft-shop-cards">
              {tft.meShop.map((slot, idx) => {
                if (slot.bought) {
                  return <div key={slot.slotId} className="tft-shop-card tft-shop-card--bought">Comprada</div>;
                }
                const tier = tierOf(slot.char.ovr);
                const prog = shopProgressFor(myBoard, myBench, slot.char.id);
                const matchesSyn = boardClasses.has(slot.char.classe);
                const canMerge = wouldMergeOnBuy(myBoard, myBench, slot.char.id);
                const canAfford = myGold >= slot.cost && !prog.maxed && (myBench.length < TFT_BENCH_SLOTS || canMerge);
                const src = imageFor(slot.char.id);
                return (
                  <button
                    key={slot.slotId}
                    type="button"
                    className="tft-shop-card keep-motion"
                    data-tier={tier}
                    data-evolve-star={prog.targetStar ?? undefined}
                    data-evolve-now={prog.willEvolve || undefined}
                    disabled={!canAfford}
                    onMouseEnter={(e) => setHoveredCard({ char: slot.char, stars: 0, x: e.clientX, y: e.clientY })}
                    onMouseMove={(e) => setHoveredCard({ char: slot.char, stars: 0, x: e.clientX, y: e.clientY })}
                    onMouseLeave={() => setHoveredCard(null)}
                    onClick={() => {
                      setHoveredCard(null);
                      playSound('compra');
                      void send({ t: 'tftComprar', slotIdx: idx });
                    }}
                  >
                    <div className="tft-shop-card__art">
                      {src ? <img src={src} alt={slot.char.nome} /> : <span>{initials(slot.char.nome)}</span>}
                      <span className="tft-shop-card__cls-pill" data-classe={slot.char.classe}>
                        <ClassIcon classe={slot.char.classe} />
                        <span>{CLASSES[slot.char.classe].nome}</span>
                      </span>
                      <span className="tft-shop-card__ovr">{slot.char.ovr}</span>
                      {prog.willEvolve && prog.targetStar ? (
                        <span className="tft-shop-card__star-badge" data-evolve-star={prog.targetStar}>
                          {'★'.repeat(prog.targetStar)}
                        </span>
                      ) : matchesSyn && !prog.hasCopy ? (
                        <span className="tft-shop-card__tag tft-shop-card__tag--syn">⚡ Sinergia</span>
                      ) : null}
                    </div>
                    <div className="tft-shop-card__foot">
                      <span className="tft-shop-card__name">{slot.char.nome}</span>
                      <span className="tft-shop-card__cost">🪙 {slot.cost}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="tft-dock__cta">
              {tft.subfase === 'prep' ? (
                <button
                  type="button"
                  className="tft-fight-btn tft-ready-btn"
                  data-ready={me.ready || undefined}
                  onClick={() => void send({ t: 'tftPronto', pronto: !me.ready })}
                >
                  <span className="tft-ready-btn__time">⏱ {timeLeftSec}s</span>
                  <span className="tft-ready-btn__label">{me.ready ? '✅ READY' : 'READY'}</span>
                </button>
              ) : (
                <div className="tft-combat-pill">⚔️ Em combate...</div>
              )}
            </div>
          </div>
        </footer>
      )}

      {/* Modal Pool */}
      {showPoolModal && (
        <div className="tft-matchover" onClick={() => setShowPoolModal(false)}>
          <div className="tft-pool-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tft-pool-modal__head">
              <div>
                <h3>📖 Elenco desta Partida ({tft.matchRoster.length} personagens)</h3>
                <p>Elenco balanceado entre as 5 classes.</p>
              </div>
              <button type="button" className="tft-chip-btn" onClick={() => setShowPoolModal(false)}>
                Fechar
              </button>
            </div>
            <div className="tft-pool-modal__groups">
              {(['lendario', 'raro', 'comum', 'tirica'] as Tier[]).map((t) => {
                const chars = tft.matchRoster.filter((c) => tierOf(c.ovr) === t);
                return (
                  <div key={t} className="tft-pool-group">
                    <div className="tft-pool-group__title" data-tier={t}>
                      {TIER_NAME[t]} ({chars.length})
                    </div>
                    <div className="tft-pool-group__grid">
                      {chars.map((c) => {
                        const inPlay = liveInPlayCounts.get(c.id) ?? 0;
                        const status = demandStatusFor(c, inPlay);
                        return (
                          <div key={c.id} className="tft-pool-item" data-tier={t}>
                            <img src={imageFor(c.id)} alt={c.nome} />
                            <div className="tft-pool-item__info">
                              <strong>{c.nome}</strong>
                              <span>{CLASSES[c.classe].nome} · OVR {c.ovr}</span>
                            </div>
                            <span className="tft-pool-demand" data-level={status.label}>
                              {status.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Hextech de Escolha de Super Poder ★★★ */}
      {showAwakeningModal && activeAwakening && (
        <div className="tft-awaken-backdrop">
          <div className="tft-awaken-modal keep-motion" role="dialog" aria-modal="true">
            <div className="tft-awaken-modal__head">
              <div className="tft-awaken-modal__hero">
                <img src={imageFor(activeAwakening.char.id)} alt={activeAwakening.char.nome} />
                <span className="tft-awaken-modal__stars">★★★</span>
              </div>
              <div className="tft-awaken-modal__titles">
                <span className="tft-awaken-modal__kicker">⚡ DESPERTAR 3 ESTRELAS</span>
                <h3>Escolha o Super Poder de {activeAwakening.char.nome}</h3>
                <p>Classe: <strong>{CLASSES[activeAwakening.char.classe].nome}</strong> · Escolha 1 entre 3 poderes lendários!</p>
              </div>
            </div>
            <div className="tft-awaken-grid">
              {activeAwakening.options.map((pid) => {
                const pw = SUPER_POWERS[pid];
                return (
                  <button
                    key={pid}
                    type="button"
                    className="tft-awaken-card keep-motion"
                    data-classe={pw.classe}
                    onClick={() => {
                      playSound('carta-lendaria');
                      setForceAwakenOpen(false);
                      void send({ t: 'tftEscolherPoder', charId: activeAwakening.char.id, powerId: pid as PowerId });
                    }}
                  >
                    <span className="tft-awaken-card__tag">{pw.tag}</span>
                    <span className="tft-awaken-card__icon" aria-hidden="true">{pw.icon}</span>
                    <strong className="tft-awaken-card__name">{pw.nome}</strong>
                    <p className="tft-awaken-card__desc">{pw.desc}</p>
                    <span className="tft-awaken-card__cta">Escolher Poder →</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {draggingBench && (
        <div
          ref={dragGhostRef}
          className="tft-drag-ghost"
          style={{ transform: `translate3d(${draggingBench.startX}px, ${draggingBench.startY}px, 0) translate(-50%, -60%)` }}
        >
          <img src={imageFor(draggingBench.piece.char.id)} alt={draggingBench.piece.char.nome} />
          <span>{draggingBench.piece.char.nome}</span>
        </div>
      )}
    </div>
  );
}
