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
    desc1: '+20% escudo inicial e +15% defesa',
    desc2: '+42% escudo inicial e +32% defesa',
    desc3: '+75% escudo inicial e +60% defesa',
  },
  guerreiro: {
    thresholds: [2, 4, 6],
    desc1: '+20% ataque para Guerreiros',
    desc2: '+45% ataque para Guerreiros',
    desc3: '+80% ataque e +20% vel. de ataque',
  },
  assassino: {
    thresholds: [2, 4, 6],
    desc1: '+20% chance crítico e +25% dano crítico',
    desc2: '+40% chance crítico e +55% dano crítico',
    desc3: '+65% chance crítico e +95% dano crítico',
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
  assassino: { nome: 'Execução Sombria', desc: 'Salta nas costas do inimigo mais ferido com crítico garantido de 2,0x.' },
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
  lungeDirX: number;
  lungeDirZ: number;
  castGlow: number;
  deathTimer: number;
}

export type VfxEvent =
  | { kind: 'melee-hit'; fromUid: string; toUid: string; crit: boolean; heavy: boolean; dmg: number }
  | { kind: 'projectile'; fromX: number; fromZ: number; toX: number; toZ: number; color: number; isCrit: boolean; isMagic: boolean }
  | { kind: 'rasengan'; fromX: number; fromZ: number; toX: number; toZ: number; crit: boolean }
  | { kind: 'heal-beam'; fromX: number; fromZ: number; toX: number; toZ: number; toUid: string; amount: number }
  | { kind: 'shield-pop'; x: number; z: number; uid: string }
  | { kind: 'shockwave'; x: number; z: number; color: number; radius: number }
  | { kind: 'leap'; uid: string; fromX: number; fromZ: number; toX: number; toZ: number }
  | { kind: 'dmg-number'; x: number; z: number; value: number; style: 'normal' | 'crit' | 'magic' | 'heal' | 'shield' }
  | { kind: 'ko'; uid: string; x: number; z: number; nome: string };

export interface TftBattleState {
  units: CombatUnit[];
  elapsed: number;
  finished: boolean;
  winner: TeamSide | null;
  events: VfxEvent[];
  rng: () => number;
  leapDone: boolean;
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
): TftBattleState {
  const rng = mulberry32(hashSeed(`tft:${seed}`));
  const pSyn = new Map(computeSynergies(playerPieces).map((s) => [s.classe, s.tier]));
  const eSyn = new Map(computeSynergies(enemyPieces).map((s) => [s.classe, s.tier]));

  const buildUnit = (p: PlacedPiece, team: TeamSide, syn: Map<ClassId, 0 | 1 | 2 | 3>): CombatUnit => {
    const base = effectiveStats(p.char.classe, p.char.ovr);
    const w = hexToWorld(p.hex);
    const maxHp = Math.round((320 + base.vida * 58) * STAR_HP_MULT[p.stars]);
    let atk = Math.round((26 + base.ataque * 6.5) * STAR_ATK_MULT[p.stars]);
    let def = Math.round(14 + base.defesa * 4.5);
    const spd = Math.max(0.55, Math.min(1.55, 0.65 + base.velocidade * 0.085));
    let critChance = p.char.classe === 'assassino' ? 0.28 : 0.14;
    let critMult = 1.65;
    let startMana = 20;
    let shield = 0;
    let spellPower = 1;
    let healPower = 1;
    let attackSpeedMult = 1;

    // Aplica sinergias ativas do time (patamares 2 / 4 / 6)
    const tankTier = syn.get('tanque') ?? 0;
    if (tankTier > 0 && p.char.classe === 'tanque') {
      shield = Math.round(maxHp * (tankTier === 3 ? 0.75 : tankTier === 2 ? 0.42 : 0.2));
      def = Math.round(def * (tankTier === 3 ? 1.6 : tankTier === 2 ? 1.32 : 1.15));
    }
    const warTier = syn.get('guerreiro') ?? 0;
    if (warTier > 0 && p.char.classe === 'guerreiro') {
      atk = Math.round(atk * (warTier === 3 ? 1.8 : warTier === 2 ? 1.45 : 1.2));
      if (warTier === 3) attackSpeedMult *= 1.2;
    }
    const assTier = syn.get('assassino') ?? 0;
    if (assTier > 0 && p.char.classe === 'assassino') {
      critChance += assTier === 3 ? 0.65 : assTier === 2 ? 0.4 : 0.2;
      critMult += assTier === 3 ? 0.95 : assTier === 2 ? 0.55 : 0.25;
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
      facing: team === 0 ? Math.PI : 0, // jogador olha para norte (-z), bot olha para sul (+z)
      alive: true,
      targetUid: null,
      hitFlash: 0,
      lungeTimer: 0,
      lungeDirX: 0,
      lungeDirZ: 0,
      castGlow: 0,
      deathTimer: 0,
    };
  };

  return {
    units: [
      ...playerPieces.map((p) => buildUnit(p, 0, pSyn)),
      ...enemyPieces.map((p) => buildUnit(p, 1, eSyn)),
    ],
    elapsed: 0,
    finished: false,
    winner: null,
    events: [],
    rng,
    leapDone: false,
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
  opts: { crit: boolean; magic?: boolean },
): number {
  if (!target.alive) return 0;
  const mitigation = 100 / (100 + target.def * (opts.magic ? 0.55 : 0.95));
  let dmg = Math.max(8, Math.round(rawDmg * mitigation));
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

  if (target.hp <= 0) {
    target.alive = false;
    target.deathTimer = 0.01;
    state.events.push({ kind: 'ko', uid: target.uid, x: target.x, z: target.z, nome: target.char.nome });
  }
  return dmg;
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
  u.castGlow = 0.7;
  const target =
    enemies.find((e) => e.uid === u.targetUid && e.alive) ??
    enemies.slice().sort((a, b) => hexDistance(u.hex, a.hex) - hexDistance(u.hex, b.hex))[0];

  switch (u.char.classe) {
    case 'tanque': {
      const gain = Math.round(u.maxHp * 0.38);
      u.shield += gain;
      state.events.push({ kind: 'shield-pop', x: u.x, z: u.z, uid: u.uid });
      state.events.push({ kind: 'shockwave', x: u.x, z: u.z, color: 0x38bdf8, radius: 2.6 });
      state.events.push({ kind: 'dmg-number', x: u.x, z: u.z, value: gain, style: 'shield' });
      for (const e of enemies) {
        if (hexDistance(u.hex, e.hex) <= 1) {
          applyDamage(state, e, u.atk * 1.35, { crit: false, magic: true });
        }
      }
      break;
    }
    case 'guerreiro': {
      if (!target) break;
      const crit = state.rng() < u.critChance + 0.15;
      const raw = u.atk * 2.2 * (crit ? u.critMult : 1);
      const dx = target.x - u.x;
      const dz = target.z - u.z;
      const len = Math.hypot(dx, dz) || 1;
      u.lungeTimer = 0.36;
      u.lungeDirX = dx / len;
      u.lungeDirZ = dz / len;
      const dmg = applyDamage(state, target, raw, { crit });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit, heavy: true, dmg });
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: 0xffb703, radius: 2.0 });
      break;
    }
    case 'assassino': {
      const prey = enemies.slice().sort((a, b) => a.hp - b.hp)[0];
      if (!prey) break;
      // Tenta piscar para um hexágono livre adjacente à presa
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
      u.facing = Math.atan2(prey.x - u.x, prey.z - u.z);
      const dx = prey.x - u.x;
      const dz = prey.z - u.z;
      const len = Math.hypot(dx, dz) || 1;
      u.lungeTimer = 0.34;
      u.lungeDirX = dx / len;
      u.lungeDirZ = dz / len;
      const dmg = applyDamage(state, prey, u.atk * 2.0 * u.critMult, { crit: true });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: prey.uid, crit: true, heavy: true, dmg });
      break;
    }
    case 'mago': {
      if (!target) break;
      const crit = state.rng() < u.critChance;
      state.events.push({ kind: 'rasengan', fromX: u.x, fromZ: u.z, toX: target.x, toZ: target.z, crit });
      state.events.push({ kind: 'shockwave', x: target.x, z: target.z, color: crit ? 0xff4fd8 : 0x38f2ff, radius: 2.9 });
      const baseRaw = u.atk * 1.95 * u.spellPower * (crit ? u.critMult : 1);
      for (const e of enemies) {
        const d = hexDistance(target.hex, e.hex);
        if (d <= 1) {
          applyDamage(state, e, d === 0 ? baseRaw : baseRaw * 0.68, { crit, magic: true });
        }
      }
      break;
    }
    case 'curandeiro': {
      const wounded = allies
        .filter((a) => a.alive)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!wounded) break;
      const healAmt = Math.round((130 + u.atk * 2.1) * u.healPower);
      wounded.hp = Math.min(wounded.maxHp, wounded.hp + healAmt);
      wounded.shield += Math.round(healAmt * 0.35);
      state.events.push({
        kind: 'heal-beam',
        fromX: u.x,
        fromZ: u.z,
        toX: wounded.x,
        toZ: wounded.z,
        toUid: wounded.uid,
        amount: healAmt,
      });
      state.events.push({ kind: 'dmg-number', x: wounded.x, z: wounded.z, value: healAmt, style: 'heal' });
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

  // Atualiza temporizadores visuais e interpolação de movimento
  for (const u of state.units) {
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
    if (u.lungeTimer > 0) u.lungeTimer = Math.max(0, u.lungeTimer - dt);
    if (u.castGlow > 0) u.castGlow = Math.max(0, u.castGlow - dt);
    if (!u.alive) {
      u.deathTimer += dt;
      continue;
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

  if (team0Alive.length === 0 || team1Alive.length === 0 || state.elapsed >= 45) {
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

  // Fadiga depois de 25s para garantir lutas dinâmicas
  const fatigue = state.elapsed > 25 ? 1 + (state.elapsed - 25) * 0.08 : 1;

  for (const u of state.units) {
    if (!u.alive || u.moveTo) continue;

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

    // No alcance: reduz cooldown de ataque
    u.cooldown -= dt;
    if (u.cooldown > 0) continue;
    u.cooldown = u.attackInterval;

    // Se mana cheia, solta a Ultimate!
    if (u.mana >= u.maxMana) {
      castUltimate(state, u, enemies, allies);
      continue;
    }

    // Ataque básico (ou cura básica se Curandeiro com aliado bem ferido)
    u.mana = Math.min(u.maxMana, u.mana + 18);

    if (u.char.classe === 'curandeiro') {
      const hurt = allies
        .filter((a) => a.alive && a.hp / a.maxHp < 0.72)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt) {
        const healAmt = Math.round((48 + u.atk * 0.9) * u.healPower);
        hurt.hp = Math.min(hurt.maxHp, hurt.hp + healAmt);
        state.events.push({
          kind: 'heal-beam',
          fromX: u.x,
          fromZ: u.z,
          toX: hurt.x,
          toZ: hurt.z,
          toUid: hurt.uid,
          amount: healAmt,
        });
        state.events.push({ kind: 'dmg-number', x: hurt.x, z: hurt.z, value: healAmt, style: 'heal' });
        continue;
      }
    }

    const crit = state.rng() < u.critChance;
    const raw = u.atk * fatigue * (crit ? u.critMult : 1);
    const isMagic = u.char.classe === 'mago';

    if (u.range === 1) {
      const dx = target.x - u.x;
      const dz = target.z - u.z;
      const len = Math.hypot(dx, dz) || 1;
      u.lungeTimer = 0.24;
      u.lungeDirX = dx / len;
      u.lungeDirZ = dz / len;
      const dmg = applyDamage(state, target, raw, { crit, magic: false });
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
      applyDamage(state, target, raw * (isMagic ? u.spellPower : 1), { crit, magic: isMagic });
    }
  }

  return state.events;
}
