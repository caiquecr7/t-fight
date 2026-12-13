// Tela principal do T-Fight TFT 3D (Fase 2):
// Leilão Inicial (50 cartas, 30g) → Partida TFT completa com 100 HP, 4 jogadores,
// Pool compartilhada, Loja de 5 cartas, Reroll, Trava, XP/Nível (3..8), Juros até 50g,
// Streaks, Banco de 9 espaços, Fusão automática 1★→2★→3★, Venda e Bots com IA.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Character } from '../engine/characters';
import { CLASSES, displayStats, tierOf, TIER_NAME, type Tier } from '../engine/classes';
import { usePool } from '../online/pool';
import { ClassIcon } from '../ui/battleFx';
import { initials } from '../ui/field';
import { imageFor } from '../ui/images';
import { play as playSound, setMuted, useMuted } from '../ui/sound';
import { Arena3D } from './Arena3D';
import { autoCompleteTftAuction, createTftAuction, type TftAuctionPlayer } from './auction';
import { placeCharsForSide } from './bots';
import {
  addXp,
  baseIncomeForStage,
  computeInterest,
  computePlayerDamage,
  computeRoundIncome,
  countCopiesInPlay,
  demandStatusFor,
  firstFreePlayerHex,
  resolveAutoMerges,
  rollShop,
  runBotPrepTurn,
  sellValueOf,
  shopOddsFor,
  shopProgressFor,
  stageOfRound,
  TFT_BENCH_SLOTS,
  TFT_MAX_LEVEL,
  TFT_PASSIVE_XP,
  TFT_POST_AUCTION_BONUS,
  TFT_REROLL_COST,
  TFT_START_HP,
  TFT_XP_COST,
  TFT_XP_GAIN,
  updateStreak,
  wouldMergeOnBuy,
  XP_TO_NEXT,
  type BotMatchPlayer,
  type IncomeBreakdown,
  type ShopSlot,
} from './economy';
import {
  computeSynergies,
  createBattleState,
  unitRangeOf,
  type BenchPiece,
  type PlacedPiece,
  type StarLevel,
  type TeamSide,
} from './engine';
import { isPlayerHex, sameHex, type HexCoord } from './hex';
import { findMatchupFor, pairRoundMatchups, type RoundPairing } from './matchmaking';
import { mirrorBoardPieces } from './onlineRoom';
import {
  CLASS_BASE_ULT,
  getHeroPower,
  rollAwakeningChoices,
  SUPER_POWERS,
  type MatchPowerMap,
  type PowerId,
} from './powers';
import { buildTftEntrants, TFT_ME, TftAuctionScreen } from './TftAuctionScreen';
import { StandingsPanel } from './StandingsPanel';
import { OvertimeBanner, type OvertimeNotice } from './OvertimeBanner';
import { DEFAULT_TFT_MATCH_CONFIG, type TftMatchConfig } from './TftLobby';
import '../styles/tft.css';

export function TftScreen({
  config = DEFAULT_TFT_MATCH_CONFIG,
  onBackHome,
}: {
  config?: TftMatchConfig;
  onBackHome?: () => void;
} = {}) {
  const pool = usePool();
  const [auctionSeed, setAuctionSeed] = useState(() => Date.now());
  const [draftResult, setDraftResult] = useState<{
    players: TftAuctionPlayer[];
    matchRoster: Character[];
  } | null>(() => {
    if (!config.skipAuction) return null;
    const auto = autoCompleteTftAuction(
      createTftAuction(buildTftEntrants(config.playerName, config.botCount), pool, Date.now()),
      pool,
    );
    return { players: auto.players, matchRoster: auto.matchRoster };
  });

  const handleAuctionComplete = useCallback(
    (res: { players: TftAuctionPlayer[]; matchRoster: Character[] }) => {
      setDraftResult(res);
    },
    [],
  );

  const handleNewAuction = useCallback(() => {
    const nextSeed = Date.now();
    setAuctionSeed(nextSeed);
    if (config.skipAuction) {
      const auto = autoCompleteTftAuction(
        createTftAuction(buildTftEntrants(config.playerName, config.botCount), pool, nextSeed),
        pool,
      );
      setDraftResult({ players: auto.players, matchRoster: auto.matchRoster });
    } else {
      setDraftResult(null);
    }
  }, [config.skipAuction, config.playerName, config.botCount, pool]);

  if (!draftResult) {
    return (
      <TftAuctionScreen
        key={auctionSeed}
        pool={pool}
        seed={auctionSeed}
        playerName={config.playerName}
        botCount={config.botCount}
        lotMs={config.lotMs}
        onBackHome={onBackHome}
        onComplete={handleAuctionComplete}
      />
    );
  }

  return (
    <TftArenaView
      matchRoster={draftResult.matchRoster}
      draftedPlayers={draftResult.players}
      startHp={config.startHp || TFT_START_HP}
      onNewAuction={handleNewAuction}
      onBackHome={onBackHome}
    />
  );
}

function TftArenaView({
  matchRoster,
  draftedPlayers,
  startHp,
  onNewAuction,
  onBackHome,
}: {
  matchRoster: readonly Character[];
  draftedPlayers: TftAuctionPlayer[];
  startHp: number;
  onNewAuction: () => void;
  onBackHome?: () => void;
}) {
  const muted = useMuted();
  const meDraft = useMemo(() => draftedPlayers.find((p) => p.id === TFT_ME) ?? draftedPlayers[0], [draftedPlayers]);
  const botDrafts = useMemo(() => draftedPlayers.filter((p) => p.id !== meDraft.id), [draftedPlayers, meDraft.id]);

  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<'prep' | 'combat' | 'result'>('prep');
  const [scoutId, setScoutId] = useState<string | null>(null);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [showPoolModal, setShowPoolModal] = useState(false);

  // Estado do jogador humano (sobra do leilão + 5g de bônus de entrada no Estágio 1!)
  const [hp, setHp] = useState(startHp);
  const [gold, setGold] = useState(meDraft.gold + TFT_POST_AUCTION_BONUS);
  const [level, setLevel] = useState(3);
  const [xp, setXp] = useState(0);
  const [streak, setStreak] = useState(0);
  const [board, setBoard] = useState<PlacedPiece[]>(() => placeCharsForSide(meDraft.team, 0, 'p', 3, 1));
  const [bench, setBench] = useState<BenchPiece[]>([]);
  /** Super Poderes ★★★ escolhidos pelo jogador (chave = char.id). */
  const [chosenPowers, setChosenPowers] = useState<MatchPowerMap>({});
  const chosenPowersRef = useRef<MatchPowerMap>({});
  chosenPowersRef.current = chosenPowers;
  /** Fila de escolhas de Super Poder ★★★ pendentes (abre modal com 3 opções estilo Augment!). */
  const [pendingAwakenings, setPendingAwakenings] = useState<Array<{ char: Character; options: PowerId[] }>>([]);
  const [forceAwakenOpen, setForceAwakenOpen] = useState(false);

  // Bots oponentes também recebem +5g de entrada no Estágio 1
  const [bots, setBots] = useState<BotMatchPlayer[]>(() =>
    botDrafts.map((b, i) => ({
      id: b.id,
      nome: b.nome,
      hp: startHp,
      gold: b.gold + TFT_POST_AUCTION_BONUS,
      level: 3,
      xp: 0,
      streak: 0,
      eliminated: false,
      eliminatedOrder: 0,
      board: placeCharsForSide(b.team, 1, `e${i}`, 3, i + 2),
      bench: [],
    })),
  );
  const [roundPairings, setRoundPairings] = useState<RoundPairing[]>(() =>
    pairRoundMatchups([TFT_ME, ...botDrafts.map((b) => b.id)], Date.now()),
  );
  const myMatchup = useMemo(() => findMatchupFor(roundPairings, TFT_ME), [roundPairings]);
  const opponentId = myMatchup?.opponentId ?? botDrafts[0]?.id ?? 'bot-0';
  const againstGhost = Boolean(myMatchup?.againstGhost);

  // Loja inicial (usando elenco fechado de 28 personagens + peso dinâmico por demanda + afinidade)
  const [shop, setShop] = useState<ShopSlot[]>(() => {
    const initialInPlay = new Map<string, number>();
    for (const p of draftedPlayers) {
      for (const c of p.team) initialInPlay.set(c.id, (initialInPlay.get(c.id) ?? 0) + 1);
    }
    const myInitialIds = new Set(meDraft.team.map((c) => c.id));
    return rollShop(matchRoster, 3, Date.now(), 1, initialInPlay, myInitialIds);
  });
  const [shopLocked, setShopLocked] = useState(false);

  // Resultado da rodada atual + fim de partida
  const [roundResult, setRoundResult] = useState<{
    won: boolean;
    dmg: number;
    oppName: string;
    againstGhost: boolean;
    income: IncomeBreakdown;
    newStreak: number;
  } | null>(null);
  const [matchOver, setMatchOver] = useState<{ place: number; won: boolean } | null>(null);
  const [mergeBanner, setMergeBanner] = useState<string | null>(null);
  const [fusionFx, setFusionFx] = useState<{ key: number; char: Character; newStars: StarLevel; copiesUsed: number } | null>(null);
  const [goldDelta, setGoldDelta] = useState<{ key: number; amount: number } | null>(null);
  const [stageBanner, setStageBanner] = useState<{ title: string; sub: string } | null>({
    title: 'ESTÁGIO 1 COMEÇANDO!',
    sub: `Todos receberam +🪙${TFT_POST_AUCTION_BONUS} · Renda base: +5g por rodada`,
  });

  // Esconde automaticamente o banner inicial do Estágio 1 após 3,2s
  useEffect(() => {
    if (!stageBanner) return;
    const id = window.setTimeout(() => setStageBanner(null), 3200);
    return () => window.clearTimeout(id);
  }, [stageBanner]);

  const [hoveredCard, setHoveredCard] = useState<{
    char: Character;
    stars: StarLevel;
    x: number;
    y: number;
    uid?: string;
    team?: TeamSide;
    onBoard?: boolean;
  } | null>(null);
  const [battleHud, setBattleHud] = useState({ elapsed: 0, alive0: 3, alive1: 3 });
  const [overtime, setOvertime] = useState<OvertimeNotice | null>(null);
  const [draggingBench, setDraggingBench] = useState<{ piece: BenchPiece; startX: number; startY: number } | null>(null);
  const [overSellFromBench, setOverSellFromBench] = useState(false);
  const [draggingBoard, setDraggingBoard] = useState<{ uid: string; char: Character; stars: StarLevel; x: number; y: number } | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const shopDockRef = useRef<HTMLDivElement | null>(null);
  const benchRowRef = useRef<HTMLDivElement | null>(null);
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const arenaRef = useRef<Arena3D | null>(null);
  const elimCounterRef = useRef(0);

  // Refs para callbacks frescos dentro do Arena3D
  const boardRef = useRef(board);
  boardRef.current = board;
  const benchRef = useRef(bench);
  benchRef.current = bench;
  const levelRef = useRef(level);
  levelRef.current = level;
  const battleAliveRef = useRef({ alive0: 3, alive1: 3 });
  const stateRef = useRef({ round, hp, gold, streak, bots, opponentId, againstGhost, roundPairings });
  stateRef.current = { round, hp, gold, streak, bots, opponentId, againstGhost, roundPairings };

  const currentOpponent = useMemo(
    () => bots.find((b) => b.id === opponentId) ?? bots.find((b) => !b.eliminated) ?? bots[0],
    [bots, opponentId],
  );

  const showMergeToast = useCallback((msg: string, isThreeStar: boolean) => {
    setMergeBanner(msg);
    playSound(isThreeStar ? 'carta-lendaria' : 'carta-rara');
    window.setTimeout(() => {
      setMergeBanner((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  const moveBoardPiece = useCallback((uid: string, toHex: HexCoord) => {
    setBoard((prev) => {
      const moving = prev.find((p) => p.uid === uid);
      if (!moving || sameHex(moving.hex, toHex)) return prev;
      const occupant = prev.find((p) => sameHex(p.hex, toHex));
      return prev.map((p) => {
        if (p.uid === uid) return { ...p, hex: { ...toHex } };
        if (occupant && p.uid === occupant.uid) return { ...p, hex: { ...moving.hex } };
        return p;
      });
    });
  }, []);

  const sendToBench = useCallback((uid: string) => {
    const piece = boardRef.current.find((p) => p.uid === uid);
    if (!piece) return;
    if (benchRef.current.length >= TFT_BENCH_SLOTS) return;
    setBoard((prev) => prev.filter((p) => p.uid !== uid));
    setBench((prev) => [...prev, { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0 }]);
  }, []);

  const deployFromBench = useCallback((uid: string, targetHex?: HexCoord) => {
    const piece = benchRef.current.find((b) => b.uid === uid);
    if (!piece) return;
    const currentBoard = boardRef.current;

    if (targetHex && isPlayerHex(targetHex)) {
      const occupant = currentBoard.find((p) => sameHex(p.hex, targetHex));
      if (occupant) {
        setBoard((prev) =>
          prev.map((p) =>
            p.uid === occupant.uid
              ? { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, hex: { ...targetHex } }
              : p,
          ),
        );
        setBench((prev) =>
          prev.map((b) =>
            b.uid === uid
              ? { uid: occupant.uid, char: occupant.char, stars: occupant.stars, progress: occupant.progress ?? 0 }
              : b,
          ),
        );
        playSound('carta');
        return;
      }
      if (currentBoard.length >= levelRef.current) return;
      setBoard((prev) => [...prev, { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, hex: { ...targetHex } }]);
      setBench((prev) => prev.filter((b) => b.uid !== uid));
      playSound('carta');
      return;
    }

    if (currentBoard.length >= levelRef.current) return;
    const freeHex = firstFreePlayerHex(currentBoard);
    if (!freeHex) return;
    setBoard((prev) => [...prev, { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, hex: freeHex }]);
    setBench((prev) => prev.filter((b) => b.uid !== uid));
    playSound('carta');
  }, []);

  const pointInEl = (el: HTMLElement | null, x: number, y: number): boolean => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  const sellUnit = useCallback(
    (uid: string, onBoard: boolean) => {
      if (phase !== 'prep') return;
      if (onBoard) {
        const piece = boardRef.current.find((p) => p.uid === uid);
        if (!piece) return;
        const val = sellValueOf(piece.char, piece.stars, piece.progress ?? 0);
        setBoard((prev) => prev.filter((p) => p.uid !== uid));
        setGold((g) => g + val);
        setGoldDelta({ key: Date.now(), amount: val });
        window.setTimeout(() => setGoldDelta(null), 1500);
        setHoveredCard(null);
        playSound('compra');
      } else {
        const piece = benchRef.current.find((b) => b.uid === uid);
        if (!piece) return;
        const val = sellValueOf(piece.char, piece.stars, piece.progress ?? 0);
        setBench((prev) => prev.filter((b) => b.uid !== uid));
        setGold((g) => g + val);
        setGoldDelta({ key: Date.now(), amount: val });
        window.setTimeout(() => setGoldDelta(null), 1500);
        setHoveredCard(null);
        playSound('compra');
      }
    },
    [phase],
  );

  const sellUnitRef = useRef(sellUnit);
  sellUnitRef.current = sellUnit;

  const handleBoardDropClient = useCallback(
    (uid: string, clientX: number, clientY: number): boolean => {
      if (pointInEl(shopDockRef.current, clientX, clientY)) {
        sellUnitRef.current(uid, true);
        return true;
      }
      if (pointInEl(benchRowRef.current, clientX, clientY)) {
        if (benchRef.current.length >= TFT_BENCH_SLOTS) return true;
        sendToBench(uid);
        playSound('carta');
        return true;
      }
      return false;
    },
    [sendToBench],
  );

  // Atalho de teclado `E` para vender a carta sob o mouse (igual TFT!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'e' || !hoveredCard?.uid || hoveredCard.team !== 0 || phase !== 'prep') return;
      sellUnit(hoveredCard.uid, Boolean(hoveredCard.onBoard));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hoveredCard, phase, sellUnit]);

  // Fim de combate: calcula dano aos jogadores, simulação de todos os confrontos paralelos (incluindo 👻 Fantasma), economia e eliminação
  const handleBattleEnd = useCallback((winner: TeamSide) => {
    const { round: curRound, hp: curHp, gold: curGold, streak: curStreak, bots: curBots, opponentId: curOppId, againstGhost: curGhost, roundPairings: curPairings } = stateRef.current;
    const { alive0, alive1 } = battleAliveRef.current;
    const won = winner === 0;
    const newStreak = updateStreak(curStreak, won);
    const income = computeRoundIncome(curRound, curGold, won, newStreak);
    const dmg = computePlayerDamage(curRound, won ? alive0 : alive1);

    const nextHp = won ? curHp : Math.max(0, curHp - dmg);
    setHp(nextHp);
    setStreak(newStreak);
    // Paga a renda da rodada IMEDIATAMENTE ao fim do combate (igual aos bots e ao TFT real!)
    setGold((g) => g + income.total);
    setGoldDelta({ key: Date.now(), amount: income.total });
    window.setTimeout(() => setGoldDelta(null), 1600);

    // Resolve todos os confrontos da rodada (reais 1v1 e 👻 Fantasma quando há número ímpar de vivos)
    const opp = curBots.find((b) => b.id === curOppId);
    const botById = new Map(curBots.map((b) => [b.id, b]));
    const powerOf = (id: string) => {
      if (id === TFT_ME) {
        return boardRef.current.reduce((s, p) => s + p.char.ovr * (p.stars === 3 ? 2.4 : p.stars === 2 ? 1.6 : 1), 0);
      }
      const b = botById.get(id);
      return b ? b.board.reduce((s, p) => s + p.char.ovr * (p.stars === 3 ? 2.4 : p.stars === 2 ? 1.6 : 1), 0) : 0;
    };

    const botOutcome = new Map<string, { won: boolean; dmg: number }>();
    for (const pair of curPairings) {
      // Confronto envolvendo o jogador humano
      if (pair.a === TFT_ME || (!pair.bIsGhost && pair.b === TFT_ME)) {
        if (!pair.bIsGhost) {
          const otherBotId = pair.a === TFT_ME ? pair.b : pair.a;
          botOutcome.set(otherBotId, { won: !won, dmg: won ? dmg : 0 });
        }
        // Se pair.bIsGhost === true, o dono do Fantasma NÃO perde HP deste duelo!
        continue;
      }

      // Confronto paralelo entre bots (ou bot vs Fantasma)
      const pA = powerOf(pair.a);
      const pB = powerOf(pair.b);
      const aWins = pA >= pB;
      const sideDmg = computePlayerDamage(curRound, 2);
      botOutcome.set(pair.a, { won: aWins, dmg: aWins ? 0 : sideDmg });
      if (!pair.bIsGhost) {
        botOutcome.set(pair.b, { won: !aWins, dmg: aWins ? sideDmg : 0 });
      }
    }

    const updatedBots = curBots.map((b) => {
      if (b.eliminated) return b;
      const res = botOutcome.get(b.id) ?? { won: true, dmg: 0 };
      const bHp = Math.max(0, b.hp - res.dmg);
      const bStreak = updateStreak(b.streak, res.won);
      const bInc = computeRoundIncome(curRound, b.gold, res.won, bStreak);
      const eliminated = bHp <= 0;

      if (eliminated && !b.eliminated) {
        elimCounterRef.current += 1;
      }

      return {
        ...b,
        hp: bHp,
        gold: b.gold + bInc.total,
        streak: bStreak,
        eliminated,
        eliminatedOrder: eliminated ? elimCounterRef.current : b.eliminatedOrder,
      };
    });

    setBots(updatedBots);
    setRoundResult({ won, dmg, oppName: opp?.nome ?? 'Bot', againstGhost: curGhost, income, newStreak });
    setPhase('result');

    const aliveBotsAfter = updatedBots.filter((b) => !b.eliminated).length;
    if (nextHp <= 0) {
      setMatchOver({ place: aliveBotsAfter + 1, won: false });
      playSound('derrota');
    } else if (aliveBotsAfter === 0) {
      setMatchOver({ place: 1, won: true });
      playSound('campeao');
    } else {
      playSound(won ? 'vitoria' : 'derrota');
    }
  }, []);

  // Inicializa a Arena3D uma única vez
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
        setDraggingBoard(info);
        if (info) setHoveredCard(null);
      },
      onBoardDropClient: handleBoardDropClient,
      onMoveBoardPiece: moveBoardPiece,
      onSendToBench: sendToBench,
      onBattleEnd: (winner) => {
        setOvertime(null);
        handleBattleEnd(winner);
      },
      onBattleTick: (elapsed, alive0, alive1) => {
        battleAliveRef.current = { alive0, alive1 };
        setBattleHud({ elapsed, alive0, alive1 });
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
  }, [moveBoardPiece, sendToBench, handleBattleEnd, handleBoardDropClient]);

  useEffect(() => {
    arenaRef.current?.setSpeed(speed);
  }, [speed]);

  // Acende os Orbes de Ouro 3D nas laterais do tabuleiro (1 orbe a cada 5g guardados, até 8 orbes = 40g)
  useEffect(() => {
    arenaRef.current?.setGoldOrbs(Math.min(8, Math.floor(gold / 5)));
  }, [gold]);

  useEffect(() => {
    if (phase !== 'prep' || !currentOpponent) return;
    setOvertime(null);
    if (scoutId) {
      const botA = bots.find((b) => b.id === scoutId && !b.eliminated);
      const pair = roundPairings.find((p) => p.a === scoutId || (!p.bIsGhost && p.b === scoutId));
      const oppId = pair ? (pair.a === scoutId ? pair.b : pair.a) : null;
      const botB = oppId ? bots.find((b) => b.id === oppId) : null;
      if (botA) {
        arenaRef.current?.setPrepPieces(mirrorBoardPieces(botA.board), botB ? botB.board : []);
        return;
      }
    }
    arenaRef.current?.setPrepPieces(board, currentOpponent.board);
  }, [phase, board, currentOpponent, scoutId, bots, roundPairings]);

  // Arraste do banco para o tabuleiro 3D (ZERO re-renders do React durante o movimento → 120 FPS cravados!)
  useEffect(() => {
    if (!draggingBench) return;
    const piece = draggingBench.piece;
    arenaRef.current?.setExternalDragHighlight(true);

    // Cacheia o retângulo da loja uma única vez ao iniciar o arraste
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
      const isOver = Boolean(
        shopRect && lastX >= shopRect.left && lastX <= shopRect.right && lastY >= shopRect.top && lastY <= shopRect.bottom,
      );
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
        sellUnitRef.current(piece.uid, false);
        return;
      }
      if (hex && isPlayerHex(hex)) deployFromBench(piece.uid, hex);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    return () => {
      arenaRef.current?.setExternalDragHighlight(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingBench, deployFromBench]);

  // Contagem ao vivo de cópias em jogo (todos os jogadores vivos) para o peso dinâmico da loja
  const liveInPlayCounts = useMemo(() => {
    const rosters: Array<ReadonlyArray<{ char: Character; stars: StarLevel; progress?: number }>> = [board, bench];
    for (const b of bots) {
      if (!b.eliminated) {
        rosters.push(b.board, b.bench);
      }
    }
    return countCopiesInPlay(rosters);
  }, [board, bench, bots]);

  const myUnmaxedIds = useMemo(
    () => new Set([...board, ...bench].filter((x) => x.stars < 3).map((x) => x.char.id)),
    [board, bench],
  );

  const triggerFusionCelebration = useCallback(
    (ev: { uid: string; char: Character; newStars: StarLevel; onBoard: boolean; copiesUsed: number }) => {
      const msg = `✨ EVOLUÇÃO ${'★'.repeat(ev.newStars)}! ${ev.char.nome} subiu para ${ev.newStars}★!`;
      showMergeToast(msg, ev.newStars >= 2);
      const key = Date.now();
      setFusionFx({ key, char: ev.char, newStars: ev.newStars, copiesUsed: ev.copiesUsed });
      window.setTimeout(() => {
        setFusionFx((cur) => (cur?.key === key ? null : cur));
      }, 1550);
      if (ev.onBoard) {
        window.requestAnimationFrame(() => {
          arenaRef.current?.playMergeFx(ev.uid, ev.newStars);
        });
      }
      // Ao atingir ★★★ pela primeira vez, sorteia 3 Super Poderes exclusivos da classe para o jogador escolher!
      if (ev.newStars === 3 && !chosenPowersRef.current[ev.char.id]) {
        const usedIds = Object.values(chosenPowersRef.current);
        const options = rollAwakeningChoices(ev.char.classe, usedIds, Math.random, 3);
        setPendingAwakenings((prev) =>
          prev.some((q) => q.char.id === ev.char.id) ? prev : [...prev, { char: ev.char, options }],
        );
      }
    },
    [showMergeToast],
  );

  const handleSelectAwakeningPower = useCallback(
    (char: Character, powerId: PowerId) => {
      const def = SUPER_POWERS[powerId];
      setChosenPowers((prev) => ({ ...prev, [char.id]: powerId }));
      setPendingAwakenings((prev) => prev.filter((q) => q.char.id !== char.id));
      setForceAwakenOpen(false);
      showMergeToast(`⚡ DESPERTAR ★★★! ${char.nome} dominou ${def.icon} ${def.nome}!`, true);
    },
    [showMergeToast],
  );

  // Comprar carta na loja (cópias 0★ vão pro banco de 12 espaços; funde com animação ao bater 3 / 4 / 5!)
  function handleBuySlot(slotIdx: number) {
    const slot = shop[slotIdx];
    if (!slot || slot.bought || gold < slot.cost) return;

    const canMergeNow = phase === 'prep'
      ? wouldMergeOnBuy(board, bench, slot.char.id)
      : !board.some((p) => p.char.id === slot.char.id) && wouldMergeOnBuy([], bench, slot.char.id);
    if (bench.length >= TFT_BENCH_SLOTS && !canMergeNow) return;

    setGold((g) => g - slot.cost);
    setShop((prev) => prev.map((s, i) => (i === slotIdx ? { ...s, bought: true } : s)));

    const newPiece: BenchPiece = {
      uid: `p-${slot.char.id}-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      char: slot.char,
      stars: 0,
      progress: 0,
    };

    if (phase === 'prep') {
      const next = resolveAutoMerges(board, [...bench, newPiece]);
      setBoard(next.board);
      setBench(next.bench);
      if (next.merged.length > 0) {
        triggerFusionCelebration(next.merged[next.merged.length - 1]);
      } else {
        playSound('compra');
      }
    } else if (board.some((p) => p.char.id === slot.char.id)) {
      // Durante combate, se o personagem já está em campo, guarda a cópia 0★ no banco para fundir direto nele ao fim da luta!
      setBench((prev) => [...prev, newPiece]);
      playSound('compra');
    } else {
      // Durante combate, se o personagem só existe no banco, pode fundir normalmente no banco
      const next = resolveAutoMerges([], [...bench, newPiece]);
      setBench(next.bench);
      if (next.merged.length > 0) {
        triggerFusionCelebration(next.merged[next.merged.length - 1]);
      } else {
        playSound('compra');
      }
    }
  }

  function handleReroll() {
    if (gold < TFT_REROLL_COST) return;
    setGold((g) => g - TFT_REROLL_COST);
    setShopLocked(false);
    setShop(rollShop(matchRoster, level, Date.now(), round, liveInPlayCounts, myUnmaxedIds));
    playSound('carta');
  }

  function handleBuyXp() {
    if (level >= TFT_MAX_LEVEL || gold < TFT_XP_COST) return;
    setGold((g) => g - TFT_XP_COST);
    const res = addXp(level, xp, TFT_XP_GAIN);
    setLevel(res.level);
    setXp(res.xp);
    playSound(res.leveledUp ? 'carta-rara' : 'lance');
  }

  const activeAwakening = pendingAwakenings[0] ?? null;
  const showAwakeningModal = Boolean(activeAwakening && (phase === 'prep' || forceAwakenOpen));

  // Atalhos clássicos de TFT: D = Reroll, F = Comprar XP
  const hotkeysRef = useRef({ reroll: handleReroll, buyXp: handleBuyXp, blocked: false });
  hotkeysRef.current = {
    reroll: handleReroll,
    buyXp: handleBuyXp,
    blocked: Boolean(matchOver) || showPoolModal || showAwakeningModal,
  };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || hotkeysRef.current.blocked) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === 'd') {
        e.preventDefault();
        hotkeysRef.current.reroll();
      } else if (k === 'f') {
        e.preventDefault();
        hotkeysRef.current.buyXp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function startFight() {
    if (phase !== 'prep' || board.length === 0 || !currentOpponent) return;
    setScoutId(null);
    const state = createBattleState(board, currentOpponent.board, Date.now(), chosenPowers, currentOpponent.powers);
    battleAliveRef.current = { alive0: board.length, alive1: currentOpponent.board.length };
    setBattleHud({ elapsed: 0, alive0: board.length, alive1: currentOpponent.board.length });
    setRoundResult(null);
    setPhase('combat');
    playSound('apito');
    arenaRef.current?.startCombat(state);
  }

  function advanceNextRound() {
    if (matchOver || !roundResult) return;
    const nextRound = round + 1;

    // 1. Aplica XP passivo da nova rodada (o ouro já foi creditado imediatamente no fim do combate!)
    const xpRes = addXp(level, xp, TFT_PASSIVE_XP);
    setLevel(xpRes.level);
    setXp(xpRes.xp);

    // 2. Caso o jogador tenha feito compra durante o combate, resolve fusões pendentes com o tabuleiro agora!
    const mergedNow = resolveAutoMerges(board, bench);
    setBoard(mergedNow.board);
    setBench(mergedNow.bench);
    if (mergedNow.merged.length > 0) {
      triggerFusionCelebration(mergedNow.merged[mergedNow.merged.length - 1]);
    }

    // 3. Turno de preparação dos bots vivos (peso dinâmico atualizado a cada compra)
    const mutableInPlay = new Map(liveInPlayCounts);
    const nextBots = bots.map((b, i) => runBotPrepTurn(b, mutableInPlay, matchRoster, nextRound, Date.now() + i * 31));
    setBots(nextBots);

    // 4. Sorteia os confrontos da próxima rodada (com 👻 Fantasma automático se sobrar número ímpar de vivos!)
    const aliveBots = nextBots.filter((b) => !b.eliminated);
    if (aliveBots.length > 0) {
      const lastOpp = new Map<string, string>();
      for (const p of roundPairings) {
        lastOpp.set(p.a, p.b);
        if (!p.bIsGhost) lastOpp.set(p.b, p.a);
      }
      setRoundPairings(
        pairRoundMatchups([TFT_ME, ...aliveBots.map((b) => b.id)], Date.now() + nextRound * 97, lastOpp),
      );
    }

    // 5. Atualiza loja grátis (se não estiver travada) com peso dinâmico + afinidade
    if (!shopLocked) {
      const nextUnmaxed = new Set([...mergedNow.board, ...mergedNow.bench].filter((x) => x.stars < 3).map((x) => x.char.id));
      setShop(rollShop(matchRoster, xpRes.level, Date.now() + nextRound * 13, nextRound, mutableInPlay, nextUnmaxed));
    } else {
      setShopLocked(false);
    }

    const prevStage = stageOfRound(round);
    const nextStage = stageOfRound(nextRound);
    if (nextStage > prevStage) {
      const nextBase = baseIncomeForStage(nextStage);
      const prevBase = baseIncomeForStage(prevStage);
      setStageBanner({
        title: `ESTÁGIO ${nextStage}!`,
        sub:
          nextBase > prevBase
            ? `💰 Renda base aumentou para +${nextBase}g por rodada!`
            : `Renda base mantida em +${nextBase}g por rodada`,
      });
    }

    setRound(nextRound);
    setRoundResult(null);
    setPhase('prep');
    playSound(nextStage > prevStage || xpRes.leveledUp ? 'carta-rara' : 'carta');
  }

  const synergies = useMemo(() => computeSynergies(board), [board]);
  const boardClasses = useMemo(() => new Set(board.map((p) => p.char.classe)), [board]);
  const { odds, focus: shopFocus } = shopOddsFor(round, level);
  const xpReq = XP_TO_NEXT[level];
  const nextInterest = computeInterest(gold);

  // Placar dos jogadores ordenado por HP
  const standings = useMemo(() => {
    const list = [
      { id: TFT_ME, nome: meDraft.nome, hp, gold, level, streak, isMe: true, eliminated: hp <= 0 },
      ...bots.map((b) => ({
        id: b.id,
        nome: b.nome,
        hp: b.hp,
        gold: b.gold,
        level: b.level,
        streak: b.streak,
        isMe: false,
        eliminated: b.eliminated,
      })),
    ];
    return list.sort((a, b) => b.hp - a.hp);
  }, [hp, gold, level, streak, bots]);

  const activeDrag = draggingBoard
    ? {
        sellVal: sellValueOf(
          draggingBoard.char,
          draggingBoard.stars,
          board.find((p) => p.uid === draggingBoard.uid)?.progress ?? 0,
        ),
        fromBoard: true,
      }
    : draggingBench
      ? {
          sellVal: sellValueOf(draggingBench.piece.char, draggingBench.piece.stars, draggingBench.piece.progress ?? 0),
          fromBoard: false,
        }
      : null;

  const overShopSell = Boolean(
    draggingBoard
      ? pointInEl(shopDockRef.current, draggingBoard.x, draggingBoard.y)
      : overSellFromBench,
  );
  const overBenchDrop = Boolean(
    draggingBoard && pointInEl(benchRowRef.current, draggingBoard.x, draggingBoard.y),
  );

  return (
    <div className="tft-root">
      <div ref={canvasHostRef} className="tft-canvas-host" />
      <div ref={overlayRef} className="tft-overlay-layer" />

      {/* Top HUD */}
      <header className="tft-topbar">
        <div className="tft-brand">
          <span className="tft-brand__logo">T-FIGHT</span>
          <span className="tft-brand__tag">TFT 3D</span>
          <span className="tft-pill">
            Estágio {stageOfRound(round)}-{((round - 1) % 3) + 1}
          </span>
        </div>

        <div className="tft-controls">
          {activeAwakening && !showAwakeningModal && (
            <button
              type="button"
              className="tft-awaken-pill keep-motion"
              onClick={() => setForceAwakenOpen(true)}
              title={`Escolher Super Poder ★★★ de ${activeAwakening.char.nome}`}
            >
              ✨ Escolher Poder ★★★
            </button>
          )}

          <span
            className="tft-gold-pill"
            title={`Ouro atual · Estágio ${stageOfRound(round)}: +${baseIncomeForStage(stageOfRound(round))}g base · Incoming: +${nextInterest}g (+2g a cada 5g, máx +16g em 40g) · Vitória: +5g`}
          >
            🪙 {gold} <small className="tft-gold-pill__int">+{nextInterest}j</small>
            {goldDelta && (
              <span key={goldDelta.key} className="tft-gold-delta keep-motion">
                +{goldDelta.amount}g
              </span>
            )}
          </span>

          <button type="button" className="tft-chip-btn" onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}>
            {speed}x
          </button>

          <button type="button" className="tft-chip-btn" onClick={() => setShowPoolModal(true)} title="Ver os 36 personagens sorteados nesta partida e quantas cópias restam">
            📖 Pool ({matchRoster.length})
          </button>

          <button type="button" className="tft-chip-btn" onClick={onNewAuction} title="Reiniciar partida do Leilão Inicial">
            🔄 Novo leilão
          </button>

          {onBackHome && (
            <button type="button" className="tft-chip-btn" onClick={onBackHome} title="Voltar para a tela inicial">
              🏠 Início
            </button>
          )}

          <button type="button" className="tft-chip-btn" onClick={() => setMuted(!muted)} aria-label={muted ? 'Ativar som' : 'Silenciar som'}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* Banner de anúncio de Estágio (Estágio 1 começando / Estágio 2 +10g / Estágio 3 +15g) */}
      {stageBanner && (
        <div className="tft-stage-banner" role="status">
          <strong>{stageBanner.title}</strong>
          <span>{stageBanner.sub}</span>
        </div>
      )}

      {/* Alerta de Fusão ★★ / ★★★ */}
      {mergeBanner && <div className="tft-merge-toast">{mergeBanner}</div>}

      {/* Animação cinematográfica rápida das cartas se fundindo (não bloqueia cliques!) */}
      {fusionFx && (
        <div key={fusionFx.key} className="tft-fusion-fx keep-motion" data-star={fusionFx.newStars} aria-hidden="true">
          <div className="tft-fusion-fx__rays keep-motion" />
          <div className="tft-fusion-fx__flash keep-motion" />
          <img src={imageFor(fusionFx.char.id)} alt="" className="tft-fusion-fx__ghost tft-fusion-fx__ghost--l keep-motion" />
          <img src={imageFor(fusionFx.char.id)} alt="" className="tft-fusion-fx__ghost tft-fusion-fx__ghost--r keep-motion" />
          <div className="tft-fusion-fx__hero keep-motion">
            <img src={imageFor(fusionFx.char.id)} alt={fusionFx.char.nome} />
            <span className="tft-fusion-fx__stars keep-motion">{'★'.repeat(fusionFx.newStars)}</span>
            <strong>{fusionFx.char.nome}</strong>
          </div>
        </div>
      )}

      {/* Banner cinematográfico de OVERTIME · MORTE SÚBITA (25s +40% / 55s +80%) */}
      <OvertimeBanner overtime={phase === 'combat' ? overtime : null} />

      {/* Coluna esquerda: Status da Rodada + Sinergias ao vivo */}
      <aside className="tft-left-col" aria-label="Status da rodada e sinergias">
        <div className="tft-round-card" data-phase={phase}>
          {phase === 'prep' ? (
            <>
              <div className="tft-round-card__head">
                <span className="tft-matchbar__status">PREPARAÇÃO</span>
                <span className="tft-round-card__cap">
                  {board.length}/{level}
                </span>
              </div>
              <div className="tft-round-card__sub">
                Próx. duelo:{' '}
                <strong>
                  {againstGhost ? `👻 Fantasma de ${currentOpponent?.nome}` : currentOpponent?.nome}
                </strong>{' '}
                (Nv.{currentOpponent?.level})
              </div>
            </>
          ) : (
            <>
              <div className="tft-round-card__head">
                <span className="tft-matchbar__status">⚔️ COMBATE</span>
                <span className="tft-matchbar__vs">{Math.floor(battleHud.elapsed)}s</span>
              </div>
              <div className="tft-round-card__duel">
                <span className="tft-matchbar__team tft-matchbar__team--ally">VOCÊ ({battleHud.alive0})</span>
                <span className="tft-muted">×</span>
                <span className="tft-matchbar__team tft-matchbar__team--enemy">
                  {againstGhost ? `👻 ${currentOpponent?.nome}` : currentOpponent?.nome} ({battleHud.alive1})
                </span>
              </div>
            </>
          )}
        </div>

        <div className="tft-synergies-box">
          <div className="tft-panel-head">Sinergias</div>
          {synergies.length === 0 ? (
            <p className="tft-muted">Coloque cartas no tabuleiro.</p>
          ) : (
            <ul className="tft-syn-list">
              {synergies.map((s) => (
                <li key={s.classe} className="tft-syn-item" data-tier={s.tier} title={s.desc}>
                  <span className="tft-syn-icon" data-classe={s.classe}>
                    <ClassIcon classe={s.classe} />
                  </span>
                  <div className="tft-syn-body">
                    <div className="tft-syn-row">
                      <strong>{s.nome}</strong>
                    </div>
                    <div className="tft-syn-tiers" aria-label={`Patamar ativo: ${s.count} unidades`}>
                      {s.thresholds.map((th, idx) => (
                        <span
                          key={th}
                          className="tft-syn-pip"
                          data-active={s.tier === idx + 1 || undefined}
                          data-tier={s.tier}
                        >
                          {th}
                        </span>
                      ))}
                    </div>
                    <span className="tft-syn-desc">{s.desc}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Painel direito superior: Confrontos agrupados por duelo + cor única por jogador */}
      <StandingsPanel
        title={`Confrontos (${startHp} HP)`}
        players={standings.map((p) => ({
          id: p.id,
          nome: p.nome,
          hp: p.hp,
          gold: p.gold,
          level: p.level,
          streak: p.streak,
          eliminated: p.eliminated,
          eliminatedOrder: p.eliminated ? 1 : 0,
        }))}
        pairings={roundPairings}
        myId={TFT_ME}
        startHp={startHp}
        activeViewId={scoutId ?? TFT_ME}
        isScouting={Boolean(scoutId)}
        onReturnHome={() => setScoutId(null)}
        onSelectDuel={(duelId) => {
          if (phase !== 'prep') return;
          setScoutId(duelId === TFT_ME ? null : duelId);
        }}
      />

      {/* Card Zoom Preview acompanhando o mouse (foto HD + stats compactos + Ultimate, sem janela lateral fixa!) */}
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
        const hProg = shopProgressFor(board, bench, hoveredCard.char.id);
        const baseUlt = CLASS_BASE_ULT[hoveredCard.char.classe];
        const powerMapForUnit = hoveredCard.team === 1 ? currentOpponent?.powers : chosenPowers;
        const chosenPower = hoveredCard.stars >= 3 ? getHeroPower(hoveredCard.char.id, powerMapForUnit) : null;
        return (
          <aside
            className="tft-hover-card keep-motion"
            data-tier={tierOf(hoveredCard.char.ovr)}
            style={{ left, top }}
            aria-hidden="true"
          >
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

      {/* Banner de Resultado da Rodada (com detalhamento da economia!) */}
      {phase === 'result' && roundResult && !matchOver && (
        <div className="tft-result-banner" data-win={roundResult.won || undefined}>
          <div className="tft-result-banner__title">{roundResult.won ? 'VITÓRIA!' : `DERROTA (-${roundResult.dmg} HP)`}</div>
          <p className="tft-result-banner__sub">
            {roundResult.won
              ? roundResult.againstGhost
                ? `Você venceu o 👻 Fantasma de ${roundResult.oppName}!`
                : `Você causou ${roundResult.dmg} de dano em ${roundResult.oppName}!`
              : roundResult.againstGhost
                ? `O 👻 Fantasma de ${roundResult.oppName} venceu esta rodada.`
                : `${roundResult.oppName} venceu esta rodada.`}
          </p>
          <div className="tft-income-breakdown">
            <span>🪙 +{roundResult.income.base} base</span>
            {roundResult.income.interest > 0 && <span>+{roundResult.income.interest} juros</span>}
            {roundResult.income.winBonus > 0 && <span>+{roundResult.income.winBonus} vitória</span>}
            {roundResult.income.streakBonus > 0 && <span>+{roundResult.income.streakBonus} streak</span>}
            <strong>= +{roundResult.income.total}g (+{TFT_PASSIVE_XP} XP)</strong>
          </div>
          <div className="tft-result-banner__actions">
            <button type="button" className="btn" onClick={advanceNextRound}>
              Próxima rodada →
            </button>
          </div>
        </div>
      )}

      {/* Modal de Fim de Partida (Campeão ou Eliminado) */}
      {matchOver && (
        <div className="tft-matchover">
          <div className="tft-matchover__card" data-win={matchOver.won || undefined}>
            <div className="tft-matchover__crown">{matchOver.won ? '🏆' : '💀'}</div>
            <h2>{matchOver.won ? 'CAMPEÃO DO T-FIGHT TFT!' : `${matchOver.place}º LUGAR · ELIMINADO`}</h2>
            <p>
              {matchOver.won
                ? `Você eliminou todos os adversários em ${round} rodadas!`
                : `Você resistiu até a rodada ${round}. Bora pra revanche!`}
            </p>
            <button type="button" className="btn" onClick={onNewAuction}>
              🔄 Nova partida (Leilão Inicial)
            </button>
          </div>
        </div>
      )}

      {/* Área Inferior Integrada: Banco de 12 espaços + Loja TFT de 5 cartas + XP/Reroll + Botão LUTAR */}
      <footer className="tft-bottom-hud">
        {/* Linha de cima: Banco de 12 espaços (recebe peças arrastadas do tabuleiro 3D!) */}
        <div
          ref={benchRowRef}
          className="tft-bench-row"
          data-drop-active={Boolean(draggingBoard) || undefined}
          data-drop-hover={overBenchDrop || undefined}
        >
          {draggingBoard && (
            <div
              className={`tft-bench-overlay${bench.length >= TFT_BENCH_SLOTS ? ' tft-bench-overlay--full' : ''}`}
              data-hover={overBenchDrop || undefined}
            >
              <span>{bench.length >= TFT_BENCH_SLOTS ? '🚫 BANCO LOTADO' : '📦 GUARDAR NO BANCO'}</span>
            </div>
          )}
          <div className="tft-bench" aria-label="Banco de reservas (12 espaços)">
            {Array.from({ length: TFT_BENCH_SLOTS }, (_, i) => {
              const b = bench[i];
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
                  onMouseEnter={(e) =>
                    setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })
                  }
                  onMouseMove={(e) =>
                    setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })
                  }
                  onMouseLeave={() => setHoveredCard(null)}
                  onPointerDown={(e) => {
                    if (phase !== 'prep' || e.button !== 0) return;
                    setHoveredCard(null);
                    setDraggingBench({ piece: b, startX: e.clientX, startY: e.clientY });
                  }}
                  onClick={() => {
                    if (phase !== 'prep') return;
                    deployFromBench(b.uid);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (phase === 'prep') sellUnit(b.uid, false);
                  }}
                  title="Clique ou arraste pro 3D · Botão direito vende"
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

        {/* Linha de baixo: Controles de Nível/XP/Reroll + Loja de 5 cartas + Botão LUTAR (vira zona de Venda ao arrastar!) */}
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
                <strong>Nível {level}</strong>
                <span>{level >= TFT_MAX_LEVEL ? 'MÁX' : `${xp}/${xpReq} XP`}</span>
              </div>
              <div className="tft-xp-bar">
                <div className="tft-xp-bar__fill" style={{ width: `${level >= TFT_MAX_LEVEL ? 100 : (xp / Math.max(1, xpReq)) * 100}%` }} />
              </div>
              <div className="tft-focus-row">Foco: {shopFocus}</div>
              <div className="tft-odds" title="Chances da loja (Rodada + Nível): Tiriça (1g) · Comum (2g) · Raro (3g) · Lendário (5g)">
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
                onClick={handleBuyXp}
                disabled={level >= TFT_MAX_LEVEL || gold < TFT_XP_COST}
                title={`Comprar +${TFT_XP_GAIN} XP por ${TFT_XP_COST}g (Atalho: F)`}
                aria-label={`Comprar XP (${TFT_XP_COST} de ouro)`}
              >
                <span className="tft-act-btn__ico" aria-hidden="true">⬆</span>
                <small>🪙{TFT_XP_COST}</small>
              </button>
              <button
                type="button"
                className="tft-act-btn tft-act-btn--roll"
                onClick={handleReroll}
                disabled={gold < TFT_REROLL_COST}
                title={`Atualizar loja por ${TFT_REROLL_COST}g (Atalho: D)`}
                aria-label={`Reroll da loja (${TFT_REROLL_COST} de ouro)`}
              >
                <span className="tft-act-btn__ico" aria-hidden="true">🎲</span>
                <small>🪙{TFT_REROLL_COST}</small>
              </button>
              <button
                type="button"
                className="tft-lock-btn"
                data-locked={shopLocked || undefined}
                onClick={() => setShopLocked((l) => !l)}
                title={shopLocked ? 'Loja travada para a próxima rodada' : 'Travar loja para a próxima rodada'}
                aria-label={shopLocked ? 'Destravar loja' : 'Travar loja'}
              >
                {shopLocked ? '🔒' : '🔓'}
              </button>
            </div>
          </div>

          {/* 5 Cartas da Loja */}
          <div className="tft-shop-cards" aria-label="Loja de campeões">
            {shop.map((slot, idx) => {
              if (slot.bought) {
                return <div key={slot.slotId} className="tft-shop-card tft-shop-card--bought">Comprada</div>;
              }
              const tier = tierOf(slot.char.ovr);
              const prog = shopProgressFor(board, bench, slot.char.id);
              const matchesSyn = boardClasses.has(slot.char.classe);
              const canMerge = wouldMergeOnBuy(board, bench, slot.char.id);
              const canAfford = gold >= slot.cost && !prog.maxed && (bench.length < TFT_BENCH_SLOTS || canMerge);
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
                    handleBuySlot(idx);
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

          {/* CTA de Luta */}
          <div className="tft-dock__cta">
            {phase === 'prep' ? (
              <button type="button" className="tft-fight-btn" onClick={startFight} disabled={board.length === 0}>
                ⚔️ LUTAR!
              </button>
            ) : phase === 'combat' ? (
              <div className="tft-combat-pill">⚔️ Em combate...</div>
            ) : (
              <button type="button" className="tft-fight-btn" onClick={advanceNextRound} disabled={Boolean(matchOver)}>
                Próx. rodada →
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Modal do Elenco da Partida (36 personagens + cópias restantes na pool) */}
      {showPoolModal && (
        <div className="tft-matchover" onClick={() => setShowPoolModal(false)}>
          <div className="tft-pool-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tft-pool-modal__head">
              <div>
                <h3>📖 Elenco desta Partida ({matchRoster.length} personagens)</h3>
                <p>Nenhuma carta zera: quanto mais jogadores têm cópias dela, menor o peso na loja (Tiriça e Comum continuam sempre frequentes).</p>
              </div>
              <button type="button" className="tft-chip-btn" onClick={() => setShowPoolModal(false)}>
                Fechar
              </button>
            </div>
            <div className="tft-pool-modal__groups">
              {(['lendario', 'raro', 'comum', 'tirica'] as Tier[]).map((t) => {
                const chars = matchRoster.filter((c) => tierOf(c.ovr) === t);
                return (
                  <div key={t} className="tft-pool-group">
                    <div className="tft-pool-group__title" data-tier={t}>
                      {TIER_NAME[t]} ({chars.length})
                    </div>
                    <div className="tft-pool-group__grid">
                      {chars.map((c) => {
                        const inPlay = liveInPlayCounts.get(c.id) ?? 0;
                        const status = demandStatusFor(c, inPlay);
                        const chosen = getHeroPower(c.id, chosenPowers);
                        return (
                          <div key={c.id} className="tft-pool-item" data-tier={t}>
                            <img src={imageFor(c.id)} alt={c.nome} />
                            <div className="tft-pool-item__info">
                              <strong>{c.nome}</strong>
                              <span>
                                {CLASSES[c.classe].nome} · OVR {c.ovr}
                                {chosen ? ` · ★★★ ${chosen.icon} ${chosen.nome}` : ''}
                              </span>
                            </div>
                            <span className="tft-pool-demand" data-level={status.label} title={`Em jogo: ${inPlay} · Peso relativo: ${status.pct}%`}>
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

      {/* Modal Hextech de Escolha de Super Poder ★★★ (3 opções exclusivas da classe!) */}
      {showAwakeningModal && activeAwakening && (
        <div className="tft-awaken-backdrop">
          <div className="tft-awaken-modal keep-motion" role="dialog" aria-modal="true" aria-label="Escolha o Super Poder 3 Estrelas">
            <div className="tft-awaken-modal__head">
              <div className="tft-awaken-modal__hero">
                <img src={imageFor(activeAwakening.char.id)} alt={activeAwakening.char.nome} />
                <span className="tft-awaken-modal__stars">★★★</span>
              </div>
              <div className="tft-awaken-modal__titles">
                <span className="tft-awaken-modal__kicker">⚡ DESPERTAR 3 ESTRELAS</span>
                <h3>Escolha o Super Poder de {activeAwakening.char.nome}</h3>
                <p>
                  Classe: <strong>{CLASSES[activeAwakening.char.classe].nome}</strong> · Escolha 1 entre 3 poderes lendários para substituir a ult deste herói!
                </p>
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
                    onClick={() => handleSelectAwakeningPower(activeAwakening.char, pid)}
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
