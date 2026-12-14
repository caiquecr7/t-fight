// Sistema de Itens do T-Fight TFT: 5 itens base (componentes) que se combinam em 6 itens combinados.
// Itens são equipados nas cartas (máx. 3 por carta) e valem no combate; ficam com a carta no banco/campo.
// Tudo aqui é puro e determinístico (igual em todos os clientes online e no servidor).

import { hashSeed, mulberry32 } from '../../../core/rng';
import type { BaseSkillId } from './baseSkills';

export type BaseItemId = 'chinelo' | 'tijolo' | 'queijo' | 'pendrive' | 'chave';
export type ComboItemId = 'queijadinha' | 'arquitetura' | 'engenharia' | 'linux' | 'kipa' | 'devorador';
export type ItemId = BaseItemId | ComboItemId;

/** Máximo de itens equipados por carta (um item combinado ocupa 1 espaço, como no TFT do LoL). */
export const ITEM_MAX_PER_PIECE = 3;
/** Máximo de itens soltos guardados no inventário (prateleira lateral). */
export const ITEM_INVENTORY_MAX = 10;

/** Bônus numéricos de um item (frações: 0.12 = +12%). Tudo opcional. */
export interface ItemMods {
  atkPct?: number;
  defPct?: number;
  hpPct?: number;
  aspdPct?: number;
  /** Mana inicial extra (pontos). */
  mana?: number;
  critChance?: number;
  critMult?: number;
  /** Bônus aditivo no poder mágico e na cura. */
  spellPct?: number;
  healPct?: number;
  /** Escudo inicial como fração do PV máximo. */
  shieldPct?: number;
  /** Roubo de vida permanente (fração do dano causado). */
  lifesteal?: number;
  /** Espinhos permanentes (fração do dano recebido devolvida). */
  thorns?: number;
  /** Regeneração permanente (fração do PV máximo por segundo). */
  regenPct?: number;
  /** Redução da duração de atordoamentos recebidos (0–1). */
  stunResist?: number;
}

export interface ItemDef {
  id: ItemId;
  nome: string;
  icone: string;
  kind: 'base' | 'combo';
  /** Efeito em palavras (o que o item realmente faz). */
  desc: string;
  /** Combinados: resumo curtinho do efeito (aparece na receita do componente). */
  resumo?: string;
  /** Piada interna exibida em itálico. */
  piada: string;
  /** Cor de destaque da cartinha (CSS). */
  cor: string;
  /** Combinados: os dois componentes. */
  recipe?: readonly [BaseItemId, BaseItemId];
  /** Combinados: troca a Habilidade Base da carta (vale de 0★ a 2★; ★★★ usa o Super Poder). */
  skill?: BaseSkillId;
  mods: ItemMods;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  // ---- Componentes ----
  chinelo: {
    id: 'chinelo', nome: 'Chinelo de Mãe', icone: '🩴', kind: 'base', cor: '#f59e0b',
    desc: '+12% de ataque.', piada: 'Nunca erra o alvo, nem dobrando a esquina.',
    mods: { atkPct: 0.12 },
  },
  tijolo: {
    id: 'tijolo', nome: 'Tijolo de Obra', icone: '🧱', kind: 'base', cor: '#f87171',
    desc: '+20% de defesa e +5% de PV.', piada: 'Sobrou da reforma de 2019 que nunca terminou.',
    mods: { defPct: 0.2, hpPct: 0.05 },
  },
  queijo: {
    id: 'queijo', nome: 'Queijo Coalho', icone: '🧀', kind: 'base', cor: '#fde047',
    desc: '+12% de PV.', piada: 'Direto da praia, ainda quentinho.',
    mods: { hpPct: 0.12 },
  },
  pendrive: {
    id: 'pendrive', nome: 'Pen Drive 2GB', icone: '💾', kind: 'base', cor: '#38bdf8',
    desc: '+15 de mana inicial e +10% de poder mágico.', piada: 'Tem 4 vírus e o TCC de 2014.',
    mods: { mana: 15, spellPct: 0.1 },
  },
  chave: {
    id: 'chave', nome: 'Chave de Fenda', icone: '🔧', kind: 'base', cor: '#94a3b8',
    desc: '+12% de velocidade de ataque.', piada: 'Serve pra tudo, menos pra parafuso.',
    mods: { aspdPct: 0.12 },
  },

  // ---- Combinados ----
  queijadinha: {
    id: 'queijadinha', nome: 'Queijadinha Forte', icone: '🥮', kind: 'combo', cor: '#facc15',
    recipe: ['queijo', 'tijolo'], skill: 'hb-tan-guarda',
    desc: '+25% de PV e defesa, escudo inicial de 12% do PV e regenera 0,8% do PV por segundo. Skill: Guarda Fraterna.',
    resumo: 'Tanque: +PV, +DEF, escudo e regen',
    piada: 'Parece doce, mas tem um tijolo dentro.',
    mods: { hpPct: 0.25, defPct: 0.25, shieldPct: 0.12, regenPct: 0.008 },
  },
  arquitetura: {
    id: 'arquitetura', nome: 'Arquitetura Quebrada', icone: '🏚️', kind: 'combo', cor: '#fb923c',
    recipe: ['tijolo', 'chave'], skill: 'hb-gue-quebra',
    desc: '+22% de defesa, +22% de vel. de ataque e +10% de ataque. Skill: Quebra-Escudo.',
    resumo: 'Bate rápido e quebra escudos',
    piada: 'Nada fica em pé: nem a parede, nem o escudo do inimigo.',
    mods: { defPct: 0.22, aspdPct: 0.22, atkPct: 0.1 },
  },
  engenharia: {
    id: 'engenharia', nome: 'Engenharia Reversa', icone: '⚙️', kind: 'combo', cor: '#22d3ee',
    recipe: ['chave', 'pendrive'], skill: 'hb-tan-represalia',
    desc: '+20% de vel. de ataque, +20 de mana inicial e devolve 25% do dano recebido. Skill: Represália.',
    resumo: 'Devolve 25% do dano e enche mana',
    piada: 'Desmontou o inimigo pra entender, e agora devolve o golpe.',
    mods: { aspdPct: 0.2, mana: 20, thorns: 0.25 },
  },
  linux: {
    id: 'linux', nome: 'Linux', icone: '🐧', kind: 'combo', cor: '#4ade80',
    recipe: ['pendrive', 'queijo'], skill: 'hb-mago-raio',
    desc: '+35 de mana inicial, +30% de poder mágico e cura, regenera 0,6% do PV/s e sofre 50% menos atordoamento. Skill: Raio Encadeado.',
    resumo: 'Mago: muita mana, +poder, cura e raio',
    piada: 'Nunca trava. Só o dono sabe como funciona.',
    mods: { mana: 35, spellPct: 0.3, healPct: 0.3, regenPct: 0.006, stunResist: 0.5 },
  },
  kipa: {
    id: 'kipa', nome: 'Kipa da Nike', icone: '👟', kind: 'combo', cor: '#f472b6',
    recipe: ['chinelo', 'chave'], skill: 'hb-ass-passo',
    desc: '+18% de ataque, +28% de vel. de ataque e +12% de chance de crítico. Skill: Passo das Sombras.',
    resumo: 'Assassino: +ataque, +velocidade, +crítico',
    piada: 'Original importada do Paraguai, mas corre igual.',
    mods: { atkPct: 0.18, aspdPct: 0.28, critChance: 0.12 },
  },
  devorador: {
    id: 'devorador', nome: 'Devorador de Carolinas', icone: '🍩', kind: 'combo', cor: '#c084fc',
    recipe: ['chinelo', 'queijo'], skill: 'hb-gue-sangria',
    desc: '+22% de ataque, +15% de PV e rouba 18% do dano causado como vida. Skill: Corte Sangrento.',
    resumo: 'Rouba vida ao bater, +ataque, +PV',
    piada: 'Quanto mais bate, mais engorda. Ninguém sabe o que ele faz com as carolinas.',
    mods: { atkPct: 0.22, hpPct: 0.15, lifesteal: 0.18 },
  },
};

export const BASE_ITEM_IDS: BaseItemId[] = ['chinelo', 'tijolo', 'queijo', 'pendrive', 'chave'];
export const COMBO_ITEM_IDS: ComboItemId[] = ['queijadinha', 'arquitetura', 'engenharia', 'linux', 'kipa', 'devorador'];

export function isItemId(v: unknown): v is ItemId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, v);
}

/** Resultado da combinação de dois componentes (null se a dupla não forma nada). */
export function combineItems(a: ItemId, b: ItemId): ComboItemId | null {
  for (const id of COMBO_ITEM_IDS) {
    const r = ITEMS[id].recipe;
    if (!r) continue;
    if ((r[0] === a && r[1] === b) || (r[0] === b && r[1] === a)) return id;
  }
  return null;
}

/**
 * Equipa um item numa lista de itens da carta. Se for um componente que forma um combinado com outro
 * componente já equipado, os dois viram o combinado no mesmo espaço (como no TFT do LoL).
 * Retorna null quando não há espaço.
 */
export function equipItem(current: readonly ItemId[], item: ItemId): { items: ItemId[]; result: ItemId; combined: boolean } | null {
  if (ITEMS[item].kind === 'base') {
    for (let i = 0; i < current.length; i++) {
      const combo = ITEMS[current[i]].kind === 'base' ? combineItems(current[i], item) : null;
      if (combo) {
        const next = current.slice();
        next[i] = combo;
        return { items: next, result: combo, combined: true };
      }
    }
  }
  if (current.length >= ITEM_MAX_PER_PIECE) return null;
  return { items: [...current, item], result: item, combined: false };
}

/** Item de componente sorteado (uniforme) para os drops de rodada. */
export function rollItemDrop(rng: () => number): BaseItemId {
  return BASE_ITEM_IDS[Math.floor(rng() * BASE_ITEM_IDS.length) % BASE_ITEM_IDS.length];
}

/** Quantos componentes caem no começo desta rodada: rodadas 2, 3, 4 e depois uma a cada 2 rodadas (6, 8, 10…). */
export function itemDropsForRound(round: number): number {
  if (round < 2) return 0;
  return round <= 4 || round % 2 === 0 ? 1 : 0;
}

/** Sorteia os drops da rodada de forma determinística (mesma semente = mesmos itens). */
export function rollRoundItemDrops(seedKey: string, round: number): BaseItemId[] {
  const n = itemDropsForRound(round);
  const rng = mulberry32(hashSeed(`tft-item:${seedKey}:${round}`));
  return Array.from({ length: n }, () => rollItemDrop(rng));
}

/** Soma os bônus de todos os itens da lista. */
export function sumItemMods(items: ReadonlyArray<ItemId> | undefined): Required<ItemMods> {
  const out: Required<ItemMods> = {
    atkPct: 0, defPct: 0, hpPct: 0, aspdPct: 0, mana: 0, critChance: 0, critMult: 0,
    spellPct: 0, healPct: 0, shieldPct: 0, lifesteal: 0, thorns: 0, regenPct: 0, stunResist: 0,
  };
  for (const id of items ?? []) {
    const def = ITEMS[id];
    if (!def) continue;
    for (const k of Object.keys(def.mods) as Array<keyof ItemMods>) out[k] += def.mods[k] ?? 0;
  }
  out.stunResist = Math.min(0.8, out.stunResist);
  return out;
}

/** Habilidade Base trocada por um item combinado (o primeiro equipado que tiver skill). */
export function itemSkillOverride(items: ReadonlyArray<ItemId> | undefined): BaseSkillId | null {
  for (const id of items ?? []) {
    const s = ITEMS[id]?.skill;
    if (s) return s;
  }
  return null;
}

/** Filtra uma lista vinda da rede: só ids válidos, até o limite por carta. */
export function sanitizeItems(v: unknown): ItemId[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isItemId).slice(0, ITEM_MAX_PER_PIECE);
}
