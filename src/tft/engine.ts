// Motor de combate em tempo real estilo TFT para o T-Fight 3D.
// Roda em ticks fixos (dt em segundos) e emite eventos visuais (VfxEvent) para a arena 3D animar a 60fps.

import type { Character } from '../engine/characters';
import { CLASSES, effectiveStats, type ClassId } from '../engine/classes';
import { hashSeed, mulberry32 } from '../engine/rng';
import {
  HEX_COLS,
  HEX_ROWS,
  hexDistance,
  hexKey,
  hexNeighbors,
  hexToWorld,
  nextStepToward,
  sameHex,
  type HexCoord,
} from './hex';
import { SUPER_POWERS, type MatchPowerMap, type PowerId } from './powers';

export type TeamSide = 0 | 1; // 0 = jogador, 1 = bot/oponente
export type StarLevel = 0 | 1 | 2 | 3;

export interface PlacedPiece {
  uid: string;
  char: Character;
  stars: StarLevel;
  /** Cópias extras já absorvidas rumo à próxima estrela (usado em 1★→2★ e 2★→3★). */
  progress?: number;
  hex: HexCoord;
}

export interface BenchPiece {
  uid: string;
  char: Character;
  stars: StarLevel;
  /** Cópias extras já absorvidas rumo à próxima estrela (usado em 1★→2★ e 2★→3★). */
  progress?: number;
}

export interface SynergyBonus {
  classe: ClassId;
  nome: string;
  count: number;
  tier: 0 | 1 | 2 | 3; // 0 = inativa, 1 = bronze (2+), 2 = prata (4+), 3 = ouro (6+)
  thresholds: [number, number, number];
  desc: string;
}

export const SYNERGY_INFO: Record<
  ClassId,
  { thresholds: [number, number, number]; desc1: string; desc2: string; desc3: string }
> = {
  tanque: {
    thresholds: [2, 4, 6],
    desc1: '+20% escudo inicial e +22% defesa',
    desc2: '+42% escudo inicial e +42% defesa',
    desc3: '+75% escudo inicial e +75% defesa',
  },
  guerreiro: {
    thresholds: [2, 4, 6],
    desc1: '+20% ataque para Guerreiros',
    desc2: '+45% ataque para Guerreiros',
    desc3: '+80% ataque e +20% vel. de ataque',
  },
  assassino: {
    thresholds: [2, 4, 6],
    desc1: '+15% chance crítico e +15% dano crítico',
    desc2: '+30% chance crítico e +35% dano crítico',
    desc3: '+45% chance crítico e +60% dano crítico',
  },
  mago: {
    thresholds: [2, 4, 6],
    desc1: '+25 mana inicial e +25% dano mágico',
    desc2: '+50 mana inicial e +60% dano mágico',
    desc3: '+80 mana inicial e +110% dano mágico',
  },
  curandeiro: {
    thresholds: [2, 4, 6],
    desc1: '+30% cura e +15% velocidade de ataque',
    desc2: '+65% cura e +32% velocidade de ataque',
    desc3: '+115% cura e +55% velocidade de ataque',
  },
};

export const ULTIMATE_INFO: Record<ClassId, { nome: string; desc: string }> = {
  tanque: { nome: 'Bastião', desc: 'Ganha escudo de 38% do PV máximo e causa onda de choque nos inimigos adjacentes.' },
  guerreiro: { nome: 'Golpe Devastador', desc: 'Desfere um golpe dourado de 2,2x o dano de ataque no alvo.' },
  assassino: { nome: 'Execução Sombria', desc: 'Salta nas costas do inimigo mais ferido com crítico garantido de 1,55x.' },
  mago: { nome: 'Super Rasengan', desc: 'Lança uma esfera de energia que explode em área (alvo + hexágonos vizinhos).' },
  curandeiro: { nome: 'Luz Sagrada', desc: 'Envia um feixe verde que cura muito o aliado mais ferido e concede escudo.' },
};

export function computeSynergies(pieces: ReadonlyArray<{ char: Character }>): SynergyBonus[] {
  const counts = new Map<ClassId, Set<string>>();
  for (const p of pieces) {
    const set = counts.get(p.char.classe) ?? new Set<string>();
    set.add(p.char.id);
    counts.set(p.char.classe, set);
  }
  const out: SynergyBonus[] = [];
  for (const [classe, set] of counts.entries()) {
    const info = SYNERGY_INFO[classe];
    const count = set.size;
    const tier: 0 | 1 | 2 | 3 =
      count >= info.thresholds[2]
        ? 3
        : count >= info.thresholds[1]
          ? 2
          : count >= info.thresholds[0]
            ? 1
            : 0;
    out.push({
      classe,
      nome: CLASSES[classe].nome,
      count,
      tier,
      thresholds: info.thresholds,
      desc: tier === 3 ? info.desc3 : tier === 2 ? info.desc2 : info.desc1,
    });
  }
  out.sort((a, b) => b.tier - a.tier || b.count - a.count);
  return out;
}

export interface CombatUnit {
  uid: string;
  char: Character;
  team: TeamSide;
  stars: StarLevel;
  /** Super Poder ★★★ escolhido (null para 0★–2★, que usam a Habilidade Base da classe). */
  powerId: PowerId | null;
  hex: HexCoord;
  /** Posição contínua atual no mundo 3D (para andar suave entre hexágonos). */
  x: number;
  z: number;
  /** Destino do movimento em andamento (se houver). */
  moveFrom: { x: number; z: number } | null;
  moveTo: { x: number; z: number } | null;
  moveProgress: number;
  moveDuration: number;
  /** Salto parabólico (Assassino no início ou Ultimate). */
  leapHeight: number;

  hp: number;
  maxHp: number;
  shield: number;
  mana: number;
  maxMana: number;
  atk: number;
  def: number;
  range: number;
  attackInterval: number;
  critChance: number;
  critMult: number;
  spellPower: number;
  healPower: number;

  cooldown: number;
  facing: number; // radianos no eixo Y
  alive: boolean;
  targetUid: string | null;
  /** Temporizadores de animação visual lidos pelo renderer 3D. */
  hitFlash: number;
  lungeTimer: number;
  attackDuration: number;
  attackCount: number;
  lungeDirX: number;
  lungeDirZ: number;
  castGlow: number;
  castDuration: number;
  deathTimer: number;

  /** Efeitos de status dos 30 Super Poderes */
  stunTimer: number;
  poisonTimer: number;
  poisonDps: number;
  poisonAcc: number;
  hasteTimer: number;
  hasteBonus: number;
  slowTimer: number;
  thornsTimer: number;
  thornsRatio: number;
  lifestealTimer: number;
  lifestealRatio: number;
  regenTimer: number;
  regenHps: number;
  regenAcc: number;
}

export type VfxEvent =
  | { kind: 'melee-hit'; fromUid: string; toUid: string; crit: boolean; heavy: boolean; dmg: number }
  | { kind: 'projectile'; fromX: number; fromZ: number; toX: number; toZ: number; color: number; isCrit: boolean; isMagic: boolean }
  | { kind: 'rasengan'; fromX: number; fromZ: number; toX: number; toZ: number; crit: boolean }
  | { kind: 'lightning'; x: number; z: number; color: number }
  | { kind: 'heal-beam'; fromX: number; fromZ: number; toX: number; toZ: number; toUid: string; amount: number }
  | { kind: 'shield-pop'; x: number; z: number; uid: string }
  | { kind: 'shockwave'; x: number; z: number; color: number; radius: number }
  | { kind: 'leap'; uid: string; fromX: number; fromZ: number; toX: number; toZ: number }
  | { kind: 'dmg-number'; x: number; z: number; value: number; style: 'normal' | 'crit' | 'magic' | 'heal' | 'shield' }
  | { kind: 'status-tag'; x: number; z: number; text: string; color: string }
  | { kind: 'ko'; uid: string; x: number; z: number; nome: string }
  | { kind: 'overtime'; tier: 1 | 2; bonusPct: number; atSec: number };

export interface TftBattleState {
  units: CombatUnit[];
  elapsed: number;
  finished: boolean;
  winner: TeamSide | null;
  events: VfxEvent[];
  rng: () => number;
  leapDone: boolean;
  /** 0 = normal, 1 = Morte Súbita (+40% dano aos 25s), 2 = Morte Súbita II (+80% dano aos 55s) */
  overtimeTier: 0 | 1 | 2;
}

const STAR_HP_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.45, 2: 2.15, 3: 3.25 };
const STAR_ATK_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.42, 2: 2.08, 3: 3.15 };

export function unitRangeOf(classe: ClassId): number {
  if (classe === 'mago' || classe === 'curandeiro') return 3;
  return 1;
}

export function createBattleState(
  playerPieces: ReadonlyArray<PlacedPiece>,
  enemyPieces: ReadonlyArray<PlacedPiece>,
  seed: number = Date.now(),
  playerPowers?: MatchPowerMap,
  enemyPowers?: MatchPowerMap,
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
    const base = effectiveStats(p.char.classe, p.char.ovr);
    const w = hexToWorld(p.hex);
    let maxHp = Math.round((320 + base.vida * 58) * STAR_HP_MULT[p.stars]);
    if (p.char.classe === 'assassino') maxHp = Math.round(maxHp * 0.88);
    let atk = Math.round((26 + base.ataque * 6.5) * STAR_ATK_MULT[p.stars]);
    let def = Math.round((14 + base.defesa * 4.5) * (p.char.classe === 'tanque' ? 1.18 : 1));
    const spd = Math.max(0.55, Math.min(1.55, 0.65 + base.velocidade * 0.085));
    let critChance = p.char.classe === 'assassino' ? 0.25 : 0.14;
    let critMult = 1.5;
    let startMana = 20;
    let shield = 0;
    let spellPower = 1;
    let healPower = 1;
    let attackSpeedMult = 1;

    // Aplica sinergias ativas do time (patamares 2 / 4 / 6)
    const tankTier = syn.get('tanque') ?? 0;
    if (tankTier > 0 && p.char.classe === 'tanque') {
      shield = Math.round(maxHp * (tankTier === 3 ? 0.75 : tankTier === 2 ? 0.42 : 0.2));
      def = Math.round(def * (tankTier === 3 ? 1.75 : tankTier === 2 ? 1.42 : 1.22));
    }
    const warTier = syn.get('guerreiro') ?? 0;
    if (warTier > 0 && p.char.classe === 'guerreiro') {
      atk = Math.round(atk * (warTier === 3 ? 1.8 : warTier === 2 ? 1.45 : 1.2));
      if (warTier === 3) attackSpeedMult *= 1.2;
    }
    const assTier = syn.get('assassino') ?? 0;
    if (assTier > 0 && p.char.classe === 'assassino') {
      critChance += assTier === 3 ? 0.45 : assTier === 2 ? 0.3 : 0.15;
      critMult += assTier === 3 ? 0.6 : assTier === 2 ? 0.35 : 0.15;
    }
    const mageTier = syn.get('mago') ?? 0;
    if (mageTier > 0 && p.char.classe === 'mago') {
      startMana += mageTier === 3 ? 80 : mageTier === 2 ? 50 : 25;
      spellPower = mageTier === 3 ? 2.1 : mageTier === 2 ? 1.6 : 1.25;
    }
    const healTier = syn.get('curandeiro') ?? 0;
    if (healTier > 0 && p.char.classe === 'curandeiro') {
      healPower = healTier === 3 ? 2.15 : healTier === 2 ? 1.65 : 1.3;
      attackSpeedMult *= healTier === 3 ? 1.55 : healTier === 2 ? 1.32 : 1.15;
    }

    return {
      uid: p.uid,
      char: p.char,
      team,
      stars: p.stars,
      powerId: p.stars >= 3 ? (teamPowers?.[p.char.id] ?? null) : null,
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
      critMult,
      spellPower,
      healPower,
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
    };
  };

  return {
    units: [
      ...playerPieces.map((p) => buildUnit(p, 0, pSyn, playerPowers)),
      ...enemyPieces.map((p) => buildUnit(p, 1, eSyn, enemyPowers)),
    ],
    elapsed: 0,
    finished: false,
    winner: null,
    events: [],
    rng,
    leapDone: false,
    overtimeTier: 0,
  };
}

function occupiedSet(units: CombatUnit[], exceptUid?: string): Set<string> {
  const s = new Set<string>();
  for (const u of units) {
    if (u.alive && u.uid !== exceptUid) s.add(hexKey(u.hex));
  }
  return s;
}

function applyDamage(
  state: TftBattleState,
  target: CombatUnit,
  rawDmg: number,
  opts: { crit: boolean; magic?: boolean; attacker?: CombatUnit; skipReflect?: boolean },
): number {
  if (!target.alive) return 0;
  const overtimeMult = state.overtimeTier === 2 ? 1.8 : state.overtimeTier === 1 ? 1.4 : 1;
  const mitigation = 100 / (100 + target.def * (opts.magic ? 0.55 : 0.95));
  const dmg = Math.max(8, Math.round(rawDmg * overtimeMult * mitigation));
  target.hitFlash = 0.22;
  target.mana = Math.min(target.maxMana, target.mana + 9);

  let remaining = dmg;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  target.hp = Math.max(0, target.hp - remaining);

  state.events.push({
    kind: 'dmg-number',
    x: target.x,
    z: target.z,
    value: dmg,
    style: opts.crit ? 'crit' : opts.magic ? 'magic' : 'normal',
  });

  // Roubo de vida do atacante (ex.: Fúria Berserker)
  if (opts.attacker && opts.attacker.alive && opts.attacker.lifestealTimer > 0) {
    const leach = Math.round(dmg * opts.attacker.lifestealRatio);
    if (leach > 0) {
      opts.attacker.hp = Math.min(opts.attacker.maxHp, opts.attacker.hp + leach);
    }
  }

  // Armadura de Espinhos reflete parte do dano no atacante!
  if (!opts.skipReflect && target.thornsTimer > 0 && opts.attacker && opts.attacker.alive && opts.attacker.uid !== target.uid) {
    const reflect = Math.round(dmg * target.thornsRatio);
    if (reflect >= 8) {
      applyDamage(state, opts.attacker, reflect, { crit: false, magic: true, skipReflect: true });
    }
  }

  if (target.hp <= 0) {
    target.alive = false;
    target.deathTimer = 0.01;
    state.events.push({ kind: 'ko', uid: target.uid, x: target.x, z: target.z, nome: target.char.nome });
  }
  return dmg;
}

function applyStun(state: TftBattleState, target: CombatUnit, dur: number) {
  if (!target.alive) return;
  target.stunTimer = Math.max(target.stunTimer, dur);
  state.events.push({ kind: 'status-tag', x: target.x, z: target.z, text: '💫 STUN!', color: '#ffe45e' });
}

function applyHeal(state: TftBattleState, from: CombatUnit, target: CombatUnit, amount: number, shieldBonus = 0) {
  if (!target.alive) return;
  // Cura geral reduzida em 35% para evitar lutas infinitas mantendo os curandeiros relevantes
  const finalHeal = Math.max(1, Math.round(amount * 0.65));
  const finalShield = Math.round(shieldBonus * 0.65);
  target.hp = Math.min(target.maxHp, target.hp + finalHeal);
  if (finalShield > 0) target.shield += finalShield;
  state.events.push({
    kind: 'heal-beam',
    fromX: from.x,
    fromZ: from.z,
    toX: target.x,
    toZ: target.z,
    toUid: target.uid,
    amount: finalHeal,
  });
  state.events.push({ kind: 'dmg-number', x: target.x, z: target.z, value: finalHeal, style: 'heal' });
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

function castUltimate(state: TftBattleState, u: CombatUnit, enemies: CombatUnit[], allies: CombatUnit[]) {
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

/** Avança a simulação em `dt` segundos. Retorna os novos VfxEvents gerados nesse tick. */
export function stepBattle(state: TftBattleState, dt: number): VfxEvent[] {
  state.events = [];
  if (state.finished) return state.events;

  state.elapsed += dt;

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
      if (u.poisonTimer <= 0) u.poisonDps = 0;
    }
    if (u.regenTimer > 0 && u.alive) {
      u.regenTimer = Math.max(0, u.regenTimer - dt);
      u.regenAcc += dt;
      if (u.regenAcc >= 0.8) {
        u.regenAcc -= 0.8;
        const h = Math.round(u.regenHps * 0.8);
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

  if (team0Alive.length === 0 || team1Alive.length === 0 || state.elapsed >= 180) {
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

  // OVERTIME / MORTE SÚBITA: aos 25s (+40% dano) e +30s depois aos 55s (+80% dano). Cura mantém igual!
  if (state.elapsed >= 25 && state.overtimeTier < 1) {
    state.overtimeTier = 1;
    state.events.push({ kind: 'overtime', tier: 1, bonusPct: 40, atSec: 25 });
  } else if (state.elapsed >= 55 && state.overtimeTier < 2) {
    state.overtimeTier = 2;
    state.events.push({ kind: 'overtime', tier: 2, bonusPct: 80, atSec: 55 });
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

    // No alcance: reduz cooldown de ataque (respeitando Haste, Slow e +30% Vel. Ataque no Overtime!)
    const overtimeSpeed = state.overtimeTier >= 1 ? 1.3 : 1;
    const speedFactor = (1 + u.hasteBonus) * (u.slowTimer > 0 ? 0.55 : 1) * overtimeSpeed;
    u.cooldown -= dt * speedFactor;
    if (u.cooldown > 0) continue;
    u.cooldown = u.attackInterval;

    // Se mana cheia, solta a Ultimate!
    if (u.mana >= u.maxMana) {
      castUltimate(state, u, enemies, allies);
      continue;
    }

    // Ataque básico: Curandeiros sempre atacam para evitar loop infinito e ganham -35% de mana (+12 vs +18)
    const manaGain = u.char.classe === 'curandeiro' ? 12 : 18;
    u.mana = Math.min(u.maxMana, u.mana + manaGain);
    u.attackCount += 1;

    const crit = state.rng() < u.critChance;
    const raw = u.atk * (crit ? u.critMult : 1);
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
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit, heavy: false, dmg });
    } else {
      state.events.push({
        kind: 'projectile',
        fromX: u.x,
        fromZ: u.z,
        toX: target.x,
        toZ: target.z,
        color: isMagic ? (crit ? 0xff4fd8 : 0x38f2ff) : 0x5ef278,
        isCrit: crit,
        isMagic,
      });
      applyDamage(state, target, raw * (isMagic ? u.spellPower : 1), { crit, magic: isMagic, attacker: u });
    }
  }

  return state.events;
}
