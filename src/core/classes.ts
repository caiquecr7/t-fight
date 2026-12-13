// Classes, níveis e cálculo de atributos a partir do Overall (OVR).

export type ClassId = 'tanque' | 'guerreiro' | 'assassino' | 'mago' | 'curandeiro';
export type Tier = 'tirica' | 'comum' | 'raro' | 'lendario';

export interface ClassDef {
  id: ClassId;
  nome: string;
  vida: number;
  ataque: number;
  defesa: number;
  velocidade: number;
  habilidade: string;
  descricao: string;
  /** Explicação curta, para quem nunca jogou (dica ao passar o mouse). */
  resumo: string;
}

// Base de cada classe (soma 20), válida para OVR 80.
export const CLASSES: Record<ClassId, ClassDef> = {
  tanque: { id: 'tanque', nome: 'Tanque', vida: 8, ataque: 4, defesa: 6, velocidade: 2, habilidade: 'Guarda', descricao: 'Mais OVR, mais proteção: enquanto vivo, o aliado mais ferido leva menos dano (40% no OVR 80)', resumo: 'Muita vida e defesa. Segura a frente e protege o aliado mais ferido.' },
  guerreiro: { id: 'guerreiro', nome: 'Guerreiro', vida: 6, ataque: 6, defesa: 5, velocidade: 3, habilidade: 'Golpe forte', descricao: 'A cada 3ª ação, causa dano x1,8', resumo: 'Equilibrado: bate e aguenta. A cada 3 ações solta um golpe forte.' },
  assassino: { id: 'assassino', nome: 'Assassino', vida: 4, ataque: 7, defesa: 2, velocidade: 7, habilidade: 'Furtivo', descricao: 'Ataca qualquer linha, sempre o inimigo com menos PV, com 85% do dano', resumo: 'Rápido e frágil. Pula a linha da frente e caça o inimigo com menos vida.' },
  mago: { id: 'mago', nome: 'Mago', vida: 4, ataque: 8, defesa: 2, velocidade: 6, habilidade: 'Explosão', descricao: 'Atinge todos os inimigos: 140% do dano dividido entre eles, no máximo 60% em cada', resumo: 'Dano em área: acerta todos os inimigos de uma vez, mas cai fácil.' },
  curandeiro: { id: 'curandeiro', nome: 'Curandeiro', vida: 6, ataque: 3, defesa: 5, velocidade: 6, habilidade: 'Cura', descricao: 'Mais OVR, mais cura: cura o aliado mais ferido abaixo de 70% do PV; senão, ataca', resumo: 'Suporte: cura o aliado mais ferido. Quando ninguém precisa, ataca.' },
};

export const CLASS_IDS: ClassId[] = ['tanque', 'guerreiro', 'assassino', 'mago', 'curandeiro'];

// Entre o melhor de um nível e o pior do seguinte sobra um vão, para não haver um Raro colado num Comum.
export const TIER_RANGE: Record<Tier, [number, number]> = {
  tirica: [62, 67],
  comum: [72, 77],
  raro: [81, 86],
  lendario: [89, 94],
};

/** Do mais fraco para o mais forte. */
export const TIERS: Tier[] = ['tirica', 'comum', 'raro', 'lendario'];

/** Pirâmide: fatia que cada nível deveria ter no pool, no total e dentro de cada classe. Só orienta. */
export const PIRAMIDE: Record<Tier, number> = {
  tirica: 0.35,
  comum: 0.3,
  raro: 0.25,
  lendario: 0.1,
};

export const TIER_NAME: Record<Tier, string> = {
  tirica: 'Tiriça',
  comum: 'Comum',
  raro: 'Raro',
  lendario: 'Lendário',
};

export function tierOf(ovr: number): Tier {
  if (ovr >= TIER_RANGE.lendario[0]) return 'lendario';
  if (ovr >= TIER_RANGE.raro[0]) return 'raro';
  if (ovr >= TIER_RANGE.comum[0]) return 'comum';
  return 'tirica';
}

export const OVR_BASE = 80;

export interface Stats {
  vida: number;
  ataque: number;
  defesa: number;
  velocidade: number;
}

/** Atributos efetivos usados na batalha: base x (OVR / 80), sem arredondar. */
export function effectiveStats(classId: ClassId, ovr: number): Stats {
  const c = CLASSES[classId];
  const m = ovr / OVR_BASE;
  return { vida: c.vida * m, ataque: c.ataque * m, defesa: c.defesa * m, velocidade: c.velocidade * m };
}

/** Atributos de tela, de 0 a 100: base x 10 x (OVR / 80), arredondado. */
export function displayStats(classId: ClassId, ovr: number): Stats {
  const s = effectiveStats(classId, ovr);
  return {
    vida: Math.round(s.vida * 10),
    ataque: Math.round(s.ataque * 10),
    defesa: Math.round(s.defesa * 10),
    velocidade: Math.round(s.velocidade * 10),
  };
}
