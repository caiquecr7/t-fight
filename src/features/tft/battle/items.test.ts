import { describe, expect, it } from 'vitest';
import { combineItems, equipItem, itemDropsForRound, rollRoundItemDrops, sumItemMods, COMBO_ITEM_IDS, ITEMS } from './items';

describe('itens combináveis', () => {
  it('combina os 6 pares de receita em qualquer ordem e recusa os demais', () => {
    for (const id of COMBO_ITEM_IDS) {
      const [a, b] = ITEMS[id].recipe!;
      expect(combineItems(a, b)).toBe(id);
      expect(combineItems(b, a)).toBe(id);
    }
    expect(combineItems('chinelo', 'chinelo')).toBeNull();
  });

  it('componente equipado funde com outro e ocupa só 1 espaço; limite de 3 itens', () => {
    const r = equipItem(['queijo'], 'tijolo');
    expect(r?.items).toEqual(['queijadinha']);
    expect(r?.combined).toBe(true);
    expect(equipItem(['linux', 'kipa', 'devorador'], 'chinelo')).toBeNull();
  });

  it('soma bônus e limita resistência a atordoamento', () => {
    const m = sumItemMods(['linux', 'queijadinha']);
    expect(m.hpPct).toBeCloseTo(0.25);
    expect(m.stunResist).toBeLessThanOrEqual(0.8);
  });

  it('drops são determinísticos e só caem em rodadas fixas', () => {
    expect(itemDropsForRound(1)).toBe(0);
    expect(itemDropsForRound(2)).toBe(1);
    expect(itemDropsForRound(5)).toBe(0);
    expect(itemDropsForRound(6)).toBe(1);
    expect(rollRoundItemDrops('a', 3)).toEqual(rollRoundItemDrops('a', 3));
  });
});
