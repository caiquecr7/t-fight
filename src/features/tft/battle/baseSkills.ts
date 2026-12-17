// Habilidades Base (0★–2★) do T-Fight TFT: cada classe tem um pool de 10 skills com papéis e visuais distintos.
// A skill de cada carta é sorteada de forma determinística pelo id da carta (sem salvar nada,
// igual em todos os clientes online). Cartas listadas em BASE_SKILL_OVERRIDES usam a skill própria.
// O ★★★ continua usando os Super Poderes (powers.ts / ultimates.ts).

import { POOL, type Character } from '../../../core/characters';
import type { ClassId } from '../../../core/classes';
import { hashSeed } from '../../../core/rng';
import { hexDistance, hexKey, hexNeighbors, hexToWorld, type HexCoord } from './hex';
import { addShield, applyBurn, applyDamage, applyHeal, applyPoison, applyStun, occupiedSet, type CombatUnit, type TftBattleState } from './types';

export type BaseSkillId =
  // Mago (10)
  | 'hb-mago-esfera'
  | 'hb-mago-gelo'
  | 'hb-mago-raio'
  | 'hb-mago-fogo'
  | 'hb-mago-rubro'
  | 'hb-mago-veneno'
  | 'hb-mago-misseis'
  | 'hb-mago-passo'
  | 'hb-mago-feixe'
  | 'hb-mago-vortice'
  // Guerreiro (10)
  | 'hb-gue-golpe'
  | 'hb-gue-giro'
  | 'hb-gue-grito'
  | 'hb-gue-quebra'
  | 'hb-gue-investida'
  | 'hb-gue-sangria'
  | 'hb-gue-soco'
  | 'hb-gue-machado'
  | 'hb-gue-espada'
  | 'hb-gue-fissura'
  // Tanque (10)
  | 'hb-tan-bastiao'
  | 'hb-tan-provocar'
  | 'hb-tan-abalo'
  | 'hb-tan-guarda'
  | 'hb-tan-cabecada'
  | 'hb-tan-represalia'
  | 'hb-tan-escudada'
  | 'hb-tan-martelo'
  | 'hb-tan-corrente'
  | 'hb-tan-muralha'
  // Assassino (10)
  | 'hb-ass-execucao'
  | 'hb-ass-lamina'
  | 'hb-ass-fumaca'
  | 'hb-ass-dardo'
  | 'hb-ass-danca'
  | 'hb-ass-passo'
  | 'hb-ass-mortal'
  | 'hb-ass-adaga'
  | 'hb-ass-kunais'
  | 'hb-ass-corte-x'
  // Curandeiro (10)
  | 'hb-cur-luz'
  | 'hb-cur-onda'
  | 'hb-cur-veu'
  | 'hb-cur-raio'
  | 'hb-cur-grilhao'
  | 'hb-cur-passo'
  | 'hb-cur-chuva'
  | 'hb-cur-prece'
  | 'hb-cur-santuario'
  | 'hb-cur-pilar'
  // PvE Bosses (Golem, Dragão & Hidra 3 Cabeças)
  | 'hb-pve-golem-slam'
  | 'hb-pve-dragon-breath'
  | 'hb-pve-hydra-triad';

export const SKILL_ROLE_ICON: Record<SkillRole, string> = {
  alvo: '🎯',
  area: '💥',
  controle: '❄️',
  buff: '🛡️',
  mobilidade: '💨',
  sustain: '💚',
};

export type SkillRole = 'alvo' | 'area' | 'controle' | 'buff' | 'mobilidade' | 'sustain';

export interface BaseSkillDef {
  id: BaseSkillId;
  classe: ClassId;
  nome: string;
  papel: SkillRole;
  desc: string;
}

const S = (id: BaseSkillId, classe: ClassId, nome: string, papel: SkillRole, desc: string): BaseSkillDef => ({ id, classe, nome, papel, desc });

export const BASE_SKILLS: Record<BaseSkillId, BaseSkillDef> = {
  'hb-mago-esfera': S('hb-mago-esfera', 'mago', 'Esfera Arcana', 'area', 'Esfera que explode em área: 195% do ataque mágico no alvo e 133% nos vizinhos.'),
  'hb-mago-gelo': S('hb-mago-gelo', 'mago', 'Lança de Gelo', 'controle', '230% do ataque mágico em um alvo e o deixa lento por 3s.'),
  'hb-mago-raio': S('hb-mago-raio', 'mago', 'Raio Encadeado', 'alvo', 'Raio que salta por 3 inimigos: 130%, 110% e 90% do ataque mágico.'),
  'hb-mago-fogo': S('hb-mago-fogo', 'mago', 'Bola de Fogo', 'alvo', 'Bola de fogo que explode ao contato: 120% do ataque mágico no alvo e 60% nos vizinhos, e queima por 4s (50% e 30% do ataque por segundo; −30% de cura).'),
  'hb-mago-veneno': S('hb-mago-veneno', 'mago', 'Planta Venenosa', 'controle', 'Uma planta brota no alvo: 80% do ataque mágico e veneno por 5s (50% do ataque por segundo; 30% nos vizinhos).'),
  'hb-mago-rubro': S('hb-mago-rubro', 'mago', 'Relâmpago Rubro', 'alvo', 'Raios vermelhos caem nos 3 inimigos mais feridos: 125% do ataque mágico em cada.'),
  'hb-mago-misseis': S('hb-mago-misseis', 'mago', 'Mísseis Arcanos', 'alvo', 'Dispara 4 mísseis em inimigos aleatórios: 85% do ataque mágico cada.'),
  'hb-mago-passo': S('hb-mago-passo', 'mago', 'Passo Etéreo', 'mobilidade', 'Teleporta para longe dos inimigos e dispara 170% do ataque mágico (+15 de mana).'),
  'hb-mago-feixe': S('hb-mago-feixe', 'mago', 'Feixe Prismático', 'area', 'Dispara um laser arcano atravessando até 3 inimigos em linha: 165% do ataque mágico em cada.'),
  'hb-mago-vortice': S('hb-mago-vortice', 'mago', 'Vórtice Gravitacional', 'controle', 'Abre um buraco negro no alvo: puxa inimigos próximos ao centro, causa 135% do ataque mágico e lentidão por 2,5s.'),

  'hb-gue-golpe': S('hb-gue-golpe', 'guerreiro', 'Golpe Devastador', 'alvo', 'Golpe dourado de 225% do ataque no alvo, com mais chance de crítico.'),
  'hb-gue-giro': S('hb-gue-giro', 'guerreiro', 'Corte Giratório', 'area', 'Gira a lâmina: 135% do ataque em todos os inimigos adjacentes.'),
  'hb-gue-grito': S('hb-gue-grito', 'guerreiro', 'Grito de Guerra', 'buff', 'Aliados a até 2 casas ganham +35% de velocidade de ataque por 4s e ele golpeia o alvo.'),
  'hb-gue-quebra': S('hb-gue-quebra', 'guerreiro', 'Quebra-Escudo', 'controle', '170% do ataque, destrói 60% do escudo do alvo e o atordoa por 1s.'),
  'hb-gue-investida': S('hb-gue-investida', 'guerreiro', 'Investida', 'mobilidade', 'Salta no inimigo de maior ataque e o golpeia com 200% do ataque.'),
  'hb-gue-soco': S('hb-gue-soco', 'guerreiro', 'Soco Titânico', 'controle', 'Soco brutal: 240% do ataque e 0,6s de atordoamento no alvo, e 80% nos vizinhos.'),
  'hb-gue-machado': S('hb-gue-machado', 'guerreiro', 'Machado Bumerangue', 'alvo', 'Arremessa o machado: 160% do ataque no alvo e 110% no inimigo mais próximo dele na volta.'),
  'hb-gue-sangria': S('hb-gue-sangria', 'guerreiro', 'Corte Sangrento', 'alvo', '150% do ataque e sangramento por 4s (55% do ataque por segundo).'),
  'hb-gue-espada': S('hb-gue-espada', 'guerreiro', 'Espada Celestial', 'alvo', 'Crava uma espada gigante do céu no inimigo mais ferido: 235% do ataque (crítico garantido se abaixo de 40% PV) e 90% nos vizinhos.'),
  'hb-gue-fissura': S('hb-gue-fissura', 'guerreiro', 'Fissura Vulcânica', 'area', 'Rasga o chão com lava até o alvo (até 3 inimigos): 150% do ataque e queimadura por 3s (40% do ataque/s).'),

  'hb-tan-bastiao': S('hb-tan-bastiao', 'tanque', 'Bastião', 'buff', 'Escudo de 30% do PV máx. e onda de choque (125% do ataque) nos adjacentes.'),
  'hb-tan-provocar': S('hb-tan-provocar', 'tanque', 'Provocação', 'controle', 'Inimigos a até 2 casas passam a mirar nele (80% do ataque) e ganha escudo de 18% do PV.'),
  'hb-tan-abalo': S('hb-tan-abalo', 'tanque', 'Abalo Sísmico', 'area', '100% do ataque e 0,9s de atordoamento nos adjacentes; inimigos a 2 casas ficam lentos.'),
  'hb-tan-guarda': S('hb-tan-guarda', 'tanque', 'Guarda Fraterna', 'buff', 'Escudo (20% do PV dele, 12% nos aliados) e 20% de espinhos por 4s para quem está a até 2 casas.'),
  'hb-tan-cabecada': S('hb-tan-cabecada', 'tanque', 'Cabeçada', 'mobilidade', 'Investe no inimigo de maior ataque: 180% do ataque e 1s de atordoamento.'),
  'hb-tan-escudada': S('hb-tan-escudada', 'tanque', 'Escudo Arremessado', 'controle', 'Arremessa o escudo: 130% do ataque e 0,6s de atordoamento no alvo, 100% no próximo, e ganha escudo de 12% do PV.'),
  'hb-tan-martelo': S('hb-tan-martelo', 'tanque', 'Martelo do Trovão', 'area', 'Martelada com raio: 200% do ataque e 0,8s de atordoamento no alvo, 70% nos vizinhos.'),
  'hb-tan-represalia': S('hb-tan-represalia', 'tanque', 'Represália', 'alvo', 'Ganha 45% de espinhos por 4s e golpeia o alvo com 160% do ataque.'),
  'hb-tan-corrente': S('hb-tan-corrente', 'tanque', 'Correntes do Titã', 'controle', 'Lança correntes no inimigo mais distante, puxa-o para perto, causa 140% do ataque, 0,9s de atordoamento e ganha escudo de 15% do PV.'),
  'hb-tan-muralha': S('hb-tan-muralha', 'tanque', 'Muralha Rúnica', 'buff', 'Ergue uma barreira: ganha 26% de escudo, protege aliados adjacentes (12%) e deixa inimigos adjacentes lentos por 3s (90% do ataque).'),

  'hb-ass-execucao': S('hb-ass-execucao', 'assassino', 'Execução Sombria', 'mobilidade', 'Salta no inimigo mais ferido com crítico garantido de 155% do ataque.'),
  'hb-ass-lamina': S('hb-ass-lamina', 'assassino', 'Lâmina Dupla', 'alvo', 'Dois golpes de 115% do ataque no alvo, cada um pode dar crítico.'),
  'hb-ass-fumaca': S('hb-ass-fumaca', 'assassino', 'Bomba de Fumaça', 'controle', '90% do ataque e lentidão por 3s nos adjacentes; ganha +40% de velocidade por 3s.'),
  'hb-ass-dardo': S('hb-ass-dardo', 'assassino', 'Flecha Envenenada', 'alvo', 'Saca o arco e atira uma flecha em arco alto: 125% do ataque e veneno por 4s (80% do ataque por segundo).'),
  'hb-ass-danca': S('hb-ass-danca', 'assassino', 'Dança das Lâminas', 'area', '140% do ataque em todos os inimigos adjacentes.'),
  'hb-ass-mortal': S('hb-ass-mortal', 'assassino', 'Mortal Letal', 'mobilidade', 'Salta com um mortal sobre o inimigo mais distante e crava a faca: 190% do ataque, crítico muito provável.'),
  'hb-ass-adaga': S('hb-ass-adaga', 'assassino', 'Adaga Bumerangue', 'alvo', 'Arremessa a adaga: 140% do ataque no alvo e 100% no inimigo mais próximo dele na volta.'),
  'hb-ass-passo': S('hb-ass-passo', 'assassino', 'Clone de Sombra', 'controle', 'Um clone ataca o inimigo de maior ataque à distância: 150% do ataque (crítico mais provável) e atordoa por 1s.'),
  'hb-ass-kunais': S('hb-ass-kunais', 'assassino', 'Chuva de Kunais', 'area', 'Dispara um leque rápido de 5 kunais energizadas em inimigos próximos: 78% do ataque cada.'),
  'hb-ass-corte-x': S('hb-ass-corte-x', 'assassino', 'Corte em X', 'alvo', 'Rasgo cruzado de 195% do ataque (+25% crítico), sangramento por 3s (50% ATK/s) e cura 30% do dano causado.'),

  'hb-cur-luz': S('hb-cur-luz', 'curandeiro', 'Luz Sagrada', 'sustain', 'Cura muito o aliado mais ferido e concede escudo.'),
  'hb-cur-onda': S('hb-cur-onda', 'curandeiro', 'Onda Curativa', 'sustain', 'Cura os aliados a até 2 casas com metade da cura base.'),
  'hb-cur-veu': S('hb-cur-veu', 'curandeiro', 'Véu Protetor', 'buff', 'Escudo forte e uma cura leve nos 2 aliados mais feridos.'),
  'hb-cur-raio': S('hb-cur-raio', 'curandeiro', 'Raio Sagrado', 'alvo', '260% do ataque mágico no inimigo e cura 40% da cura base no aliado mais ferido.'),
  'hb-cur-grilhao': S('hb-cur-grilhao', 'curandeiro', 'Grilhões de Luz', 'controle', '70% do ataque mágico em área, atordoa o alvo por 1s e deixa os vizinhos lentos por 3s.'),
  'hb-cur-chuva': S('hb-cur-chuva', 'curandeiro', 'Chuva Curativa', 'sustain', 'Chuva de luz: aliados a até 3 casas regeneram vida por 4s.'),
  'hb-cur-prece': S('hb-cur-prece', 'curandeiro', 'Prece Purificadora', 'buff', 'Remove veneno, queimadura e atordoamento dos aliados a até 2 casas, cura um pouco e dá escudo.'),
  'hb-cur-passo': S('hb-cur-passo', 'curandeiro', 'Passo de Luz', 'mobilidade', 'Teleporta para longe dos inimigos e cura o aliado mais ferido (90% da cura base).'),
  'hb-cur-santuario': S('hb-cur-santuario', 'curandeiro', 'Santuário Sagrado', 'sustain', 'Consagra um selo mágico sob o aliado mais ferido: cura todos a até 1 casa dele e regenera vida por 3s.'),
  'hb-cur-pilar': S('hb-cur-pilar', 'curandeiro', 'Pilar Solar', 'area', 'Pilar de luz do céu no alvo: 185% do ataque mágico (95% nos vizinhos) e cura o aliado mais próximo.'),
  'hb-pve-golem-slam': S('hb-pve-golem-slam', 'tanque', 'Tremor Colossal', 'area', 'Golpeia o chão causando 155% do ataque em área (2 casas), atordoando adjacentes e ganhando escudo de 12% do PV.'),
  'hb-pve-dragon-breath': S('hb-pve-dragon-breath', 'mago', 'Bafo Infernal', 'area', 'Cospe um cone gigante de fogo: 195% do ataque mágico em área (2 casas do alvo) e queimadura intensa por 4s.'),
  'hb-pve-hydra-triad': S('hb-pve-hydra-triad', 'mago', 'Fúria Trielemental', 'area', 'As 3 cabeças atacam juntas: Fogo + queimadura na frente, Nevasca + congelamento no centro e Raios na retaguarda!'),
};

/** Pool de skills de cada classe (a ordem é parte da regra determinística: não reordene). */
/** Pose de corpo do boneco durante a conjuração (o chibiAnimator trata cada uma). Sem entrada = pose padrão da classe. */
export type SkillAnim =
  | 'soco'
  | 'mortal'
  | 'arremesso'
  | 'giro'
  | 'investida'
  | 'invocar'
  | 'arco'
  | 'feixe'
  | 'corte-x'
  | 'grito'
  | 'barreira'
  | 'bencao'
  | 'puxao';

/** Pose e duração da conjuração por skill (padrão: pose da classe, 0,72s). */
const SKILL_POSE: Partial<Record<BaseSkillId, { anim: SkillAnim; dur?: number }>> = {
  // Mago
  'hb-mago-raio': { anim: 'feixe', dur: 0.78 },
  'hb-mago-rubro': { anim: 'bencao', dur: 0.78 },
  'hb-mago-veneno': { anim: 'invocar', dur: 0.8 },
  'hb-mago-misseis': { anim: 'arremesso', dur: 0.74 },
  'hb-mago-feixe': { anim: 'feixe', dur: 0.88 },
  'hb-mago-vortice': { anim: 'puxao', dur: 0.84 },
  // Guerreiro
  'hb-gue-golpe': { anim: 'corte-x', dur: 0.72 },
  'hb-gue-giro': { anim: 'giro', dur: 0.7 },
  'hb-gue-grito': { anim: 'grito', dur: 0.78 },
  'hb-gue-investida': { anim: 'investida', dur: 0.5 },
  'hb-gue-sangria': { anim: 'corte-x', dur: 0.72 },
  'hb-gue-soco': { anim: 'soco', dur: 0.8 },
  'hb-gue-machado': { anim: 'arremesso', dur: 0.8 },
  'hb-gue-espada': { anim: 'bencao', dur: 0.86 },
  'hb-gue-fissura': { anim: 'invocar', dur: 0.82 },
  // Tanque
  'hb-tan-bastiao': { anim: 'barreira', dur: 0.76 },
  'hb-tan-provocar': { anim: 'grito', dur: 0.76 },
  'hb-tan-guarda': { anim: 'barreira', dur: 0.76 },
  'hb-tan-cabecada': { anim: 'investida', dur: 0.5 },
  'hb-tan-represalia': { anim: 'grito', dur: 0.74 },
  'hb-tan-escudada': { anim: 'arremesso', dur: 0.8 },
  'hb-tan-corrente': { anim: 'puxao', dur: 0.84 },
  'hb-tan-muralha': { anim: 'barreira', dur: 0.84 },
  // Assassino
  'hb-ass-execucao': { anim: 'mortal', dur: 0.55 },
  'hb-ass-lamina': { anim: 'corte-x', dur: 0.66 },
  'hb-ass-fumaca': { anim: 'invocar', dur: 0.72 },
  'hb-ass-dardo': { anim: 'arco', dur: 1.0 },
  'hb-ass-danca': { anim: 'giro', dur: 0.7 },
  'hb-ass-mortal': { anim: 'mortal', dur: 0.55 },
  'hb-ass-adaga': { anim: 'arremesso', dur: 0.7 },
  'hb-ass-kunais': { anim: 'arremesso', dur: 0.74 },
  'hb-ass-corte-x': { anim: 'corte-x', dur: 0.72 },
  // Curandeiro
  'hb-cur-onda': { anim: 'bencao', dur: 0.76 },
  'hb-cur-veu': { anim: 'barreira', dur: 0.76 },
  'hb-cur-raio': { anim: 'feixe', dur: 0.78 },
  'hb-cur-grilhao': { anim: 'puxao', dur: 0.78 },
  'hb-cur-chuva': { anim: 'bencao', dur: 0.82 },
  'hb-cur-prece': { anim: 'bencao', dur: 0.82 },
  'hb-cur-santuario': { anim: 'invocar', dur: 0.82 },
  'hb-cur-pilar': { anim: 'feixe', dur: 0.84 },
  'hb-pve-golem-slam': { anim: 'soco', dur: 0.9 },
  'hb-pve-dragon-breath': { anim: 'feixe', dur: 1.15 },
  'hb-pve-hydra-triad': { anim: 'feixe', dur: 1.35 },
};

export const skillAnimOf = (id: BaseSkillId): SkillAnim | undefined => SKILL_POSE[id]?.anim;

export const BASE_SKILLS_BY_CLASS: Record<ClassId, BaseSkillId[]> = {
  mago: ['hb-mago-esfera', 'hb-mago-gelo', 'hb-mago-raio', 'hb-mago-rubro', 'hb-mago-fogo', 'hb-mago-veneno', 'hb-mago-misseis', 'hb-mago-passo', 'hb-mago-feixe', 'hb-mago-vortice'],
  guerreiro: ['hb-gue-golpe', 'hb-gue-giro', 'hb-gue-grito', 'hb-gue-quebra', 'hb-gue-investida', 'hb-gue-sangria', 'hb-gue-soco', 'hb-gue-machado', 'hb-gue-espada', 'hb-gue-fissura'],
  tanque: ['hb-tan-bastiao', 'hb-tan-provocar', 'hb-tan-abalo', 'hb-tan-guarda', 'hb-tan-cabecada', 'hb-tan-represalia', 'hb-tan-escudada', 'hb-tan-martelo', 'hb-tan-corrente', 'hb-tan-muralha'],
  assassino: ['hb-ass-execucao', 'hb-ass-lamina', 'hb-ass-fumaca', 'hb-ass-dardo', 'hb-ass-danca', 'hb-ass-passo', 'hb-ass-mortal', 'hb-ass-adaga', 'hb-ass-kunais', 'hb-ass-corte-x'],
  curandeiro: ['hb-cur-luz', 'hb-cur-onda', 'hb-cur-veu', 'hb-cur-raio', 'hb-cur-grilhao', 'hb-cur-passo', 'hb-cur-chuva', 'hb-cur-prece', 'hb-cur-santuario', 'hb-cur-pilar'],
};

/** Cartas com skill própria (id da carta → skill). Vazio por enquanto: quem estiver aqui não sorteia do pool. */
export const BASE_SKILL_OVERRIDES: Record<string, BaseSkillId> = {};

/**
 * Distribuição equilibrada: dentro de cada classe, as cartas do catálogo (POOL) em ordem de id recebem as skills do
 * pool em rodízio. Assim cada skill fica com quantidades iguais (±1) e cartas vizinhas nunca repetem a skill.
 * Determinística: depende só do catálogo do código, igual em todos os clientes online.
 */
let skillByCardId: Map<string, BaseSkillId> | null = null;
function buildSkillMap(): Map<string, BaseSkillId> {
  const map = new Map<string, BaseSkillId>();
  (Object.keys(BASE_SKILLS_BY_CLASS) as ClassId[]).forEach((classe) => {
    const pool = BASE_SKILLS_BY_CLASS[classe];
    POOL.filter((c) => c.classe === classe)
      .map((c) => c.id)
      .sort()
      .forEach((id, i) => map.set(id, pool[i % pool.length]));
  });
  return map;
}

/** Skill base da carta: própria (override), do rodízio equilibrado do catálogo ou, para cartas fora dele, sorteada pelo id. */
export function baseSkillFor(char: Pick<Character, 'id' | 'classe'>): BaseSkillId {
  const own = BASE_SKILL_OVERRIDES[char.id];
  if (own) return own;
  skillByCardId ??= buildSkillMap();
  const fixed = skillByCardId.get(char.id);
  // Carta fora do catálogo (extra do servidor) ou que mudou de classe: cai no sorteio pelo id
  if (fixed && BASE_SKILLS[fixed].classe === char.classe) return fixed;
  const pool = BASE_SKILLS_BY_CLASS[char.classe];
  return pool[hashSeed(`tft-skill:${char.id}`) % pool.length];
}

const TAG_COLOR: Record<ClassId, string> = {
  mago: '#7dd3fc',
  guerreiro: '#ffb703',
  tanque: '#38bdf8',
  assassino: '#c084fc',
  curandeiro: '#86efac',
};

type Pt = readonly [number, number];

/** Executa a Habilidade Base da unidade (0★–2★) e emite o evento visual leve 'skill-cast'. */
export function castBaseSkill(
  state: TftBattleState,
  u: CombatUnit,
  target: CombatUnit | undefined,
  enemies: CombatUnit[],
  allies: CombatUnit[],
) {
  const def = BASE_SKILLS[u.skillId];
  const ux = u.x;
  const uz = u.z;
  const pts: Pt[] = [];
  const hit = (e: CombatUnit) => pts.push([e.x, e.z]);
  const dist = (a: CombatUnit, b: CombatUnit) => hexDistance(a.hex, b.hex);
  const near = (list: CombatUnit[], n: number, from: HexCoord = u.hex) =>
    list.slice().sort((a, b) => hexDistance(from, a.hex) - hexDistance(from, b.hex)).slice(0, n);
  const healAmt = Math.round((130 + u.atk * 2.0) * u.healPower);

  const lungeAt = (t: CombatUnit) => {
    const dx = t.x - u.x;
    const dz = t.z - u.z;
    const len = Math.hypot(dx, dz) || 1;
    u.lungeTimer = 0.34;
    u.lungeDirX = dx / len;
    u.lungeDirZ = dz / len;
    u.facing = Math.atan2(dx, dz);
  };
  const melee = (t: CombatUnit, mult: number, heavy: boolean, crit: boolean) => {
    const dmg = applyDamage(state, t, u.atk * mult * (crit ? u.critMult : 1), { crit, attacker: u });
    state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: t.uid, crit, heavy, dmg });
    hit(t);
  };
  /** Dano físico sem animação de corpo-a-corpo (arremessos). */
  const strike = (t: CombatUnit, mult: number, crit = false) => {
    hit(t);
    return applyDamage(state, t, u.atk * mult * (crit ? u.critMult : 1), { crit, attacker: u });
  };
  const magic = (t: CombatUnit, mult: number, crit = false) => {
    hit(t);
    return applyDamage(state, t, u.atk * mult * u.spellPower * (crit ? u.critMult : 1), { crit, magic: true, attacker: u });
  };
  const shieldPop = (a: CombatUnit, amount: number) => {
    const gain = addShield(state, a, amount);
    if (gain <= 0) return;
    state.events.push({ kind: 'shield-pop', x: a.x, z: a.z, uid: a.uid });
    state.events.push({ kind: 'dmg-number', x: a.x, z: a.z, value: gain, style: 'shield' });
    pts.push([a.x, a.z]);
  };
  const haste = (a: CombatUnit, bonus: number, sec: number) => {
    a.hasteBonus = Math.max(a.hasteBonus, bonus);
    a.hasteTimer = Math.max(a.hasteTimer, sec);
    pts.push([a.x, a.z]);
  };
  const thorns = (a: CombatUnit, ratio: number, sec: number) => {
    a.thornsRatio = Math.max(a.thornsRatio, ratio);
    a.thornsTimer = Math.max(a.thornsTimer, sec);
  };
  /** Salta (animado, com arco) para um hexágono livre ao lado da presa. O motor interpola x/z durante moveDuration. */
  const dashNextTo = (prey: CombatUnit, sec = 0.45) => {
    if (dist(u, prey) <= 1) return;
    const blocked = occupiedSet(state.units, u.uid);
    const adj = hexNeighbors(prey.hex).filter((h) => !blocked.has(hexKey(h)));
    if (adj.length === 0) return;
    const dest = adj.slice().sort((a, b) => hexDistance(u.hex, a) - hexDistance(u.hex, b))[0];
    const toW = hexToWorld(dest);
    u.hex = dest;
    u.moveFrom = { x: ux, z: uz };
    u.moveTo = { x: toW.x, z: toW.z };
    u.moveProgress = 0;
    u.moveDuration = sec;
    u.leapHeight = 1.9;
    u.facing = Math.atan2(toW.x - ux, toW.z - uz);
    state.events.push({ kind: 'leap', uid: u.uid, fromX: ux, fromZ: uz, toX: toW.x, toZ: toW.z });
  };
  /** Teleporta para um hexágono livre (até 2 casas) que fique longe dos inimigos mas ainda no alcance do alvo. */
  const blinkAway = (anchor: CombatUnit | undefined) => {
    const blocked = occupiedSet(state.units, u.uid);
    const first = hexNeighbors(u.hex);
    const cands = new Map<string, HexCoord>();
    for (const h of first) {
      cands.set(hexKey(h), h);
      for (const h2 of hexNeighbors(h)) cands.set(hexKey(h2), h2);
    }
    let best: HexCoord | null = null;
    let bestScore = -Infinity;
    for (const h of cands.values()) {
      if (blocked.has(hexKey(h)) || hexKey(h) === hexKey(u.hex)) continue;
      const minEnemy = enemies.reduce((m, e) => Math.min(m, hexDistance(h, e.hex)), 99);
      const inRange = anchor ? hexDistance(h, anchor.hex) <= u.range : true;
      const score = minEnemy * 2 + (inRange ? 5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = h;
      }
    }
    if (!best) return;
    const toW = hexToWorld(best);
    u.hex = best;
    u.x = toW.x;
    u.z = toW.z;
    u.moveFrom = null;
    u.moveTo = null;
    u.moveProgress = 0;
    u.leapHeight = 0;
    state.events.push({ kind: 'leap', uid: u.uid, fromX: ux, fromZ: uz, toX: toW.x, toZ: toW.z });
  };
  const topAtk = () => enemies.slice().sort((a, b) => b.atk - a.atk || dist(u, a) - dist(u, b))[0];
  const farthest = () => enemies.slice().sort((a, b) => dist(u, b) - dist(u, a) || b.atk - a.atk)[0];
  const second = (t: CombatUnit) => near(enemies.filter((e) => e.uid !== t.uid), 1, t.hex)[0];
  const wounded = (n: number) => allies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, n);
  /** Puxa um inimigo suavemente para uma casa livre adjacente a `anchorHex`. */
  const pullToward = (prey: CombatUnit, anchorHex: HexCoord, sec = 0.36) => {
    if (hexDistance(prey.hex, anchorHex) <= 1) return;
    const blocked = occupiedSet(state.units, prey.uid);
    const adj = hexNeighbors(anchorHex).filter((h) => !blocked.has(hexKey(h)));
    if (adj.length === 0) return;
    const dest = adj.slice().sort((a, b) => hexDistance(prey.hex, a) - hexDistance(prey.hex, b))[0];
    const fromW = { x: prey.x, z: prey.z };
    const toW = hexToWorld(dest);
    prey.hex = dest;
    prey.moveFrom = fromW;
    prey.moveTo = toW;
    prey.moveProgress = 0;
    prey.moveDuration = sec;
    prey.leapHeight = 0.85;
  };
  /** Seleciona até `maxCount` inimigos ao longo do raio saindo de `u` na direção de `t`. */
  const enemiesInLine = (t: CombatUnit, maxCount = 3): CombatUnit[] => {
    const dx = t.x - ux;
    const dz = t.z - uz;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;
    const scored: Array<{ e: CombatUnit; along: number }> = [];
    for (const e of enemies) {
      if (e.uid === t.uid) {
        scored.push({ e, along: len });
        continue;
      }
      const ex = e.x - ux;
      const ez = e.z - uz;
      const along = ex * nx + ez * nz;
      const perp = Math.abs(ex * -nz + ez * nx);
      if (along > 0.2 && perp <= 1.85) scored.push({ e, along });
    }
    scored.sort((a, b) => a.along - b.along);
    const list = scored.slice(0, maxCount).map((s) => s.e);
    if (!list.includes(t)) list.unshift(t);
    return list.slice(0, maxCount);
  };

  switch (u.skillId) {
    // ==================== MAGO ====================
    case 'hb-mago-esfera': {
      if (!target) break;
      const crit = state.rng() < u.critChance;
      const raw = 1.95 * (crit ? u.critMult : 1);
      for (const e of enemies) {
        const d = hexDistance(target.hex, e.hex);
        if (d <= 1) magic(e, d === 0 ? raw : raw * 0.68);
      }
      break;
    }
    case 'hb-mago-gelo': {
      if (!target) break;
      const crit = state.rng() < u.critChance;
      magic(target, 2.3, crit);
      target.slowTimer = Math.max(target.slowTimer, 3.0);
      break;
    }
    case 'hb-mago-raio': {
      if (!target) break;
      const chain = [target, ...near(enemies.filter((e) => e.uid !== target.uid), 2, target.hex)];
      const mults = [1.3, 1.1, 0.9];
      chain.forEach((e, i) => {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xffe45e });
        magic(e, mults[i], i === 0 && state.rng() < u.critChance);
      });
      break;
    }
    case 'hb-mago-rubro': {
      const picks = enemies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 3);
      picks.forEach((e, i) => {
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xff2d3d });
        magic(e, 1.25, i === 0 && state.rng() < u.critChance);
      });
      break;
    }
    case 'hb-mago-fogo': {
      // A bola de fogo é desenhada pelo baseFx (voa e explode em área ao contato)
      if (!target) break;
      const crit = state.rng() < u.critChance;
      for (const e of enemies) {
        const d = hexDistance(target.hex, e.hex);
        if (d === 0) {
          magic(e, 1.2, crit);
          applyBurn(e, 4, Math.round(u.atk * 0.5 * u.spellPower));
        } else if (d === 1) {
          magic(e, 0.6);
          applyBurn(e, 4, Math.round(u.atk * 0.3 * u.spellPower));
        }
      }
      break;
    }
    case 'hb-mago-veneno': {
      if (!target) break;
      magic(target, 0.8);
      for (const e of enemies) {
        const d = hexDistance(target.hex, e.hex);
        if (d === 0) applyPoison(e, 5, Math.round(u.atk * 0.5 * u.spellPower));
        else if (d === 1) {
          applyPoison(e, 5, Math.round(u.atk * 0.3 * u.spellPower));
          hit(e);
        }
      }
      break;
    }
    case 'hb-mago-misseis': {
      for (let i = 0; i < 4; i++) {
        const e = enemies[Math.floor(state.rng() * enemies.length)];
        if (!e || !e.alive) continue;
          magic(e, 0.85);
      }
      break;
    }
    case 'hb-mago-passo': {
      blinkAway(target);
      if (!target) break;
      const crit = state.rng() < u.critChance;
      magic(target, 1.7, crit);
      u.mana = Math.min(u.maxMana, u.mana + 15);
      break;
    }
    case 'hb-mago-feixe': {
      if (!target) break;
      const line = enemiesInLine(target, 3);
      line.forEach((e, i) => {
        magic(e, 1.65, i === 0 && state.rng() < u.critChance);
      });
      break;
    }
    case 'hb-mago-vortice': {
      if (!target) break;
      const center = target.hex;
      const crit = state.rng() < u.critChance;
      for (const e of enemies) {
        const d = hexDistance(center, e.hex);
        if (d > 2) continue;
        magic(e, d <= 1 ? 1.35 : 0.95, d === 0 && crit);
        e.slowTimer = Math.max(e.slowTimer, 2.5);
        if (d >= 2 && e.alive) pullToward(e, center, 0.34);
      }
      break;
    }

    // ==================== GUERREIRO ====================
    case 'hb-gue-golpe': {
      if (!target) break;
      lungeAt(target);
      melee(target, 2.25, true, state.rng() < u.critChance + 0.18);
      break;
    }
    case 'hb-gue-giro': {
      if (target) lungeAt(target);
      for (const e of enemies) if (dist(u, e) <= 1) melee(e, 1.35, false, state.rng() < u.critChance);
      break;
    }
    case 'hb-gue-grito': {
      for (const a of allies) if (dist(u, a) <= 2) haste(a, 0.35, 4);
      if (target) {
        lungeAt(target);
        melee(target, 1.0, false, false);
      }
      break;
    }
    case 'hb-gue-quebra': {
      if (!target) break;
      lungeAt(target);
      target.shield = Math.round(target.shield * 0.4);
      melee(target, 1.7, true, state.rng() < u.critChance);
      applyStun(state, target, 1.0);
      break;
    }
    case 'hb-gue-investida': {
      const prey = topAtk();
      if (!prey) break;
      dashNextTo(prey);
      lungeAt(prey);
      melee(prey, 2.0, true, state.rng() < u.critChance);
      break;
    }
    case 'hb-gue-soco': {
      if (!target) break;
      lungeAt(target);
      melee(target, 2.4, true, state.rng() < u.critChance + 0.1);
      applyStun(state, target, 0.6);
      for (const e of enemies) {
        if (e.uid !== target.uid && hexDistance(target.hex, e.hex) <= 1) strike(e, 0.8);
      }
      break;
    }
    case 'hb-gue-machado': {
      if (!target) break;
      lungeAt(target);
      strike(target, 1.6, state.rng() < u.critChance);
      const back = second(target);
      if (back) strike(back, 1.1);
      break;
    }
    case 'hb-gue-sangria': {
      if (!target) break;
      lungeAt(target);
      melee(target, 1.5, true, state.rng() < u.critChance);
      applyPoison(target, 4, Math.round(u.atk * 0.55), true);
      break;
    }
    case 'hb-gue-espada': {
      const prey = enemies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? target;
      if (!prey) break;
      lungeAt(prey);
      const execute = prey.hp / Math.max(1, prey.maxHp) < 0.4;
      strike(prey, 2.35, execute || state.rng() < u.critChance);
      for (const e of enemies) {
        if (e.uid !== prey.uid && hexDistance(prey.hex, e.hex) <= 1) strike(e, 0.9);
      }
      break;
    }
    case 'hb-gue-fissura': {
      if (!target) break;
      lungeAt(target);
      const line = enemiesInLine(target, 3);
      for (const e of line) {
        strike(e, 1.5, state.rng() < u.critChance);
        applyBurn(e, 3, Math.round(u.atk * 0.4));
      }
      break;
    }

    // ==================== TANQUE ====================
    // Escudos base de Tanque escalam por estrela (0★ mais contido no early game, 2★+ cheio estilo TFT!)
    case 'hb-tan-bastiao': {
      const sMul = u.stars === 0 ? 0.62 : u.stars === 1 ? 0.82 : 1;
      shieldPop(u, u.maxHp * 0.3 * sMul);
      for (const e of enemies) {
        if (dist(u, e) <= 1) {
          applyDamage(state, e, u.atk * 1.25, { crit: false, magic: true, attacker: u });
          hit(e);
        }
      }
      break;
    }
    case 'hb-tan-provocar': {
      const sMul = u.stars === 0 ? 0.62 : u.stars === 1 ? 0.82 : 1;
      for (const e of enemies) {
        if (dist(u, e) > 2) continue;
        e.targetUid = u.uid;
        applyDamage(state, e, u.atk * 0.8, { crit: false, magic: true, attacker: u });
        hit(e);
      }
      shieldPop(u, u.maxHp * 0.18 * sMul);
      break;
    }
    case 'hb-tan-abalo': {
      for (const e of enemies) {
        const d = dist(u, e);
        if (d <= 1) {
          applyDamage(state, e, u.atk * 1.0, { crit: false, magic: true, attacker: u });
          applyStun(state, e, 0.9);
          hit(e);
        } else if (d === 2) {
          e.slowTimer = Math.max(e.slowTimer, 2.5);
          hit(e);
        }
      }
      break;
    }
    case 'hb-tan-guarda': {
      const sMul = u.stars === 0 ? 0.62 : u.stars === 1 ? 0.82 : 1;
      for (const a of allies) {
        if (dist(u, a) > 2) continue;
        shieldPop(a, u.maxHp * (a.uid === u.uid ? 0.2 : 0.12) * sMul);
        thorns(a, 0.2, 4);
      }
      break;
    }
    case 'hb-tan-cabecada': {
      const prey = topAtk();
      if (!prey) break;
      dashNextTo(prey);
      lungeAt(prey);
      melee(prey, 1.8, true, false);
      applyStun(state, prey, 1.0);
      break;
    }
    case 'hb-tan-escudada': {
      const sMul = u.stars === 0 ? 0.65 : u.stars === 1 ? 0.84 : 1;
      if (!target) break;
      lungeAt(target);
      strike(target, 1.3);
      applyStun(state, target, 0.6);
      const back = second(target);
      if (back) strike(back, 1.0);
      shieldPop(u, u.maxHp * 0.12 * sMul);
      break;
    }
    case 'hb-tan-martelo': {
      if (!target) break;
      lungeAt(target);
      melee(target, 2.0, true, false);
      applyStun(state, target, 0.8);
      for (const e of enemies) {
        if (e.uid !== target.uid && hexDistance(target.hex, e.hex) <= 1) {
          applyDamage(state, e, u.atk * 0.7, { crit: false, magic: true, attacker: u });
          hit(e);
        }
      }
      break;
    }
    case 'hb-tan-represalia': {
      thorns(u, 0.45, 4);
      pts.push([u.x, u.z]);
      if (target) {
        lungeAt(target);
        melee(target, 1.6, true, false);
      }
      break;
    }
    case 'hb-tan-corrente': {
      const sMul = u.stars === 0 ? 0.65 : u.stars === 1 ? 0.84 : 1;
      const prey = farthest() ?? target;
      if (!prey) break;
      lungeAt(prey);
      // Registra posição inicial da presa antes de puxar para a corrente desenhar até lá
      hit(prey);
      pullToward(prey, u.hex, 0.38);
      applyDamage(state, prey, u.atk * 1.4, { crit: false, magic: true, attacker: u });
      applyStun(state, prey, 0.9);
      shieldPop(u, u.maxHp * 0.15 * sMul);
      break;
    }
    case 'hb-tan-muralha': {
      const sMul = u.stars === 0 ? 0.62 : u.stars === 1 ? 0.82 : 1;
      shieldPop(u, u.maxHp * 0.26 * sMul);
      for (const a of allies) {
        if (a.uid !== u.uid && dist(u, a) <= 1) shieldPop(a, u.maxHp * 0.12 * sMul);
      }
      for (const e of enemies) {
        if (dist(u, e) <= 1) {
          applyDamage(state, e, u.atk * 0.9, { crit: false, magic: true, attacker: u });
          e.slowTimer = Math.max(e.slowTimer, 3.0);
          hit(e);
        }
      }
      break;
    }

    // ==================== ASSASSINO ====================
    case 'hb-ass-execucao': {
      const prey = enemies.slice().sort((a, b) => a.hp - b.hp)[0];
      if (!prey) break;
      dashNextTo(prey);
      lungeAt(prey);
      melee(prey, 1.55, true, true);
      break;
    }
    case 'hb-ass-lamina': {
      if (!target) break;
      lungeAt(target);
      melee(target, 1.15, false, state.rng() < u.critChance);
      if (target.alive) melee(target, 1.15, true, state.rng() < u.critChance);
      break;
    }
    case 'hb-ass-fumaca': {
      for (const e of enemies) {
        if (dist(u, e) > 1) continue;
        applyDamage(state, e, u.atk * 0.9, { crit: false, magic: true, attacker: u });
        e.slowTimer = Math.max(e.slowTimer, 3);
        hit(e);
      }
      haste(u, 0.4, 3);
      break;
    }
    case 'hb-ass-dardo': {
      if (!target) break;
      strike(target, 1.25, state.rng() < u.critChance);
      applyPoison(target, 4, Math.round(u.atk * 0.8));
      break;
    }
    case 'hb-ass-danca': {
      if (target) lungeAt(target);
      for (const e of enemies) if (dist(u, e) <= 1) melee(e, 1.4, false, state.rng() < u.critChance);
      break;
    }
    case 'hb-ass-mortal': {
      const prey = farthest();
      if (!prey) break;
      dashNextTo(prey, 0.55);
      lungeAt(prey);
      melee(prey, 1.9, true, state.rng() < u.critChance + 0.3);
      break;
    }
    case 'hb-ass-adaga': {
      if (!target) break;
      lungeAt(target);
      strike(target, 1.4, state.rng() < u.critChance);
      const back = second(target);
      if (back) strike(back, 1.0);
      break;
    }
    case 'hb-ass-passo': {
      const prey = topAtk();
      if (!prey) break;
      strike(prey, 1.5, state.rng() < u.critChance + 0.2);
      prey.stunTimer = Math.max(prey.stunTimer, 1.0);
      break;
    }
    case 'hb-ass-kunais': {
      const pool = near(enemies, 5, u.hex);
      if (pool.length === 0) break;
      for (let i = 0; i < 5; i++) {
        const e = pool[i % pool.length];
        if (!e || !e.alive) continue;
        strike(e, 0.78, state.rng() < u.critChance);
      }
      break;
    }
    case 'hb-ass-corte-x': {
      if (!target) break;
      lungeAt(target);
      const crit = state.rng() < u.critChance + 0.25;
      const dmg = applyDamage(state, target, u.atk * 1.95 * (crit ? u.critMult : 1), { crit, attacker: u });
      state.events.push({ kind: 'melee-hit', fromUid: u.uid, toUid: target.uid, crit, heavy: true, dmg });
      hit(target);
      applyPoison(target, 3, Math.round(u.atk * 0.5), true);
      if (dmg > 0) applyHeal(state, u, u, Math.round(dmg * 0.3));
      break;
    }

    // ==================== CURANDEIRO ====================
    case 'hb-cur-luz': {
      const w = wounded(1)[0];
      if (!w) break;
      applyHeal(state, u, w, healAmt, Math.round(healAmt * 0.35));
      pts.push([w.x, w.z]);
      break;
    }
    case 'hb-cur-onda': {
      for (const a of allies) {
        if (dist(u, a) > 2) continue;
        applyHeal(state, u, a, Math.round(healAmt * 0.5));
        pts.push([a.x, a.z]);
      }
      break;
    }
    case 'hb-cur-veu': {
      for (const a of wounded(2)) {
        applyHeal(state, u, a, Math.round(healAmt * 0.25), Math.round(healAmt * 0.8));
        pts.push([a.x, a.z]);
      }
      break;
    }
    case 'hb-cur-raio': {
      if (target) {
          magic(target, 2.6);
      }
      const w = wounded(1)[0];
      if (w) {
        applyHeal(state, u, w, Math.round(healAmt * 0.4));
        pts.push([w.x, w.z]);
      }
      break;
    }
    case 'hb-cur-grilhao': {
      if (!target) break;
      for (const e of enemies) {
        const d = hexDistance(target.hex, e.hex);
        if (d > 1) continue;
        magic(e, 0.7);
        if (d === 0) applyStun(state, e, 1.0);
        else e.slowTimer = Math.max(e.slowTimer, 3);
      }
      break;
    }
    case 'hb-cur-chuva': {
      for (const a of allies) {
        if (dist(u, a) > 3) continue;
        a.regenTimer = Math.max(a.regenTimer, 4);
        a.regenHps = Math.max(a.regenHps, Math.round(healAmt * 0.12));
        pts.push([a.x, a.z]);
      }
      break;
    }
    case 'hb-cur-prece': {
      for (const a of allies) {
        if (dist(u, a) > 2) continue;
        a.poisonTimer = 0;
        a.poisonDps = 0;
        a.poisonBleed = false;
        a.burnTimer = 0;
        a.burnDps = 0;
        a.stunTimer = 0;
        applyHeal(state, u, a, Math.round(healAmt * 0.3), Math.round(healAmt * 0.25));
        pts.push([a.x, a.z]);
      }
      break;
    }
    case 'hb-cur-passo': {
      blinkAway(target);
      const w = wounded(1)[0];
      if (w) {
        applyHeal(state, u, w, Math.round(healAmt * 0.9));
        pts.push([w.x, w.z]);
      }
      break;
    }
    case 'hb-cur-santuario': {
      const anchor = wounded(1)[0] ?? u;
      pts.push([anchor.x, anchor.z]);
      for (const a of allies) {
        if (hexDistance(anchor.hex, a.hex) > 1) continue;
        applyHeal(state, u, a, Math.round(healAmt * 0.55));
        a.regenTimer = Math.max(a.regenTimer, 3.0);
        a.regenHps = Math.max(a.regenHps, Math.round(healAmt * 0.14));
        if (a.uid !== anchor.uid) pts.push([a.x, a.z]);
      }
      break;
    }
    case 'hb-cur-pilar': {
      if (target) {
        const crit = state.rng() < u.critChance;
        for (const e of enemies) {
          const d = hexDistance(target.hex, e.hex);
          if (d === 0) magic(e, 1.85, crit);
          else if (d === 1) magic(e, 0.95);
        }
      }
      const w = wounded(1)[0];
      if (w) {
        applyHeal(state, u, w, Math.round(healAmt * 0.55));
        pts.push([w.x, w.z]);
      }
      break;
    }

    // ==================== BOSSES PvE (GOLEM & DRAGÃO) ====================
    case 'hb-pve-golem-slam': {
      shieldPop(u, u.maxHp * 0.12);
      for (const e of enemies) {
        const d = dist(u, e);
        if (d > 2) continue;
        applyDamage(state, e, u.atk * (d <= 1 ? 1.55 : 1.05), { crit: false, magic: true, attacker: u });
        if (d <= 1) applyStun(state, e, 0.55);
        hit(e);
      }
      break;
    }
    case 'hb-pve-dragon-breath': {
      if (!target) break;
      const center = target.hex;
      for (const e of enemies) {
        const d = hexDistance(center, e.hex);
        if (d > 2) continue;
        const mult = d === 0 ? 1.95 : d === 1 ? 1.55 : 1.1;
        applyDamage(state, e, u.atk * mult, { crit: false, magic: true, attacker: u });
        applyBurn(e, 4, Math.round(u.atk * 0.45));
        hit(e);
      }
      break;
    }
    case 'hb-pve-hydra-triad': {
      if (enemies.length === 0) break;
      // 1) Cabeça de FOGO: acerta o inimigo mais próximo + adjacentes + queimadura intensa
      const front = enemies.slice().sort((a, b) => dist(u, a) - dist(u, b))[0];
      if (front) {
        for (const e of enemies) {
          if (hexDistance(front.hex, e.hex) <= 1) {
            applyDamage(state, e, u.atk * 1.65, { crit: false, magic: true, attacker: u });
            applyBurn(e, 4, Math.round(u.atk * 0.48));
            hit(e);
          }
        }
      }
      // 2) Cabeça de GELO: congela o alvo mais cercado + lentidão em área
      const cluster = enemies
        .slice()
        .sort((a, b) => {
          const ca = enemies.filter((x) => hexDistance(a.hex, x.hex) <= 1).length;
          const cb = enemies.filter((x) => hexDistance(b.hex, x.hex) <= 1).length;
          return cb - ca;
        })[0];
      if (cluster && cluster.alive) {
        for (const e of enemies) {
          const d = hexDistance(cluster.hex, e.hex);
          if (d <= 1 && e.alive) {
            applyDamage(state, e, u.atk * 1.45, { crit: false, magic: true, attacker: u });
            e.slowTimer = Math.max(e.slowTimer, 3.0);
            if (d === 0) applyStun(state, e, 0.75);
            hit(e);
          }
        }
      }
      // 3) Cabeça de RAIO: dispara relâmpagos nos 2 inimigos mais distantes (backline!)
      const back = enemies
        .filter((e) => e.alive)
        .sort((a, b) => dist(u, b) - dist(u, a))
        .slice(0, 2);
      for (const e of back) {
        applyDamage(state, e, u.atk * 1.55, { crit: state.rng() < 0.25, magic: true, attacker: u });
        state.events.push({ kind: 'lightning', x: e.x, z: e.z, color: 0xc084fc });
        hit(e);
      }
      break;
    }
  }

  const pose = SKILL_POSE[u.skillId];
  if (pose?.dur) {
    u.castDuration = pose.dur;
    u.castGlow = pose.dur;
  }

  // Nome da skill flutuando sobre o conjurador + coreografia leve (render/baseFx.ts)
  state.events.push({ kind: 'status-tag', x: ux, z: uz, text: `✦ ${def.nome}`, color: TAG_COLOR[u.char.classe] });
  state.events.push({
    kind: 'skill-cast',
    skillId: u.skillId,
    uid: u.uid,
    stars: u.stars,
    x: ux,
    z: uz,
    tx: target?.x ?? ux,
    tz: target?.z ?? uz,
    pts: pts.slice(0, 6),
  });
}
