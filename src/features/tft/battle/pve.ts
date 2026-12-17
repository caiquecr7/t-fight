// Sistema de Eventos de Estágio (a cada 3 lutas = X-4) e Encontros PvE do T-Fight TFT:
// - Estágio 1-4: Horda de 3 Monstros (2 Lacaios rápidos + 1 Golem Colossal tanque com dano em área)
// - Estágio 2-4: Minigame CONTEXTO
// - Estágio 3-4: BOSS DRAGÃO 3D VOADOR (cuspindo bolas de fogo + Bafo Infernal em área)
// - Estágio 4-4+: alterna Contexto (estágios pares) e Dragão Ancião (estágios ímpares 5-4, 7-4...)

import type { Character } from '../../../core/characters';
import { hashSeed, mulberry32 } from '../../../core/rng';
import type { BaseSkillId } from './baseSkills';
import { rollComboItemDrop, rollItemDrop, type ItemId } from './items';
import type { PlacedPiece } from './types';

export type StageEventKind = 'monsters' | 'contexto' | 'dragon' | 'lava' | 'hydra';

/**
 * Ciclo completo de eventos no fim de cada Estágio (X-4, após 3 batalhas PvP):
 * 1-4: 🐺 3 Monstros PvE
 * 2-4: 🧠 Minigame CONTEXTO
 * 3-4: 🐉 Boss Dragão 3D Voador
 * 4-4: 🔥 Minigame 3D "O Chão é Lava" (WASD + ESPAÇO + Ressurreição!)
 * 5-4: 🐍 MEGA BOSS: Hidra Abissal de 3 Cabeças (Fogo + Gelo + Raio)
 * 6-4+: repete [contexto, dragon, lava, hydra] escalonando força!
 */
export function stageEventFor(stage: number): StageEventKind {
  if (stage <= 1) return 'monsters';
  if (stage === 2) return 'contexto';
  if (stage === 3) return 'dragon';
  if (stage === 4) return 'lava';
  if (stage === 5) return 'hydra';
  const cycle: readonly StageEventKind[] = ['contexto', 'dragon', 'lava', 'hydra'];
  return cycle[(stage - 6) % cycle.length];
}

export type PveMonsterRole = 'minion' | 'golem' | 'dragon' | 'hydra';

export function pveRoleOf(charId: string): PveMonsterRole | null {
  if (charId.startsWith('pve-lacaio')) return 'minion';
  if (charId.startsWith('pve-golem')) return 'golem';
  if (charId.startsWith('pve-dragao')) return 'dragon';
  if (charId.startsWith('pve-hidra')) return 'hydra';
  return null;
}

export function isPveCharId(charId: string): boolean {
  return charId.startsWith('pve-');
}

export interface PveStatOverride {
  maxHp: number;
  atk: number;
  def: number;
  range: number;
  attackInterval: number;
  maxMana: number;
  startMana: number;
  stunResist: number;
  skillId: BaseSkillId;
}

/**
 * Atributos balanceados para os monstros PvE (independentes da fórmula de heróis):
 * - Estágio 1-4: 2 Lacaios (820 HP cada) + 1 Golem AoE (2.150 HP) -> total 3.790 HP.
 * - Estágio 3-4: Dragão Infernal (13.500 HP, 185 ATK, Bafo de Fogo em cone + queimadura).
 * - Estágio 5-4+: Dragão Ancião escalonado.
 */
export function pveStatsFor(charId: string): PveStatOverride | null {
  if (charId.startsWith('pve-lacaio')) {
    return {
      maxHp: 820,
      atk: 58,
      def: 18,
      range: 1,
      attackInterval: 1.05,
      maxMana: 95,
      startMana: 15,
      stunResist: 0.15,
      skillId: 'hb-gue-golpe',
    };
  }
  if (charId.startsWith('pve-golem')) {
    return {
      maxHp: 2150,
      atk: 78,
      def: 38,
      range: 1,
      attackInterval: 1.38,
      maxMana: 90,
      startMana: 25,
      stunResist: 0.4,
      skillId: 'hb-pve-golem-slam',
    };
  }
  if (charId.startsWith('pve-dragao')) {
    const match = /-s(\d+)$/.exec(charId);
    const stage = match ? Math.max(3, Number(match[1])) : 3;
    const elder = stage >= 5 ? 1 + (stage - 3) * 0.35 : 1;
    const atkScale = stage >= 5 ? 1 + (stage - 3) * 0.18 : 1;
    return {
      maxHp: Math.round(13_500 * elder),
      atk: Math.round(185 * atkScale),
      def: Math.round(52 * (stage >= 5 ? 1.2 : 1)),
      range: 6,
      attackInterval: 1.15,
      maxMana: 85,
      startMana: 25,
      stunResist: 0.65,
      skillId: 'hb-pve-dragon-breath',
    };
  }
  if (charId.startsWith('pve-hidra')) {
    const match = /-s(\d+)$/.exec(charId);
    const stage = match ? Math.max(5, Number(match[1])) : 5;
    const scale = stage > 5 ? 1 + (stage - 5) * 0.25 : 1;
    return {
      maxHp: Math.round(26_000 * scale),
      atk: Math.round(245 * (stage > 5 ? 1 + (stage - 5) * 0.14 : 1)),
      def: Math.round(68 * (stage > 5 ? 1.15 : 1)),
      range: 6,
      attackInterval: 0.92,
      maxMana: 80,
      startMana: 25,
      stunResist: 0.75,
      skillId: 'hb-pve-hydra-triad',
    };
  }
  return null;
}

export interface PveEncounterInfo {
  kind: 'monsters' | 'dragon' | 'hydra';
  stage: number;
  title: string;
  subtitle: string;
  enemyName: string;
  pieces: PlacedPiece[];
  rewardPreview: string;
}

/** Constrói o tabuleiro inimigo (lado de cima, linhas 0..2) do encontro PvE do estágio. */
export function buildPveEncounter(kind: 'monsters' | 'dragon' | 'hydra', stage: number): PveEncounterInfo {
  if (kind === 'monsters') {
    const lacaioA: Character = { id: 'pve-lacaio-a', nome: 'Lacaio Sombrio', classe: 'guerreiro', ovr: 68 };
    const lacaioB: Character = { id: 'pve-lacaio-b', nome: 'Lacaio Sombrio', classe: 'guerreiro', ovr: 68 };
    const golem: Character = { id: 'pve-golem', nome: 'Golem Colossal', classe: 'tanque', ovr: 84 };
    return {
      kind: 'monsters',
      stage,
      title: `🐺 HORDA DE MONSTROS · ESTÁGIO ${stage}-4`,
      subtitle: '2 Lacaios rápidos + 1 Golem Tanque com dano em área! Vença para saquear o baú (sem perder HP se cair).',
      enemyName: 'Horda de Monstros',
      rewardPreview: '🎁 Vitória: 2 Itens Base + 🪙 6g',
      pieces: [
        { uid: `pve-s${stage}-m1`, char: lacaioA, stars: 0, hex: { col: 1, row: 1 } },
        { uid: `pve-s${stage}-golem`, char: golem, stars: 2, hex: { col: 3, row: 1 } },
        { uid: `pve-s${stage}-m2`, char: lacaioB, stars: 0, hex: { col: 5, row: 1 } },
      ],
    };
  }

  if (kind === 'hydra') {
    const isPrimordial = stage >= 9;
    const hidra: Character = {
      id: `pve-hidra-s${stage}`,
      nome: isPrimordial ? 'Hidra Primordial' : 'Hidra Abissal',
      classe: 'mago',
      ovr: 94,
    };
    return {
      kind: 'hydra',
      stage,
      title: `🐍 MEGA BOSS: ${hidra.nome.toUpperCase()} · ESTÁGIO ${stage}-4`,
      subtitle: '3 Cabeças Elementais (🔥 Fogo · ❄️ Gelo · ⚡ Raio)! O corpo muda de cor a cada elemento e solta Fúria Trielemental!',
      enemyName: hidra.nome,
      rewardPreview: '👑 Vitória: 2 Combinados + Duplicador x2 + 🪙 12g (+8g p/ mais rápido!)',
      pieces: [{ uid: `pve-s${stage}-hydra`, char: hidra, stars: 3, hex: { col: 3, row: 0 } }],
    };
  }

  const isElder = stage >= 5;
  const dragao: Character = {
    id: `pve-dragao-s${stage}`,
    nome: isElder ? 'Dragão Ancião' : 'Dragão Infernal',
    classe: 'mago',
    ovr: 94,
  };
  return {
    kind: 'dragon',
    stage,
    title: isElder ? `🐉 BOSS: DRAGÃO ANCIÃO · ESTÁGIO ${stage}-4` : `🐉 BOSS: DRAGÃO INFERNAL · ESTÁGIO ${stage}-4`,
    subtitle: 'Espalhe o time! Ele voa, cospe bolas de fogo e solta um Bafo Infernal gigante em área. Sem dano no seu HP se perder.',
    enemyName: dragao.nome,
    rewardPreview: isElder
      ? '🏆 Vitória: Combinado + Duplicador x2 + 🪙 10g'
      : '🏆 Vitória: Combinado + Consumível + 🪙 8g (+5g p/ mais rápido!)',
    pieces: [{ uid: `pve-s${stage}-dragon`, char: dragao, stars: 3, hex: { col: 3, row: 0 } }],
  };
}

export interface PveReward {
  gold: number;
  items: ItemId[];
  fastestBonus?: boolean;
  label: string;
}

/**
 * Recompensa estilo TFT do LoL (zero dano de HP ao perder!):
 * - Monstros (1-4): Vitória = 2 itens base + 6g | Parcial (>=1 morto) = 1 item base + 2g | 0 mortos = 2g
 * - Dragão (3-4+): Vitória = 1 combinado + 1 consumível + 8g (10g Ancião) | >=50% dano = 1 item base + 4g | <50% = 3g
 */
export function rollPveReward(opts: {
  kind: 'monsters' | 'dragon' | 'hydra';
  stage: number;
  won: boolean;
  enemiesKilled: number;
  bossHpLostFrac: number;
  fastestSlayer?: boolean;
  seedKey: string;
}): PveReward {
  const rng = mulberry32(hashSeed(`pve-rew:${opts.seedKey}:${opts.stage}:${opts.kind}`));

  if (opts.kind === 'monsters') {
    if (opts.won) {
      return {
        gold: 6,
        items: [rollItemDrop(rng), rollItemDrop(rng)],
        label: 'Baú da Horda completo!',
      };
    }
    if (opts.enemiesKilled >= 1) {
      return {
        gold: 2,
        items: [rollItemDrop(rng)],
        label: `Saque parcial (${opts.enemiesKilled}/3 monstros abatidos)`,
      };
    }
    return { gold: 2, items: [], label: 'A Horda segurou firme — consolo +2g' };
  }

  if (opts.kind === 'hydra') {
    if (opts.won) {
      const bonus = opts.fastestSlayer ? 8 : 0;
      return {
        gold: 12 + bonus,
        items: [rollComboItemDrop(rng), rollComboItemDrop(rng), 'duplicador_duplo'],
        fastestBonus: Boolean(opts.fastestSlayer),
        label: opts.fastestSlayer ? '⚡ CAÇADOR DE HIDRA MAIS RÁPIDO (+8g)!' : 'Tesouro Lendário da Hidra conquistado!',
      };
    }
    if (opts.bossHpLostFrac >= 0.5) {
      return {
        gold: 6,
        items: [rollComboItemDrop(rng)],
        label: `Coração da Hidra (${Math.round(opts.bossHpLostFrac * 100)}% de vida tirada)`,
      };
    }
    return { gold: 4, items: [], label: 'A Hidra sobreviveu — consolo +4g' };
  }

  // Dragão
  const isElder = opts.stage >= 5;
  if (opts.won) {
    const utilPool: ItemId[] = isElder
      ? ['duplicador_duplo']
      : ['duplicador', 'duplicador_duplo', 'removedor', 'reforjador'];
    const util = utilPool[Math.floor(rng() * utilPool.length) % utilPool.length];
    const baseGold = isElder ? 10 : 8;
    const bonus = opts.fastestSlayer ? 5 : 0;
    return {
      gold: baseGold + bonus,
      items: [rollComboItemDrop(rng), util],
      fastestBonus: Boolean(opts.fastestSlayer),
      label: opts.fastestSlayer ? '⚡ MATADOR MAIS RÁPIDO DA SALA (+5g)!' : 'Tesouro do Dragão conquistado!',
    };
  }
  if (opts.bossHpLostFrac >= 0.5) {
    return {
      gold: 4,
      items: [rollItemDrop(rng)],
      label: `Escama do Dragão (${Math.round(opts.bossHpLostFrac * 100)}% de vida tirada)`,
    };
  }
  return { gold: 3, items: [], label: 'O Dragão sobreviveu — consolo +3g' };
}
