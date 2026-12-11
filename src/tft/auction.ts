// Motor do Leilão Inicial do T-Fight TFT:
// 50 cartas no baralho, 30 de ouro por jogador, cada jogador monta 3 cartas iniciais.
// O ouro que sobrar do leilão vai direto para o bolso do jogador na fase TFT!

import type { Character } from '../engine/characters';
import { tierOf, type Tier } from '../engine/classes';
import { hashSeed, mulberry32 } from '../engine/rng';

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
  /** Elenco fechado desta partida (28 personagens: 8 Tiriça, 8 Comum, 7 Raro, 5 Lendário). */
  matchRoster: Character[];
  deck: Character[];
  lot: TftAuctionLot | null;
  done: boolean;
  chorinho: { playerId: string; char: Character }[];
  history: TftAuctionHistoryItem[];
  seed: number;
}

export const MATCH_ROSTER_QUOTAS: Record<Tier, number> = {
  tirica: 8,
  comum: 8,
  raro: 7,
  lendario: 5,
};

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Sorteia o elenco fechado da partida (36 personagens únicos: 12 Tiriça, 10 Comum, 8 Raro, 6 Lendário). */
export function buildMatchRoster(pool: readonly Character[], seed = Date.now()): Character[] {
  const rng = mulberry32(hashSeed(`tft-roster:${seed}`));
  const byTier: Record<Tier, Character[]> = {
    tirica: [],
    comum: [],
    raro: [],
    lendario: [],
  };
  for (const c of pool) byTier[tierOf(c.ovr)].push(c);

  const roster: Character[] = [];
  const used = new Set<string>();

  for (const tier of ['lendario', 'raro', 'comum', 'tirica'] as Tier[]) {
    const picked = shuffle(byTier[tier], rng).slice(0, MATCH_ROSTER_QUOTAS[tier]);
    for (const c of picked) {
      roster.push(c);
      used.add(c.id);
    }
  }

  return shuffle(roster, rng);
}

/** Monta o baralho de 50 lotes do leilão a partir do elenco fechado de 36 personagens da partida. */
export function buildTftAuctionDeck(roster: readonly Character[], size = TFT_AUCTION_DECK_SIZE, seed = Date.now()): Character[] {
  const rng = mulberry32(hashSeed(`tft-deck:${seed}`));
  const base = [...roster];
  // Completa de 36 até 50 lotes com cópias extras de Tiriça/Comum/Raro do próprio elenco (permite até pares cedo!)
  const extraPool = shuffle(
    roster.filter((c) => tierOf(c.ovr) !== 'lendario'),
    rng,
  );
  const deck = [...base];
  for (let i = 0; deck.length < size && extraPool.length > 0; i++) {
    deck.push(extraPool[i % extraPool.length]);
  }
  return shuffle(deck.slice(0, size), rng);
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
  const matchRoster = buildMatchRoster(pool, seed);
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
