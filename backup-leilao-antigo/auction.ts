// Motor do Leilão Inicial do T-Fight TFT:
// 50 cartas no baralho, 30 de ouro por jogador, cada jogador monta 3 cartas iniciais.
// O ouro que sobrar do leilão vai direto para o bolso do jogador na fase TFT!

import type { Character } from '../../../core/characters';
import { CLASS_IDS, tierOf, type ClassId, type Tier } from '../../../core/classes';
import { hashSeed, mulberry32 } from '../../../core/rng';

export const TFT_AUCTION_BUDGET = 30;
export const TFT_AUCTION_TEAM_SIZE = 3;
export const TFT_AUCTION_DECK_SIZE = 50;
export const TFT_AUCTION_MIN_BID = 1;

export interface TftAuctionPlayer {
  id: string;
  nome: string;
  bot: boolean;
  gold: number;
  team: Character[];
}

export interface TftAuctionLot {
  index: number;
  char: Character;
  bid: number;
  bidderId: string | null;
  passed: string[];
}

export interface TftAuctionHistoryItem {
  lotIndex: number;
  char: Character;
  winnerId: string | null;
  price: number;
}

export interface TftAuctionState {
  players: TftAuctionPlayer[];
  /** Elenco balanceado desta partida (30/35/40 heróis: 6/7/8 exatos por classe). */
  matchRoster: Character[];
  deck: Character[];
  lot: TftAuctionLot | null;
  done: boolean;
  chorinho: { playerId: string; char: Character }[];
  history: TftAuctionHistoryItem[];
  seed: number;
}

export interface RosterProfile {
  perClass: number;
  total: number;
  byTier: Record<Tier, number>;
}

/** Define o tamanho do elenco balanceado conforme a quantidade de jogadores (4..12). */
export function rosterProfileForPlayers(playerCount: number): RosterProfile {
  if (playerCount >= 10) {
    return { perClass: 8, total: 40, byTier: { tirica: 12, comum: 12, raro: 9, lendario: 7 } };
  }
  if (playerCount >= 7) {
    return { perClass: 7, total: 35, byTier: { tirica: 10, comum: 10, raro: 9, lendario: 6 } };
  }
  return { perClass: 6, total: 30, byTier: { tirica: 9, comum: 9, raro: 7, lendario: 5 } };
}

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Sorteia o elenco balanceado da partida garantindo:
 * 1) Exatamente `perClass` (6, 7 ou 8) heróis únicos de CADA uma das 5 classes (toda sinergia 6/6 é possível!)
 * 2) Distribuição saudável de raridades (Tiriça / Comum / Raro / Lendário).
 */
export function buildMatchRoster(pool: readonly Character[], seed = Date.now(), playerCount = 6): Character[] {
  const rng = mulberry32(hashSeed(`tft-roster:${seed}:${playerCount}`));
  const prof = rosterProfileForPlayers(playerCount);

  const buckets = new Map<string, Character[]>();
  for (const cls of CLASS_IDS) {
    for (const tier of ['tirica', 'comum', 'raro', 'lendario'] as Tier[]) {
      buckets.set(`${cls}:${tier}`, []);
    }
  }
  for (const c of pool) {
    buckets.get(`${c.classe}:${tierOf(c.ovr)}`)?.push(c);
  }
  for (const [k, list] of buckets.entries()) {
    buckets.set(k, shuffle(list, rng));
  }

  const roster: Character[] = [];
  const classCount: Record<ClassId, number> = { tanque: 0, guerreiro: 0, assassino: 0, mago: 0, curandeiro: 0 };
  const usedIds = new Set<string>();

  // 1. Preenche as cotas de raridade distribuindo equilibradamente entre as classes que ainda precisam
  for (const tier of ['lendario', 'raro', 'comum', 'tirica'] as Tier[]) {
    let remaining = prof.byTier[tier];
    while (remaining > 0) {
      const eligibleClasses = shuffle(CLASS_IDS, rng)
        .filter((cls) => classCount[cls] < prof.perClass && (buckets.get(`${cls}:${tier}`)?.length ?? 0) > 0)
        .sort((a, b) => classCount[a] - classCount[b]);
      if (eligibleClasses.length === 0) break;
      const cls = eligibleClasses[0];
      const char = buckets.get(`${cls}:${tier}`)!.pop()!;
      roster.push(char);
      usedIds.add(char.id);
      classCount[cls]++;
      remaining--;
    }
  }

  // 2. Garante exatamente `perClass` heróis em qualquer classe que ainda esteja abaixo da meta
  for (const cls of CLASS_IDS) {
    while (classCount[cls] < prof.perClass) {
      let picked: Character | undefined;
      for (const tier of ['comum', 'tirica', 'raro', 'lendario'] as Tier[]) {
        const list = buckets.get(`${cls}:${tier}`);
        if (list && list.length > 0) {
          picked = list.pop();
          break;
        }
      }
      if (!picked) break;
      roster.push(picked);
      usedIds.add(picked.id);
      classCount[cls]++;
    }
  }

  return shuffle(roster, rng);
}

/**
 * Monta o baralho do Leilão Inicial a partir do elenco da partida:
 * - Somente Tiriça e Comum + 3% de chance de aparecer um Raro (0% Lendário!).
 * - Os Raros e Lendários completos entram depois na Loja TFT durante a fase de batalha!
 */
export function buildTftAuctionDeck(roster: readonly Character[], size = TFT_AUCTION_DECK_SIZE, seed = Date.now()): Character[] {
  const rng = mulberry32(hashSeed(`tft-deck:${seed}`));
  const tiricas = shuffle(roster.filter((c) => tierOf(c.ovr) === 'tirica'), rng);
  const comuns = shuffle(roster.filter((c) => tierOf(c.ovr) === 'comum'), rng);
  const raros = shuffle(roster.filter((c) => tierOf(c.ovr) === 'raro'), rng);
  const basePool = shuffle([...tiricas, ...comuns], rng);
  const fallback = basePool.length > 0 ? basePool : [...roster];

  const deck: Character[] = [];
  for (let i = 0; i < size; i++) {
    // 3% de chance de pintar um Raro surpresa no leilão (0% Lendário!)
    if (raros.length > 0 && rng() < 0.03) {
      deck.push(raros[Math.floor(rng() * raros.length)]);
    } else if (i < basePool.length) {
      deck.push(basePool[i]);
    } else {
      deck.push(fallback[Math.floor(rng() * fallback.length)]);
    }
  }
  return shuffle(deck, rng);
}

/** Conta quantas cartas de cada raridade ainda restam no baralho do leilão (incluindo o lote atual). */
export function remainingRarityCounts(state: TftAuctionState): Record<Tier, number> {
  const counts: Record<Tier, number> = { tirica: 0, comum: 0, raro: 0, lendario: 0 };
  if (state.done || !state.lot) return counts;
  for (let i = state.lot.index; i < state.deck.length; i++) {
    counts[tierOf(state.deck[i].ovr)]++;
  }
  return counts;
}

export function createTftAuction(
  entrants: ReadonlyArray<{ id: string; nome: string; bot: boolean }>,
  pool: readonly Character[],
  seed = Date.now(),
): TftAuctionState {
  const matchRoster = buildMatchRoster(pool, seed, entrants.length);
  const deckSize = Math.max(TFT_AUCTION_DECK_SIZE, entrants.length * 6);
  const deck = buildTftAuctionDeck(matchRoster, deckSize, seed);
  const players: TftAuctionPlayer[] = entrants.map((e) => ({
    id: e.id,
    nome: e.nome,
    bot: e.bot,
    gold: TFT_AUCTION_BUDGET,
    team: [],
  }));

  return {
    players,
    matchRoster,
    deck,
    lot: deck.length > 0 ? { index: 0, char: deck[0], bid: 0, bidderId: null, passed: [] } : null,
    done: deck.length === 0,
    chorinho: [],
    history: [],
    seed,
  };
}

/** Máximo que o jogador pode dar de lance mantendo 1 de ouro reservado para cada vaga ainda vazia. */
export function maxBidFor(player: TftAuctionPlayer): number {
  const slotsLeft = TFT_AUCTION_TEAM_SIZE - player.team.length;
  if (slotsLeft <= 0) return 0;
  return Math.max(0, player.gold - (slotsLeft - 1) * TFT_AUCTION_MIN_BID);
}

export function minNextBid(lot: TftAuctionLot): number {
  return lot.bidderId ? lot.bid + 1 : TFT_AUCTION_MIN_BID;
}

export function canBid(state: TftAuctionState, playerId: string, amount: number): boolean {
  if (state.done || !state.lot) return false;
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return false;
  if (p.team.length >= TFT_AUCTION_TEAM_SIZE) return false;
  if (state.lot.bidderId === playerId) return false;
  if (state.lot.passed.includes(playerId)) return false;
  if (amount < minNextBid(state.lot)) return false;
  if (amount > maxBidFor(p)) return false;
  return true;
}

export function placeBid(state: TftAuctionState, playerId: string, amount: number): TftAuctionState {
  if (!canBid(state, playerId, amount) || !state.lot) return state;
  return {
    ...state,
    lot: {
      ...state.lot,
      bid: amount,
      bidderId: playerId,
    },
  };
}

export function passLot(state: TftAuctionState, playerId: string): TftAuctionState {
  if (state.done || !state.lot) return state;
  if (state.lot.bidderId === playerId) return state;
  if (state.lot.passed.includes(playerId)) return state;
  return {
    ...state,
    lot: {
      ...state.lot,
      passed: [...state.lot.passed, playerId],
    },
  };
}

/** Retorna true quando ninguém mais pode ou quer dar lance neste lote (pode fechar na hora!). */
export function isLotSettled(state: TftAuctionState): boolean {
  if (!state.lot) return true;
  const lot = state.lot;
  const nextMin = minNextBid(lot);
  for (const p of state.players) {
    if (p.team.length >= TFT_AUCTION_TEAM_SIZE) continue;
    if (p.id === lot.bidderId) continue;
    if (lot.passed.includes(p.id)) continue;
    if (maxBidFor(p) >= nextMin) return false;
  }
  return true;
}

export function resolveCurrentLot(state: TftAuctionState, pool: readonly Character[]): TftAuctionState {
  if (state.done || !state.lot) return state;
  const lot = state.lot;

  const players = state.players.map((p) => {
    if (p.id !== lot.bidderId) return p;
    return {
      ...p,
      gold: Math.max(0, p.gold - lot.bid),
      team: [...p.team, lot.char],
    };
  });

  const history: TftAuctionHistoryItem[] = [
    { lotIndex: lot.index, char: lot.char, winnerId: lot.bidderId, price: lot.bidderId ? lot.bid : 0 },
    ...state.history,
  ];

  const everyoneFull = players.every((p) => p.team.length >= TFT_AUCTION_TEAM_SIZE);
  const nextIndex = lot.index + 1;

  if (everyoneFull) {
    return { ...state, players, history, lot: null, done: true };
  }

  if (nextIndex >= state.deck.length) {
    // Acabaram os 50 lotes: Chorinho completa quem ainda não tem 3 cartas com Tiriça/Comum
    const rng = mulberry32(hashSeed(`chorinho:${state.seed}`));
    const ownedIds = new Set(players.flatMap((p) => p.team.map((c) => c.id)));
    const spares = shuffle(
      pool.filter((c) => !ownedIds.has(c.id) && (tierOf(c.ovr) === 'tirica' || tierOf(c.ovr) === 'comum')),
      rng,
    );
    let si = 0;
    const chorinho: { playerId: string; char: Character }[] = [];
    const filled = players.map((p) => {
      const team = [...p.team];
      while (team.length < TFT_AUCTION_TEAM_SIZE && si < spares.length) {
        const c = spares[si++];
        team.push(c);
        chorinho.push({ playerId: p.id, char: c });
      }
      return { ...p, team };
    });
    return { ...state, players: filled, history, lot: null, done: true, chorinho };
  }

  return {
    ...state,
    players,
    history,
    lot: {
      index: nextIndex,
      char: state.deck[nextIndex],
      bid: 0,
      bidderId: null,
      passed: [],
    },
  };
}

/** Valor máximo que um bot aceita pagar numa carta dentro da economia de 30 de ouro. */
export function botMaxValuation(player: TftAuctionPlayer, char: Character, state: TftAuctionState): number {
  const cap = maxBidFor(player);
  if (cap < TFT_AUCTION_MIN_BID) return 0;

  const rng = mulberry32(hashSeed(`val:${state.seed}:${player.id}:${char.id}`));
  const tier = tierOf(char.ovr);
  const baseByTier: Record<Tier, [number, number]> = {
    tirica: [2, 5],
    comum: [5, 9],
    raro: [9, 14],
    lendario: [14, 20],
  };
  const [lo, hi] = baseByTier[tier];
  let val = lo + rng() * (hi - lo);

  // Bônus se ativa sinergia com carta que o bot já tem!
  const sameClassCount = player.team.filter((c) => c.classe === char.classe).length;
  if (sameClassCount === 1) val += 3.2;
  else if (sameClassCount === 2) val += 2.4;

  // Se o baralho está acabando e o bot ainda precisa de cartas, fica mais agressivo
  const lotsLeft = state.lot ? state.deck.length - state.lot.index : 0;
  const slotsLeft = TFT_AUCTION_TEAM_SIZE - player.team.length;
  if (lotsLeft <= slotsLeft * 3 + 4) val += 5;

  // Bots às vezes preferem guardar um pouco de ouro pro TFT
  const greedyFactor = 0.88 + rng() * 0.22;
  return Math.min(cap, Math.max(TFT_AUCTION_MIN_BID, Math.round(val * greedyFactor)));
}

/** Escolhe a próxima ação de um bot neste lote (dar lance ou passar). */
export function stepBotDecision(state: TftAuctionState): { state: TftAuctionState; action: 'bid' | 'pass' | 'none'; actorId?: string } {
  if (state.done || !state.lot) return { state, action: 'none' };
  const lot = state.lot;
  const nextMin = minNextBid(lot);

  const candidates = state.players.filter(
    (p) =>
      p.bot &&
      p.team.length < TFT_AUCTION_TEAM_SIZE &&
      p.id !== lot.bidderId &&
      !lot.passed.includes(p.id),
  );
  if (candidates.length === 0) return { state, action: 'none' };

  // Ordena quem valoriza mais a carta primeiro
  const scored = candidates
    .map((p) => ({ p, maxVal: botMaxValuation(p, lot.char, state) }))
    .sort((a, b) => b.maxVal - a.maxVal);

  const best = scored[0];
  if (best.maxVal >= nextMin && canBid(state, best.p.id, nextMin)) {
    return { state: placeBid(state, best.p.id, nextMin), action: 'bid', actorId: best.p.id };
  }

  // Ninguém quer pagar o próximo lance: marca um bot como "passou" para acelerar o fechamento
  const passer = scored[scored.length - 1].p;
  return { state: passLot(state, passer.id), action: 'pass', actorId: passer.id };
}

/** Resolve o restante do leilão instantaneamente (para o botão "Pular leilão"). */
export function autoCompleteTftAuction(initial: TftAuctionState, pool: readonly Character[]): TftAuctionState {
  let s = initial;
  // Trata temporariamente o humano como bot para completar o time dele de forma inteligente
  const humanIds = new Set(s.players.filter((p) => !p.bot).map((p) => p.id));
  s = { ...s, players: s.players.map((p) => ({ ...p, bot: true })) };

  let guard = 0;
  while (!s.done && s.lot && guard < 2000) {
    guard++;
    if (isLotSettled(s)) {
      s = resolveCurrentLot(s, pool);
    } else {
      const res = stepBotDecision(s);
      if (res.action === 'none') s = resolveCurrentLot(s, pool);
      else s = res.state;
    }
  }

  return {
    ...s,
    players: s.players.map((p) => ({ ...p, bot: !humanIds.has(p.id) })),
  };
}
