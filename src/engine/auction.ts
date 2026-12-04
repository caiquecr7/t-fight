// Leilão: estado imutável + funções puras. O "agora" vem de fora, então o mesmo código
// roda no navegador (protótipo) e, depois, no servidor da sala.

import { CLASSES, TIER_RANGE, type ClassId } from './classes';
import type { Character } from './characters';
import { getFormation, type TeamSize } from './formations';
import { mulberry32, randInt, shuffle } from './rng';

export type { TeamSize };

export interface AuctionConfig {
  teamSize: TeamSize;
  budget: number;
  lotMs: number;
  extendMs: number;
  /** Pausa entre lotes, para mostrar quem arrematou. */
  gapMs: number;
}

export const DEFAULT_CONFIG: Omit<AuctionConfig, 'teamSize'> = { budget: 100, lotMs: 10_000, extendMs: 3_000, gapMs: 2_200 };

export interface Owned {
  char: Character;
  preco: number;
  reserva: boolean;
  /** Índice da vaga na formação. */
  slot: number;
}

export interface AuctionPlayer {
  id: string;
  nome: string;
  bot: boolean;
  saldo: number;
  formacao: string;
  time: Owned[];
}

export interface Bid {
  playerId: string;
  valor: number;
  /** Quanto faltava no relógio quando o lance foi dado. */
  restante: number;
}

export type CloseReason = 'tempo' | 'todos-passaram' | 'sem-interessados';

export interface Sale {
  char: Character;
  playerId: string | null;
  valor: number;
  motivo: CloseReason;
  lanceRestante: number | null;
}

export interface AuctionState {
  config: AuctionConfig;
  players: AuctionPlayer[];
  lots: Character[];
  lotIndex: number;
  bid: Bid | null;
  lotStartsAt: number;
  lotEndsAt: number;
  passed: string[];
  status: 'rodando' | 'encerrado';
  versao: number;
  vendas: Sale[];
  pool: Character[];
  seed: number;
}

export function lotCount(teamSize: TeamSize, players: number): number {
  return (teamSize === 5 ? 8 : 5) * players;
}

export function createAuction(
  teamSize: TeamSize,
  people: { id: string; nome: string; bot: boolean; formacao: string }[],
  pool: Character[],
  seed: number,
  now: number,
  overrides: Partial<Omit<AuctionConfig, 'teamSize'>> = {},
): AuctionState {
  const config: AuctionConfig = { teamSize, ...DEFAULT_CONFIG, ...overrides };
  const rng = mulberry32(seed);
  const lots = shuffle(rng, pool).slice(0, Math.min(pool.length, lotCount(teamSize, people.length)));
  const s: AuctionState = {
    config,
    players: people.map((p) => ({ ...p, saldo: config.budget, time: [] })),
    lots,
    lotIndex: 0,
    bid: null,
    lotStartsAt: now + config.gapMs,
    lotEndsAt: now + config.gapMs + config.lotMs,
    passed: [],
    status: 'rodando',
    versao: 0,
    vendas: [],
    pool,
    seed,
  };
  return skipDeadLots(s);
}

export const player = (s: AuctionState, id: string) => s.players.find((p) => p.id === id);
export const freeSlots = (s: AuctionState, p: AuctionPlayer) => s.config.teamSize - p.time.length;
export const currentLot = (s: AuctionState): Character | undefined => s.lots[s.lotIndex];
export const minBid = (s: AuctionState) => (s.bid ? s.bid.valor + 1 : 1);
export const lotOpen = (s: AuctionState, now: number) => s.status === 'rodando' && now >= s.lotStartsAt && now < s.lotEndsAt;

/** Lance máximo = saldo - (vagas livres - 1): guarda R$1 para cada outra vaga. */
export function maxBid(s: AuctionState, playerId: string): number {
  const p = player(s, playerId);
  if (!p) return 0;
  const vagas = freeSlots(s, p);
  if (vagas <= 0) return 0;
  return Math.max(0, p.saldo - (vagas - 1));
}

/** Vaga livre da formação para essa classe, ou -1. */
export function openSlot(p: AuctionPlayer, classe: ClassId): number {
  const taken = new Set(p.time.map((o) => o.slot));
  return getFormation(p.formacao).slots.findIndex((sl, i) => sl.classe === classe && !taken.has(i));
}

/** Ainda pode disputar o lote atual: tem vaga da classe, dinheiro, não passou e não é quem está levando. */
export function canStillBid(s: AuctionState, p: AuctionPlayer): boolean {
  const lot = currentLot(s);
  if (!lot || s.status !== 'rodando') return false;
  if (s.passed.includes(p.id) || s.bid?.playerId === p.id) return false;
  return openSlot(p, lot.classe) >= 0 && maxBid(s, p.id) >= minBid(s);
}

const interested = (s: AuctionState, p: AuctionPlayer, lot: Character) => openSlot(p, lot.classe) >= 0 && maxBid(s, p.id) >= 1;

export type ActionResult = { ok: true; state: AuctionState } | { ok: false; erro: string };

function checkTurn(s: AuctionState, playerId: string, now: number, lotIndex: number): { p: AuctionPlayer } | { erro: string } {
  if (s.status !== 'rodando') return { erro: 'O leilão acabou.' };
  if (lotIndex !== s.lotIndex) return { erro: 'Esse lote já passou.' };
  if (now < s.lotStartsAt) return { erro: 'O lote ainda não abriu.' };
  if (now >= s.lotEndsAt) return { erro: 'O tempo do lote acabou.' };
  const p = player(s, playerId);
  if (!p) return { erro: 'Jogador não está na sala.' };
  if (freeSlots(s, p) <= 0) return { erro: 'Seu time já está completo.' };
  if (s.passed.includes(playerId)) return { erro: 'Você passou neste lote.' };
  return { p };
}

export function placeBid(s: AuctionState, playerId: string, valor: number, now: number, lotIndex = s.lotIndex): ActionResult {
  const t = checkTurn(s, playerId, now, lotIndex);
  if ('erro' in t) return { ok: false, erro: t.erro };
  const lot = currentLot(s)!;
  if (openSlot(t.p, lot.classe) < 0) return { ok: false, erro: `Sua formação não tem vaga livre de ${CLASSES[lot.classe].nome}.` };
  if (!Number.isInteger(valor)) return { ok: false, erro: 'O lance precisa ser um valor inteiro.' };
  if (s.bid?.playerId === playerId) return { ok: false, erro: 'Você já tem o maior lance.' };
  if (valor < minBid(s)) return { ok: false, erro: `O lance mínimo é R$${minBid(s)}.` };
  const max = maxBid(s, playerId);
  if (valor > max) return { ok: false, erro: `Seu lance máximo é R$${max}.` };
  return {
    ok: true,
    state: {
      ...s,
      bid: { playerId, valor, restante: s.lotEndsAt - now },
      lotEndsAt: Math.max(s.lotEndsAt, now + s.config.extendMs),
      versao: s.versao + 1,
    },
  };
}

/** Passar: sai da disputa deste lote (não volta). */
export function passLot(s: AuctionState, playerId: string, now: number, lotIndex = s.lotIndex): ActionResult {
  const t = checkTurn(s, playerId, now, lotIndex);
  if ('erro' in t) return { ok: false, erro: t.erro };
  if (s.bid?.playerId === playerId) return { ok: false, erro: 'Você está levando este lote.' };
  return { ok: true, state: { ...s, passed: [...s.passed, playerId], versao: s.versao + 1 } };
}

/** Ninguém além de quem está levando pode mais dar lance: o lote fecha na hora. */
export const settled = (s: AuctionState) => !s.players.some((p) => canStillBid(s, p));

/** Fecha o lote se o tempo acabou ou se todos passaram. Chamado a cada tique do relógio. */
export function tick(s: AuctionState, now: number): AuctionState {
  if (s.status !== 'rodando' || now < s.lotStartsAt) return s;
  if (now >= s.lotEndsAt) return closeLot(s, now, 'tempo');
  if (settled(s)) return closeLot(s, now, 'todos-passaram');
  return s;
}

function closeLot(s: AuctionState, now: number, motivo: CloseReason): AuctionState {
  const lot = currentLot(s)!;
  let players = s.players;
  let venda: Sale = { char: lot, playerId: null, valor: 0, motivo, lanceRestante: null };
  if (s.bid) {
    const { playerId, valor, restante } = s.bid;
    players = players.map((p) =>
      p.id === playerId
        ? { ...p, saldo: p.saldo - valor, time: [...p.time, { char: lot, preco: valor, reserva: false, slot: openSlot(p, lot.classe) }] }
        : p,
    );
    venda = { char: lot, playerId, valor, motivo, lanceRestante: restante };
  }
  const next: AuctionState = {
    ...s,
    players,
    vendas: [...s.vendas, venda],
    lotIndex: s.lotIndex + 1,
    bid: null,
    passed: [],
    lotStartsAt: now + s.config.gapMs,
    lotEndsAt: now + s.config.gapMs + s.config.lotMs,
    versao: s.versao + 1,
  };
  return skipDeadLots(next);
}

/** Pula lotes que ninguém pode comprar (sem vaga da classe ou sem saldo) e encerra quando acabar. */
function skipDeadLots(s: AuctionState): AuctionState {
  let next = s;
  while (next.lotIndex < next.lots.length && next.players.some((p) => freeSlots(next, p) > 0)) {
    const lot = currentLot(next)!;
    if (next.players.some((p) => interested(next, p, lot))) return next;
    next = {
      ...next,
      vendas: [...next.vendas, { char: lot, playerId: null, valor: 0, motivo: 'sem-interessados', lanceRestante: null }],
      lotIndex: next.lotIndex + 1,
    };
  }
  return finish(next);
}

/** Troca de formação durante o leilão: só se os lutadores já comprados couberem nas vagas da própria classe. */
export function setFormation(s: AuctionState, playerId: string, formacao: string): ActionResult {
  const p = player(s, playerId);
  if (!p) return { ok: false, erro: 'Jogador não está na sala.' };
  const f = getFormation(formacao);
  if (f.size !== s.config.teamSize) return { ok: false, erro: 'Essa formação é de outro tamanho de time.' };
  const used = new Set<number>();
  const time: Owned[] = [];
  for (const o of p.time) {
    const i = f.slots.findIndex((sl, k) => sl.classe === o.char.classe && !used.has(k));
    if (i < 0) return { ok: false, erro: `${f.nome} não tem vaga para ${o.char.nome} (${CLASSES[o.char.classe].nome}).` };
    used.add(i);
    time.push({ ...o, slot: i });
  }
  return {
    ok: true,
    state: { ...s, players: s.players.map((x) => (x.id === playerId ? { ...x, formacao, time } : x)), versao: s.versao + 1 },
  };
}

/** Fim do leilão: vagas vazias recebem, de graça, personagens não vendidos (da mesma classe, se houver) com OVR de Reserva. */
export function finish(s: AuctionState): AuctionState {
  const rng = mulberry32(s.seed ^ 0x5eed);
  const sold = new Set(s.players.flatMap((p) => p.time.map((o) => o.char.id)));
  const leftovers = shuffle(rng, s.pool.filter((c) => !sold.has(c.id)));
  const [min, max] = TIER_RANGE.reserva;
  const players = s.players.map((p) => {
    const time = p.time.slice();
    const taken = new Set(time.map((o) => o.slot));
    getFormation(p.formacao).slots.forEach((sl, i) => {
      if (taken.has(i) || !leftovers.length) return;
      const k = Math.max(0, leftovers.findIndex((c) => c.classe === sl.classe));
      const [base] = leftovers.splice(k, 1);
      time.push({ char: { ...base, ovr: randInt(rng, min, max) }, preco: 0, reserva: true, slot: i });
    });
    return { ...p, time: time.sort((a, b) => a.slot - b.slot) };
  });
  return { ...s, players, status: 'encerrado', bid: null, passed: [], versao: s.versao + 1 };
}
