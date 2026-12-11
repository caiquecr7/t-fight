import { describe, expect, it } from 'vitest';
import { findMatchupFor, pairRoundMatchups } from './matchmaking';

describe('TFT matchmaking com Fantasma', () => {
  it('pareia todos em 1v1 real quando o número de vivos é par (6 e 12)', () => {
    for (const count of [4, 6, 12]) {
      const ids = Array.from({ length: count }, (_, i) => `p${i}`);
      const pairs = pairRoundMatchups(ids, 42);
      expect(pairs).toHaveLength(count / 2);
      expect(pairs.every((p) => !p.bIsGhost)).toBe(true);
      for (const id of ids) {
        const m = findMatchupFor(pairs, id);
        expect(m).not.toBeNull();
        expect(m!.againstGhost).toBe(false);
        expect(m!.opponentId).not.toBe(id);
      }
    }
  });

  it('cria exatamente 1 confronto contra Fantasma quando o número de vivos é ímpar (3, 5, 11)', () => {
    for (const count of [3, 5, 11]) {
      const ids = Array.from({ length: count }, (_, i) => `p${i}`);
      const pairs = pairRoundMatchups(ids, 99);
      const ghosts = pairs.filter((p) => p.bIsGhost);
      expect(ghosts).toHaveLength(1);
      expect(pairs).toHaveLength(Math.ceil(count / 2));

      // Todo jogador vivo tem exatamente 1 confronto (ninguém fica de folga!)
      for (const id of ids) {
        const m = findMatchupFor(pairs, id);
        expect(m).not.toBeNull();
        expect(m!.opponentId).not.toBe(id);
      }

      // O dono do fantasma continua tendo seu próprio confronto real
      const ghostOwner = ghosts[0].b;
      const ownerMatchup = findMatchupFor(pairs, ghostOwner);
      expect(ownerMatchup).not.toBeNull();
      expect(ownerMatchup!.againstGhost).toBe(false);
    }
  });
});
