// Simula milhares de batalhas para checar o equilíbrio.
// Uso: npm run simulate            (20000 batalhas por cenário)
//      npm run simulate -- 50000
//      npm run simulate -- 20000 formacoes   (só formações, com postura equilibrada)
//      npm run simulate -- 20000 posturas    (só formação x postura)

import { AMPLITUDE_MAX, OVR_RANGE, amplitudes, mostLopsided, outOfMeta, runBalance } from '../src/legacy/engine/balance';
import { defaultLines, simulateBattle, type Stance, type TeamInput } from '../src/legacy/engine/battle';
import { CLASS_IDS, CLASSES, type ClassId } from '../src/core/classes';
import type { Character } from '../src/core/characters';
import { FORMATIONS, formationsFor, lineupFrom, type Formation } from '../src/legacy/engine/formations';
import { mulberry32, pick, randInt, type Rng } from '../src/core/rng';

const N = Number(process.argv[2]) || 20000;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`.padStart(6);

function randomTeam(rng: Rng, size: number, ovr: () => number, postura: Stance = 'equilibrada'): TeamInput {
  const chars: Character[] = Array.from({ length: size }, (_, i) => {
    const classe = pick(rng, CLASS_IDS);
    return { id: `c${i}`, nome: classe, classe, ovr: ovr() };
  });
  return { nome: 'T', postura, membros: defaultLines(chars) };
}

const score = (vencedor: 0 | 1 | null, side: 0 | 1) => (vencedor === null ? 0.5 : vencedor === side ? 1 : 0);

function classBalance(size: number) {
  const rng = mulberry32(size * 1000 + 1);
  const wins = new Map<ClassId, number>(CLASS_IDS.map((c) => [c, 0]));
  const seen = new Map<ClassId, number>(CLASS_IDS.map((c) => [c, 0]));
  let draws = 0;
  let rounds = 0;
  for (let i = 0; i < N; i++) {
    const teams = [randomTeam(rng, size, () => 80), randomTeam(rng, size, () => 80)] as const;
    const r = simulateBattle(teams[0], teams[1], i);
    if (r.vencedor === null) draws++;
    rounds += r.rodadas;
    teams.forEach((t, side) =>
      t.membros.forEach((m) => {
        seen.set(m.char.classe, seen.get(m.char.classe)! + 1);
        wins.set(m.char.classe, wins.get(m.char.classe)! + score(r.vencedor, side as 0 | 1));
      }),
    );
  }
  console.log(`\nTime de ${size}, todos OVR 80, ${N} batalhas  (empates ${pct(draws / N)}, média ${(rounds / N).toFixed(1)} rodadas)`);
  for (const c of CLASS_IDS) {
    const wr = wins.get(c)! / seen.get(c)!;
    const flag = wr < 0.45 || wr > 0.55 ? '  <-- fora da meta' : '';
    console.log(`  ${CLASSES[c].nome.padEnd(11)} ${pct(wr)}${flag}`);
  }
}

function mono(size: number) {
  console.log(`\nTime de ${size} com uma classe só (linha x coluna = vitória da linha)`);
  const rng = mulberry32(7);
  const header = CLASS_IDS.map((c) => CLASSES[c].nome.slice(0, 6).padStart(7)).join('');
  console.log(`  ${''.padEnd(11)}${header}`);
  for (const a of CLASS_IDS) {
    const row = CLASS_IDS.map((b) => {
      let s = 0;
      const games = Math.max(200, Math.floor(N / 25));
      for (let i = 0; i < games; i++) {
        const mk = (classe: ClassId): TeamInput => ({
          nome: classe,
          postura: 'equilibrada',
          membros: defaultLines(Array.from({ length: size }, (_, k) => ({ id: `${classe}${k}`, nome: classe, classe, ovr: 80 }))),
        });
        s += score(simulateBattle(mk(a), mk(b), randInt(rng, 0, 1e9)).vencedor, 0);
      }
      return pct(s / games).padStart(7);
    });
    console.log(`  ${CLASSES[a].nome.padEnd(11)}${row.join('')}`);
  }
}

function ovrGap(size: number) {
  const rng = mulberry32(99);
  console.log(`\nTime de ${size}: efeito do OVR (vitória do time da esquerda)`);
  for (const [x, y] of [[75, 70], [80, 75], [85, 80], [90, 80], [95, 70], [70, 65]]) {
    let s = 0;
    for (let i = 0; i < N / 4; i++) {
      s += score(simulateBattle(randomTeam(rng, size, () => x), randomTeam(rng, size, () => y), i).vencedor, 0);
    }
    console.log(`  OVR ${x} x ${y}: ${pct(s / (N / 4))}`);
  }
}

function stances(size: number) {
  const rng = mulberry32(5);
  const list: Stance[] = ['agressiva', 'equilibrada', 'defensiva'];
  console.log(`\nTime de ${size}: posturas (vitória da linha)`);
  console.log(`  ${''.padEnd(12)}${list.map((s) => s.slice(0, 6).padStart(8)).join('')}`);
  for (const a of list) {
    const row = list.map((b) => {
      let s = 0;
      for (let i = 0; i < N / 4; i++) {
        s += score(simulateBattle(randomTeam(rng, size, () => 80, a), randomTeam(rng, size, () => 80, b), i).vencedor, 0);
      }
      return pct(s / (N / 4)).padStart(8);
    });
    console.log(`  ${a.padEnd(12)}${row.join('')}`);
  }
}

function formationTeam(f: Formation, rng: Rng, ovr: () => number): TeamInput {
  const chars: Character[] = f.slots.map((sl, i) => ({ id: `${f.id}${i}`, nome: sl.classe, classe: sl.classe, ovr: ovr() }));
  void rng;
  return lineupFrom(f.nome, chars, f, 'equilibrada');
}

/** Formação x postura: cada combinação contra todas as outras (o mesmo cálculo da tela /balance). */
function formationStanceBalance(size: 3 | 5) {
  const games = Math.max(200, Math.floor(N / 40));
  const r = runBalance(size, games);
  const { variants, win, avg } = r;
  const n = variants.length;

  console.log(`\nFormação x postura, time de ${size} (OVR ${OVR_RANGE.min} a ${OVR_RANGE.max}; média contra as outras ${n - 1} combinações, ${games} lutas por par)`);
  const ranking = variants.map((v, i) => ({ label: v.label, wr: avg[i] })).sort((x, y) => y.wr - x.wr);
  for (const x of ranking) console.log(`  ${pct(x.wr)}  ${x.label}${outOfMeta(x.wr) ? '  <-- fora da meta' : ''}`);

  console.log(`  Amplitude entre as posturas de cada formação:`);
  for (const a of amplitudes(r)) {
    const flag = a.spread > AMPLITUDE_MAX ? '  <-- a postura decide' : '';
    console.log(`    ${a.formation.nome.padEnd(18)} ${(a.spread * 100).toFixed(1).padStart(5)} pontos${flag}`);
  }

  console.log(`  Matriz: cada linha é a % de vitórias contra cada coluna (média = média da linha)`);
  const code = (v: (typeof variants)[number]) => `${v.formation.nome.slice(0, 3)}${v.stance[0].toUpperCase()}`;
  console.log(`  ${''.padEnd(31)}${variants.map((v) => code(v).padStart(6)).join('')}${'média'.padStart(7)}`);
  variants.forEach((v, i) => {
    const cells = variants.map((_, j) => (i === j ? '-' : (win[i][j] * 100).toFixed(1)).toString().padStart(6));
    console.log(`  ${v.label.padEnd(31)}${cells.join('')}${(avg[i] * 100).toFixed(1).padStart(7)}`);
  });

  console.log(`  Pares mais desequilibrados:`);
  for (const p of mostLopsided(r)) console.log(`    ${pct(p.wr)}  ${variants[p.i].label}  x  ${variants[p.j].label}`);
}

function formationBalance(size: 3 | 5) {
  const list = formationsFor(size);
  const rng = mulberry32(size * 77);
  const games = Math.max(400, Math.floor(N / 10));
  console.log(`\nFormações, time de ${size} (OVR 70 a 90 sorteado por lutador; média contra todas, ${games} lutas por par)`);
  const header = list.map((f) => f.nome.slice(0, 8).padStart(9)).join('');
  console.log(`  ${''.padEnd(12)}${header}   média`);
  for (const a of list) {
    let total = 0;
    const row = list.map((b) => {
      let sc = 0;
      for (let i = 0; i < games; i++) {
        const ovr = () => randInt(rng, 70, 90);
        sc += score(simulateBattle(formationTeam(a, rng, ovr), formationTeam(b, rng, ovr), randInt(rng, 0, 1e9)).vencedor, 0);
      }
      total += sc / games;
      return pct(sc / games).padStart(9);
    });
    const avg = total / list.length;
    const flag = avg < 0.45 || avg > 0.55 ? '  <-- fora da meta' : '';
    console.log(`  ${a.nome.padEnd(12)}${row.join('')}  ${pct(avg)}${flag}`);
  }
}

const only = process.argv[3];
if (only === 'formacoes') {
  formationBalance(3);
  formationBalance(5);
} else if (only === 'posturas') {
  formationStanceBalance(3);
  formationStanceBalance(5);
} else {
  for (const size of [5, 3]) classBalance(size);
  mono(5);
  ovrGap(5);
  stances(5);
  formationBalance(3);
  formationBalance(5);
  formationStanceBalance(3);
  formationStanceBalance(5);
}
void FORMATIONS;
