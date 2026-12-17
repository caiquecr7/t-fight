// Ultimates base das 5 classes (0★-2★) e os 55 Super Poderes ★★★ do T-Fight TFT.

import { tierOf, type Tier } from '../../../core/classes';
import { castBaseSkill } from './baseSkills';
import { HEX_WIDTH, hexDistance, hexKey, hexNeighbors, hexToWorld, type HexCoord } from './hex';
import { SUPER_POWERS, type PowerId } from './powers';
import { addShield, applyBurn, applyDamage, applyHeal, applyPoison, applyStun, occupiedSet, setCastMul, skillPowerMultFor, SUPER_TIER_AOE_BONUS, type CombatUnit, type TftBattleState } from './types';

/** Raio original (em hexágonos) dos Super Poderes ★★★ de área. O raio real é o DOBRO (1→2, 2→4). */
export const SUPER_AOE_BASE: Partial<Record<PowerId, number>> = {
  'mago-rasengan': 2,
  'mago-meteoro': 1,
  'mago-nova': 2,
  'gue-devastador': 1,
  'gue-redemoinho': 2,
  'gue-quebra': 1,
  'gue-imortal': 1,
  'gue-sangramento': 1,
  'tan-bastiao': 2,
  'tan-terremoto': 2,
  'tan-impacto': 1,
  'tan-ira-colosso': 2,
  'tan-prisao-glacial': 2,
  'tan-vampiro': 2,
  'ass-execucao': 1,
};

/** Raio do mundo 3D (para VFX/anel no chão) da área de um Super Poder; 0 se não for de área. */
export function superAoeWorldRadius(powerId: PowerId, tier: Tier = 'comum'): number {
  const base = SUPER_AOE_BASE[powerId];
  if (!base) return 0;
  const effHex = base * 2 + SUPER_TIER_AOE_BONUS[tier];
  return effHex * HEX_WIDTH + 0.5;
}

/** Fator de dano na área do Super: 1 dentro do raio original, 0,75 na faixa ampliada (cresce com raridade no 3★), 0 fora. */
const SUPER_AOE_FALLOFF = 0.75;
function superAoe(center: HexCoord, e: CombatUnit, base: number, tier: Tier): number {
  const d = hexDistance(center, e.hex);
  const bonus = SUPER_TIER_AOE_BONUS[tier];
  return d <= base + Math.min(1, bonus) ? 1 : d <= base * 2 + bonus ? SUPER_AOE_FALLOFF : 0;
}

/** Conjura a habilidade da unidade com a potência da estrela/raridade ligada só durante a conjuração. */
export function castUltimate(state: TftBattleState, u: CombatUnit, enemies: CombatUnit[], allies: CombatUnit[]) {
  setCastMul(skillPowerMultFor(u.stars, u.char.ovr), true);
  try {
    castUltimateInner(state, u, enemies, allies);
  } finally {
    setCastMul(1);
  }
}

function castUltimateInner(state: TftBattleState, u: CombatUnit, enemies: CombatUnit[], allies: CombatUnit[]) {
  u.mana = 0;
  const aliveEnemies = enemies.filter((e) => e.alive);
  const aliveAllies = allies.filter((a) => a.alive);
  const target =
    aliveEnemies.find((e) => e.uid === u.targetUid) ??
    aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex))[0];

  const lungeAt = (t: CombatUnit) => {
    const dx = t.x - u.x;
    const dz = t.z - u.z;
    const len = Math.hypot(dx, dz) || 1;
    u.lungeTimer = 0.34;
    u.lungeDirX = dx / len;
    u.lungeDirZ = dz / len;
    u.facing = Math.atan2(dx, dz);
  };

  // 0★, 1★ e 2★: Habilidade Base do template da classe (sorteada pelo id da carta — ver baseSkills.ts)
  if (!u.powerId) {
    u.castDuration = 0.72;
    u.castGlow = 0.72;
    u.attackCount += 1;
    castBaseSkill(state, u, target, aliveEnemies, aliveAllies);
    return;
  }

  // ★★★ SUPER PODER ESCOLHIDO!
  u.castDuration = 0.96;
  u.castGlow = 0.96;
  u.attackCount += 1;
  const tier = tierOf(u.char.ovr);
  const def = SUPER_POWERS[u.powerId];
  const aoe = (center: HexCoord, e: CombatUnit, base: number) => superAoe(center, e, base, tier);
  const aoeR = (pid: PowerId) => superAoeWorldRadius(pid, tier);
  const tierBadge = tier === 'lendario' ? '👑★★★' : tier === 'raro' ? '🔥★★★' : '★★★';
  state.events.push({ kind: 'status-tag', x: u.x, z: u.z, text: `${tierBadge} ${def.nome}!`, color: tier === 'lendario' ? '#ff9f1c' : '#ffd43b' });
  // Coreografia visual exclusiva do poder (partículas, flash, tremor, banner, texturas) — ver render/superFx.ts
  state.events.push({ kind: 'super-cast', powerId: u.powerId, uid: u.uid, tier, x: u.x, z: u.z, tx: target?.x ?? u.x, tz: target?.z ?? u.z, radius: aoeR(u.powerId) });

  /** Salto em cadeia para Assassinos 3★ (estilo TFT): se matar o alvo (ou em cadeia no Lendário 3★), pula para o próximo inimigo! */
  const chainAssassinJumps = (firstKilled: boolean, dmgMult: number) => {
    const maxExtra = tier === 'lendario' ? 5 : tier === 'raro' ? 2 : firstKilled ? 1 : 0;
    if (maxExtra <= 0) return;
    let keepGoing = firstKilled || tier === 'lendario';
    let jumps = 0;
    while (keepGoing && jumps < maxExtra) {
      const nextPrey = aliveEnemies.filter((e) => e.alive).sort((a, b) => a.hp - b.hp)[0];
      if (!nextPrey) break;
      const blocked = occupiedSet(state.units, u.uid);
      const adj = hexNeighbors(nextPrey.hex).filter((h) => !blocked.has(hexKey(h)));
      if (adj.length > 0 && hexDistance(u.hex, nextPrey.hex) > 1) {
        const dest = adj[0];
        const fromW = { x: u.x, z: u.z };
        const toW = hexToWorld(dest);
        u.hex = dest;
        u.x = toW.x;
        u.z = toW.z;
        u.moveFrom = null;
        u.moveTo = null;
        u.moveProgress = 0;
        u.leapHeight = 0;
        state.events.push({ kind: 'leap', uid: u.uid, fromX: fromW.x, fromZ: fromW.z, toX: toW.x, toZ: toW.z });
      }
      lungeAt(nextPrey);
      const dmg = applyDamage(state, nextPrey, u.atk * dmgMult * u.critMult, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: nextPrey.uid, crit: true, heavy: true, dmg });
      jumps++;
      keepGoing = !nextPrey.alive || (tier === 'lendario' && jumps < 3);
    }
  };

  switch (u.powerId) {
    // ==================== MAGO (11) ====================
    case 'mago-rasengan': {
      if (!target) break;
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xffd43b, radius: aoeR('mago-rasengan') });
      const baseRaw = u.atk * 2.75 * u.spellPower * u.critMult;
      for (const e of aliveEnemies) {
        const m = aoe(target.hex, e, 2);
        if (m > 0) applyDamage(state, e, e.uid === target.uid ? baseRaw : baseRaw * 0.74 * m, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'mago-raios': {
      for (const e of aliveEnemies) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xffd43b });
        applyDamage(state, e, u.atk * 1.95 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'mago-meteoro': {
      if (!target) break;
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xff7a1a, radius: aoeR('mago-meteoro') });
      for (const e of aliveEnemies) {
        const m = aoe(target.hex, e, 1);
        if (m <= 0) continue;
        applyDamage(state, e, u.atk * 2.6 * u.spellPower * m, { crit: true, magic: true, attacker: u });
        applyStun(state, e, 2.0 * m);
      }
      break;
    }
    case 'mago-dreno': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, tier === 'lendario' ? 5 : 3);
      let totalDrained = 0;
      for (const e of picks) {
        totalDrained += applyDamage(state, e, u.atk * 2.25 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      const healAmt = Math.round(totalDrained * 0.75);
      if (healAmt > 0) applyHeal(state, u, u, healAmt);
      break;
    }
    case 'mago-nova': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x7dd3fc, radius: aoeR('mago-nova') });
      const nearby = aliveEnemies.filter((e) => aoe(u.hex, e, 2) > 0);
      const targets = nearby.length > 0 ? nearby : target ? [target] : [];
      for (const e of targets) {
        const m = aoe(u.hex, e, 2) || 1;
        applyDamage(state, e, u.atk * 2.3 * u.spellPower * m, { crit: true, magic: true, attacker: u });
        e.slowTimer = Math.max(e.slowTimer, 3.5);
        applyStun(state, e, 1.6 * m);
      }
      break;
    }
    case 'mago-barrage': {
      const count = tier === 'lendario' ? 10 : 7;
      for (let i = 0; i < count; i++) {
        const e = aliveEnemies[i % aliveEnemies.length];
        if (!e || !e.alive) continue;
        applyDamage(state, e, u.atk * 1.2 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'mago-buraco-negro': {
      const cx = aliveEnemies.reduce((s, e) => s + e.x, 0) / Math.max(1, aliveEnemies.length);
      const cz = aliveEnemies.reduce((s, e) => s + e.z, 0) / Math.max(1, aliveEnemies.length);
      state.events.push({ kind: 'shockwave', x: cx, z: cz, color: 0xa855f7, radius: 5.0 });
      for (const e of aliveEnemies) {
        applyDamage(state, e, u.atk * 1.9 * u.spellPower, { crit: true, magic: true, attacker: u });
        e.slowTimer = Math.max(e.slowTimer, 4.5);
      }
      break;
    }
    case 'mago-sobrecarga': {
      for (let i = 0; i < 4; i++) {
        const e = aliveEnemies[i % aliveEnemies.length];
        if (!e || !e.alive) continue;
        applyDamage(state, e, u.atk * 1.55 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      u.mana = Math.min(u.maxMana, u.mana + 55);
      break;
    }
    case 'mago-chamas': {
      const picks = aliveEnemies.slice().sort(() => state.rng() - 0.5).slice(0, tier === 'lendario' ? 6 : 4);
      for (const e of picks) {
        applyDamage(state, e, u.atk * 1.6 * u.spellPower, { crit: false, magic: true, attacker: u });
        applyBurn(e, 5.0, Math.round(u.atk * 1.0 * u.spellPower));
      }
      break;
    }
    case 'mago-corrente': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 5);
      for (let i = 0; i < picks.length; i++) {
        const e = picks[i];
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0x38f2ff });
        applyDamage(state, e, u.atk * 2.0 * u.spellPower, { crit: i === 0, magic: true, attacker: u });
        if (i === 0) applyStun(state, e, 1.6);
      }
      break;
    }
    case 'mago-escudo-arcano': {
      const shielded = [u, ...aliveAllies.filter((a) => a.uid !== u.uid).slice(0, 2)];
      for (const a of shielded) {
        const gain = Math.round(a.maxHp * 0.38);
        addShield(state, a, gain);
        state.events.push({ kind: 'shield-pop', x: a.x, z: a.z, uid: a.uid });
      }
      const topEnemy = aliveEnemies.slice().sort((a, b) => b.atk - a.atk)[0];
      if (topEnemy) {
        applyDamage(state, topEnemy, u.atk * 3.3 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      break;
    }

    // ==================== GUERREIRO (11) ====================
    case 'gue-devastador': {
      if (!target) break;
      lungeAt(target);
      const raw = u.atk * 3.6 * u.critMult;
      const dmg = applyDamage(state, target, raw, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xffb703, radius: aoeR('gue-devastador') });
      for (const e of aliveEnemies) {
        const m = aoe(target.hex, e, 1);
        if (e.uid !== target.uid && m > 0) {
          applyDamage(state, e, raw * 0.58 * m, { crit: true, attacker: u });
        }
      }
      break;
    }
    case 'gue-redemoinho': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xff6b4a, radius: aoeR('gue-redemoinho') });
      const hits = aliveEnemies.filter((e) => aoe(u.hex, e, 2) > 0);
      const list = hits.length > 0 ? hits : target ? [target] : [];
      for (const e of list) {
        const dmg = applyDamage(state, e, u.atk * 2.5 * (aoe(u.hex, e, 2) || 1), { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
      }
      break;
    }
    case 'gue-furia': {
      u.hasteTimer = Math.max(u.hasteTimer, 6.0);
      u.hasteBonus = Math.max(u.hasteBonus, 1.25);
      u.lifestealTimer = Math.max(u.lifestealTimer, 6.0);
      u.lifestealRatio = Math.max(u.lifestealRatio, 0.65);
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xff6b4a, radius: 2.3 });
      break;
    }
    case 'gue-quebra': {
      if (!target) break;
      lungeAt(target);
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xf59e0b, radius: aoeR('gue-quebra') });
      for (const e of aliveEnemies) {
        const m = aoe(target.hex, e, 1);
        if (m <= 0) continue;
        e.def = Math.max(4, Math.round(e.def * (m === 1 ? 0.4 : 0.7)));
        const dmg = applyDamage(state, e, u.atk * 2.55 * m, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
        applyStun(state, e, 2.0 * m);
      }
      break;
    }
    case 'gue-onda': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, tier === 'lendario' ? 6 : 4);
      for (const e of picks) {
        applyDamage(state, e, u.atk * 2.45, { crit: true, attacker: u });
      }
      break;
    }
    case 'gue-execucao': {
      // Single-target pesado: dano massivo proporcional à vida perdida!
      if (!target) break;
      lungeAt(target);
      const missingPct = 1 - target.hp / Math.max(1, target.maxHp);
      const dmg = applyDamage(state, target, u.atk * (3.4 + missingPct * 2.6) * u.critMult, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      if (!target.alive) u.mana = Math.min(u.maxMana, u.mana + 70);
      break;
    }
    case 'gue-imortal': {
      const gain = Math.round(u.maxHp * 0.6);
      addShield(state, u, gain);
      u.lifestealTimer = Math.max(u.lifestealTimer, 5.5);
      u.lifestealRatio = Math.max(u.lifestealRatio, 0.55);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xffd43b, radius: aoeR('gue-imortal') });
      for (const e of aliveEnemies) {
        const m = aoe(u.hex, e, 1);
        if (m > 0) applyDamage(state, e, u.atk * 2.1 * m, { crit: true, attacker: u });
      }
      break;
    }
    case 'gue-lanca-trovao': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 3);
      for (let i = 0; i < picks.length; i++) {
        const e = picks[i];
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xffd43b });
        applyDamage(state, e, u.atk * 2.25, { crit: true, attacker: u });
        if (i === 0) applyStun(state, e, 1.6);
      }
      break;
    }
    case 'gue-sangramento': {
      if (!target) break;
      lungeAt(target);
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xdc2626, radius: aoeR('gue-sangramento') });
      for (const e of aliveEnemies) {
        const m = aoe(target.hex, e, 1);
        if (m <= 0) continue;
        const dmg = applyDamage(state, e, u.atk * 2.15 * m, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
        applyPoison(e, 5.0, Math.round(u.atk * 1.05 * m), true);
      }
      break;
    }
    case 'gue-colosso': {
      u.hasteTimer = Math.max(u.hasteTimer, 5.0);
      u.hasteBonus = Math.max(u.hasteBonus, 1.05);
      u.mana = Math.min(u.maxMana, u.mana + 50);
      state.events.push({ kind: 'lightning', x: u.x, z: u.z, color: 0xffd43b });
      break;
    }
    case 'gue-contra': {
      const gain = Math.round(u.maxHp * 0.5);
      addShield(state, u, gain);
      u.thornsTimer = Math.max(u.thornsTimer, 4.5);
      u.thornsRatio = Math.max(u.thornsRatio, 0.7);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      if (target) {
        lungeAt(target);
        const dmg = applyDamage(state, target, u.atk * 3.1 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      }
      break;
    }

    // ==================== TANQUE (11) ====================
    case 'tan-bastiao': {
      const gain = Math.round(u.maxHp * 0.85);
      addShield(state, u, gain);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x38bdf8, radius: aoeR('tan-bastiao') });
      state.events.push({ kind: 'dmg-number', x: u.x, z: u.z, value: gain, style: 'shield' });
      for (const e of aliveEnemies) {
        const m = aoe(u.hex, e, 2);
        if (m > 0) applyDamage(state, e, u.atk * 2.15 * m, { crit: false, magic: true, attacker: u });
      }
      break;
    }
    case 'tan-terremoto': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xf59e0b, radius: aoeR('tan-terremoto') });
      for (const e of aliveEnemies) {
        const m = aoe(u.hex, e, 2);
        if (m > 0) {
          applyDamage(state, e, u.atk * 2.0 * m, { crit: false, magic: true, attacker: u });
          applyStun(state, e, 2.2 * m);
        }
      }
      break;
    }
    case 'tan-espinhos': {
      const gain = Math.round(u.maxHp * 0.6);
      addShield(state, u, gain);
      u.thornsTimer = Math.max(u.thornsTimer, 6.0);
      u.thornsRatio = Math.max(u.thornsRatio, 0.9);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      state.events.push({ kind: 'dmg-number', x: u.x, z: u.z, value: gain, style: 'shield' });
      break;
    }
    case 'tan-muralha': {
      for (const a of aliveAllies) {
        const gain = Math.round(a.maxHp * 0.52);
        addShield(state, a, gain);
        state.events.push({ kind: 'shield-pop', x: a.x, z: a.z, uid: a.uid });
        state.events.push({ kind: 'dmg-number', x: a.x, z: a.z, value: gain, style: 'shield' });
      }
      break;
    }
    case 'tan-regeneracao': {
      const gain = Math.round(u.maxHp * 0.55);
      const healAmt = Math.round(u.maxHp * 0.5);
      addShield(state, u, gain);
      applyHeal(state, u, u, healAmt);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      break;
    }
    case 'tan-impacto': {
      if (!target) break;
      lungeAt(target);
      addShield(state, u, Math.round(u.maxHp * 0.48));
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0x38bdf8, radius: aoeR('tan-impacto') });
      const raw = u.atk * 1.2 + u.def * 3.5;
      for (const e of aliveEnemies) {
        const m = aoe(target.hex, e, 1);
        if (m <= 0) continue;
        const dmg = applyDamage(state, e, raw * m, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
        applyStun(state, e, 1.8 * m);
      }
      break;
    }
    case 'tan-ira-colosso': {
      addShield(state, u, Math.round(u.maxHp * 0.48));
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x38bdf8, radius: aoeR('tan-ira-colosso') });
      for (const e of aliveEnemies) {
        const m = aoe(u.hex, e, 2);
        if (m > 0) {
          e.def = Math.max(4, Math.round(e.def * (m === 1 ? 0.45 : 0.75)));
          applyDamage(state, e, (u.atk * 2.05 + u.def * 1.6) * m, { crit: false, magic: true, attacker: u });
        }
      }
      break;
    }
    case 'tan-prisao-glacial': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x7dd3fc, radius: aoeR('tan-prisao-glacial') });
      for (const e of aliveEnemies) {
        const m = aoe(u.hex, e, 2);
        if (m > 0) {
          applyDamage(state, e, u.atk * 1.55 * m, { crit: false, magic: true, attacker: u });
          applyStun(state, e, 1.8 * m);
          e.slowTimer = Math.max(e.slowTimer, 4.0);
        }
      }
      break;
    }
    case 'tan-vampiro': {
      addShield(state, u, Math.round(u.maxHp * 0.35));
      let totalDrained = 0;
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xf43f5e, radius: aoeR('tan-vampiro') });
      for (const e of aliveEnemies) {
        const m = aoe(u.hex, e, 2);
        if (m > 0) {
          totalDrained += applyDamage(state, e, u.atk * 1.9 * m, { crit: false, magic: true, attacker: u });
        }
      }
      if (totalDrained > 0) applyHeal(state, u, u, Math.round(totalDrained * 0.85));
      break;
    }
    case 'tan-grito-guerra': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xffd43b, radius: 4.5 });
      for (const a of aliveAllies) {
        addShield(state, a, Math.round(a.maxHp * 0.38));
        a.hasteTimer = Math.max(a.hasteTimer, 4.0);
        a.hasteBonus = Math.max(a.hasteBonus, 0.65);
        state.events.push({ kind: 'shield-pop', x: a.x, z: a.z, uid: a.uid });
      }
      break;
    }
    case 'tan-martelo-trovao': {
      addShield(state, u, Math.round(u.maxHp * 0.52));
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 4);
      for (const e of picks) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0x38bdf8 });
        applyDamage(state, e, u.atk * 1.9, { crit: false, magic: true, attacker: u });
      }
      break;
    }

    // ==================== ASSASSINO (11) ====================
    case 'ass-execucao': {
      const prey = aliveEnemies.slice().sort((a, b) => a.hp - b.hp)[0];
      if (!prey) break;
      const blocked = occupiedSet(state.units, u.uid);
      const adj = hexNeighbors(prey.hex).filter((h) => !blocked.has(hexKey(h)));
      if (adj.length > 0 && hexDistance(u.hex, prey.hex) > 1) {
        const dest = adj[0];
        const fromW = { x: u.x, z: u.z };
        const toW = hexToWorld(dest);
        u.hex = dest;
        u.x = toW.x;
        u.z = toW.z;
        u.moveFrom = null;
        u.moveTo = null;
        u.moveProgress = 0;
        u.leapHeight = 0;
        state.events.push({ kind: 'leap', uid: u.uid, fromX: fromW.x, fromZ: fromW.z, toX: toW.x, toZ: toW.z });
      }
      lungeAt(prey);
      const dmg = applyDamage(state, prey, u.atk * 3.35 * u.critMult, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: prey.uid, crit: true, heavy: true, dmg });
      for (const e of aliveEnemies) {
        const m = aoe(prey.hex, e, 1);
        if (e.uid !== prey.uid && m > 0) {
          state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xc084fc });
          applyDamage(state, e, u.atk * 1.9 * m, { crit: true, magic: true, attacker: u });
        }
      }
      chainAssassinJumps(!prey.alive, 2.35);
      break;
    }
    case 'ass-veneno': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 3);
      for (const e of picks) {
        const dmg = applyDamage(state, e, u.atk * 1.75, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: false, dmg });
        applyPoison(e, 4.5, Math.round(u.atk * 1.25));
      }
      break;
    }
    case 'ass-kunais': {
      const count = tier === 'lendario' ? 9 : 6;
      for (let i = 0; i < count; i++) {
        const e = aliveEnemies[i % aliveEnemies.length];
        if (!e || !e.alive) continue;
        applyDamage(state, e, u.atk * 1.5 * u.critMult, { crit: true, attacker: u });
      }
      break;
    }
    case 'ass-sede': {
      // Single-target assassino: dano brutal + reset de mana + salto em cadeia se abater!
      if (!target) break;
      lungeAt(target);
      const dmg = applyDamage(state, target, u.atk * 3.65 * u.critMult, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      if (!target.alive) {
        u.mana = u.maxMana;
        applyHeal(state, u, u, Math.round(u.maxHp * 0.28));
      }
      chainAssassinJumps(!target.alive, 2.6);
      break;
    }
    case 'ass-corte-x': {
      for (let i = 0; i < 4; i++) {
        const curTarget = aliveEnemies.find((e) => e.uid === target?.uid && e.alive) ?? aliveEnemies.find((e) => e.alive);
        if (!curTarget) break;
        lungeAt(curTarget);
        const dmg = applyDamage(state, curTarget, u.atk * 1.28 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: curTarget.uid, crit: true, heavy: i === 3, dmg });
      }
      if (tier === 'lendario') chainAssassinJumps(true, 2.2);
      break;
    }
    case 'ass-sombra': {
      addShield(state, u, Math.round(u.maxHp * 0.52));
      u.hasteTimer = Math.max(u.hasteTimer, 5.0);
      u.hasteBonus = Math.max(u.hasteBonus, 0.95);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      if (target) {
        lungeAt(target);
        const dmg = applyDamage(state, target, u.atk * 2.6 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      }
      break;
    }
    case 'ass-clones': {
      const hits = tier === 'lendario' ? 8 : 5;
      for (let i = 0; i < hits; i++) {
        const prey = aliveEnemies.filter((e) => e.alive).sort((a, b) => a.hp - b.hp)[0];
        if (!prey) break;
        lungeAt(prey);
        const dmg = applyDamage(state, prey, u.atk * 1.15 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: prey.uid, crit: true, heavy: i === hits - 1, dmg });
      }
      break;
    }
    case 'ass-bomba-toxica': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x4ade80, radius: 5.0 });
      for (const e of aliveEnemies) {
        applyPoison(e, 4.5, Math.round(u.atk * 1.0));
        e.slowTimer = Math.max(e.slowTimer, 3.5);
      }
      break;
    }
    case 'ass-cacador-gigantes': {
      // Single-target anti-tanque: derrete até os maiores tanques!
      const tankiest = aliveEnemies.slice().sort((a, b) => b.maxHp - a.maxHp)[0];
      if (!tankiest) break;
      lungeAt(tankiest);
      tankiest.def = Math.max(4, Math.round(tankiest.def * 0.3));
      const dmg = applyDamage(state, tankiest, u.atk * 3.1 * u.critMult + tankiest.maxHp * 0.3, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: tankiest.uid, crit: true, heavy: true, dmg });
      chainAssassinJumps(!tankiest.alive, 2.2);
      break;
    }
    case 'ass-tempestade-ninja': {
      u.hasteTimer = Math.max(u.hasteTimer, 4.5);
      u.hasteBonus = Math.max(u.hasteBonus, 0.85);
      const mult = tier === 'lendario' ? 1.6 : 1.25;
      for (const e of aliveEnemies) applyDamage(state, e, u.atk * mult * u.critMult, { crit: true, attacker: u });
      break;
    }
    case 'ass-lamina-noturna': {
      addShield(state, u, Math.round(u.maxHp * 0.4));
      u.lifestealTimer = Math.max(u.lifestealTimer, 5.0);
      u.lifestealRatio = Math.max(u.lifestealRatio, 0.85);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      if (target) {
        lungeAt(target);
        const dmg = applyDamage(state, target, u.atk * 3.55 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
        chainAssassinJumps(!target.alive, 2.4);
      }
      break;
    }

    // ==================== CURANDEIRO (11) ====================
    case 'cur-luz': {
      const wounded = aliveAllies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 2);
      for (const w of wounded) {
        const healAmt = Math.round((140 + u.atk * 2.2) * u.healPower * 1.55);
        applyHeal(state, u, w, healAmt, Math.round(healAmt * 0.55));
      }
      break;
    }
    case 'cur-onda': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x4ade80, radius: 4.8 });
      for (const a of aliveAllies) {
        const healAmt = Math.round((95 + u.atk * 1.35) * u.healPower * 1.85);
        applyHeal(state, u, a, healAmt, Math.round(healAmt * 0.45));
      }
      break;
    }
    case 'cur-bencao': {
      const carries = aliveAllies.slice().sort((a, b) => b.atk - a.atk).slice(0, 3);
      for (const c of carries) {
        applyHeal(state, u, c, Math.round((105 + u.atk * 1.45) * u.healPower));
        c.hasteTimer = Math.max(c.hasteTimer, 5.0);
        c.hasteBonus = Math.max(c.hasteBonus, 0.9);
      }
      break;
    }
    case 'cur-mana': {
      const picks = aliveAllies.filter((a) => a.uid !== u.uid).sort((a, b) => b.mana - a.mana).slice(0, 2);
      const targets = picks.length > 0 ? picks : [u];
      for (const a of targets) {
        applyHeal(state, u, a, Math.round((95 + u.atk * 1.35) * u.healPower));
        a.mana = Math.min(a.maxMana, a.mana + 75);
      }
      break;
    }
    case 'cur-purificar': {
      const wounded = aliveAllies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 3);
      for (const w of wounded) applyHeal(state, u, w, Math.round((115 + u.atk * 1.6) * u.healPower));
      const smiteTargets = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 3);
      for (const e of smiteTargets) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xffe45e });
        applyDamage(state, e, u.atk * 2.1 * u.healPower, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'cur-revitalizar': {
      for (const a of aliveAllies) {
        applyHeal(state, u, a, Math.round((95 + u.atk * 1.35) * u.healPower), Math.round(a.maxHp * 0.25));
        a.regenTimer = Math.max(a.regenTimer, 5.0);
        a.regenHps = Math.max(a.regenHps, Math.round((52 + u.atk * 0.9) * u.healPower));
      }
      break;
    }
    case 'cur-anjo-guarda': {
      const wounded = aliveAllies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!wounded) break;
      applyHeal(state, u, wounded, Math.round(wounded.maxHp * 0.55), Math.round(wounded.maxHp * 0.45));
      wounded.regenTimer = Math.max(wounded.regenTimer, 5.0);
      wounded.regenHps = Math.max(wounded.regenHps, Math.round(wounded.maxHp * 0.08));
      break;
    }
    case 'cur-furia-celestial': {
      const picks = aliveEnemies.slice().sort(() => state.rng() - 0.5).slice(0, 4);
      let totalDmg = 0;
      for (const e of picks) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0x86efac });
        totalDmg += applyDamage(state, e, u.atk * 1.95 * u.healPower, { crit: true, magic: true, attacker: u });
      }
      const perAlly = Math.round((totalDmg * 0.45) / Math.max(1, aliveAllies.length));
      if (perAlly > 0) for (const a of aliveAllies) applyHeal(state, u, a, perAlly);
      break;
    }
    case 'cur-bateria-mana': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x38bdf8, radius: 5.0 });
      for (const a of aliveAllies) {
        a.mana = Math.min(a.maxMana, a.mana + 65);
        state.events.push({ kind: 'status-tag', x: a.x, z: a.z, text: '🔋 +65 MANA', color: '#38bdf8' });
      }
      break;
    }
    case 'cur-jardim-espinhos': {
      const picks = aliveAllies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 3);
      for (const a of picks) {
        applyHeal(state, u, a, Math.round((105 + u.atk * 1.45) * u.healPower), Math.round(a.maxHp * 0.3));
        a.thornsTimer = Math.max(a.thornsTimer, 4.5);
        a.thornsRatio = Math.max(a.thornsRatio, 0.55);
      }
      break;
    }
    case 'cur-juizo-divino': {
      const topEnemies = aliveEnemies.slice().sort((a, b) => b.atk - a.atk).slice(0, 2);
      for (const e of topEnemies) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xffe45e });
        applyDamage(state, e, u.atk * 1.9 * u.healPower, { crit: true, magic: true, attacker: u });
        applyStun(state, e, 1.7);
      }
      const wounded = aliveAllies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 2);
      for (const w of wounded) applyHeal(state, u, w, Math.round((130 + u.atk * 1.8) * u.healPower));
      break;
    }
  }
}
