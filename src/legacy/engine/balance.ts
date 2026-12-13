// Equilíbrio entre formações e posturas: cada combinação (formação + postura) contra todas as outras.
// Usado pelo `npm run simulate` e pela tela /balance, então os dois mostram os mesmos números.

import { simulateBattle, type Stance, type TeamInput } from './battle';
import type { Character } from '../../core/characters';
import { formationsFor, lineupFrom, type Formation, type TeamSize } from './formations';
import { mulberry32, randInt, type Rng } from '../../core/rng';

export const STANCES: Stance[] = ['agressiva', 'equilibrada', 'defensiva'];

/** Faixa aceitável da média de vitórias de cada combinação. */
export const META = { min: 0.45, max: 0.55 };
/** Diferença máxima aceitável (em pontos de 0 a 1) entre a melhor e a pior postura de uma formação. */
export const AMPLITUDE_MAX = 0.05;
/** OVR sorteado por lutador em cada luta. */
export const OVR_RANGE = { min: 70, max: 90 };

export interface Variant {
  formation: Formation;
  stance: Stance;
  label: string;
}

export interface BalanceResult {
  size: TeamSize;
  games: number;
  variants: Variant[];
  /** win[i][j] = vitória da combinação i contra a j (0 a 1). NaN na diagonal e nos pares ainda não jogados. */
  win: number[][];
  /** Média de cada linha, sobre os pares já jogados. */
  avg: number[];
  /** Todos os pares já foram jogados? */
  complete: boolean;
  playedPairs: number;
  totalPairs: number;
}

export interface Amplitude {
  formation: Formation;
  spread: number;
}

export interface PairResult {
  i: number;
  j: number;
  /** Vitória da combinação i contra a j. */
  wr: number;
}

export function variantsFor(size: TeamSize): Variant[] {
  return formationsFor(size).flatMap((formation) =>
    STANCES.map((stance) => ({ formation, stance, label: `${formation.nome} / ${stance}` })),
  );
}

function teamOf(v: Variant, ovr: () => number): TeamInput {
  const chars: Character[] = v.formation.slots.map((sl, i) => ({ id: `${v.formation.id}${i}`, nome: sl.classe, classe: sl.classe, ovr: ovr() }));
  return lineupFrom(v.formation.nome, chars, v.formation, v.stance);
}

const score = (vencedor: 0 | 1 | null) => (vencedor === null ? 0.5 : vencedor === 0 ? 1 : 0);

export interface MatrixSimulation {
  readonly variants: Variant[];
  readonly done: boolean;
  /** Joga todas as lutas de um par e preenche a matriz. */
  step(): void;
  result(): BalanceResult;
}

/**
 * Simulação da matriz, um par por vez (a tela chama `step` aos poucos para não travar).
 * Cada par (i, j) com i < j é jogado uma vez; o lado de baixo da matriz é o espelho (1 - x).
 */
export function createMatrixSimulation(size: TeamSize, games: number, seed = size * 91): MatrixSimulation {
  const variants = variantsFor(size);
  const n = variants.length;
  const rng: Rng = mulberry32(seed);
  const ovr = () => randInt(rng, OVR_RANGE.min, OVR_RANGE.max);
  const win = Array.from({ length: n }, () => new Array<number>(n).fill(NaN));
  const pairs: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  let next = 0;

  return {
    variants,
    get done() {
      return next >= pairs.length;
    },
    step() {
      if (next >= pairs.length) return;
      const [i, j] = pairs[next++];
      let sc = 0;
      for (let g = 0; g < games; g++) {
        const a = teamOf(variants[i], ovr);
        const b = teamOf(variants[j], ovr);
        sc += score(simulateBattle(a, b, randInt(rng, 0, 1e9)).vencedor);
      }
      win[i][j] = sc / games;
      win[j][i] = 1 - sc / games;
    },
    result() {
      const avg = win.map((row) => {
        const played = row.filter((x) => !Number.isNaN(x));
        return played.length ? played.reduce((s, x) => s + x, 0) / played.length : NaN;
      });
      return { size, games, variants, win: win.map((r) => r.slice()), avg, complete: next >= pairs.length, playedPairs: next, totalPairs: pairs.length };
    },
  };
}

/** Roda a matriz inteira de uma vez (script e testes). */
export function runBalance(size: TeamSize, games: number, seed?: number): BalanceResult {
  const sim = createMatrixSimulation(size, games, seed);
  while (!sim.done) sim.step();
  return sim.result();
}

export const outOfMeta = (wr: number) => wr < META.min || wr > META.max;

/** Diferença entre a melhor e a pior postura de cada formação (média contra todas as outras). */
export function amplitudes(r: BalanceResult): Amplitude[] {
  const forms = [...new Set(r.variants.map((v) => v.formation))];
  return forms.map((formation) => {
    const vals = r.variants.map((v, i) => (v.formation === formation ? r.avg[i] : NaN)).filter((x) => !Number.isNaN(x));
    return { formation, spread: Math.max(...vals) - Math.min(...vals) };
  });
}

/** Pares mais distantes de 50%, do mais desequilibrado para o menos (cada par uma vez). */
export function mostLopsided(r: BalanceResult, count = 5): PairResult[] {
  const pairs: PairResult[] = [];
  for (let i = 0; i < r.variants.length; i++)
    for (let j = i + 1; j < r.variants.length; j++) if (!Number.isNaN(r.win[i][j])) pairs.push({ i, j, wr: r.win[i][j] });
  return pairs.sort((x, y) => Math.abs(y.wr - 0.5) - Math.abs(x.wr - 0.5)).slice(0, count);
}
