import { describe, expect, it } from 'vitest';
import { POOL } from '../../../core/characters';
import { CLASS_IDS } from '../../../core/classes';
import { buildVariedMatchRoster } from '../economy/liarsDraft';
import { createBattleState, stepBattle } from './engine';
import { POWERS_BY_CLASS, rollAwakeningChoices, SUPER_POWERS, type PowerId } from './powers';
import { skillPowerMultFor } from './types';

describe('Elenco Variado + 55 Super Poderes ★★★ (Escolha de 2)', () => {
  it('monta elenco balanceado e amplo (45/50/55 heróis, 9/10/11 por classe) com alta variedade entre seeds', () => {
    for (const [count, expectedPerClass] of [
      [4, 9],
      [6, 9],
      [8, 10],
      [12, 11],
    ] as const) {
      const roster = buildVariedMatchRoster(POOL, 12345 + count, count);
      expect(roster.length).toBe(expectedPerClass * 5);

      const ids = new Set(roster.map((c) => c.id));
      expect(ids.size).toBe(expectedPerClass * 5);

      for (const cls of CLASS_IDS) {
        const ofClass = roster.filter((c) => c.classe === cls);
        expect(ofClass.length).toBe(expectedPerClass);
      }
    }

    // Verifica que diferentes partidas trazem elencos realmente variados (sem repetir 100% os mesmos bonecos!)
    const seenAcrossMatches = new Set<string>();
    for (let s = 1; s <= 12; s++) {
      for (const c of buildVariedMatchRoster(POOL, s * 7919, 6)) {
        seenAcrossMatches.add(c.id);
      }
    }
    expect(seenAcrossMatches.size).toBeGreaterThan(85);
  });

  it('catálogo possui 11 Super Poderes por classe (55 total) e rollAwakeningChoices sorteia 2 distintos', () => {
    let total = 0;
    for (const cls of CLASS_IDS) {
      const list = POWERS_BY_CLASS[cls];
      expect(list.length).toBe(11);
      total += list.length;
      for (const pid of list) {
        expect(SUPER_POWERS[pid].classe).toBe(cls);
      }

      const firstPick = rollAwakeningChoices(cls, [], () => 0.42, 2);
      expect(firstPick.length).toBe(2);
      expect(new Set(firstPick).size).toBe(2);

      const secondPick = rollAwakeningChoices(cls, firstPick, () => 0.17, 2);
      expect(secondPick.length).toBe(2);
      for (const pid of secondPick) {
        expect(firstPick).not.toContain(pid);
      }
    }
    expect(total).toBe(55);
  });

  it('0★-2★ usam ult base da classe (powerId null) e ★★★ dispara o Super Poder escolhido', () => {
    const mage = POOL.find((c) => c.classe === 'mago')!;
    const tank = POOL.find((c) => c.classe === 'tanque')!;

    // 2★ não usa Super Poder ★★★
    const s2 = createBattleState(
      [{ uid: 'p0', char: mage, stars: 2, hex: { col: 3, row: 5 } }],
      [{ uid: 'e0', char: tank, stars: 1, hex: { col: 3, row: 1 } }],
      77,
      { [mage.id]: 'mago-raios' as PowerId },
    );
    expect(s2.units[0].powerId).toBeNull();

    // 3★ dispara o Super Poder ★★★ escolhido
    const s3 = createBattleState(
      [{ uid: 'p0', char: mage, stars: 3, hex: { col: 3, row: 5 } }],
      [{ uid: 'e0', char: tank, stars: 1, hex: { col: 3, row: 1 } }],
      77,
      { [mage.id]: 'mago-raios' as PowerId },
    );
    expect(s3.units[0].powerId).toBe('mago-raios');
    s3.units[0].mana = 100;
    s3.units[0].cooldown = 0;

    let sawSuperPowerTag = false;
    for (let i = 0; i < 40; i++) {
      const evs = stepBattle(s3, 0.05);
      if (evs.some((e) => e.kind === 'status-tag' && e.text.includes('Fúria dos Céus'))) {
        sawSuperPowerTag = true;
        break;
      }
    }
    expect(sawSuperPowerTag).toBe(true);
  });

  it('ativa Overtime (+40% aos 25s e +80% aos 55s) sem encerrar precocemente aos 45s', () => {
    const tank = POOL.find((c) => c.classe === 'tanque')!;
    const state = createBattleState(
      [{ uid: 'p0', char: tank, stars: 3, hex: { col: 3, row: 5 } }],
      [{ uid: 'e0', char: tank, stars: 3, hex: { col: 3, row: 1 } }],
      99,
    );
    // Dá muito HP para sobreviver até além dos 60s e testar os 2 patamares de Morte Súbita
    for (const u of state.units) {
      u.hp = 500_000;
      u.maxHp = 500_000;
    }

    const overtimes: Array<{ tier: number; bonusPct: number; atSec: number }> = [];
    let finishedAt46 = false;
    for (let i = 0; i < 75 * 60; i++) {
      const evs = stepBattle(state, 1 / 60);
      for (const ev of evs) {
        if (ev.kind === 'overtime') overtimes.push({ tier: ev.tier, bonusPct: ev.bonusPct, atSec: ev.atSec });
      }
      if (Math.abs(state.elapsed - 46) < 0.02) finishedAt46 = state.finished;
    }

    expect(finishedAt46).toBe(false);
    expect(overtimes).toEqual([
      { tier: 1, bonusPct: 25, atSec: 40 },
      { tier: 2, bonusPct: 60, atSec: 60 },
    ]);
    expect(state.overtimeTier).toBe(2);
  });

  it('escala potência dos Super Poderes 3★ por raridade e encadeia saltos em Assassino Lendário 3★', () => {
    expect(skillPowerMultFor(3, 92)).toBeGreaterThan(skillPowerMultFor(3, 83));
    expect(skillPowerMultFor(3, 83)).toBeGreaterThan(skillPowerMultFor(3, 74));
    expect(skillPowerMultFor(3, 74)).toBeGreaterThan(skillPowerMultFor(3, 64));

    const legAss = POOL.find((c) => c.classe === 'assassino' && c.ovr >= 89)!;
    const targets = POOL.filter((c) => c.classe === 'mago' && c.ovr <= 77).slice(0, 3);
    const s = createBattleState(
      [{ uid: 'p0', char: legAss, stars: 3, hex: { col: 3, row: 1 } }],
      [
        { uid: 'e0', char: targets[0], stars: 0 as const, hex: { col: 3, row: 0 } },
        { uid: 'e1', char: targets[1], stars: 0 as const, hex: { col: 0, row: 0 } },
        { uid: 'e2', char: targets[2], stars: 0 as const, hex: { col: 6, row: 0 } },
      ],
      55,
      { [legAss.id]: 'ass-execucao' as PowerId },
    );
    s.leapDone = true;
    s.units[0].mana = s.units[0].maxMana;
    s.units[0].cooldown = 0;

    let leaps = 0;
    for (let i = 0; i < 40; i++) {
      const evs = stepBattle(s, 0.05);
      leaps += evs.filter((e) => e.kind === 'leap').length;
      if (s.finished) break;
    }
    expect(leaps).toBeGreaterThanOrEqual(2);
    expect(s.units.filter((u) => u.team === 1 && !u.alive).length).toBe(3);
  });
});
