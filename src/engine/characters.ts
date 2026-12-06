// Pool de personagens. Classe e OVR de cada um estão fixos em OVERRIDES (a raridade vem do OVR,
// ver TIER_RANGE em classes.ts). Quem ficar sem entrada em OVERRIDES é sorteado com semente fixa.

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
  'Fresh Woman 3', 'Yuiti no Fresh Woman', 'VAR pinto', 'Enfermeira Joyce', 'Caio Traficante',
  'Jojo João', 'GerQuico', 'Germagro', 'Caique Cracudo', 'Fabio Banguela', 'Lucas Obeso', 'Juan ???',
  'Fabio Moisés', 'Lucas morto', 'Eu comi sua mãe', 'Germano Cafetão', 'Germano Orebas', 'Fabio Sleep',
  'Edu banguela', 'Ventilador de Mesa do Edu', 'Fapeixe', 'Carlos HAHAHA', 'Caique Curintia', 'Juan Petista',
  'Pedrão Absolute Cinema',
  'Fabio Hospitalizado', 'Monitor em Chinês com Tela Verde', 'PETER Parker', 'Inha da Galera', 'Coldeneimes',
  'Julio', 'Peak', 'Carolina Doce de Leite', 'Corinthians', 'Markin', 'Zelda', 'GTA 6',
  'Germano Superchoque', 'Henrique Motoca', 'Henrique Pescas', 'Henrique Roger', 'Caio Filé de Frango', 'Adilson Toninho', 'Germano Kid', 'Caio Sono', 'Milla',
  'Adilson Xande', 'Vibrador de Açúcar do Juan',
  'Caio Luigi', 'Murilo Halloween',
  'Linkedisney',
  'ed', 'Murilo Sleep',
  'Toma Capgemini',
];

/** Classe e OVR definidos à mão (mesmos valores da planilha "Jogadores RPG"). */
export const OVERRIDES: Record<string, Partial<Pick<Character, 'classe' | 'ovr'>>> = {
  'Adilson': { classe: 'guerreiro', ovr: 73 },
  'Adilson Mestre Pokemon': { classe: 'guerreiro', ovr: 71 },
  'Adilson Na Globo': { classe: 'tanque', ovr: 85 },
  'Adilson Tomando Cerveja': { classe: 'mago', ovr: 87 },
  'Adilson Z': { classe: 'tanque', ovr: 88 },
  'Ai que susto': { classe: 'guerreiro', ovr: 63 },
  'Apple João': { classe: 'mago', ovr: 80 },
  'Badcalloto': { classe: 'tanque', ovr: 91 },
  'Batman': { classe: 'assassino', ovr: 74 },
  'Caio': { classe: 'curandeiro', ovr: 75 },
  'Caio Neymarzete': { classe: 'tanque', ovr: 84 },
  'Caio Traficante': { classe: 'curandeiro', ovr: 82 },
  'Caique': { classe: 'assassino', ovr: 78 },
  'Caique Cracudo': { classe: 'mago', ovr: 63 },
  'Caique Curintia': { classe: 'guerreiro', ovr: 80 },
  'Caique Palmeirense': { classe: 'curandeiro', ovr: 62 },
  'Caique Roacutan': { classe: 'guerreiro', ovr: 82 },
  'Carlos HAHAHA': { classe: 'guerreiro', ovr: 78 },
  'Dal Bello Gorosei': { classe: 'mago', ovr: 71 },
  'Dark Adilson': { classe: 'curandeiro', ovr: 85 },
  'Dark Fabio': { classe: 'assassino', ovr: 86 },
  'Destruidor de Carolinas': { classe: 'assassino', ovr: 86 },
  'Destruidor de Develop': { classe: 'guerreiro', ovr: 90 },
  'Edu': { classe: 'mago', ovr: 78 },
  'Edu banguela': { classe: 'mago', ovr: 68 },
  'Enfermeira Joyce': { classe: 'curandeiro', ovr: 84 },
  'Engenheira': { classe: 'curandeiro', ovr: 72 },
  'Eu comi sua mãe': { classe: 'mago', ovr: 82 },
  'Fabio': { classe: 'tanque', ovr: 79 },
  'Fabio Banguela': { classe: 'tanque', ovr: 66 },
  'Fabio Debaixo do Ônibus': { classe: 'tanque', ovr: 68 },
  'Fabio Moisés': { classe: 'tanque', ovr: 80 },
  'Fabio Sleep': { classe: 'tanque', ovr: 64 },
  'Fapeixe': { classe: 'guerreiro', ovr: 81 },
  'Fresh Woman 3': { classe: 'assassino', ovr: 77 },
  'Germagro': { classe: 'tanque', ovr: 60 },
  'Germano': { classe: 'mago', ovr: 78 },
  'Germano Cafetão': { classe: 'assassino', ovr: 69 },
  'Germano Orebas': { classe: 'assassino', ovr: 78 },
  'Germano Tarado': { classe: 'assassino', ovr: 80 },
  'GerQuico': { classe: 'assassino', ovr: 73 },
  'Guerreiro VR': { classe: 'guerreiro', ovr: 82 },
  'Henrique': { classe: 'mago', ovr: 76 },
  'Henrique Rebaixado': { classe: 'mago', ovr: 80 },
  'IBM': { classe: 'assassino', ovr: 69 },
  'Japonês do pau grande': { classe: 'assassino', ovr: 82 },
  'João': { classe: 'curandeiro', ovr: 71 },
  'João Corintiano': { classe: 'curandeiro', ovr: 84 },
  'Joao Obeso': { classe: 'curandeiro', ovr: 66 },
  'João Red Dead': { classe: 'curandeiro', ovr: 76 },
  'Jojo João': { classe: 'curandeiro', ovr: 71 },
  'Juan': { classe: 'assassino', ovr: 78 },
  'Juan ???': { classe: 'assassino', ovr: 75 },
  'Juan Petista': { classe: 'guerreiro', ovr: 71 },
  'Juan sem açúcar': { classe: 'guerreiro', ovr: 64 },
  'Juan Tiriça': { classe: 'guerreiro', ovr: 87 },
  'Judeu Ditador': { classe: 'mago', ovr: 81 },
  'Levanto': { classe: 'curandeiro', ovr: 81 },
  'Lucas': { classe: 'tanque', ovr: 79 },
  'Lucas morto': { classe: 'tanque', ovr: 68 },
  'Lucas Obeso': { classe: 'tanque', ovr: 69 },
  'Lucas Racista': { classe: 'tanque', ovr: 81 },
  'Magro Costela Quebrada': { classe: 'guerreiro', ovr: 64 },
  'Magro Front ou Back?': { classe: 'guerreiro', ovr: 81 },
  'Malavazi': { classe: 'mago', ovr: 75 },
  'Malavazi mutado discord': { classe: 'mago', ovr: 69 },
  'Moto': { classe: 'tanque', ovr: 89 },
  'Negão': { classe: 'curandeiro', ovr: 81 },
  'Pedrão Absolute Cinema': { classe: 'guerreiro', ovr: 72 },
  'PH Legendários': { classe: 'curandeiro', ovr: 69 },
  'Queijadinha do Pirolla': { classe: 'assassino', ovr: 90 },
  'Teams Barbearia': { classe: 'mago', ovr: 78 },
  'VAR pinto': { classe: 'assassino', ovr: 88 },
  'Ventilador de Mesa do Edu': { classe: 'curandeiro', ovr: 71 },
  'Wendel': { classe: 'guerreiro', ovr: 72 },
  'Yuiti no Fresh Woman': { classe: 'tanque', ovr: 83 },
  'Fabio Hospitalizado': { classe: 'tanque', ovr: 71 },
  'Monitor em Chinês com Tela Verde': { classe: 'tanque', ovr: 63 },
  'PETER Parker': { classe: 'assassino', ovr: 64 },
  'Inha da Galera': { classe: 'curandeiro', ovr: 64 },
  'Coldeneimes': { classe: 'mago', ovr: 82 },
  'Julio': { classe: 'guerreiro', ovr: 76 },
  'Peak': { classe: 'curandeiro', ovr: 88 },
  'Carolina Doce de Leite': { classe: 'assassino', ovr: 80 },
  'Corinthians': { classe: 'guerreiro', ovr: 93 },
  'Markin': { classe: 'guerreiro', ovr: 67 },
  'Zelda': { classe: 'mago', ovr: 68 },
  'GTA 6': { classe: 'mago', ovr: 91 },
  'Germano Superchoque': { classe: 'mago', ovr: 84 },
  'Henrique Motoca': { classe: 'assassino', ovr: 80 },
  'Henrique Pescas': { classe: 'assassino', ovr: 76 },
  'Henrique Roger': { classe: 'tanque', ovr: 79 },
  'Caio Filé de Frango': { classe: 'curandeiro', ovr: 80 },
  'Adilson Toninho': { classe: 'tanque', ovr: 74 },
  'Germano Kid': { classe: 'assassino', ovr: 73 },
  'Caio Sono': { classe: 'mago', ovr: 74 },
  'Milla': { classe: 'assassino', ovr: 74 },
  'Adilson Xande': { classe: 'guerreiro', ovr: 71 },
  'Vibrador de Açúcar do Juan': { classe: 'curandeiro', ovr: 65 },
  'Caio Luigi': { classe: 'curandeiro', ovr: 67 },
  'Murilo Halloween': { classe: 'assassino', ovr: 82 },
  'Linkedisney': { classe: 'tanque', ovr: 61 },
  'ed': { classe: 'guerreiro', ovr: 76 },
  'Murilo Sleep': { classe: 'mago', ovr: 61 },
  'Toma Capgemini': { classe: 'guerreiro', ovr: 88 },
};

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

  // Ids pela ordem da lista: acrescentar nomes não troca o id de quem já existe (nome repetido ganha "-2").
  const ids = new Map<string, string>();
  const usedIds = new Set<string>();
  for (const nome of names) {
    let id = slug(nome);
    while (usedIds.has(id)) id += '-2';
    usedIds.add(id);
    ids.set(nome, id);
  }

  const pool: Character[] = [];
  for (const classe of CLASS_IDS) {
    const list = byClass.get(classe)!;
    list.forEach((nome, i) => {
      const share = i / list.length;
      const tier: Tier = share < 0.1 ? 'lendario' : share < 0.4 ? 'raro' : 'comum';
      const [min, max] = TIER_RANGE[tier];
      const o = OVERRIDES[nome] ?? {};
      pool.push({ id: ids.get(nome)!, nome, classe: o.classe ?? classe, ovr: o.ovr ?? randInt(rng, min, max) });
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
