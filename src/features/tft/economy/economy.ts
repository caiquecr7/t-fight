// Economia completa do T-Fight TFT (Fase 2):
// Pool compartilhada por raridade, custos (1/2/3/5g), chances por nível (3..8),
// XP, juros até 50g, streaks, venda, fusão automática 1★→2★→3★, 100 HP e IA dos bots.

import type { Character } from '../../../core/characters';
import { tierOf, type ClassId, type Tier } from '../../../core/classes';
import { hashSeed, mulberry32 } from '../../../core/rng';
import { placeCharsForSide } from './bots';
import type { BenchPiece, PlacedPiece, StarLevel } from '../battle/engine';
import { HEX_COLS, HEX_ROWS, PLAYER_ROW_START, sameHex, type HexCoord } from '../battle/hex';
import { rollAwakeningChoices, type MatchPowerMap } from '../battle/powers';
import { equipItem, type ItemId } from '../battle/items';

export const TFT_MIN_LEVEL = 3;
export const TFT_MAX_LEVEL = 10;
export const TFT_BENCH_SLOTS = 12;
export const TFT_SHOP_SIZE = 5;
export const TFT_START_HP = 100;
export const TFT_REROLL_COST = 2;
export const TFT_XP_COST = 4;
export const TFT_XP_GAIN = 4;
export const TFT_PASSIVE_XP = 4;

export const TIER_COST: Record<Tier, number> = {
  tirica: 1,
  comum: 2,
  raro: 3,
  lendario: 5,
};

/** Decaimento de peso por cópia já em jogo na mesa (quanto menor a raridade, menos sofre disputa). */
export const TIER_DEMAND_DECAY: Record<Tier, number> = {
  tirica: 0.05,
  comum: 0.07,
  raro: 0.1,
  lendario: 0.15,
};

/** Piso mínimo de peso: nenhuma carta jamais zera ou fica bloqueada na loja! */
export const TIER_MIN_FLOOR: Record<Tier, number> = {
  tirica: 0.4,
  comum: 0.3,
  raro: 0.2,
  lendario: 0.12,
};

/** Leve bônus de afinidade para cartas que o jogador já possui (suavizado para manter a loja variada e fresca!). */
export const TIER_AFFINITY_BONUS: Record<Tier, number> = {
  tirica: 0.15,
  comum: 0.15,
  raro: 0.12,
  lendario: 0.06,
};

/**
 * Cópias 0★ extras necessárias para evoluir de uma estrela para a próxima:
 * - 0★ → ★: 3 cartas 0★ (total de 3 na fusão)
 * - ★ → ★★: a carta ★ existente + mais 3 cartas 0★ (total de 4 na fusão)
 * - ★★ → ★★★: a carta ★★ existente + mais 4 cartas 0★ (total de 5 na fusão)
 */
export const NEXT_STAR_COPIES: Record<StarLevel, number> = {
  0: 3,
  1: 3,
  2: 4,
  3: 0,
};

/** XP necessário para subir do nível atual para o próximo. */
export const XP_TO_NEXT: Record<number, number> = {
  3: 4,
  4: 8,
  5: 16,
  6: 28,
  7: 40,
  8: 52,
  9: 68,
  10: 0,
};

/** Chances (%) base por nível (3..10) para [tirica, comum, raro, lendario]. */
export const LEVEL_ODDS: Record<number, Record<Tier, number>> = {
  3: { tirica: 52, comum: 36, raro: 12, lendario: 0 },
  4: { tirica: 40, comum: 40, raro: 18, lendario: 2 },
  5: { tirica: 28, comum: 40, raro: 26, lendario: 6 },
  6: { tirica: 18, comum: 30, raro: 38, lendario: 14 },
  7: { tirica: 12, comum: 22, raro: 42, lendario: 24 },
  8: { tirica: 8, comum: 16, raro: 40, lendario: 36 },
  9: { tirica: 5, comum: 12, raro: 38, lendario: 45 },
  10: { tirica: 3, comum: 7, raro: 30, lendario: 60 },
};

/**
 * Curva combinada de Rodada + Nível:
 * - Rodadas 1–3: foco em Tiriça (fácil fechar ★★ cedo)
 * - Rodadas 4–5: foco em Comum + começo de Raro
 * - Rodadas 6–8+: foco em Raro e Lendário
 * Subir de nível antes da curva acelera o acesso às raridades mais altas!
 */
export function shopOddsFor(round: number, level: number): { odds: Record<Tier, number>; focus: string } {
  const roundTierLevel = round <= 3 ? 3 : round <= 5 ? 5 : round <= 7 ? 6 : 7;
  const effLevel = Math.max(TFT_MIN_LEVEL, Math.min(TFT_MAX_LEVEL, Math.max(level, roundTierLevel)));
  const odds = LEVEL_ODDS[effLevel];
  const focus =
    effLevel <= 3
      ? 'Tiriça'
      : effLevel <= 5
        ? 'Comum'
        : effLevel <= 6
          ? 'Raro'
          : 'Raro / Lendário';
  return { odds, focus };
}

export type SharedBag = Map<string, number>;

export interface ShopSlot {
  slotId: string;
  char: Character;
  cost: number;
  bought: boolean;
}

export interface MergeEvent {
  uid: string;
  char: Character;
  newStars: StarLevel;
  onBoard: boolean;
  copiesUsed: number;
}

export interface IncomeBreakdown {
  base: number;
  interest: number;
  winBonus: number;
  streakBonus: number;
  total: number;
}

export interface BotMatchPlayer {
  id: string;
  nome: string;
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number; // positivo = vitórias seguidas, negativo = derrotas seguidas
  eliminated: boolean;
  eliminatedOrder: number;
  board: PlacedPiece[];
  bench: BenchPiece[];
  /** Super Poderes ★★★ escolhidos pelo bot quando algum herói dele chega a 3 estrelas. */
  powers?: MatchPowerMap;
}

export function costOf(char: Character): number {
  return TIER_COST[tierOf(char.ovr)];
}

/** Total de cópias 0★ investidas numa peça (★ = 3, ★★ = 6, ★★★ = 10). */
export function copiesInStar(stars: StarLevel, progress = 0): number {
  if (stars === 0) return 1;
  if (stars === 1) return 3 + progress;
  if (stars === 2) return 6 + progress;
  return 10;
}

/** Regra de venda: 0★ ou Custo 1 devolve 100%; Custo 2+ evoluído (1★+) devolve total - 1. */
export function sellValueOf(char: Character, stars: StarLevel, progress = 0): number {
  const cost = costOf(char);
  const total = cost * copiesInStar(stars, progress);
  if (stars === 0 || cost === 1) return total;
  return Math.max(1, total - 1);
}

/** Conta quantas cópias de cada personagem estão em jogo somando todos os jogadores vivos. */
export function countCopiesInPlay(
  rosters: ReadonlyArray<ReadonlyArray<{ char: Character; stars: StarLevel; progress?: number }>>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const list of rosters) {
    for (const piece of list) {
      const n = copiesInStar(piece.stars, piece.progress ?? 0);
      counts.set(piece.char.id, (counts.get(piece.char.id) ?? 0) + n);
    }
  }
  return counts;
}

/** Peso dinâmico de aparição de uma carta na loja (sempre > 0, cai suavemente com disputa e ganha leve afinidade se você já tem). */
export function cardAppearanceWeight(char: Character, inPlayCount: number, playerOwnsUnmaxed: boolean): number {
  const tier = tierOf(char.ovr);
  const baseFactor = Math.max(TIER_MIN_FLOOR[tier], 1 / (1 + Math.max(0, inPlayCount) * TIER_DEMAND_DECAY[tier]));
  const affinity = playerOwnsUnmaxed ? 1 + TIER_AFFINITY_BONUS[tier] : 1;
  return baseFactor * affinity;
}

/** Resumo visual da disponibilidade atual da carta na mesa (para o modal Pool). */
export function demandStatusFor(char: Character, inPlayCount: number): { label: 'Alta' | 'Média' | 'Disputada'; pct: number } {
  const tier = tierOf(char.ovr);
  const factor = Math.max(TIER_MIN_FLOOR[tier], 1 / (1 + Math.max(0, inPlayCount) * TIER_DEMAND_DECAY[tier]));
  const pct = Math.round(factor * 100);
  const label = pct >= 70 ? 'Alta' : pct >= 42 ? 'Média' : 'Disputada';
  return { label, pct };
}

/** Sorteia 5 cartas usando a curva de Rodada + Nível e o peso dinâmico por demanda (nunca zera!). */
export function rollShop(
  roster: readonly Character[],
  level: number,
  seed: number,
  round = 1,
  inPlayCounts: ReadonlyMap<string, number> = new Map(),
  ownedUnmaxedIds: ReadonlySet<string> = new Set(),
): ShopSlot[] {
  const rng = mulberry32(hashSeed(`shop:${round}:${level}:${seed}`));
  const { odds } = shopOddsFor(round, level);
  const byTier: Record<Tier, Character[]> = { tirica: [], comum: [], raro: [], lendario: [] };
  for (const c of roster) byTier[tierOf(c.ovr)].push(c);

  const pickTier = (): Tier => {
    const r = rng() * 100;
    if (r < odds.tirica) return 'tirica';
    if (r < odds.tirica + odds.comum) return 'comum';
    if (r < odds.tirica + odds.comum + odds.raro) return 'raro';
    return 'lendario';
  };

  const slots: ShopSlot[] = [];
  for (let i = 0; i < TFT_SHOP_SIZE; i++) {
    const tier = pickTier();
    const candidates = byTier[tier].length > 0 ? byTier[tier] : roster;
    if (candidates.length === 0) break;

    const weights = candidates.map((c) => cardAppearanceWeight(c, inPlayCounts.get(c.id) ?? 0, ownedUnmaxedIds.has(c.id)));
    const totalW = weights.reduce((s, w) => s + w, 0);
    let pick = rng() * totalW;
    let chosen = candidates[candidates.length - 1];
    for (let j = 0; j < candidates.length; j++) {
      pick -= weights[j];
      if (pick <= 0) {
        chosen = candidates[j];
        break;
      }
    }

    slots.push({
      slotId: `slot-${seed}-${i}-${chosen.id}`,
      char: chosen,
      cost: costOf(chosen),
      bought: false,
    });
  }
  return slots;
}

/** Aplica XP e sobe de nível automaticamente quando atingir o limite. */
export function addXp(level: number, xp: number, amount: number): { level: number; xp: number; leveledUp: boolean } {
  let curLvl = level;
  let curXp = xp + amount;
  let leveledUp = false;
  while (curLvl < TFT_MAX_LEVEL) {
    const req = XP_TO_NEXT[curLvl];
    if (req <= 0 || curXp < req) break;
    curXp -= req;
    curLvl++;
    leveledUp = true;
  }
  if (curLvl >= TFT_MAX_LEVEL) curXp = 0;
  return { level: curLvl, xp: curXp, leveledUp };
}

export const TFT_POST_AUCTION_BONUS = 5;
export const TFT_WIN_GOLD_BONUS = 5;
export const TFT_INTEREST_STEP = 5;
export const TFT_INTEREST_PER_STEP = 2;
export const TFT_INTEREST_CAP = 16; // teto atingido com 40g guardados (+16g/rodada)

/** Juros (Incoming): +2g para cada 5g guardados, teto de +16g (em 40g). */
export function computeInterest(gold: number): number {
  return Math.min(TFT_INTEREST_CAP, Math.floor(Math.max(0, gold) / TFT_INTEREST_STEP) * TFT_INTEREST_PER_STEP);
}

/** Renda base por Estágio (cada Estágio tem 3 rodadas): Estágio 1 = +5g, Estágio 2 = +10g, Estágio 3+ = +15g. */
export function baseIncomeForStage(stage: number): number {
  if (stage <= 1) return 5;
  if (stage === 2) return 10;
  return 15;
}

/** Bônus de ouro por sequência de vitórias (Win Streak) ou derrotas (Lose Streak): +2g (2-3), +4g (4-5), +6g (6+). */
export function streakBonusFor(streak: number): number {
  const absStreak = Math.abs(streak);
  return absStreak >= 6 ? 6 : absStreak >= 4 ? 4 : absStreak >= 2 ? 2 : 0;
}

/** Calcula o ganho de ouro ao final da rodada (Base por Estágio + Juros +2g/5g até +16g + Vitória +5g + Streak +2/+4/+6g). */
export function computeRoundIncome(round: number, gold: number, won: boolean, newStreak: number): IncomeBreakdown {
  const base = baseIncomeForStage(stageOfRound(round));
  const interest = computeInterest(gold);
  const winBonus = won ? TFT_WIN_GOLD_BONUS : 0;
  const streakBonus = streakBonusFor(newStreak);
  return {
    base,
    interest,
    winBonus,
    streakBonus,
    total: base + interest + winBonus + streakBonus,
  };
}

export function updateStreak(prevStreak: number, won: boolean): number {
  if (won) return prevStreak > 0 ? prevStreak + 1 : 1;
  return prevStreak < 0 ? prevStreak - 1 : -1;
}

export function stageOfRound(round: number): number {
  return Math.floor((round - 1) / 3) + 1;
}

/** Dano ao jogador perdedor: Dano Base do Estágio + 1 por unidade inimiga sobrevivente. */
export function computePlayerDamage(round: number, survivingEnemies: number): number {
  const stage = stageOfRound(round);
  const base = stage <= 1 ? 4 : stage === 2 ? 6 : stage === 3 ? 8 : 11;
  return base + Math.max(1, survivingEnemies);
}

/**
 * Fusão física (cópias 0★ ficam visíveis no banco de 12 espaços até fechar a evolução):
 * - 3 cópias 0★ → fundem em ★ (3 cartas na fusão)
 * - 1 carta ★ + 3 cópias 0★ → fundem em ★★ (4 cartas na fusão)
 * - 1 carta ★★ + 4 cópias 0★ → fundem em ★★★ (5 cartas na fusão)
 * Importante: quando o jogador já possui ★ ou ★★ daquele personagem, cópias 0★ no banco
 * NUNCA viram um segundo ★ separado — elas aguardam completar a fusão da carta principal!
 */
export function resolveAutoMerges(
  boardIn: readonly PlacedPiece[],
  benchIn: readonly BenchPiece[],
): { board: PlacedPiece[]; bench: BenchPiece[]; merged: MergeEvent[]; spill: ItemId[] } {
  let board = boardIn.map((p) => ({ ...p, progress: 0 }));
  let bench = benchIn.map((b) => ({ ...b, progress: 0 }));
  const merged: MergeEvent[] = [];
  /** Itens das cópias consumidas passam para a carta que evoluiu; o que não couber (máx. 3) volta ao inventário. */
  const spill: ItemId[] = [];
  const absorb = <T extends { items?: ItemId[] }>(host: T, donors: ReadonlyArray<{ items?: ItemId[] }>): T => {
    const incoming = donors.flatMap((d) => d.items ?? []);
    if (incoming.length === 0) return host;
    let items = host.items ?? [];
    for (const it of incoming) {
      const r = equipItem(items, it);
      if (r) items = r.items;
      else spill.push(it);
    }
    return { ...host, items };
  };

  let changed = true;
  while (changed) {
    changed = false;

    // 1. Primeiro: checa se alguma carta ★ ou ★★ já tem cópias 0★ suficientes (+3 para ★★, +4 para ★★★)
    const starredHosts = [
      ...board
        .filter((p) => p.stars === 1 || p.stars === 2)
        .map((p) => ({ loc: 'board' as const, uid: p.uid, char: p.char, stars: p.stars })),
      ...bench
        .filter((b) => b.stars === 1 || b.stars === 2)
        .map((b) => ({ loc: 'bench' as const, uid: b.uid, char: b.char, stars: b.stars })),
    ].sort((a, b) => b.stars - a.stars);

    for (const host of starredHosts) {
      const needed = NEXT_STAR_COPIES[host.stars];
      const benchDonors = bench.filter((b) => b.char.id === host.char.id && b.stars === 0);
      const boardDonors = board.filter((p) => p.char.id === host.char.id && p.stars === 0);
      if (benchDonors.length + boardDonors.length < needed) continue;

      // Consome cópias do banco primeiro, e do tabuleiro se precisar completar
      const removeBenchIds = new Set(benchDonors.slice(0, needed).map((b) => b.uid));
      const remFromBoard = needed - removeBenchIds.size;
      const removeBoardIds = new Set(boardDonors.slice(0, remFromBoard).map((p) => p.uid));

      const nextStars = (host.stars + 1) as StarLevel;
      const donorPieces = [...bench.filter((b) => removeBenchIds.has(b.uid)), ...board.filter((p) => removeBoardIds.has(p.uid))];
      bench = bench.filter((b) => !removeBenchIds.has(b.uid));
      board = board.filter((p) => !removeBoardIds.has(p.uid));

      if (host.loc === 'board') {
        board = board.map((p) => (p.uid === host.uid ? absorb({ ...p, stars: nextStars, progress: 0 }, donorPieces) : p));
      } else {
        bench = bench.map((b) => (b.uid === host.uid ? absorb({ ...b, stars: nextStars, progress: 0 }, donorPieces) : b));
      }

      merged.push({
        uid: host.uid,
        char: host.char,
        newStars: nextStars,
        onBoard: host.loc === 'board',
        copiesUsed: needed + 1,
      });
      changed = true;
      break;
    }
    if (changed) continue;

    // 2. Segundo: 3 cópias 0★ iguais fundem em ★ — SOMENTE se o jogador ainda não tiver ★/★★/★★★ desse personagem!
    const counts0 = new Map<string, number>();
    for (const p of board) if (p.stars === 0) counts0.set(p.char.id, (counts0.get(p.char.id) ?? 0) + 1);
    for (const b of bench) if (b.stars === 0) counts0.set(b.char.id, (counts0.get(b.char.id) ?? 0) + 1);

    for (const [charId, cnt] of counts0.entries()) {
      if (cnt < NEXT_STAR_COPIES[0]) continue;
      const alreadyHasStarred =
        board.some((p) => p.char.id === charId && p.stars >= 1) ||
        bench.some((b) => b.char.id === charId && b.stars >= 1);
      if (alreadyHasStarred) continue;

      const onBoard = board.filter((p) => p.char.id === charId && p.stars === 0);
      const onBench = bench.filter((b) => b.char.id === charId && b.stars === 0);

      if (onBoard.length > 0) {
        const keeper = onBoard[0];
        const removeBenchIds = new Set(onBench.slice(0, 2).map((b) => b.uid));
        const remFromBoard = 2 - removeBenchIds.size;
        const removeBoardIds = new Set(onBoard.slice(1, 1 + remFromBoard).map((p) => p.uid));

        const donorPieces = [...bench.filter((b) => removeBenchIds.has(b.uid)), ...board.filter((p) => removeBoardIds.has(p.uid))];
        board = board
          .filter((p) => !removeBoardIds.has(p.uid))
          .map((p) => (p.uid === keeper.uid ? absorb({ ...p, stars: 1 as StarLevel, progress: 0 }, donorPieces) : p));
        bench = bench.filter((b) => !removeBenchIds.has(b.uid));
        merged.push({ uid: keeper.uid, char: keeper.char, newStars: 1, onBoard: true, copiesUsed: 3 });
      } else {
        const keeper = onBench[0];
        const removeBenchIds = new Set(onBench.slice(1, 3).map((b) => b.uid));
        const donorPieces = bench.filter((b) => removeBenchIds.has(b.uid));
        bench = bench
          .filter((b) => !removeBenchIds.has(b.uid))
          .map((b) => (b.uid === keeper.uid ? absorb({ ...b, stars: 1 as StarLevel, progress: 0 }, donorPieces) : b));
        merged.push({ uid: keeper.uid, char: keeper.char, newStars: 1, onBoard: false, copiesUsed: 3 });
      }

      changed = true;
      break;
    }
  }

  return { board, bench, merged, spill };
}

/** Retorna o estado de evolução de um personagem no elenco do jogador (baseado nas cópias 0★ físicas no banco/tabuleiro). */
export function shopProgressFor(
  board: readonly PlacedPiece[],
  bench: readonly BenchPiece[],
  charId: string,
): { label: string | null; willEvolve: boolean; hasCopy: boolean; maxed: boolean; targetStar: 1 | 2 | 3 | null } {
  const all = [...board, ...bench].filter((x) => x.char.id === charId);
  if (all.length === 0) return { label: null, willEvolve: false, hasCopy: false, maxed: false, targetStar: null };

  const count0 = all.filter((x) => x.stars === 0).length;
  const highest = all.slice().sort((a, b) => b.stars - a.stars)[0];

  if (highest.stars >= 3) {
    return { label: '★★★ MÁX', willEvolve: false, hasCopy: true, maxed: true, targetStar: null };
  }
  if (highest.stars === 1 || highest.stars === 2) {
    const needed = NEXT_STAR_COPIES[highest.stars];
    const targetStar = (highest.stars + 1) as 2 | 3;
    const nextStarsStr = '★'.repeat(targetStar);
    const willEvolve = count0 + 1 >= needed;
    return {
      label: willEvolve ? `Evolui agora para ${nextStarsStr}!` : `${count0}/${needed} cópias no banco para ${nextStarsStr}`,
      willEvolve,
      hasCopy: true,
      maxed: false,
      targetStar,
    };
  }

  const willEvolve = count0 >= 2;
  return {
    label: willEvolve ? 'Evolui agora para ★!' : `${count0}/3 cópias para ★`,
    willEvolve,
    hasCopy: true,
    maxed: false,
    targetStar: 1,
  };
}

/** Retorna true quando comprar 1 cópia 0★ fecha uma fusão na hora (permite comprar mesmo com os 12 slots cheios!). */
export function wouldMergeOnBuy(board: readonly PlacedPiece[], bench: readonly BenchPiece[], charId: string): boolean {
  const all = [...board, ...bench].filter((x) => x.char.id === charId);
  const count0 = all.filter((x) => x.stars === 0).length;
  const highest = all.slice().sort((a, b) => b.stars - a.stars)[0];
  if (!highest || highest.stars >= 3) return false;
  if (highest.stars === 1) return count0 + 1 >= NEXT_STAR_COPIES[1];
  if (highest.stars === 2) return count0 + 1 >= NEXT_STAR_COPIES[2];
  return count0 >= 2;
}

/** Encontra um hexágono livre no lado do jogador (linhas 3..5). */
export function firstFreePlayerHex(board: readonly PlacedPiece[]): HexCoord | null {
  for (let row = PLAYER_ROW_START; row < HEX_ROWS; row++) {
    for (let col = 0; col < HEX_COLS; col++) {
      const cand = { col, row };
      if (!board.some((p) => sameHex(p.hex, cand))) return cand;
    }
  }
  return null;
}

/** Turno de preparação da IA de um bot: ganha XP, compra XP, rola loja com peso dinâmico e evolui 1★/2★/3★. */
export function runBotPrepTurn(
  bot: BotMatchPlayer,
  inPlayCounts: Map<string, number>,
  roster: readonly Character[],
  round: number,
  seed: number,
): BotMatchPlayer {
  if (bot.eliminated) return bot;
  const rng = mulberry32(hashSeed(`bot-prep:${bot.id}:${round}:${seed}`));

  let gold = bot.gold;
  const xpRes = addXp(bot.level, bot.xp, TFT_PASSIVE_XP);
  let level = xpRes.level;
  let xp = xpRes.xp;
  let board = [...bot.board];
  let bench = [...bot.bench];
  const powers: MatchPowerMap = { ...(bot.powers ?? {}) };

  // Compra XP quando tem ouro sobrando (mantém economia saudável)
  while (level < TFT_MAX_LEVEL && gold >= 14 && (level < Math.min(TFT_MAX_LEVEL, 3 + Math.floor(round / 2)) || gold >= 34)) {
    gold -= TFT_XP_COST;
    const up = addXp(level, xp, TFT_XP_GAIN);
    level = up.level;
    xp = up.xp;
  }

  // Rola loja (grátis + até 2 rerolls se tiver bastante ouro)
  const rolls = gold >= 24 ? 3 : gold >= 12 ? 2 : 1;
  for (let r = 0; r < rolls; r++) {
    if (r > 0) {
      if (gold < TFT_REROLL_COST + 6) break;
      gold -= TFT_REROLL_COST;
    }
    const botOwnedUnmaxed = new Set(
      [...board, ...bench].filter((x) => x.stars < 3).map((x) => x.char.id),
    );
    const shop = rollShop(
      roster,
      level,
      seed + round * 100 + r * 17 + bot.id.charCodeAt(bot.id.length - 1),
      round,
      inPlayCounts,
      botOwnedUnmaxed,
    );
    const myClasses = new Set<ClassId>([...board, ...bench].map((x) => x.char.classe));

    // Ordena por prioridade: completa evolução > já tem cópia > ativa sinergia > OVR alto
    const ranked = shop
      .map((s) => {
        const prog = shopProgressFor(board, bench, s.char.id);
        const synBonus = myClasses.has(s.char.classe) ? 18 : 0;
        const mergeBonus = prog.maxed ? -60 : prog.willEvolve ? 130 : prog.hasCopy ? 50 : 0;
        return { s, prog, score: s.char.ovr + synBonus + mergeBonus + rng() * 10 };
      })
      .sort((a, b) => b.score - a.score);

    for (const { s, prog } of ranked) {
      if (gold < s.cost || prog.maxed) continue;
      const merges = wouldMergeOnBuy(board, bench, s.char.id);
      if (bench.length >= TFT_BENCH_SLOTS && !merges) continue;
      if (board.length >= level && !merges && !prog.hasCopy && s.cost < 3 && rng() < 0.6) {
        continue;
      }
      gold -= s.cost;
      inPlayCounts.set(s.char.id, (inPlayCounts.get(s.char.id) ?? 0) + 1);
      bench.push({
        uid: `${bot.id}-${s.char.id}-${round}-${Math.floor(rng() * 99999)}`,
        char: s.char,
        stars: 0,
        progress: 0,
      });
      const m = resolveAutoMerges(board, bench);
      board = m.board;
      bench = m.bench;
      for (const ev of m.merged) {
        if (ev.newStars === 3 && !powers[ev.char.id]) {
          const picks = rollAwakeningChoices(ev.char.classe, Object.values(powers), rng, 2);
          if (picks.length > 0) powers[ev.char.id] = picks[0];
        }
      }
    }
  }

  // Coloca as melhores peças no tabuleiro até o limite do nível do bot
  const all = [
    ...board.map((p) => ({ uid: p.uid, char: p.char, stars: p.stars, progress: p.progress ?? 0 })),
    ...bench.map((b) => ({ ...b, progress: b.progress ?? 0 })),
  ].sort((a, b) => b.stars - a.stars || b.char.ovr - a.char.ovr);

  const chosen = all.slice(0, level);
  const restBench = all.slice(level, level + TFT_BENCH_SLOTS);
  const placedBase = placeCharsForSide(
    chosen.map((c) => c.char),
    1,
    bot.id,
    level,
    round + seed,
  );
  // Preserva uid, stars e progress exatos das peças escolhidas
  board = placedBase.map((p, idx) => ({
    ...p,
    uid: chosen[idx].uid,
    stars: chosen[idx].stars,
    progress: chosen[idx].progress,
  }));
  bench = restBench;

  return {
    ...bot,
    gold,
    level,
    xp,
    board,
    bench,
    powers,
  };
}

/** Garante que cada peça do banco tenha um slot único (0..11). Peças sem slot (ou em conflito) ocupam o primeiro espaço livre. */
export function normalizarSlotsBanco(bench: readonly BenchPiece[]): BenchPiece[] {
  const usados = new Set<number>();
  const out = bench.map((b) => ({ ...b }));
  for (const b of out) {
    const s = b.slot;
    if (s !== undefined && Number.isInteger(s) && s >= 0 && s < TFT_BENCH_SLOTS && !usados.has(s)) usados.add(s);
    else b.slot = undefined;
  }
  for (const b of out) {
    if (b.slot !== undefined) continue;
    let i = 0;
    while (usados.has(i)) i++;
    b.slot = i;
    usados.add(i);
  }
  return out;
}

/** Move uma peça do banco para um espaço; se já houver carta lá, as duas trocam de lugar. */
export function moverNoBanco(bench: readonly BenchPiece[], uid: string, slot: number): BenchPiece[] {
  const out = normalizarSlotsBanco(bench);
  const piece = out.find((b) => b.uid === uid);
  if (!piece || !Number.isInteger(slot) || slot < 0 || slot >= TFT_BENCH_SLOTS || piece.slot === slot) return out;
  const occupant = out.find((b) => b.slot === slot);
  if (occupant) occupant.slot = piece.slot;
  piece.slot = slot;
  return out;
}

/** Ordena o banco da esquerda p/ direita: repetidas primeiro (agrupadas), depois o resto; sempre do maior overall p/ o menor. */
export function ordenarBanco(bench: readonly BenchPiece[]): BenchPiece[] {
  const copias = new Map<string, number>();
  for (const b of bench) copias.set(b.char.id, (copias.get(b.char.id) ?? 0) + 1);
  const ordenadas = [...bench].sort((a, b) => {
    const repA = (copias.get(a.char.id) ?? 1) > 1 ? 1 : 0;
    const repB = (copias.get(b.char.id) ?? 1) > 1 ? 1 : 0;
    if (repA !== repB) return repB - repA;
    if (b.char.ovr !== a.char.ovr) return b.char.ovr - a.char.ovr;
    if (a.char.id !== b.char.id) return a.char.id < b.char.id ? -1 : 1; // mantém cópias do mesmo personagem juntas
    return b.stars - a.stars;
  });
  return ordenadas.map((b, i) => ({ ...b, slot: i }));
}
