// Tipos, constantes de sinergia/estrelas e helpers de dano/cura do motor de combate TFT.

import type { Character } from '../../../core/characters';
import { CLASSES, tierOf, type ClassId, type Tier } from '../../../core/classes';
import { hexKey, type HexCoord } from './hex';
import type { BaseSkillId } from './baseSkills';
import type { PowerId } from './powers';
import type { ItemId } from './items';

export type TeamSide = 0 | 1; // 0 = jogador, 1 = bot/oponente
export type StarLevel = 0 | 1 | 2 | 3;

export interface PlacedPiece {
  uid: string;
  char: Character;
  stars: StarLevel;
  /** Cópias extras já absorvidas rumo à próxima estrela (usado em 1★→2★ e 2★→3★). */
  progress?: number;
  hex: HexCoord;
  /** Itens equipados (máx. 3, ver battle/items.ts). */
  items?: ItemId[];
}

export interface BenchPiece {
  uid: string;
  char: Character;
  stars: StarLevel;
  /** Cópias extras já absorvidas rumo à próxima estrela (usado em 1★→2★ e 2★→3★). */
  progress?: number;
  /** Posição fixa no banco (0..11): o jogador organiza as cartas onde quiser. */
  slot?: number;
  /** Itens equipados (máx. 3, ver battle/items.ts). */
  items?: ItemId[];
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
    desc1: '+12% escudo inicial e +18% defesa',
    desc2: '+28% escudo inicial e +38% defesa',
    desc3: '+48% escudo inicial e +70% defesa',
  },
  guerreiro: {
    thresholds: [2, 4, 6],
    desc1: '+15% ataque, +6% roubo de vida e +6% vel. de ataque',
    desc2: '+30% ataque, +12% roubo de vida e +12% vel. de ataque',
    desc3: '+48% ataque, +18% roubo de vida e +20% vel. de ataque',
  },
  assassino: {
    thresholds: [2, 4, 6],
    desc1: '+12% chance crítico e +12% dano crítico',
    desc2: '+22% chance crítico e +25% dano crítico',
    desc3: '+35% chance crítico e +40% dano crítico',
  },
  mago: {
    thresholds: [2, 4, 6],
    desc1: '+10 mana inicial e +18% dano de habilidades',
    desc2: '+20 mana inicial e +40% dano de habilidades',
    desc3: '+30 mana inicial e +65% dano de habilidades',
  },
  curandeiro: {
    thresholds: [2, 4, 6],
    desc1: '+30% cura e +15% velocidade de ataque',
    desc2: '+65% cura e +32% velocidade de ataque',
    desc3: '+115% cura e +55% velocidade de ataque',
  },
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

export interface UnitDamageEntry {
  charId: string;
  nome: string;
  stars: StarLevel;
  classe: ClassId;
  dmg: number;
}

export interface LastFightRecap {
  round: number;
  oppName: string;
  won: boolean;
  againstGhost?: boolean;
  isPve?: boolean;
  /** Ordenado de cima pra baixo (maior dano -> menor dano). */
  units: UnitDamageEntry[];
}

export function extractTeamDamageRecap(state: TftBattleState, team: TeamSide): UnitDamageEntry[] {
  return state.units
    .filter((u) => u.team === team)
    .map((u) => ({
      charId: u.char.id,
      nome: u.char.nome,
      stars: u.stars,
      classe: u.char.classe,
      dmg: Math.round(u.damageDealt),
    }))
    .sort((a, b) => b.dmg - a.dmg || b.stars - a.stars || a.nome.localeCompare(b.nome));
}

export interface CombatUnit {
  uid: string;
  char: Character;
  team: TeamSide;
  stars: StarLevel;
  /** Super Poder ★★★ escolhido (null para 0★–2★, que usam a Habilidade Base da classe). */
  powerId: PowerId | null;
  /** Habilidade Base (template da classe) usada de 0★ a 2★; fixa por carta (ver baseSkillFor). */
  skillId: BaseSkillId;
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

  /** Itens equipados (efeitos já aplicados nos números acima; aqui ficam para o visual/inspeção). */
  items: ItemId[];
  /** Efeitos permanentes de itens (separados dos status temporários dos poderes, que zeram sozinhos). */
  itemLifesteal: number;
  itemThorns: number;
  /** Regeneração permanente em fração do PV máximo por segundo. */
  itemRegen: number;
  /** Redução (0–1) da duração de atordoamentos recebidos. */
  stunResist: number;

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
  /** Veneno vermelho (sangramento) em vez de verde: só muda o visual. */
  poisonBleed: boolean;
  /** Queimadura: dano mágico contínuo (a cada 0,5s) que também reduz em 30% a cura recebida. */
  burnTimer: number;
  burnDps: number;
  burnAcc: number;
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
  /** Total de dano causado por esta unidade durante o combate (para o relatório da última luta). */
  damageDealt: number;
  /** Defesas e efeitos de item (todos opcionais; ver battle/items.ts). */
  spellResist?: number;
  hitCap?: number;
  spellShields?: number;
  cheatDeaths?: number;
  immuneUntil?: number;
  climbPct?: number;
  climbStacks?: number;
  climbAtk?: number;
  climbDef?: number;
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
  | { kind: 'skill-cast'; skillId: BaseSkillId; uid: string; stars: StarLevel; x: number; z: number; tx: number; tz: number; pts: ReadonlyArray<readonly [number, number]> }
  | { kind: 'super-cast'; powerId: PowerId; uid: string; tier: Tier; x: number; z: number; tx: number; tz: number; radius: number }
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
  /** Segundo em que a rampa final (dano verdadeiro, dreno de PV, anti-cura total) começa. Padrão 90s; cai para ~45s em impasse. */
  rampStart: number;
  /** Velocidade da rampa final (1 = normal; >1 em impasse). */
  rampBoost: number;
  /** Amostras (1/s) do PV+escudo total dos dois times, usadas para detectar impasse. */
  stallLog: Array<{ t: number; total: number }>;
  /** Contador de ticks fixos já simulados (usado para aplicar escolhas de Super Poder no meio da luta, de forma determinística). */
  tick: number;
  /** Escolhas de Super Poder ★★★ feitas durante a luta: aplicadas quando `tick` chega ao valor indicado. */
  powerEvents: BattlePowerEvent[];
}

/** Escolha de Super Poder feita com a luta em andamento (vale a partir do tick indicado). */
export interface BattlePowerEvent {
  tick: number;
  team: TeamSide;
  charId: string;
  powerId: PowerId;
}

// Curva estilo TFT do LoL: 0★ mais enxuto (lutas iniciais rápidas e letais), crescendo forte ao upar 1★→2★→3★!
export const STAR_HP_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.7, 2: 2.8, 3: 4.6 };
export const STAR_ATK_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.35, 2: 1.8, 3: 2.35 };
export const STAR_DEF_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.22, 2: 1.5, 3: 1.9 };

/**
 * Potência extra das habilidades por estrela (0★–2★) e escalonamento estilo TFT por raridade no 3★:
 * Tiriça/Comum 3★ ficam fortes no mid game; Raro 3★ vira carry dominante; Lendário 3★ vira nível "Exódia"!
 */
export const SKILL_STAR_MULT: Record<StarLevel, number> = { 0: 1, 1: 1.08, 2: 1.22, 3: 1.4 };

export const SUPER_TIER_MULT: Record<Tier, number> = {
  tirica: 1.35,
  comum: 1.55,
  raro: 2.15,
  lendario: 3.8,
};

/** Alcance extra (em hexágonos) para Super Poderes 3★ de área conforme a raridade da carta. */
export const SUPER_TIER_AOE_BONUS: Record<Tier, number> = {
  tirica: 0,
  comum: 0,
  raro: 1,
  lendario: 2,
};

export function skillPowerMultFor(stars: StarLevel, ovr: number): number {
  if (stars >= 3) return SUPER_TIER_MULT[tierOf(ovr)];
  return SKILL_STAR_MULT[stars] ?? 1;
}

/** Multiplicador de potência ativo durante a conjuração de uma skill (castUltimate liga e desliga; síncrono e determinístico). */
let activeCastMul = 1;
/** true enquanto uma skill está sendo aplicada (os itens anti-skill só valem contra ela). */
let casting = false;
export function setCastMul(m: number, isCasting = false) {
  activeCastMul = m;
  casting = isCasting;
}

/** Morte Súbita: patamares em segundos e bônus de dano (%). Depois de OVERTIME_RAMP_START o dano sobe e a cura cai progressivamente, sem limite de tempo. */
export const OVERTIME_TIER1_SEC = 40;
export const OVERTIME_TIER2_SEC = 60;
export const OVERTIME_TIER1_PCT = 25;
export const OVERTIME_TIER2_PCT = 60;
export const OVERTIME_RAMP_START = 90;

/** Estado mínimo lido pelas funções de Morte Súbita (rampStart/rampBoost opcionais). */
type OvertimeClock = { elapsed: number; rampStart?: number; rampBoost?: number };

/** Anti-cura crescente: a cura/escudo perde 2% de eficácia por segundo a partir de HEAL_DECAY_START (mínimo 10%). */
export const HEAL_DECAY_START = 30;

/** Segundos "efetivos" de rampa final (0 antes de rampStart; em impasse passa mais rápido). */
export function overtimeRampTime(state: OvertimeClock): number {
  const start = state.rampStart ?? OVERTIME_RAMP_START;
  return Math.max(0, (state.elapsed - start) * (state.rampBoost ?? 1));
}

/** Multiplicador de dano da Morte Súbita: +25% (40s), +60% (60s) e, na rampa final, +4% a cada segundo efetivo. */
export function overtimeDamageMult(state: OvertimeClock & { overtimeTier: 0 | 1 | 2 }): number {
  const ramp = overtimeRampTime(state);
  if (ramp > 0) return 1 + OVERTIME_TIER2_PCT / 100 + ramp * 0.04;
  return state.overtimeTier === 2 ? 1 + OVERTIME_TIER2_PCT / 100 : state.overtimeTier === 1 ? 1 + OVERTIME_TIER1_PCT / 100 : 1;
}

/** Multiplicador de cura/escudo/roubo de vida: cai 2%/s desde 30s e, na rampa final, mais 2,5%/s efetivo (mínimo 10%). */
export function overtimeHealMult(state: OvertimeClock): number {
  const decay = 1 - Math.max(0, state.elapsed - HEAL_DECAY_START) * 0.02;
  const ramp = 1 - overtimeRampTime(state) * 0.025;
  return Math.max(0.1, Math.min(decay, ramp));
}

/** Fração (0–1) do dano que vira dano verdadeiro (ignora armadura e escudo): sobe de 0 a 1 nos 10s efetivos da rampa final. */
export function overtimeTrueFrac(state: OvertimeClock): number {
  return Math.max(0, Math.min(1, overtimeRampTime(state) / 10));
}

/** Perda de PV por segundo (fração do PV máximo) na rampa final: 0,4%/s e dobra a cada 10s efetivos. Garante que toda luta termina. */
export function overtimeDrainRate(state: OvertimeClock): number {
  const ramp = overtimeRampTime(state);
  if (ramp <= 0) return 0;
  return 0.004 * (1 + ramp / 10);
}

/** Teto do escudo total de uma unidade (fração do PV máximo). Cartas 3★ Raras/Lendárias rompem o teto para escudos épicos! */
export const SHIELD_CAP_FRAC = 0.65;

export function shieldCapFracFor(u: { stars?: StarLevel; char?: Pick<Character, 'ovr'> }): number {
  if (u.stars === 3 && u.char) {
    const t = tierOf(u.char.ovr);
    if (t === 'lendario') return 2.5;
    if (t === 'raro') return 1.25;
    return 0.85;
  }
  return SHIELD_CAP_FRAC;
}

export function clampShield(u: { shield: number; maxHp: number; stars?: StarLevel; char?: Pick<Character, 'ovr'> }) {
  const cap = Math.round(u.maxHp * shieldCapFracFor(u));
  if (u.shield > cap) u.shield = cap;
}

/** Concede escudo respeitando a anti-cura da Morte Súbita (escudos novos também encolhem depois de 90s). */
export function addShield(state: { elapsed: number }, target: { shield: number; alive: boolean }, amount: number): number {
  if (!target.alive) return 0;
  const gain = Math.max(0, Math.round(amount * activeCastMul * overtimeHealMult(state)));
  target.shield += gain;
  return gain;
}

/** Morte Súbita total: escudos murcham e todos perdem PV por segundo (% do máximo), cada vez mais rápido. */
export function applyOvertimeDrain(state: TftBattleState, u: CombatUnit, dt: number) {
  if (!u.alive || overtimeRampTime(state) <= 0) return;
  if (u.shield > 0) u.shield = Math.max(0, u.shield - (u.maxHp * 0.01 + u.shield * 0.25) * dt);
  u.hp = Math.max(0, u.hp - u.maxHp * overtimeDrainRate(state) * dt);
  if (u.hp <= 0) {
    u.alive = false;
    u.deathTimer = 0.01;
    state.events.push({ kind: 'ko', uid: u.uid, x: u.x, z: u.z, nome: u.char.nome });
  }
}

// Alcance ranged: base 3 +3 hexágonos (pedido da pessoa)
export const RANGED_RANGE = 6;

export function unitRangeOf(classe: ClassId): number {
  if (classe === 'mago' || classe === 'curandeiro') return RANGED_RANGE;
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
  // Atestado Médico: imune por um instante depois de escapar da morte
  if ((target.immuneUntil ?? 0) > state.elapsed) return 0;
  const skillHit = casting && !!opts.attacker && !opts.skipReflect && opts.attacker.uid !== target.uid;
  // Firewall: a primeira skill é bloqueada inteira
  if (skillHit && target.spellShields) {
    target.spellShields -= 1;
    state.events.push({ kind: 'status-tag', x: target.x, z: target.z, text: '🛡️ BLOQUEOU!', color: '#fb923c' });
    return 0;
  }
  clampShield(target);
  // Skill conjurada: potência por estrela (reflexos de espinhos não escalam)
  if (opts.attacker && !opts.skipReflect) rawDmg *= activeCastMul;
  const overtimeMult = overtimeDamageMult(state);
  // Depois de 90s o dano vira verdadeiro aos poucos (ignora armadura e escudo)
  const trueFrac = overtimeTrueFrac(state);
  // Fórmula clássica estilo LoL/TFT: 100 / (100 + armadura); críticos de Assassino perfuram 25% da armadura!
  const assPen = opts.crit && opts.attacker?.char.classe === 'assassino' ? 0.75 : 1.0;
  const defMult = (opts.magic ? 0.85 : 1.0) * assPen;
  const mitigation = (100 / (100 + target.def * defMult)) * (1 - trueFrac) + trueFrac;
  let dmg = Math.max(8, Math.round(rawDmg * overtimeMult * mitigation));
  if (skillHit) {
    if (target.spellResist) dmg = Math.round(dmg * (1 - target.spellResist));
    // Peak: teto por golpe (perde força na Morte Súbita junto com escudo e armadura)
    if (target.hitCap && trueFrac < 1) dmg = Math.min(dmg, Math.round(target.maxHp * (target.hitCap + (1 - target.hitCap) * trueFrac)));
  }
  target.hitFlash = 0.22;
  target.mana = Math.min(target.maxMana, target.mana + 4);

  let remaining = dmg;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining * (1 - trueFrac));
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  target.hp = Math.max(0, target.hp - remaining);
  if (target.hp <= 0 && target.cheatDeaths) {
    target.cheatDeaths -= 1;
    target.hp = 1;
    target.immuneUntil = state.elapsed + 1.5;
    state.events.push({ kind: 'status-tag', x: target.x, z: target.z, text: '🩺 ATESTADO!', color: '#a7f3d0' });
  }
  if (opts.attacker) {
    opts.attacker.damageDealt += dmg;
  }

  state.events.push({
    kind: 'dmg-number',
    x: target.x,
    z: target.z,
    value: dmg,
    style: opts.crit ? 'crit' : opts.magic ? 'magic' : 'normal',
  });

  // Roubo de vida do atacante (ex.: Fúria Berserker + itens como Devorador de Carolinas)
  if (opts.attacker && opts.attacker.alive && (opts.attacker.lifestealTimer > 0 || opts.attacker.itemLifesteal > 0)) {
    const ratio = Math.max(opts.attacker.lifestealTimer > 0 ? opts.attacker.lifestealRatio : 0, opts.attacker.itemLifesteal);
    // Roubo de vida também sofre a anti-cura crescente
    const leach = Math.round(dmg * ratio * overtimeHealMult(state));
    if (leach > 0) {
      opts.attacker.hp = Math.min(opts.attacker.maxHp, opts.attacker.hp + leach);
    }
  }

  // Armadura de Espinhos reflete parte do dano no atacante!
  if (!opts.skipReflect && (target.thornsTimer > 0 || target.itemThorns > 0) && opts.attacker && opts.attacker.alive && opts.attacker.uid !== target.uid) {
    const reflect = Math.round(dmg * Math.max(target.thornsTimer > 0 ? target.thornsRatio : 0, target.itemThorns));
    if (reflect >= 8) {
      applyDamage(state, opts.attacker, reflect, { crit: false, magic: true, attacker: target, skipReflect: true });
    }
  }

  if (target.hp <= 0) {
    target.alive = false;
    target.deathTimer = 0.01;
    state.events.push({ kind: 'ko', uid: target.uid, x: target.x, z: target.z, nome: target.char.nome });
  }
  return dmg;
}

/** Veneno (ou sangramento): dano contínuo a cada 0,75s. Reaplicar renova a duração e mantém o maior dano por segundo. */
export function applyPoison(target: CombatUnit, sec: number, dps: number, bleed = false) {
  if (!target.alive) return;
  target.poisonTimer = Math.max(target.poisonTimer, sec);
  target.poisonDps = Math.max(target.poisonDps, Math.round(dps * activeCastMul));
  target.poisonBleed = bleed;
}

/** Queimadura: dano contínuo a cada 0,5s e -30% de cura recebida enquanto durar. */
export function applyBurn(target: CombatUnit, sec: number, dps: number) {
  if (!target.alive) return;
  target.burnTimer = Math.max(target.burnTimer, sec);
  target.burnDps = Math.max(target.burnDps, Math.round(dps * activeCastMul));
}

export function applyStun(state: TftBattleState, target: CombatUnit, dur: number) {
  if (!target.alive) return;
  target.stunTimer = Math.max(target.stunTimer, dur * (1 + (activeCastMul - 1) * 0.5) * (1 - target.stunResist));
  state.events.push({ kind: 'status-tag', x: target.x, z: target.z, text: '💫 STUN!', color: '#ffe45e' });
}

export function applyHeal(state: TftBattleState, from: CombatUnit, target: CombatUnit, amount: number, shieldBonus = 0) {
  if (!target.alive) return;
  // Cura geral reduzida em 35% para evitar lutas infinitas mantendo os curandeiros relevantes
  // Depois de 90s a cura cai progressivamente (anti-cura da Morte Súbita)
  // Queimadura reduz a cura recebida em 30%
  const healMult = overtimeHealMult(state) * (target.burnTimer > 0 ? 0.7 : 1);
  const finalHeal = Math.max(1, Math.round(amount * activeCastMul * 0.65 * healMult));
  const finalShield = Math.round(shieldBonus * activeCastMul * 0.65 * healMult);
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
