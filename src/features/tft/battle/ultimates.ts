// Ultimates base das 5 classes (0★-2★) e os 55 Super Poderes ★★★ do T-Fight TFT.

import { hexDistance, hexKey, hexNeighbors, hexToWorld } from './hex';
import { SUPER_POWERS } from './powers';
import { applyDamage, applyHeal, applyStun, occupiedSet, type CombatUnit, type TftBattleState } from './types';

export function castUltimate(state: TftBattleState, u: CombatUnit, enemies: CombatUnit[], allies: CombatUnit[]) {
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

  // 0★, 1★ e 2★: Habilidade Base padrão da Classe (limpa e consistente!)
  if (!u.powerId) {
    u.castDuration = 0.72;
    u.castGlow = 0.72;
    u.attackCount += 1;
    switch (u.char.classe) {
      case 'mago': {
        if (!target) break;
        const crit = state.rng() < u.critChance;
        state.events.push({ kind: 'rasengan', fromX: u.x, fromZ: u.z, toX: target.x, toZ: target.z, crit });
        state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: crit ? 0xff4fd8 : 0x38f2ff, radius: 2.8 });
        const raw = u.atk * 1.95 * u.spellPower * (crit ? u.critMult : 1);
        for (const e of aliveEnemies) {
          const d = hexDistance(target.hex, e.hex);
          if (d <= 1) applyDamage(state, e, d === 0 ? raw : raw * 0.68, { crit, magic: true, attacker: u });
        }
        break;
      }
      case 'guerreiro': {
        if (!target) break;
        lungeAt(target);
        const crit = state.rng() < u.critChance + 0.18;
        const raw = u.atk * 2.25 * (crit ? u.critMult : 1);
        const dmg = applyDamage(state, target, raw, { crit, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit, heavy: true, dmg });
        state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xffb703, radius: 2.0 });
        break;
      }
      case 'tanque': {
        const gain = Math.round(u.maxHp * 0.38);
        u.shield += gain;
        state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
        state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x38bdf8, radius: 2.5 });
        state.events.push({ kind: 'dmg-number', x: u.x, z: u.z, value: gain, style: 'shield' });
        for (const e of aliveEnemies) {
          if (hexDistance(u.hex, e.hex) <= 1) {
            applyDamage(state, e, u.atk * 1.25, { crit: false, magic: true, attacker: u });
          }
        }
        break;
      }
      case 'assassino': {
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
          state.events.push({ kind: 'leap', uid: u.uid, fromX: fromW.x, fromZ: fromW.z, toX: toW.x, toZ: toW.z });
        }
        lungeAt(prey);
        const dmg = applyDamage(state, prey, u.atk * 1.55 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: prey.uid, crit: true, heavy: true, dmg });
        break;
      }
      case 'curandeiro': {
        const wounded = aliveAllies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (!wounded) break;
        const healAmt = Math.round((130 + u.atk * 2.0) * u.healPower);
        applyHeal(state, u, wounded, healAmt, Math.round(healAmt * 0.35));
        break;
      }
    }
    return;
  }

  // ★★★ SUPER PODER ESCOLHIDO!
  u.castDuration = 0.96;
  u.castGlow = 0.96;
  u.attackCount += 1;
  const def = SUPER_POWERS[u.powerId];
  state.events.push({ kind: 'status-tag', x: u.x, z: u.z, text: `★★★ ${def.nome}!`, color: '#ffd43b' });

  switch (u.powerId) {
    // ==================== MAGO (11) ====================
    case 'mago-rasengan': {
      if (!target) break;
      state.events.push({ kind: 'rasengan', fromX: u.x, fromZ: u.z, toX: target.x, toZ: target.z, crit: true });
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xffd43b, radius: 4.3 });
      const baseRaw = u.atk * 2.65 * u.spellPower * u.critMult;
      for (const e of aliveEnemies) {
        const d = hexDistance(target.hex, e.hex);
        if (d <= 2) applyDamage(state, e, d === 0 ? baseRaw : baseRaw * 0.72, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'mago-raios': {
      for (const e of aliveEnemies) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xffd43b });
        applyDamage(state, e, u.atk * 1.9 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'mago-meteoro': {
      if (!target) break;
      state.events.push({ kind: 'rasengan', fromX: u.x, fromZ: u.z, toX: target.x, toZ: target.z, crit: true });
      const affected = aliveEnemies.filter((e) => hexDistance(target.hex, e.hex) <= 1);
      for (const e of affected) {
        applyDamage(state, e, u.atk * 2.55 * u.spellPower, { crit: true, magic: true, attacker: u });
        applyStun(state, e, 2.0);
      }
      break;
    }
    case 'mago-dreno': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 3);
      let totalDrained = 0;
      for (const e of picks) {
        state.events.push({ kind: 'projectile', fromX: u.x, fromZ: u.z, toX: e.x, toZ: e.z, color: 0xe879f9, isCrit: true, isMagic: true });
        totalDrained += applyDamage(state, e, u.atk * 2.15 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      const healAmt = Math.round(totalDrained * 0.7);
      if (healAmt > 0) applyHeal(state, u, u, healAmt);
      break;
    }
    case 'mago-nova': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x7dd3fc, radius: 4.4 });
      const nearby = aliveEnemies.filter((e) => hexDistance(u.hex, e.hex) <= 2);
      const targets = nearby.length > 0 ? nearby : target ? [target] : [];
      for (const e of targets) {
        applyDamage(state, e, u.atk * 2.25 * u.spellPower, { crit: true, magic: true, attacker: u });
        e.slowTimer = Math.max(e.slowTimer, 3.5);
        applyStun(state, e, 1.6);
      }
      break;
    }
    case 'mago-barrage': {
      for (let i = 0; i < 7; i++) {
        const e = aliveEnemies[i % aliveEnemies.length];
        if (!e || !e.alive) continue;
        state.events.push({ kind: 'projectile', fromX: u.x, fromZ: u.z, toX: e.x, toZ: e.z, color: 0xffd43b, isCrit: true, isMagic: true });
        applyDamage(state, e, u.atk * 1.15 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'mago-buraco-negro': {
      const cx = aliveEnemies.reduce((s, e) => s + e.x, 0) / Math.max(1, aliveEnemies.length);
      const cz = aliveEnemies.reduce((s, e) => s + e.z, 0) / Math.max(1, aliveEnemies.length);
      state.events.push({ kind: 'shockwave', x: cx, z: cz, color: 0xa855f7, radius: 5.0 });
      for (const e of aliveEnemies) {
        state.events.push({ kind: 'projectile', fromX: u.x, fromZ: u.z, toX: e.x, toZ: e.z, color: 0xa855f7, isCrit: true, isMagic: true });
        applyDamage(state, e, u.atk * 1.85 * u.spellPower, { crit: true, magic: true, attacker: u });
        e.slowTimer = Math.max(e.slowTimer, 4.5);
      }
      break;
    }
    case 'mago-sobrecarga': {
      for (let i = 0; i < 4; i++) {
        const e = aliveEnemies[i % aliveEnemies.length];
        if (!e || !e.alive) continue;
        state.events.push({ kind: 'projectile', fromX: u.x, fromZ: u.z, toX: e.x, toZ: e.z, color: 0x38f2ff, isCrit: true, isMagic: true });
        applyDamage(state, e, u.atk * 1.45 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      u.mana = Math.min(u.maxMana, u.mana + 55);
      break;
    }
    case 'mago-chamas': {
      const picks = aliveEnemies.slice().sort(() => state.rng() - 0.5).slice(0, 4);
      for (const e of picks) {
        state.events.push({ kind: 'projectile', fromX: u.x, fromZ: u.z, toX: e.x, toZ: e.z, color: 0xff6b4a, isCrit: true, isMagic: true });
        applyDamage(state, e, u.atk * 1.55 * u.spellPower, { crit: false, magic: true, attacker: u });
        e.poisonTimer = Math.max(e.poisonTimer, 5.0);
        e.poisonDps = Math.max(e.poisonDps, Math.round(u.atk * 0.95 * u.spellPower));
      }
      break;
    }
    case 'mago-corrente': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 5);
      for (let i = 0; i < picks.length; i++) {
        const e = picks[i];
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0x38f2ff });
        applyDamage(state, e, u.atk * 1.95 * u.spellPower, { crit: i === 0, magic: true, attacker: u });
        if (i === 0) applyStun(state, e, 1.6);
      }
      break;
    }
    case 'mago-escudo-arcano': {
      const shielded = [u, ...aliveAllies.filter((a) => a.uid !== u.uid).slice(0, 2)];
      for (const a of shielded) {
        const gain = Math.round(a.maxHp * 0.36);
        a.shield += gain;
        state.events.push({ kind: 'shield-pop', x: a.x, z: a.z, uid: a.uid });
      }
      const topEnemy = aliveEnemies.slice().sort((a, b) => b.atk - a.atk)[0];
      if (topEnemy) {
        state.events.push({ kind: 'rasengan', fromX: u.x, fromZ: u.z, toX: topEnemy.x, toZ: topEnemy.z, crit: true });
        applyDamage(state, topEnemy, u.atk * 2.8 * u.spellPower, { crit: true, magic: true, attacker: u });
      }
      break;
    }

    // ==================== GUERREIRO (11) ====================
    case 'gue-devastador': {
      if (!target) break;
      lungeAt(target);
      const raw = u.atk * 3.4 * u.critMult;
      const dmg = applyDamage(state, target, raw, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xffb703, radius: 3.3 });
      for (const e of aliveEnemies) {
        if (e.uid !== target.uid && hexDistance(target.hex, e.hex) <= 1) {
          applyDamage(state, e, raw * 0.55, { crit: true, attacker: u });
        }
      }
      break;
    }
    case 'gue-redemoinho': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xff6b4a, radius: 4.1 });
      const hits = aliveEnemies.filter((e) => hexDistance(u.hex, e.hex) <= 2);
      const list = hits.length > 0 ? hits : target ? [target] : [];
      for (const e of list) {
        const dmg = applyDamage(state, e, u.atk * 2.45, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
      }
      break;
    }
    case 'gue-furia': {
      u.hasteTimer = Math.max(u.hasteTimer, 6.0);
      u.hasteBonus = Math.max(u.hasteBonus, 1.2);
      u.lifestealTimer = Math.max(u.lifestealTimer, 6.0);
      u.lifestealRatio = Math.max(u.lifestealRatio, 0.6);
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xff6b4a, radius: 2.3 });
      break;
    }
    case 'gue-quebra': {
      if (!target) break;
      lungeAt(target);
      const affected = aliveEnemies.filter((e) => hexDistance(target.hex, e.hex) <= 1);
      for (const e of affected) {
        e.def = Math.max(4, Math.round(e.def * 0.4));
        const dmg = applyDamage(state, e, u.atk * 2.5, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
        applyStun(state, e, 2.0);
      }
      break;
    }
    case 'gue-onda': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 4);
      for (const e of picks) {
        state.events.push({ kind: 'projectile', fromX: u.x, fromZ: u.z, toX: e.x, toZ: e.z, color: 0xffb703, isCrit: true, isMagic: false });
        applyDamage(state, e, u.atk * 2.35, { crit: true, attacker: u });
      }
      break;
    }
    case 'gue-execucao': {
      if (!target) break;
      lungeAt(target);
      const missingPct = 1 - target.hp / Math.max(1, target.maxHp);
      const dmg = applyDamage(state, target, u.atk * (2.5 + missingPct * 1.9), { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      if (!target.alive) u.mana = Math.min(u.maxMana, u.mana + 65);
      break;
    }
    case 'gue-imortal': {
      const gain = Math.round(u.maxHp * 0.55);
      u.shield += gain;
      u.lifestealTimer = Math.max(u.lifestealTimer, 5.0);
      u.lifestealRatio = Math.max(u.lifestealRatio, 0.5);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xffd43b, radius: 3.0 });
      for (const e of aliveEnemies) {
        if (hexDistance(u.hex, e.hex) <= 1) applyDamage(state, e, u.atk * 2.0, { crit: true, attacker: u });
      }
      break;
    }
    case 'gue-lanca-trovao': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 3);
      for (let i = 0; i < picks.length; i++) {
        const e = picks[i];
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xffd43b });
        applyDamage(state, e, u.atk * 2.2, { crit: true, attacker: u });
        if (i === 0) applyStun(state, e, 1.6);
      }
      break;
    }
    case 'gue-sangramento': {
      if (!target) break;
      lungeAt(target);
      const affected = aliveEnemies.filter((e) => hexDistance(target.hex, e.hex) <= 1);
      for (const e of affected) {
        const dmg = applyDamage(state, e, u.atk * 2.1, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
        e.poisonTimer = Math.max(e.poisonTimer, 5.0);
        e.poisonDps = Math.max(e.poisonDps, Math.round(u.atk * 1.05));
      }
      break;
    }
    case 'gue-colosso': {
      u.hasteTimer = Math.max(u.hasteTimer, 5.0);
      u.hasteBonus = Math.max(u.hasteBonus, 1.0);
      u.mana = Math.min(u.maxMana, u.mana + 50);
      state.events.push({ kind: 'lightning', x: u.x, z: u.z, color: 0xffd43b });
      break;
    }
    case 'gue-contra': {
      const gain = Math.round(u.maxHp * 0.45);
      u.shield += gain;
      u.thornsTimer = Math.max(u.thornsTimer, 4.5);
      u.thornsRatio = Math.max(u.thornsRatio, 0.65);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      if (target) {
        lungeAt(target);
        const dmg = applyDamage(state, target, u.atk * 2.5, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      }
      break;
    }

    // ==================== TANQUE (11) ====================
    case 'tan-bastiao': {
      const gain = Math.round(u.maxHp * 0.8);
      u.shield += gain;
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x38bdf8, radius: 3.8 });
      state.events.push({ kind: 'dmg-number', x: u.x, z: u.z, value: gain, style: 'shield' });
      for (const e of aliveEnemies) {
        if (hexDistance(u.hex, e.hex) <= 2) applyDamage(state, e, u.atk * 2.1, { crit: false, magic: true, attacker: u });
      }
      break;
    }
    case 'tan-terremoto': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xf59e0b, radius: 4.2 });
      for (const e of aliveEnemies) {
        if (hexDistance(u.hex, e.hex) <= 2) {
          applyDamage(state, e, u.atk * 1.95, { crit: false, magic: true, attacker: u });
          applyStun(state, e, 2.2);
        }
      }
      break;
    }
    case 'tan-espinhos': {
      const gain = Math.round(u.maxHp * 0.55);
      u.shield += gain;
      u.thornsTimer = Math.max(u.thornsTimer, 6.0);
      u.thornsRatio = Math.max(u.thornsRatio, 0.85);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      state.events.push({ kind: 'dmg-number', x: u.x, z: u.z, value: gain, style: 'shield' });
      break;
    }
    case 'tan-muralha': {
      for (const a of aliveAllies) {
        const gain = Math.round(a.maxHp * 0.48);
        a.shield += gain;
        state.events.push({ kind: 'shield-pop', x: a.x, z: a.z, uid: a.uid });
        state.events.push({ kind: 'dmg-number', x: a.x, z: a.z, value: gain, style: 'shield' });
      }
      break;
    }
    case 'tan-regeneracao': {
      const gain = Math.round(u.maxHp * 0.5);
      const healAmt = Math.round(u.maxHp * 0.48);
      u.shield += gain;
      applyHeal(state, u, u, healAmt);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      break;
    }
    case 'tan-impacto': {
      if (!target) break;
      lungeAt(target);
      u.shield += Math.round(u.maxHp * 0.45);
      const affected = aliveEnemies.filter((e) => hexDistance(target.hex, e.hex) <= 1);
      const raw = u.atk * 1.15 + u.def * 3.3;
      for (const e of affected) {
        const dmg = applyDamage(state, e, raw, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: true, dmg });
        applyStun(state, e, 1.8);
      }
      break;
    }
    case 'tan-ira-colosso': {
      u.shield += Math.round(u.maxHp * 0.45);
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x38bdf8, radius: 3.6 });
      for (const e of aliveEnemies) {
        if (hexDistance(u.hex, e.hex) <= 2) {
          e.def = Math.max(4, Math.round(e.def * 0.45));
          applyDamage(state, e, u.atk * 2.0 + u.def * 1.5, { crit: false, magic: true, attacker: u });
        }
      }
      break;
    }
    case 'tan-prisao-glacial': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x7dd3fc, radius: 4.2 });
      for (const e of aliveEnemies) {
        if (hexDistance(u.hex, e.hex) <= 2) {
          applyDamage(state, e, u.atk * 1.5, { crit: false, magic: true, attacker: u });
          applyStun(state, e, 1.8);
          e.slowTimer = Math.max(e.slowTimer, 4.0);
        }
      }
      break;
    }
    case 'tan-vampiro': {
      u.shield += Math.round(u.maxHp * 0.3);
      let totalDrained = 0;
      for (const e of aliveEnemies) {
        if (hexDistance(u.hex, e.hex) <= 2) {
          totalDrained += applyDamage(state, e, u.atk * 1.85, { crit: false, magic: true, attacker: u });
        }
      }
      if (totalDrained > 0) applyHeal(state, u, u, Math.round(totalDrained * 0.85));
      break;
    }
    case 'tan-grito-guerra': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0xffd43b, radius: 4.5 });
      for (const a of aliveAllies) {
        a.shield += Math.round(a.maxHp * 0.35);
        a.hasteTimer = Math.max(a.hasteTimer, 4.0);
        a.hasteBonus = Math.max(a.hasteBonus, 0.6);
        state.events.push({ kind: 'shield-pop', x: a.x, z: a.z, uid: a.uid });
      }
      break;
    }
    case 'tan-martelo-trovao': {
      u.shield += Math.round(u.maxHp * 0.5);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 4);
      for (const e of picks) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0x38bdf8 });
        applyDamage(state, e, u.atk * 1.85, { crit: false, magic: true, attacker: u });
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
        state.events.push({ kind: 'leap', uid: u.uid, fromX: fromW.x, fromZ: fromW.z, toX: toW.x, toZ: toW.z });
      }
      lungeAt(prey);
      const dmg = applyDamage(state, prey, u.atk * 3.0 * u.critMult, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: prey.uid, crit: true, heavy: true, dmg });
      for (const e of aliveEnemies) {
        if (e.uid !== prey.uid && hexDistance(prey.hex, e.hex) <= 1) {
          state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xc084fc });
          applyDamage(state, e, u.atk * 1.85, { crit: true, magic: true, attacker: u });
        }
      }
      break;
    }
    case 'ass-veneno': {
      const picks = aliveEnemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex)).slice(0, 3);
      for (const e of picks) {
        const dmg = applyDamage(state, e, u.atk * 1.7, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: e.uid, crit: true, heavy: false, dmg });
        e.poisonTimer = Math.max(e.poisonTimer, 4.5);
        e.poisonDps = Math.max(e.poisonDps, Math.round(u.atk * 1.2));
      }
      break;
    }
    case 'ass-kunais': {
      for (let i = 0; i < 6; i++) {
        const e = aliveEnemies[i % aliveEnemies.length];
        if (!e || !e.alive) continue;
        state.events.push({ kind: 'projectile', fromX: u.x, fromZ: u.z, toX: e.x, toZ: e.z, color: 0xe879f9, isCrit: true, isMagic: false });
        applyDamage(state, e, u.atk * 1.45 * u.critMult, { crit: true, attacker: u });
      }
      break;
    }
    case 'ass-sede': {
      if (!target) break;
      lungeAt(target);
      const dmg = applyDamage(state, target, u.atk * 2.7 * u.critMult, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      if (!target.alive) {
        u.mana = u.maxMana;
        applyHeal(state, u, u, Math.round(u.maxHp * 0.25));
      }
      break;
    }
    case 'ass-corte-x': {
      for (let i = 0; i < 4; i++) {
        const curTarget = aliveEnemies.find((e) => e.uid === target?.uid && e.alive) ?? aliveEnemies.find((e) => e.alive);
        if (!curTarget) break;
        lungeAt(curTarget);
        const dmg = applyDamage(state, curTarget, u.atk * 1.2 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: curTarget.uid, crit: true, heavy: i === 3, dmg });
      }
      break;
    }
    case 'ass-sombra': {
      u.shield += Math.round(u.maxHp * 0.5);
      u.hasteTimer = Math.max(u.hasteTimer, 5.0);
      u.hasteBonus = Math.max(u.hasteBonus, 0.9);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      if (target) {
        lungeAt(target);
        const dmg = applyDamage(state, target, u.atk * 2.15 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
      }
      break;
    }
    case 'ass-clones': {
      for (let i = 0; i < 5; i++) {
        const prey = aliveEnemies.filter((e) => e.alive).sort((a, b) => a.hp - b.hp)[0];
        if (!prey) break;
        lungeAt(prey);
        const dmg = applyDamage(state, prey, u.atk * 1.05 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: prey.uid, crit: true, heavy: i === 4, dmg });
      }
      break;
    }
    case 'ass-bomba-toxica': {
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x4ade80, radius: 5.0 });
      for (const e of aliveEnemies) {
        e.poisonTimer = Math.max(e.poisonTimer, 4.5);
        e.poisonDps = Math.max(e.poisonDps, Math.round(u.atk * 0.95));
        e.slowTimer = Math.max(e.slowTimer, 3.5);
      }
      break;
    }
    case 'ass-cacador-gigantes': {
      const tankiest = aliveEnemies.slice().sort((a, b) => b.maxHp - a.maxHp)[0];
      if (!tankiest) break;
      lungeAt(tankiest);
      tankiest.def = Math.max(4, Math.round(tankiest.def * 0.35));
      const dmg = applyDamage(state, tankiest, u.atk * 2.2 * u.critMult + tankiest.maxHp * 0.24, { crit: true, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: tankiest.uid, crit: true, heavy: true, dmg });
      break;
    }
    case 'ass-tempestade-ninja': {
      u.hasteTimer = Math.max(u.hasteTimer, 4.5);
      u.hasteBonus = Math.max(u.hasteBonus, 0.8);
      const picks = aliveEnemies.slice().sort(() => state.rng() - 0.5).slice(0, 4);
      for (const e of picks) {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xc084fc });
        applyDamage(state, e, u.atk * 1.85 * u.critMult, { crit: true, magic: true, attacker: u });
      }
      break;
    }
    case 'ass-lamina-noturna': {
      u.shield += Math.round(u.maxHp * 0.35);
      u.lifestealTimer = Math.max(u.lifestealTimer, 5.0);
      u.lifestealRatio = Math.max(u.lifestealRatio, 0.8);
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      if (target) {
        lungeAt(target);
        const dmg = applyDamage(state, target, u.atk * 2.8 * u.critMult, { crit: true, attacker: u });
        state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit: true, heavy: true, dmg });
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
