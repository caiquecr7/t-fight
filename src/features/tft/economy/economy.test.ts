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

describe('TFT evolução de estrelas (3 -> ★, ★+3 -> ★★, ★★+4 -> ★★★)', () => {
  it('funde 3 cartas 0★ em 1 carta ★ (priorizando quem já está em campo)', () => {
    const res = resolveAutoMerges([makeBoard('b0', 0)], [makeBench('s1'), makeBench('s2')]);
    expect(res.board).toHaveLength(1);
    expect(res.board[0].stars).toBe(1);
    expect(res.bench).toHaveLength(0);
    expect(res.merged).toHaveLength(1);
    expect(res.merged[0].newStars).toBe(1);
    expect(res.merged[0].copiesUsed).toBe(3);
  });

  it('funde 1 carta ★ em campo + 3 cópias 0★ no banco direto em ★★ (4 cartas na fusão, sem duplicar ★)', () => {
    const board = [makeBoard('b-star1', 1)];
    const bench2 = [makeBench('s1'), makeBench('s2')];
    expect(wouldMergeOnBuy(board, bench2, CAIO_SONO.id)).toBe(true);
    expect(shopProgressFor(board, bench2, CAIO_SONO.id)).toMatchObject({
      willEvolve: true,
      targetStar: 2,
    });

    const res = resolveAutoMerges(board, [...bench2, makeBench('s3')]);
    expect(res.board).toHaveLength(1);
    expect(res.board[0].stars).toBe(2);
    expect(res.bench).toHaveLength(0);
    expect(res.merged).toHaveLength(1);
    expect(res.merged[0].newStars).toBe(2);
    expect(res.merged[0].copiesUsed).toBe(4);
  });

  it('quando já existe ★★ em campo, 3 cópias 0★ no banco aguardam a 4ª sem virar outro ★ separado', () => {
    const board = [makeBoard('b-star2', 2)];
    const bench3 = [makeBench('s1'), makeBench('s2'), makeBench('s3')];

    // Com 3 cópias 0★ no banco ainda falta 1 para ★★★ — NÃO pode virar outro ★!
    const mid = resolveAutoMerges(board, bench3);
    expect(mid.board).toHaveLength(1);
    expect(mid.board[0].stars).toBe(2);
    expect(mid.bench).toHaveLength(3);
    expect(mid.bench.every((b) => b.stars === 0)).toBe(true);
    expect(mid.merged).toHaveLength(0);

    expect(wouldMergeOnBuy(mid.board, mid.bench, CAIO_SONO.id)).toBe(true);

    // Ao comprar a 4ª cópia 0★ (totalizando 5 cartas com a ★★), funde em ★★★!
    const fin = resolveAutoMerges(mid.board, [...mid.bench, makeBench('s4')]);
    expect(fin.board).toHaveLength(1);
    expect(fin.board[0].stars).toBe(3);
    expect(fin.bench).toHaveLength(0);
    expect(fin.merged).toHaveLength(1);
    expect(fin.merged[0].newStars).toBe(3);
    expect(fin.merged[0].copiesUsed).toBe(5);
  });

  it('contabiliza corretamente o total de cópias investidas (1 / 3 / 6 / 10)', () => {
    expect(copiesInStar(0)).toBe(1);
    expect(copiesInStar(1)).toBe(3);
    expect(copiesInStar(2)).toBe(6);
    expect(copiesInStar(3)).toBe(10);
  });
});
