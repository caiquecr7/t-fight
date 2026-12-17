import { describe, expect, it } from 'vitest';
import type { Character } from '../../../core/characters';
import { applyConsumableItem } from './consumables';
import { createBattleState } from './engine';
import { applyDamage, setCastMul } from './types';
import { combineItems, equipItem, mergeInBag, itemDropsForRound, rollRoundItemDrops, sumItemMods, COMBO_ITEM_IDS, ITEMS, type ItemId } from './items';

const DEMO_CHAR: Character = {
  id: 'demo-hero',
  nome: 'Heroi Demo',
  classe: 'guerreiro',
  ovr: 75,
};

describe('itens combináveis', () => {
  it('combina todas as receitas (incluindo duplos) em qualquer ordem e recusa os demais', () => {
    for (const id of COMBO_ITEM_IDS) {
      const [a, b] = ITEMS[id].recipe!;
      expect(combineItems(a, b)).toBe(id);
      expect(combineItems(b, a)).toBe(id);
    }
    expect(combineItems('chinelo', 'chinelo')).toBe('chinelao');
    expect(combineItems('chinelo', 'pendrive')).toBe('atestado');
    expect(combineItems('chinelo', 'duplicador')).toBeNull();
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

  it('consumíveis não ocupam slots de item e funcionam (duplicador x2, removedor, reforjador)', () => {
    expect(equipItem([], 'duplicador_duplo')).toBeNull();
    expect(equipItem([], 'removedor')).toBeNull();

    // Duplicador Duplo cria 2 cópias e já funde 1 + 2 = 3 cópias -> 1★!
    const dup = applyConsumableItem({
      consumable: 'duplicador_duplo',
      itemIdx: 0,
      targetUid: 'u1',
      board: [{ uid: 'u1', char: DEMO_CHAR, stars: 0, progress: 0, hex: { col: 1, row: 4 } }],
      bench: [],
      items: ['duplicador_duplo'],
      inPrep: true,
      uidPrefix: 'p1',
      seed: 10,
    });
    expect(dup.ok).toBe(true);
    if (dup.ok) {
      expect(dup.board[0].stars).toBe(1);
      expect(dup.bench).toHaveLength(0);
      expect(dup.items).toHaveLength(0);
    }

    // Bloqueia duplicador x2 quando banco só tem 1 vaga e não há fusão (carta já está 3★)
    const fullBench = Array.from({ length: 11 }, (_, i) => ({
      uid: `b${i}`,
      char: { ...DEMO_CHAR, id: `other-${i}` },
      stars: 0 as const,
      progress: 0,
      slot: i,
    }));
    const blocked = applyConsumableItem({
      consumable: 'duplicador_duplo',
      itemIdx: 0,
      targetUid: 'u3',
      board: [{ uid: 'u3', char: DEMO_CHAR, stars: 3, progress: 0, hex: { col: 1, row: 4 } }],
      bench: fullBench,
      items: ['duplicador_duplo'],
      inPrep: true,
      uidPrefix: 'p1',
      seed: 11,
    });
    expect(blocked.ok).toBe(false);

    // Removedor devolve itens equipados para a Forja
    const rem = applyConsumableItem({
      consumable: 'removedor',
      itemIdx: 0,
      targetUid: 'u1',
      board: [{ uid: 'u1', char: DEMO_CHAR, stars: 0, progress: 0, items: ['linux', 'chinelo'], hex: { col: 1, row: 4 } }],
      bench: [],
      items: ['removedor', 'queijo'],
      inPrep: true,
      uidPrefix: 'p1',
      seed: 12,
    });
    expect(rem.ok).toBe(true);
    if (rem.ok) {
      expect(rem.board[0].items).toEqual([]);
      expect(rem.items).toEqual(['queijo', 'linux', 'chinelo']);
    }

    // Reforjador troca base->base e combo->combo por outros diferentes
    const orig: ItemId[] = ['chinelo', 'linux'];
    const ref = applyConsumableItem({
      consumable: 'reforjador',
      itemIdx: 0,
      targetUid: 'u1',
      board: [{ uid: 'u1', char: DEMO_CHAR, stars: 0, progress: 0, items: orig, hex: { col: 1, row: 4 } }],
      bench: [],
      items: ['reforjador'],
      inPrep: true,
      uidPrefix: 'p1',
      seed: 13,
    });
    expect(ref.ok).toBe(true);
    if (ref.ok) {
      const next = ref.board[0].items ?? [];
      expect(next).toHaveLength(2);
      expect(ITEMS[next[0]].kind).toBe('base');
      expect(next[0]).not.toBe('chinelo');
      expect(ITEMS[next[1]].kind).toBe('combo');
      expect(next[1]).not.toBe('linux');
    }
  });
});

describe('itens de defesa', () => {
  const luta = (itens: ItemId[]) =>
    createBattleState(
      [{ uid: 'a', char: DEMO_CHAR, stars: 0, hex: { col: 1, row: 4 }, items: itens }],
      [{ uid: 'b', char: { ...DEMO_CHAR, id: 'outro' }, stars: 3, hex: { col: 1, row: 1 }, items: ['chinelo'] }],
      7,
    );
  const skill = (s: ReturnType<typeof luta>, dano: number) => {
    setCastMul(1, true);
    const r = applyDamage(s, s.units[0], dano, { crit: false, magic: true, attacker: s.units[1] });
    setCastMul(1);
    return r;
  };

  it('Peak limita o golpe de skill e Firewall bloqueia a primeira', () => {
    const peak = luta(['peak']);
    expect(skill(peak, 1e6)).toBeLessThanOrEqual(Math.round(peak.units[0].maxHp * 0.35));
    expect(peak.units[0].alive).toBe(true);
    const fw = luta(['firewall']);
    expect(skill(fw, 500)).toBe(0);
    expect(skill(fw, 500)).toBeGreaterThan(0);
  });

  it('Atestado evita uma morte', () => {
    const at = luta(['atestado']);
    skill(at, 1e6);
    expect(at.units[0].hp).toBe(1);
    expect(skill(at, 1e6)).toBe(0);
  });
});

describe('Arquitetosco', () => {
  it('se forma na bolsa, não na carta, e transforma outro item', () => {
    expect(combineItems('queijo', 'chave')).toBe('arquitetosco');
    expect(equipItem(['queijo'], 'chave')?.items).toEqual(['queijo', 'chave']);
    expect(equipItem([], 'arquitetosco')).toBeNull();
    for (let i = 0; i < 20; i++) {
      const novo = mergeInBag('arquitetosco', 'chinelo', () => i / 20)!;
      expect(novo).not.toBe('chinelo');
      expect(['base', 'combo']).toContain(ITEMS[novo].kind);
    }
    expect(mergeInBag('arquitetosco', 'duplicador', () => 0)).toBeNull();
  });
});
