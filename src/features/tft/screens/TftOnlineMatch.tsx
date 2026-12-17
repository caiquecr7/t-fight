// Partida Online Multiplayer do T-Fight TFT 3D (Leilão Online + Arena 3D sincronizada + Timer + Scouting ao vivo!).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Character } from '../../../core/characters';
import { CLASSES, tierOf } from '../../../core/classes';
import type { Command, CommandResult, RoomView } from '../../../shared/protocol';
import { ClassIcon } from '../../../ui/battleFx';
import { SynergyRail } from '../components/SynergyRail';
import { initials } from '../../../ui/field';
import { imageFor } from '../../../ui/images';
import { useShopDrag } from './useShopDrag';
import { play as playSound, setMuted, useMuted } from '../../../ui/sound';
import { Arena3D } from '../render/Arena3D';
import { TftArenaIntroBanner } from '../components/TftArenaIntroBanner';
import { TftLiarsDraftView } from '../components/TftLiarsDraftView';
import {
  baseIncomeForStage,
  computeInterest,
  countCopiesInPlay,
  rivalCopies,
  sellValueOf,
  shopOddsFor,
  shopProgressFor,
  stageOfRound,
  streakBonusFor,
  TFT_BENCH_SLOTS,
  normalizarSlotsBanco,
  TFT_MAX_LEVEL,
  TFT_REROLL_COST,
  TFT_XP_COST,
  TFT_XP_GAIN,
  wouldMergeOnBuy,
  XP_TO_NEXT,
} from '../economy/economy';
import { createBattleState, stepBattle, type BenchPiece, type StarLevel, type TeamSide } from '../battle/engine';
import { isPlayerHex, sameHex, type HexCoord } from '../battle/hex';
import { findMatchupFor } from '../battle/matchmaking';
import { mirrorBoardPieces, type TftOnlineCombatMatch, type TftOnlinePublicPlayer, type TftOnlineView } from '../online/onlineRoom';
import type { PowerId } from '../battle/powers';
import { AwakeningModal } from '../components/AwakeningModal';
import { OvertimeBanner, type OvertimeNotice } from '../components/OvertimeBanner';
import { ItemRail } from '../components/ItemRail';
import { ItemChips, ItemTooltip } from '../components/ItemVisuals';
import { equipItem, isConsumableItem, type ItemId } from '../battle/items';
import { ContextoModal } from '../components/ContextoModal';
import { LavaMinigameModal } from '../components/LavaMinigameModal';
import { StageTimelineBar } from '../components/StageTimelineBar';
import { CONTEXTO_INTRO_MS, CONTEXTO_PLAY_MS, CONTEXTO_REVEAL_MS } from '../minigame/contexto';
import { LAVA_INTRO_MS, LAVA_PLAY_MS, LAVA_REVEAL_MS } from '../minigame/lava';
import { PoolModal } from '../components/PoolModal';
import { StandingsPanel } from '../components/StandingsPanel';
import { UnitHoverCard } from '../components/UnitHoverCard';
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
      {tft.subfase === 'leilao' && tft.liarsDraft ? (
        <TftOnlineLiarsDraft view={view} tft={tft} send={send} onGoHome={onGoHome} onCloseRoom={requestClose} />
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
// 1. ABERTURA ONLINE: MÁQUINA T-SYSTEMS + DADOS DO MENTIROSO (LIAR'S BAR!)
// ============================================================================

function TftOnlineLiarsDraft({ view, tft, send, onGoHome, onCloseRoom }: Props) {
  const now = useServerNow(view.agora);
  const myId = view.voce?.id ?? '';
  const isHost = Boolean(view.voce?.host);

  return (
    <TftLiarsDraftView
      draft={tft.liarsDraft!}
      now={now}
      myId={myId}
      isHost={isHost}
      roomLabel={`ONLINE · SALA ${view.code}`}
      onPlaceBid={(qtd, face) => void send({ t: 'tftDadoAposta', qtd, face })}
      onCallLiar={() => void send({ t: 'tftDadoMentiroso' })}
      onOpenTutorial={() => void send({ t: 'tftAbrirTutorial' })}
      onTutorialReady={() => void send({ t: 'tftTutorialPronto' })}
      onForceCloseTutorial={isHost ? () => void send({ t: 'tftForcarFecharTutorial' }) : undefined}
      onSkipCardIntro={isHost ? () => void send({ t: 'tftAvancarCartaIntro' }) : undefined}
      onSetExpression={(patch) => void send({ t: 'tftExpressao', ...patch })}
      onSkipDraft={() => void send({ t: 'tftPularLeilao' })}
      onCloseRoom={onCloseRoom ? () => void onCloseRoom() : undefined}
      onGoHome={onGoHome}
    />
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
  const wasEliminatedRef = useRef(Boolean(me?.eliminated));
  useEffect(() => {
    const nowElim = Boolean(me?.eliminated);
    if (wasEliminatedRef.current && !nowElim) {
      setScoutId(null);
      setMergeBanner('🔥 VOCÊ RENASCEU NA PARTIDA! +30 HP e +🪙50g para montar o time!');
      playSound('carta-lendaria');
    }
    wasEliminatedRef.current = nowElim;
  }, [me?.eliminated]);

  // Ao iniciar uma nova preparação (após combate ou minigame), volta automaticamente pro seu tabuleiro!
  useEffect(() => {
    if (tft.subfase === 'prep' && me && !me.eliminated) {
      setScoutId(null);
    }
  }, [tft.subfase, tft.round, Boolean(tft.pveEvent), me?.eliminated]);
  const activeViewId = scoutId && tft.players.some((p) => p.id === scoutId) ? scoutId : me?.id ?? tft.players[0]?.id ?? '';
  const isScouting = Boolean(me && activeViewId !== me.id);
  const viewedPlayer: TftOnlinePublicPlayer | null = tft.players.find((p) => p.id === activeViewId) ?? tft.players[0] ?? null;

  const [showPoolModal, setShowPoolModal] = useState(false);
  const [mergeBanner, setMergeBanner] = useState<string | null>(null);
  const [fusionFx, setFusionFx] = useState<{ key: number; char: Character; newStars: StarLevel } | null>(null);
  const prevStarsRef = useRef<Map<string, StarLevel> | null>(null);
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
  const [itemTip, setItemTip] = useState<{ id: ItemId; x: number; y: number } | null>(null);
  const [itemPreview, setItemPreview] = useState<{ id: ItemId; x: number; y: number } | null>(null);
  const [localCombatEnded, setLocalCombatEnded] = useState<TeamSide | null>(null);
  const [overtime, setOvertime] = useState<OvertimeNotice | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const shopDockRef = useRef<HTMLDivElement | null>(null);
  const benchRowRef = useRef<HTMLDivElement | null>(null);
  const benchDropAtRef = useRef(false); // true logo após soltar carta num espaço do banco (evita o clique implantar a carta)
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const arenaRef = useRef<Arena3D | null>(null);

  const sendRef = useRef(send);
  sendRef.current = send;
  const meRef = useRef(me);
  meRef.current = me;
  const meItemsRef = useRef(tft.meItems);
  meItemsRef.current = tft.meItems;
  const subfaseRef = useRef(tft.subfase);
  subfaseRef.current = tft.subfase;
  const roundRef = useRef(tft.round);
  roundRef.current = tft.round;
  const isScoutingRef = useRef(isScouting);
  isScoutingRef.current = isScouting;
  const serverNowRef = useRef(now);
  serverNowRef.current = now;

  const pointInEl = (el: HTMLElement | null, x: number, y: number): boolean => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  // ---- Itens: equipar no boneco/carta do banco e combinar dois componentes ----
  const resolveItemTarget = useCallback((x: number, y: number): string | null => {
    const benchEl = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-bench-uid]');
    if (benchEl) return benchEl.getAttribute('data-bench-uid');
    if (subfaseRef.current === 'combat') return arenaRef.current?.pickAllyUidAtClient(x, y) ?? null; // bonecos andam: pega o que está sob o mouse
    const hex = arenaRef.current?.clientPointToHex(x, y);
    if (!hex) return null;
    return meRef.current?.board.find((p) => sameHex(p.hex, hex))?.uid ?? null;
  }, []);
  const handleEquipItem = useCallback((itemIdx: number, uid: string) => {
    if ((subfaseRef.current !== 'prep' && subfaseRef.current !== 'combat') || isScoutingRef.current) return;
    const it = (meItemsRef.current ?? [])[itemIdx];
    const consumable = Boolean(it && isConsumableItem(it));
    playSound(consumable ? 'carta-rara' : 'carta');
    // Em luta: ícone aparece já; o efeito vale a partir da próxima luta (resultado foi simulado no início)
    if (subfaseRef.current === 'combat' && !consumable) {
      const cur = meRef.current?.board.find((p) => p.uid === uid);
      const res = cur && it ? equipItem(cur.items ?? [], it) : null;
      if (res) arenaRef.current?.setUnitItems(uid, res.items);
    }
    void sendRef.current({ t: 'tftEquiparItem', itemIdx, uid }).then((r) => {
      if (!r.ok) {
        setMergeBanner(`⚠️ ${r.erro}`);
      } else if (consumable && it) {
        const msg =
          it === 'duplicador_duplo'
            ? '🧬 Duplicador Duplo usado (+2 cópias)!'
            : it === 'duplicador'
              ? '🧬 Duplicador usado (+1 cópia)!'
              : it === 'removedor'
                ? '🧲 Itens devolvidos para a Forja!'
                : '🎲 Itens reforjados!';
        setMergeBanner(msg);
      }
    });
  }, []);
  const handleCombineItems = useCallback((a: number, b: number) => {
    if ((subfaseRef.current !== 'prep' && subfaseRef.current !== 'combat') || isScoutingRef.current) return;
    playSound('carta-rara');
    void sendRef.current({ t: 'tftCombinarItens', a, b });
  }, []);

  const handleItemDragPoint = useCallback((x: number | null, y: number | null) => {
    arenaRef.current?.setExternalDragHighlight(x !== null);
    arenaRef.current?.setHoveredClientPoint(x, y);
  }, []);
  const handleItemHover = useCallback((id: ItemId | null, x: number, y: number) => setItemTip(id ? { id, x, y } : null), []);
  const handleItemPreview = useCallback((id: ItemId | null, x: number, y: number) => setItemPreview(id ? { id, x, y } : null), []);

  const handleMoveBoardPiece = useCallback((uid: string, toHex: HexCoord) => {
    if (subfaseRef.current !== 'prep' || roundRef.current === 1 || isScoutingRef.current) return;
    void sendRef.current({ t: 'tftMoverPeca', uid, toHex });
  }, []);

  const handleBoardDropClient = useCallback((uid: string, clientX: number, clientY: number): boolean => {
    if (subfaseRef.current !== 'prep' || roundRef.current === 1 || isScoutingRef.current) return false;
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
      onItemHover: (id, x, y) => setItemTip(id ? { id, x, y } : null),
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

  // Sincroniza os 8 Orbes de Ouro 3D nas laterais do tabuleiro (1 orbe a cada 5g de juros do jogador visualizado!)
  useEffect(() => {
    arenaRef.current?.setGoldOrbs(Math.min(8, Math.floor((viewedPlayer?.gold ?? 0) / 5)));
  }, [viewedPlayer?.gold]);

  // Sincroniza peças na preparação (PvP espelhado OU Monstros/Dragão 3D nos eventos PvE!)
  useEffect(() => {
    if (tft.subfase !== 'prep' || !viewedPlayer) return;
    setLocalCombatEnded(null);
    setOvertime(null);
    const enemyPieces = tft.pveEvent
      ? tft.pveEvent.pieces
      : viewedOpp
        ? mirrorBoardPieces(viewedOpp.board, 'opp-')
        : [];
    arenaRef.current?.setPrepPieces(viewedPlayer.board, enemyPieces);
  }, [tft.subfase, viewedPlayer, viewedOpp, tft.pveEvent]);

  // Inicia combate 3D determinístico 100% IDÊNTICO AO SERVIDOR (sempre boardA × boardB com o mesmo seed!).
  // Usa viewedCombatRef para NUNCA reiniciar o combate no meio da luta quando chegar uma nova RoomView do servidor!
  // powerEvents na chave: escolha de Super Poder no meio da luta refaz a simulação (determinística) até o instante atual
  const activeCombatKey = viewedCombat ? `${tft.round}:${viewedCombat.id}:${isScouting ? 'scout' : 'me'}:${viewedCombat.powerEvents?.length ?? 0}` : '';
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
      combat.powerEvents ?? [],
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
          ? { tier: 2, bonusPct: 60, atSec: 60 }
          : state.overtimeTier === 1
            ? { tier: 1, bonusPct: 25, atSec: 40 }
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
    const podeAgir = subfaseRef.current === 'prep' && roundRef.current !== 1 && !isScoutingRef.current;
    if (podeAgir) arenaRef.current?.setExternalDragHighlight(true);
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
      const isOver = Boolean(podeAgir && shopRect && lastX >= shopRect.left && lastX <= shopRect.right && lastY >= shopRect.top && lastY <= shopRect.bottom);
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
      // Soltou sobre um espaço do banco: move/troca de lugar (sem implantar no campo)
      const slotEl = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-bench-slot]');
      if (slotEl) {
        const slot = Number(slotEl.dataset.benchSlot);
        const own = meRef.current ? normalizarSlotsBanco(meRef.current.bench).find((b) => b.uid === piece.uid)?.slot : undefined;
        if (slot !== own) {
          benchDropAtRef.current = true;
          window.setTimeout(() => { benchDropAtRef.current = false; }, 0);
          playSound('carta');
          void sendRef.current({ t: 'tftMoverBanco', uid: piece.uid, slot });
        }
        return;
      }
      if (!podeAgir) return;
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

  const shopDrag = useShopDrag({
    arenaRef,
    shopDockRef,
    canDeploy: tft.subfase === 'prep' && tft.round !== 1 && !isScouting,
    onBuy: (slotIdx, destino) => {
      playSound('compra');
      void send({ t: 'tftComprar', slotIdx, destino });
    },
  });

  // Atalhos TFT: D (Reroll), F (XP), E (Vender)
  const activeAwakening = tft.mePendingAwakenings[0] ?? null;
  // O modal fica aberto até o jogador escolher (inclusive durante a luta; o servidor reaplica a luta com a escolha)
  const showAwakeningModal = Boolean(activeAwakening && me && !me.eliminated);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !me || me.eliminated || showPoolModal || showAwakeningModal || tft.subfase === 'minigame') return;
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

  // Detecta evoluções (fusões ★ / ★★ / ★★★) do jogador no modo Online e dispara animação + toast + VFX 3D!
  useEffect(() => {
    if (!me) return;
    const allNow = [
      ...me.board.map((p) => ({ uid: p.uid, char: p.char, stars: p.stars, onBoard: true })),
      ...me.bench.map((b) => ({ uid: b.uid, char: b.char, stars: b.stars, onBoard: false })),
    ];
    const nextMap = new Map<string, StarLevel>();
    for (const p of allNow) nextMap.set(p.uid, p.stars);

    const prev = prevStarsRef.current;
    prevStarsRef.current = nextMap;
    if (!prev) return;

    const evolved = allNow
      .filter((p) => {
        const before = prev.get(p.uid);
        return before !== undefined && p.stars > before;
      })
      .sort((a, b) => b.stars - a.stars)[0];

    if (!evolved) return;

    const isBig = evolved.stars >= 2;
    const msg =
      evolved.stars === 3
        ? `👑 DESPERTAR ★★★! ${evolved.char.nome} alcançou 3 ESTRELAS!`
        : `✨ FUSÃO ${'★'.repeat(evolved.stars)}! ${evolved.char.nome} evoluiu para ${evolved.stars}★!`;
    setMergeBanner(msg);
    playSound(isBig ? 'carta-lendaria' : 'carta-rara');
    const key = Date.now();
    setFusionFx({ key, char: evolved.char, newStars: evolved.stars });

    if (evolved.onBoard && !isScoutingRef.current) {
      window.requestAnimationFrame(() => {
        arenaRef.current?.playMergeFx(evolved.uid, evolved.stars);
      });
    }
  }, [me?.board, me?.bench]);

  useEffect(() => {
    if (!fusionFx) return;
    const id = window.setTimeout(() => setFusionFx(null), 2150);
    return () => window.clearTimeout(id);
  }, [fusionFx]);

  useEffect(() => {
    if (!mergeBanner) return;
    const id = window.setTimeout(() => setMergeBanner(null), 2900);
    return () => window.clearTimeout(id);
  }, [mergeBanner]);
  const myBenchView = normalizarSlotsBanco(myBench);
  const myGold = me?.gold ?? 0;
  const myLevel = me?.level ?? 3;
  const myXp = me?.xp ?? 0;
  const xpReq = XP_TO_NEXT[myLevel] ?? 0;
  const nextInterest = computeInterest(myGold);
  const { odds, focus: shopFocus } = shopOddsFor(tft.round, myLevel);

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

  const lastPveToastRef = useRef<string | null>(null);
  useEffect(() => {
    const rew = me?.lastResult?.pveReward;
    if (!rew || tft.pveEvent) return;
    const key = `${tft.round}:${rew.label}:${rew.gold}:${rew.items.join(',')}`;
    if (lastPveToastRef.current === key) return;
    lastPveToastRef.current = key;
    const itemsTxt = rew.items.length > 0 ? ` + ${rew.items.length} item(ns) na Forja` : '';
    setMergeBanner(`🎁 ${rew.label} (+${rew.gold}g${itemsTxt})`);
    playSound(rew.fastestBonus ? 'carta-lendaria' : 'carta-rara');
  }, [me?.lastResult, tft.round, tft.pveEvent]);

  const timeLeftSec = tft.phaseDeadline ? Math.max(0, Math.ceil((tft.phaseDeadline - now) / 1000)) : 0;
  const timelineTotalMs =
    tft.subfase === 'minigame'
      ? tft.lavaMinigame
        ? tft.lavaMinigame.status === 'intro'
          ? LAVA_INTRO_MS
          : tft.lavaMinigame.status === 'reveal'
            ? LAVA_REVEAL_MS
            : LAVA_PLAY_MS
        : tft.minigame?.status === 'intro'
          ? CONTEXTO_INTRO_MS
          : tft.minigame?.status === 'reveal'
            ? CONTEXTO_REVEAL_MS
            : CONTEXTO_PLAY_MS
      : tft.subfase === 'prep'
        ? (tft.pveEvent ? 22 : tft.round === 1 ? 10 : tft.prepSec) * 1000
        : tft.phaseDeadline
          ? Math.max(1000, tft.phaseDeadline - tft.phaseStartedAt)
          : 1000;
  const timelineProgress = tft.phaseDeadline ? Math.max(0, Math.min(1, (tft.phaseDeadline - now) / timelineTotalMs)) : null;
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
        </div>

        <StageTimelineBar
          round={tft.round}
          phase={tft.subfase === 'leilao' ? 'prep' : tft.subfase}
          isPveEvent={Boolean(tft.pveEvent)}
          seconds={tft.phaseDeadline ? timeLeftSec : null}
          progress={timelineProgress}
          subLabel={
            tft.subfase === 'minigame'
              ? (tft.minigame?.status ?? tft.lavaMinigame?.status) === 'intro'
                ? 'PREPARE-SE'
                : (tft.minigame?.status ?? tft.lavaMinigame?.status) === 'reveal'
                  ? 'VENCEDOR'
                  : undefined
              : undefined
          }
        />

        <div className="tft-controls">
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
            <span className="tft-phase-card__badge" data-phase={tft.pveEvent ? 'pve' : tft.subfase}>
              {tft.pveEvent
                ? tft.pveEvent.kind === 'hydra'
                  ? '🐍 BOSS HIDRA'
                  : tft.pveEvent.kind === 'dragon'
                    ? '🐉 BOSS DRAGÃO'
                    : '🐺 MONSTROS PvE'
                : tft.subfase === 'prep'
                  ? 'PREPARAÇÃO'
                  : tft.subfase === 'combat'
                    ? '⚔️ COMBATE'
                    : tft.subfase === 'minigame'
                      ? tft.lavaMinigame
                        ? '🔥 CHÃO É LAVA'
                        : '🧠 CONTEXTO'
                      : '🏆 FIM'}
            </span>
            <strong className="tft-phase-card__cap">
              {viewedPlayer?.board.length ?? 0}/{viewedPlayer?.level ?? 3}
            </strong>
          </div>
          <div className="tft-phase-card__sub">
            {tft.pveEvent
              ? `${tft.pveEvent.enemyName} · Sem perda de HP!`
              : isScouting && viewedPlayer && viewedOpp
                ? `🔵 ${viewedPlayer.nome} × 🔴 ${viewedMatchup?.againstGhost ? '👻 ' : ''}${viewedOpp.nome}`
                : viewedOpp
                  ? `Próx. duelo: ${viewedMatchup?.againstGhost ? '👻 ' : ''}${viewedOpp.nome}`
                  : 'Aguardando rodada...'}
          </div>
        </div>

        <SynergyRail
          board={viewedPlayer?.board ?? []}
          bench={isScouting ? [] : myBench}
          shop={isScouting ? [] : tft.meShop.filter((x) => !x.bought).map((x) => x.char)}
        />
      </aside>

      {/* Trilho de itens (canto inferior esquerdo): arraste para um boneco ou sobre outro item */}
      {me && !me.eliminated && tft.subfase !== 'fim' && (
        <ItemRail
          items={tft.meItems ?? []}
          enabled={(tft.subfase === 'prep' || tft.subfase === 'combat') && !isScouting}
          resolveUnitAt={resolveItemTarget}
          onEquip={handleEquipItem}
          onCombine={handleCombineItems}
          onHover={handleItemHover}
          onPreview={handleItemPreview}
          onDragPoint={handleItemDragPoint}
        />
      )}

      {/* Tooltip dos itens (no trilho ou equipados na barra do boneco) */}
      {itemTip && <ItemTooltip id={itemTip.id} x={itemTip.x} y={itemTip.y} inventario={tft.meItems ?? []} nota={tft.subfase === 'combat' ? 'Em luta: vale a partir da próxima luta.' : undefined} />}
      {itemPreview && <ItemTooltip id={itemPreview.id} x={itemPreview.x} y={itemPreview.y} preview />}

      {/* Painel Direito estilo TFT do LoL: HP + avatar com anel radial + nível + hover 1,5s com Top Dano! */}
      <StandingsPanel
        title="Placar"
        players={tft.players.map((p) => ({
          id: p.id,
          nome: p.nome,
          hp: p.hp,
          gold: p.gold,
          level: p.level,
          streak: p.streak,
          eliminated: p.eliminated,
          eliminatedOrder: p.eliminatedOrder,
          ready: p.ready,
          leadCharId: p.board[0]?.char.id ?? p.bench[0]?.char.id,
          lastFightRecap: p.lastFightRecap,
        }))}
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
      {hoveredCard && !draggingBench && (
        <UnitHoverCard
          hovered={hoveredCard}
          myBoard={myBoard}
          myBench={myBench}
          allyPowers={viewedPlayer?.powers}
          enemyPowers={viewedOpp?.powers}
        />
      )}

      {/* Banner flutuante de Evento PvE (Monstros 1-4 ou Dragão 3D 3-4+) */}
      {tft.pveEvent && tft.subfase === 'prep' && (
        <div className="tft-pve-banner" data-kind={tft.pveEvent.kind} role="status">
          <strong>{tft.pveEvent.title}</strong>
          <span>{tft.pveEvent.subtitle}</span>
          <em>{tft.pveEvent.rewardPreview}</em>
        </div>
      )}

      {/* Alerta e animação cinematográfica de Fusão ★ / ★★ / ★★★ no Online */}
      {mergeBanner && <div className="tft-merge-toast">{mergeBanner}</div>}
      {fusionFx && (
        <div key={fusionFx.key} className="tft-fusion-fx keep-motion" data-star={fusionFx.newStars} aria-hidden="true">
          <div className="tft-fusion-fx__rays keep-motion" />
          <div className="tft-fusion-fx__flash keep-motion" />
          <img src={imageFor(fusionFx.char.id)} alt="" className="tft-fusion-fx__ghost tft-fusion-fx__ghost--l keep-motion" />
          <img src={imageFor(fusionFx.char.id)} alt="" className="tft-fusion-fx__ghost tft-fusion-fx__ghost--r keep-motion" />
          <img src={imageFor(fusionFx.char.id)} alt="" className="tft-fusion-fx__ghost tft-fusion-fx__ghost--t keep-motion" />
          <div className="tft-fusion-fx__hero keep-motion">
            <img src={imageFor(fusionFx.char.id)} alt={fusionFx.char.nome} />
            <span className="tft-fusion-fx__stars keep-motion">{'★'.repeat(fusionFx.newStars)}</span>
            <strong>{fusionFx.char.nome}</strong>
          </div>
        </div>
      )}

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

      {/* Banner Alegre de 5s na Transição pós-Liar's Bar enquanto a Arena 3D pré-carrega por trás! */}
      {me && (
        <TftArenaIntroBanner
          active={tft.round === 1 && tft.subfase === 'prep' && now - tft.phaseStartedAt < 5000}
          myTeam={myBoard}
          myHp={me.hp}
          myGold={myGold}
        />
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

      {/* Faixa de Segunda Chance para jogadores eliminados (avisa quando chega o Chão é Lava pra reviver!) */}
      {me && me.eliminated && tft.subfase !== 'fim' && tft.subfase !== 'minigame' && (() => {
        const curStage = stageOfRound(tft.round);
        const nextLavaStage = Math.max(4, Math.ceil(curStage / 4) * 4);
        const battlesLeft = Math.max(0, nextLavaStage * 3 - tft.round + (tft.subfase === 'prep' ? 1 : 0));
        const onlyBotsAlive = tft.players.filter((p) => !p.eliminated).every((p) => p.bot);
        return (
          <div className="tft-elim-revive-bar" role="status">
            <span className="tft-elim-revive-bar__ico">💀</span>
            <div className="tft-elim-revive-bar__txt">
              <strong>ELIMINADO · SEGUNDA CHANCE NO 🔥 CHÃO É LAVA (ESTÁGIO {nextLavaStage}-4)!</strong>
              <span>
                {battlesLeft <= 1
                  ? 'É logo depois desta batalha! Vença o Chão é Lava para renascer com 30 HP + 🪙 50g!'
                  : `Faltam ${battlesLeft} batalhas — fique na sala! Se vencer o Chão é Lava, você renasce com 30 HP + 🪙 50g!`}
              </span>
            </div>
            {Boolean(view.voce?.host) && onlyBotsAlive && tft.subfase === 'prep' && (
              <button
                type="button"
                className="tft-hex-btn tft-hex-btn--primary"
                onClick={() => void send({ t: 'tftPronto', pronto: true })}
              >
                ⏩ Lutar agora
              </button>
            )}
          </div>
        );
      })()}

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
            <button
              type="button"
              className="tft-bench-sort"
              title="Ordenar banco: repetidas primeiro, maior overall → menor"
              onClick={() => {
                playSound('carta');
                void sendRef.current({ t: 'tftOrdenarBanco' });
              }}
            >
              ⇅ Ordenar
            </button>
            <div className="tft-bench">
              {Array.from({ length: TFT_BENCH_SLOTS }, (_, i) => {
                const b = myBenchView.find((x) => x.slot === i);
                if (!b) return <div key={`empty-${i}`} className="tft-bench-slot tft-bench-slot--empty" data-bench-slot={i} />;
                const tier = tierOf(b.char.ovr);
                const src = imageFor(b.char.id);
                const isBeingDragged = draggingBench?.piece.uid === b.uid;
                return (
                  <div
                    key={b.uid}
                    className="tft-bench-slot tft-bench-card"
                    data-bench-slot={i}
                    data-bench-uid={b.uid}
                    data-tier={tier}
                    data-classe={b.char.classe}
                    data-dragging={isBeingDragged || undefined}
                    onMouseEnter={(e) => setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })}
                    onMouseMove={(e) => setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })}
                    onMouseLeave={() => setHoveredCard(null)}
                    onPointerDown={(e) => {
                      // Durante o combate só dá para reorganizar o banco (não implanta nem vende)
                      if (e.button !== 0) return;
                      setHoveredCard(null);
                      setDraggingBench({ piece: b, startX: e.clientX, startY: e.clientY });
                    }}
                    onClick={() => {
                      if (benchDropAtRef.current) return;
                      if (tft.subfase !== 'prep' || tft.round === 1 || isScouting) return;
                      playSound('carta');
                      void send({ t: 'tftColocarBanco', uid: b.uid });
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (tft.subfase === 'prep' && tft.round > 1 && !isScouting) {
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
                      <ItemChips items={b.items} size={16} />
                    </div>
                    <span className="tft-bench-card__name">{b.char.nome}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div ref={shopDockRef} className="tft-shop-dock">
            {tft.round === 1 && (
              <div className="tft-r1-lock-banner">
                <strong>⚔️ RODADA 1 · DUELO DOS TIMES DO LIAR&apos;S JUDEU BAR ({timeLeftSec}s)</strong>
                <span>Ninguém compra ou mexe no campo agora — a Loja e o reposicionamento abrem na Rodada 2!</span>
              </div>
            )}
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
                  <span className="tft-act-btn__lbl">XP</span>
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
                  <span className="tft-act-btn__lbl">ROLL</span>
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
                    onPointerDown={(e) => {
                      setHoveredCard(null);
                      shopDrag.startDrag(e, idx, slot.char);
                    }}
                    onDragStart={(e) => e.preventDefault()}
                    onClick={() => {
                      if (shopDrag.wasDrag()) return;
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
                      <span className="tft-shop-card__ovr">OVR {slot.char.ovr}</span>
                      {prog.willEvolve && prog.targetStar ? (
                        <span className="tft-shop-card__star-badge" data-evolve-star={prog.targetStar}>
                          {'★'.repeat(prog.targetStar)}
                        </span>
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

      {/* Modal do Minigame CONTEXTO (fim de cada estágio!) */}
      {tft.subfase === 'minigame' && tft.minigame && (
        <ContextoModal
          minigame={tft.minigame}
          now={now}
          myId={myId}
          isHost={Boolean(view.voce?.host)}
          onSubmitGuess={(palavra) => send({ t: 'tftContextoChute', palavra })}
          onSkip={() => void send({ t: 'tftContextoPular' })}
        />
      )}

      {/* Modal do Minigame 3D "O CHÃO É LAVA" (TODOS os 12 jogam, inclusive eliminados pra renascer!) */}
      {tft.subfase === 'minigame' && tft.lavaMinigame && (
        <LavaMinigameModal
          lava={tft.lavaMinigame}
          now={now}
          myId={myId}
          isHost={Boolean(view.voce?.host)}
          onLocalMove={(p) => void send({ t: 'tftLavaMove', ...p })}
          onSkip={() => void send({ t: 'tftLavaPular' })}
        />
      )}

      {/* Modal Pool */}
      {showPoolModal && (
        <PoolModal
          roster={tft.matchRoster}
          inPlayCounts={rivalCopies(liveInPlayCounts, [...myBoard, ...myBench])}
          subtitle="Elenco balanceado entre as 5 classes."
          onClose={() => setShowPoolModal(false)}
        />
      )}

      {/* Modal Hextech de Escolha de Super Poder ★★★ */}
      {showAwakeningModal && activeAwakening && (
        <AwakeningModal
          char={activeAwakening.char}
          options={activeAwakening.options}
          onSelect={(char, pid) => {
            playSound('carta-lendaria');
            void send({ t: 'tftEscolherPoder', charId: char.id, powerId: pid as PowerId });
          }}
        />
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
