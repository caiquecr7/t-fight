// Motor de combate em tempo real estilo TFT para o T-Fight 3D.
// Roda em ticks fixos (dt em segundos) e emite eventos visuais (VfxEvent) para a arena 3D animar a 60fps.

import { effectiveStats, type ClassId } from '../../../core/classes';
import { hashSeed, mulberry32 } from '../../../core/rng';
import { HEX_COLS, HEX_ROWS, hexDistance, hexKey, hexToWorld, nextStepToward, sameHex, type HexCoord } from './hex';
import type { MatchPowerMap, PowerId } from './powers';
import { applyBurn, applyDamage, applyOvertimeDrain, clampShield, computeSynergies, occupiedSet, overtimeHealMult, OVERTIME_RAMP_START, OVERTIME_TIER1_PCT, OVERTIME_TIER1_SEC, OVERTIME_TIER2_PCT, OVERTIME_TIER2_SEC, STAR_ATK_MULT, STAR_DEF_MULT, STAR_HP_MULT, unitRangeOf, type BattlePowerEvent, type CombatUnit, type PlacedPiece, type TeamSide, type TftBattleState, type VfxEvent } from './types';
import { baseSkillFor } from './baseSkills';
import { itemSkillOverride, sumItemMods } from './items';
import { pveStatsFor } from './pve';
import { castUltimate } from './ultimates';

export * from './types';

export function createBattleState(
  playerPieces: ReadonlyArray<PlacedPiece>,
  enemyPieces: ReadonlyArray<PlacedPiece>,
  seed: number = Date.now(),
  playerPowers?: MatchPowerMap,
  enemyPowers?: MatchPowerMap,
  powerEvents: ReadonlyArray<BattlePowerEvent> = [],
): TftBattleState {
  const rng = mulberry32(hashSeed(`tft:${seed}`));
  const pSyn = new Map(computeSynergies(playerPieces).map((s) => [s.classe, s.tier]));
  const eSyn = new Map(computeSynergies(enemyPieces).map((s) => [s.classe, s.tier]));

  const buildUnit = (
    p: PlacedPiece,
    team: TeamSide,
    syn: Map<ClassId, 0 | 1 | 2 | 3>,
    teamPowers?: MatchPowerMap,
  ): CombatUnit => {
    const w = hexToWorld(p.hex);
    const pve = pveStatsFor(p.char.id);
    if (pve) {
      return {
        uid: p.uid,
        char: p.char,
        team,
        stars: p.stars,
        powerId: null,
        skillId: pve.skillId,
        hex: { ...p.hex },
        x: w.x,
        z: w.z,
        moveFrom: null,
        moveTo: null,
        moveProgress: 0,
        moveDuration: 0.46,
        leapHeight: 0,
        hp: pve.maxHp,
        maxHp: pve.maxHp,
        shield: 0,
        mana: pve.startMana,
        maxMana: pve.maxMana,
        atk: pve.atk,
        def: pve.def,
        range: pve.range,
        attackInterval: pve.attackInterval,
        critChance: 0.1,
        critMult: 1.45,
        spellPower: 1,
        healPower: 1,
        items: [],
        itemLifesteal: 0,
        itemThorns: 0,
        itemRegen: 0,
        stunResist: pve.stunResist,
        cooldown: 0.45 + rng() * 0.2,
        facing: team === 0 ? Math.PI : 0,
        alive: true,
        targetUid: null,
        hitFlash: 0,
        lungeTimer: 0,
        attackDuration: 0.42,
        attackCount: 0,
        lungeDirX: 0,
        lungeDirZ: 0,
        castGlow: 0,
        castDuration: 0.95,
        deathTimer: 0,
        stunTimer: 0,
        poisonTimer: 0,
        poisonDps: 0,
        poisonAcc: 0,
        poisonBleed: false,
        burnTimer: 0,
        burnDps: 0,
        burnAcc: 0,
        hasteTimer: 0,
        hasteBonus: 0,
        slowTimer: 0,
        thornsTimer: 0,
        thornsRatio: 0,
        lifestealTimer: 0,
        lifestealRatio: 0,
        regenTimer: 0,
        regenHps: 0,
        regenAcc: 0,
        damageDealt: 0,
      };
    }

    const base = effectiveStats(p.char.classe, p.char.ovr);
    let maxHp = Math.round((260 + base.vida * 54) * 1.35 * STAR_HP_MULT[p.stars]);
    if (p.char.classe === 'assassino') maxHp = Math.round(maxHp * 0.96);
    if (p.char.classe === 'guerreiro') maxHp = Math.round(maxHp * 1.04);
    let atk = Math.round((32 + base.ataque * 7.8) * STAR_ATK_MULT[p.stars]);
    let def = Math.round((12 + base.defesa * 3.8) * STAR_DEF_MULT[p.stars] * (p.char.classe === 'tanque' ? 1.12 : 1));
    const spd = Math.max(0.55, Math.min(1.55, 0.65 + base.velocidade * 0.085));
    let critChance = p.char.classe === 'assassino' ? 0.28 : 0.14;
    let critMult = 1.5;
    let startMana = 10;
    let shield = 0;
    let spellPower = 1;
    let healPower = 1;
    let attackSpeedMult = p.char.classe === 'guerreiro' ? 1.06 : 1;
    let baseLifesteal = 0;

    // Aplica sinergias ativas do time (patamares 2 / 4 / 6)
    const tankTier = syn.get('tanque') ?? 0;
    if (tankTier > 0 && p.char.classe === 'tanque') {
      shield = Math.round(maxHp * (tankTier === 3 ? 0.48 : tankTier === 2 ? 0.28 : 0.12));
      def = Math.round(def * (tankTier === 3 ? 1.7 : tankTier === 2 ? 1.38 : 1.18));
    }
    const warTier = syn.get('guerreiro') ?? 0;
    if (warTier > 0 && p.char.classe === 'guerreiro') {
      atk = Math.round(atk * (warTier === 3 ? 1.48 : warTier === 2 ? 1.3 : 1.15));
      attackSpeedMult *= warTier === 3 ? 1.2 : warTier === 2 ? 1.12 : 1.06;
      baseLifesteal += warTier === 3 ? 0.18 : warTier === 2 ? 0.12 : 0.06;
    }
    const assTier = syn.get('assassino') ?? 0;
    if (assTier > 0 && p.char.classe === 'assassino') {
      critChance += assTier === 3 ? 0.35 : assTier === 2 ? 0.22 : 0.12;
      critMult += assTier === 3 ? 0.4 : assTier === 2 ? 0.25 : 0.12;
    }
    const mageTier = syn.get('mago') ?? 0;
    if (mageTier > 0 && p.char.classe === 'mago') {
      startMana += mageTier === 3 ? 30 : mageTier === 2 ? 20 : 10;
      spellPower = mageTier === 3 ? 1.65 : mageTier === 2 ? 1.4 : 1.18;
    }
    const healTier = syn.get('curandeiro') ?? 0;
    if (healTier > 0 && p.char.classe === 'curandeiro') {
      healPower = healTier === 3 ? 2.15 : healTier === 2 ? 1.65 : 1.3;
      attackSpeedMult *= healTier === 3 ? 1.55 : healTier === 2 ? 1.32 : 1.15;
    }

    // Itens equipados: bônus em porcentagem sobre os números já calculados (estrelas + sinergias)
    const im = sumItemMods(p.items);
    if (p.items && p.items.length > 0) {
      maxHp = Math.round(maxHp * (1 + im.hpPct));
      atk = Math.round(atk * (1 + im.atkPct));
      def = Math.round(def * (1 + im.defPct));
      critChance += im.critChance;
      critMult += im.critMult;
      startMana += im.mana;
      spellPower += im.spellPct;
      healPower += im.healPct;
      attackSpeedMult *= 1 + im.aspdPct;
      shield += Math.round(maxHp * im.shieldPct);
    }

    return {
      uid: p.uid,
      char: p.char,
      team,
      stars: p.stars,
      powerId: p.stars >= 3 ? (teamPowers?.[p.char.id] ?? null) : null,
      skillId: itemSkillOverride(p.items) ?? baseSkillFor(p.char),
      hex: { ...p.hex },
      x: w.x,
      z: w.z,
      moveFrom: null,
      moveTo: null,
      moveProgress: 0,
      moveDuration: 0.42,
      leapHeight: 0,
      hp: maxHp,
      maxHp,
      shield,
      mana: startMana,
      maxMana: 100,
      atk,
      def,
      range: unitRangeOf(p.char.classe),
      attackInterval: 1 / (spd * attackSpeedMult),
      critChance: Math.min(0.85, critChance),
      critMult: Math.min(2.25, critMult),
      spellPower,
      healPower,
      items: p.items ? p.items.slice() : [],
      itemLifesteal: Math.min(0.55, baseLifesteal + im.lifesteal),
      itemThorns: im.thorns,
      itemRegen: im.regenPct,
      stunResist: im.stunResist,
      spellResist: im.spellResist,
      hitCap: im.hitCap,
      spellShields: im.spellShield ? 1 : 0,
      cheatDeaths: im.cheatDeath ? 1 : 0,
      climbPct: im.climbPct,
      climbStacks: 0,
      climbAtk: Math.round(atk * im.climbPct),
      climbDef: Math.round(def * im.climbPct),
      cooldown: 0.35 + rng() * 0.25,
      facing: team === 0 ? Math.PI : 0,
      alive: true,
      targetUid: null,
      hitFlash: 0,
      lungeTimer: 0,
      attackDuration: 0.34,
      attackCount: 0,
      lungeDirX: 0,
      lungeDirZ: 0,
      castGlow: 0,
      castDuration: 0.72,
      deathTimer: 0,
      stunTimer: 0,
      poisonTimer: 0,
      poisonDps: 0,
      poisonAcc: 0,
      poisonBleed: false,
      burnTimer: 0,
      burnDps: 0,
      burnAcc: 0,
      hasteTimer: 0,
      hasteBonus: 0,
      slowTimer: 0,
      thornsTimer: 0,
      thornsRatio: 0,
      lifestealTimer: 0,
      lifestealRatio: 0,
      regenTimer: 0,
      regenHps: 0,
      regenAcc: 0,
      damageDealt: 0,
    };
  };

  const seenUids = new Set<string>();
  const ensureUniqueUid = (unit: CombatUnit): CombatUnit => {
    let uid = unit.uid;
    if (seenUids.has(uid)) {
      let n = 1;
      while (seenUids.has(`${uid}#${n}`)) n++;
      uid = `${uid}#${n}`;
      unit.uid = uid;
    }
    seenUids.add(uid);
    return unit;
  };

  return {
    units: [
      ...playerPieces.map((p) => ensureUniqueUid(buildUnit(p, 0, pSyn, playerPowers))),
      ...enemyPieces.map((p) => ensureUniqueUid(buildUnit(p, 1, eSyn, enemyPowers))),
    ],
    elapsed: 0,
    finished: false,
    winner: null,
    events: [],
    rng,
    leapDone: false,
    overtimeTier: 0,
    rampStart: OVERTIME_RAMP_START,
    rampBoost: 1,
    stallLog: [],
    tick: 0,
    powerEvents: powerEvents.map((e) => ({ ...e })),
  };
}

/** Aplica um Super Poder escolhido no meio da luta aos heróis ★★★ daquele time e carta (vale a partir da próxima skill). */
export function applyPowerChoice(state: TftBattleState, team: TeamSide, charId: string, powerId: PowerId) {
  for (const u of state.units) {
    if (u.team === team && u.char.id === charId && u.stars >= 3) u.powerId = powerId;
  }
}

/**
 * Detecção de impasse: a cada 1s amostra PV+escudo total dos dois times. Se nos últimos STALL_WINDOW_SEC
 * o total caiu menos que STALL_MIN_DROP (cura/escudo anulando o dano), antecipa a rampa final (dano verdadeiro,
 * dreno de PV e anti-cura total) para ~40s e a acelera, para nenhuma luta se arrastar.
 */
const STALL_WINDOW_SEC = 7;
const STALL_MIN_DROP = 0.12;
const STALL_CHECK_FROM = 22;
const STALL_RAMP_AT = 40;
const STALL_RAMP_BOOST = 3.5;

function detectStall(state: TftBattleState, team0Alive: CombatUnit[], team1Alive: CombatUnit[]) {
  const last = state.stallLog[state.stallLog.length - 1];
  if (last && state.elapsed - last.t < 1) return;
  const total = [...team0Alive, ...team1Alive].reduce((s, u) => s + u.hp + u.shield, 0);
  state.stallLog.push({ t: state.elapsed, total });
  if (state.elapsed < STALL_CHECK_FROM || state.rampBoost > 1) return;
  const ref = state.stallLog.find((e) => state.elapsed - e.t <= STALL_WINDOW_SEC + 0.5);
  if (!ref || state.elapsed - ref.t < STALL_WINDOW_SEC - 0.5 || ref.total <= 0) return;
  if ((ref.total - total) / ref.total < STALL_MIN_DROP) {
    state.rampStart = Math.min(state.rampStart, Math.max(STALL_RAMP_AT, state.elapsed));
    state.rampBoost = STALL_RAMP_BOOST;
  }
}

function triggerAssassinLeaps(state: TftBattleState) {
  for (const u of state.units) {
    if (!u.alive || u.char.classe !== 'assassino') continue;
    const backRow = u.team === 0 ? 0 : HEX_ROWS - 1;
    const blocked = occupiedSet(state.units, u.uid);
    // Procura a casa mais próxima da mesma coluna na linha de trás inimiga
    let best: HexCoord | null = null;
    let bestScore = Infinity;
    for (let r = backRow; u.team === 0 ? r <= 1 : r >= HEX_ROWS - 2; r += u.team === 0 ? 1 : -1) {
      for (let c = 0; c < HEX_COLS; c++) {
        const cand = { col: c, row: r };
        if (blocked.has(hexKey(cand))) continue;
        const score = Math.abs(c - u.hex.col) + Math.abs(r - backRow) * 3;
        if (score < bestScore) {
          bestScore = score;
          best = cand;
        }
      }
    }
    if (best && !sameHex(best, u.hex)) {
      const fromW = { x: u.x, z: u.z };
      const toW = hexToWorld(best);
      u.hex = best;
      u.moveFrom = fromW;
      u.moveTo = toW;
      u.moveProgress = 0;
      u.moveDuration = 0.55;
      u.leapHeight = 2.6;
      u.facing = Math.atan2(toW.x - fromW.x, toW.z - fromW.z);
      state.events.push({ kind: 'leap', uid: u.uid, fromX: fromW.x, fromZ: fromW.z, toX: toW.x, toZ: toW.z });
    }
  }
}



/** Avança a simulação em `dt` segundos. Retorna os novos VfxEvents gerados nesse tick. */
export function stepBattle(state: TftBattleState, dt: number): VfxEvent[] {
  state.events = [];
  if (state.finished) return state.events;

  state.elapsed += dt;
  state.tick += 1;
  for (const pe of state.powerEvents) {
    if (pe.tick === state.tick) applyPowerChoice(state, pe.team, pe.charId, pe.powerId);
  }

  // No início da luta (0.12s), assassinos saltam para a linha de trás inimiga
  if (!state.leapDone && state.elapsed >= 0.12) {
    state.leapDone = true;
    triggerAssassinLeaps(state);
  }

  // Atualiza temporizadores visuais, status (Stun, Veneno, Haste, Regen, Espinhos) e movimento
  for (const u of state.units) {
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
    if (u.lungeTimer > 0) u.lungeTimer = Math.max(0, u.lungeTimer - dt);
    if (u.castGlow > 0) u.castGlow = Math.max(0, u.castGlow - dt);
    if (!u.alive) {
      u.deathTimer += dt;
      continue;
    }
    // Morte Súbita total (após 90s): escudo murcha e todos perdem PV por segundo
    applyOvertimeDrain(state, u, dt);
    if (!u.alive) continue;
    // Peak: sobe um degrau a cada 4s de luta
    if (u.climbPct && (u.climbStacks ?? 0) < 5 && state.elapsed >= ((u.climbStacks ?? 0) + 1) * 4) {
      u.climbStacks = (u.climbStacks ?? 0) + 1;
      u.atk += u.climbAtk ?? 0;
      u.def += u.climbDef ?? 0;
      state.events.push({ kind: 'status-tag', x: u.x, z: u.z, text: `🏔️ ${u.climbStacks}/5`, color: '#7dd3fc' });
    }
    clampShield(u);
    if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);
    if (u.hasteTimer > 0) {
      u.hasteTimer = Math.max(0, u.hasteTimer - dt);
      if (u.hasteTimer <= 0) u.hasteBonus = 0;
    }
    if (u.slowTimer > 0) u.slowTimer = Math.max(0, u.slowTimer - dt);
    if (u.thornsTimer > 0) {
      u.thornsTimer = Math.max(0, u.thornsTimer - dt);
      if (u.thornsTimer <= 0) u.thornsRatio = 0;
    }
    if (u.lifestealTimer > 0) {
      u.lifestealTimer = Math.max(0, u.lifestealTimer - dt);
      if (u.lifestealTimer <= 0) u.lifestealRatio = 0;
    }
    if (u.poisonTimer > 0) {
      u.poisonTimer = Math.max(0, u.poisonTimer - dt);
      u.poisonAcc += dt;
      if (u.poisonAcc >= 0.75) {
        u.poisonAcc -= 0.75;
        applyDamage(state, u, u.poisonDps * 0.75, { crit: false, magic: true, skipReflect: true });
      }
      if (u.poisonTimer <= 0) {
        u.poisonDps = 0;
        u.poisonBleed = false;
      }
    }
    if (u.burnTimer > 0 && u.alive) {
      u.burnTimer = Math.max(0, u.burnTimer - dt);
      u.burnAcc += dt;
      if (u.burnAcc >= 0.5) {
        u.burnAcc -= 0.5;
        applyDamage(state, u, u.burnDps * 0.5, { crit: false, magic: true, skipReflect: true });
      }
      if (u.burnTimer <= 0) u.burnDps = 0;
    }
    // Regeneração permanente de itens (Queijadinha Forte, Linux); murcha junto com a cura na Morte Súbita
    if (u.itemRegen > 0 && u.alive && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * u.itemRegen * dt * overtimeHealMult(state));
    }
    if (u.regenTimer > 0 && u.alive) {
      u.regenTimer = Math.max(0, u.regenTimer - dt);
      u.regenAcc += dt;
      if (u.regenAcc >= 0.8) {
        u.regenAcc -= 0.8;
        const h = Math.round(u.regenHps * 0.8 * overtimeHealMult(state));
        u.hp = Math.min(u.maxHp, u.hp + h);
        state.events.push({ kind: 'dmg-number', x: u.x, z: u.z, value: h, style: 'heal' });
      }
      if (u.regenTimer <= 0) u.regenHps = 0;
    }
    if (u.moveFrom && u.moveTo) {
      u.moveProgress += dt / Math.max(0.05, u.moveDuration);
      if (u.moveProgress >= 1) {
        u.x = u.moveTo.x;
        u.z = u.moveTo.z;
        u.moveFrom = null;
        u.moveTo = null;
        u.moveProgress = 0;
        u.leapHeight = 0;
      } else {
        const t = u.moveProgress;
        const smooth = t * t * (3 - 2 * t);
        u.x = u.moveFrom.x + (u.moveTo.x - u.moveFrom.x) * smooth;
        u.z = u.moveFrom.z + (u.moveTo.z - u.moveFrom.z) * smooth;
      }
    }
  }

  const team0Alive = state.units.filter((u) => u.alive && u.team === 0);
  const team1Alive = state.units.filter((u) => u.alive && u.team === 1);

  if (team0Alive.length === 0 || team1Alive.length === 0) {
    state.finished = true;
    if (team0Alive.length > team1Alive.length) state.winner = 0;
    else if (team1Alive.length > team0Alive.length) state.winner = 1;
    else {
      const hp0 = team0Alive.reduce((s, u) => s + u.hp, 0);
      const hp1 = team1Alive.reduce((s, u) => s + u.hp, 0);
      state.winner = hp0 >= hp1 ? 0 : 1;
    }
    return state.events;
  }

  detectStall(state, team0Alive, team1Alive);

  // OVERTIME / MORTE SÚBITA: aos 40s (+25% dano) e aos 60s (+60% dano). Depois de 90s o dano sobe e a cura cai progressivamente (sem limite de tempo).
  if (state.elapsed >= OVERTIME_TIER1_SEC && state.overtimeTier < 1) {
    state.overtimeTier = 1;
    state.events.push({ kind: 'overtime', tier: 1, bonusPct: OVERTIME_TIER1_PCT, atSec: OVERTIME_TIER1_SEC });
  } else if (state.elapsed >= OVERTIME_TIER2_SEC && state.overtimeTier < 2) {
    state.overtimeTier = 2;
    state.events.push({ kind: 'overtime', tier: 2, bonusPct: OVERTIME_TIER2_PCT, atSec: OVERTIME_TIER2_SEC });
  }

  for (const u of state.units) {
    if (!u.alive || u.moveTo || u.stunTimer > 0) continue;

    const enemies = u.team === 0 ? team1Alive : team0Alive;
    const allies = u.team === 0 ? team0Alive : team1Alive;
    if (enemies.length === 0) continue;

    // Mantém o alvo atual se vivo e no alcance, senão escolhe o inimigo mais próximo
    let target = enemies.find((e) => e.uid === u.targetUid && e.alive);
    if (!target || hexDistance(u.hex, target.hex) > u.range) {
      target = enemies
        .slice()
        .sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex) || a.hp - b.hp)[0];
      u.targetUid = target.uid;
    }

    const dist = hexDistance(u.hex, target.hex);
    u.facing = Math.atan2(target.x - u.x, target.z - u.z);

    if (dist > u.range) {
      // Move um hexágono em direção ao alvo
      const blocked = occupiedSet(state.units, u.uid);
      const nextHex = nextStepToward(u.hex, target.hex, blocked);
      if (nextHex) {
        u.moveFrom = { x: u.x, z: u.z };
        u.moveTo = hexToWorld(nextHex);
        u.hex = nextHex;
        u.moveProgress = 0;
        u.moveDuration = 0.4;
        u.leapHeight = 0.32;
        u.facing = Math.atan2(u.moveTo.x - u.moveFrom.x, u.moveTo.z - u.moveFrom.z);
      }
      continue;
    }

    // No alcance: reduz cooldown de ataque (respeitando Haste e Slow)
    const speedFactor = (1 + u.hasteBonus) * (u.slowTimer > 0 ? 0.55 : 1);
    u.cooldown -= dt * speedFactor;
    if (u.cooldown > 0) continue;
    u.cooldown = u.attackInterval;

    // Se mana cheia, solta a Ultimate!
    if (u.mana >= u.maxMana) {
      castUltimate(state, u, enemies, allies);
      continue;
    }

    // Ataque básico: Curandeiros sempre atacam para evitar loop infinito e ganham -30% de mana (+7 vs +10)
    const manaGain = u.char.classe === 'curandeiro' ? 7 : 10;
    u.mana = Math.min(u.maxMana, u.mana + manaGain);
    u.attackCount += 1;

    const crit = state.rng() < u.critChance;
    // Passiva de Guerreiro: a cada 3º ataque básico desfere um Golpe Pesado (122% ATK + 3 de mana extra)!
    const isWarriorHeavy = u.char.classe === 'guerreiro' && u.attackCount % 3 === 0;
    if (isWarriorHeavy) {
      u.mana = Math.min(u.maxMana, u.mana + 3);
    }
    // Assassino executa melhor alvos enfraquecidos (<45% PV)
    const assassinExec = u.char.classe === 'assassino' && target.hp / Math.max(1, target.maxHp) < 0.45 ? 1.22 : 1;
    const raw = u.atk * (crit ? u.critMult : 1) * (isWarriorHeavy ? 1.22 : 1) * assassinExec;
    const isMagic = u.char.classe === 'mago';
    const dx = target.x - u.x;
    const dz = target.z - u.z;
    const len = Math.hypot(dx, dz) || 1;
    u.attackDuration = 0.34;
    u.lungeTimer = 0.34;
    u.lungeDirX = dx / len;
    u.lungeDirZ = dz / len;

    if (u.range === 1) {
      const dmg = applyDamage(state, target, raw, { crit, magic: false, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit, heavy: isWarriorHeavy, dmg });
    } else {
      const isDragon = u.char.id.startsWith('pve-dragao');
      const isHydra = u.char.id.startsWith('pve-hidra');
      const hydraElem = u.attackCount % 3; // 1 = Fogo, 2 = Gelo, 0 = Raio
      const projColor = isHydra
        ? hydraElem === 1
          ? 0xff4d14
          : hydraElem === 2
            ? 0x38f2ff
            : 0xc084fc
        : isDragon
          ? crit
            ? 0xffd43b
            : 0xff5a14
          : isMagic
            ? crit
              ? 0xff4fd8
              : 0x38f2ff
            : 0x5ef278;
      state.events.push({
        kind: 'projectile',
        fromX: u.x,
        fromZ: u.z,
        toX: target.x,
        toZ: target.z,
        color: projColor,
        isCrit: crit || isDragon || isHydra,
        isMagic,
      });
      // Mago: poder mágico amplifica suas HABILIDADES, não o ataque básico à distância (88% ATK no auto-attack)!
      const rangedDmg = isMagic && !isDragon && !isHydra ? raw * 0.88 : raw;
      applyDamage(state, target, rangedDmg, { crit, magic: isMagic, attacker: u });
      // Hidra: cada ataque básico aplica efeito do elemento da cabeça que atacou!
      if (isHydra && target.alive) {
        if (hydraElem === 1) {
          applyBurn(target, 2.2, Math.round(u.atk * 0.28));
        } else if (hydraElem === 2) {
          target.slowTimer = Math.max(target.slowTimer, 2.2);
        } else {
          // Raio salta em um segundo inimigo próximo!
          const chain = enemies.find((e) => e.alive && e.uid !== target.uid && hexDistance(target.hex, e.hex) <= 2);
          if (chain) {
            state.events.push({ kind: 'lightning', x: chain.x, z: chain.z, color: 0xc084fc });
            applyDamage(state, chain, raw * 0.55, { crit: false, magic: true, attacker: u });
          }
        }
      }
    }
  }

  return state.events;
}
