// Economia completa do T-Fight TFT (Fase 2):
// Pool compartilhada por raridade, custos (1/2/3/5g), chances por nível (3..8),
// XP, juros até 50g, streaks, venda, fusão automática por cópias (3→★, 4→★★, 6→★★★), 100 HP e IA dos bots.

import type { Character } from '../../../core/characters';
import { tierOf, type ClassId, type Tier } from '../../../core/classes';
import { hashSeed, mulberry32 } from '../../../core/rng';
import { placeCharsForSide } from './bots';
import type { BenchPiece, LastFightRecap, PlacedPiece, StarLevel } from '../battle/engine';
import { HEX_COLS, HEX_ROWS, PLAYER_ROW_START, isPlayerHex, sameHex, type HexCoord } from '../battle/hex';
import { rollAwakeningChoices, type MatchPowerMap } from '../battle/powers';
import { equipItem, type ItemId } from '../battle/items';

export const TFT_MIN_LEVEL = 3;
export const TFT_MAX_LEVEL = 10;
export const TFT_BENCH_SLOTS = 12;
export const TFT_SHOP_SIZE = 6;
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

/** Decaimento de peso por cópia já em jogo na mesa (Raros e Lendários sofrem disputa real estilo TFT). */
export const TIER_DEMAND_DECAY: Record<Tier, number> = {
  tirica: 0.1,
  comum: 0.14,
  raro: 0.24,
  lendario: 0.4,
};

/** Piso mínimo de peso: nenhuma carta zera completamente, mas Raro/Lendário ficam bem mais disputados. */
export const TIER_MIN_FLOOR: Record<Tier, number> = {
  tirica: 0.25,
  comum: 0.16,
  raro: 0.09,
  lendario: 0.04,
};

/** Leve bônus de afinidade só para Tiriça/Comum/Raro (Lendário 3★ exige sorte e economia de verdade!). */
export const TIER_AFFINITY_BONUS: Record<Tier, number> = {
  tirica: 0.12,
  comum: 0.1,
  raro: 0.05,
  lendario: 0,
};

/**
 * Cópias 0★ acumuladas (equivalentes) que cada nível de estrela "vale":
 * - ★ = 3 cópias, ★★ = 5 cópias, ★★★ = 8 cópias (1 → 3 → 5 → 8).
 * Uma carta ★ conta como 3 cópias, ★★ como 5. Banco e campo contam juntos, e as cópias
 * podem pular níveis (ex.: 5 cópias 0★ viram ★★ direto; 8 viram ★★★ direto).
 */
export const STAR_COPIES: Record<StarLevel, number> = {
  0: 1,
  1: 3,
  2: 5,
  3: 8,
};

/** Maior nível de estrela que um total de cópias equivalentes consegue formar. */
export function starForCopies(total: number): StarLevel {
  if (total >= STAR_COPIES[3]) return 3;
  if (total >= STAR_COPIES[2]) return 2;
  if (total >= STAR_COPIES[1]) return 1;
  return 0;
}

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

/** Chances (%) base por nível (3..10) para [tirica, comum, raro, lendario] — Lendário raro no mid game, alto nos níveis 8–10. */
export const LEVEL_ODDS: Record<number, Record<Tier, number>> = {
  3: { tirica: 60, comum: 34, raro: 6, lendario: 0 },
  4: { tirica: 48, comum: 38, raro: 14, lendario: 0 },
  5: { tirica: 36, comum: 42, raro: 22, lendario: 0 },
  6: { tirica: 24, comum: 38, raro: 36, lendario: 2 },
  7: { tirica: 18, comum: 30, raro: 47, lendario: 5 },
  8: { tirica: 12, comum: 28, raro: 50, lendario: 10 },
  9: { tirica: 10, comum: 22, raro: 50, lendario: 18 },
  10: { tirica: 7, comum: 18, raro: 45, lendario: 30 },
};

/**
 * Curva combinada de Rodada + Nível:
 * Subir de nível é o caminho principal para destravar Raros e Lendários em volume (estilo TFT).
 */
export function shopOddsFor(round: number, level: number): { odds: Record<Tier, number>; focus: string } {
  const roundTierLevel = round <= 3 ? 3 : round <= 6 ? 4 : round <= 9 ? 5 : 6;
  const effLevel = Math.max(TFT_MIN_LEVEL, Math.min(TFT_MAX_LEVEL, Math.max(level, roundTierLevel)));
  const odds = LEVEL_ODDS[effLevel];
  const focus =
    effLevel <= 4
      ? 'Tiriça / Comum'
      : effLevel <= 6
        ? 'Comum / Raro'
        : effLevel <= 7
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
  /** Relatório de dano por boneco da última luta (para o hover da barra lateral estilo TFT). */
  lastFightRecap?: LastFightRecap | null;
}

export function costOf(char: Character): number {
  return TIER_COST[tierOf(char.ovr)];
}

/** Total de cópias 0★ investidas numa peça (★ = 3, ★★ = 4, ★★★ = 6). */
export function copiesInStar(stars: StarLevel, _progress = 0): number {
  return STAR_COPIES[stars];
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

/**
 * Disputa: só as cópias dos ADVERSÁRIOS dificultam a carta aparecer na sua loja.
 * Quem arrisca e junta primeiro atrapalha os outros sem se prejudicar (e a carta nunca acaba).
 */
export function rivalCopies(
  inPlay: ReadonlyMap<string, number>,
  own: ReadonlyArray<{ char: Character; stars: StarLevel }>,
): Map<string, number> {
  const out = new Map(inPlay);
  for (const [id, n] of countCopiesInPlay([own])) out.set(id, Math.max(0, (out.get(id) ?? 0) - n));
  return out;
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
export const TFT_INTEREST_PER_STEP = 1;
export const TFT_INTEREST_CAP = 8; // teto atingido com 40g guardados (+8g/rodada)

/** Juros (Incoming): +1g para cada 5g guardados, teto de +8g (em 40g). */
export function computeInterest(gold: number): number {
  return Math.min(TFT_INTEREST_CAP, Math.floor(Math.max(0, gold) / TFT_INTEREST_STEP) * TFT_INTEREST_PER_STEP);
}

/** Renda base por Estágio (cada Estágio tem 3 rodadas): Estágio 1 = +5g, Estágio 2 = +8g, Estágio 3+ = +10g. */
export function baseIncomeForStage(stage: number): number {
  if (stage <= 1) return 5;
  if (stage === 2) return 8;
  return 10;
}

/** Bônus de ouro por sequência de vitórias (Win Streak) ou derrotas (Lose Streak): +2g (2-3), +4g (4-5), +6g (6+). */
export function streakBonusFor(streak: number): number {
  const absStreak = Math.abs(streak);
  return absStreak >= 6 ? 6 : absStreak >= 4 ? 4 : absStreak >= 2 ? 2 : 0;
}

/** Calcula o ganho de ouro ao final da rodada (Base por Estágio + Juros +1g/5g até +8g + Vitória +5g + Streak +2/+4/+6g). */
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
 * Fusão por cópias acumuladas (banco + campo contam juntos), por personagem:
 * - 3 cópias → ★, 4 → ★★, 6 → ★★★ (uma carta ★ vale 3 cópias, ★★ vale 4).
 * - Pode pular níveis: 4 cópias 0★ viram ★★ direto; 6 viram ★★★ direto.
 * - A carta que evolui é a de maior estrela (prefere a do campo); as demais são consumidas
 *   (0★ primeiro) e as cópias que sobrarem continuam no banco/campo para a próxima fusão.
 * - ★★★ não evolui mais: cópias extras ficam paradas.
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

  type Ref = { loc: 'board' | 'bench'; uid: string; stars: StarLevel };
  let changed = true;
  while (changed) {
    changed = false;

    const charIds = new Set<string>([...board.map((p) => p.char.id), ...bench.map((b) => b.char.id)]);
    for (const charId of charIds) {
      const refs: Ref[] = [
        ...board.filter((p) => p.char.id === charId).map((p) => ({ loc: 'board' as const, uid: p.uid, stars: p.stars })),
        ...bench.filter((b) => b.char.id === charId).map((b) => ({ loc: 'bench' as const, uid: b.uid, stars: b.stars })),
      ];
      if (refs.length < 2) continue;
      const total = refs.reduce((n, r) => n + STAR_COPIES[r.stars], 0);
      const target = starForCopies(total);
      // Carta que evolui: maior estrela, preferindo o campo (board vem primeiro na lista)
      const host = refs.slice().sort((a, b) => b.stars - a.stars)[0];
      if (target <= host.stars) continue;

      // Doadoras: cópias 0★ primeiro (banco antes do campo), depois cartas ★ de menor para maior
      const donors = refs
        .filter((r) => r.uid !== host.uid)
        .sort((a, b) => a.stars - b.stars || (a.loc === b.loc ? 0 : a.loc === 'bench' ? -1 : 1));
      let need = STAR_COPIES[target] - STAR_COPIES[host.stars];
      const used: Ref[] = [];
      for (const d of donors) {
        if (need <= 0) break;
        used.push(d);
        need -= STAR_COPIES[d.stars];
      }
      const usedBench = new Set(used.filter((d) => d.loc === 'bench').map((d) => d.uid));
      const usedBoard = new Set(used.filter((d) => d.loc === 'board').map((d) => d.uid));
      const donorPieces = [...bench.filter((b) => usedBench.has(b.uid)), ...board.filter((p) => usedBoard.has(p.uid))];
      bench = bench.filter((b) => !usedBench.has(b.uid));
      board = board.filter((p) => !usedBoard.has(p.uid));

      if (host.loc === 'board') {
        board = board.map((p) => (p.uid === host.uid ? absorb({ ...p, stars: target, progress: 0 }, donorPieces) : p));
      } else {
        bench = bench.map((b) => (b.uid === host.uid ? absorb({ ...b, stars: target, progress: 0 }, donorPieces) : b));
      }
      const hostPiece = [...board, ...bench].find((x) => x.uid === host.uid)!;
      merged.push({
        uid: host.uid,
        char: hostPiece.char,
        newStars: target,
        onBoard: host.loc === 'board',
        copiesUsed: STAR_COPIES[target],
      });
      changed = true;
      break;
    }
  }

  return { board, bench, merged, spill };
}

/** Retorna o estado de evolução de um personagem no elenco do jogador (cópias equivalentes no banco + campo). */
export function shopProgressFor(
  board: readonly PlacedPiece[],
  bench: readonly BenchPiece[],
  charId: string,
): { label: string | null; willEvolve: boolean; hasCopy: boolean; maxed: boolean; targetStar: 1 | 2 | 3 | null } {
  const all = [...board, ...bench].filter((x) => x.char.id === charId);
  if (all.length === 0) return { label: null, willEvolve: false, hasCopy: false, maxed: false, targetStar: null };

  const total = all.reduce((n, x) => n + STAR_COPIES[x.stars], 0);
  const highest = all.reduce<StarLevel>((m, x) => (x.stars > m ? x.stars : m), 0);

  if (highest >= 3) {
    return { label: '★★★ MÁX', willEvolve: false, hasCopy: true, maxed: true, targetStar: null };
  }
  const afterBuy = starForCopies(total + 1);
  if (afterBuy > highest) {
    return {
      label: `Evolui agora para ${'★'.repeat(afterBuy)}!`,
      willEvolve: true,
      hasCopy: true,
      maxed: false,
      targetStar: afterBuy as 1 | 2 | 3,
    };
  }
  const targetStar = (highest + 1) as 1 | 2 | 3;
  return {
    label: `${total}/${STAR_COPIES[targetStar]} cópias para ${'★'.repeat(targetStar)}`,
    willEvolve: false,
    hasCopy: true,
    maxed: false,
    targetStar,
  };
}

/** Retorna true quando comprar 1 cópia 0★ fecha uma fusão na hora (permite comprar mesmo com os 12 slots cheios!). */
export function wouldMergeOnBuy(board: readonly PlacedPiece[], bench: readonly BenchPiece[], charId: string): boolean {
  const all = [...board, ...bench].filter((x) => x.char.id === charId);
  if (all.length === 0) return false;
  const total = all.reduce((n, x) => n + STAR_COPIES[x.stars], 0);
  const highest = all.reduce<StarLevel>((m, x) => (x.stars > m ? x.stars : m), 0);
  return starForCopies(total + 1) > highest;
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
      rivalCopies(inPlayCounts, [...board, ...bench]),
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

/** Onde o jogador soltou a carta ao comprar arrastando: um espaço do banco ou um hex do campo. */
export interface BuyDestination {
  slot?: number;
  hex?: HexCoord;
}

/**
 * Leva a peça recém-comprada (ainda no banco) para onde a carta foi solta.
 * Se ela fundiu com outras cópias, ou se o destino não serve (campo cheio, hex inválido), nada muda.
 */
export function placeBought(
  board: PlacedPiece[],
  bench: BenchPiece[],
  uid: string,
  dest: BuyDestination,
  level: number,
  canDeploy: boolean,
): { board: PlacedPiece[]; bench: BenchPiece[] } {
  if (!bench.some((b) => b.uid === uid)) return { board, bench };
  if (dest.slot !== undefined) return { board, bench: moverNoBanco(bench, uid, dest.slot) };
  const hex = dest.hex;
  if (!canDeploy || !hex || !isPlayerHex(hex)) return { board, bench };

  const slotted = normalizarSlotsBanco(bench);
  const piece = slotted.find((b) => b.uid === uid)!;
  const placed: PlacedPiece = { uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items, hex: { ...hex } };
  const occupant = board.find((p) => sameHex(p.hex, hex));
  if (occupant) {
    const benched: BenchPiece = { uid: occupant.uid, char: occupant.char, stars: occupant.stars, progress: occupant.progress ?? 0, items: occupant.items, slot: piece.slot };
    return {
      board: board.map((p) => (p.uid === occupant.uid ? placed : p)),
      bench: slotted.map((b) => (b.uid === uid ? benched : b)),
    };
  }
  if (board.length >= level) return { board, bench };
  return { board: [...board, placed], bench: slotted.filter((b) => b.uid !== uid) };
}
