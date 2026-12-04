// Pool de personagens. Classe e OVR ainda não foram definidos pelo time:
// enquanto isso, são sorteados com semente fixa (o resultado é sempre o mesmo).
// Para fixar um personagem, preencha OVERRIDES.

import { CLASS_IDS, TIER_RANGE, type ClassId, type Tier } from './classes';
import { hashSeed, mulberry32, randInt, shuffle } from './rng';

export interface Character {
  id: string;
  nome: string;
  classe: ClassId;
  ovr: number;
}

export const NAMES: string[] = [
  'Badcalloto', 'Juan sem açúcar', 'Destruidor de Carolinas', 'Judeu Ditador', 'Moto', 'Levanto', 'Caio',
  'Henrique', 'Wendel', 'Juan', 'Lucas', 'Caique', 'Germano', 'Adilson', 'Adilson Z', 'João', 'João Corintiano',
  'João Red Dead', 'Batman', 'Edu', 'Fabio', 'Caique Roacutan', 'Destruidor de Develop', 'Caio Neymarzete',
  'Caique Palmeirense', 'Germano Tarado', 'Lucas Racista', 'Malavazi', 'Malavazi mutado discord', 'Dark Fabio',
  'Adilson Mestre Pokemon', 'Juan Tiriça', 'Queijadinha do Pirolla', 'Ai que susto', 'Engenheira',
  'Magro Front ou Back?', 'Henrique Rebaixado', 'Magro Costela Quebrada', 'Fabio Debaixo do Ônibus', 'IBM',
  'Negão', 'Dark Adilson', 'Adilson Tomando Cerveja', 'Guerreiro VR', 'Joao Obeso', 'Adilson Na Globo',
  'Apple João', 'Teams Barbearia', 'Dal Bello Gorosei', 'Japonês do pau grande', 'PH Legendários',
  'Fresh Woman 3', 'Yuiti no Fresh Woman', 'Germana Gostosa', 'VAR pinto', 'Enfermeira Joyce', 'Caio Traficante',
  'Jojo João', 'GerQuico', 'Germagro', 'Caique Cracudo', 'Fabio Banguela', 'Lucas Obeso', 'Juan ???',
  'Fabio Moisés', 'Lucas morto', 'Eu comi sua mãe', 'Germano Cafetão', 'Germano Orebas', 'Fabio Sleep',
  'Edu banguela', 'Ventilador de Mesa do Edu', 'Fapeixe', 'Carlos HAHAHA', 'Caique Curintia', 'Juan Petista',
  'Pedrão Absolute Cinema',
];

/** Classe e OVR definidos à mão. Ex.: 'Batman': { classe: 'assassino', ovr: 93 } */
export const OVERRIDES: Record<string, Partial<Pick<Character, 'classe' | 'ovr'>>> = {};

const POOL_SEED = hashSeed('t-fight-pool-v1');

function slug(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'personagem';
}

/** Monta o pool: classes distribuídas por igual; em cada classe ~60% comuns, ~30% raros, ~10% lendários. */
export function buildPool(names: readonly string[] = NAMES): Character[] {
  const rng = mulberry32(POOL_SEED);
  const order = shuffle(rng, names);
  const byClass = new Map<ClassId, string[]>(CLASS_IDS.map((c) => [c, []]));
  order.forEach((nome, i) => byClass.get(CLASS_IDS[i % CLASS_IDS.length])!.push(nome));

  const pool: Character[] = [];
  const usedIds = new Set<string>();
  for (const classe of CLASS_IDS) {
    const list = byClass.get(classe)!;
    list.forEach((nome, i) => {
      const share = i / list.length;
      const tier: Tier = share < 0.1 ? 'lendario' : share < 0.4 ? 'raro' : 'comum';
      const [min, max] = TIER_RANGE[tier];
      let id = slug(nome);
      while (usedIds.has(id)) id += '-2';
      usedIds.add(id);
      const o = OVERRIDES[nome] ?? {};
      pool.push({ id, nome, classe: o.classe ?? classe, ovr: o.ovr ?? randInt(rng, min, max) });
    });
  }
  return pool.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export const POOL: Character[] = buildPool();

export function findCharacter(id: string, pool: readonly Character[] = POOL): Character {
  const c = pool.find((p) => p.id === id);
  if (!c) throw new Error(`Personagem desconhecido: ${id}`);
  return c;
}
