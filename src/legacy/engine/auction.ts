// Leilão: estado imutável + funções puras. O "agora" vem de fora, então o mesmo código
// roda no navegador (protótipo) e, depois, no servidor da sala.

import { CLASS_IDS, CLASSES, tierOf, type ClassId, type Tier } from '../../core/classes';
import type { Character } from '../../core/characters';
import { fitsStrictly, formationsFor, getFormation, LIVRE, type Formation, type TeamSize } from './formations';
import { mulberry32, pick, shuffle } from '../../core/rng';

export type { TeamSize };

/**
 * 'formacao': cada um escolhe uma formação e preenche as vagas. 'livre': sem formação, cada um monta o
 * time que quiser até o limite e, com o time cheio, pode comprar outro lutador e substituir um dos seus.
 */
export type Modo = 'formacao' | 'livre';

export interface AuctionConfig {
  teamSize: TeamSize;
  modo: Modo;
  budget: number;
  lotMs: number;
  extendMs: number;
  /** Pausa entre lotes, para mostrar quem arrematou. */
  gapMs: number;
  /** Chorinho: tempo para quem ganhou escolher quem sai do time (depois, sai o de menor OVR). */
  swapMs: number;
  /** Fim dos lotes com lutador ganho sem vaga: depois disso o jogo põe o lutador numa vaga sozinho. */
  reservaMs: number;
}

export const DEFAULT_CONFIG: Omit<AuctionConfig, 'teamSize'> = { modo: 'formacao', budget: 100, lotMs: 10_000, extendMs: 3_000, gapMs: 2_200, swapMs: 12_000, reservaMs: 20_000 };

/** Alguém ganhou o lote com o time cheio (Chorinho ou modo livre) e está escolhendo quem sai. */
export interface PendingSwap {
  playerId: string;
  char: Character;
  valor: number;
  motivo: CloseReason;
  lanceRestante: number;
  /** Quem pode sair: as vagas da classe do lote na formação (no modo livre, qualquer vaga). */
  opcoes: number[];
  /** Vaga que sai se o tempo acabar: a do menor OVR. */
  padrao: number;
  prazo: number;
}

export interface Owned {
  char: Character;
  preco: number;
  tirica: boolean;
  /**
   * Índice da vaga na formação. `null`: lutador ganho no leilão que ainda não foi posto em campo
   * (fica na reserva até o jogador escolher a formação e clicar na vaga dele).
   */
  slot: number | null;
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
  /** Chorinho: lutador que o comprador tirou do time para abrir a vaga. */
  substituiu?: Character | null;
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
  /** 'leilao' = lotes normais; 'chorinho' = rodadas extras no fim, depois dos Tiriças, em que todos podem trocar lutadores. */
  fase: 'leilao' | 'chorinho';
  /** Lotes do Chorinho, anexados ao fim de `lots` quando o leilão normal acaba (rodada de cada um). */
  chorinho: { inicio: number; rodadas: number[] } | null;
  /** Troca do Chorinho esperando a escolha do vencedor; o próximo lote só abre depois dela. */
  troca: PendingSwap | null;
  /** Desde quando o leilão (sem lotes abertos) espera alguém escolher a vaga do lutador ganho; null se não espera. */
  esperaDesde: number | null;
}

/**
 * Chance de cada nível aparecer no Chorinho. No leilão normal os lotes saem do pool como ele é
 * (~60% comuns, ~30% raros, ~10% lendários); no Chorinho os altos aparecem pouco de propósito:
 * quem guardou dinheiro e não arriscou no leilão fica, quase sempre, com comuns.
 */
export const CHORINHO_ODDS: [Tier, number][] = [
  ['comum', 0.8],
  ['raro', 0.16],
  ['lendario', 0.04],
];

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
    players: people.map((p) => ({ ...p, formacao: config.modo === 'livre' ? LIVRE : p.formacao, saldo: config.budget, time: [] })),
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
    fase: 'leilao',
    chorinho: null,
    troca: null,
    esperaDesde: null,
  };
  return skipDeadLots(s, now);
}

export const player = (s: AuctionState, id: string) => s.players.find((p) => p.id === id);
export const freeSlots = (s: AuctionState, p: AuctionPlayer) => s.config.teamSize - p.time.length;
export const currentLot = (s: AuctionState): Character | undefined => s.lots[s.lotIndex];
export const minBid = (s: AuctionState) => (s.bid ? s.bid.valor + 1 : 1);
export const modoLivre = (s: AuctionState) => s.config.modo === 'livre';
/** Quem ganhar um lote agora precisa tirar um lutador: no Chorinho, ou com o time cheio no modo livre. */
export const precisaTrocar = (s: AuctionState, p: AuctionPlayer) => s.fase === 'chorinho' || (modoLivre(s) && freeSlots(s, p) <= 0);
export const lotOpen = (s: AuctionState, now: number) => s.status === 'rodando' && now >= s.lotStartsAt && now < s.lotEndsAt;
/** Pausa antes do primeiro lote do Chorinho: o último resultado, a porta fechada com os Tiriças e a porta abrindo. */
export const chorinhoPausa = (c: AuctionConfig) => c.gapMs * 5;

/** Lutador ganho que ainda espera a escolha da vaga (reserva), ou undefined. */
export const reservaDe = (p: AuctionPlayer): Owned | undefined => p.time.find((o) => o.slot === null);

/**
 * Lance máximo. No leilão normal = saldo - (vagas livres - 1): guarda R$1 para cada outra vaga.
 * No Chorinho, e com o time cheio no modo livre, vale o saldo inteiro.
 */
export function maxBid(s: AuctionState, playerId: string): number {
  const p = player(s, playerId);
  if (!p) return 0;
  if (s.fase === 'chorinho') return p.saldo;
  const vagas = freeSlots(s, p);
  if (vagas <= 0) return modoLivre(s) ? p.saldo : 0;
  return Math.max(0, p.saldo - (vagas - 1));
}

/** Vagas que podem ser trocadas por um lote dessa classe: as da classe na formação; no modo livre, qualquer uma. */
export function opcoesDeTroca(p: AuctionPlayer, classe: ClassId): number[] {
  if (p.formacao === LIVRE) return p.time.flatMap((o) => (o.slot === null ? [] : [o.slot]));
  return getFormation(p.formacao).slots.flatMap((sl, i) => (sl.classe === classe ? [i] : []));
}

/** Quem sai por padrão (menor OVR) se o jogador ganhar um lote dessa classe e precisar trocar: a vaga dele, ou -1. */
export function replaceSlot(p: AuctionPlayer, classe: ClassId): number {
  const ovrAt = new Map(p.time.map((o) => [o.slot, o.char.ovr]));
  let best = -1;
  for (const i of opcoesDeTroca(p, classe)) if (best < 0 || (ovrAt.get(i) ?? 0) < (ovrAt.get(best) ?? 0)) best = i;
  return best;
}

/** Quem sai por padrão (menor OVR) se o jogador ganhar este lote e não escolher outro. */
export function replacedBy(s: AuctionState, p: AuctionPlayer, classe: ClassId): Owned | undefined {
  if (!precisaTrocar(s, p)) return undefined;
  const i = replaceSlot(p, classe);
  return p.time.find((o) => o.slot === i);
}

/**
 * Pode ganhar um lutador desta classe? No leilão normal qualquer classe serve: só não entra quem já
 * está com o time completo (o lutador de classe sem vaga na formação joga fora de posição). No Chorinho
 * o time está completo, então vale quem tem um lutador da classe para trocar. No modo livre sempre pode:
 * com o time cheio, troca por qualquer um.
 */
export function temVagaNoTime(s: AuctionState, p: AuctionPlayer, classe: ClassId): boolean {
  if (s.fase === 'chorinho') return replaceSlot(p, classe) >= 0;
  return modoLivre(s) || freeSlots(s, p) > 0;
}

/** Ainda pode disputar o lote atual: cabe o lutador, dinheiro, não passou, não é quem está levando e não tem reserva sem vaga. */
export function canStillBid(s: AuctionState, p: AuctionPlayer): boolean {
  const lot = currentLot(s);
  if (!lot || s.status !== 'rodando') return false;
  if (s.passed.includes(p.id) || s.bid?.playerId === p.id) return false;
  if (reservaDe(p)) return false;
  return temVagaNoTime(s, p, lot.classe) && maxBid(s, p.id) >= minBid(s);
}

const interested = (s: AuctionState, p: AuctionPlayer, lot: Character) => !reservaDe(p) && temVagaNoTime(s, p, lot.classe) && maxBid(s, p.id) >= 1;

export type ActionResult = { ok: true; state: AuctionState } | { ok: false; erro: string };

function checkTurn(s: AuctionState, playerId: string, now: number, lotIndex: number): { p: AuctionPlayer } | { erro: string } {
  if (s.status !== 'rodando') return { erro: 'O leilão acabou.' };
  if (lotIndex !== s.lotIndex) return { erro: 'Esse lote já passou.' };
  if (now < s.lotStartsAt) return { erro: 'O lote ainda não abriu.' };
  if (now >= s.lotEndsAt) return { erro: 'O tempo do lote acabou.' };
  const p = player(s, playerId);
  if (!p) return { erro: 'Jogador não está na sala.' };
  if (!modoLivre(s) && s.fase === 'leilao' && freeSlots(s, p) <= 0) return { erro: 'Seu time já está completo.' };
  if (s.passed.includes(playerId)) return { erro: 'Você passou neste lote.' };
  return { p };
}

export function placeBid(s: AuctionState, playerId: string, valor: number, now: number, lotIndex = s.lotIndex): ActionResult {
  const quem = player(s, playerId);
  const pendente = quem ? reservaDe(quem) : undefined;
  if (pendente) return { ok: false, erro: `Escolha a vaga de ${pendente.char.nome} antes de dar outro lance.` };
  const t = checkTurn(s, playerId, now, lotIndex);
  if ('erro' in t) return { ok: false, erro: t.erro };
  const lot = currentLot(s)!;
  if (!temVagaNoTime(s, t.p, lot.classe)) return { ok: false, erro: `Sua formação não tem ${CLASSES[lot.classe].nome} para trocar no Chorinho.` };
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

/**
 * Põe o lutador ganho (reserva) numa vaga livre da formação atual do jogador.
 * Vaga de outra classe vale: o lutador joga fora de posição (90% do OVR). Quem quer outra formação troca antes com setFormation.
 */
export function placeReserve(s: AuctionState, playerId: string, slot: number, now: number): ActionResult {
  const p = player(s, playerId);
  if (!p) return { ok: false, erro: 'Jogador não está na sala.' };
  if (s.status !== 'rodando' || s.fase !== 'leilao') return { ok: false, erro: 'Agora não dá para posicionar lutador.' };
  const r = reservaDe(p);
  if (!r) return { ok: false, erro: 'Você não tem lutador esperando vaga.' };
  const f = getFormation(p.formacao);
  if (!Number.isInteger(slot) || !f.slots[slot]) return { ok: false, erro: 'Essa vaga não existe na sua formação.' };
  if (p.time.some((o) => o.slot === slot)) return { ok: false, erro: 'Essa vaga já está ocupada.' };
  const time = porVaga(p.time.map((o) => (o === r ? { ...o, slot } : o)));
  return {
    ok: true,
    state: skipDeadLots(
      {
        ...s,
        players: s.players.map((x) => (x.id === playerId ? { ...x, time } : x)),
        esperaDesde: null,
        versao: s.versao + 1,
      },
      now,
    ),
  };
}

/** Ninguém além de quem está levando pode mais dar lance: o lote fecha na hora. */
export const settled = (s: AuctionState) => !s.players.some((p) => canStillBid(s, p));

/** Fecha o lote se o tempo acabou ou se todos passaram. Chamado a cada tique do relógio. */
export function tick(s: AuctionState, now: number): AuctionState {
  if (s.status !== 'rodando') return s;
  if (s.troca) return now >= s.troca.prazo ? resolveSwap(s, s.troca.padrao, now) : s;
  // Sem lote aberto: o leilão espera a vaga do último lutador ganho, mas não para sempre.
  if (!currentLot(s)) {
    if (s.esperaDesde === null) return { ...s, esperaDesde: now, versao: s.versao + 1 };
    if (now - s.esperaDesde < s.config.reservaMs) return s;
    return s.players.reduce((acc, p) => (reservaDe(p) ? autoPlace(acc, p.id, now) : acc), s);
  }
  if (now < s.lotStartsAt) return s;
  if (now >= s.lotEndsAt) return closeLot(s, now, 'tempo');
  if (settled(s)) return closeLot(s, now, 'todos-passaram');
  return s;
}

/** O vencedor com o time cheio escolhe quem sai (no Chorinho com formação, um da classe do lote). */
export function chooseSwap(s: AuctionState, playerId: string, slot: number, now: number): ActionResult {
  const t = s.troca;
  if (!t || s.status !== 'rodando') return { ok: false, erro: 'Não há troca para escolher.' };
  if (t.playerId !== playerId) return { ok: false, erro: 'Quem escolhe é quem ganhou o lote.' };
  if (!t.opcoes.includes(slot)) return { ok: false, erro: 'Esse lutador não pode sair por este lote.' };
  return { ok: true, state: resolveSwap(s, slot, now) };
}

/** Põe o lutador ganho na vaga escolhida; quem estava nela sai do time (e do jogo). */
function resolveSwap(s: AuctionState, slot: number, now: number): AuctionState {
  const t = s.troca!;
  let substituiu: Character | null = null;
  const players = s.players.map((p) => {
    if (p.id !== t.playerId) return p;
    substituiu = p.time.find((o) => o.slot === slot)?.char ?? null;
    const time = porVaga([...p.time.filter((o) => o.slot !== slot), { char: t.char, preco: t.valor, tirica: false, slot }]);
    return { ...p, saldo: p.saldo - t.valor, time };
  });
  const venda: Sale = { char: t.char, playerId: t.playerId, valor: t.valor, motivo: t.motivo, lanceRestante: t.lanceRestante, substituiu };
  return skipDeadLots(
    {
      ...s,
      players,
      vendas: [...s.vendas, venda],
      troca: null,
      lotStartsAt: now + s.config.gapMs,
      lotEndsAt: now + s.config.gapMs + s.config.lotMs,
      versao: s.versao + 1,
    },
    now,
  );
}

function closeLot(s: AuctionState, now: number, motivo: CloseReason): AuctionState {
  const lot = currentLot(s)!;
  let players = s.players;
  let venda: Sale = { char: lot, playerId: null, valor: 0, motivo, lanceRestante: null };
  if (s.bid && precisaTrocar(s, player(s, s.bid.playerId)!)) {
    // Time cheio: o lote só entra depois que o vencedor escolhe quem sai.
    const { playerId, valor, restante } = s.bid;
    const p = player(s, playerId)!;
    const opcoes = opcoesDeTroca(p, lot.classe);
    const padrao = replaceSlot(p, lot.classe);
    const pending: AuctionState = {
      ...s,
      troca: { playerId, char: lot, valor, motivo, lanceRestante: restante, opcoes, padrao, prazo: now + s.config.swapMs },
      lotIndex: s.lotIndex + 1,
      bid: null,
      passed: [],
      lotStartsAt: now + s.config.swapMs + s.config.gapMs,
      lotEndsAt: now + s.config.swapMs + s.config.gapMs + s.config.lotMs,
      versao: s.versao + 1,
    };
    // Bot, ou só uma vaga da classe: não há o que escolher.
    return p.bot || opcoes.length === 1 ? resolveSwap(pending, padrao, now) : pending;
  }
  if (s.bid) {
    const { playerId, valor, restante } = s.bid;
    // O lutador entra na reserva: não ocupa vaga sozinho. Bot escolhe a formação e a vaga na hora;
    // gente escolhe depois (placeReserve), e o leilão espera por isso.
    players = players.map((p) => {
      if (p.id !== playerId) return p;
      const comprado: AuctionPlayer = { ...p, saldo: p.saldo - valor, time: [...p.time, { char: lot, preco: valor, tirica: false, slot: null }] };
      // Sem formação não há vaga para escolher: entra direto no time.
      if (modoLivre(s)) return { ...comprado, time: porVaga(comprado.time.map((o) => (o.slot === null ? { ...o, slot: vagaLivre(p) } : o))) };
      return p.bot ? encaixa(comprado, s.config.teamSize) : comprado;
    });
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
  return skipDeadLots(next, now);
}

/** Primeiro número de vaga ainda sem lutador. */
function vagaLivre(p: AuctionPlayer): number {
  const usadas = new Set(p.time.map((o) => o.slot));
  let i = 0;
  while (usadas.has(i)) i++;
  return i;
}

/**
 * Pula lotes que ninguém pode comprar (sem vaga possível ou sem saldo). Quando os lotes normais
 * acabam (ou todos completam o time), as vagas vazias viram Tiriça e começa o Chorinho; quando ele
 * acaba, encerra. Enquanto alguém tem lutador sem vaga, o leilão espera por essa escolha.
 */
function skipDeadLots(s: AuctionState, now: number): AuctionState {
  let next = s;
  for (;;) {
    if (next.fase === 'leilao') {
      const esperando = next.players.some((p) => reservaDe(p));
      // No modo livre, time cheio ainda compra: o leilão normal só acaba com os lotes.
      const acabou = next.lotIndex >= next.lots.length || (!modoLivre(next) && !esperando && !next.players.some((p) => freeSlots(next, p) > 0));
      if (acabou) {
        if (esperando) return next;
        next = startChorinho(next, now);
        continue;
      }
    } else if (next.lotIndex >= next.lots.length) return finish(next);
    const lot = currentLot(next)!;
    if (next.players.some((p) => interested(next, p, lot))) return next;
    next = {
      ...next,
      vendas: [...next.vendas, { char: lot, playerId: null, valor: 0, motivo: 'sem-interessados', lanceRestante: null }],
      lotIndex: next.lotIndex + 1,
    };
  }
}

/**
 * Põe a reserva de quem saiu da partida (ou de um bot): mantém a formação atual se ela comportar o
 * time; senão, usa a primeira que comportar. Não é usado quando o jogador está presente.
 */
export function autoPlace(s: AuctionState, playerId: string, now: number): AuctionState {
  const p = player(s, playerId);
  if (!p || !reservaDe(p)) return s;
  return skipDeadLots(
    {
      ...s,
      players: s.players.map((x) => (x.id === playerId ? encaixa(x, s.config.teamSize) : x)),
      esperaDesde: null,
      versao: s.versao + 1,
    },
    now,
  );
}

/** Formação e vaga automáticas (bots e quem saiu): a atual se couber, senão a primeira que comportar o time. */
function encaixa(p: AuctionPlayer, size: TeamSize): AuctionPlayer {
  const chars = p.time.map((o) => o.char);
  const atual = getFormation(p.formacao);
  const f = fitsStrictly(chars, atual) ? atual : formationsFor(size).find((x) => fitsStrictly(chars, x)) ?? atual;
  return { ...p, formacao: f.id, time: layout(p.time, f, true) };
}

/**
 * Reencaixa o time numa formação: quem já está em campo vai para a vaga da própria classe e, se não
 * houver, para uma vaga livre qualquer (fora de posição). Reservas ficam sem vaga, a não ser com
 * `comReservas` (aí entram na vaga livre da classe ou, na falta dela, em qualquer vaga livre).
 */
function layout(time: Owned[], f: Formation, comReservas: boolean): Owned[] {
  const usadas = new Set<number>();
  const vaga = (o: Owned, qualquer: boolean): number | null => {
    const i = f.slots.findIndex((sl, k) => (qualquer || sl.classe === o.char.classe) && !usadas.has(k));
    if (i < 0) return null;
    usadas.add(i);
    return i;
  };
  const out: Owned[] = time.map((o) => ({ ...o }));
  // Entram na formação: quem já está em campo e, com `comReservas`, a reserva (que fica por último).
  const entram = [...out.filter((o) => o.slot !== null), ...(comReservas ? out.filter((o) => o.slot === null) : [])];
  for (const o of entram) o.slot = vaga(o, false); // 1) cada um na vaga da própria classe
  for (const o of entram) if (o.slot === null) o.slot = vaga(o, true); // 2) quem ficou sem vaga da classe vai para o que sobrou
  return porVaga(out);
}

/** Ordena pela vaga; quem está na reserva (sem vaga) vai para o fim. */
const porVaga = (time: Owned[]): Owned[] => [...time].sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));

function rollTier(rng: () => number): Tier {
  let r = rng();
  for (const [tier, chance] of CHORINHO_ODDS) {
    if (r < chance) return tier;
    r -= chance;
  }
  return 'comum';
}

/**
 * Fim do leilão normal: as vagas vazias da formação atual de cada um viram Tiriça e começa o
 * Chorinho. Todos podem dar lance nele, mesmo com o time completo: quem ganha troca o pior
 * lutador daquela classe no próprio time (Tiriça primeiro, por ter o menor OVR).
 * Cada rodada leiloa um lutador de cada classe que aparece em alguma formação, com nível sorteado
 * por CHORINHO_ODDS entre os personagens que sobraram. Há tantas rodadas quanto o maior número de
 * Tiriças de uma mesma classe num time (no mínimo uma).
 */
function startChorinho(s0: AuctionState, now: number): AuctionState {
  const s = fillTiricas(s0);
  const rng = mulberry32(s.seed ^ 0xc0c0);
  const livre = modoLivre(s);
  // Modo livre: qualquer lutador entra no lugar de qualquer um, então basta uma rodada com todas as classes.
  const classes = new Set(livre ? CLASS_IDS : s.players.flatMap((p) => getFormation(p.formacao).slots.map((sl) => sl.classe)));
  let total = 1;
  for (const p of livre ? [] : s.players) {
    const slots = getFormation(p.formacao).slots;
    for (const classe of classes) total = Math.max(total, p.time.filter((o) => o.tirica && o.slot !== null && slots[o.slot].classe === classe).length);
  }
  const used = new Set(s.players.flatMap((p) => p.time.map((o) => o.char.id)));
  const lots: Character[] = [];
  const rodadas: number[] = [];
  for (let r = 1; r <= total; r++) {
    for (const classe of shuffle(rng, CLASS_IDS)) {
      if (!classes.has(classe)) continue;
      const left = s.pool.filter((c) => c.classe === classe && !used.has(c.id));
      // Sem ninguém do nível sorteado, cai para o próximo da lista (do mais comum ao mais raro).
      const rolled = rollTier(rng);
      const order = [rolled, ...CHORINHO_ODDS.map(([t]) => t).filter((t) => t !== rolled)];
      const options = order.map((t) => left.filter((c) => tierOf(c.ovr) === t)).find((l) => l.length);
      if (!options) continue;
      const char = options[Math.floor(rng() * options.length)];
      used.add(char.id);
      lots.push(char);
      rodadas.push(r);
    }
  }
  // A pausa conta de agora (a vaga do último lutador pode ter sido escolhida bem depois do último lote).
  const abre = now + chorinhoPausa(s.config);
  return {
    ...s,
    fase: 'chorinho',
    // Lotes normais que não chegaram a abrir (todos completaram o time antes) saem da lista.
    chorinho: { inicio: s.lotIndex, rodadas },
    lots: [...s.lots.slice(0, s.lotIndex), ...lots],
    lotStartsAt: abre,
    lotEndsAt: abre + s.config.lotMs,
  };
}

export type LotInfo =
  | { chorinho: false; lote: number; total: number }
  | { chorinho: true; rodada: number; rodadas: number; lote: number; total: number };

/** Posição do lote para a tela: "Lote 3 de 32" no leilão normal, rodada e lote no Chorinho. */
export function lotInfo(s: AuctionState, index: number): LotInfo {
  const ch = s.chorinho;
  if (!ch || index < ch.inicio) return { chorinho: false, lote: index + 1, total: ch ? ch.inicio : s.lots.length };
  const k = index - ch.inicio;
  const rodada = ch.rodadas[k] ?? ch.rodadas.at(-1) ?? 1;
  const antes = ch.rodadas.slice(0, k).filter((r) => r === rodada).length;
  return {
    chorinho: true,
    rodada,
    rodadas: ch.rodadas.at(-1) ?? 1,
    lote: antes + 1,
    total: ch.rodadas.filter((r) => r === rodada).length,
  };
}

/** O Chorinho está para começar: nenhum lote dele foi disputado ainda (só pulados) e estamos na pausa. */
export const chorinhoStarting = (s: AuctionState, now: number) =>
  !!s.chorinho && !s.troca && now < s.lotStartsAt && s.vendas.slice(s.chorinho.inicio).every((v) => v.motivo === 'sem-interessados');

/**
 * Troca de formação durante o leilão. Quem já está em campo é reencaixado (na vaga da própria classe,
 * se a formação tiver; senão, fora de posição); a reserva continua esperando vaga.
 */
export function setFormation(s: AuctionState, playerId: string, formacao: string): ActionResult {
  const p = player(s, playerId);
  if (!p) return { ok: false, erro: 'Jogador não está na sala.' };
  if (modoLivre(s)) return { ok: false, erro: 'Neste modo não há formação.' };
  if (s.fase !== 'leilao') return { ok: false, erro: 'No Chorinho a formação fica travada.' };
  const f = getFormation(formacao);
  if (f.size !== s.config.teamSize) return { ok: false, erro: 'Essa formação é de outro tamanho de time.' };
  return {
    ok: true,
    state: {
      ...s,
      players: s.players.map((x) => (x.id === playerId ? { ...x, formacao, time: layout(p.time, f, false) } : x)),
      versao: s.versao + 1,
    },
  };
}

/** Encerra o leilão. Se ainda houver vaga vazia (ex.: chamado direto), ela vira Tiriça. */
export function finish(s: AuctionState): AuctionState {
  return { ...fillTiricas(s), status: 'encerrado', bid: null, passed: [], troca: null, versao: s.versao + 1 };
}

/**
 * Vagas vazias da formação atual recebem, de graça, um Tiriça da classe da vaga: alguém que já é
 * Tiriça no pool (OVR 60 a 69), nunca de outra classe nem de nível maior rebaixado. Primeiro saem os
 * que ninguém tem; quando acabam, o mesmo Tiriça se repete em outro time (nunca duas vezes no mesmo).
 * No modo livre a classe é a que o time menos tem.
 * Reserva que ainda sobre aqui (o leilão normal não deveria encerrar com ela) é encaixada antes, para
 * o lutador não sumir do time.
 */
export function fillTiricas(s0: AuctionState): AuctionState {
  const s: AuctionState = { ...s0, players: s0.players.map((p) => (reservaDe(p) ? encaixa(p, s0.config.teamSize) : p)) };
  const rng = mulberry32(s.seed ^ 0x5eed);
  const tiricas = shuffle(rng, s.pool.filter((c) => tierOf(c.ovr) === 'tirica'));
  const emUso = new Set(s.players.flatMap((p) => p.time.map((o) => o.char.id)));
  const players = s.players.map((p) => {
    const time = p.time.slice();
    const taken = new Set(time.map((o) => o.slot));
    const vagas: (ClassId | null)[] = modoLivre(s) ? Array(s.config.teamSize).fill(null) : getFormation(p.formacao).slots.map((sl) => sl.classe);
    const quantos = (classe: ClassId) => time.filter((o) => o.char.classe === classe).length;
    vagas.forEach((vaga, i) => {
      if (taken.has(i)) return;
      const classe = vaga ?? shuffle(rng, CLASS_IDS).reduce((menos, c) => (quantos(c) < quantos(menos) ? c : menos));
      const daClasse = tiricas.filter((c) => c.classe === classe);
      if (!daClasse.length) return;
      // Só repete dentro do mesmo time se ele já tiver todos os Tiriças da classe (comprados e fora de posição).
      const novos = daClasse.filter((c) => !time.some((o) => o.char.id === c.id));
      const char = novos.find((c) => !emUso.has(c.id)) ?? pick(rng, novos.length ? novos : daClasse);
      emUso.add(char.id);
      time.push({ char, preco: 0, tirica: true, slot: i });
    });
    return { ...p, time: porVaga(time) };
  });
  return { ...s, players };
}
