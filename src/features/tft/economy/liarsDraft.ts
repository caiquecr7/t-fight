// Motor Completo de Abertura "Máquina de Prêmios T-Systems + Dados do Mentiroso (Liar's Bar)" v2:
// Fluxo cinematográfico com suspense e ritmo legível:
// 1. 'roulette'   (7.0s)  -> Roleta horizontal 144 FPS desacelerando beeeem devagar até cravar na carta!
// 2. 'card_intro' (6.0s)  -> Zoom grande "ESSA FOI A CARTA SORTEADA" + "VAMOS SORTEAR AGORA OS DADOS" + Botão Tutorial (pausa + slide p/ sala toda!)
// 3. 'dice_roll'  (4.4s)  -> Animação fluida dos 5 dados girando e caindo na mesa!
// 4. 'slots'      (12.6s) -> Máquina T-Systems de 3 cilindros com desaceleração suave e ~3.3s de respiro por cilindro!
// 5. 'bidding'            -> Mesa Oval do Liar's Bar com Cabeças virando (A / D), Caretas ao vivo e ritmo calmo (bots pensam 3.4s, humanos 22s)!
// 6. 'reveal'     (10.2s) -> Revelação em 3 atos: Contagem dado por dado -> Veredito -> Roleta Russa!

import type { Character } from '../../../core/characters';
import { CLASS_IDS, TIER_RANGE, TIERS, tierOf, type ClassId, type Tier } from '../../../core/classes';
import { hashSeed, mulberry32 } from '../../../core/rng';
import type { StarLevel } from '../battle/engine';

export const TFT_LIARS_ROUNDS = 2;
export const TFT_DICE_PER_PLAYER = 5;
export const TFT_DRAFT_TEAM_SIZE = 3;
export const TFT_LIARS_BASE_GOLD = 10;
export const TFT_LIARS_WIN_GOLD = 4;
export const TFT_LIARS_LOSE_GOLD = 3;
export const TFT_LIARS_LOSE_HP = 10;

export const ROULETTE_STRIP_LEN = 96;
export const ROULETTE_WIN_INDEX = 86;

export const ROULETTE_DURATION_MS = 12_800;
export const ROULETTE_DURATION_R2_MS = 8_600;
export const CARD_INTRO_DURATION_MS = 10_000;
export const CARD_INTRO_DURATION_R2_MS = 4_000;
export const DICE_ROLL_DURATION_MS = 4400;
export const DICE_ROLL_DURATION_R2_MS = 3400;

// Todos os 3 cilindros começam girando juntos em 0.0s igual caça-níquel real, em escada crescente de velocidade:
// - 1ª Roleta (Suspense grande): 0.0s..3.0s rápido + 2.0s desacelerando -> trava em 5.0s!
// - 2ª Roleta (Mais rápida):     continua rápida até 6.0s + 1.4s desacelerando -> trava em 7.4s!
// - 3ª Roleta (Mais rápida):     continua rápida até 8.1s + 1.0s desacelerando -> trava em 9.1s!
// - Respiro de 2.2s (até 11.3s) -> Entrada do Liar's Judeu Bar:
//   * Carta 1/2: Cinema completo de 6.2s (11.3s..13.7s placa nas correntes + 13.7s..17.5s foto da galera) = 17.5s!
//   * Carta 2/2: Vinheta turbo de 2.5s direto com a foto do bar acesa (11.3s..13.8s) = 13.8s!
export const SLOTS_REEL_START_MS: [number, number, number] = [0, 0, 0];
export const SLOTS_REEL_DECEL_START_MS: [number, number, number] = [3000, 6000, 8100];
export const SLOTS_REEL_STOP_MS: [number, number, number] = [5000, 7400, 9100];
export const SLOTS_BAR_BANNER_AT_MS = 11_300;
export const SLOTS_BAR_PHOTO_AT_MS = 13_700;
export const SLOTS_DURATION_MS = 17_500;
export const SLOTS_DURATION_R2_MS = 13_800;

export function rouletteSpinTimingsForRound(roundIndex: number): {
  fastMs: number;
  totalSpinMs: number;
  totalStageMs: number;
} {
  return roundIndex <= 0
    ? { fastMs: 4000, totalSpinMs: 12_000, totalStageMs: ROULETTE_DURATION_MS }
    : { fastMs: 2500, totalSpinMs: 7_800, totalStageMs: ROULETTE_DURATION_R2_MS };
}

export function cardIntroDurationForRound(roundIndex: number): number {
  return roundIndex <= 0 ? CARD_INTRO_DURATION_MS : CARD_INTRO_DURATION_R2_MS;
}

export function diceRollDurationForRound(roundIndex: number): number {
  return roundIndex <= 0 ? DICE_ROLL_DURATION_MS : DICE_ROLL_DURATION_R2_MS;
}

export function slotsDurationForRound(roundIndex: number): number {
  return roundIndex <= 0 ? SLOTS_DURATION_MS : SLOTS_DURATION_R2_MS;
}
export const LIARS_TURN_MS = 22_000;
export const LIARS_BOT_THINK_MS = 3400;

export const REVEAL_ACCUSE_FOCUS_MS = 3000;
export const REVEAL_VERDICT_HOLD_MS = 3500;

/** Calcula o ritmo ideal por dado/jogador na revelação 1 a 1 (sempre terminando no acusado!). */
export function revealTimingsForPlayers(playerCount: number): {
  dieStepMs: number;
  playerHoldMs: number;
  perPlayerMs: number;
  totalMs: number;
} {
  const n = Math.max(2, playerCount);
  const dieStepMs = n <= 5 ? 360 : n <= 8 ? 270 : 210;
  const playerHoldMs = n <= 5 ? 580 : n <= 8 ? 420 : 320;
  const perPlayerMs = TFT_DICE_PER_PLAYER * dieStepMs + playerHoldMs;
  const totalMs = REVEAL_ACCUSE_FOCUS_MS + n * perPlayerMs + REVEAL_VERDICT_HOLD_MS;
  return { dieStepMs, playerHoldMs, perPlayerMs, totalMs };
}

export type CaretaId = 'normal' | 'sus' | 'smirk' | 'sweat' | 'tongue' | 'laugh' | 'accuse';

export const ALL_CARETAS: ReadonlyArray<{ id: CaretaId; key: string; emoji: string; label: string }> = [
  { id: 'normal', key: '1', emoji: '🙂', label: 'Pleno' },
  { id: 'sus', key: '2', emoji: '🤨', label: 'Desconfiado' },
  { id: 'smirk', key: '3', emoji: '😏', label: 'Cínico' },
  { id: 'sweat', key: '4', emoji: '😰', label: 'Suando' },
  { id: 'tongue', key: '5', emoji: '🤪', label: 'Provocar' },
  { id: 'laugh', key: '6', emoji: '😂', label: 'Rindo' },
];

export type SlotSymbolId = 'star_up' | 'extra_copy' | 'tier_up' | 'tier_down' | 'nothing';

export interface SlotSymbolMeta {
  id: SlotSymbolId;
  icon: string;
  shortLabel: string;
  title: string;
  explanation: string;
  tone: 'gold' | 'cyan' | 'magenta' | 'crimson' | 'neutral';
  beneficial: boolean;
}

export const SLOT_SYMBOL_META: Record<SlotSymbolId, SlotSymbolMeta> = {
  star_up: {
    id: 'star_up',
    icon: '⭐',
    shortLabel: '+1 ESTRELA',
    title: '+1 estrela na carta sorteada',
    explanation: '+1 estrela na carta sorteada',
    tone: 'gold',
    beneficial: true,
  },
  extra_copy: {
    id: 'extra_copy',
    icon: '👥',
    shortLabel: '+1 CÓPIA',
    title: '+1 cópia da carta sorteada',
    explanation: '+1 cópia da carta sorteada',
    tone: 'cyan',
    beneficial: true,
  },
  tier_up: {
    id: 'tier_up',
    icon: '⬆️',
    shortLabel: 'SOBE RARIDADE',
    title: '+1 nível de raridade na carta',
    explanation: '+1 nível de raridade na carta',
    tone: 'magenta',
    beneficial: true,
  },
  tier_down: {
    id: 'tier_down',
    icon: '⬇️',
    shortLabel: 'DESCE RARIDADE',
    title: '-1 nível de raridade na carta',
    explanation: '-1 nível de raridade na carta',
    tone: 'crimson',
    beneficial: false,
  },
  nothing: {
    id: 'nothing',
    icon: '☕',
    shortLabel: 'NADA',
    title: 'Nenhum efeito neste giro',
    explanation: 'Nenhum efeito neste giro',
    tone: 'neutral',
    beneficial: false,
  },
};

export const ALL_SLOT_SYMBOLS: SlotSymbolId[] = ['star_up', 'extra_copy', 'tier_up', 'tier_down', 'nothing'];

export interface TunedCardPrize {
  baseChar: Character;
  char: Character;
  stars: StarLevel;
  extraCopies: number;
  tierShift: number;
}

export interface SlotStepSnapshot {
  reelIndex: 0 | 1 | 2;
  symbol: SlotSymbolId;
  after: TunedCardPrize;
  note: string;
}

export interface LiarsBid {
  playerId: string;
  quantity: number;
  /** Face apostada de 2 a 6 (o dado 1 é sempre ★ CORINGA e soma junto!). */
  face: 2 | 3 | 4 | 5 | 6;
}

export interface LiarsRevealResult {
  bid: LiarsBid;
  challengerId: string;
  /** Ordem exata em que os jogadores revelam seus 5 dados (começa em quem acusou, termina SEMPRE no acusado!). */
  revealOrder: string[];
  faceExactCount: number;
  jokerCount: number;
  totalMatching: number;
  truthful: boolean;
  winnerId: string;
  loserId: string;
  hpLost: number;
  goldWon: number;
  goldLost: number;
  prizeAwarded: TunedCardPrize;
}

export interface TftDraftStarterUnit {
  char: Character;
  stars: StarLevel;
  fromPrize?: boolean;
}

export interface TftLiarsPlayer {
  id: string;
  nome: string;
  bot: boolean;
  hp: number;
  gold: number;
  roulettePulls: number;
  wonPrizes: TunedCardPrize[];
  team: TftDraftStarterUnit[];
  benchCopies: Character[];
  lastBid: LiarsBid | null;
  /** Movimento/inclinação horizontal da cabeça via A / D (-1..+1). */
  look: number;
  /** Movimento/inclinação vertical da cabeça via W / S (-1..+1). */
  moveY: number;
  /** Direção horizontal das pupilas seguindo o mouse (-1..+1). */
  eyeX: number;
  /** Direção vertical das pupilas seguindo o mouse (-1..+1). */
  eyeY: number;
  /** Careta atual do jogador na mesa do bar (teclas 1..6)! */
  careta: CaretaId;
}

export type TftLiarsStage = 'roulette' | 'card_intro' | 'dice_roll' | 'slots' | 'bidding' | 'reveal' | 'done';

export interface TftLiarsTutorialState {
  open: boolean;
  openedByName: string;
  readyIds: string[];
  pausedRemainingMs: number;
}

export interface TftLiarsRoundState {
  roundIndex: number;
  rouletteStrip: Character[];
  baseChar: Character;
  reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId];
  steps: [SlotStepSnapshot, SlotStepSnapshot, SlotStepSnapshot];
  finalPrize: TunedCardPrize;
  leverPulled: boolean;
  /** Dados secretos 1..6 de cada jogador (só enviados ao próprio dono até 'reveal'!). */
  diceByPlayer: Record<string, number[]>;
  turnOrder: string[];
  turnCursor: number;
  currentBid: LiarsBid | null;
  bidHistory: LiarsBid[];
  reveal: LiarsRevealResult | null;
}

export interface TftLiarsDraftState {
  stage: TftLiarsStage;
  roundIndex: number;
  totalRounds: number;
  startHp: number;
  seed: number;
  players: TftLiarsPlayer[];
  currentRound: TftLiarsRoundState | null;
  tutorial: TftLiarsTutorialState;
  stageStartedAt: number;
  stageDeadline: number | null;
  nextBotAt: number | null;
  matchRoster: Character[];
  done: boolean;
}

export interface TftLiarsPublicRoundView {
  roundIndex: number;
  rouletteStrip: Character[];
  baseChar: Character;
  reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId];
  steps: [SlotStepSnapshot, SlotStepSnapshot, SlotStepSnapshot];
  finalPrize: TunedCardPrize;
  leverPulled: boolean;
  /** Só liberado a partir de `dice_roll` para não dar spoiler durante a roleta da carta! */
  meDice: number[];
  /** Só liberado em `reveal` quando todos os copos levantam! */
  allDice: Record<string, number[]> | null;
  turnPlayerId: string | null;
  currentBid: LiarsBid | null;
  bidHistory: LiarsBid[];
  reveal: LiarsRevealResult | null;
}

export interface TftLiarsDraftPublicView {
  stage: TftLiarsStage;
  roundIndex: number;
  totalRounds: number;
  players: TftLiarsPlayer[];
  round: TftLiarsPublicRoundView | null;
  tutorial: {
    open: boolean;
    openedByName: string;
    readyIds: string[];
  };
  stageStartedAt: number;
  stageDeadline: number | null;
  done: boolean;
}

export function randomMatchSeed(): number {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return (buf[0] & 0x7fffffff) || 1;
    }
  } catch {
    // fallback
  }
  return ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) & 0x7fffffff) || 1;
}

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildVariedMatchRoster(
  pool: readonly Character[],
  seed: number,
  playerCount: number,
  mandatoryChars: readonly Character[] = [],
): Character[] {
  const rng = mulberry32(hashSeed(`tft-varied-roster:${seed}:${playerCount}`));
  const perClass = playerCount >= 10 ? 11 : playerCount >= 7 ? 10 : 9;

  const modifiedById = new Map<string, Character>();
  for (const c of mandatoryChars) {
    const prev = modifiedById.get(c.id);
    if (!prev || c.ovr > prev.ovr) modifiedById.set(c.id, c);
  }

  const byClass = new Map<ClassId, Character[]>(CLASS_IDS.map((cls) => [cls, []]));
  for (const raw of pool) {
    const c = modifiedById.get(raw.id) ?? raw;
    byClass.get(c.classe)?.push(c);
  }

  const roster: Character[] = [];
  const usedIds = new Set<string>();
  const classCount: Record<ClassId, number> = { tanque: 0, guerreiro: 0, assassino: 0, mago: 0, curandeiro: 0 };

  for (const c of modifiedById.values()) {
    if (!usedIds.has(c.id)) {
      roster.push(c);
      usedIds.add(c.id);
      classCount[c.classe]++;
    }
  }

  for (const cls of CLASS_IDS) {
    const candidates = shuffle(
      (byClass.get(cls) ?? []).filter((c) => !usedIds.has(c.id)),
      rng,
    );
    const lowCost = candidates.filter((c) => tierOf(c.ovr) === 'tirica' || tierOf(c.ovr) === 'comum');
    const rest = candidates.filter((c) => tierOf(c.ovr) !== 'tirica' && tierOf(c.ovr) !== 'comum');

    for (const c of lowCost.slice(0, 3)) {
      if (classCount[cls] >= perClass) break;
      roster.push(c);
      usedIds.add(c.id);
      classCount[cls]++;
    }

    const mixedPool = shuffle([...lowCost.slice(3), ...rest], rng);
    for (const c of mixedPool) {
      if (classCount[cls] >= perClass) break;
      if (usedIds.has(c.id)) continue;
      roster.push(c);
      usedIds.add(c.id);
      classCount[cls]++;
    }
  }

  return shuffle(roster, rng);
}

function rollPrizeRarity(rng: () => number): Tier {
  const r = rng() * 100;
  if (r < 32) return 'tirica';
  if (r < 70) return 'comum';
  if (r < 92) return 'raro';
  return 'lendario';
}

function rollSlotSymbol(rng: () => number): SlotSymbolId {
  const r = rng() * 100;
  if (r < 30) return 'nothing';
  if (r < 55) return 'extra_copy';
  if (r < 73) return 'tier_up';
  if (r < 88) return 'star_up';
  return 'tier_down';
}

function shiftCharacterTier(char: Character, delta: 1 | -1, rng: () => number): { next: Character; changed: boolean } {
  const curTier = tierOf(char.ovr);
  const idx = TIERS.indexOf(curTier);
  const nextIdx = Math.max(0, Math.min(TIERS.length - 1, idx + delta));

  if (nextIdx === idx) {
    if (delta > 0) {
      const boostedOvr = Math.min(95, char.ovr + 2);
      return { next: { ...char, ovr: boostedOvr }, changed: boostedOvr !== char.ovr };
    }
    const floorOvr = Math.max(62, char.ovr - 2);
    return { next: { ...char, ovr: floorOvr }, changed: floorOvr !== char.ovr };
  }

  const targetTier = TIERS[nextIdx];
  const [lo, hi] = TIER_RANGE[targetTier];
  const [curLo, curHi] = TIER_RANGE[curTier];
  const rel = Math.max(0, Math.min(1, (char.ovr - curLo) / Math.max(1, curHi - curLo)));
  const mapped = Math.round(lo + rel * (hi - lo) + (rng() - 0.5) * 1.4);
  const nextOvr = Math.max(lo, Math.min(hi, mapped));
  return { next: { ...char, ovr: nextOvr }, changed: true };
}

function applySlotSymbol(prev: TunedCardPrize, symbol: SlotSymbolId, reelIndex: 0 | 1 | 2, rng: () => number): SlotStepSnapshot {
  const next: TunedCardPrize = {
    baseChar: prev.baseChar,
    char: { ...prev.char },
    stars: prev.stars,
    extraCopies: prev.extraCopies,
    tierShift: prev.tierShift,
  };
  let note = SLOT_SYMBOL_META[symbol].explanation;

  switch (symbol) {
    case 'star_up': {
      if (next.stars < 2) {
        next.stars = (next.stars + 1) as StarLevel;
        note = '+1 estrela na carta sorteada';
      } else {
        next.extraCopies += 2;
        note = '+2 cópias da carta sorteada (teto ★★)';
      }
      break;
    }
    case 'extra_copy': {
      next.extraCopies += 1;
      note = '+1 cópia da carta sorteada';
      break;
    }
    case 'tier_up': {
      const res = shiftCharacterTier(next.char, 1, rng);
      next.char = res.next;
      next.tierShift += 1;
      note = `+1 nível de raridade (OVR ${prev.char.ovr} → ${next.char.ovr})`;
      break;
    }
    case 'tier_down': {
      const res = shiftCharacterTier(next.char, -1, rng);
      next.char = res.next;
      next.tierShift -= 1;
      note = `-1 nível de raridade (OVR ${prev.char.ovr} → ${next.char.ovr})`;
      break;
    }
    case 'nothing':
    default:
      note = 'Nenhum efeito neste giro';
      break;
  }

  return { reelIndex, symbol, after: next, note };
}

function buildRoundState(
  roundIndex: number,
  players: readonly TftLiarsPlayer[],
  pool: readonly Character[],
  seed: number,
  excludedIds: ReadonlySet<string>,
  starterIndex: number,
): TftLiarsRoundState {
  const rng = mulberry32(hashSeed(`liars-round:${seed}:${roundIndex}`));

  const byTier: Record<Tier, Character[]> = { tirica: [], comum: [], raro: [], lendario: [] };
  for (const c of pool) {
    if (!excludedIds.has(c.id)) byTier[tierOf(c.ovr)].push(c);
  }

  const targetTier = rollPrizeRarity(rng);
  const tierCandidates = byTier[targetTier].length > 0 ? byTier[targetTier] : pool.filter((c) => !excludedIds.has(c.id));
  const safePool = tierCandidates.length > 0 ? tierCandidates : pool;
  const baseChar = safePool[Math.floor(rng() * safePool.length)];

  const shuffledAll = shuffle(pool, rng);
  const rouletteStrip: Character[] = [];
  for (let i = 0; i < ROULETTE_STRIP_LEN; i++) {
    if (i === ROULETTE_WIN_INDEX) {
      rouletteStrip.push(baseChar);
    } else {
      let pick = shuffledAll[i % shuffledAll.length];
      if (pick.id === baseChar.id && shuffledAll.length > 1) {
        pick = shuffledAll[(i + 1) % shuffledAll.length];
      }
      rouletteStrip.push(pick);
    }
  }

  const r0 = rollSlotSymbol(rng);
  const r1 = rollSlotSymbol(rng);
  const r2 = rollSlotSymbol(rng);
  const reels: [SlotSymbolId, SlotSymbolId, SlotSymbolId] = [r0, r1, r2];

  const initialPrize: TunedCardPrize = {
    baseChar,
    char: { ...baseChar },
    stars: 0,
    extraCopies: 0,
    tierShift: 0,
  };
  const s0 = applySlotSymbol(initialPrize, r0, 0, rng);
  const s1 = applySlotSymbol(s0.after, r1, 1, rng);
  const s2 = applySlotSymbol(s1.after, r2, 2, rng);

  const diceByPlayer: Record<string, number[]> = {};
  for (const p of players) {
    const dice: number[] = [];
    for (let d = 0; d < TFT_DICE_PER_PLAYER; d++) {
      dice.push(1 + Math.floor(rng() * 6));
    }
    diceByPlayer[p.id] = dice;
  }

  const turnOrder = players.map((_, idx) => players[(starterIndex + idx) % players.length].id);

  return {
    roundIndex,
    rouletteStrip,
    baseChar,
    reels,
    steps: [s0, s1, s2],
    finalPrize: s2.after,
    leverPulled: true,
    diceByPlayer,
    turnOrder,
    turnCursor: 0,
    currentBid: null,
    bidHistory: [],
    reveal: null,
  };
}

export function createLiarsDraft(
  entrants: ReadonlyArray<{ id: string; nome: string; bot: boolean }>,
  pool: readonly Character[],
  seed = randomMatchSeed(),
  now = Date.now(),
  startHp = 100,
): TftLiarsDraftState {
  const rng = mulberry32(hashSeed(`liars-init:${seed}`));
  const players: TftLiarsPlayer[] = entrants.map((e) => ({
    id: e.id,
    nome: e.nome,
    bot: e.bot,
    hp: startHp,
    gold: TFT_LIARS_BASE_GOLD,
    roulettePulls: 0,
    wonPrizes: [],
    team: [],
    benchCopies: [],
    lastBid: null,
    look: 0,
    moveY: 0,
    eyeX: 0,
    eyeY: 0,
    careta: 'normal',
  }));

  const starterIndex = players.length > 0 ? Math.floor(rng() * players.length) : 0;
  const round0 =
    players.length > 0 && pool.length > 0
      ? buildRoundState(0, players, pool, seed, new Set(), starterIndex)
      : null;

  return {
    stage: round0 ? 'roulette' : 'done',
    roundIndex: 0,
    totalRounds: TFT_LIARS_ROUNDS,
    startHp,
    seed,
    players,
    currentRound: round0,
    tutorial: {
      open: false,
      openedByName: '',
      readyIds: [],
      pausedRemainingMs: 4000,
    },
    stageStartedAt: now,
    stageDeadline: round0 ? now + ROULETTE_DURATION_MS : null,
    nextBotAt: null,
    matchRoster: [],
    done: !round0,
  };
}

export function currentTurnPlayerId(state: TftLiarsDraftState): string | null {
  if (state.stage !== 'bidding' || !state.currentRound) return null;
  const { turnOrder, turnCursor } = state.currentRound;
  if (turnOrder.length === 0) return null;
  return turnOrder[turnCursor % turnOrder.length];
}

export function maxDiceOnTable(state: TftLiarsDraftState): number {
  return Math.max(1, state.players.length * TFT_DICE_PER_PLAYER);
}

export function isValidLiarsBid(
  prevBid: LiarsBid | null,
  quantity: number,
  face: number,
  maxDice: number,
): face is 2 | 3 | 4 | 5 | 6 {
  if (!Number.isInteger(quantity) || !Number.isInteger(face)) return false;
  if (face < 2 || face > 6) return false;
  if (quantity < 1 || quantity > maxDice) return false;
  if (!prevBid) return true;
  if (quantity > prevBid.quantity) return true;
  if (quantity === prevBid.quantity && face > prevBid.face) return true;
  return false;
}

export function minNextLiarsBid(prevBid: LiarsBid | null, maxDice: number): { quantity: number; face: 2 | 3 | 4 | 5 | 6 } | null {
  if (!prevBid) return { quantity: 1, face: 2 };
  if (prevBid.face < 6) {
    return { quantity: prevBid.quantity, face: (prevBid.face + 1) as 2 | 3 | 4 | 5 | 6 };
  }
  if (prevBid.quantity < maxDice) {
    return { quantity: prevBid.quantity + 1, face: 2 };
  }
  return null;
}

/** Permite ao Host pular imediatamente a espera da tela "CARTA SORTEADA!" (`card_intro`) e ir direto sortear os dados! */
export function skipCardIntroStage(state: TftLiarsDraftState, now = Date.now()): TftLiarsDraftState {
  if (state.done || state.tutorial.open || state.stage !== 'card_intro') return state;
  return {
    ...state,
    stage: 'dice_roll',
    stageStartedAt: now,
    stageDeadline: now + diceRollDurationForRound(state.roundIndex),
    nextBotAt: null,
  };
}

/** Abre o Mini-Tutorial sincronizado para toda a sala, pausando a contagem atual! */
export function openLiarsTutorial(state: TftLiarsDraftState, playerId: string, now = Date.now()): TftLiarsDraftState {
  if (state.done || state.tutorial.open) return state;
  const who = state.players.find((p) => p.id === playerId);
  if (!who || who.bot) return state;

  const rem = state.stageDeadline !== null ? Math.max(2200, state.stageDeadline - now) : 4500;
  // Bots já nascem com Check ✅ automático!
  const botIds = state.players.filter((p) => p.bot).map((p) => p.id);

  return {
    ...state,
    tutorial: {
      open: true,
      openedByName: who.nome,
      readyIds: botIds,
      pausedRemainingMs: rem,
    },
    stageDeadline: null,
  };
}

/** Marca o Check ✅ de um jogador no Mini-Tutorial; quando todos derem check (ou `force === true`), retoma o jogo! */
export function markLiarsTutorialReady(
  state: TftLiarsDraftState,
  playerId: string,
  now = Date.now(),
  force = false,
  /** Online: quem está offline não segura o tutorial (amigo que caiu ou saiu não trava a abertura). */
  onlineIds?: ReadonlySet<string>,
): TftLiarsDraftState {
  if (!state.tutorial.open) return state;

  const readySet = new Set(state.tutorial.readyIds);
  if (playerId) readySet.add(playerId);
  const allReady = force || state.players.every((p) => p.bot || readySet.has(p.id) || (onlineIds !== undefined && !onlineIds.has(p.id)));

  if (!allReady) {
    return {
      ...state,
      tutorial: {
        ...state.tutorial,
        readyIds: Array.from(readySet),
      },
    };
  }

  const resumeRem = state.tutorial.pausedRemainingMs;
  const activeId = currentTurnPlayerId(state);
  const activePlayer = state.players.find((p) => p.id === activeId);

  return {
    ...state,
    tutorial: {
      open: false,
      openedByName: '',
      readyIds: [],
      pausedRemainingMs: 0,
    },
    stageStartedAt: now,
    stageDeadline: now + resumeRem,
    nextBotAt: state.stage === 'bidding' && activePlayer?.bot ? now + LIARS_BOT_THINK_MS : state.nextBotAt,
  };
}

export interface LiarsExpressionInput {
  look?: number;
  moveY?: number;
  /** Ponto alvo do olhar em coordenadas canônicas da mesa (-1..+1), para cada amigo ver você olhando exatamente na direção certa! */
  eyeX?: number;
  eyeY?: number;
  careta?: CaretaId;
}

/** Atualiza movimento WASD da cabeça, direção dos olhos (mouse) e careta (1..6) em tempo real! */
export function setLiarsPlayerExpression(
  state: TftLiarsDraftState,
  playerId: string,
  lookOrPatch?: number | LiarsExpressionInput,
  caretaArg?: CaretaId,
): TftLiarsDraftState {
  const patch: LiarsExpressionInput =
    typeof lookOrPatch === 'object' && lookOrPatch !== null
      ? lookOrPatch
      : { look: lookOrPatch, careta: caretaArg };
  const validCaretas: ReadonlySet<string> = new Set(['normal', 'sus', 'smirk', 'sweat', 'tongue', 'laugh']);
  const clampAxis = (v: number, lim = 2) => Math.max(-lim, Math.min(lim, Math.round(v * 100) / 100));

  let changed = false;
  const players = state.players.map((p) => {
    if (p.id !== playerId) return p;
    const nextLook = patch.look !== undefined ? clampAxis(patch.look, 2) : p.look;
    const nextMoveY = patch.moveY !== undefined ? clampAxis(patch.moveY, 2) : p.moveY;
    const nextEyeX = patch.eyeX !== undefined ? clampAxis(patch.eyeX, 1) : p.eyeX;
    const nextEyeY = patch.eyeY !== undefined ? clampAxis(patch.eyeY, 1) : p.eyeY;
    const nextCareta = patch.careta && validCaretas.has(patch.careta) ? patch.careta : p.careta;
    if (
      nextLook === p.look &&
      nextMoveY === p.moveY &&
      nextEyeX === p.eyeX &&
      nextEyeY === p.eyeY &&
      nextCareta === p.careta
    ) {
      return p;
    }
    changed = true;
    return {
      ...p,
      look: nextLook,
      moveY: nextMoveY,
      eyeX: nextEyeX,
      eyeY: nextEyeY,
      careta: nextCareta,
    };
  });
  return changed ? { ...state, players } : state;
}

function enterBiddingStage(state: TftLiarsDraftState, now: number): TftLiarsDraftState {
  if (!state.currentRound) return state;
  const players = state.players.map((p) => ({
    ...p,
    lastBid: null,
    look: 0,
    moveY: 0,
    eyeX: 0,
    eyeY: 0,
    careta: 'normal' as CaretaId,
  }));
  const firstId = state.currentRound.turnOrder[state.currentRound.turnCursor % state.currentRound.turnOrder.length];
  const firstPlayer = players.find((p) => p.id === firstId);
  return {
    ...state,
    stage: 'bidding',
    players,
    stageStartedAt: now,
    stageDeadline: now + LIARS_TURN_MS,
    nextBotAt: firstPlayer?.bot ? now + LIARS_BOT_THINK_MS : null,
  };
}

export function placeLiarsBid(
  state: TftLiarsDraftState,
  playerId: string,
  quantity: number,
  face: number,
  now = Date.now(),
): TftLiarsDraftState {
  if (state.tutorial.open || state.stage !== 'bidding' || !state.currentRound) return state;
  const round = state.currentRound;
  const activeId = currentTurnPlayerId(state);
  if (activeId !== playerId) return state;
  const maxDice = maxDiceOnTable(state);
  if (!isValidLiarsBid(round.currentBid, quantity, face, maxDice)) return state;

  const bid: LiarsBid = { playerId, quantity, face };
  const nextCursor = (round.turnCursor + 1) % round.turnOrder.length;
  const nextId = round.turnOrder[nextCursor];
  const nextPlayer = state.players.find((p) => p.id === nextId);

  // Bots reagem visualmente olhando pros lados / ficando desconfiados quando a aposta sobe!
  const rng = mulberry32(hashSeed(`react:${state.seed}:${round.bidHistory.length}:${playerId}`));
  const highTension = quantity >= Math.ceil(maxDice * 0.34);

  const players = state.players.map((p) => {
    if (p.id === playerId) {
      const botFace: CaretaId = p.bot ? (rng() < 0.45 ? 'smirk' : rng() < 0.7 ? 'sweat' : 'normal') : p.careta;
      return { ...p, lastBid: bid, careta: botFace };
    }
    if (p.bot) {
      const lookDir = rng() < 0.45 ? -1 : rng() < 0.9 ? 1 : 0;
      const eyeY = rng() < 0.5 ? -0.35 : 0.35;
      const reactCareta: CaretaId = highTension && rng() < 0.55 ? 'sus' : rng() < 0.2 ? 'sweat' : 'normal';
      return { ...p, look: lookDir, eyeX: lookDir * 0.85, eyeY, careta: reactCareta };
    }
    return p;
  });

  return {
    ...state,
    players,
    currentRound: {
      ...round,
      currentBid: bid,
      bidHistory: [...round.bidHistory, bid],
      turnCursor: nextCursor,
    },
    stageStartedAt: now,
    stageDeadline: now + LIARS_TURN_MS,
    nextBotAt: nextPlayer?.bot ? now + LIARS_BOT_THINK_MS : null,
  };
}

export function countMatchingDiceWithJokers(
  diceByPlayer: Record<string, number[]>,
  face: 2 | 3 | 4 | 5 | 6,
): { faceExactCount: number; jokerCount: number; totalMatching: number } {
  let faceExactCount = 0;
  let jokerCount = 0;
  for (const dice of Object.values(diceByPlayer)) {
    for (const d of dice) {
      if (d === 1) jokerCount++;
      else if (d === face) faceExactCount++;
    }
  }
  return { faceExactCount, jokerCount, totalMatching: faceExactCount + jokerCount };
}

export function callLiarsBluff(
  state: TftLiarsDraftState,
  challengerId: string,
  now = Date.now(),
): TftLiarsDraftState {
  if (state.tutorial.open || state.stage !== 'bidding' || !state.currentRound || !state.currentRound.currentBid) {
    return state;
  }
  const round = state.currentRound;
  const activeId = currentTurnPlayerId(state);
  if (activeId !== challengerId) return state;

  const bid = round.currentBid;
  if (!bid || bid.playerId === challengerId) return state;

  const { faceExactCount, jokerCount, totalMatching } = countMatchingDiceWithJokers(round.diceByPlayer, bid.face);
  const truthful = totalMatching >= bid.quantity;
  const winnerId = truthful ? bid.playerId : challengerId;
  const loserId = truthful ? challengerId : bid.playerId;

  // Ordem dramática de revelação dos dados:
  // 1º: Quem gritou MENTIROSO (challengerId)
  // Meio: Demais jogadores no sentido horário da mesa (pulando o acusado!)
  // ÚLTIMO (clímax máximo!): Quem foi ACUSADO (bid.playerId)!
  const n = state.players.length;
  const challengerIdx = Math.max(0, state.players.findIndex((p) => p.id === challengerId));
  const revealOrder: string[] = [challengerId];
  for (let step = 1; step < n; step++) {
    const pid = state.players[(challengerIdx + step) % n].id;
    if (pid !== bid.playerId && pid !== challengerId) {
      revealOrder.push(pid);
    }
  }
  if (bid.playerId !== challengerId) {
    revealOrder.push(bid.playerId);
  }

  const hpLost = TFT_LIARS_LOSE_HP;
  const goldLost = TFT_LIARS_LOSE_GOLD;
  const prize = round.finalPrize;
  const timings = revealTimingsForPlayers(n);

  const reveal: LiarsRevealResult = {
    bid,
    challengerId,
    revealOrder,
    faceExactCount,
    jokerCount,
    totalMatching,
    truthful,
    winnerId,
    loserId,
    hpLost,
    goldWon: TFT_LIARS_WIN_GOLD,
    goldLost,
    prizeAwarded: prize,
  };

  const players = state.players.map((p) => {
    if (p.id === winnerId) {
      const extraList = Array.from({ length: prize.extraCopies }, () => ({ ...prize.char }));
      return {
        ...p,
        gold: p.gold + TFT_LIARS_WIN_GOLD,
        wonPrizes: [...p.wonPrizes, prize],
        team: [...p.team, { char: { ...prize.char }, stars: prize.stars, fromPrize: true }],
        benchCopies: [...p.benchCopies, ...extraList],
      };
    }
    if (p.id === loserId) {
      return {
        ...p,
        hp: Math.max(20, p.hp - hpLost),
        gold: Math.max(0, p.gold - goldLost),
        roulettePulls: p.roulettePulls + 1,
      };
    }
    return p;
  });

  return {
    ...state,
    stage: 'reveal',
    players,
    currentRound: {
      ...round,
      reveal,
    },
    stageStartedAt: now,
    stageDeadline: now + timings.totalMs,
    nextBotAt: null,
  };
}

export function decideLiarsBotTurn(
  state: TftLiarsDraftState,
  botId: string,
): { action: 'liar' } | { action: 'bid'; quantity: number; face: 2 | 3 | 4 | 5 | 6 } {
  const round = state.currentRound!;
  const myDice = round.diceByPlayer[botId] ?? [];
  const totalDice = maxDiceOnTable(state);
  const unknownDice = Math.max(0, totalDice - myDice.length);
  const rng = mulberry32(hashSeed(`liars-bot:${state.seed}:${state.roundIndex}:${botId}:${round.bidHistory.length}`));

  const myJokers = myDice.filter((d) => d === 1).length;
  const countMy = (face: 2 | 3 | 4 | 5 | 6) => myJokers + myDice.filter((d) => d === face).length;

  const prev = round.currentBid;
  if (prev) {
    const expectedForPrev = countMy(prev.face) + unknownDice / 3;
    const prizeBonus = (round.finalPrize.stars > 0 ? 0.45 : 0) + (tierOf(round.finalPrize.char.ovr) === 'lendario' ? 0.4 : 0);
    const tolerance = 0.55 + rng() * 1.25 + prizeBonus;
    const nextMin = minNextLiarsBid(prev, totalDice);

    if (!nextMin || prev.quantity > expectedForPrev + tolerance) {
      return { action: 'liar' };
    }
  }

  const faces: Array<2 | 3 | 4 | 5 | 6> = [2, 3, 4, 5, 6];
  const rankedFaces = faces
    .map((f) => ({ f, score: countMy(f) + rng() * 0.85 }))
    .sort((a, b) => b.score - a.score);
  const chosenFace = rng() < 0.24 ? faces[Math.floor(rng() * faces.length)] : rankedFaces[0].f;

  if (!prev) {
    const baseExpected = Math.max(1, Math.round((countMy(chosenFace) + unknownDice / 3) * (0.45 + rng() * 0.25)));
    const openQty = Math.max(1, Math.min(Math.ceil(totalDice * 0.35), baseExpected));
    return { action: 'bid', quantity: openQty, face: chosenFace };
  }

  if (chosenFace > prev.face && rng() < 0.68) {
    return { action: 'bid', quantity: prev.quantity, face: chosenFace };
  }
  const nextQty = Math.min(totalDice, prev.quantity + (rng() < 0.14 && prev.quantity + 2 <= Math.ceil(totalDice * 0.45) ? 2 : 1));
  if (isValidLiarsBid(prev, nextQty, chosenFace, totalDice)) {
    return { action: 'bid', quantity: nextQty, face: chosenFace };
  }
  const fallback = minNextLiarsBid(prev, totalDice);
  return fallback ? { action: 'bid', ...fallback } : { action: 'liar' };
}

export function finalizeLiarsDraft(state: TftLiarsDraftState, pool: readonly Character[]): TftLiarsDraftState {
  if (state.done && state.matchRoster.length > 0) return state;

  const mandatoryChars = state.players.flatMap((p) => p.team.map((u) => u.char));
  const matchRoster = buildVariedMatchRoster(pool, state.seed, state.players.length, mandatoryChars);
  const rng = mulberry32(hashSeed(`liars-fill:${state.seed}:${state.players.length}`));

  const lowAndMid = shuffle(
    matchRoster.filter((c) => tierOf(c.ovr) === 'tirica' || tierOf(c.ovr) === 'comum'),
    rng,
  );
  const rares = shuffle(
    matchRoster.filter((c) => tierOf(c.ovr) === 'raro'),
    rng,
  );

  const alreadyAssigned = new Set<string>(mandatoryChars.map((c) => c.id));
  const uniqueDeck = [
    ...lowAndMid.filter((c) => !alreadyAssigned.has(c.id)),
    ...lowAndMid.filter((c) => alreadyAssigned.has(c.id)),
  ];
  let cursor = 0;

  const filledPlayers = state.players.map((p) => {
    const team = [...p.team];
    const myIds = new Set(team.map((u) => u.char.id));
    while (team.length < TFT_DRAFT_TEAM_SIZE) {
      let picked: Character | undefined;
      if (rares.length > 0 && rng() < 0.12) {
        picked = rares.find((r) => !myIds.has(r.id)) ?? rares[Math.floor(rng() * rares.length)];
      }
      if (!picked) {
        for (let tries = 0; tries < uniqueDeck.length; tries++) {
          const cand = uniqueDeck[(cursor + tries) % uniqueDeck.length];
          if (!myIds.has(cand.id)) {
            picked = cand;
            cursor = (cursor + tries + 1) % Math.max(1, uniqueDeck.length);
            break;
          }
        }
      }
      if (!picked) {
        picked = matchRoster[Math.floor(rng() * matchRoster.length)] ?? pool[0];
      }
      myIds.add(picked.id);
      team.push({ char: { ...picked }, stars: 0 });
    }
    return { ...p, team };
  });

  return {
    ...state,
    stage: 'done',
    players: filledPlayers,
    currentRound: null,
    tutorial: { open: false, openedByName: '', readyIds: [], pausedRemainingMs: 0 },
    stageDeadline: null,
    nextBotAt: null,
    matchRoster,
    done: true,
  };
}

/** Avança o relógio das etapas: roulette -> card_intro -> dice_roll -> slots -> bidding -> reveal -> rodada 2 / fim! */
export function stepLiarsDraft(
  initial: TftLiarsDraftState,
  pool: readonly Character[],
  now: number,
): { state: TftLiarsDraftState; changed: boolean } {
  let s = initial;
  if (s.done || s.tutorial.open) return { state: s, changed: false };

  if (s.stage === 'roulette' && s.stageDeadline !== null && now >= s.stageDeadline) {
    s = {
      ...s,
      stage: 'card_intro',
      stageStartedAt: now,
      stageDeadline: now + cardIntroDurationForRound(s.roundIndex),
      nextBotAt: null,
    };
    return { state: s, changed: true };
  }

  if (s.stage === 'card_intro' && s.stageDeadline !== null && now >= s.stageDeadline) {
    s = {
      ...s,
      stage: 'dice_roll',
      stageStartedAt: now,
      stageDeadline: now + diceRollDurationForRound(s.roundIndex),
      nextBotAt: null,
    };
    return { state: s, changed: true };
  }

  if (s.stage === 'dice_roll' && s.stageDeadline !== null && now >= s.stageDeadline) {
    s = {
      ...s,
      stage: 'slots',
      stageStartedAt: now,
      stageDeadline: now + slotsDurationForRound(s.roundIndex),
      nextBotAt: null,
    };
    return { state: s, changed: true };
  }

  if (s.stage === 'slots' && s.stageDeadline !== null && now >= s.stageDeadline) {
    return { state: enterBiddingStage(s, now), changed: true };
  }

  if (s.stage === 'bidding' && s.currentRound) {
    const activeId = currentTurnPlayerId(s);
    const activePlayer = s.players.find((p) => p.id === activeId);

    if (activePlayer?.bot && s.nextBotAt !== null && now >= s.nextBotAt) {
      const dec = decideLiarsBotTurn(s, activePlayer.id);
      if (dec.action === 'liar' && s.currentRound.currentBid) {
        return { state: callLiarsBluff(s, activePlayer.id, now), changed: true };
      }
      if (dec.action === 'bid') {
        return { state: placeLiarsBid(s, activePlayer.id, dec.quantity, dec.face, now), changed: true };
      }
    }

    if (activePlayer && s.stageDeadline !== null && now >= s.stageDeadline) {
      const dec = decideLiarsBotTurn(s, activePlayer.id);
      if (dec.action === 'liar' && s.currentRound.currentBid) {
        return { state: callLiarsBluff(s, activePlayer.id, now), changed: true };
      }
      if (dec.action === 'bid') {
        return { state: placeLiarsBid(s, activePlayer.id, dec.quantity, dec.face, now), changed: true };
      }
    }
  }

  if (s.stage === 'reveal' && s.stageDeadline !== null && now >= s.stageDeadline) {
    const nextRoundIndex = s.roundIndex + 1;
    if (nextRoundIndex < s.totalRounds) {
      const excluded = new Set<string>(s.players.flatMap((p) => p.wonPrizes.map((w) => w.baseChar.id)));
      if (s.currentRound) excluded.add(s.currentRound.baseChar.id);

      const prevLoserId = s.currentRound?.reveal?.loserId;
      const loserIdx = prevLoserId ? s.players.findIndex((p) => p.id === prevLoserId) : -1;
      const starterIndex = loserIdx >= 0 ? loserIdx : (nextRoundIndex * 2) % Math.max(1, s.players.length);

      const resetPlayers = s.players.map((p) => ({
        ...p,
        lastBid: null,
        look: 0,
        moveY: 0,
        eyeX: 0,
        eyeY: 0,
        careta: 'normal' as CaretaId,
      }));
      const nextRound = buildRoundState(nextRoundIndex, resetPlayers, pool, s.seed, excluded, starterIndex);
      return {
        state: {
          ...s,
          stage: 'roulette',
          roundIndex: nextRoundIndex,
          players: resetPlayers,
          currentRound: nextRound,
          stageStartedAt: now,
          stageDeadline: now + rouletteSpinTimingsForRound(nextRoundIndex).totalStageMs,
          nextBotAt: null,
        },
        changed: true,
      };
    }

    return { state: finalizeLiarsDraft(s, pool), changed: true };
  }

  return { state: s, changed: false };
}

export function autoCompleteLiarsDraft(initial: TftLiarsDraftState, pool: readonly Character[]): TftLiarsDraftState {
  let s: TftLiarsDraftState = {
    ...initial,
    tutorial: { open: false, openedByName: '', readyIds: [], pausedRemainingMs: 0 },
    stageDeadline: initial.stageDeadline ?? initial.stageStartedAt + 1000,
  };
  const humanIds = new Set(s.players.filter((p) => !p.bot).map((p) => p.id));
  s = { ...s, players: s.players.map((p) => ({ ...p, bot: true })) };

  let fakeNow = s.stageStartedAt;
  let guard = 0;
  while (!s.done && guard < 500) {
    guard++;
    const nextWake =
      s.stage === 'bidding' && s.nextBotAt !== null
        ? Math.min(s.nextBotAt, s.stageDeadline ?? s.nextBotAt)
        : (s.stageDeadline ?? fakeNow + 1000);
    fakeNow = Math.max(fakeNow + 50, nextWake);
    const res = stepLiarsDraft(s, pool, fakeNow);
    s = res.state;
    if (!res.changed && !s.done) {
      s = finalizeLiarsDraft(s, pool);
      break;
    }
  }

  if (!s.done) s = finalizeLiarsDraft(s, pool);
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, bot: !humanIds.has(p.id) })),
  };
}

export function toPublicLiarsDraftView(state: TftLiarsDraftState, viewerId: string): TftLiarsDraftPublicView {
  const r = state.currentRound;
  // Não dá spoiler dos dados durante 'roulette' ou 'card_intro'! Só mostra a partir de 'dice_roll'!
  const canSeeMyDice =
    state.stage === 'dice_roll' ||
    state.stage === 'slots' ||
    state.stage === 'bidding' ||
    state.stage === 'reveal';

  return {
    stage: state.stage,
    roundIndex: state.roundIndex,
    totalRounds: state.totalRounds,
    players: state.players,
    round: r
      ? {
          roundIndex: r.roundIndex,
          rouletteStrip: r.rouletteStrip,
          baseChar: r.baseChar,
          reels: r.reels,
          steps: r.steps,
          finalPrize: r.finalPrize,
          leverPulled: r.leverPulled,
          meDice: canSeeMyDice ? (r.diceByPlayer[viewerId] ?? []) : [],
          allDice: state.stage === 'reveal' ? r.diceByPlayer : null,
          turnPlayerId: currentTurnPlayerId(state),
          currentBid: r.currentBid,
          bidHistory: r.bidHistory,
          reveal: r.reveal,
        }
      : null,
    tutorial: {
      open: state.tutorial.open,
      openedByName: state.tutorial.openedByName,
      readyIds: state.tutorial.readyIds,
    },
    stageStartedAt: state.stageStartedAt,
    stageDeadline: state.stageDeadline,
    done: state.done,
  };
}
