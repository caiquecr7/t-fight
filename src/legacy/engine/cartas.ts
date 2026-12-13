// Cartas de poder: a etapa entre o Chorinho e o campeonato. Cada jogador pega em segredo uma de 5 cartas
// viradas e depois, um por vez (do time mais forte para o mais fraco), joga a sua ou a segura na manga.
// Quem joga uma carta fica com a vez até apertar "Passar a vez", para todos entenderem o que aconteceu.
// Estado imutável + funções puras, como o leilão: o "agora" vem de fora.

import type { AuctionPlayer, AuctionState, Modo, Owned } from './auction';
import { TIERS, tierOf, type Tier } from '../../core/classes';
import type { Character } from '../../core/characters';
import { hashSeed, mulberry32, pick, shuffle } from '../../core/rng';

export type CartaId =
  | 'promocao'
  | 'roleta'
  | 'olheiro'
  | 'segunda-chance'
  | 'troca'
  | 'praga'
  | 'rebaixamento'
  | 'marmita'
  | 'rh'
  | 'habeas'
  | 'reverso'
  | 'rodizio'
  | 'comunismo'
  | 'peter';

export type TipoCarta = 'melhoria' | 'ataque' | 'defesa' | 'caos';

export interface Carta {
  id: CartaId;
  nome: string;
  tipo: TipoCarta;
  efeito: string;
  /** Chance relativa de aparecer entre as 5 de alguém. */
  peso: number;
}

const carta = (id: CartaId, nome: string, tipo: TipoCarta, peso: number, efeito: string): Carta => ({ id, nome, tipo, peso, efeito });

export const CARTAS: Record<CartaId, Carta> = Object.fromEntries(
  [
    carta('promocao', 'Promoção', 'melhoria', 10, 'Um lutador seu vira outro, um nível acima.'),
    carta('roleta', 'Roleta', 'melhoria', 10, 'Troca um seu por um sorteado, de qualquer nível.'),
    carta('olheiro', 'Olheiro', 'melhoria', 9, 'Mostra 3 que sobraram; você pode ficar com um.'),
    carta('segunda-chance', 'Segunda chance', 'melhoria', 9, 'Recupera um que ficou sem dono no leilão.'),
    carta('troca', 'Troca forçada', 'ataque', 8, 'Troca um lutador seu com um de outro jogador.'),
    carta('praga', 'Praga do Tiriça', 'ataque', 4, 'Um lutador de outro jogador vira um Tiriça.'),
    carta('rebaixamento', 'Rebaixamento', 'ataque', 9, 'Um lutador de outro jogador desce um nível.'),
    carta('marmita', 'Entrou na marmita do Renan', 'ataque', 4, 'Rouba um lutador: ele entra no lugar de um seu e o dono fica com um Tiriça.'),
    carta('rh', 'Mandou pro RH', 'ataque', 9, 'O alvo perde um lutador e recebe outro do mesmo nível.'),
    carta('habeas', 'Habeas corpus', 'defesa', 8, 'Fica na manga e bloqueia o primeiro ataque contra você.'),
    carta('reverso', 'Uno reverso', 'defesa', 6, 'Fica na manga e devolve o ataque para quem mandou.'),
    carta('rodizio', 'Rodízio', 'caos', 3, 'O melhor lutador de cada um passa para o próximo.'),
    carta('comunismo', 'Comunismo', 'caos', 3, 'Os melhores de todos os times são embaralhados.'),
    carta('peter', 'Peter', 'caos', 6, 'Não faz nada. Absolutamente nada.'),
  ].map((c) => [c.id, c]),
) as Record<CartaId, Carta>;

export const CARTA_IDS = Object.keys(CARTAS) as CartaId[];
export const CARTAS_NA_MAO = 5;

export interface CartasConfig {
  /** Tempo para escolher e olhar a carta. */
  escolhaMs: number;
  /** Tempo de cada vez. */
  vezMs: number;
  /** Duração do efeito de uma carta jogada; antes disso não dá para passar a vez. */
  animMs: number;
  /** Pausa quando alguém só segura a carta. */
  guardaMs: number;
  /** Quanto um bot "pensa" antes de jogar. */
  pensaMs: number;
  /** Quanto um bot deixa a jogada na tela antes de passar a vez. */
  leituraMs: number;
  /** Quem jogou e não apertou o botão passa a vez sozinho depois disto. */
  passarMs: number;
  /** Online: tempo na tela dos times antes do campeonato. */
  fimMs: number;
}

export const CARTAS_TEMPOS: CartasConfig = { escolhaMs: 40_000, vezMs: 30_000, animMs: 4_500, guardaMs: 2_500, pensaMs: 1_500, leituraMs: 7_000, passarMs: 60_000, fimMs: 10_000 };
/** Partidas com lotes curtos (testes) correm também nas cartas. */
export const CARTAS_TEMPOS_RAPIDOS: CartasConfig = { escolhaMs: 6_000, vezMs: 6_000, animMs: 900, guardaMs: 300, pensaMs: 200, leituraMs: 300, passarMs: 3_000, fimMs: 900 };

export interface Mudanca {
  dono: string;
  slot: number;
  saiu: Character;
  entrou: Character;
}

/** Uma vez jogada, do jeito que todos veem. */
export interface Jogada {
  autor: string;
  /** null: segurou a carta (pode ser uma defesa escondida, ou blefe). */
  carta: CartaId | null;
  alvo: string | null;
  /** Defesa que o alvo tinha na manga e disparou. */
  defesa: 'habeas' | 'reverso' | null;
  mudancas: Mudanca[];
  /** Lutador mirado num ataque (aparece mesmo quando a defesa segura). */
  mirado?: Character;
  /** Olheiro: os três que apareceram. */
  ofertas?: Character[];
}

/** Uma jogada possível. Cada carta usa só os campos de que precisa. */
export interface Opcao {
  /** Jogador atacado. */
  alvo?: string;
  /** Vaga do lutador atacado. */
  slot?: number;
  /** Vaga do seu lutador. */
  meu?: number;
  /** Lutador que entra (Olheiro e Segunda chance). */
  oferta?: string;
}

export interface CartasState {
  config: CartasConfig;
  modo: Modo;
  seed: number;
  pool: Character[];
  /** Lutadores que ficaram sem dono no leilão. */
  sobras: Character[];
  players: AuctionPlayer[];
  etapa: 'escolha' | 'rodadas' | 'fim';
  /** As 5 viradas de cada um (nunca vão para o navegador). */
  maos: Record<string, CartaId[]>;
  escolhidas: Record<string, CartaId>;
  prontos: string[];
  /** Quem já gastou a carta (jogou, ou a defesa disparou). */
  gastas: string[];
  ordem: string[];
  vez: number;
  atacados: string[];
  jogadas: Jogada[];
  /** A carta de quem está na vez já foi jogada e está na tela, esperando "Passar a vez". */
  mostrando: boolean;
  /** Na escolha, quando ela acaba; nas rodadas, quando a vez (ou a espera pelo botão) vence. */
  prazo: number;
  /** A vez abre aqui. Com `mostrando`, quando o efeito termina e dá para passar. */
  abreEm: number;
  versao: number;
}

export type CartasResult = { ok: true; state: CartasState } | { ok: false; erro: string };

const forca = (p: AuctionPlayer) => p.time.reduce((n, o) => n + o.char.ovr, 0);

function maoDe(rng: () => number): CartaId[] {
  const resto = [...CARTA_IDS];
  const mao: CartaId[] = [];
  while (mao.length < CARTAS_NA_MAO) {
    let r = rng() * resto.reduce((n, id) => n + CARTAS[id].peso, 0);
    let i = 0;
    while (i < resto.length - 1 && r >= CARTAS[resto[i]].peso) r -= CARTAS[resto[i++]].peso;
    mao.push(...resto.splice(i, 1));
  }
  return mao;
}

export function createCartas(a: AuctionState, now: number, tempos: Partial<CartasConfig> = {}): CartasState {
  const config = { ...CARTAS_TEMPOS, ...tempos };
  const seed = hashSeed(`${a.seed}:cartas`);
  const rng = mulberry32(seed);
  const maos = Object.fromEntries(a.players.map((p) => [p.id, maoDe(rng)]));
  // Do time mais forte para o mais fraco: quem está pior fica com a última palavra.
  const ordem = shuffle(rng, a.players)
    .sort((x, y) => forca(y) - forca(x))
    .map((p) => p.id);
  return {
    config,
    modo: a.config.modo,
    seed,
    pool: a.pool,
    sobras: a.vendas.filter((v) => v.playerId === null).map((v) => v.char),
    players: a.players,
    etapa: 'escolha',
    maos,
    escolhidas: {},
    prontos: [],
    gastas: [],
    ordem,
    vez: 0,
    atacados: [],
    jogadas: [],
    mostrando: false,
    prazo: now + config.escolhaMs,
    abreEm: now,
    versao: 0,
  };
}

// ---------- Escolha secreta ----------

export function escolherCarta(c: CartasState, id: string, indice: number): CartasResult {
  if (c.etapa !== 'escolha') return { ok: false, erro: 'A escolha das cartas já acabou.' };
  const mao = c.maos[id];
  if (!mao) return { ok: false, erro: 'Você não está nesta partida.' };
  if (c.escolhidas[id]) return { ok: false, erro: 'Você já pegou a sua carta.' };
  if (!Number.isInteger(indice) || !mao[indice]) return { ok: false, erro: 'Essa carta não existe.' };
  return { ok: true, state: { ...c, escolhidas: { ...c.escolhidas, [id]: mao[indice] }, versao: c.versao + 1 } };
}

/** "Guardar na manga": viu a carta e está pronto. Com todos prontos, as rodadas começam. */
export function guardarCarta(c: CartasState, id: string, now: number): CartasResult {
  if (c.etapa !== 'escolha') return { ok: false, erro: 'A escolha das cartas já acabou.' };
  if (!c.escolhidas[id]) return { ok: false, erro: 'Pegue uma carta primeiro.' };
  if (c.prontos.includes(id)) return { ok: true, state: c };
  const next = { ...c, prontos: [...c.prontos, id], versao: c.versao + 1 };
  return { ok: true, state: next.prontos.length >= next.players.length ? comecarRodadas(next, now) : next };
}

/** Fim da escolha (todos prontos, prazo ou host): quem não pegou carta fica com a primeira da mão. */
export function comecarRodadas(c: CartasState, now: number): CartasState {
  if (c.etapa !== 'escolha') return c;
  const escolhidas = { ...c.escolhidas };
  for (const p of c.players) escolhidas[p.id] ??= c.maos[p.id][0];
  const abreEm = now + c.config.guardaMs;
  return { ...c, escolhidas, etapa: 'rodadas', vez: 0, abreEm, prazo: abreEm + c.config.vezMs, versao: c.versao + 1 };
}

// ---------- Regras das jogadas ----------

export const daVez = (c: CartasState): string | null => (c.etapa === 'rodadas' ? c.ordem[c.vez] : null);

const playerOf = (c: CartasState, id: string) => c.players.find((p) => p.id === id)!;
const doSlot = (p: AuctionPlayer, slot: number | undefined) => p.time.find((o) => o.slot === slot);
/** Troca entre classes só no modo sem formação; com formação a classe se mantém. */
const compativel = (c: CartasState, a: Character, b: Character) => c.modo === 'livre' || a.classe === b.classe;
const jaTem = (p: AuctionPlayer, char: Character) => p.time.some((o) => o.char.id === char.id);
const emCampo = (c: CartasState) => new Set(c.players.flatMap((p) => p.time.map((o) => o.char.id)));

function livres(c: CartasState, filtro: (x: Character) => boolean): Character[] {
  const usados = emCampo(c);
  return c.pool.filter((x) => !usados.has(x.id) && filtro(x));
}

const nivelVizinho = (t: Tier, d: 1 | -1): Tier | undefined => TIERS[TIERS.indexOf(t) + d];

/** Tiriças que podem entrar no time: os que ninguém tem; se acabaram, um que se repete em outro time. */
function tiricasPara(c: CartasState, p: AuctionPlayer, classe: Character['classe']): Character[] {
  const todos = c.pool.filter((x) => x.classe === classe && tierOf(x.ovr) === 'tirica' && !jaTem(p, x));
  const usados = emCampo(c);
  const novos = todos.filter((x) => !usados.has(x.id));
  return novos.length ? novos : todos;
}

/** Quem pode entrar no lugar de um lutador, por carta que sorteia o substituto. */
function substitutos(c: CartasState, id: CartaId, dono: AuctionPlayer, sai: Character): Character[] {
  const nivel = tierOf(sai.ovr);
  const daClasse = (t: Tier | undefined) => (t ? livres(c, (x) => x.classe === sai.classe && tierOf(x.ovr) === t) : []);
  switch (id) {
    case 'promocao':
      return daClasse(nivelVizinho(nivel, 1));
    case 'roleta':
      return livres(c, (x) => x.classe === sai.classe);
    case 'rebaixamento': {
      const abaixo = nivelVizinho(nivel, -1);
      return abaixo === 'tirica' ? tiricasPara(c, dono, sai.classe) : daClasse(abaixo);
    }
    case 'praga':
      return nivel === 'tirica' ? [] : tiricasPara(c, dono, sai.classe);
    case 'rh':
      return daClasse(nivel);
    default:
      return [];
  }
}

/** Os 3 do Olheiro ou as sobras da Segunda chance que servem para algum lutador seu. */
export function ofertasDe(c: CartasState, playerId: string): Character[] {
  const id = c.escolhidas[playerId];
  const p = playerOf(c, playerId);
  const serve = (x: Character) => !jaTem(p, x) && p.time.some((o) => compativel(c, o.char, x));
  if (id === 'olheiro') return shuffle(mulberry32(hashSeed(`${c.seed}:olheiro:${playerId}`)), livres(c, serve)).slice(0, 3);
  if (id === 'segunda-chance') {
    const usados = emCampo(c);
    return c.sobras.filter((x) => !usados.has(x.id) && serve(x)).sort((a, b) => b.ovr - a.ovr);
  }
  return [];
}

/** Todas as jogadas que `autor` poderia fazer contra `alvo` com uma carta de ataque. */
function ataques(c: CartasState, id: CartaId, autor: AuctionPlayer, alvo: AuctionPlayer): Opcao[] {
  const out: Opcao[] = [];
  for (const t of alvo.time) {
    const slot = t.slot!;
    if (id === 'troca' || id === 'marmita') {
      if (jaTem(autor, t.char)) continue;
      if (id === 'marmita' && !tiricasPara(c, alvo, t.char.classe).length) continue;
      for (const m of autor.time) {
        if (!compativel(c, m.char, t.char)) continue;
        if (id === 'troca' && jaTem(alvo, m.char)) continue;
        out.push({ alvo: alvo.id, slot, meu: m.slot! });
      }
    } else if (substitutos(c, id, alvo, t.char).length) out.push({ alvo: alvo.id, slot });
  }
  return out;
}

/** Tudo o que o jogador pode fazer com a carta dele agora. Lista vazia: só dá para segurar. */
export function opcoesDeJogada(c: CartasState, playerId: string): Opcao[] {
  const id = c.escolhidas[playerId];
  if (!id || c.gastas.includes(playerId)) return [];
  const p = playerOf(c, playerId);
  switch (CARTAS[id].tipo) {
    case 'defesa':
      return [];
    case 'caos':
      return [{}];
    case 'ataque':
      return c.players.filter((x) => x.id !== playerId && !c.atacados.includes(x.id)).flatMap((x) => ataques(c, id, p, x));
    case 'melhoria':
      if (id === 'promocao' || id === 'roleta') return p.time.filter((o) => substitutos(c, id, p, o.char).length).map((o) => ({ meu: o.slot! }));
      return ofertasDe(c, playerId).flatMap((x) => p.time.filter((o) => compativel(c, o.char, x)).map((o) => ({ oferta: x.id, meu: o.slot! })));
  }
}

const mesmaOpcao = (a: Opcao, b: Opcao) => a.alvo === b.alvo && a.slot === b.slot && a.meu === b.meu && a.oferta === b.oferta;

const novo = (char: Character): Omit<Owned, 'slot'> => ({ char, preco: 0, tirica: tierOf(char.ovr) === 'tirica' });

/** Põe cada lutador novo na vaga indicada e registra quem saiu. */
function aplicar(players: AuctionPlayer[], trocas: { dono: string; slot: number; entra: Omit<Owned, 'slot'> }[]) {
  const mudancas: Mudanca[] = trocas.map((t) => ({
    dono: t.dono,
    slot: t.slot,
    saiu: doSlot(players.find((p) => p.id === t.dono)!, t.slot)!.char,
    entrou: t.entra.char,
  }));
  const next = players.map((p) => {
    const minhas = trocas.filter((t) => t.dono === p.id);
    if (!minhas.length) return p;
    return { ...p, time: p.time.map((o) => { const t = minhas.find((x) => x.slot === o.slot); return t ? { ...t.entra, slot: t.slot } : o; }) };
  });
  return { players: next, mudancas };
}

const semSlot = ({ slot: _slot, ...resto }: Owned) => resto;

/** O efeito de uma carta de `autor` (melhoria ou ataque) com a opção escolhida. */
function efeito(c: CartasState, id: CartaId, autorId: string, op: Opcao): { players: AuctionPlayer[]; mudancas: Mudanca[] } {
  const rng = mulberry32(hashSeed(`${c.seed}:jogada:${c.jogadas.length}:${autorId}`));
  const autor = playerOf(c, autorId);
  switch (id) {
    case 'promocao':
    case 'roleta': {
      const sai = doSlot(autor, op.meu)!.char;
      return aplicar(c.players, [{ dono: autorId, slot: op.meu!, entra: novo(pick(rng, substitutos(c, id, autor, sai))) }]);
    }
    case 'olheiro':
    case 'segunda-chance': {
      const char = ofertasDe(c, autorId).find((x) => x.id === op.oferta)!;
      return aplicar(c.players, [{ dono: autorId, slot: op.meu!, entra: novo(char) }]);
    }
    case 'praga':
    case 'rebaixamento':
    case 'rh': {
      const alvo = playerOf(c, op.alvo!);
      const sai = doSlot(alvo, op.slot)!.char;
      return aplicar(c.players, [{ dono: alvo.id, slot: op.slot!, entra: novo(pick(rng, substitutos(c, id, alvo, sai))) }]);
    }
    case 'troca':
    case 'marmita': {
      const alvo = playerOf(c, op.alvo!);
      const dele = doSlot(alvo, op.slot)!;
      const meu = doSlot(autor, op.meu)!;
      const paraAlvo = id === 'troca' ? semSlot(meu) : novo(pick(rng, tiricasPara(c, alvo, dele.char.classe)));
      return aplicar(c.players, [
        { dono: autorId, slot: op.meu!, entra: semSlot(dele) },
        { dono: alvo.id, slot: op.slot!, entra: paraAlvo },
      ]);
    }
    default:
      return { players: c.players, mudancas: [] };
  }
}

/** Rodízio e Comunismo: o melhor de cada um vai para outro jogador, na vaga do melhor dele. */
function caos(c: CartasState, id: CartaId): { players: AuctionPlayer[]; mudancas: Mudanca[] } {
  if (id === 'peter') return { players: c.players, mudancas: [] };
  const rng = mulberry32(hashSeed(`${c.seed}:caos:${c.jogadas.length}`));
  const roda = id === 'rodizio' ? c.ordem : shuffle(rng, c.ordem);
  const melhores = roda.map((pid) => ({ dono: pid, o: [...playerOf(c, pid).time].sort((a, b) => b.char.ovr - a.char.ovr)[0] }));
  return aplicar(
    c.players,
    melhores.map((m, i) => ({ dono: melhores[(i + 1) % melhores.length].dono, slot: melhores[(i + 1) % melhores.length].o.slot!, entra: semSlot(m.o) })),
  );
}

/** Uno reverso: o defensor faz o ataque contra o autor, no melhor lutador dele e entregando o seu pior. */
function revide(c: CartasState, id: CartaId, defensor: string, atacante: string): Opcao | undefined {
  const d = playerOf(c, defensor);
  const a = playerOf(c, atacante);
  const ovr = (p: AuctionPlayer, slot?: number) => doSlot(p, slot)?.char.ovr ?? 0;
  return ataques(c, id, d, a).sort((x, y) => ovr(a, y.slot) - ovr(a, x.slot) || ovr(d, x.meu) - ovr(d, y.meu))[0];
}

/** Passa a vez, pulando quem já gastou a carta (a defesa disparou antes). */
function proximaVez(c: CartasState, now: number, pausa: number): CartasState {
  let vez = c.vez + 1;
  while (vez < c.ordem.length && c.gastas.includes(c.ordem[vez])) vez++;
  const abreEm = now + pausa;
  return {
    ...c,
    vez,
    mostrando: false,
    etapa: vez >= c.ordem.length ? 'fim' : 'rodadas',
    abreEm,
    prazo: abreEm + c.config.vezMs,
    versao: c.versao + 1,
  };
}

function checarVez(c: CartasState, id: string, now: number): string | null {
  if (c.etapa !== 'rodadas') return 'Agora não dá para jogar carta.';
  if (daVez(c) !== id) return 'Espere a sua vez.';
  if (c.mostrando) return 'Você já jogou: passe a vez.';
  if (now < c.abreEm) return 'Espere a jogada anterior acabar.';
  return null;
}

export function jogarCarta(c: CartasState, playerId: string, op: Opcao, now: number): CartasResult {
  const erro = checarVez(c, playerId, now);
  if (erro) return { ok: false, erro };
  const escolhida = opcoesDeJogada(c, playerId).find((x) => mesmaOpcao(x, op));
  if (!escolhida) return { ok: false, erro: 'Essa jogada não vale.' };
  const id = c.escolhidas[playerId];
  const jogada: Jogada = { autor: playerId, carta: id, alvo: escolhida.alvo ?? null, defesa: null, mudancas: [] };
  const gastas = [...c.gastas, playerId];
  let atacados = c.atacados;
  let feito: { players: AuctionPlayer[]; mudancas: Mudanca[] };
  if (CARTAS[id].tipo === 'caos') feito = caos(c, id);
  else if (CARTAS[id].tipo === 'ataque') {
    const alvo = escolhida.alvo!;
    jogada.mirado = doSlot(playerOf(c, alvo), escolhida.slot)!.char;
    atacados = [...atacados, alvo];
    const guardada = c.escolhidas[alvo];
    const defesa = (guardada === 'habeas' || guardada === 'reverso') && !c.gastas.includes(alvo) ? guardada : null;
    jogada.defesa = defesa;
    if (!defesa) feito = efeito(c, id, playerId, escolhida);
    else {
      gastas.push(alvo);
      const volta = defesa === 'reverso' ? revide(c, id, alvo, playerId) : undefined;
      feito = volta ? efeito(c, id, alvo, volta) : { players: c.players, mudancas: [] };
    }
  } else {
    if (id === 'olheiro') jogada.ofertas = ofertasDe(c, playerId);
    feito = efeito(c, id, playerId, escolhida);
  }
  jogada.mudancas = feito.mudancas;
  const abreEm = now + c.config.animMs;
  return {
    ok: true,
    state: { ...c, players: feito.players, gastas, atacados, jogadas: [...c.jogadas, jogada], mostrando: true, abreEm, prazo: abreEm + c.config.passarMs, versao: c.versao + 1 },
  };
}

/** Quem jogou, depois de o efeito terminar, passa a vez para o próximo. */
export function passarVez(c: CartasState, playerId: string, now: number): CartasResult {
  if (!c.mostrando || daVez(c) !== playerId) return { ok: false, erro: 'Não há jogada sua para passar.' };
  if (now < c.abreEm) return { ok: false, erro: 'Espere o efeito acabar.' };
  return { ok: true, state: proximaVez(c, now, 0) };
}

/** Passa a vez sem usar a carta. Uma defesa continua armada na manga. */
export function segurarCarta(c: CartasState, playerId: string, now: number): CartasResult {
  const erro = checarVez(c, playerId, now);
  if (erro) return { ok: false, erro };
  const jogada: Jogada = { autor: playerId, carta: null, alvo: null, defesa: null, mudancas: [] };
  return { ok: true, state: proximaVez({ ...c, jogadas: [...c.jogadas, jogada] }, now, c.config.guardaMs) };
}

// ---------- Bots e relógio ----------

/** A jogada de um bot (ou de quem saiu da partida), ou null para segurar. */
export function botJogada(c: CartasState, playerId: string): Opcao | null {
  const ops = opcoesDeJogada(c, playerId);
  const id = c.escolhidas[playerId];
  if (!ops.length) return null;
  const p = playerOf(c, playerId);
  const ofertas = ofertasDe(c, playerId);
  const meu = (o: Opcao) => doSlot(p, o.meu)?.char.ovr ?? 0;
  const dele = (o: Opcao) => (o.alvo ? doSlot(playerOf(c, o.alvo), o.slot)!.char.ovr : 0);
  const entra = (o: Opcao) => ofertas.find((x) => x.id === o.oferta)?.ovr ?? 0;
  const melhor = (nota: (o: Opcao) => number) => ops.reduce((a, b) => (nota(b) > nota(a) ? b : a));
  const seGanhar = (nota: (o: Opcao) => number) => {
    const o = melhor(nota);
    return nota(o) > 0 ? o : null;
  };
  switch (id) {
    case 'promocao':
      return melhor((o) => -meu(o));
    case 'roleta': {
      const o = melhor((x) => -meu(x));
      return meu(o) < 81 ? o : null;
    }
    case 'olheiro':
    case 'segunda-chance':
      return seGanhar((o) => entra(o) - meu(o));
    case 'troca':
    case 'marmita':
      return seGanhar((o) => dele(o) - meu(o));
    case 'rodizio':
    case 'comunismo': {
      // Só vale a pena para quem tem um dos melhores mais fracos.
      const topo = (x: AuctionPlayer) => Math.max(...x.time.map((o) => o.char.ovr));
      const media = c.players.reduce((n, x) => n + topo(x), 0) / c.players.length;
      return topo(p) <= media ? ops[0] : null;
    }
    default:
      return melhor((o) => dele(o));
  }
}

/** Anda a etapa. `automaticos`: bots e quem saiu, que escolhem e jogam sozinhos. */
export function tickCartas(c: CartasState, now: number, automaticos: string[]): CartasState {
  if (c.etapa === 'escolha') {
    if (now >= c.prazo) return comecarRodadas(c, now);
    let next = c;
    for (const id of automaticos) {
      if (next.etapa !== 'escolha') break;
      if (next.prontos.includes(id) || !next.maos[id]) continue;
      if (!next.escolhidas[id]) {
        const r = escolherCarta(next, id, hashSeed(`${next.seed}:pega:${id}`) % CARTAS_NA_MAO);
        if (r.ok) next = r.state;
      }
      const r = guardarCarta(next, id, now);
      if (r.ok) next = r.state;
    }
    return next;
  }
  if (c.etapa !== 'rodadas' || now < c.abreEm) return c;
  const id = c.ordem[c.vez];
  if (c.mostrando) {
    const passa = automaticos.includes(id) ? now >= c.abreEm + c.config.leituraMs : now >= c.prazo;
    return passa ? proximaVez(c, now, 0) : c;
  }
  if (automaticos.includes(id) && now >= c.abreEm + c.config.pensaMs) {
    const op = botJogada(c, id);
    const r = op ? jogarCarta(c, id, op, now) : segurarCarta(c, id, now);
    return r.ok ? r.state : c;
  }
  if (now >= c.prazo) {
    const r = segurarCarta(c, id, now);
    return r.ok ? r.state : c;
  }
  return c;
}

/** Todas as vezes passaram. */
export const cartasAcabaram = (c: CartasState, now: number) => c.etapa === 'fim' && now >= c.abreEm;

// ---------- O que cada um vê ----------

/** A etapa sem os segredos: as cartas dos outros só aparecem quando são jogadas. */
export interface CartasView {
  config: CartasConfig;
  players: AuctionPlayer[];
  etapa: CartasState['etapa'];
  ordem: string[];
  vez: number;
  mostrando: boolean;
  prazo: number;
  abreEm: number;
  prontos: string[];
  atacados: string[];
  jogadas: Jogada[];
  /** Só de quem está olhando; null para quem assiste. */
  eu: { carta: CartaId | null; gasta: boolean; opcoes: Opcao[]; ofertas: Character[] } | null;
}

export function cartasView(c: CartasState, viewerId: string | null): CartasView {
  const joga = !!viewerId && !!c.maos[viewerId];
  const minhaVez = joga && daVez(c) === viewerId;
  return {
    config: c.config,
    players: c.players,
    etapa: c.etapa,
    ordem: c.ordem,
    vez: c.vez,
    mostrando: c.mostrando,
    prazo: c.prazo,
    abreEm: c.abreEm,
    prontos: c.prontos,
    atacados: c.atacados,
    jogadas: c.jogadas,
    eu: joga
      ? {
          carta: c.escolhidas[viewerId] ?? null,
          gasta: c.gastas.includes(viewerId),
          opcoes: minhaVez ? opcoesDeJogada(c, viewerId) : [],
          ofertas: minhaVez ? ofertasDe(c, viewerId) : [],
        }
      : null,
  };
}
