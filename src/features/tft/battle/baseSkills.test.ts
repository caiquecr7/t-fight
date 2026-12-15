import { describe, expect, it } from 'vitest';
import { POOL } from '../../../core/characters';
import { CLASS_IDS } from '../../../core/classes';
import { BASE_SKILLS, BASE_SKILLS_BY_CLASS, type BaseSkillId } from './baseSkills';
import { createBattleState, stepBattle } from './engine';
import { BASE_FX } from '../render/baseFx';

describe('Habilidades Base (50 skills — 10 por classe)', () => {
  it('cada classe possui 10 habilidades base registradas em BASE_SKILLS e BASE_FX', () => {
    let total = 0;
    for (const cls of CLASS_IDS) {
      const pool = BASE_SKILLS_BY_CLASS[cls];
      expect(pool.length).toBe(10);
      expect(new Set(pool).size).toBe(10);
      for (const id of pool) {
        expect(BASE_SKILLS[id].classe).toBe(cls);
        expect(BASE_FX[id]).toBeDefined();
      }
      total += pool.length;
    }
    expect(total).toBe(50);
  });

  it('todas as 50 skills base executam sem erro em combate e emitem skill-cast', () => {
    const allIds = Object.keys(BASE_SKILLS) as BaseSkillId[];
    for (const skillId of allIds) {
      const cls = BASE_SKILLS[skillId].classe;
      const caster = POOL.find((c) => c.classe === cls)!;
      const ally = POOL.find((c) => c.classe === 'guerreiro' && c.id !== caster.id)!;
      const e1 = POOL.find((c) => c.classe === 'tanque')!;
      const e2 = POOL.find((c) => c.classe === 'mago')!;
      const e3 = POOL.find((c) => c.classe === 'curandeiro')!;

      const state = createBattleState(
        [
          { uid: 'p0', char: caster, stars: 1, hex: { col: 3, row: 4 } },
          { uid: 'p1', char: ally, stars: 1, hex: { col: 2, row: 4 } },
        ],
        [
          { uid: 'e0', char: e1, stars: 1, hex: { col: 3, row: 2 } },
          { uid: 'e1', char: e2, stars: 1, hex: { col: 3, row: 1 } },
          { uid: 'e2', char: e3, stars: 1, hex: { col: 4, row: 0 } },
        ],
        42,
      );
      const u = state.units.find((x) => x.uid === 'p0')!;
      u.skillId = skillId;
      u.mana = u.maxMana;
      u.cooldown = 0;
      // Fere um aliado para skills de cura terem alvo
      const a = state.units.find((x) => x.uid === 'p1')!;
      a.hp = Math.round(a.maxHp * 0.5);

      let sawCast = false;
      for (let i = 0; i < 60; i++) {
        const evs = stepBattle(state, 0.05);
        if (evs.some((e) => e.kind === 'skill-cast' && e.skillId === skillId)) {
          sawCast = true;
          break;
        }
      }
      expect(sawCast, `skill ${skillId} não disparou skill-cast`).toBe(true);
    }
  });
});
