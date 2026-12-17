// Sistema de Itens do T-Fight TFT: 5 itens base (componentes) que se combinam em 9 itens combinados, 5 duplos (dois iguais) e no Arquitetosco (uso único).
// Itens são equipados nas cartas (máx. 3 por carta) e valem no combate; ficam com a carta no banco/campo.
// Tudo aqui é puro e determinístico (igual em todos os clientes online e no servidor).

import { hashSeed, mulberry32 } from '../../../core/rng';
import type { BaseSkillId } from './baseSkills';

export type BaseItemId = 'chinelo' | 'tijolo' | 'queijo' | 'pendrive' | 'chave';
export type ComboItemId =
  | 'queijadinha' | 'arquitetura' | 'engenharia' | 'linux' | 'kipa' | 'devorador'
  | 'peak' | 'firewall' | 'atestado'
  // Duplos: dois componentes IGUAIS (como no TFT do LoL)
  | 'chinelao' | 'muro' | 'churrasquinho' | 'hdexterno' | 'kitferramentas';
export type ConsumableItemId = 'duplicador' | 'duplicador_duplo' | 'removedor' | 'reforjador' | 'arquitetosco';
export type ItemId = BaseItemId | ComboItemId | ConsumableItemId;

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
  /** Redução do dano de habilidades recebido (fração). */
  spellResist?: number;
  /** Nenhum golpe de habilidade tira mais que esta fração do PV máximo (anti "insta kill"). */
  hitCap?: number;
  /** Bloqueia por inteiro a primeira habilidade que acertar a carta na luta. */
  spellShield?: number;
  /** Uma vez por luta, o golpe fatal deixa a carta com 1 de PV e imune por um instante. */
  cheatDeath?: number;
  /** Ganho de ataque e defesa a cada 4s de luta, até 5 vezes. */
  climbPct?: number;
}

export interface ItemDef {
  id: ItemId;
  nome: string;
  icone: string;
  kind: 'base' | 'combo' | 'consumable';
  /** Efeito em palavras (o que o item realmente faz). */
  desc: string;
  /** Combinados: resumo curtinho do efeito (aparece na receita do componente). */
  resumo?: string;
  /** Piada interna exibida em itálico. */
  piada: string;
  /** Cor de destaque da cartinha (CSS). */
  cor: string;
  /** Duplo: feito de dois componentes iguais (receita [x, x]). */
  duplo?: boolean;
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

  peak: {
    id: 'peak', nome: 'Peak', icone: '🏔️', kind: 'combo', cor: '#7dd3fc',
    recipe: ['chinelo', 'tijolo'],
    desc: 'Corda de segurança: nenhum golpe de skill tira mais de 35% do PV máximo. Escalando: a cada 4s de luta ganha +7% de ataque e defesa (até 5 vezes). +15% de PV.',
    resumo: 'Anti insta-kill e fica mais forte com o tempo',
    piada: 'Só cai quem solta a corda.',
    mods: { hpPct: 0.15, hitCap: 0.35, climbPct: 0.07 },
  },
  firewall: {
    id: 'firewall', nome: 'Firewall da TI', icone: '🛡️', kind: 'combo', cor: '#fb923c',
    recipe: ['tijolo', 'pendrive'],
    desc: 'Bloqueia a primeira skill que acertar e reduz em 35% o dano de skills. +20% de defesa.',
    resumo: 'Counter de skill',
    piada: 'Bloqueia até o que você precisava abrir.',
    mods: { defPct: 0.2, spellResist: 0.35, spellShield: 1 },
  },
  atestado: {
    id: 'atestado', nome: 'Atestado Médico', icone: '🩺', kind: 'combo', cor: '#a7f3d0',
    recipe: ['chinelo', 'pendrive'],
    desc: 'Uma vez por luta, sobrevive ao golpe fatal com 1 de PV e fica imune por 1,5s. +18% de ataque e +10 de mana inicial.',
    resumo: 'Sobrevive uma vez à morte',
    piada: 'Hoje não vou poder morrer.',
    mods: { atkPct: 0.18, mana: 10, cheatDeath: 1 },
  },

  // ---- Duplos (dois componentes iguais) ----
  chinelao: {
    id: 'chinelao', nome: 'Chinelão da Vovó', icone: '👡', kind: 'combo', duplo: true, cor: '#f97316',
    recipe: ['chinelo', 'chinelo'], skill: 'hb-gue-golpe',
    desc: '+30% de ataque, +20% de chance de crítico e críticos causam +30% de dano. Skill: Golpe Devastador.',
    resumo: 'Canhão de vidro: +ataque e crítico forte',
    piada: 'Se a vovó pegou o chinelão, ninguém escapa.',
    mods: { atkPct: 0.3, critChance: 0.2, critMult: 0.3 },
  },
  muro: {
    id: 'muro', nome: 'Muro de Arrimo', icone: '🏰', kind: 'combo', duplo: true, cor: '#ef4444',
    recipe: ['tijolo', 'tijolo'], skill: 'hb-tan-bastiao',
    desc: '+45% de defesa, +15% de PV, escudo inicial de 18% do PV e devolve 15% do dano recebido. Skill: Bastião.',
    resumo: 'Fortaleza: +DEF, escudo e espinhos',
    piada: 'Tijolo em dobro: a obra de 2019 finalmente andou.',
    mods: { defPct: 0.45, hpPct: 0.15, shieldPct: 0.18, thorns: 0.15 },
  },
  churrasquinho: {
    id: 'churrasquinho', nome: 'Espetinho de Queijo', icone: '🍢', kind: 'combo', duplo: true, cor: '#eab308',
    recipe: ['queijo', 'queijo'], skill: 'hb-cur-onda',
    desc: '+30% de PV, +30% de cura recebida e dada e regenera 1% do PV por segundo. Skill: Onda Curativa.',
    resumo: 'Sustain: +PV, +cura e regen',
    piada: 'Na brasa da praia, ninguém passa fome.',
    mods: { hpPct: 0.3, healPct: 0.3, regenPct: 0.01 },
  },
  hdexterno: {
    id: 'hdexterno', nome: 'HD Externo 1TB', icone: '🗄️', kind: 'combo', duplo: true, cor: '#3b82f6',
    recipe: ['pendrive', 'pendrive'], skill: 'hb-mago-esfera',
    desc: '+30 de mana inicial e +45% de poder mágico. Skill: Esfera Arcana.',
    resumo: 'Mago: skill vem rápido e bate forte',
    piada: 'Guarda o TCC, a monografia e 800 GB de filme.',
    mods: { mana: 30, spellPct: 0.45 },
  },
  kitferramentas: {
    id: 'kitferramentas', nome: 'Kit de Ferramentas', icone: '🧰', kind: 'combo', duplo: true, cor: '#a8a29e',
    recipe: ['chave', 'chave'], skill: 'hb-gue-giro',
    desc: '+32% de vel. de ataque, +12% de ataque e +8% de roubo de vida. Skill: Corte Giratório.',
    resumo: 'Bate muito rápido e se cura batendo',
    piada: 'Tem chave pra tudo, menos a que você precisa.',
    mods: { aspdPct: 0.32, atkPct: 0.12, lifesteal: 0.08 },
  },

  arquitetosco: {
    id: 'arquitetosco', nome: 'Arquitetosco', icone: '📐', kind: 'consumable', cor: '#f43f5e',
    recipe: ['queijo', 'chave'],
    desc: 'Uso único: arraste em cima de outro item da sua bolsa para transformá-lo em um item aleatório (componente ou combinado).',
    piada: 'Mudou o projeto de novo. Os devs que lutem.',
    mods: {},
  },

  // ---- Consumíveis (arraste sobre uma carta para ativar o efeito — não ocupam espaço de item!) ----
  duplicador: {
    id: 'duplicador', nome: 'Duplicador Simples', icone: '🧬', kind: 'consumable', cor: '#38bdf8',
    desc: 'Arraste em uma carta (campo ou banco) para criar 1 cópia 0★ dela no banco. Precisa de 1 espaço livre ou fusão imediata.',
    piada: 'Um clonezinho honesto pra salvar aquela 2 estrelas.',
    mods: {},
  },
  duplicador_duplo: {
    id: 'duplicador_duplo', nome: 'Duplicador Duplo', icone: '🧬', kind: 'consumable', duplo: true, cor: '#f59e0b',
    desc: 'Arraste em uma carta (campo ou banco) para criar 2 cópias 0★ dela no banco. Precisa de 2 espaços livres ou fusão imediata.',
    piada: 'Clonagem em dobro aprovada pelo conselho do T-Fight.',
    mods: {},
  },
  removedor: {
    id: 'removedor', nome: 'Removedor Magnético', icone: '🧲', kind: 'consumable', cor: '#a78bfa',
    desc: 'Arraste em uma carta equipada para devolver todos os itens dela para a Forja sem vender o boneco.',
    piada: 'Tira o chinelo da mão dele sem precisar demitir o amigo.',
    mods: {},
  },
  reforjador: {
    id: 'reforjador', nome: 'Reforjador', icone: '🎲', kind: 'consumable', cor: '#fb7185',
    desc: 'Arraste em uma carta equipada para trocar todos os itens dela por outros aleatórios do mesmo nível.',
    piada: 'Saiu Tijolo no mago? Rola o dado e reza.',
    mods: {},
  },
};

export const BASE_ITEM_IDS: BaseItemId[] = ['chinelo', 'tijolo', 'queijo', 'pendrive', 'chave'];
export const COMBO_ITEM_IDS: ComboItemId[] = ['queijadinha', 'arquitetura', 'engenharia', 'linux', 'kipa', 'devorador', 'peak', 'firewall', 'atestado', 'chinelao', 'muro', 'churrasquinho', 'hdexterno', 'kitferramentas'];
export const CONSUMABLE_ITEM_IDS: ConsumableItemId[] = ['duplicador', 'duplicador_duplo', 'removedor', 'reforjador', 'arquitetosco'];
/** Tudo que se faz juntando dois componentes. */
export const CRAFTABLE_ITEM_IDS: ItemId[] = [...COMBO_ITEM_IDS, 'arquitetosco'];

export function isConsumableItem(id: ItemId): id is ConsumableItemId {
  return ITEMS[id]?.kind === 'consumable';
}

export function isItemId(v: unknown): v is ItemId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, v);
}

/** Resultado da combinação de dois componentes (null se a dupla não forma nada). */
export function combineItems(a: ItemId, b: ItemId): ItemId | null {
  for (const id of CRAFTABLE_ITEM_IDS) {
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
  if (ITEMS[item].kind === 'consumable') return null;
  if (ITEMS[item].kind === 'base') {
    for (let i = 0; i < current.length; i++) {
      const combo = ITEMS[current[i]].kind === 'base' ? combineItems(current[i], item) : null;
      // O Arquitetosco só se forma na bolsa: na carta os dois componentes continuam separados
      if (combo && ITEMS[combo].kind !== 'consumable') {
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

/** Item combinado sorteado (uniforme) para prêmios avançados de minigame. */
export function rollComboItemDrop(rng: () => number): ComboItemId {
  return COMBO_ITEM_IDS[Math.floor(rng() * COMBO_ITEM_IDS.length) % COMBO_ITEM_IDS.length];
}

/** Reforja todos os itens equipados em outros aleatórios do mesmo nível (base→base, combinado→combinado). */
export function reforgeEquippedItems(current: readonly ItemId[], rng: () => number): ItemId[] {
  return current.map((id) => {
    const pool = ITEMS[id]?.kind === 'base' ? BASE_ITEM_IDS : COMBO_ITEM_IDS;
    const alts = pool.filter((cand) => cand !== id);
    const list = alts.length > 0 ? alts : pool;
    return list[Math.floor(rng() * list.length) % list.length];
  });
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
    spellResist: 0, hitCap: 0, spellShield: 0, cheatDeath: 0, climbPct: 0,
  };
  for (const id of items ?? []) {
    const def = ITEMS[id];
    if (!def) continue;
    for (const k of Object.keys(def.mods) as Array<keyof ItemMods>) {
      // hitCap não soma: vale o teto mais protetor
      if (k === 'hitCap') out.hitCap = out.hitCap ? Math.min(out.hitCap, def.mods.hitCap!) : def.mods.hitCap!;
      else out[k] += def.mods[k] ?? 0;
    }
  }
  out.stunResist = Math.min(0.8, out.stunResist);
  out.spellResist = Math.min(0.6, out.spellResist);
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


/** O Arquitetosco solto sobre este par vai transformar um item? (um deles é ele, o outro é equipável) */
export function willTransform(a: ItemId, b: ItemId): boolean {
  const other = a === 'arquitetosco' ? b : b === 'arquitetosco' ? a : null;
  return other !== null && ITEMS[other].kind !== 'consumable';
}

/**
 * Soltar um item sobre outro na bolsa: com o Arquitetosco, o outro vira um item aleatório
 * (componente ou combinado, nunca o mesmo); sem ele, vale a receita. null = nada acontece.
 */
export function mergeInBag(a: ItemId, b: ItemId, rng: () => number): ItemId | null {
  if (!willTransform(a, b)) return combineItems(a, b);
  const original = a === 'arquitetosco' ? b : a;
  const pool = [...BASE_ITEM_IDS, ...COMBO_ITEM_IDS].filter((id) => id !== original);
  return pool[Math.floor(rng() * pool.length) % pool.length];
}
