// Campeonato: todos contra todos (3 pts vitória, 1 empate), depois final em melhor de 3.

import { simulateBattle, type BattleEvent, type BattleResult, type Fighter, type TeamInput } from './battle';
import { hashSeed } from '../../core/rng';

export interface Entrant {
  id: string;
  nome: string;
}

export interface Fixture {
  id: string;
  rodada: number;
  a: string;
  b: string;
}

export interface MatchRecord {
  fixtureId: string;
  a: string;
  b: string;
  seed: number;
  times: [TeamInput, TeamInput];
  vencedor: string | null;
  vivos: [number, number];
  pvRestante: [number, number];
  rodadas: number;
  /** A luta como foi jogada (a postura pode ter mudado no meio, então a semente sozinha não basta). */
  luta?: { inicial: Fighter[]; eventos: BattleEvent[] };
}

export interface Standing {
  id: string;
  nome: string;
  pts: number;
  j: number;
  v: number;
  e: number;
  d: number;
  vivos: number;
  pv: number;
}

/** Método do círculo: cada rodada, todo mundo joga uma vez (com número ímpar, um folga). */
export function roundRobin(ids: string[]): Fixture[] {
  const list: (string | null)[] = ids.length % 2 ? [...ids, null] : [...ids];
  const n = list.length;
  const fixtures: Fixture[] = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a && b) fixtures.push({ id: `r${r + 1}-${a}-${b}`, rodada: r + 1, a: r % 2 ? b : a, b: r % 2 ? a : b });
    }
    list.splice(1, 0, list.pop()!);
  }
  return fixtures;
}

export const matchSeed = (salt: string, fixtureId: string) => hashSeed(`${salt}:${fixtureId}`);

export function playMatch(fixtureId: string, a: string, b: string, times: [TeamInput, TeamInput], salt: string): { record: MatchRecord; result: BattleResult } {
  const seed = matchSeed(salt, fixtureId);
  const result = simulateBattle(times[0], times[1], seed);
  return { result, record: recordOf(fixtureId, a, b, seed, times, result) };
}

export function recordOf(fixtureId: string, a: string, b: string, seed: number, times: [TeamInput, TeamInput], result: BattleResult): MatchRecord {
  return {
    fixtureId,
    a,
    b,
    seed,
    times: [structuredClone(times[0]), structuredClone(times[1])],
    vencedor: result.vencedor === null ? null : result.vencedor === 0 ? a : b,
    vivos: result.vivos,
    pvRestante: result.pvRestante,
    rodadas: result.rodadas,
    luta: { inicial: result.inicial, eventos: result.eventos },
  };
}

/** Reproduz a luta a partir do registro. */
export function replay(record: MatchRecord): BattleResult {
  if (record.luta) {
    const { vencedor, rodadas, vivos, pvRestante } = record;
    return { vencedor: vencedor === null ? null : vencedor === record.a ? 0 : 1, rodadas, vivos, pvRestante, ...record.luta };
  }
  return simulateBattle(record.times[0], record.times[1], record.seed);
}

export function standings(entrants: Entrant[], records: MatchRecord[]): Standing[] {
  const table = new Map<string, Standing>(
    entrants.map((e) => [e.id, { id: e.id, nome: e.nome, pts: 0, j: 0, v: 0, e: 0, d: 0, vivos: 0, pv: 0 }]),
  );
  for (const r of records) {
    const sides: [Standing, Standing] = [table.get(r.a)!, table.get(r.b)!];
    sides.forEach((s, i) => {
      s.j++;
      s.vivos += r.vivos[i];
      s.pv += r.pvRestante[i];
      if (r.vencedor === null) {
        s.e++;
        s.pts += 1;
      } else if (r.vencedor === s.id) {
        s.v++;
        s.pts += 3;
      } else s.d++;
    });
  }
  return [...table.values()].sort((x, y) => y.pts - x.pts || y.vivos - x.vivos || y.pv - x.pv || x.nome.localeCompare(y.nome));
}

/** Melhor de 3: vence quem fizer 2 vitórias. Empates não contam; até 5 jogos, depois decide por vivos e PV. */
export function finalWinner(records: MatchRecord[], a: string, b: string): string | null {
  const wins = (id: string) => records.filter((r) => r.vencedor === id).length;
  if (wins(a) >= 2) return a;
  if (wins(b) >= 2) return b;
  if (records.length >= 5) {
    const t = standings([{ id: a, nome: a }, { id: b, nome: b }], records);
    return t[0].id;
  }
  return null;
}
