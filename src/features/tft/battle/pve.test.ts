import { describe, expect, it } from 'vitest';
import type { Character } from '../../../core/characters';
import { createBattleState, stepBattle, type PlacedPiece } from './engine';
import { buildPveEncounter, rollPveReward, stageEventFor } from './pve';

const makeChar = (id: string, classe: Character['classe'], ovr: number): Character => ({
  id,
  nome: id,
  classe,
  ovr,
});

function runSim(a: PlacedPiece[], b: PlacedPiece[], seed = 101) {
  const st = createBattleState(a, b, seed);
  for (let i = 0; i < 60 * 90 && !st.finished; i++) stepBattle(st, 1 / 60);
  return st;
}

describe('Balanceamento early-game (Tanque vs DPS) e Eventos PvE (Monstros & Dragão)', () => {
  it('ciclo de eventos alterna a cada 3 lutas: 1-4 Monstros, 2-4 Contexto, 3-4 Dragão, 4-4 Contexto, 5-4 Dragão Ancião', () => {
    expect(stageEventFor(1)).toBe('monsters');
    expect(stageEventFor(2)).toBe('contexto');
    expect(stageEventFor(3)).toBe('dragon');
    expect(stageEventFor(4)).toBe('contexto');
    expect(stageEventFor(5)).toBe('dragon');
  });

  it('early game estilo LoL: 2 carries 0★ derrubam um Tanque 0★ sem travar até Overtime', () => {
    const dps: PlacedPiece[] = [
      { uid: 'w1', char: makeChar('w1', 'guerreiro', 75), stars: 0, hex: { col: 2, row: 3 } },
      { uid: 'm1', char: makeChar('m1', 'mago', 75), stars: 0, hex: { col: 4, row: 5 } },
    ];
    const tank: PlacedPiece[] = [
      { uid: 't1', char: makeChar('t1', 'tanque', 75), stars: 0, hex: { col: 3, row: 2 } },
    ];
    const st = runSim(dps, tank, 77);
    expect(st.finished).toBe(true);
    expect(st.winner).toBe(0);
    // Deve cair rápido (estilo TFT early game), bem antes do Overtime de 40s!
    expect(st.elapsed).toBeLessThan(20);
  });

  it('Estágio 1-4 Monstros (2 Lacaios + 1 Golem AoE): time fraco sofre/perde e time bem montado vence', () => {
    const enc = buildPveEncounter('monsters', 1);
    expect(enc.pieces).toHaveLength(3);

    // Time fraco (só 2 peças 0★) deve perder para os 3 monstros
    const weakTeam: PlacedPiece[] = [
      { uid: 'p1', char: makeChar('p1', 'guerreiro', 66), stars: 0, hex: { col: 2, row: 3 } },
      { uid: 'p2', char: makeChar('p2', 'mago', 66), stars: 0, hex: { col: 4, row: 5 } },
    ];
    const stWeak = runSim(weakTeam, enc.pieces, 55);
    expect(stWeak.winner).toBe(1);

    // Time de Estágio 1-4 arrumado (4 peças com 1★ e sinergia) vence
    const solidTeam: PlacedPiece[] = [
      { uid: 'p1', char: makeChar('p1', 'tanque', 76), stars: 1, hex: { col: 3, row: 3 } },
      { uid: 'p2', char: makeChar('p2', 'guerreiro', 76), stars: 1, hex: { col: 2, row: 3 } },
      { uid: 'p3', char: makeChar('p3', 'mago', 76), stars: 1, hex: { col: 1, row: 5 } },
      { uid: 'p4', char: makeChar('p4', 'mago', 76), stars: 0, hex: { col: 5, row: 5 } },
    ];
    const stSolid = runSim(solidTeam, enc.pieces, 55);
    expect(stSolid.winner).toBe(0);
  });

  it('Estágio 3-4 Dragão Infernal voa, cospe Bafo Infernal com queimadura e recompensa matador mais rápido', () => {
    const dragon = buildPveEncounter('dragon', 3);
    expect(dragon.pieces).toHaveLength(1);
    const elder = buildPveEncounter('dragon', 5);
    expect(elder.enemyName).toContain('Ancião');

    const team: PlacedPiece[] = [
      { uid: 'p1', char: makeChar('p1', 'tanque', 82), stars: 2, hex: { col: 3, row: 3 } },
      { uid: 'p2', char: makeChar('p2', 'guerreiro', 82), stars: 2, hex: { col: 1, row: 3 } },
      { uid: 'p3', char: makeChar('p3', 'mago', 84), stars: 2, hex: { col: 0, row: 5 } },
      { uid: 'p4', char: makeChar('p4', 'assassino', 84), stars: 2, hex: { col: 6, row: 5 } },
      { uid: 'p5', char: makeChar('p5', 'curandeiro', 80), stars: 1, hex: { col: 4, row: 5 } },
      { uid: 'p6', char: makeChar('p6', 'guerreiro', 84), stars: 2, hex: { col: 5, row: 3 } },
    ];
    const st = createBattleState(team, dragon.pieces, 303);
    let breathed = false;
    for (let i = 0; i < 60 * 60 && !st.finished; i++) {
      const evs = stepBattle(st, 1 / 60);
      if (evs.some((e) => e.kind === 'skill-cast' && e.skillId === 'hb-pve-dragon-breath')) breathed = true;
    }
    expect(breathed).toBe(true);

    const fastRew = rollPveReward({ kind: 'dragon', stage: 3, won: true, enemiesKilled: 1, bossHpLostFrac: 1, fastestSlayer: true, seedKey: 'k' });
    expect(fastRew.gold).toBe(13); // 8g base + 5g mais rápido
    expect(fastRew.items).toHaveLength(2);
    const halfRew = rollPveReward({ kind: 'dragon', stage: 3, won: false, enemiesKilled: 0, bossHpLostFrac: 0.6, seedKey: 'k' });
    expect(halfRew.items).toHaveLength(1);
    expect(halfRew.gold).toBe(4);
  });
});
