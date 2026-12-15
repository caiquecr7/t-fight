import { describe, expect, it } from 'vitest';
import type { Character } from '../../../core/characters';
import { copiesInStar, resolveAutoMerges, shopProgressFor, wouldMergeOnBuy } from './economy';
import type { BenchPiece, PlacedPiece } from '../battle/engine';

const CAIO_SONO: Character = {
  id: 'caio-sono',
  nome: 'Caio Sono',
  classe: 'mago',
  ovr: 74,
};

function makeBoard(uid: string, stars: 0 | 1 | 2 | 3): PlacedPiece {
  return { uid, char: CAIO_SONO, stars, progress: 0, hex: { col: 1, row: 4 } };
}

function makeBench(uid: string, stars: 0 | 1 | 2 | 3 = 0): BenchPiece {
  return { uid, char: CAIO_SONO, stars, progress: 0 };
}

describe('TFT evolução de estrelas (3 cópias -> ★, 5 -> ★★, 8 -> ★★★; banco + campo contam juntos)', () => {
  it('funde 3 cartas 0★ em 1 carta ★ (priorizando quem já está em campo)', () => {
    const res = resolveAutoMerges([makeBoard('b0', 0)], [makeBench('s1'), makeBench('s2')]);
    expect(res.board).toHaveLength(1);
    expect(res.board[0].stars).toBe(1);
    expect(res.bench).toHaveLength(0);
    expect(res.merged).toHaveLength(1);
    expect(res.merged[0].newStars).toBe(1);
    expect(res.merged[0].copiesUsed).toBe(3);
  });

  it('1 cópia em campo + 4 no banco (5 cópias 0★) viram ★★ direto', () => {
    const res = resolveAutoMerges([makeBoard('b0', 0)], [makeBench('s1'), makeBench('s2'), makeBench('s3'), makeBench('s4')]);
    expect(res.board).toHaveLength(1);
    expect(res.board[0].stars).toBe(2);
    expect(res.bench).toHaveLength(0);
    expect(res.merged).toHaveLength(1);
    expect(res.merged[0].newStars).toBe(2);
    expect(res.merged[0].copiesUsed).toBe(5);
  });

  it('carta ★ em campo + 2 cópias 0★ no banco (5 no total) viram ★★', () => {
    const board = [makeBoard('b-star1', 1)];
    expect(wouldMergeOnBuy(board, [makeBench('s1')], CAIO_SONO.id)).toBe(true);
    expect(shopProgressFor(board, [makeBench('s1')], CAIO_SONO.id)).toMatchObject({ willEvolve: true, targetStar: 2 });
    const res = resolveAutoMerges(board, [makeBench('s1'), makeBench('s2')]);
    expect(res.board[0].stars).toBe(2);
    expect(res.bench).toHaveLength(0);
  });

  it('8 cópias 0★ (campo + banco) viram ★★★ direto, e a 7ª cópia sobra como ★★ + 2', () => {
    const sete = resolveAutoMerges(
      [makeBoard('b0', 0)],
      [makeBench('s1'), makeBench('s2'), makeBench('s3'), makeBench('s4'), makeBench('s5'), makeBench('s6')],
    );
    expect(sete.board[0].stars).toBe(2);
    expect(sete.bench).toHaveLength(2);

    const oito = resolveAutoMerges(sete.board, [...sete.bench, makeBench('s7')]);
    expect(oito.board).toHaveLength(1);
    expect(oito.board[0].stars).toBe(3);
    expect(oito.bench).toHaveLength(0);
    expect(oito.merged[0].copiesUsed).toBe(8);
  });

  it('★★ em campo + 3 cópias 0★ no banco viram ★★★ (5 + 3 = 8)', () => {
    const res = resolveAutoMerges([makeBoard('b-star2', 2)], [makeBench('s1'), makeBench('s2'), makeBench('s3')]);
    expect(res.board[0].stars).toBe(3);
    expect(res.bench).toHaveLength(0);
  });

  it('contabiliza corretamente o total de cópias investidas (1 / 3 / 5 / 8)', () => {
    expect(copiesInStar(0)).toBe(1);
    expect(copiesInStar(1)).toBe(3);
    expect(copiesInStar(2)).toBe(5);
    expect(copiesInStar(3)).toBe(8);
  });
});
