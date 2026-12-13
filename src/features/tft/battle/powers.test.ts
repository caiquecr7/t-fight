import { describe, expect, it } from 'vitest';
import { POOL } from '../../../core/characters';
import { CLASS_IDS, tierOf } from '../../../core/classes';
import { buildMatchRoster, buildTftAuctionDeck, rosterProfileForPlayers } from '../economy/auction';
import { createBattleState, stepBattle } from './engine';
import { POWERS_BY_CLASS, rollAwakeningChoices, SUPER_POWERS, type PowerId } from './powers';

describe('Elenco Balanceado + 55 Super Poderes ★★★ (Escolha de 3)', () => {
  it('monta exatamente 6/7/8 heróis por classe para 4-6 / 7-9 / 10-12 jogadores', () => {
    for (const count of [4, 6, 8, 12]) {
      const prof = rosterProfileForPlayers(count);
      const roster = buildMatchRoster(POOL, 12345 + count, count);
      expect(roster.length).toBe(prof.total);

      const ids = new Set(roster.map((c) => c.id));
      expect(ids.size).toBe(prof.total);

      for (const cls of CLASS_IDS) {
        const ofClass = roster.filter((c) => c.classe === cls);
        expect(ofClass.length).toBe(prof.perClass);
      }
    }
  });

  it('Leilão Inicial traz apenas Tiriça/Comum + ~3% Raro e ZERO Lendário', () => {
    const roster = buildMatchRoster(POOL, 999, 6);
    const deck = buildTftAuctionDeck(roster, 200, 999);
    const lendarios = deck.filter((c) => tierOf(c.ovr) === 'lendario');
    const raros = deck.filter((c) => tierOf(c.ovr) === 'raro');
    expect(lendarios.length).toBe(0);
    expect(raros.length).toBeLessThanOrEqual(20);
  });

  it('catálogo possui 11 Super Poderes por classe (55 total) e rollAwakeningChoices sorteia 3 distintos', () => {
    let total = 0;
    for (const cls of CLASS_IDS) {
      const list = POWERS_BY_CLASS[cls];
      expect(list.length).toBe(11);
      total += list.length;
      for (const pid of list) {
        expect(SUPER_POWERS[pid].classe).toBe(cls);
      }

      const firstPick = rollAwakeningChoices(cls, [], () => 0.42, 3);
      expect(firstPick.length).toBe(3);
      expect(new Set(firstPick).size).toBe(3);

      const secondPick = rollAwakeningChoices(cls, firstPick, () => 0.17, 3);
      expect(secondPick.length).toBe(3);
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
    // Dá muito HP para sobreviver até além dos 55s e testar os 2 patamares de Morte Súbita
    for (const u of state.units) {
      u.hp = 500_000;
      u.maxHp = 500_000;
    }

    const overtimes: Array<{ tier: number; bonusPct: number; atSec: number }> = [];
    let finishedAt46 = false;
    for (let i = 0; i < 60 * 60; i++) {
      const evs = stepBattle(state, 1 / 60);
      for (const ev of evs) {
        if (ev.kind === 'overtime') overtimes.push({ tier: ev.tier, bonusPct: ev.bonusPct, atSec: ev.atSec });
      }
      if (Math.abs(state.elapsed - 46) < 0.02) finishedAt46 = state.finished;
    }

    expect(finishedAt46).toBe(false);
    expect(overtimes).toEqual([
      { tier: 1, bonusPct: 40, atSec: 25 },
      { tier: 2, bonusPct: 80, atSec: 55 },
    ]);
    expect(state.overtimeTier).toBe(2);
  });
});
