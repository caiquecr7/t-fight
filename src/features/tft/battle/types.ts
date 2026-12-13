// Tipos, constantes de sinergia/estrelas e helpers de dano/cura do motor de combate TFT.

import type { Character } from '../../../core/characters';
import { CLASSES, type ClassId } from '../../../core/classes';
import { hexKey, type HexCoord } from './hex';
import type { PowerId } from './powers';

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

export const STAR_HP_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.45, 2: 2.15, 3: 3.25 };
export const STAR_ATK_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.42, 2: 2.08, 3: 3.15 };

export function unitRangeOf(classe: ClassId): number {
  if (classe === 'mago' || classe === 'curandeiro') return 3;
  return 1;
}

export function occupiedSet(units: CombatUnit[], exceptUid?: string): Set<string> {
  const s = new Set<string>();
  for (const u of units) {
    if (u.alive && u.uid !== exceptUid) s.add(hexKey(u.hex));
  }
  return s;
}

export function applyDamage(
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

export function applyStun(state: TftBattleState, target: CombatUnit, dur: number) {
  if (!target.alive) return;
  target.stunTimer = Math.max(target.stunTimer, dur);
  state.events.push({ kind: 'status-tag', x: target.x, z: target.z, text: '💫 STUN!', color: '#ffe45e' });
}

export function applyHeal(state: TftBattleState, from: CombatUnit, target: CombatUnit, amount: number, shieldBonus = 0) {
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
