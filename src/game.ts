// Estado do campeonato no protótipo (tudo no navegador).

/** Id do jogador humano no protótipo (os outros são bots). */
export const ME = 'eu';

import type { TeamInput } from './engine/battle';
import { finalWinner, playMatch, roundRobin, standings, type Entrant, type Fixture, type MatchRecord } from './engine/championship';

/** A partir deste número de jogadores, a liga leva os 4 primeiros às semifinais; com menos, os 2 primeiros vão direto à final. */
export const JOGADORES_PARA_SEMIS = 6;

/** Uma série do mata-mata, em melhor de 3. */
export interface Serie {
  a: string;
  b: string;
  records: MatchRecord[];
}

export interface Champ {
  salt: string;
  entrants: Entrant[];
  fixtures: Fixture[];
  records: MatchRecord[];
  rodada: number; // próxima rodada a jogar
  totalRodadas: number;
  /** Semifinais: 1º x 4º e 2º x 3º. Só existem com 6 jogadores ou mais. */
  semis: [Serie, Serie] | null;
  /** Final, entre os vencedores das semifinais (ou entre os 2 primeiros, com menos de 6 jogadores). */
  final: Serie | null;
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
    semis: null,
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

/** Registra os jogos do mata-mata jogados ao vivo (semifinais e/ou final). Quando as semifinais acabam, monta a final. */
export function applyKnockout(c: Champ, records: MatchRecord[]): Champ {
  if (c.campeao) return c;
  const semis = c.semis?.map((s, k) => ({
    ...s,
    records: [...s.records, ...records.filter((r) => r.fixtureId.startsWith(`semi-${k + 1}-`))],
  })) as [Serie, Serie] | undefined;
  let final = c.final;
  const finalRecords = records.filter((r) => r.fixtureId.startsWith('final-'));
  if (final && finalRecords.length) final = { ...final, records: [...final.records, ...finalRecords] };
  if (semis && !final) {
    const [v1, v2] = semis.map((s) => finalWinner(s.records, s.a, s.b));
    if (v1 && v2) final = { a: v1, b: v2, records: [] };
  }
  return { ...c, semis: semis ?? null, final, campeao: final ? finalWinner(final.records, final.a, final.b) : null };
}

/** Próximas lutas a jogar: a rodada atual da liga ou os próximos jogos do mata-mata (semifinais ou final). */
export function nextFixtures(c: Champ): { kind: 'liga' | 'mata'; fixtures: Fixture[] } | null {
  if (!leagueOver(c)) return { kind: 'liga', fixtures: c.fixtures.filter((f) => f.rodada === c.rodada) };
  if (c.campeao) return null;
  const semis: Fixture[] = [];
  c.semis?.forEach((s, k) => {
    if (finalWinner(s.records, s.a, s.b) !== null) return;
    const n = s.records.length + 1;
    semis.push({ id: `semi-${k + 1}-${n}`, rodada: c.totalRodadas + n, a: s.a, b: s.b });
  });
  if (semis.length) return { kind: 'mata', fixtures: semis };
  if (c.final) {
    const n = c.final.records.length + 1;
    return { kind: 'mata', fixtures: [{ id: `final-${n}`, rodada: c.totalRodadas + n, a: c.final.a, b: c.final.b }] };
  }
  return null;
}

export const leagueOver = (c: Champ) => c.rodada > c.totalRodadas;

/** Com 6 jogadores ou mais, há semifinais. */
export const temSemis = (c: Champ) => c.entrants.length >= JOGADORES_PARA_SEMIS;

/** Quantos da tabela avançam ao mata-mata. */
export const classificados = (c: Champ) => (temSemis(c) ? 4 : 2);

/** Fim da liga: 1º x 4º e 2º x 3º nas semifinais (6+ jogadores), ou 1º x 2º na final (menos de 6). */
export function startKnockout(c: Champ): Champ {
  if (c.semis || c.final) return c;
  const table = standings(c.entrants, c.records);
  if (temSemis(c)) {
    const [p1, p2, p3, p4] = table;
    return {
      ...c,
      semis: [
        { a: p1.id, b: p4.id, records: [] },
        { a: p2.id, b: p3.id, records: [] },
      ],
    };
  }
  const [first, second] = table;
  return { ...c, final: { a: first.id, b: second.id, records: [] } };
}

/** Joga a próxima rodada do mata-mata, sem interface (testes e simulações). */
export function playKnockout(c: Champ, lineups: Record<string, TeamInput>): Champ {
  const next = nextFixtures(c);
  if (!next || next.kind !== 'mata') return c;
  const records = next.fixtures.map((f) => playMatch(f.id, f.a, f.b, [lineups[f.a], lineups[f.b]], c.salt).record);
  return applyKnockout(c, records);
}

/** Todos os jogos já registrados: liga, semifinais e final. */
export function todosOsJogos(c: Champ): MatchRecord[] {
  return [...c.records, ...(c.semis?.flatMap((s) => s.records) ?? []), ...(c.final?.records ?? [])];
}

export const entrantName = (c: Champ, id: string | null) => c.entrants.find((e) => e.id === id)?.nome ?? 'Ninguém';
