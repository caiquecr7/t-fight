import { describe, expect, it } from 'vitest';
import { defaultLines, type TeamInput } from './engine/battle';
import { finalWinner, standings } from './engine/championship';
import { POOL } from './engine/characters';
import { createChamp, leagueOver, nextFixtures, playKnockout, playRound, startKnockout, type Champ } from './game';

function lineupsFor(ids: string[]): Record<string, TeamInput> {
  return Object.fromEntries(ids.map((id, i) => [id, { nome: id, postura: 'equilibrada', membros: defaultLines(POOL.slice(i * 5, i * 5 + 5)) }]));
}

function jogaLiga(ids: string[]): { c: Champ; lineups: Record<string, TeamInput> } {
  const lineups = lineupsFor(ids);
  let c = createChamp(ids.map((id) => ({ id, nome: id })));
  while (!leagueOver(c)) c = playRound(c, lineups);
  return { c, lineups };
}

describe('campeonato com 5 jogadores', () => {
  it('joga todas as rodadas, a final em melhor de 3 entre os 2 primeiros e define um campeão', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const { c: liga, lineups } = jogaLiga(ids);
    expect(liga.totalRodadas).toBe(5);
    expect(liga.records).toHaveLength(10);

    let c = startKnockout(liga);
    expect(c.semis).toBeNull();
    const [primeiro, segundo] = standings(c.entrants, c.records).map((s) => s.id);
    expect(c.final).toEqual({ a: primeiro, b: segundo, records: [] });

    for (let i = 0; i < 5 && !c.campeao; i++) c = playKnockout(c, lineups);
    expect(c.campeao).toMatch(/^[a-e]$/);
    expect([c.final!.a, c.final!.b]).toContain(c.campeao);
    expect(c.final!.records.length).toBeGreaterThanOrEqual(2);
  });
});

describe('campeonato com 6 jogadores ou mais', () => {
  it('leva os 4 primeiros às semifinais (1º x 4º e 2º x 3º) e a final sai dos vencedores', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const { c: liga, lineups } = jogaLiga(ids);

    let c = startKnockout(liga);
    const [p1, p2, p3, p4] = standings(c.entrants, c.records).map((s) => s.id);
    expect(c.final).toBeNull();
    expect(c.semis).toEqual([
      { a: p1, b: p4, records: [] },
      { a: p2, b: p3, records: [] },
    ]);

    // As duas semifinais correm juntas.
    expect(nextFixtures(c)).toEqual({
      kind: 'mata',
      fixtures: [
        { id: 'semi-1-1', rodada: liga.totalRodadas + 1, a: p1, b: p4 },
        { id: 'semi-2-1', rodada: liga.totalRodadas + 1, a: p2, b: p3 },
      ],
    });

    for (let i = 0; i < 10 && !c.final; i++) c = playKnockout(c, lineups);
    expect(c.final).not.toBeNull();
    const vencedores = c.semis!.map((s) => finalWinner(s.records, s.a, s.b));
    expect(c.final!.a).toBe(vencedores[0]);
    expect(c.final!.b).toBe(vencedores[1]);
    expect(c.final!.records).toHaveLength(0);
    expect(c.campeao).toBeNull();

    for (let i = 0; i < 5 && !c.campeao; i++) c = playKnockout(c, lineups);
    expect(c.campeao).not.toBeNull();
    expect([c.final!.a, c.final!.b]).toContain(c.campeao);
    expect(nextFixtures(c)).toBeNull();
  });

  it('uma semifinal já decidida não entra na rodada seguinte', () => {
    const { c: liga, lineups } = jogaLiga(['a', 'b', 'c', 'd', 'e', 'f']);
    let c = startKnockout(liga);
    // Joga até uma das semifinais acabar (a outra pode continuar).
    for (let i = 0; i < 10 && c.semis!.every((s) => finalWinner(s.records, s.a, s.b) === null); i++) c = playKnockout(c, lineups);
    const pendentes = c.semis!.filter((s) => finalWinner(s.records, s.a, s.b) === null);
    const proximos = nextFixtures(c);
    if (pendentes.length === 1) {
      expect(proximos!.fixtures).toHaveLength(1);
      expect(proximos!.fixtures[0].a).toBe(pendentes[0].a);
    }
  });
});
