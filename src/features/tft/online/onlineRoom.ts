// Motor de Partida Online Multiplayer do T-Fight TFT 3D (JSON-serializável para Node & Cloudflare Durable Objects).
// Controla: Leilão Inicial sincronizado -> Preparação com Timer (50s/60s) -> Combate 3D determinístico por seed ->
// 👻 Fantasma automático em número ímpar -> Escolhas de Super Poder ★★★ -> Scouting ao vivo -> Campeão!

import type { Character } from '../../../core/characters';
import type { Tier } from '../../../core/classes';
import {
  autoCompleteTftAuction,
  canBid,
  createTftAuction,
  isLotSettled,
  passLot,
  placeBid,
  remainingRarityCounts,
  resolveCurrentLot,
  stepBotDecision,
  TFT_AUCTION_TEAM_SIZE,
  type TftAuctionHistoryItem,
  type TftAuctionLot,
  type TftAuctionPlayer,
  type TftAuctionState,
} from '../economy/auction';
import { placeCharsForSide } from '../economy/bots';
import {
  addXp,
  computePlayerDamage,
  computeRoundIncome,
  countCopiesInPlay,
  firstFreePlayerHex,
  resolveAutoMerges,
  rollShop,
  runBotPrepTurn,
  sellValueOf,
  TFT_BENCH_SLOTS,
  TFT_MAX_LEVEL,
  TFT_PASSIVE_XP,
  TFT_POST_AUCTION_BONUS,
  TFT_REROLL_COST,
  TFT_XP_COST,
  TFT_XP_GAIN,
  updateStreak,
  wouldMergeOnBuy,
  type BotMatchPlayer,
  type IncomeBreakdown,
  type ShopSlot,
} from '../economy/economy';
import { createBattleState, stepBattle, type BenchPiece, type PlacedPiece, type TeamSide } from '../battle/engine';
import { HEX_COLS, HEX_ROWS, isPlayerHex, sameHex, type HexCoord } from '../battle/hex';
import { pairRoundMatchups, type RoundPairing } from '../battle/matchmaking';
import { rollAwakeningChoices, SUPER_POWERS, type MatchPowerMap, type PowerId } from '../battle/powers';

export type TftOnlineSubfase = 'leilao' | 'prep' | 'combat' | 'fim';

export interface TftPendingAwakening {
  char: Character;
  options: PowerId[];
}

export interface TftRoundOutcome {
  won: boolean;
  dmg: number;
  oppName: string;
  againstGhost: boolean;
  income: IncomeBreakdown;
}

export interface TftOnlinePlayer {
  id: string;
  nome: string;
  bot: boolean;
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number;
  eliminated: boolean;
  eliminatedOrder: number;
  ready: boolean;
  board: PlacedPiece[];
  bench: BenchPiece[];
  shop: ShopSlot[];
  shopLocked: boolean;
  powers: MatchPowerMap;
  pendingAwakenings: TftPendingAwakening[];
  lastResult: TftRoundOutcome | null;
}

export interface TftOnlineCombatMatch {
  id: string;
  aId: string;
  bId: string;
  bIsGhost: boolean;
  seed: number;
  /** Tabuleiro do jogador A no lado de baixo (linhas 3..5). */
  boardA: PlacedPiece[];
  /** Tabuleiro do jogador B espelhado no lado de cima (linhas 0..2). */
  boardB: PlacedPiece[];
  powersA: MatchPowerMap;
  powersB: MatchPowerMap;
  winnerSide: TeamSide;
  survivors: number;
  dmg: number;
  durationSec: number;
}

export interface TftOnlineState {
  subfase: TftOnlineSubfase;
  round: number;
  startHp: number;
  prepSec: number;
  lotMs: number;
  seed: number;
  matchRoster: Character[];
  auction: TftAuctionState | null;
  auctionLotDeadline: number | null;
  auctionNextBotAt: number | null;
  players: TftOnlinePlayer[];
  pairings: RoundPairing[];
  combats: TftOnlineCombatMatch[];
  phaseStartedAt: number;
  phaseDeadline: number | null;
  elimCounter: number;
  championId: string | null;
}

export interface TftOnlineAuctionView {
  players: TftAuctionPlayer[];
  lot: TftAuctionLot | null;
  done: boolean;
  history: TftAuctionHistoryItem[];
  totalDeck: number;
  remainingRarities: Record<Tier, number>;
  lotDeadline: number | null;
  lotMs: number;
}

export interface TftOnlinePublicPlayer {
  id: string;
  nome: string;
  bot: boolean;
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number;
  eliminated: boolean;
  eliminatedOrder: number;
  ready: boolean;
  board: PlacedPiece[];
  bench: BenchPiece[];
  powers: MatchPowerMap;
  lastResult: TftRoundOutcome | null;
}

export interface TftOnlineView {
  subfase: TftOnlineSubfase;
  round: number;
  startHp: number;
  prepSec: number;
  matchRoster: Character[];
  auction: TftOnlineAuctionView | null;
  players: TftOnlinePublicPlayer[];
  /** Loja e escolhas ★★★ privadas apenas do jogador conectado. */
  meShop: ShopSlot[];
  meShopLocked: boolean;
  mePendingAwakenings: TftPendingAwakening[];
  pairings: RoundPairing[];
  combats: TftOnlineCombatMatch[];
  phaseStartedAt: number;
  phaseDeadline: number | null;
  championId: string | null;
}

const BID_RESET_MS = 3800;

/** Espelha um tabuleiro de lado 0 (linhas 3..5) para lado 1 (linhas 0..2) ou vice-versa. */
export function mirrorBoardPieces(pieces: ReadonlyArray<PlacedPiece>, uidPrefix = ''): PlacedPiece[] {
  return pieces.map((p) => ({
    ...p,
    uid: uidPrefix ? `${uidPrefix}${p.uid}` : p.uid,
    hex: {
      col: HEX_COLS - 1 - p.hex.col,
      row: HEX_ROWS - 1 - p.hex.row,
    },
  }));
}

function liveInPlayFor(players: ReadonlyArray<TftOnlinePlayer>): Map<string, number> {
  const rosters: Array<ReadonlyArray<{ char: Character; stars: 0 | 1 | 2 | 3; progress?: number }>> = [];
  for (const p of players) {
    if (!p.eliminated) rosters.push(p.board, p.bench);
  }
  return countCopiesInPlay(rosters);
}

function unmaxedIdsFor(p: TftOnlinePlayer): Set<string> {
  return new Set([...p.board, ...p.bench].filter((x) => x.stars < 3).map((x) => x.char.id));
}

export function createTftOnlineState(opts: {
  entrants: Array<{ id: string; nome: string; bot: boolean }>;
  pool: readonly Character[];
  seed: number;
  now: number;
  lotMs: number;
  prepSec: number;
  startHp: number;
  skipAuction: boolean;
}): TftOnlineState {
  const auction = createTftAuction(opts.entrants, opts.pool, opts.seed);
  const state: TftOnlineState = {
    subfase: 'leilao',
    round: 1,
    startHp: opts.startHp,
    prepSec: opts.prepSec,
    lotMs: opts.lotMs,
    seed: opts.seed,
    matchRoster: auction.matchRoster,
    auction,
    auctionLotDeadline: opts.now + opts.lotMs,
    auctionNextBotAt: opts.now + 750,
    players: [],
    pairings: [],
    combats: [],
    phaseStartedAt: opts.now,
    phaseDeadline: null,
    elimCounter: 0,
    championId: null,
  };

  if (opts.skipAuction) {
    state.auction = autoCompleteTftAuction(auction, opts.pool);
    finishAuctionAndStartPrep(state, opts.now);
  }

  return state;
}

function finishAuctionAndStartPrep(s: TftOnlineState, now: number) {
  const auc = s.auction;
  if (!auc) return;

  s.players = auc.players.map((ap, i) => ({
    id: ap.id,
    nome: ap.nome,
    bot: ap.bot,
    hp: s.startHp,
    gold: ap.gold + TFT_POST_AUCTION_BONUS,
    level: 3,
    xp: 0,
    streak: 0,
    eliminated: false,
    eliminatedOrder: 0,
    ready: false,
    board: placeCharsForSide(ap.team, 0, `${ap.id}-`, 3, i + 1),
    bench: [],
    shop: [],
    shopLocked: false,
    powers: {},
    pendingAwakenings: [],
    lastResult: null,
  }));

  const inPlay = liveInPlayFor(s.players);
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i];
    p.shop = rollShop(s.matchRoster, p.level, s.seed + 101 + i * 19, 1, inPlay, unmaxedIdsFor(p));
  }

  s.pairings = pairRoundMatchups(
    s.players.map((p) => p.id),
    s.seed + 77,
  );
  s.subfase = 'prep';
  s.round = 1;
  s.auctionLotDeadline = null;
  s.auctionNextBotAt = null;
  s.phaseStartedAt = now;
  s.phaseDeadline = now + s.prepSec * 1000;
}

export function tftNextWakeAt(s: TftOnlineState): number | null {
  if (s.subfase === 'leilao') {
    const ts: number[] = [];
    if (s.auctionLotDeadline !== null) ts.push(s.auctionLotDeadline);
    if (s.auctionNextBotAt !== null) ts.push(s.auctionNextBotAt);
    return ts.length ? Math.min(...ts) : null;
  }
  if (s.subfase === 'prep' || s.subfase === 'combat') {
    return s.phaseDeadline;
  }
  return null;
}

function allHumansDoneWithLot(auc: TftAuctionState): boolean {
  if (!auc.lot) return true;
  const humans = auc.players.filter((p) => !p.bot);
  return humans.every(
    (h) => h.team.length >= TFT_AUCTION_TEAM_SIZE || auc.lot!.passed.includes(h.id),
  );
}

/** Avança o relógio do estado TFT online. Retorna true se houve mudança de estado. */
export function stepTftOnline(s: TftOnlineState, now: number, pool: readonly Character[]): boolean {
  if (s.subfase === 'leilao' && s.auction) {
    let changed = false;
    const auc = s.auction;
    if (auc.done) {
      finishAuctionAndStartPrep(s, now);
      return true;
    }

    const fast = allHumansDoneWithLot(auc);

    if (s.auctionNextBotAt !== null && now >= s.auctionNextBotAt) {
      const res = stepBotDecision(auc);
      s.auction = res.state;
      changed = true;
      if (res.action === 'bid') {
        const boost = fast ? 900 : BID_RESET_MS;
        s.auctionLotDeadline = Math.max(s.auctionLotDeadline ?? now, now + boost);
      }
      s.auctionNextBotAt = now + (fast ? 180 : 720);
    }

    if (s.auction && !s.auction.done) {
      const settled = isLotSettled(s.auction);
      if (settled || (s.auctionLotDeadline !== null && now >= s.auctionLotDeadline)) {
        s.auction = resolveCurrentLot(s.auction, pool);
        changed = true;
        if (s.auction.done) {
          finishAuctionAndStartPrep(s, now);
        } else {
          const nextFast = allHumansDoneWithLot(s.auction);
          s.auctionLotDeadline = now + (nextFast ? 1200 : s.lotMs);
          s.auctionNextBotAt = now + (nextFast ? 180 : 700);
        }
      }
    }
    return changed;
  }

  if (s.subfase === 'prep' && s.phaseDeadline !== null && now >= s.phaseDeadline) {
    startTftCombatRound(s, now);
    return true;
  }

  if (s.subfase === 'combat' && s.phaseDeadline !== null && now >= s.phaseDeadline) {
    finishCombatAndStartNextPrep(s, now);
    return true;
  }

  return false;
}

function startTftCombatRound(s: TftOnlineState, now: number) {
  // 1. Auto-escolhe Super Poder ★★★ pra quem não escolheu a tempo
  for (const p of s.players) {
    if (p.eliminated) continue;
    for (const q of p.pendingAwakenings) {
      if (!p.powers[q.char.id] && q.options.length > 0) {
        p.powers[q.char.id] = q.options[0];
      }
    }
    p.pendingAwakenings = [];
    p.ready = false;
  }

  // 2. Bots fazem turno de preparação (compram XP, rolam loja, fundem, escolhem ★★★)
  const inPlay = liveInPlayFor(s.players);
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i];
    if (!p.bot || p.eliminated) continue;
    const asBot: BotMatchPlayer = {
      id: p.id,
      nome: p.nome,
      hp: p.hp,
      gold: p.gold,
      level: p.level,
      xp: p.xp,
      streak: p.streak,
      eliminated: p.eliminated,
      eliminatedOrder: p.eliminatedOrder,
      board: mirrorBoardPieces(p.board),
      bench: p.bench,
      powers: p.powers,
    };
    const nextBot = runBotPrepTurn(asBot, inPlay, s.matchRoster, s.round, s.seed + s.round * 37 + i * 13);
    p.gold = nextBot.gold;
    p.level = nextBot.level;
    p.xp = nextBot.xp;
    p.board = mirrorBoardPieces(nextBot.board);
    p.bench = nextBot.bench;
    p.powers = nextBot.powers ?? p.powers;
  }

  // 3. Simula deterministicamente todos os confrontos da rodada
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const combats: TftOnlineCombatMatch[] = [];
  let maxDuration = 6;

  for (let i = 0; i < s.pairings.length; i++) {
    const pair = s.pairings[i];
    const pA = byId.get(pair.a);
    const pB = byId.get(pair.b);
    if (!pA || !pB) continue;

    const boardA = pA.board.map((x) => ({ ...x, hex: { ...x.hex } }));
    const boardB = mirrorBoardPieces(pB.board, 'opp-');
    const matchSeed = s.seed + s.round * 1009 + i * 97;

    const sim = createBattleState(boardA, boardB, matchSeed, pA.powers, pB.powers);
    for (let step = 0; step < 10800 && !sim.finished; step++) {
      stepBattle(sim, 1 / 60);
    }

    const winnerSide: TeamSide = sim.winner ?? 0;
    const survivors = sim.units.filter((u) => u.alive && u.team === winnerSide).length;
    const dmg = computePlayerDamage(s.round, survivors);
    // Aguarda 100% de todas as lutas terminarem em nocaute real!
    const durationSec = Math.max(2, sim.elapsed);
    if (durationSec > maxDuration) maxDuration = durationSec;

    combats.push({
      id: `r${s.round}-${i}`,
      aId: pA.id,
      bId: pB.id,
      bIsGhost: pair.bIsGhost,
      seed: matchSeed,
      boardA,
      boardB,
      powersA: { ...pA.powers },
      powersB: { ...pB.powers },
      winnerSide,
      survivors,
      dmg,
      durationSec,
    });
  }

  s.combats = combats;
  s.subfase = 'combat';
  s.phaseStartedAt = now;
  // Tempo de combate = luta mais longa + 4s para mostrar o banner de resultado com folga antes da próxima preparação
  s.phaseDeadline = now + Math.ceil(maxDuration + 4) * 1000;
}

function finishCombatAndStartNextPrep(s: TftOnlineState, now: number) {
  const byId = new Map(s.players.map((p) => [p.id, p]));

  // 1. Aplica dano, streaks, renda da rodada e eliminações
  for (const c of s.combats) {
    const pA = byId.get(c.aId);
    const pB = byId.get(c.bId);
    if (!pA || !pB) continue;

    const aWon = c.winnerSide === 0;
    const nextStreakA = updateStreak(pA.streak, aWon);
    const incomeA = computeRoundIncome(s.round, pA.gold, aWon, nextStreakA);
    pA.streak = nextStreakA;
    pA.gold += incomeA.total;
    if (!aWon) pA.hp = Math.max(0, pA.hp - c.dmg);
    pA.lastResult = {
      won: aWon,
      dmg: c.dmg,
      oppName: pB.nome,
      againstGhost: c.bIsGhost,
      income: incomeA,
    };
    if (pA.hp <= 0 && !pA.eliminated) {
      pA.eliminated = true;
      pA.eliminatedOrder = ++s.elimCounter;
    }

    // Dono do 👻 Fantasma nunca perde HP pela luta do clone!
    if (!c.bIsGhost) {
      const bWon = !aWon;
      const nextStreakB = updateStreak(pB.streak, bWon);
      const incomeB = computeRoundIncome(s.round, pB.gold, bWon, nextStreakB);
      pB.streak = nextStreakB;
      pB.gold += incomeB.total;
      if (!bWon) pB.hp = Math.max(0, pB.hp - c.dmg);
      pB.lastResult = {
        won: bWon,
        dmg: c.dmg,
        oppName: pA.nome,
        againstGhost: false,
        income: incomeB,
      };
      if (pB.hp <= 0 && !pB.eliminated) {
        pB.eliminated = true;
        pB.eliminatedOrder = ++s.elimCounter;
      }
    }
  }

  const alive = s.players.filter((p) => !p.eliminated);
  if (alive.length <= 1) {
    s.subfase = 'fim';
    s.championId = alive[0]?.id ?? s.players.slice().sort((a, b) => b.eliminatedOrder - a.eliminatedOrder)[0]?.id ?? null;
    s.phaseStartedAt = now;
    s.phaseDeadline = null;
    return;
  }

  // 2. Avança rodada: +XP passivo, fusões pendentes, nova loja e novos confrontos
  const nextRound = s.round + 1;
  s.round = nextRound;

  const inPlay = liveInPlayFor(s.players);
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i];
    if (p.eliminated) continue;
    const xpRes = addXp(p.level, p.xp, TFT_PASSIVE_XP);
    p.level = xpRes.level;
    p.xp = xpRes.xp;
    p.ready = false;

    const merged = resolveAutoMerges(p.board, p.bench);
    p.board = merged.board;
    p.bench = merged.bench;
    queueAwakeningsIfNeeded(p, merged.merged);

    if (!p.shopLocked) {
      p.shop = rollShop(s.matchRoster, p.level, s.seed + nextRound * 313 + i * 29, nextRound, inPlay, unmaxedIdsFor(p));
    }
  }

  const lastOpp = new Map<string, string>();
  for (const pair of s.pairings) {
    lastOpp.set(pair.a, pair.b);
    if (!pair.bIsGhost) lastOpp.set(pair.b, pair.a);
  }
  s.pairings = pairRoundMatchups(
    alive.map((p) => p.id),
    s.seed + nextRound * 97,
    lastOpp,
  );
  s.combats = [];
  s.subfase = 'prep';
  s.phaseStartedAt = now;
  s.phaseDeadline = now + s.prepSec * 1000;
}

function queueAwakeningsIfNeeded(p: TftOnlinePlayer, merged: Array<{ char: Character; newStars: 0 | 1 | 2 | 3 }>) {
  for (const ev of merged) {
    if (ev.newStars === 3 && !p.powers[ev.char.id] && !p.pendingAwakenings.some((q) => q.char.id === ev.char.id)) {
      const options = rollAwakeningChoices(ev.char.classe, Object.values(p.powers), Math.random, 3);
      p.pendingAwakenings.push({ char: ev.char, options });
    }
  }
}

export type TftOnlineCommand =
  | { t: 'tftLance'; valor: number }
  | { t: 'tftPassar' }
  | { t: 'tftPularLeilao' }
  | { t: 'tftComprar'; slotIdx: number }
  | { t: 'tftReroll' }
  | { t: 'tftComprarXp' }
  | { t: 'tftTravarLoja' }
  | { t: 'tftMoverPeca'; uid: string; toHex: HexCoord }
  | { t: 'tftColocarBanco'; uid: string; targetHex?: HexCoord }
  | { t: 'tftRecolherPeca'; uid: string }
  | { t: 'tftVender'; uid: string; onBoard: boolean }
  | { t: 'tftEscolherPoder'; charId: string; powerId: PowerId }
  | { t: 'tftPronto'; pronto: boolean };

export function runTftOnlineCommand(
  s: TftOnlineState,
  playerId: string,
  isHost: boolean,
  cmd: TftOnlineCommand,
  now: number,
  pool: readonly Character[],
): { ok: true } | { ok: false; erro: string } {
  const fail = (erro: string) => ({ ok: false as const, erro });

  // ---- LEILÃO INICIAL ----
  if (cmd.t === 'tftLance' || cmd.t === 'tftPassar' || cmd.t === 'tftPularLeilao') {
    if (s.subfase !== 'leilao' || !s.auction) return fail('O leilão inicial já terminou.');
    if (cmd.t === 'tftPularLeilao') {
      if (!isHost) return fail('Só o host pode pular o leilão.');
      s.auction = autoCompleteTftAuction(s.auction, pool);
      finishAuctionAndStartPrep(s, now);
      return { ok: true };
    }
    if (cmd.t === 'tftLance') {
      if (!canBid(s.auction, playerId, cmd.valor)) return fail('Lance inválido neste lote.');
      s.auction = placeBid(s.auction, playerId, cmd.valor);
      s.auctionLotDeadline = now + BID_RESET_MS;
      return { ok: true };
    }
    s.auction = passLot(s.auction, playerId);
    if (isLotSettled(s.auction)) {
      s.auction = resolveCurrentLot(s.auction, pool);
      if (s.auction.done) finishAuctionAndStartPrep(s, now);
      else {
        const nextFast = allHumansDoneWithLot(s.auction);
        s.auctionLotDeadline = now + (nextFast ? 1200 : s.lotMs);
        s.auctionNextBotAt = now + (nextFast ? 180 : 700);
      }
    }
    return { ok: true };
  }

  // ---- COMANDOS DA ARENA TFT ----
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return fail('Você está assistindo como espectador.');
  if (p.eliminated) return fail('Você já foi eliminado desta partida.');
  if (s.subfase === 'fim') return fail('A partida já terminou.');

  switch (cmd.t) {
    case 'tftComprar': {
      const slot = p.shop[cmd.slotIdx];
      if (!slot || slot.bought) return fail('Carta indisponível.');
      if (p.gold < slot.cost) return fail('Ouro insuficiente.');
      const inPrep = s.subfase === 'prep';
      const canMergeNow = inPrep
        ? wouldMergeOnBuy(p.board, p.bench, slot.char.id)
        : !p.board.some((x) => x.char.id === slot.char.id) && wouldMergeOnBuy([], p.bench, slot.char.id);
      if (p.bench.length >= TFT_BENCH_SLOTS && !canMergeNow) return fail('Banco lotado.');

      p.gold -= slot.cost;
      p.shop[cmd.slotIdx] = { ...slot, bought: true };
      const newPiece: BenchPiece = {
        uid: `${p.id}-${slot.char.id}-${now}-${Math.floor(Math.random() * 9999)}`,
        char: slot.char,
        stars: 0,
        progress: 0,
      };
      if (inPrep) {
        const next = resolveAutoMerges(p.board, [...p.bench, newPiece]);
        p.board = next.board;
        p.bench = next.bench;
        queueAwakeningsIfNeeded(p, next.merged);
      } else if (p.board.some((x) => x.char.id === slot.char.id)) {
        p.bench.push(newPiece);
      } else {
        const next = resolveAutoMerges([], [...p.bench, newPiece]);
        p.bench = next.bench;
        queueAwakeningsIfNeeded(p, next.merged);
      }
      return { ok: true };
    }

    case 'tftReroll': {
      if (p.gold < TFT_REROLL_COST) return fail('Ouro insuficiente.');
      p.gold -= TFT_REROLL_COST;
      p.shopLocked = false;
      p.shop = rollShop(s.matchRoster, p.level, now + p.gold * 17, s.round, liveInPlayFor(s.players), unmaxedIdsFor(p));
      return { ok: true };
    }

    case 'tftComprarXp': {
      if (p.level >= TFT_MAX_LEVEL) return fail('Nível máximo atingido.');
      if (p.gold < TFT_XP_COST) return fail('Ouro insuficiente.');
      p.gold -= TFT_XP_COST;
      const res = addXp(p.level, p.xp, TFT_XP_GAIN);
      p.level = res.level;
      p.xp = res.xp;
      return { ok: true };
    }

    case 'tftTravarLoja': {
      p.shopLocked = !p.shopLocked;
      return { ok: true };
    }

    case 'tftEscolherPoder': {
      const pending = p.pendingAwakenings.find((q) => q.char.id === cmd.charId);
      if (!pending || !pending.options.includes(cmd.powerId) || !SUPER_POWERS[cmd.powerId]) {
        return fail('Opção de Super Poder inválida.');
      }
      p.powers[cmd.charId] = cmd.powerId;
      p.pendingAwakenings = p.pendingAwakenings.filter((q) => q.char.id !== cmd.charId);
      return { ok: true };
    }

    case 'tftMoverPeca': {
      if (s.subfase !== 'prep') return fail('Só dá para reposicionar na preparação.');
      if (!isPlayerHex(cmd.toHex)) return fail('Casa inválida.');
      const moving = p.board.find((x) => x.uid === cmd.uid);
      if (!moving) return fail('Peça não encontrada no campo.');
      if (sameHex(moving.hex, cmd.toHex)) return { ok: true };
      const occupant = p.board.find((x) => sameHex(x.hex, cmd.toHex));
      const oldHex = { ...moving.hex };
      moving.hex = { ...cmd.toHex };
      if (occupant) occupant.hex = oldHex;
      return { ok: true };
    }

    case 'tftColocarBanco': {
      if (s.subfase !== 'prep') return fail('Só dá para escalar na preparação.');
      const piece = p.bench.find((b) => b.uid === cmd.uid);
      if (!piece) return fail('Peça não encontrada no banco.');

      if (cmd.targetHex && isPlayerHex(cmd.targetHex)) {
        const occupant = p.board.find((x) => sameHex(x.hex, cmd.targetHex!));
        if (occupant) {
          p.board = p.board.map((x) =>
            x.uid === occupant.uid
              ? { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, hex: { ...cmd.targetHex! } }
              : x,
          );
          p.bench = p.bench.map((b) =>
            b.uid === piece.uid
              ? { uid: occupant.uid, char: occupant.char, stars: occupant.stars, progress: occupant.progress ?? 0 }
              : b,
          );
          return { ok: true };
        }
        if (p.board.length >= p.level) return fail('Limite do nível atingido.');
        p.board.push({ uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, hex: { ...cmd.targetHex } });
        p.bench = p.bench.filter((b) => b.uid !== piece.uid);
        return { ok: true };
      }

      if (p.board.length >= p.level) return fail('Limite do nível atingido.');
      const freeHex = firstFreePlayerHex(p.board);
      if (!freeHex) return fail('Tabuleiro cheio.');
      p.board.push({ uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, hex: freeHex });
      p.bench = p.bench.filter((b) => b.uid !== piece.uid);
      return { ok: true };
    }

    case 'tftRecolherPeca': {
      if (s.subfase !== 'prep') return fail('Só dá para guardar na preparação.');
      if (p.bench.length >= TFT_BENCH_SLOTS) return fail('Banco lotado.');
      const piece = p.board.find((x) => x.uid === cmd.uid);
      if (!piece) return fail('Peça não encontrada no campo.');
      p.board = p.board.filter((x) => x.uid !== cmd.uid);
      p.bench.push({ uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0 });
      return { ok: true };
    }

    case 'tftVender': {
      if (s.subfase !== 'prep') return fail('Só dá para vender na preparação.');
      if (cmd.onBoard) {
        const piece = p.board.find((x) => x.uid === cmd.uid);
        if (!piece) return fail('Peça não encontrada.');
        p.gold += sellValueOf(piece.char, piece.stars, piece.progress ?? 0);
        p.board = p.board.filter((x) => x.uid !== cmd.uid);
        return { ok: true };
      }
      const piece = p.bench.find((b) => b.uid === cmd.uid);
      if (!piece) return fail('Peça não encontrada.');
      p.gold += sellValueOf(piece.char, piece.stars, piece.progress ?? 0);
      p.bench = p.bench.filter((b) => b.uid !== cmd.uid);
      return { ok: true };
    }

    case 'tftPronto': {
      if (s.subfase !== 'prep') return fail('A luta já começou.');
      p.ready = cmd.pronto;
      // Se TODOS os humanos vivos marcaram Pronto, começa o combate na hora!
      const aliveHumans = s.players.filter((x) => !x.bot && !x.eliminated);
      if (aliveHumans.length > 0 && aliveHumans.every((x) => x.ready)) {
        startTftCombatRound(s, now);
      }
      return { ok: true };
    }
  }
}

export function tftViewFor(s: TftOnlineState, viewerId: string | null): TftOnlineView {
  const me = viewerId ? s.players.find((p) => p.id === viewerId) : undefined;
  return {
    subfase: s.subfase,
    round: s.round,
    startHp: s.startHp,
    prepSec: s.prepSec,
    matchRoster: s.matchRoster,
    auction:
      s.subfase === 'leilao' && s.auction
        ? {
            players: structuredClone(s.auction.players),
            lot: structuredClone(s.auction.lot),
            done: s.auction.done,
            history: structuredClone(s.auction.history.slice(-12)),
            totalDeck: s.auction.deck.length,
            remainingRarities: remainingRarityCounts(s.auction),
            lotDeadline: s.auctionLotDeadline,
            lotMs: s.lotMs,
          }
        : null,
    players: s.players.map((p) => ({
      id: p.id,
      nome: p.nome,
      bot: p.bot,
      hp: p.hp,
      gold: p.gold,
      level: p.level,
      xp: p.xp,
      streak: p.streak,
      eliminated: p.eliminated,
      eliminatedOrder: p.eliminatedOrder,
      ready: p.ready,
      board: structuredClone(p.board),
      bench: structuredClone(p.bench),
      powers: { ...p.powers },
      lastResult: p.lastResult ? structuredClone(p.lastResult) : null,
    })),
    meShop: me ? structuredClone(me.shop) : [],
    meShopLocked: me ? me.shopLocked : false,
    mePendingAwakenings: me ? structuredClone(me.pendingAwakenings) : [],
    pairings: structuredClone(s.pairings),
    combats: structuredClone(s.combats),
    phaseStartedAt: s.phaseStartedAt,
    phaseDeadline: s.phaseDeadline,
    championId: s.championId,
  };
}
