// Tela principal do T-Fight TFT 3D (Fase 2):
// Leilão Inicial (50 cartas, 30g) → Partida TFT completa com 100 HP, 4 jogadores,
// Pool compartilhada, Loja de 5 cartas, Reroll, Trava, XP/Nível (3..8), Juros até 50g,
// Streaks, Banco de 9 espaços, Fusão automática 1★→2★→3★, Venda e Bots com IA.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Character } from '../../../core/characters';
import { CLASSES, tierOf } from '../../../core/classes';
import { usePool } from '../../characters/pool';
import { ClassIcon } from '../../../ui/battleFx';
import { SynergyRail } from '../components/SynergyRail';
import { AvatarContext, botAvatars, type AvatarMap } from '../../../ui/avatar';
import { loadPerfil } from '../../room/client/storage';
import { initials } from '../../../ui/field';
import { imageFor } from '../../../ui/images';
import { useShopDrag } from './useShopDrag';
import { play as playSound, setMuted, useMuted } from '../../../ui/sound';
import { Arena3D } from '../render/Arena3D';
import {
  autoCompleteLiarsDraft,
  callLiarsBluff,
  createLiarsDraft,
  markLiarsTutorialReady,
  openLiarsTutorial,
  placeLiarsBid,
  randomMatchSeed,
  setLiarsPlayerExpression,
  skipCardIntroStage,
  stepLiarsDraft,
  toPublicLiarsDraftView,
  type TftLiarsDraftState,
  type TftLiarsPlayer,
} from '../economy/liarsDraft';
import { placeCharsForSide } from '../economy/bots';
import {
  addXp,
  baseIncomeForStage,
  computeInterest,
  computePlayerDamage,
  computeRoundIncome,
  countCopiesInPlay,
  rivalCopies,
  firstFreePlayerHex,
  resolveAutoMerges,
  moverNoBanco,
  normalizarSlotsBanco,
  ordenarBanco,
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
  placeBought,
  type BuyDestination,
} from '../economy/economy';
import {
  createBattleState,
  extractTeamDamageRecap,
  stepBattle,
  type BenchPiece,
  type LastFightRecap,
  type PlacedPiece,
  type StarLevel,
  type TeamSide,
  type TftBattleState,
  type UnitDamageEntry,
} from '../battle/engine';
import { buildPveEncounter, rollPveReward, stageEventFor, type PveEncounterInfo, type PveReward } from '../battle/pve';
import { isPlayerHex, sameHex, type HexCoord } from '../battle/hex';
import { findMatchupFor, pairRoundMatchups, type RoundPairing } from '../battle/matchmaking';
import { mirrorBoardPieces } from '../online/onlineRoom';
import {
  rollAwakeningChoices,
  SUPER_POWERS,
  type MatchPowerMap,
  type PowerId,
} from '../battle/powers';
import { TftArenaIntroBanner } from '../components/TftArenaIntroBanner';
import { buildTftEntrants, TFT_ME, TftLiarsDraftView } from '../components/TftLiarsDraftView';
import { AwakeningModal } from '../components/AwakeningModal';
import { OvertimeBanner, type OvertimeNotice } from '../components/OvertimeBanner';
import { ItemRail } from '../components/ItemRail';
import { ItemChips, ItemIcon, ItemTooltip } from '../components/ItemVisuals';
import { equipItem, mergeInBag, isConsumableItem, ITEM_INVENTORY_MAX, ITEMS, rollRoundItemDrops, type ItemId } from '../battle/items';
import { applyConsumableItem } from '../battle/consumables';
import { ContextoModal } from '../components/ContextoModal';
import { LavaMinigameModal } from '../components/LavaMinigameModal';
import { StageTimelineBar } from '../components/StageTimelineBar';
import {
  CONTEXTO_INTRO_MS,
  CONTEXTO_PLAY_MS,
  CONTEXTO_REVEAL_MS,
  createContextoState,
  revealContexto,
  startContextoPlaying,
  stepContextoState,
  submitContextoGuess,
  toPublicContextoView,
  type TftContextoState,
} from '../minigame/contexto';
import {
  applyLavaPlayerMove,
  createLavaState,
  LAVA_INTRO_MS,
  LAVA_PLAY_MS,
  LAVA_REVEAL_MS,
  LAVA_RESURRECT_GOLD,
  LAVA_RESURRECT_HP,
  revealLava,
  startLavaPlaying,
  stepLavaState,
  toPublicLavaView,
  type TftLavaState,
} from '../minigame/lava';
import type { LavaLocalMovePayload } from '../render/LavaArena3D';
import { PoolModal } from '../components/PoolModal';
import { StandingsPanel } from '../components/StandingsPanel';
import { UnitHoverCard } from '../components/UnitHoverCard';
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
  const targetStartHp = config.startHp || TFT_START_HP;
  const [matchSeed, setMatchSeed] = useState(() => randomMatchSeed());
  const [draftResult, setDraftResult] = useState<{
    players: TftLiarsPlayer[];
    matchRoster: Character[];
  } | null>(() => {
    if (!config.skipAuction) return null;
    const auto = autoCompleteLiarsDraft(
      createLiarsDraft(buildTftEntrants(config.playerName, config.botCount), pool, randomMatchSeed(), Date.now(), targetStartHp),
      pool,
    );
    return { players: auto.players, matchRoster: auto.matchRoster };
  });

  const handleDraftComplete = useCallback(
    (res: { players: TftLiarsPlayer[]; matchRoster: Character[] }) => {
      setDraftResult(res);
    },
    [],
  );

  const handleNewAuction = useCallback(() => {
    const nextSeed = randomMatchSeed();
    setMatchSeed(nextSeed);
    if (config.skipAuction) {
      const auto = autoCompleteLiarsDraft(
        createLiarsDraft(buildTftEntrants(config.playerName, config.botCount), pool, nextSeed, Date.now(), targetStartHp),
        pool,
      );
      setDraftResult({ players: auto.players, matchRoster: auto.matchRoster });
    } else {
      setDraftResult(null);
    }
  }, [config.skipAuction, config.playerName, config.botCount, pool, targetStartHp]);

  if (!draftResult) {
    return (
      <OfflineLiarsDraftRunner
        key={matchSeed}
        pool={pool}
        seed={matchSeed}
        playerName={config.playerName}
        botCount={config.botCount}
        startHp={targetStartHp}
        onBackHome={onBackHome}
        onComplete={handleDraftComplete}
      />
    );
  }

  return (
    <TftArenaView
      key={matchSeed}
      matchRoster={draftResult.matchRoster}
      draftedPlayers={draftResult.players}
      startHp={targetStartHp}
      onNewAuction={handleNewAuction}
      onBackHome={onBackHome}
    />
  );
}

function OfflineLiarsDraftRunner({
  pool,
  seed,
  playerName,
  botCount,
  startHp,
  onBackHome,
  onComplete,
}: {
  pool: readonly Character[];
  seed: number;
  playerName: string;
  botCount: number;
  startHp: number;
  onBackHome?: () => void;
  onComplete: (res: { players: TftLiarsPlayer[]; matchRoster: Character[] }) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [state, setState] = useState<TftLiarsDraftState>(() =>
    createLiarsDraft(buildTftEntrants(playerName, botCount), pool, seed, Date.now(), startHp),
  );
  const completedRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      setState((cur) => {
        if (cur.done) return cur;
        const res = stepLiarsDraft(cur, pool, t);
        return res.changed ? res.state : cur;
      });
    }, 80);
    return () => window.clearInterval(id);
  }, [pool]);

  useEffect(() => {
    if (!state.done || completedRef.current) return;
    completedRef.current = true;
    onComplete({ players: state.players, matchRoster: state.matchRoster });
  }, [state.done, state.players, state.matchRoster, onComplete]);

  const publicView = useMemo(() => toPublicLiarsDraftView(state, TFT_ME), [state]);
  const offlineAvatars = useMemo<AvatarMap>(() => {
    const mine = loadPerfil()?.avatar ?? '';
    const bIcons = botAvatars(botCount, mine);
    const map: AvatarMap = { [TFT_ME]: mine };
    for (let i = 0; i < botCount; i++) map[`bot-${i}`] = bIcons[i];
    return map;
  }, [botCount]);

  return (
    <AvatarContext.Provider value={offlineAvatars}>
      <TftLiarsDraftView
        draft={publicView}
        now={now}
        myId={TFT_ME}
        isHost
        roomLabel="OFFLINE · CONTRA BOTS"
        onPlaceBid={(qty, face) => setState((cur) => placeLiarsBid(cur, TFT_ME, qty, face, Date.now()))}
        onCallLiar={() => setState((cur) => callLiarsBluff(cur, TFT_ME, Date.now()))}
        onOpenTutorial={() => setState((cur) => openLiarsTutorial(cur, TFT_ME, Date.now()))}
        onTutorialReady={() => setState((cur) => markLiarsTutorialReady(cur, TFT_ME, Date.now(), false))}
        onForceCloseTutorial={() => setState((cur) => markLiarsTutorialReady(cur, TFT_ME, Date.now(), true))}
        onSkipCardIntro={() => setState((cur) => skipCardIntroStage(cur, Date.now()))}
        onSetExpression={(patch) => setState((cur) => setLiarsPlayerExpression(cur, TFT_ME, patch))}
        onSkipDraft={() => setState((cur) => autoCompleteLiarsDraft(cur, pool))}
        onGoHome={onBackHome}
      />
    </AvatarContext.Provider>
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
  draftedPlayers: TftLiarsPlayer[];
  startHp: number;
  onNewAuction: () => void;
  onBackHome?: () => void;
}) {
  const muted = useMuted();
  const meDraft = useMemo(() => draftedPlayers.find((p) => p.id === TFT_ME) ?? draftedPlayers[0], [draftedPlayers]);
  const botDrafts = useMemo(() => draftedPlayers.filter((p) => p.id !== meDraft.id), [draftedPlayers, meDraft.id]);

  const offlineAvatars = useMemo<AvatarMap>(() => {
    const mine = loadPerfil()?.avatar ?? '';
    const bIcons = botAvatars(botDrafts.length, mine);
    const map: AvatarMap = { [TFT_ME]: mine };
    botDrafts.forEach((b, i) => {
      map[b.id] = bIcons[i];
    });
    return map;
  }, [botDrafts]);

  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<'prep' | 'combat' | 'result' | 'minigame'>('prep');
  const [contextoState, setContextoState] = useState<TftContextoState | null>(null);
  const contextoStateRef = useRef<TftContextoState | null>(null);
  contextoStateRef.current = contextoState;
  const [contextoNow, setContextoNow] = useState(() => Date.now());
  const usedContextoRef = useRef<string[]>([]);
  const contextoRewardedRef = useRef<number | null>(null);
  const [lavaState, setLavaState] = useState<TftLavaState | null>(null);
  const lavaStateRef = useRef<TftLavaState | null>(null);
  lavaStateRef.current = lavaState;
  const lavaRewardedRef = useRef<number | null>(null);
  const [pveEvent, setPveEvent] = useState<PveEncounterInfo | null>(null);
  const pveEventRef = useRef<PveEncounterInfo | null>(null);
  pveEventRef.current = pveEvent;
  const pveBattleRef = useRef<TftBattleState | null>(null);
  const [pveResult, setPveResult] = useState<{ won: boolean; enemyName: string; reward: PveReward } | null>(null);
  const [scoutId, setScoutId] = useState<string | null>(null);
  // Ao iniciar uma nova preparação (após combate ou minigame), volta automaticamente pro seu tabuleiro!
  useEffect(() => {
    if (phase === 'prep') {
      setScoutId(null);
    }
  }, [phase, round, Boolean(pveEvent)]);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [showPoolModal, setShowPoolModal] = useState(false);

  // Estado inicial do jogador humano (preserva HP da Roleta Russa, estrelas ★/★★ e cópias extras da Máquina T-Systems!)
  const meInitialSetup = useMemo(() => {
    const rawBoard = placeCharsForSide(
      meDraft.team.map((u) => u.char),
      0,
      'p',
      3,
      1,
    ).map((piece, idx) => ({
      ...piece,
      stars: meDraft.team[idx]?.stars ?? 0,
      progress: 0,
    }));
    const rawBench: BenchPiece[] = meDraft.benchCopies.map((c, bi) => ({
      uid: `p-b0-${bi}-${c.id}`,
      char: c,
      stars: 0,
      progress: 0,
    }));
    return resolveAutoMerges(rawBoard, rawBench);
  }, [meDraft]);

  const [hp, setHp] = useState(meDraft.hp || startHp);
  const [gold, setGold] = useState(meDraft.gold + TFT_POST_AUCTION_BONUS);
  const [level, setLevel] = useState(3);
  const [xp, setXp] = useState(0);
  const [streak, setStreak] = useState(0);
  const [board, setBoard] = useState<PlacedPiece[]>(() => meInitialSetup.board);
  const [bench, setBench] = useState<BenchPiece[]>(() => meInitialSetup.bench);
  /** Itens soltos no inventário (prateleira lateral). */
  const [items, setItems] = useState<ItemId[]>([]);
  const [itemTip, setItemTip] = useState<{ id: ItemId; x: number; y: number } | null>(null);
  const [itemPreview, setItemPreview] = useState<{ id: ItemId; x: number; y: number } | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  /** Super Poderes ★★★ escolhidos pelo jogador (chave = char.id). */
  const [chosenPowers, setChosenPowers] = useState<MatchPowerMap>({});
  const chosenPowersRef = useRef<MatchPowerMap>({});
  chosenPowersRef.current = chosenPowers;
  /** Fila de escolhas de Super Poder ★★★ pendentes (abre modal com 2 opções estilo Augment!). */
  const [pendingAwakenings, setPendingAwakenings] = useState<Array<{ char: Character; options: PowerId[] }>>([]);

  // Bots oponentes também preservam HP da Roleta Russa, estrelas e cópias extras + 5g de entrada no Estágio 1
  const [bots, setBots] = useState<BotMatchPlayer[]>(() =>
    botDrafts.map((b, i) => {
      const rawBoard = placeCharsForSide(
        b.team.map((u) => u.char),
        1,
        `e${i}`,
        3,
        i + 2,
      ).map((piece, idx) => ({
        ...piece,
        stars: b.team[idx]?.stars ?? 0,
        progress: 0,
      }));
      const rawBench: BenchPiece[] = b.benchCopies.map((c, bi) => ({
        uid: `e${i}-b0-${bi}-${c.id}`,
        char: c,
        stars: 0,
        progress: 0,
      }));
      const merged = resolveAutoMerges(rawBoard, rawBench);
      return {
        id: b.id,
        nome: b.nome,
        hp: b.hp || startHp,
        gold: b.gold + TFT_POST_AUCTION_BONUS,
        level: 3,
        xp: 0,
        streak: 0,
        eliminated: false,
        eliminatedOrder: 0,
        board: merged.board,
        bench: merged.bench,
      };
    }),
  );
  const [roundPairings, setRoundPairings] = useState<RoundPairing[]>(() =>
    pairRoundMatchups([TFT_ME, ...botDrafts.map((b) => b.id)], randomMatchSeed()),
  );
  const myMatchup = useMemo(() => findMatchupFor(roundPairings, TFT_ME), [roundPairings]);
  const opponentId = myMatchup?.opponentId ?? botDrafts[0]?.id ?? 'bot-0';
  const againstGhost = Boolean(myMatchup?.againstGhost);

  // Loja inicial variada (elenco de 45–55 personagens + peso dinâmico por demanda)
  const [shop, setShop] = useState<ShopSlot[]>(() => {
    const initialInPlay = countCopiesInPlay([
      meInitialSetup.board,
      meInitialSetup.bench,
      ...botDrafts.map((b) => b.team.map((u) => ({ char: u.char, stars: u.stars }))),
    ]);
    const myInitialIds = new Set([...meInitialSetup.board, ...meInitialSetup.bench].map((x) => x.char.id));
    return rollShop(matchRoster, 3, randomMatchSeed(), 1, initialInPlay, myInitialIds);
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
  const [myLastFightRecap, setMyLastFightRecap] = useState<LastFightRecap | null>(null);
  const [matchOver, setMatchOver] = useState<{ place: number; won: boolean; canTryLava?: boolean } | null>(null);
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
  const benchDropAtRef = useRef(false); // true logo após soltar carta num espaço do banco (evita o clique implantar a carta)
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const arenaRef = useRef<Arena3D | null>(null);
  const elimCounterRef = useRef(0);

  // Refs para callbacks frescos dentro do Arena3D
  const boardRef = useRef(board);
  boardRef.current = board;
  // Mantém cada carta do banco num slot único (o jogador organiza onde quiser)
  useEffect(() => {
    const n = normalizarSlotsBanco(bench);
    if (n.some((b, i) => b.slot !== bench[i].slot)) setBench(n);
  }, [bench]);
  const benchView = useMemo(() => normalizarSlotsBanco(bench), [bench]);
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
    if (stateRef.current.round === 1) return;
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
    if (stateRef.current.round === 1) return;
    const piece = boardRef.current.find((p) => p.uid === uid);
    if (!piece) return;
    if (benchRef.current.length >= TFT_BENCH_SLOTS) return;
    setBoard((prev) => prev.filter((p) => p.uid !== uid));
    setBench((prev) => [...prev, { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items }]);
  }, []);

  const deployFromBench = useCallback((uid: string, targetHex?: HexCoord) => {
    if (stateRef.current.round === 1) return;
    const piece = benchRef.current.find((b) => b.uid === uid);
    if (!piece) return;
    const currentBoard = boardRef.current;

    if (targetHex && isPlayerHex(targetHex)) {
      const occupant = currentBoard.find((p) => sameHex(p.hex, targetHex));
      if (occupant) {
        setBoard((prev) =>
          prev.map((p) =>
            p.uid === occupant.uid
              ? { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items, hex: { ...targetHex } }
              : p,
          ),
        );
        setBench((prev) =>
          prev.map((b) =>
            b.uid === uid
              ? { uid: occupant.uid, char: occupant.char, stars: occupant.stars, progress: occupant.progress ?? 0, items: occupant.items, slot: b.slot }
              : b,
          ),
        );
        playSound('carta');
        return;
      }
      if (currentBoard.length >= levelRef.current) return;
      setBoard((prev) => [...prev, { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items, hex: { ...targetHex } }]);
      setBench((prev) => prev.filter((b) => b.uid !== uid));
      playSound('carta');
      return;
    }

    if (currentBoard.length >= levelRef.current) return;
    const freeHex = firstFreePlayerHex(currentBoard);
    if (!freeHex) return;
    setBoard((prev) => [...prev, { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items, hex: freeHex }]);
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
      if (phase !== 'prep' || round === 1) return;
      if (onBoard) {
        const piece = boardRef.current.find((p) => p.uid === uid);
        if (!piece) return;
        const val = sellValueOf(piece.char, piece.stars, piece.progress ?? 0);
        if (piece.items?.length) setItems((prev) => [...prev, ...(piece.items ?? [])]);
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
        if (piece.items?.length) setItems((prev) => [...prev, ...(piece.items ?? [])]);
        setBench((prev) => prev.filter((b) => b.uid !== uid));
        setGold((g) => g + val);
        setGoldDelta({ key: Date.now(), amount: val });
        window.setTimeout(() => setGoldDelta(null), 1500);
        setHoveredCard(null);
        playSound('compra');
      }
    },
    [phase, round],
  );

  // ---- Itens: equipar no boneco/carta do banco e combinar dois componentes ----
  const resolveItemTarget = useCallback((x: number, y: number): string | null => {
    const benchEl = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-bench-uid]');
    if (benchEl) return benchEl.getAttribute('data-bench-uid');
    if (phaseRef.current === 'combat') return arenaRef.current?.pickAllyUidAtClient(x, y) ?? null; // bonecos andam: pega o que está sob o mouse
    const hex = arenaRef.current?.clientPointToHex(x, y);
    if (!hex) return null;
    return boardRef.current.find((p) => sameHex(p.hex, hex))?.uid ?? null;
  }, []);
  const triggerFusionRef = useRef<(ev: { uid: string; char: Character; newStars: StarLevel; onBoard: boolean; copiesUsed: number }) => void>(() => {});
  const handleEquipItem = useCallback(
    (itemIdx: number, uid: string) => {
      if (phase !== 'prep' && phase !== 'combat') return;
      const item = itemsRef.current[itemIdx];
      if (!item) return;

      if (isConsumableItem(item)) {
        const applied = applyConsumableItem({
          consumable: item,
          itemIdx,
          targetUid: uid,
          board: boardRef.current,
          bench: benchRef.current,
          items: itemsRef.current,
          inPrep: phase === 'prep',
          uidPrefix: 'p',
          seed: Date.now() + itemIdx * 17,
        });
        if (!applied.ok) {
          showMergeToast(`⚠️ ${applied.erro}`, false);
          return;
        }
        if (phase === 'combat') {
          const updatedOnBoard = applied.board.find((p) => p.uid === uid);
          if (updatedOnBoard) arenaRef.current?.setUnitItems(uid, updatedOnBoard.items ?? []);
        }
        setBoard(applied.board);
        setBench(applied.bench);
        setItems(applied.items);
        if (applied.merged.length > 0) {
          triggerFusionRef.current(applied.merged[applied.merged.length - 1]);
        } else {
          showMergeToast(applied.message, true);
          playSound('carta-rara');
        }
        return;
      }

      const onBoard = boardRef.current.find((p) => p.uid === uid);
      const target = onBoard ?? benchRef.current.find((b) => b.uid === uid);
      if (!target) return;
      const res = equipItem(target.items ?? [], item);
      if (!res) return;
      // Em luta a simulação já está rodando: só o ícone muda agora; o efeito vale a partir da próxima luta
      if (onBoard && phase === 'combat') arenaRef.current?.setUnitItems(uid, res.items);
      if (onBoard) setBoard((prev) => prev.map((p) => (p.uid === uid ? { ...p, items: res.items } : p)));
      else setBench((prev) => prev.map((b) => (b.uid === uid ? { ...b, items: res.items } : b)));
      setItems((prev) => prev.filter((_, i) => i !== itemIdx));
      playSound(res.combined ? 'carta-rara' : 'carta');
    },
    [phase, showMergeToast],
  );
  const handleCombineItems = useCallback(
    (a: number, b: number) => {
      if (phase !== 'prep' && phase !== 'combat') return;
      const cur = itemsRef.current;
      if (a === b || !cur[a] || !cur[b]) return;
      const combo = mergeInBag(cur[a], cur[b], Math.random);
      if (!combo) return;
      setItems((prev) => [...prev.filter((_, i) => i !== a && i !== b), combo]);
      playSound('carta-rara');
    },
    [phase],
  );

  const handleItemDragPoint = useCallback((x: number | null, y: number | null) => {
    arenaRef.current?.setExternalDragHighlight(x !== null);
    arenaRef.current?.setHoveredClientPoint(x, y);
  }, []);
  const handleItemHover = useCallback((id: ItemId | null, x: number, y: number) => setItemTip(id ? { id, x, y } : null), []);
  const handleItemPreview = useCallback((id: ItemId | null, x: number, y: number) => setItemPreview(id ? { id, x, y } : null), []);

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

  // Fim de combate: calcula dano aos jogadores (ou saque PvE sem dano de HP nos Monstros/Dragão!)
  const handleBattleEnd = useCallback((winner: TeamSide, recap0?: UnitDamageEntry[], recap1?: UnitDamageEntry[]) => {
    const curPve = pveEventRef.current;
    if (curPve) {
      const won = winner === 0;
      const sim = pveBattleRef.current;
      const enemies = sim ? sim.units.filter((u) => u.team === 1) : [];
      const enemiesKilled = enemies.filter((u) => !u.alive).length;
      const totalMax = enemies.reduce((s, u) => s + u.maxHp, 0);
      const totalLeft = enemies.reduce((s, u) => s + (u.alive ? u.hp : 0), 0);
      const bossHpLostFrac = totalMax > 0 ? Math.max(0, Math.min(1, (totalMax - totalLeft) / totalMax)) : won ? 1 : 0;
      if (recap0) {
        setMyLastFightRecap({
          round: stateRef.current.round,
          oppName: curPve.enemyName,
          won,
          isPve: true,
          units: recap0,
        });
      }

      const reward = rollPveReward({
        kind: curPve.kind,
        stage: curPve.stage,
        won,
        enemiesKilled,
        bossHpLostFrac,
        seedKey: `local:${Date.now()}`,
      });
      const freeSpace = Math.max(0, ITEM_INVENTORY_MAX - itemsRef.current.length);
      const overflow = Math.max(0, reward.items.length - freeSpace);
      const totalGold = reward.gold + overflow * 4;
      setItems((prev) => {
        const out = prev.slice();
        for (const it of reward.items) {
          if (out.length < ITEM_INVENTORY_MAX) out.push(it);
        }
        return out;
      });
      setGold((g) => g + totalGold);
      if (totalGold > 0) {
        setGoldDelta({ key: Date.now(), amount: totalGold });
        window.setTimeout(() => setGoldDelta(null), 1600);
      }
      // Bots também recebem ouro de PvE para acompanhar a economia
      setBots((prev) =>
        prev.map((b) =>
          b.eliminated ? b : { ...b, gold: b.gold + (curPve.kind === 'hydra' ? 10 : curPve.kind === 'dragon' ? 7 : 5) },
        ),
      );
      setPveResult({ won, enemyName: curPve.enemyName, reward: { ...reward, gold: totalGold } });
      setPhase('result');
      playSound(won ? 'vitoria' : 'derrota');
      return;
    }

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
    if (recap0) {
      setMyLastFightRecap({
        round: curRound,
        oppName: opp?.nome ?? 'Bot',
        won,
        againstGhost: curGhost,
        units: recap0,
      });
    }

    const botOutcome = new Map<string, { won: boolean; dmg: number }>();
    const botRecaps = new Map<string, LastFightRecap>();
    for (let pi = 0; pi < curPairings.length; pi++) {
      const pair = curPairings[pi];
      // Confronto envolvendo o jogador humano
      if (pair.a === TFT_ME || (!pair.bIsGhost && pair.b === TFT_ME)) {
        if (!pair.bIsGhost) {
          const otherBotId = pair.a === TFT_ME ? pair.b : pair.a;
          botOutcome.set(otherBotId, { won: !won, dmg: won ? dmg : 0 });
          if (recap1) {
            botRecaps.set(otherBotId, {
              round: curRound,
              oppName: meDraft.nome,
              won: !won,
              units: recap1,
            });
          }
        }
        // Se pair.bIsGhost === true, o dono do Fantasma NÃO perde HP deste duelo!
        continue;
      }

      // Confronto paralelo entre bots (simulação real rápida para gerar o Relatório de Dano por boneco!)
      const bA = botById.get(pair.a);
      const bB = botById.get(pair.b);
      if (bA && bB) {
        const sim = createBattleState(
          mirrorBoardPieces(bA.board, 'ba-'),
          bB.board.map((x) => ({ ...x, hex: { ...x.hex } })),
          curRound * 1009 + pi * 97,
          bA.powers,
          bB.powers,
        );
        for (let step = 0; step < 10800 && !sim.finished; step++) {
          stepBattle(sim, 1 / 60);
        }
        const aWins = (sim.winner ?? 0) === 0;
        const surv = sim.units.filter((u) => u.alive && u.team === (aWins ? 0 : 1)).length;
        const sideDmg = computePlayerDamage(curRound, Math.max(1, surv));
        botOutcome.set(pair.a, { won: aWins, dmg: aWins ? 0 : sideDmg });
        botRecaps.set(pair.a, {
          round: curRound,
          oppName: bB.nome,
          won: aWins,
          againstGhost: pair.bIsGhost,
          units: extractTeamDamageRecap(sim, 0),
        });
        if (!pair.bIsGhost) {
          botOutcome.set(pair.b, { won: !aWins, dmg: aWins ? sideDmg : 0 });
          botRecaps.set(pair.b, {
            round: curRound,
            oppName: bA.nome,
            won: !aWins,
            units: extractTeamDamageRecap(sim, 1),
          });
        }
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
        lastFightRecap: botRecaps.get(b.id) ?? b.lastFightRecap ?? null,
      };
    });

    setBots(updatedBots);
    setRoundResult({ won, dmg, oppName: opp?.nome ?? 'Bot', againstGhost: curGhost, income, newStreak });
    setPhase('result');

    const aliveBotsAfter = updatedBots.filter((b) => !b.eliminated).length;
    if (nextHp <= 0) {
      setMatchOver({ place: aliveBotsAfter + 1, won: false, canTryLava: aliveBotsAfter >= 2 });
      playSound('derrota');
    } else if (aliveBotsAfter === 0) {
      setMatchOver({ place: 1, won: true });
      playSound('campeao');
    } else {
      playSound(won ? 'vitoria' : 'derrota');
    }
  }, [meDraft.nome]);

  // Inicializa a Arena3D uma única vez
  useEffect(() => {
    const host = canvasHostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) return;

    const arena = new Arena3D(host, overlay, {
      onSelectUnit: () => { },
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
      onItemHover: (id, x, y) => setItemTip(id ? { id, x, y } : null),
      onMoveBoardPiece: moveBoardPiece,
      onSendToBench: sendToBench,
      onBattleEnd: (winner, recap0, recap1) => {
        setOvertime(null);
        handleBattleEnd(winner, recap0, recap1);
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
    if (phase !== 'prep') return;
    setOvertime(null);
    if (pveEvent && !scoutId) {
      arenaRef.current?.setPrepPieces(board, pveEvent.pieces);
      return;
    }
    if (!currentOpponent) return;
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
  }, [phase, board, currentOpponent, scoutId, bots, roundPairings, pveEvent]);

  // Arraste do banco para o tabuleiro 3D (ZERO re-renders do React durante o movimento → 120 FPS cravados!)
  useEffect(() => {
    if (!draggingBench) return;
    const piece = draggingBench.piece;
    const podeAgir = phase === 'prep' && round !== 1;
    if (podeAgir) arenaRef.current?.setExternalDragHighlight(true);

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
        podeAgir &&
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
      // Soltou sobre um espaço do banco: move/troca de lugar (sem implantar no campo)
      const slotEl = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-bench-slot]');
      if (slotEl) {
        const slot = Number(slotEl.dataset.benchSlot);
        const own = normalizarSlotsBanco(benchRef.current).find((b) => b.uid === piece.uid)?.slot;
        if (slot !== own) {
          benchDropAtRef.current = true;
          window.setTimeout(() => { benchDropAtRef.current = false; }, 0);
          playSound('carta');
          setBench((prev) => moverNoBanco(prev, piece.uid, slot));
        }
        return;
      }
      if (!podeAgir) return;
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
  }, [draggingBench, deployFromBench, phase, round]);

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
  const rivalInPlayCounts = useMemo(() => rivalCopies(liveInPlayCounts, [...board, ...bench]), [liveInPlayCounts, board, bench]);

  const myUnmaxedIds = useMemo(
    () => new Set([...board, ...bench].filter((x) => x.stars < 3).map((x) => x.char.id)),
    [board, bench],
  );

  const triggerFusionCelebration = useCallback(
    (ev: { uid: string; char: Character; newStars: StarLevel; onBoard: boolean; copiesUsed: number }) => {
      const msg =
        ev.newStars === 3
          ? `👑 DESPERTAR ★★★! ${ev.char.nome} alcançou 3 ESTRELAS!`
          : `✨ FUSÃO ${'★'.repeat(ev.newStars)}! ${ev.char.nome} evoluiu para ${ev.newStars}★!`;
      showMergeToast(msg, ev.newStars >= 2);
      const key = Date.now();
      setFusionFx({ key, char: ev.char, newStars: ev.newStars, copiesUsed: ev.copiesUsed });
      window.setTimeout(() => {
        setFusionFx((cur) => (cur?.key === key ? null : cur));
      }, 2150);
      if (ev.onBoard) {
        window.requestAnimationFrame(() => {
          arenaRef.current?.playMergeFx(ev.uid, ev.newStars);
        });
      }
      // Ao atingir ★★★ pela primeira vez, sorteia 2 Super Poderes exclusivos da classe para o jogador escolher!
      if (ev.newStars === 3 && !chosenPowersRef.current[ev.char.id]) {
        const usedIds = Object.values(chosenPowersRef.current);
        const options = rollAwakeningChoices(ev.char.classe, usedIds, Math.random, 2);
        setPendingAwakenings((prev) =>
          prev.some((q) => q.char.id === ev.char.id) ? prev : [...prev, { char: ev.char, options }],
        );
      }
    },
    [showMergeToast],
  );
  triggerFusionRef.current = triggerFusionCelebration;

  const handleSelectAwakeningPower = useCallback(
    (char: Character, powerId: PowerId) => {
      const def = SUPER_POWERS[powerId];
      setChosenPowers((prev) => ({ ...prev, [char.id]: powerId }));
      setPendingAwakenings((prev) => prev.filter((q) => q.char.id !== char.id));
      // Luta já em andamento: o poder vale no meio da batalha
      arenaRef.current?.applyPowerChoice(0, char.id, powerId);
      showMergeToast(`⚡ DESPERTAR ★★★! ${char.nome} dominou ${def.icon} ${def.nome}!`, true);
    },
    [showMergeToast],
  );
  triggerFusionRef.current = triggerFusionCelebration;

  // Comprar carta na loja (cópias 0★ vão pro banco de 12 espaços; funde com animação ao somar 3 / 4 / 6 cópias!)
  function handleBuySlot(slotIdx: number, destino?: BuyDestination) {
    if (round === 1) return;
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

    // Comprou arrastando: depois das fusões, leva a peça para onde a carta foi solta.
    const settle = (nextBoard: typeof board, nextBench: BenchPiece[]) =>
      destino
        ? placeBought(nextBoard, nextBench, newPiece.uid, destino, level, phase === 'prep')
        : { board: nextBoard, bench: nextBench };

    if (phase === 'prep') {
      const next = resolveAutoMerges(board, [...bench, newPiece]);
      const placed = settle(next.board, next.bench);
      setBoard(placed.board);
      setBench(placed.bench);
      if (next.spill.length > 0) setItems((prev) => [...prev, ...next.spill]);
      if (next.merged.length > 0) {
        triggerFusionCelebration(next.merged[next.merged.length - 1]);
      } else {
        playSound('compra');
      }
    } else if (board.some((p) => p.char.id === slot.char.id)) {
      // Durante combate, se o personagem já está em campo, guarda a cópia 0★ no banco para fundir direto nele ao fim da luta!
      setBench(settle(board, [...bench, newPiece]).bench);
      playSound('compra');
    } else {
      // Durante combate, se o personagem só existe no banco, pode fundir normalmente no banco
      const next = resolveAutoMerges([], [...bench, newPiece]);
      setBench(settle([], next.bench).bench);
      if (next.spill.length > 0) setItems((prev) => [...prev, ...next.spill]);
      if (next.merged.length > 0) {
        triggerFusionCelebration(next.merged[next.merged.length - 1]);
      } else {
        playSound('compra');
      }
    }
  }

  const shopDrag = useShopDrag({
    arenaRef,
    shopDockRef,
    canDeploy: phase === 'prep' && round !== 1,
    onBuy: handleBuySlot,
  });

  function handleReroll() {
    if (round === 1 || gold < TFT_REROLL_COST) return;
    setGold((g) => g - TFT_REROLL_COST);
    setShopLocked(false);
    setShop(rollShop(matchRoster, level, Date.now(), round, rivalInPlayCounts, myUnmaxedIds));
    playSound('carta');
  }

  function handleBuyXp() {
    if (round === 1 || level >= TFT_MAX_LEVEL || gold < TFT_XP_COST) return;
    setGold((g) => g - TFT_XP_COST);
    const res = addXp(level, xp, TFT_XP_GAIN);
    setLevel(res.level);
    setXp(res.xp);
    playSound(res.leveledUp ? 'carta-rara' : 'lance');
  }

  const activeAwakening = pendingAwakenings[0] ?? null;
  // O modal fica aberto até o jogador escolher (inclusive durante a luta)
  const showAwakeningModal = Boolean(activeAwakening && !matchOver);

  // Atalhos clássicos de TFT: D = Reroll, F = Comprar XP
  const hotkeysRef = useRef({ reroll: handleReroll, buyXp: handleBuyXp, blocked: false });
  hotkeysRef.current = {
    reroll: handleReroll,
    buyXp: handleBuyXp,
    blocked: Boolean(matchOver) || showPoolModal || showAwakeningModal || phase === 'minigame',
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
    if (phase !== 'prep' || board.length === 0) return;
    setScoutId(null);
    if (pveEvent) {
      const state = createBattleState(board, pveEvent.pieces, Date.now(), chosenPowers, {});
      pveBattleRef.current = state;
      battleAliveRef.current = { alive0: board.length, alive1: pveEvent.pieces.length };
      setBattleHud({ elapsed: 0, alive0: board.length, alive1: pveEvent.pieces.length });
      setPveResult(null);
      setRoundResult(null);
      setPhase('combat');
      playSound('apito');
      arenaRef.current?.startCombat(state);
      return;
    }
    if (!currentOpponent) return;
    pveBattleRef.current = null;
    const state = createBattleState(board, currentOpponent.board, Date.now(), chosenPowers, currentOpponent.powers);
    battleAliveRef.current = { alive0: board.length, alive1: currentOpponent.board.length };
    setBattleHud({ elapsed: 0, alive0: board.length, alive1: currentOpponent.board.length });
    setRoundResult(null);
    setPhase('combat');
    playSound('apito');
    arenaRef.current?.startCombat(state);
  }

  // Rodada 1 Offline: 5s de Banner Alegre (pré-carregando o 3D por trás) + 5s na Arena travada -> Luta inicia automaticamente!
  const startFightRef = useRef(startFight);
  startFightRef.current = startFight;
  const [r1SecLeft, setR1SecLeft] = useState(10);

  useEffect(() => {
    if (round !== 1 || phase !== 'prep') return;
    const started = Date.now();
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((10_000 - (Date.now() - started)) / 1000));
      setR1SecLeft(rem);
      if (Date.now() - started >= 10_000) {
        window.clearInterval(id);
        startFightRef.current();
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [round, phase]);

  const proceedToNextPrepRef = useRef<() => void>(() => {});

  const grantContextoRewardsOffline = useCallback((mg: TftContextoState) => {
    if (contextoRewardedRef.current === mg.startedAt) return;
    contextoRewardedRef.current = mg.startedAt;
    const meEntry = mg.players.find((p) => p.id === TFT_ME);
    if (meEntry?.reward) {
      const rewardItems = meEntry.reward.items;
      const freeSpace = Math.max(0, ITEM_INVENTORY_MAX - itemsRef.current.length);
      const overflow = Math.max(0, rewardItems.length - freeSpace);
      const totalGold = meEntry.reward.gold + overflow * 4;
      setItems((prev) => {
        const out = prev.slice();
        for (const it of rewardItems) {
          if (out.length < ITEM_INVENTORY_MAX) out.push(it);
        }
        return out;
      });
      setGold((g) => g + totalGold);
      if (totalGold > 0) {
        setGoldDelta({ key: Date.now(), amount: totalGold });
        window.setTimeout(() => setGoldDelta(null), 1600);
      }
      playSound('carta-rara');
    }
    setBots((prev) =>
      prev.map((b) => {
        const entry = mg.players.find((p) => p.id === b.id);
        return entry?.reward ? { ...b, gold: b.gold + entry.reward.gold } : b;
      }),
    );
  }, []);

  // Relógio do Minigame Contexto no modo Offline (bots chutam ao vivo + revelação + transição automática!)
  useEffect(() => {
    if (phase !== 'minigame') return;
    const id = window.setInterval(() => {
      const cur = contextoStateRef.current;
      if (!cur) return;
      const now = Date.now();
      setContextoNow(now);
      const copy: TftContextoState = structuredClone(cur);
      const step = stepContextoState(copy, now);
      if (step.justRevealed) grantContextoRewardsOffline(copy);
      if (step.finished) {
        contextoStateRef.current = null;
        setContextoState(null);
        window.clearInterval(id);
        proceedToNextPrepRef.current();
        return;
      }
      if (step.changed) {
        contextoStateRef.current = copy;
        setContextoState(copy);
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [phase, grantContextoRewardsOffline]);

  const handleOfflineContextoGuess = useCallback(
    (word: string): { ok: true } | { ok: false; erro: string } => {
      if (!contextoState) return { ok: false, erro: 'Minigame inativo.' };
      const now = Date.now();
      const copy: TftContextoState = structuredClone(contextoState);
      const res = submitContextoGuess(copy, TFT_ME, word, now);
      if (!res.ok) return res;
      if (res.allHumansSolved) {
        revealContexto(copy, now);
        grantContextoRewardsOffline(copy);
      }
      setContextoNow(now);
      setContextoState(copy);
      return { ok: true };
    },
    [contextoState, grantContextoRewardsOffline],
  );

  const handleOfflineContextoSkip = useCallback(() => {
    const cur = contextoStateRef.current;
    if (!cur) return;
    const now = Date.now();
    if (cur.status === 'intro') {
      const copy: TftContextoState = structuredClone(cur);
      startContextoPlaying(copy, now);
      contextoStateRef.current = copy;
      setContextoNow(now);
      setContextoState(copy);
    } else if (cur.status === 'playing') {
      const copy: TftContextoState = structuredClone(cur);
      revealContexto(copy, now);
      grantContextoRewardsOffline(copy);
      contextoStateRef.current = copy;
      setContextoNow(now);
      setContextoState(copy);
    } else {
      contextoStateRef.current = null;
      setContextoState(null);
      proceedToNextPrepRef.current();
    }
  }, [grantContextoRewardsOffline]);

  function startOfflineContexto() {
    const now = Date.now();
    const aliveEntrants = [
      { id: TFT_ME, nome: meDraft.nome, bot: false },
      ...bots.filter((b) => !b.eliminated).map((b) => ({ id: b.id, nome: b.nome, bot: true })),
    ];
    const mg = createContextoState({
      stage: stageOfRound(round),
      players: aliveEntrants,
      seed: now + round * 431,
      now,
      usedPuzzleIds: usedContextoRef.current,
    });
    usedContextoRef.current.push(mg.puzzleId);
    contextoRewardedRef.current = null;
    setContextoNow(now);
    setContextoState(mg);
    setRoundResult(null);
    setPhase('minigame');
    playSound('carta-rara');
  }

  const grantLavaRewardsOffline = useCallback((lv: TftLavaState) => {
    if (lavaRewardedRef.current === lv.startedAt) return;
    lavaRewardedRef.current = lv.startedAt;
    const meEntry = lv.players.find((p) => p.id === TFT_ME);
    if (meEntry?.reward) {
      if (meEntry.reward.resurrected) {
        // RESSURREIÇÃO NO OFFLINE: volta vivo com 30 HP + 50g!
        setHp(LAVA_RESURRECT_HP);
        setGold((g) => Math.max(LAVA_RESURRECT_GOLD, g + LAVA_RESURRECT_GOLD));
        setStreak(0);
        setMatchOver(null);
        setGoldDelta({ key: Date.now(), amount: LAVA_RESURRECT_GOLD });
        window.setTimeout(() => setGoldDelta(null), 1600);
        showMergeToast(`🔥 VOCÊ RENASCEU! +${LAVA_RESURRECT_HP} HP e +🪙${LAVA_RESURRECT_GOLD}g!`, true);
      } else {
        const rewardItems = meEntry.reward.items;
        const freeSpace = Math.max(0, ITEM_INVENTORY_MAX - itemsRef.current.length);
        const overflow = Math.max(0, rewardItems.length - freeSpace);
        const totalGold = meEntry.reward.gold + overflow * 4;
        setItems((prev) => {
          const out = prev.slice();
          for (const it of rewardItems) {
            if (out.length < ITEM_INVENTORY_MAX) out.push(it);
          }
          return out;
        });
        setGold((g) => g + totalGold);
        if (totalGold > 0) {
          setGoldDelta({ key: Date.now(), amount: totalGold });
          window.setTimeout(() => setGoldDelta(null), 1600);
        }
        playSound('carta-lendaria');
      }
    }
    setBots((prev) =>
      prev.map((b) => {
        const entry = lv.players.find((p) => p.id === b.id);
        if (!entry?.reward) return b;
        if (entry.reward.resurrected) {
          return {
            ...b,
            eliminated: false,
            eliminatedOrder: 0,
            hp: LAVA_RESURRECT_HP,
            gold: Math.max(LAVA_RESURRECT_GOLD, b.gold + LAVA_RESURRECT_GOLD),
          };
        }
        return { ...b, gold: b.gold + entry.reward.gold };
      }),
    );
  }, [showMergeToast]);

  const finishOfflineLava = useCallback(() => {
    const cur = lavaStateRef.current;
    const meEntry = cur?.players.find((p) => p.id === TFT_ME);
    const revived = Boolean(meEntry?.reward?.resurrected);
    const stillDead = stateRef.current.hp <= 0 && !revived;
    lavaStateRef.current = null;
    setLavaState(null);
    if (stillDead) {
      const aliveBots = stateRef.current.bots.filter((b) => !b.eliminated).length;
      setMatchOver({ place: aliveBots + 1, won: false, canTryLava: false });
      setPhase('result');
      return;
    }
    proceedToNextPrepRef.current();
  }, []);

  // Relógio do Minigame 3D "O Chão é Lava" no modo Offline
  useEffect(() => {
    if (phase !== 'minigame' || !lavaStateRef.current) return;
    const id = window.setInterval(() => {
      const cur = lavaStateRef.current;
      if (!cur) return;
      const now = Date.now();
      setContextoNow(now);
      const copy: TftLavaState = structuredClone(cur);
      const step = stepLavaState(copy, now);
      if (step.justRevealed) grantLavaRewardsOffline(copy);
      if (step.finished) {
        window.clearInterval(id);
        finishOfflineLava();
        return;
      }
      if (step.changed) {
        lavaStateRef.current = copy;
        setLavaState(copy);
      }
    }, 95);
    return () => window.clearInterval(id);
  }, [phase, Boolean(lavaState), grantLavaRewardsOffline, finishOfflineLava]);

  const handleOfflineLavaMove = useCallback(
    (payload: LavaLocalMovePayload) => {
      const cur = lavaStateRef.current;
      if (!cur) return;
      const now = Date.now();
      const copy: TftLavaState = structuredClone(cur);
      const wasRev = copy.status === 'reveal';
      applyLavaPlayerMove(copy, TFT_ME, payload, now);
      if (!wasRev && copy.status === 'reveal') grantLavaRewardsOffline(copy);
      lavaStateRef.current = copy;
      setContextoNow(now);
      setLavaState(copy);
    },
    [grantLavaRewardsOffline],
  );

  const handleOfflineLavaSkip = useCallback(() => {
    const cur = lavaStateRef.current;
    if (!cur) return;
    const now = Date.now();
    if (cur.status === 'intro') {
      const copy: TftLavaState = structuredClone(cur);
      startLavaPlaying(copy, now);
      lavaStateRef.current = copy;
      setContextoNow(now);
      setLavaState(copy);
    } else if (cur.status === 'playing') {
      const copy: TftLavaState = structuredClone(cur);
      revealLava(copy, now);
      grantLavaRewardsOffline(copy);
      lavaStateRef.current = copy;
      setContextoNow(now);
      setLavaState(copy);
    } else {
      finishOfflineLava();
    }
  }, [grantLavaRewardsOffline, finishOfflineLava]);

  function startOfflineLava() {
    const now = Date.now();
    const allEntrants = [
      {
        id: TFT_ME,
        nome: meDraft.nome,
        bot: false,
        charId: board[0]?.char.id ?? bench[0]?.char.id ?? matchRoster[0]?.id ?? 'edu',
        wasEliminated: hp <= 0,
      },
      ...bots.map((b, idx) => ({
        id: b.id,
        nome: b.nome,
        bot: true,
        charId: b.board[0]?.char.id ?? b.bench[0]?.char.id ?? matchRoster[(idx + 1) % Math.max(1, matchRoster.length)]?.id ?? 'edu',
        wasEliminated: b.eliminated,
      })),
    ];
    const lv = createLavaState({
      stage: stageOfRound(round),
      players: allEntrants,
      seed: now + round * 733,
      now,
    });
    lavaRewardedRef.current = null;
    lavaStateRef.current = lv;
    setContextoState(null);
    setLavaState(lv);
    setContextoNow(now);
    setRoundResult(null);
    setPhase('minigame');
    playSound('carta-lendaria');
  }

  function startOfflinePve(kind: 'monsters' | 'dragon' | 'hydra') {
    const mergedNow = resolveAutoMerges(board, bench);
    setBoard(mergedNow.board);
    setBench(mergedNow.bench);
    if (mergedNow.spill.length > 0) setItems((prev) => [...prev, ...mergedNow.spill]);
    if (mergedNow.merged.length > 0) triggerFusionCelebration(mergedNow.merged[mergedNow.merged.length - 1]);
    setScoutId(null);
    setRoundResult(null);
    setPveResult(null);
    setPveEvent(buildPveEncounter(kind, stageOfRound(round)));
    setPhase('prep');
    playSound('carta-lendaria');
  }

  function advanceNextRound() {
    if (matchOver) return;
    if (pveEvent) {
      setPveEvent(null);
      setPveResult(null);
      pveBattleRef.current = null;
      proceedToNextPrepRound();
      return;
    }
    if (!roundResult) return;
    if (round % 3 === 0) {
      const kind = stageEventFor(stageOfRound(round));
      if (kind === 'contexto') startOfflineContexto();
      else if (kind === 'lava') startOfflineLava();
      else startOfflinePve(kind);
      return;
    }
    proceedToNextPrepRound();
  }

  function proceedToNextPrepRound() {
    if (matchOver) return;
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

    // 2b. Drop de itens da rodada (componentes aleatórios; some se o inventário estiver cheio)
    const dropped = rollRoundItemDrops(`local:${Date.now()}`, nextRound);
    setItems((prev) => {
      const out = [...prev, ...mergedNow.spill];
      for (const it of dropped) if (out.length < ITEM_INVENTORY_MAX) out.push(it);
      return out;
    });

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
      setShop(rollShop(matchRoster, xpRes.level, Date.now() + nextRound * 13, nextRound, rivalCopies(mutableInPlay, [...mergedNow.board, ...mergedNow.bench]), nextUnmaxed));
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
  proceedToNextPrepRef.current = proceedToNextPrepRound;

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
    <AvatarContext.Provider value={offlineAvatars}>
    <div className="tft-root">
      <div ref={canvasHostRef} className="tft-canvas-host" />
      <div ref={overlayRef} className="tft-overlay-layer" />

      {/* Top HUD */}
      <header className="tft-topbar">
        <div className="tft-brand">
          <span className="tft-brand__logo">T-FIGHT</span>
          <span className="tft-brand__tag">TFT 3D</span>
        </div>

        <StageTimelineBar
          round={round}
          phase={matchOver ? 'fim' : phase}
          isPveEvent={Boolean(pveEvent)}
          seconds={
            phase === 'minigame' && lavaState
              ? Math.max(0, Math.ceil((lavaState.deadline - contextoNow) / 1000))
              : phase === 'minigame' && contextoState
                ? Math.max(0, Math.ceil((contextoState.deadline - contextoNow) / 1000))
                : phase === 'combat'
                  ? Math.floor(battleHud.elapsed)
                  : round === 1 && phase === 'prep'
                    ? r1SecLeft
                    : null
          }
          progress={
            phase === 'minigame' && lavaState
              ? Math.max(
                  0,
                  Math.min(
                    1,
                    (lavaState.deadline - contextoNow) /
                      (lavaState.status === 'intro'
                        ? LAVA_INTRO_MS
                        : lavaState.status === 'reveal'
                          ? LAVA_REVEAL_MS
                          : LAVA_PLAY_MS),
                  ),
                )
              : phase === 'minigame' && contextoState
                ? Math.max(
                    0,
                    Math.min(
                      1,
                      (contextoState.deadline - contextoNow) /
                        (contextoState.status === 'intro'
                          ? CONTEXTO_INTRO_MS
                          : contextoState.status === 'reveal'
                            ? CONTEXTO_REVEAL_MS
                            : CONTEXTO_PLAY_MS),
                    ),
                  )
                : round === 1 && phase === 'prep'
                  ? Math.max(0, Math.min(1, r1SecLeft / 10))
                  : null
          }
          subLabel={
            phase === 'minigame'
              ? (contextoState?.status ?? lavaState?.status) === 'intro'
                ? 'PREPARE-SE'
                : (contextoState?.status ?? lavaState?.status) === 'reveal'
                  ? 'VENCEDOR'
                  : undefined
              : undefined
          }
        />

        <div className="tft-controls">
          <span
            className="tft-gold-pill"
            title={`Ouro atual · Estágio ${stageOfRound(round)}: +${baseIncomeForStage(stageOfRound(round))}g base · Incoming: +${nextInterest}g (+1g a cada 5g, máx +8g em 40g) · Vitória: +5g`}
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

          <button type="button" className="tft-chip-btn" onClick={onNewAuction} title="Reiniciar partida na Máquina T-Systems">
            🔄 Nova partida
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

      {/* Banner flutuante de Evento PvE (Monstros 1-4 ou Dragão 3D 3-4+) */}
      {pveEvent && phase === 'prep' && (
        <div className="tft-pve-banner" data-kind={pveEvent.kind} role="status">
          <strong>{pveEvent.title}</strong>
          <span>{pveEvent.subtitle}</span>
          <em>{pveEvent.rewardPreview}</em>
        </div>
      )}

      {/* Banner de anúncio de Estágio (Estágio 1 começando / Estágio 2 +8g / Estágio 3 +10g) */}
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
          <img src={imageFor(fusionFx.char.id)} alt="" className="tft-fusion-fx__ghost tft-fusion-fx__ghost--t keep-motion" />
          <div className="tft-fusion-fx__hero keep-motion">
            <img src={imageFor(fusionFx.char.id)} alt={fusionFx.char.nome} />
            <span className="tft-fusion-fx__stars keep-motion">{'★'.repeat(fusionFx.newStars)}</span>
            <strong>{fusionFx.char.nome}</strong>
          </div>
        </div>
      )}

      {/* Banner cinematográfico de OVERTIME · MORTE SÚBITA (25s +40% / 55s +80%) */}
      <OvertimeBanner overtime={phase === 'combat' ? overtime : null} />

      {/* Trilho de itens (canto inferior esquerdo): arraste para um boneco ou sobre outro item */}
      <ItemRail
        items={items}
        enabled={(phase === 'prep' || phase === 'combat') && !scoutId}
        resolveUnitAt={resolveItemTarget}
        onEquip={handleEquipItem}
        onCombine={handleCombineItems}
        onHover={handleItemHover}
        onPreview={handleItemPreview}
        onDragPoint={handleItemDragPoint}
      />

      {/* Tooltip dos itens (no trilho ou equipados na barra do boneco) */}
      {itemTip && <ItemTooltip id={itemTip.id} x={itemTip.x} y={itemTip.y} inventario={items} nota={phase === 'combat' ? 'Em luta: vale a partir da próxima luta.' : undefined} />}
      {itemPreview && <ItemTooltip id={itemPreview.id} x={itemPreview.x} y={itemPreview.y} preview />}

      {/* Coluna esquerda: Status da Rodada + Sinergias ao vivo */}
      <aside className="tft-left-col" aria-label="Status da rodada e sinergias">
        <div className="tft-round-card" data-phase={phase}>
          {phase === 'prep' ? (
            <>
              <div className="tft-round-card__head">
                <span className="tft-matchbar__status">
                  {pveEvent
                    ? pveEvent.kind === 'hydra'
                      ? '🐍 BOSS HIDRA'
                      : pveEvent.kind === 'dragon'
                        ? '🐉 BOSS DRAGÃO'
                        : '🐺 MONSTROS PvE'
                    : 'PREPARAÇÃO'}
                </span>
                <span className="tft-round-card__cap">
                  {board.length}/{level}
                </span>
              </div>
              <div className="tft-round-card__sub">
                {pveEvent ? (
                  <>
                    Desafio: <strong>{pveEvent.enemyName}</strong> (Sem perda de HP!)
                  </>
                ) : (
                  <>
                    Próx. duelo:{' '}
                    <strong>
                      {againstGhost ? `👻 Fantasma de ${currentOpponent?.nome}` : currentOpponent?.nome}
                    </strong>{' '}
                    (Nv.{currentOpponent?.level})
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="tft-round-card__head">
                <span className="tft-matchbar__status">
                  {pveEvent
                    ? pveEvent.kind === 'hydra'
                      ? '🐍 BOSS HIDRA'
                      : pveEvent.kind === 'dragon'
                        ? '🐉 BOSS DRAGÃO'
                        : '🐺 MONSTROS'
                    : '⚔️ COMBATE'}
                </span>
                <span className="tft-matchbar__vs">{Math.floor(battleHud.elapsed)}s</span>
              </div>
              <div className="tft-round-card__duel">
                <span className="tft-matchbar__team tft-matchbar__team--ally">VOCÊ ({battleHud.alive0})</span>
                <span className="tft-muted">×</span>
                <span className="tft-matchbar__team tft-matchbar__team--enemy">
                  {pveEvent
                    ? pveEvent.enemyName
                    : againstGhost
                      ? `👻 ${currentOpponent?.nome}`
                      : currentOpponent?.nome}{' '}
                  ({battleHud.alive1})
                </span>
              </div>
            </>
          )}
        </div>

        <SynergyRail board={board} bench={bench} shop={shop.filter((x) => !x.bought).map((x) => x.char)} />
      </aside>

      {/* Painel direito estilo TFT do LoL: HP + avatar com anel radial + nível + hover 1,5s com Top Dano! */}
      <StandingsPanel
        title="Placar"
        players={standings.map((p) => {
          const botObj = p.id === TFT_ME ? null : bots.find((b) => b.id === p.id);
          return {
            id: p.id,
            nome: p.nome,
            hp: p.hp,
            gold: p.gold,
            level: p.level,
            streak: p.streak,
            eliminated: p.eliminated,
            eliminatedOrder: botObj?.eliminatedOrder ?? (p.eliminated ? 1 : 0),
            leadCharId:
              p.id === TFT_ME
                ? board[0]?.char.id ?? bench[0]?.char.id
                : botObj?.board[0]?.char.id ?? botObj?.bench[0]?.char.id,
            lastFightRecap: p.id === TFT_ME ? myLastFightRecap : botObj?.lastFightRecap ?? null,
          };
        })}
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

      {/* Card Zoom Preview acompanhando o mouse */}
      {hoveredCard && !draggingBench && (
        <UnitHoverCard
          hovered={hoveredCard}
          myBoard={board}
          myBench={bench}
          allyPowers={chosenPowers}
          enemyPowers={currentOpponent?.powers}
        />
      )}

      {/* Banner de Resultado de Evento PvE (Monstros / Dragão — zero dano de HP!) */}
      {phase === 'result' && pveResult && !matchOver && (
        <div className="tft-result-banner" data-win={pveResult.won || undefined}>
          <div className="tft-result-banner__title">
            {pveResult.won ? `🏆 ${pveResult.enemyName.toUpperCase()} DERROTADO!` : `🛡️ ${pveResult.enemyName.toUpperCase()} RESISTIU`}
          </div>
          <p className="tft-result-banner__sub">{pveResult.reward.label} · Seu HP não sofreu dano!</p>
          <div className="tft-income-breakdown" style={{ alignItems: 'center' }}>
            <strong>🪙 +{pveResult.reward.gold}g</strong>
            {pveResult.reward.items.map((id, idx) => (
              <span key={`${id}-${idx}`} className="tft-ctx-loot-item" title={ITEMS[id].nome}>
                <ItemIcon id={id} size={24} />
                <span>{ITEMS[id].nome}</span>
              </span>
            ))}
          </div>
          <div className="tft-result-banner__actions">
            <button type="button" className="btn" onClick={advanceNextRound}>
              Avançar para Estágio {stageOfRound(round) + 1} →
            </button>
          </div>
        </div>
      )}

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

      {/* Banner Alegre de 5s pós-Liar's Bar enquanto o 3D carrega por trás! */}
      <TftArenaIntroBanner active={round === 1 && phase === 'prep'} myTeam={board} myHp={hp} myGold={gold} />

      {/* Modal de Fim de Partida (Campeão ou Eliminado) */}
      {matchOver && (
        <div className="tft-matchover">
          <div className="tft-matchover__card" data-win={matchOver.won || undefined}>
            <div className="tft-matchover__crown">{matchOver.won ? '🏆' : '💀'}</div>
            <h2>{matchOver.won ? 'CAMPEÃO DO T-FIGHT TFT!' : `${matchOver.place}º LUGAR · ELIMINADO`}</h2>
            <p>
              {matchOver.won
                ? `Você eliminou todos os adversários em ${round} rodadas!`
                : matchOver.canTryLava
                  ? `Você caiu na rodada ${round}, mas ainda pode jogar O Chão é Lava para tentar renascer com ${LAVA_RESURRECT_HP} HP + 🪙 ${LAVA_RESURRECT_GOLD}g!`
                  : `Você resistiu até a rodada ${round}. Bora pra revanche!`}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              {matchOver.canTryLava && (
                <button
                  type="button"
                  className="btn"
                  style={{ background: 'linear-gradient(135deg, #f97316, #dc2626)' }}
                  onClick={() => {
                    setMatchOver(null);
                    startOfflineLava();
                  }}
                >
                  🔥 Tentar Renascer no Chão é Lava!
                </button>
              )}
              <button type="button" className="btn" onClick={onNewAuction}>
                🔄 Nova partida (Máquina T-Systems)
              </button>
            </div>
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
          <button
            type="button"
            className="tft-bench-sort"
            title="Ordenar banco: repetidas primeiro, maior overall → menor"
            onClick={() => {
              playSound('carta');
              setBench((prev) => ordenarBanco(prev));
            }}
          >
            ⇅ Ordenar
          </button>
          <div className="tft-bench" aria-label="Banco de reservas (12 espaços)">
            {Array.from({ length: TFT_BENCH_SLOTS }, (_, i) => {
              const b = benchView.find((x) => x.slot === i);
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
                  onMouseEnter={(e) =>
                    setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })
                  }
                  onMouseMove={(e) =>
                    setHoveredCard({ char: b.char, stars: b.stars, x: e.clientX, y: e.clientY, uid: b.uid, team: 0, onBoard: false })
                  }
                  onMouseLeave={() => setHoveredCard(null)}
                  onPointerDown={(e) => {
                    // Durante o combate só dá para reorganizar o banco (não implanta nem vende)
                    if (e.button !== 0) return;
                    setHoveredCard(null);
                    setDraggingBench({ piece: b, startX: e.clientX, startY: e.clientY });
                  }}
                  onClick={() => {
                    if (benchDropAtRef.current) return;
                    if (phase !== 'prep' || round === 1) return;
                    deployFromBench(b.uid);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (phase === 'prep' && round > 1) sellUnit(b.uid, false);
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
                    <ItemChips items={b.items} size={16} />
                  </div>
                  <span className="tft-bench-card__name">{b.char.nome}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Linha de baixo: Controles de Nível/XP/Reroll + Loja de 5 cartas + Botão LUTAR (vira zona de Venda ao arrastar!) */}
        <div ref={shopDockRef} className="tft-shop-dock">
          {round === 1 && phase === 'prep' && (
            <div className="tft-r1-lock-banner">
              <strong>⚔️ RODADA 1 · DUELO DOS TIMES DO LIAR&apos;S JUDEU BAR ({Math.min(5, r1SecLeft)}s)</strong>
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
                <span className="tft-act-btn__lbl">XP</span>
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
                <span className="tft-act-btn__lbl">ROLL</span>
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
                  onPointerDown={(e) => {
                    setHoveredCard(null);
                    shopDrag.startDrag(e, idx, slot.char);
                  }}
                  onDragStart={(e) => e.preventDefault()}
                  onClick={() => {
                    if (shopDrag.wasDrag()) return;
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

          {/* CTA de Luta */}
          <div className="tft-dock__cta">
            {phase === 'prep' ? (
              <button type="button" className="tft-fight-btn" onClick={startFight} disabled={board.length === 0}>
                {pveEvent
                  ? pveEvent.kind === 'hydra'
                    ? '🐍 ENFRENTAR!'
                    : pveEvent.kind === 'dragon'
                      ? '🐉 ENFRENTAR!'
                      : '🐺 CAÇAR!'
                  : '⚔️ LUTAR!'}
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

      {/* Modal do Minigame CONTEXTO (fim de cada estágio!) */}
      {phase === 'minigame' && contextoState && (
        <ContextoModal
          minigame={toPublicContextoView(contextoState, TFT_ME)}
          now={contextoNow}
          myId={TFT_ME}
          isHost
          onSubmitGuess={handleOfflineContextoGuess}
          onSkip={handleOfflineContextoSkip}
        />
      )}

      {/* Modal do Minigame 3D "O CHÃO É LAVA" (WASD + ESPAÇO) */}
      {phase === 'minigame' && lavaState && (
        <LavaMinigameModal
          lava={toPublicLavaView(lavaState)}
          now={contextoNow}
          myId={TFT_ME}
          isHost
          onLocalMove={handleOfflineLavaMove}
          onSkip={handleOfflineLavaSkip}
        />
      )}

      {/* Modal do Elenco da Partida */}
      {showPoolModal && (
        <PoolModal
          roster={matchRoster}
          inPlayCounts={rivalInPlayCounts}
          subtitle="Nenhuma carta zera: quanto mais jogadores têm cópias dela, menor o peso na loja (Tiriça e Comum continuam sempre frequentes)."
          chosenPowers={chosenPowers}
          onClose={() => setShowPoolModal(false)}
        />
      )}

      {/* Modal Hextech de Escolha de Super Poder ★★★ */}
      {showAwakeningModal && activeAwakening && (
        <AwakeningModal
          char={activeAwakening.char}
          options={activeAwakening.options}
          onSelect={handleSelectAwakeningPower}
        />
      )}

      {shopDrag.ghost}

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
    </AvatarContext.Provider>
  );
}
