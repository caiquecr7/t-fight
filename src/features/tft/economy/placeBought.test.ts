import { describe, expect, it } from 'vitest';
import { POOL } from '../../../core/characters';
import { placeBought } from './economy';

const piece = (uid: string, i: number) => ({ uid, char: POOL[i], stars: 0 as const, progress: 0 });

describe('placeBought (comprar arrastando)', () => {
  const nova = piece('nova', 0);
  const antiga = piece('antiga', 1);

  it('solta num espaço do banco, trocando com quem já estava lá', () => {
    const r = placeBought([], [{ ...antiga, slot: 0 }, { ...nova, slot: 1 }], 'nova', { slot: 0 }, 3, true);
    expect(r.bench.find((b) => b.uid === 'nova')?.slot).toBe(0);
    expect(r.bench.find((b) => b.uid === 'antiga')?.slot).toBe(1);
  });

  it('solta num hex livre do campo', () => {
    const r = placeBought([], [nova], 'nova', { hex: { col: 2, row: 4 } }, 3, true);
    expect(r.board.map((p) => p.uid)).toEqual(['nova']);
    expect(r.bench).toEqual([]);
  });

  it('em hex ocupado, o antigo volta para o banco', () => {
    const hex = { col: 2, row: 4 };
    const r = placeBought([{ ...antiga, hex }], [nova], 'nova', { hex }, 1, true);
    expect(r.board.map((p) => p.uid)).toEqual(['nova']);
    expect(r.bench.map((p) => p.uid)).toEqual(['antiga']);
  });

  it('fica no banco se o campo está cheio, é luta ou o hex é do inimigo', () => {
    const board = [{ ...antiga, hex: { col: 0, row: 4 } }];
    for (const [hex, level, can] of [[{ col: 2, row: 4 }, 1, true], [{ col: 2, row: 4 }, 3, false], [{ col: 2, row: 0 }, 3, true]] as const) {
      const r = placeBought(board, [nova], 'nova', { hex }, level, can);
      expect(r.board).toBe(board);
      expect(r.bench.map((p) => p.uid)).toEqual(['nova']);
    }
  });
});
