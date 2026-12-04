import { describe, expect, it } from 'vitest';
import { defaultLines, type TeamInput } from './engine/battle';
import { POOL } from './engine/characters';
import { createChamp, leagueOver, playFinalGame, playRound, startFinal } from './game';

describe('campeonato completo', () => {
  it('joga todas as rodadas, a final em melhor de 3 e define um campeão', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const lineups: Record<string, TeamInput> = Object.fromEntries(
      ids.map((id, i) => [id, { nome: id, postura: 'equilibrada', membros: defaultLines(POOL.slice(i * 5, i * 5 + 5)) }]),
    );
    let c = createChamp(ids.map((id) => ({ id, nome: id })));
    expect(c.totalRodadas).toBe(5);
    while (!leagueOver(c)) c = playRound(c, lineups);
    expect(c.records).toHaveLength(10);
    c = startFinal(c);
    for (let i = 0; i < 5 && !c.campeao; i++) c = playFinalGame(c, lineups);
    expect(c.campeao).toMatch(/^[a-e]$/);
    expect([c.final!.a, c.final!.b]).toContain(c.campeao);
    expect(c.final!.records.length).toBeGreaterThanOrEqual(2);
  });
});
