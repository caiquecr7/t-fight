// Estado do campeonato no protótipo (tudo no navegador).

/** Id do jogador humano no protótipo (os outros são bots). */
export const ME = 'eu';

import type { TeamInput } from './engine/battle';
import { finalWinner, playMatch, roundRobin, standings, type Entrant, type Fixture, type MatchRecord } from './engine/championship';

export interface Champ {
  salt: string;
  entrants: Entrant[];
  fixtures: Fixture[];
  records: MatchRecord[];
  rodada: number; // próxima rodada a jogar
  totalRodadas: number;
  final: { a: string; b: string; records: MatchRecord[] } | null;
  campeao: string | null;
}

export function createChamp(entrants: Entrant[]): Champ {
  const fixtures = roundRobin(entrants.map((e) => e.id));
  return {
    salt: `camp-${Date.now()}`,
    entrants,
    fixtures,
    records: [],
    rodada: 1,
    totalRodadas: Math.max(...fixtures.map((f) => f.rodada)),
    final: null,
    campeao: null,
  };
}

export function playRound(c: Champ, lineups: Record<string, TeamInput>): Champ {
  const round = c.fixtures.filter((f) => f.rodada === c.rodada);
  const records = round.map((f) => playMatch(f.id, f.a, f.b, [lineups[f.a], lineups[f.b]], c.salt).record);
  return { ...c, records: [...c.records, ...records], rodada: c.rodada + 1 };
}

/** Fecha a rodada com as lutas jogadas ao vivo. */
export function applyRound(c: Champ, records: MatchRecord[]): Champ {
  return { ...c, records: [...c.records, ...records], rodada: c.rodada + 1 };
}

/** Registra um jogo da final jogado ao vivo. */
export function applyFinalGame(c: Champ, record: MatchRecord): Champ {
  if (!c.final || c.campeao) return c;
  const records = [...c.final.records, record];
  return { ...c, final: { ...c.final, records }, campeao: finalWinner(records, c.final.a, c.final.b) };
}

/** Próximas lutas a jogar: a rodada atual da liga ou o próximo jogo da final. */
export function nextFixtures(c: Champ): { kind: 'liga' | 'final'; fixtures: Fixture[] } | null {
  if (!leagueOver(c)) return { kind: 'liga', fixtures: c.fixtures.filter((f) => f.rodada === c.rodada) };
  if (c.final && !c.campeao) {
    const n = c.final.records.length + 1;
    return { kind: 'final', fixtures: [{ id: `final-${n}`, rodada: c.totalRodadas + n, a: c.final.a, b: c.final.b }] };
  }
  return null;
}

export const leagueOver = (c: Champ) => c.rodada > c.totalRodadas;

export function startFinal(c: Champ): Champ {
  const [first, second] = standings(c.entrants, c.records);
  return { ...c, final: { a: first.id, b: second.id, records: [] } };
}

export function playFinalGame(c: Champ, lineups: Record<string, TeamInput>): Champ {
  if (!c.final || c.campeao) return c;
  const { a, b } = c.final;
  const n = c.final.records.length + 1;
  const { record } = playMatch(`final-${n}`, a, b, [lineups[a], lineups[b]], c.salt);
  const records = [...c.final.records, record];
  return { ...c, final: { ...c.final, records }, campeao: finalWinner(records, a, b) };
}

export const entrantName = (c: Champ, id: string | null) => c.entrants.find((e) => e.id === id)?.nome ?? 'Ninguém';
