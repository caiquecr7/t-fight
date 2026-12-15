// Motor puro do Minigame CONTEXTO (PT-BR) — 100% local/servidor, ZERO tokens de IA!
// - Mais de 600 palavras secretas aleatórias (impossível decorar!) em 66 micro-clusters + 18 eixos semânticos.
// - Ranking numérico estilo Contexto real (#1 = palavra exata, #2 = super perto, #1000+ = longe).
// - Fluxo sincronizado: Banner Intro + Contagem Regressiva de 5s -> 45s de chutes -> Revelação & Prêmio ÚNICO pro 1º lugar!

import { hashSeed, mulberry32 } from '../../../core/rng';
import { rollComboItemDrop, rollItemDrop, type ItemId } from '../battle/items';
import {
  CONTEXTO_PUZZLES,
  DOMAIN_VOCAB,
  SEMANTIC_AXES,
  SEMANTIC_CLUSTERS,
  type AxisWeights,
  type SemanticClusterDef,
} from './contextoWords';

/** Tempo inicial de impacto do banner chamativo antes de iniciar a contagem regressiva de 5s. */
export const CONTEXTO_INTRO_BANNER_MS = 1_600;
/** Contagem regressiva de 5 segundos (5 -> 4 -> 3 -> 2 -> 1) antes de abrir os chutes. */
export const CONTEXTO_COUNTDOWN_MS = 5_000;
/** Duração total da intro (banner + 5s de contagem). */
export const CONTEXTO_INTRO_MS = CONTEXTO_INTRO_BANNER_MS + CONTEXTO_COUNTDOWN_MS;
/** Duração da rodada de chutes do Contexto (45 segundos). */
export const CONTEXTO_PLAY_MS = 45_000;
/** Tempo exibindo a palavra secreta, vencedor único e prêmio antes do próximo estágio. */
export const CONTEXTO_REVEAL_MS = 5_500;
/** Máximo de chutes guardados por jogador para manter o estado leve no Durable Object. */
export const CONTEXTO_MAX_GUESSES = 60;

export type ContextoStatus = 'intro' | 'playing' | 'reveal';

export interface ContextoGuessEntry {
  word: string;
  normalized: string;
  rank: number;
  at: number;
}

export interface ContextoReward {
  gold: number;
  items: ItemId[];
}

export interface ContextoPlayerState {
  id: string;
  nome: string;
  bot: boolean;
  guesses: ContextoGuessEntry[];
  bestRank: number | null;
  bestAt: number | null;
  solvedAt: number | null;
  reward: ContextoReward | null;
}

export interface TftContextoState {
  stage: number;
  puzzleId: string;
  secretWord: string;
  status: ContextoStatus;
  startedAt: number;
  deadline: number;
  nextBotGuessAt: number | null;
  botStep: number;
  seed: number;
  players: ContextoPlayerState[];
}

export interface ContextoStandingEntry {
  id: string;
  nome: string;
  bot: boolean;
  place: number;
  bestRank: number | null;
  guessCount: number;
  solvedMs: number | null;
  reward: ContextoReward | null;
}

export interface TftContextoPublicView {
  stage: number;
  status: ContextoStatus;
  /** Só é revelada quando status === 'reveal' (nunca vaza durante a intro ou os chutes!). */
  secretWord: string | null;
  startedAt: number;
  deadline: number;
  standings: ContextoStandingEntry[];
  /** Histórico privado de chutes do jogador atual (ordenado do menor rank para o maior). */
  meGuesses: ContextoGuessEntry[];
  /** Último chute feito pelo jogador atual (para destacar no topo). */
  lastGuess: ContextoGuessEntry | null;
  /** Descrição do prêmio único do 1º lugar neste estágio. */
  winnerPrizeDesc: string;
  /** Total de palavras possíveis no dicionário aleatório (ex.: 620+). */
  totalWordsPool: number;
}

// ============================================================================
// 1. NORMALIZAÇÃO E ÍNDICE SEMÂNTICO DINÂMICO (600+ PALAVRAS SECRETAS!)
// ============================================================================

const AXIS_COUNT = SEMANTIC_AXES.length;
const AXIS_INDEX = new Map(SEMANTIC_AXES.map((a, i) => [a, i]));

/** Normaliza palavra em PT-BR: minúscula, sem acento, sem pontuação nas pontas. */
export function normalizeContextoWord(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-\s]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Gera candidatos de singular / gênero em PT-BR para não punir plural ou feminino. */
function lemmaCandidates(norm: string): string[] {
  const out = [norm];
  const push = (w: string) => {
    if (w.length >= 2 && !out.includes(w)) out.push(w);
  };
  if (norm.endsWith('oes') && norm.length > 4) push(`${norm.slice(0, -3)}ao`);
  if (norm.endsWith('aes') && norm.length > 4) push(`${norm.slice(0, -3)}ao`);
  if (norm.endsWith('ais') && norm.length > 4) push(`${norm.slice(0, -3)}al`);
  if (norm.endsWith('eis') && norm.length > 4) push(`${norm.slice(0, -3)}el`);
  if (norm.endsWith('ois') && norm.length > 4) push(`${norm.slice(0, -3)}ol`);
  if (norm.endsWith('is') && norm.length > 4) push(`${norm.slice(0, -2)}il`);
  if (norm.endsWith('ns') && norm.length > 3) push(`${norm.slice(0, -2)}m`);
  if ((norm.endsWith('res') || norm.endsWith('zes') || norm.endsWith('ses')) && norm.length > 4) {
    push(norm.slice(0, -2));
  }
  if (norm.endsWith('s') && norm.length > 3 && !norm.endsWith('ss')) {
    push(norm.slice(0, -1));
  }
  const base = out[out.length - 1];
  if (base.endsWith('a') && base.length > 3) push(`${base.slice(0, -1)}o`);
  if (base.endsWith('as') && base.length > 4) push(`${base.slice(0, -2)}o`);
  return out;
}

function toVec(weights: AxisWeights): Float32Array {
  const v = new Float32Array(AXIS_COUNT);
  for (const [k, val] of Object.entries(weights)) {
    const idx = AXIS_INDEX.get(k as (typeof SEMANTIC_AXES)[number]);
    if (idx !== undefined && typeof val === 'number') v[idx] = val;
  }
  return v;
}

function addWeightedVec(target: Float32Array, src: Float32Array, weight: number) {
  for (let i = 0; i < AXIS_COUNT; i++) target[i] += src[i] * weight;
}

function cosineSim(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < AXIS_COUNT; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na <= 0 || nb <= 0) return 0;
  return dot / Math.sqrt(na * nb);
}

function trigramSimilarity(a: string, b: string): number {
  if (a.length < 3 || b.length < 3) return 0;
  const setA = new Set<string>();
  for (let i = 0; i <= a.length - 3; i++) setA.add(a.slice(i, i + 3));
  let hit = 0;
  const totalB = b.length - 2;
  for (let i = 0; i <= b.length - 3; i++) {
    if (setA.has(b.slice(i, i + 3))) hit++;
  }
  return hit / Math.max(1, setA.size + totalB - hit);
}

interface CompiledPuzzle {
  id: string;
  word: string;
  normWord: string;
  stem: string;
  vec: Float32Array;
  closeWords: string[];
  nearWords: string[];
  closeRank: Map<string, number>;
  nearRank: Map<string, number>;
}

interface SemanticIndex {
  puzzles: Map<string, CompiledPuzzle>;
  puzzleIds: string[];
  wordVectors: Map<string, Float32Array>;
  allKnownWords: string[];
}

let cachedIndex: SemanticIndex | null = null;

function inferStem(norm: string): string {
  if (norm.length >= 6) return norm.slice(0, norm.length - 1);
  if (norm.length === 5) return norm.slice(0, 4);
  return '';
}

function getSemanticIndex(): SemanticIndex {
  if (cachedIndex) return cachedIndex;

  const wordVectors = new Map<string, Float32Array>();
  const ensureVec = (w: string): Float32Array => {
    let v = wordVectors.get(w);
    if (!v) {
      v = new Float32Array(AXIS_COUNT);
      wordVectors.set(w, v);
    }
    return v;
  };

  // 1. Vocabulário geral de domínios
  for (const group of DOMAIN_VOCAB) {
    const gv = toVec(group.vec);
    for (const raw of group.words) {
      const w = normalizeContextoWord(raw);
      if (w) addWeightedVec(ensureVec(w), gv, 1);
    }
  }

  // 2. Micro-clusters (66 subtemas, ~650 substantivos concretos)
  const clusterById = new Map<string, SemanticClusterDef>();
  const clusterWordsMap = new Map<string, string[]>();
  const wordToClusters = new Map<string, SemanticClusterDef[]>();

  for (const cl of SEMANTIC_CLUSTERS) {
    clusterById.set(cl.id, cl);
    const cv = toVec(cl.vec);
    const allInCluster: string[] = [];
    for (const raw of [...cl.secrets, ...(cl.extras ?? [])]) {
      const w = normalizeContextoWord(raw);
      if (!w) continue;
      if (!allInCluster.includes(w)) allInCluster.push(w);
      addWeightedVec(ensureVec(w), cv, 1.3);
      const list = wordToClusters.get(w) ?? [];
      if (!list.includes(cl)) list.push(cl);
      wordToClusters.set(w, list);
    }
    clusterWordsMap.set(cl.id, allInCluster);
  }

  const puzzles = new Map<string, CompiledPuzzle>();

  // 3. Compila primeiro os 48 puzzles curados à mão (preserva ordenação fina #2..#165)
  for (const def of CONTEXTO_PUZZLES) {
    const normWord = normalizeContextoWord(def.word);
    const pv = toVec(def.vec);
    addWeightedVec(ensureVec(normWord), pv, 1.6);

    const closeRank = new Map<string, number>();
    const closeWords: string[] = [];
    let nextClose = 2;
    for (const raw of def.close) {
      const w = normalizeContextoWord(raw);
      if (!w || w === normWord || closeRank.has(w)) continue;
      closeRank.set(w, nextClose++);
      closeWords.push(w);
      addWeightedVec(ensureVec(w), pv, 0.85);
    }

    const nearRank = new Map<string, number>();
    const nearWords: string[] = [];
    let idxNear = 0;
    const addNear = (w: string) => {
      if (!w || w === normWord || closeRank.has(w) || nearRank.has(w)) return;
      const rank = 34 + Math.round(idxNear * 3.8) + (hashSeed(`${def.id}:${w}`) % 3);
      nearRank.set(w, rank);
      nearWords.push(w);
      addWeightedVec(ensureVec(w), pv, 0.45);
      idxNear++;
    };
    for (const raw of def.near) addNear(normalizeContextoWord(raw));

    // Enriquece também com micro-clusters onde a palavra aparece
    for (const cl of wordToClusters.get(normWord) ?? []) {
      for (const w of clusterWordsMap.get(cl.id) ?? []) addNear(w);
    }

    puzzles.set(def.id, {
      id: def.id,
      word: def.word,
      normWord,
      stem: def.stem ? normalizeContextoWord(def.stem) : inferStem(normWord),
      vec: pv,
      closeWords,
      nearWords,
      closeRank,
      nearRank,
    });
  }

  // 4. Compila TODAS as outras ~580 palavras dos micro-clusters como palavras secretas válidas!
  for (const cl of SEMANTIC_CLUSTERS) {
    const cv = toVec(cl.vec);
    const sameClusterWords = clusterWordsMap.get(cl.id) ?? [];

    // Reúne vizinhos dos clusters ligados (links)
    const linkedWords: string[] = [];
    for (const lid of cl.links) {
      for (const w of clusterWordsMap.get(lid) ?? []) {
        if (!linkedWords.includes(w)) linkedWords.push(w);
      }
    }

    for (const displayWord of cl.secrets) {
      const normWord = normalizeContextoWord(displayWord);
      if (!normWord || normWord.length < 3 || puzzles.has(normWord)) continue;

      // Se a palavra pertence a mais de 1 cluster, junta todos os clusters dela para máxima precisão!
      const myClusters = wordToClusters.get(normWord) ?? [cl];
      const mergedVec = new Float32Array(AXIS_COUNT);
      const closePool: string[] = [];
      const nearPool: string[] = [];

      for (const mc of myClusters) {
        addWeightedVec(mergedVec, toVec(mc.vec), 1);
        for (const w of clusterWordsMap.get(mc.id) ?? []) {
          if (w !== normWord && !closePool.includes(w)) closePool.push(w);
        }
        for (const lid of mc.links) {
          for (const w of clusterWordsMap.get(lid) ?? []) {
            if (w !== normWord && !nearPool.includes(w)) nearPool.push(w);
          }
        }
      }
      if (closePool.length === 0) {
        addWeightedVec(mergedVec, cv, 1);
        for (const w of sameClusterWords) if (w !== normWord) closePool.push(w);
        for (const w of linkedWords) if (w !== normWord) nearPool.push(w);
      }

      // Ordena deterministicamente os vizinhos diretos para cada palavra secreta (parece ranking natural do Contexto)
      const orderedClose = closePool
        .slice()
        .sort((a, b) => (hashSeed(`cl:${normWord}:${a}`) % 1000) - (hashSeed(`cl:${normWord}:${b}`) % 1000));

      const closeRank = new Map<string, number>();
      const closeWords: string[] = [];
      let nextClose = 2;
      for (const w of orderedClose) {
        if (closeRank.has(w)) continue;
        // Palavras do mesmo micro-cluster vão de #2 até ~#34
        closeRank.set(w, nextClose);
        closeWords.push(w);
        nextClose += nextClose < 14 ? 1 : 2;
      }

      const orderedNear = nearPool
        .filter((w) => !closeRank.has(w))
        .sort((a, b) => (hashSeed(`nr:${normWord}:${a}`) % 1000) - (hashSeed(`nr:${normWord}:${b}`) % 1000));

      const nearRank = new Map<string, number>();
      const nearWords: string[] = [];
      let idxNear = 0;
      for (const w of orderedNear) {
        if (nearRank.has(w)) continue;
        const rank = Math.max(nextClose + 2, 36 + Math.round(idxNear * 3.4) + (hashSeed(`${normWord}:${w}`) % 3));
        nearRank.set(w, rank);
        nearWords.push(w);
        idxNear++;
      }

      puzzles.set(normWord, {
        id: normWord,
        word: displayWord,
        normWord,
        stem: inferStem(normWord),
        vec: mergedVec,
        closeWords,
        nearWords,
        closeRank,
        nearRank,
      });
    }
  }

  cachedIndex = {
    puzzles,
    puzzleIds: Array.from(puzzles.keys()),
    wordVectors,
    allKnownWords: Array.from(wordVectors.keys()),
  };
  return cachedIndex;
}

/** Total de palavras secretas aleatórias disponíveis no dicionário (600+). */
export function contextoWordPoolSize(): number {
  return getSemanticIndex().puzzleIds.length;
}

/** Gera inteiro aleatório com entropia real (crypto.getRandomValues) para ninguém decorar/prever a palavra! */
function secureRandomIndex(len: number): number {
  if (len <= 1) return 0;
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] % len;
    }
  } catch {
    // fallback abaixo
  }
  return Math.floor(Math.random() * len) % len;
}

/**
 * Calcula a posição numérica estilo Contexto (#1 = exata, #2 = super perto, #1000+ = longe).
 * 100% determinístico para um mesmo (puzzleId, palavra) e instantâneo (<0.1ms).
 */
export function scoreContextoGuess(
  puzzleId: string,
  rawWord: string,
): { normalized: string; rank: number } | { error: string } {
  const norm = normalizeContextoWord(rawWord);
  if (norm.length < 2 || norm.length > 28 || !/[a-z]/.test(norm)) {
    return { error: 'Digite uma palavra válida (mínimo 2 letras).' };
  }

  const index = getSemanticIndex();
  const puzzle = index.puzzles.get(puzzleId);
  if (!puzzle) return { error: 'Rodada do Contexto inválida.' };

  const cands = lemmaCandidates(norm);

  // 1. Palavra exata (#1)
  if (cands.includes(puzzle.normWord) || cands.includes(puzzle.id)) {
    return { normalized: puzzle.normWord, rank: 1 };
  }

  // 2. Vizinho direto (Tier 1: #2 .. #36)
  for (const c of cands) {
    const r = puzzle.closeRank.get(c);
    if (r !== undefined) return { normalized: norm, rank: r };
  }

  // 3. Mesmo radical (ex.: cafezinho, cafeteria, abacaxizeiro, martelada -> #4 .. #27)
  if (puzzle.stem.length >= 4 && (norm.startsWith(puzzle.stem) || (norm.length >= 5 && puzzle.normWord.startsWith(norm)))) {
    const stemRank = 4 + (hashSeed(`stem:${puzzleId}:${norm}`) % 24);
    return { normalized: norm, rank: stemRank };
  }

  // 4. Vizinho próximo (Tier 2: #36 .. #180)
  for (const c of cands) {
    const r = puzzle.nearRank.get(c);
    if (r !== undefined) return { normalized: norm, rank: r };
  }

  // 5. Palavra conhecida no grafo semântico (~2.000 palavras PT-BR via similaridade cosseno 18D)
  let guessVec: Float32Array | undefined;
  for (const c of cands) {
    const v = index.wordVectors.get(c);
    if (v) {
      guessVec = v;
      break;
    }
  }

  const jitter = (hashSeed(`jit:${puzzleId}:${norm}`) % 29) - 14;
  if (guessVec) {
    const sim = cosineSim(guessVec, puzzle.vec);
    let baseRank: number;
    if (sim >= 0.92) baseRank = 185 + Math.round((1 - sim) * 1400);
    else if (sim >= 0.78) baseRank = 300 + Math.round((0.92 - sim) * 2100);
    else if (sim >= 0.55) baseRank = 590 + Math.round((0.78 - sim) * 2400);
    else if (sim >= 0.3) baseRank = 1140 + Math.round((0.55 - sim) * 3800);
    else baseRank = 2090 + Math.round((0.3 - sim) * 5100);
    return { normalized: norm, rank: Math.max(181, baseRank + jitter) };
  }

  // 6. Palavra fora do grafo (gírias, nomes próprios, palavras raras): afinidade morfológica + hash determinístico
  let bestTri = trigramSimilarity(norm, puzzle.normWord);
  for (const cw of puzzle.closeWords) {
    const s = trigramSimilarity(norm, cw) * 0.85;
    if (s > bestTri) bestTri = s;
  }
  const h = hashSeed(`unk:${puzzleId}:${norm}`) % 2600;
  if (bestTri >= 0.42) {
    const r = 190 + Math.round((1 - bestTri) * 450) + (h % 45);
    return { normalized: norm, rank: Math.max(185, r) };
  }
  const rank = Math.max(1350, Math.round(1650 + h * 1.15 - bestTri * 900));
  return { normalized: norm, rank };
}

/** Cor da barra do Contexto por faixa de proximidade. */
export function contextoRankTone(rank: number): 'exact' | 'green' | 'amber' | 'red' {
  if (rank === 1) return 'exact';
  if (rank <= 180) return 'green';
  if (rank <= 650) return 'amber';
  return 'red';
}

/** Largura (%) logarítmica da barra de proximidade (igual ao Contexto original!). */
export function contextoRankBarPct(rank: number): number {
  if (rank <= 1) return 100;
  const clamped = Math.max(2, Math.min(5000, rank));
  const t = 1 - Math.log(clamped) / Math.log(5000);
  return Math.max(6, Math.min(98, Math.round(8 + t * 90)));
}

// ============================================================================
// 2. PRÊMIO ÚNICO — SOMENTE O 1º LUGAR LEVA TUDO!
// ============================================================================

export function contextoWinnerPrizeDesc(stage: number): string {
  if (stage <= 1) return '🧬 Duplicador Simples + Item Base + 🪙 6g';
  if (stage === 2) return '🧬 Duplicador Duplo (x2!) + Consumível + 🪙 8g';
  return '🧬 Duplicador Duplo (x2!) + Item Combinado + 🪙 10g';
}

/** Somente o 1º lugar (com pelo menos 1 chute) recebe o prêmio! Demais ficam sem nada. */
export function rollContextoReward(
  stage: number,
  place: number,
  participated: boolean,
  rng: () => number,
): ContextoReward | null {
  if (place !== 1 || !participated) return null;
  if (stage <= 1) {
    return { gold: 6, items: ['duplicador', rollItemDrop(rng)] };
  }
  if (stage === 2) {
    const bonusUtil: ItemId = rng() < 0.5 ? 'removedor' : 'reforjador';
    return { gold: 8, items: ['duplicador_duplo', bonusUtil] };
  }
  return { gold: 10, items: ['duplicador_duplo', rollComboItemDrop(rng)] };
}

// ============================================================================
// 3. CICLO DE VIDA DO MINIGAME: INTRO + CONTAGEM 5s -> CHUTES 45s -> REVELAÇÃO
// ============================================================================

export function createContextoState(opts: {
  stage: number;
  players: Array<{ id: string; nome: string; bot: boolean }>;
  seed: number;
  now: number;
  usedPuzzleIds?: readonly string[];
}): TftContextoState {
  const index = getSemanticIndex();
  const used = new Set(opts.usedPuzzleIds ?? []);
  const available = index.puzzleIds.filter((id) => !used.has(id));
  const pool = available.length > 0 ? available : index.puzzleIds;
  const chosenId = pool[secureRandomIndex(pool.length)];
  const chosen = index.puzzles.get(chosenId)!;

  return {
    stage: opts.stage,
    puzzleId: chosen.id,
    secretWord: chosen.word,
    status: 'intro',
    startedAt: opts.now,
    deadline: opts.now + CONTEXTO_INTRO_MS,
    nextBotGuessAt: null,
    botStep: 0,
    seed: opts.seed,
    players: opts.players.map((p) => ({
      id: p.id,
      nome: p.nome,
      bot: p.bot,
      guesses: [],
      bestRank: null,
      bestAt: null,
      solvedAt: null,
      reward: null,
    })),
  };
}

/** Abre oficialmente a fase de chutes (45s) logo após a contagem regressiva de 5 segundos! */
export function startContextoPlaying(state: TftContextoState, now: number) {
  if (state.status !== 'intro') return;
  const hasBots = state.players.some((p) => p.bot);
  const rng = mulberry32(hashSeed(`ctx-start:${state.seed}:${state.stage}:${now}`));
  state.status = 'playing';
  state.startedAt = now;
  state.deadline = now + CONTEXTO_PLAY_MS;
  state.nextBotGuessAt = hasBots ? now + 2200 + Math.floor(rng() * 1600) : null;
}

/** Ordena jogadores pelo melhor desempenho: quem acertou #1 primeiro -> menor rank -> menos chutes. */
export function sortContextoPlayers(players: readonly ContextoPlayerState[]): ContextoPlayerState[] {
  return players.slice().sort((a, b) => {
    const aSolved = a.solvedAt !== null;
    const bSolved = b.solvedAt !== null;
    if (aSolved !== bSolved) return aSolved ? -1 : 1;
    if (aSolved && bSolved) return (a.solvedAt ?? 0) - (b.solvedAt ?? 0);

    const aHas = a.bestRank !== null;
    const bHas = b.bestRank !== null;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (!aHas && !bHas) return a.nome.localeCompare(b.nome);

    if (a.bestRank !== b.bestRank) return (a.bestRank ?? 99999) - (b.bestRank ?? 99999);
    if (a.guesses.length !== b.guesses.length) return a.guesses.length - b.guesses.length;
    return (a.bestAt ?? 0) - (b.bestAt ?? 0);
  });
}

export function submitContextoGuess(
  state: TftContextoState,
  playerId: string,
  rawWord: string,
  now: number,
): { ok: true; entry: ContextoGuessEntry; allHumansSolved: boolean } | { ok: false; erro: string } {
  if (state.status === 'intro') return { ok: false, erro: 'Aguarde a contagem regressiva terminar!' };
  if (state.status !== 'playing') return { ok: false, erro: 'A rodada do Contexto já encerrou.' };
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return { ok: false, erro: 'Você não está participando desta rodada.' };
  if (p.solvedAt !== null) return { ok: false, erro: 'Você já acertou a palavra secreta!' };

  const scored = scoreContextoGuess(state.puzzleId, rawWord);
  if ('error' in scored) return { ok: false, erro: scored.error };

  if (p.guesses.some((g) => g.normalized === scored.normalized)) {
    return { ok: false, erro: `Você já chutou "${rawWord.trim()}".` };
  }

  const entry: ContextoGuessEntry = {
    word: scored.rank === 1 ? state.secretWord : rawWord.trim().toLowerCase(),
    normalized: scored.normalized,
    rank: scored.rank,
    at: now,
  };

  p.guesses.push(entry);
  p.guesses.sort((a, b) => a.rank - b.rank || a.at - b.at);
  if (p.guesses.length > CONTEXTO_MAX_GUESSES) p.guesses.length = CONTEXTO_MAX_GUESSES;

  if (p.bestRank === null || entry.rank < p.bestRank) {
    p.bestRank = entry.rank;
    p.bestAt = now;
  }
  if (entry.rank === 1 && p.solvedAt === null) {
    p.solvedAt = now;
  }

  const humans = state.players.filter((x) => !x.bot);
  // No modo vencedor único: se alguém já cravou #1 primeiro, já temos o vencedor absoluto!
  // (Se todos os humanos acertaram ou o 1º humano já cravou #1, encerra logo para celebrar!)
  const allHumansSolved =
    (entry.rank === 1 && !p.bot) || (humans.length > 0 && humans.every((h) => h.solvedAt !== null));
  return { ok: true, entry, allHumansSolved };
}

/** Finaliza a fase de chutes, premia SOMENTE o 1º lugar e abre a revelação da palavra secreta. */
export function revealContexto(state: TftContextoState, now: number) {
  if (state.status === 'reveal') return;
  state.status = 'reveal';
  state.deadline = now + CONTEXTO_REVEAL_MS;
  state.nextBotGuessAt = null;

  const ranked = sortContextoPlayers(state.players);
  for (let i = 0; i < ranked.length; i++) {
    const p = ranked[i];
    const rng = mulberry32(hashSeed(`ctx-rew:${state.seed}:${state.stage}:${p.id}`));
    p.reward = rollContextoReward(state.stage, i + 1, p.guesses.length > 0, rng);
  }
}

/** Simula um chute realista de um bot vivo durante a janela de 45s. */
function runOneBotGuess(state: TftContextoState, now: number) {
  const bots = state.players.filter((p) => p.bot && p.solvedAt === null);
  if (bots.length === 0) {
    state.nextBotGuessAt = null;
    return;
  }

  state.botStep++;
  const rng = mulberry32(hashSeed(`ctx-bot:${state.seed}:${state.stage}:${state.botStep}`));
  const bot = bots[Math.floor(rng() * bots.length) % bots.length];
  const index = getSemanticIndex();
  const puzzle = index.puzzles.get(state.puzzleId);
  if (!puzzle) return;

  const elapsedSec = (now - state.startedAt) / 1000;
  const tried = new Set(bot.guesses.map((g) => g.normalized));

  let pool: readonly string[];
  const r = rng();
  if (elapsedSec > 32 && r < 0.24 && puzzle.closeWords.length > 0) {
    pool = puzzle.closeWords;
  } else if (elapsedSec > 16 && r < 0.56 && puzzle.nearWords.length > 0) {
    pool = puzzle.nearWords;
  } else {
    pool = index.allKnownWords;
  }

  for (let tries = 0; tries < 10; tries++) {
    const w = pool[Math.floor(rng() * pool.length) % pool.length];
    const norm = normalizeContextoWord(w);
    if (!norm || norm === puzzle.normWord || tried.has(norm)) continue;
    submitContextoGuess(state, bot.id, w, now);
    break;
  }

  const delay = Math.max(900, Math.round(2800 / Math.max(1, Math.min(4, bots.length)) + rng() * 1400));
  state.nextBotGuessAt = now + delay;
}

/** Avança o relógio do minigame Contexto (intro 5s -> chutes 45s -> revelação 5.5s). */
export function stepContextoState(
  state: TftContextoState,
  now: number,
): { changed: boolean; justStarted: boolean; justRevealed: boolean; finished: boolean } {
  if (state.status === 'intro') {
    if (now >= state.deadline) {
      startContextoPlaying(state, now);
      return { changed: true, justStarted: true, justRevealed: false, finished: false };
    }
    return { changed: false, justStarted: false, justRevealed: false, finished: false };
  }

  if (state.status === 'playing') {
    let changed = false;
    if (state.nextBotGuessAt !== null && now >= state.nextBotGuessAt && now < state.deadline) {
      runOneBotGuess(state, now);
      changed = true;
    }
    const someoneHumanWon = state.players.some((p) => !p.bot && p.solvedAt !== null);
    if (now >= state.deadline || someoneHumanWon) {
      revealContexto(state, now);
      return { changed: true, justStarted: false, justRevealed: true, finished: false };
    }
    return { changed, justStarted: false, justRevealed: false, finished: false };
  }

  if (now >= state.deadline) {
    return { changed: true, justStarted: false, justRevealed: false, finished: true };
  }
  return { changed: false, justStarted: false, justRevealed: false, finished: false };
}

/** View pública segura: oculta a palavra secreta enquanto não revelado e oculta os chutes dos outros jogadores. */
export function toPublicContextoView(state: TftContextoState, viewerId: string | null): TftContextoPublicView {
  const ranked = sortContextoPlayers(state.players);
  const standings: ContextoStandingEntry[] = ranked.map((p, idx) => ({
    id: p.id,
    nome: p.nome,
    bot: p.bot,
    place: idx + 1,
    bestRank: p.bestRank,
    guessCount: p.guesses.length,
    solvedMs: p.solvedAt !== null ? Math.max(0, p.solvedAt - state.startedAt) : null,
    reward: p.reward ? { gold: p.reward.gold, items: p.reward.items.slice() } : null,
  }));

  const me = viewerId ? state.players.find((p) => p.id === viewerId) : undefined;
  const meGuesses = me ? me.guesses.map((g) => ({ ...g })) : [];
  let lastGuess: ContextoGuessEntry | null = null;
  if (me && me.guesses.length > 0) {
    lastGuess = me.guesses.reduce((latest, cur) => (cur.at > latest.at ? cur : latest), me.guesses[0]);
    lastGuess = { ...lastGuess };
  }

  return {
    stage: state.stage,
    status: state.status,
    secretWord: state.status === 'reveal' ? state.secretWord : null,
    startedAt: state.startedAt,
    deadline: state.deadline,
    standings,
    meGuesses,
    lastGuess,
    winnerPrizeDesc: contextoWinnerPrizeDesc(state.stage),
    totalWordsPool: contextoWordPoolSize(),
  };
}
