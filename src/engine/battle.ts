// Batalha automática por rodadas. Pura e determinística: mesma entrada + mesma semente = mesma luta.

import { CLASSES, effectiveStats, OVR_BASE, type ClassId } from './classes';
import type { Character } from './characters';
import { d6, mulberry32, pick, type Rng } from './rng';

export type Line = 'frente' | 'tras';
export type Stance = 'agressiva' | 'equilibrada' | 'defensiva';

/** Números de balanceamento num só lugar, para a simulação ajustar. */
export const RULES = {
  maxRounds: 20,
  hpPerVida: 15,
  damageAtkMult: 3,
  damageDefMult: 1.5,
  furtiveMult: 0.85,
  advantageMult: 1.25,
  /** Guarda: corte de dano no OVR 80; cresce com (OVR do Tanque / 80) ^ guardExp. */
  guardReduction: 0.4,
  guardExp: 2,
  /** Zebra: cada ataque (e cada alvo da Explosão) pode errar, ou acertar em cheio com dano dobrado. */
  missChance: 0.2,
  critChance: 0.1,
  critMult: 2,
  heavyEvery: 3,
  heavyMult: 1.8,
  /** Explosão: o dano total se divide entre os alvos (mult = blastTotal / alvos, no máximo blastMax). */
  blastTotal: 1.4,
  blastMax: 0.6,
  healThreshold: 0.7,
  /** Cura (fora o dado) no OVR 80; cresce com (OVR do Curandeiro / 80) ^ healExp. */
  healBase: 18,
  healExp: 4,
  /** Fadiga: a partir desta rodada, o dano cresce a cada rodada e a cura cai pela metade (evita lutas sem fim). */
  fatigueFrom: 8,
  fatigueStep: 0.35,
  fatigueHeal: 0.5,
  stance: {
    agressiva: { dealt: 1.1, taken: 1.1 },
    equilibrada: { dealt: 1, taken: 1 },
    defensiva: { dealt: 0.9, taken: 0.9 },
  } as Record<Stance, { dealt: number; taken: number }>,
};

/** Tanque > Assassino > Mago > Tanque. */
const ADVANTAGE: Partial<Record<ClassId, ClassId>> = { tanque: 'assassino', assassino: 'mago', mago: 'tanque' };

export interface TeamMember {
  char: Character;
  linha: Line;
}

export interface TeamInput {
  nome: string;
  postura: Stance;
  formacao?: string;
  membros: TeamMember[];
}

export interface Fighter {
  uid: string; // "0-2" = time 0, posição 2
  charId: string;
  team: 0 | 1;
  nome: string;
  classe: ClassId;
  ovr: number;
  linha: Line;
  pv: number;
  pvMax: number;
  ataque: number;
  defesa: number;
  velocidade: number;
  acoes: number;
}

export type BattleEvent =
  | { tipo: 'rodada'; n: number; fadiga: number }
  | { tipo: 'ataque'; ator: string; alvo: string; dano: number; golpeForte: boolean; vantagem: boolean; guarda: boolean; errou: boolean; critico: boolean }
  | { tipo: 'explosao'; ator: string; alvos: { alvo: string; dano: number; vantagem: boolean; guarda: boolean; errou: boolean; critico: boolean }[] }
  | { tipo: 'cura'; ator: string; alvo: string; valor: number }
  | { tipo: 'ko'; alvo: string }
  | { tipo: 'fim'; vencedor: 0 | 1 | null };

export interface BattleResult {
  vencedor: 0 | 1 | null;
  rodadas: number;
  vivos: [number, number];
  pvRestante: [number, number];
  inicial: Fighter[];
  eventos: BattleEvent[];
}

export function buildFighters(team: TeamInput, side: 0 | 1): Fighter[] {
  const membros = team.membros.some((m) => m.linha === 'frente')
    ? team.membros
    : team.membros.map((m, i) => (i === 0 ? { ...m, linha: 'frente' as Line } : m));
  return membros.map((m, i) => {
    const s = effectiveStats(m.char.classe, m.char.ovr);
    const pvMax = Math.round(s.vida * RULES.hpPerVida);
    return {
      uid: `${side}-${i}`,
      charId: m.char.id,
      team: side,
      nome: m.char.nome,
      classe: m.char.classe,
      ovr: m.char.ovr,
      linha: m.linha,
      pv: pvMax,
      pvMax,
      ataque: s.ataque,
      defesa: s.defesa,
      velocidade: s.velocidade,
      acoes: 0,
    };
  });
}

const alive = (f: Fighter) => f.pv > 0;
const hpRatio = (f: Fighter) => f.pv / f.pvMax;

function lowestRatio(list: Fighter[]): Fighter | undefined {
  return list.reduce<Fighter | undefined>((best, f) => (!best || hpRatio(f) < hpRatio(best) ? f : best), undefined);
}

/**
 * Luta que avança uma rodada por vez. A postura de cada time pode mudar entre rodadas
 * (`stances[lado] = ...`) e vale a partir da próxima rodada gerada.
 */
export interface LiveBattle {
  readonly stances: [Stance, Stance];
  readonly inicial: Fighter[];
  readonly done: boolean;
  /** Joga a próxima rodada e devolve os eventos dela (vazio se a luta já acabou). */
  step(): BattleEvent[];
  result(): BattleResult;
}

export function simulateBattle(a: TeamInput, b: TeamInput, seed: number): BattleResult {
  const battle = createBattle(a, b, seed);
  while (!battle.done) battle.step();
  return battle.result();
}

export function createBattle(a: TeamInput, b: TeamInput, seed: number): LiveBattle {
  const rng: Rng = mulberry32(seed);
  const fighters = [...buildFighters(a, 0), ...buildFighters(b, 1)];
  const inicial = fighters.map((f) => ({ ...f }));
  const stances: [Stance, Stance] = [a.postura, b.postura];
  const eventos: BattleEvent[] = [];
  let rodada = 0;
  /** Multiplicador de dano da fadiga na rodada atual (1 antes de começar). */
  const fatigue = () => (rodada >= RULES.fatigueFrom ? 1 + (rodada - RULES.fatigueFrom + 1) * RULES.fatigueStep : 1);

  const teamOf = (side: 0 | 1) => fighters.filter((f) => f.team === side && alive(f));
  const enemiesOf = (f: Fighter) => teamOf(f.team === 0 ? 1 : 0);

  /** O aliado protegido pela Guarda: o de menor % de PV (fora o próprio Tanque), se houver Tanque vivo. */
  function guarded(side: 0 | 1): Fighter | undefined {
    const team = teamOf(side);
    if (!team.some((f) => f.classe === 'tanque')) return undefined;
    return lowestRatio(team.filter((f) => f.classe !== 'tanque'));
  }

  /** Quanto o OVR pesa numa habilidade: 1 no OVR 80. */
  const peso = (ovr: number, exp: number) => (ovr / OVR_BASE) ** exp;

  /** Fração do dano que a Guarda tira, pelo melhor Tanque vivo do time. */
  function guardCut(side: 0 | 1): number {
    const ovr = Math.max(...teamOf(side).filter((f) => f.classe === 'tanque').map((f) => f.ovr));
    return RULES.guardReduction * peso(ovr, RULES.guardExp);
  }

  function damage(attacker: Fighter, target: Fighter, mult: number) {
    const raw = Math.max(1, attacker.ataque * RULES.damageAtkMult - target.defesa * RULES.damageDefMult + d6(rng));
    const vantagem = ADVANTAGE[attacker.classe] === target.classe;
    const guarda = guarded(target.team)?.uid === target.uid;
    const errou = rng() < RULES.missChance;
    const critico = !errou && rng() < RULES.critChance;
    let total = raw * mult;
    if (vantagem) total *= RULES.advantageMult;
    if (guarda) total *= 1 - guardCut(target.team);
    total *= RULES.stance[stances[attacker.team]].dealt;
    total *= RULES.stance[stances[target.team]].taken;
    total *= fatigue();
    if (critico) total *= RULES.critMult;
    if (errou) return { dano: 0, vantagem, guarda, errou, critico };
    return { dano: Math.max(1, Math.round(total)), vantagem, guarda, errou, critico };
  }

  function hit(target: Fighter, dano: number) {
    target.pv = Math.max(0, target.pv - dano);
    if (target.pv === 0) eventos.push({ tipo: 'ko', alvo: target.uid });
  }

  function defaultTarget(attacker: Fighter): Fighter | undefined {
    const enemies = enemiesOf(attacker);
    const front = enemies.filter((f) => f.linha === 'frente');
    const pool = front.length ? front : enemies;
    return pool.length ? pick(rng, pool) : undefined;
  }

  function act(f: Fighter) {
    f.acoes++;
    const enemies = enemiesOf(f);
    if (!enemies.length) return;

    if (f.classe === 'curandeiro') {
      const hurt = lowestRatio(teamOf(f.team));
      if (hurt && hpRatio(hurt) < RULES.healThreshold) {
        const valor = Math.min(hurt.pvMax - hurt.pv, Math.round((RULES.healBase * peso(f.ovr, RULES.healExp) + d6(rng)) * (fatigue() > 1 ? RULES.fatigueHeal : 1)));
        hurt.pv += valor;
        eventos.push({ tipo: 'cura', ator: f.uid, alvo: hurt.uid, valor });
        return;
      }
    }

    if (f.classe === 'mago') {
      const mult = Math.min(RULES.blastMax, RULES.blastTotal / enemies.length);
      const alvos = enemies.map((t) => ({ t, ...damage(f, t, mult) }));
      eventos.push({
        tipo: 'explosao',
        ator: f.uid,
        alvos: alvos.map(({ t, dano, vantagem, guarda, errou, critico }) => ({ alvo: t.uid, dano, vantagem, guarda, errou, critico })),
      });
      alvos.forEach(({ t, dano }) => hit(t, dano));
      return;
    }

    const target = f.classe === 'assassino' ? enemies.reduce((lo, t) => (t.pv < lo.pv ? t : lo)) : defaultTarget(f);
    if (!target) return;
    const golpeForte = f.classe === 'guerreiro' && f.acoes % RULES.heavyEvery === 0;
    const mult = golpeForte ? RULES.heavyMult : f.classe === 'assassino' ? RULES.furtiveMult : 1;
    const { dano, vantagem, guarda, errou, critico } = damage(f, target, mult);
    eventos.push({ tipo: 'ataque', ator: f.uid, alvo: target.uid, dano, golpeForte, vantagem, guarda, errou, critico });
    if (dano > 0) hit(target, dano);
  }

  let vencedor: 0 | 1 | null = null;
  let done = false;

  function step(): BattleEvent[] {
    if (done) return [];
    const start = eventos.length;
    rodada++;
    eventos.push({ tipo: 'rodada', n: rodada, fadiga: fatigue() });
    const order = fighters
      .filter(alive)
      .map((f) => ({ f, tie: rng() }))
      .sort((x, y) => y.f.velocidade - x.f.velocidade || x.tie - y.tie)
      .map((x) => x.f);
    for (const f of order) {
      if (!alive(f)) continue;
      act(f);
      if (!teamOf(0).length || !teamOf(1).length) break;
    }
    const v0 = teamOf(0).length;
    const v1 = teamOf(1).length;
    if (!v0 || !v1 || rodada >= RULES.maxRounds) {
      vencedor = !v0 || !v1 ? (v0 ? 0 : v1 ? 1 : null) : null;
      done = true;
      eventos.push({ tipo: 'fim', vencedor });
    }
    return eventos.slice(start);
  }

  const sumHp = (side: 0 | 1) => teamOf(side).reduce((s, f) => s + f.pv, 0);
  return {
    stances,
    inicial,
    get done() {
      return done;
    },
    step,
    result: () => ({
      vencedor,
      rodadas: rodada,
      vivos: [teamOf(0).length, teamOf(1).length],
      pvRestante: [sumHp(0), sumHp(1)],
      inicial,
      eventos: [...eventos],
    }),
  };
}

/** Posição padrão: Tanque e Guerreiro na frente; se não houver nenhum, o de mais PV vai para a frente. */
export function defaultLines(chars: Character[]): TeamMember[] {
  const membros: TeamMember[] = chars.map((char) => ({
    char,
    linha: char.classe === 'tanque' || char.classe === 'guerreiro' ? 'frente' : 'tras',
  }));
  if (!membros.some((m) => m.linha === 'frente') && membros.length) {
    const hp = (m: TeamMember) => CLASSES[m.char.classe].vida * m.char.ovr;
    const sturdiest = membros.reduce((best, m) => (hp(m) > hp(best) ? m : best));
    sturdiest.linha = 'frente';
  }
  return membros;
}

export function className(id: ClassId): string {
  return CLASSES[id].nome;
}
