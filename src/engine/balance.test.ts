import { describe, expect, it } from 'vitest';
import { amplitudes, createMatrixSimulation, mostLopsided, outOfMeta, runBalance, variantsFor } from './balance';
import { formationsFor } from './formations';

describe('balance: matriz formação x postura', () => {
  it('tem uma linha por formação e postura', () => {
    expect(variantsFor(3)).toHaveLength(formationsFor(3).length * 3);
    expect(variantsFor(5)).toHaveLength(formationsFor(5).length * 3);
  });

  it('a matriz é espelhada: linha vence coluna + coluna vence linha = 100%', () => {
    const r = runBalance(3, 8);
    const n = r.variants.length;
    expect(r.complete).toBe(true);
    for (let i = 0; i < n; i++) {
      expect(Number.isNaN(r.win[i][i])).toBe(true);
      for (let j = i + 1; j < n; j++) expect(r.win[i][j] + r.win[j][i]).toBeCloseTo(1, 10);
    }
  });

  it('é determinística: mesma entrada, mesma matriz', () => {
    expect(runBalance(3, 6).win).toEqual(runBalance(3, 6).win);
  });

  it('a média de cada linha fica entre 0 e 1 e a soma das médias é a de um jogo de soma zero', () => {
    const r = runBalance(3, 8);
    r.avg.forEach((a) => {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
    });
    expect(r.avg.reduce((s, x) => s + x, 0) / r.avg.length).toBeCloseTo(0.5, 10);
  });

  it('dá para rodar aos poucos: cada passo joga um par e a matriz vai se preenchendo', () => {
    const sim = createMatrixSimulation(3, 4);
    expect(sim.done).toBe(false);
    sim.step();
    const parcial = sim.result();
    expect(parcial.complete).toBe(false);
    expect(parcial.playedPairs).toBe(1);
    expect(Number.isNaN(parcial.win[0][1])).toBe(false);
    expect(Number.isNaN(parcial.win[0][2])).toBe(true);
    while (!sim.done) sim.step();
    expect(sim.result().playedPairs).toBe(sim.result().totalPairs);
  });

  it('resume amplitude por formação e os confrontos mais desiguais', () => {
    const r = runBalance(3, 8);
    expect(amplitudes(r)).toHaveLength(formationsFor(3).length);
    const pares = mostLopsided(r, 3);
    expect(pares).toHaveLength(3);
    expect(Math.abs(pares[0].wr - 0.5)).toBeGreaterThanOrEqual(Math.abs(pares[2].wr - 0.5));
  });

  it('a meta é de 45% a 55%', () => {
    expect(outOfMeta(0.5)).toBe(false);
    expect(outOfMeta(0.44)).toBe(true);
    expect(outOfMeta(0.56)).toBe(true);
  });
});
