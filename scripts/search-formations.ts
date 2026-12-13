// Procura composições de classes equilibradas para novas formações.
// Uso: npx tsx scripts/search-formations.ts 5   (ou 3)
// Mede cada composição contra times aleatórios e lista as que ficam perto de 50%.

import { simulateBattle, type Line, type TeamInput } from '../src/legacy/engine/battle';
import { CLASS_IDS, type ClassId } from '../src/core/classes';
import type { Character } from '../src/core/characters';
import { mulberry32, pick, randInt } from '../src/core/rng';

const size = Number(process.argv[2]) === 3 ? 3 : 5;
const GAMES = Number(process.argv[3]) || 600;
const rng = mulberry32(2026);

const lineOf = (c: ClassId): Line => (c === 'tanque' || c === 'guerreiro' ? 'frente' : 'tras');

function combos(n: number, start = 0): ClassId[][] {
  if (n === 0) return [[]];
  const out: ClassId[][] = [];
  for (let i = start; i < CLASS_IDS.length; i++) for (const rest of combos(n - 1, i)) out.push([CLASS_IDS[i], ...rest]);
  return out;
}

function team(classes: ClassId[]): TeamInput {
  const membros = classes.map((classe, i) => ({
    char: { id: `${classe}${i}`, nome: classe, classe, ovr: randInt(rng, 70, 90) } as Character,
    linha: lineOf(classe),
  }));
  return { nome: classes.join('+'), postura: 'equilibrada', membros };
}

const candidates = combos(size).filter((c) => c.some((x) => lineOf(x) === 'frente') && new Set(c).size >= 2);
const results = candidates.map((c) => {
  let sc = 0;
  for (let i = 0; i < GAMES; i++) {
    const opp = pick(rng, candidates);
    const r = simulateBattle(team(c), team(opp), randInt(rng, 0, 1e9));
    sc += r.vencedor === null ? 0.5 : r.vencedor === 0 ? 1 : 0;
  }
  return { c, wr: sc / GAMES };
});
results.sort((a, b) => Math.abs(a.wr - 0.5) - Math.abs(b.wr - 0.5));
for (const r of results.slice(0, 30)) console.log(`${(r.wr * 100).toFixed(1)}%  ${r.c.join(', ')}`);

// Segunda etapa: matriz entre as melhores e o subconjunto de 5 mais equilibrado entre si.
const top = results.slice(0, size === 5 ? 18 : 12).map((r) => r.c);
const PAIR = Number(process.argv[4]) || 300;
const M = top.map((a) =>
  top.map((b) => {
    let sc = 0;
    for (let i = 0; i < PAIR; i++) {
      const r = simulateBattle(team(a), team(b), randInt(rng, 0, 1e9));
      sc += r.vencedor === null ? 0.5 : r.vencedor === 0 ? 1 : 0;
    }
    return sc / PAIR;
  }),
);
const K = Number(process.argv[6]) || 5;
const MIN_CLASS = Number(process.argv[5]) || 2;
let best: { set: number[]; dev: number } | null = null;
function* subsets(n: number, k: number, start = 0, acc: number[] = []): Generator<number[]> {
  if (acc.length === k) return yield acc.slice();
  for (let i = start; i < n; i++) yield* subsets(n, k, i + 1, [...acc, i]);
}
for (const set of subsets(top.length, K)) {
  const classes = new Map<ClassId, number>();
  set.forEach((i) => new Set(top[i]).forEach((c) => classes.set(c, (classes.get(c) ?? 0) + 1)));
  if (CLASS_IDS.some((c) => (classes.get(c) ?? 0) < MIN_CLASS)) continue;
  const dev = Math.max(...set.map((i) => Math.abs(set.reduce((s, j) => s + M[i][j], 0) / K - 0.5)));
  if (!best || dev < best.dev) best = { set, dev };
}
console.log(`\nMelhor conjunto (desvio máximo ${(best!.dev * 100).toFixed(1)} pontos):`);
for (const i of best!.set) {
  const avg = best!.set.reduce((s, j) => s + M[i][j], 0) / K;
  console.log(`  ${(avg * 100).toFixed(1)}%  ${top[i].join(', ')}`);
}
