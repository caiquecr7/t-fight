// Catálogo de 55 Super Poderes ★★★ (11 exclusivos por classe)!
// De 0★ a 2★, cada classe usa sua Habilidade Base padrão.
// Ao evoluir qualquer herói para ★★★ (3 estrelas), o jogador escolhe 1 entre 2 Super Poderes
// sorteados da classe daquele herói (estilo Aprimoramentos / Augments do TFT!).

import type { ClassId } from '../../../core/classes';

export type PowerId =
  // Mago (11)
  | 'mago-rasengan'
  | 'mago-raios'
  | 'mago-meteoro'
  | 'mago-dreno'
  | 'mago-nova'
  | 'mago-barrage'
  | 'mago-buraco-negro'
  | 'mago-sobrecarga'
  | 'mago-chamas'
  | 'mago-corrente'
  | 'mago-escudo-arcano'
  // Guerreiro (11)
  | 'gue-devastador'
  | 'gue-redemoinho'
  | 'gue-furia'
  | 'gue-quebra'
  | 'gue-onda'
  | 'gue-execucao'
  | 'gue-imortal'
  | 'gue-lanca-trovao'
  | 'gue-sangramento'
  | 'gue-colosso'
  | 'gue-contra'
  // Tanque (11)
  | 'tan-bastiao'
  | 'tan-terremoto'
  | 'tan-espinhos'
  | 'tan-muralha'
  | 'tan-regeneracao'
  | 'tan-impacto'
  | 'tan-ira-colosso'
  | 'tan-prisao-glacial'
  | 'tan-vampiro'
  | 'tan-grito-guerra'
  | 'tan-martelo-trovao'
  // Assassino (11)
  | 'ass-execucao'
  | 'ass-veneno'
  | 'ass-kunais'
  | 'ass-sede'
  | 'ass-corte-x'
  | 'ass-sombra'
  | 'ass-clones'
  | 'ass-bomba-toxica'
  | 'ass-cacador-gigantes'
  | 'ass-tempestade-ninja'
  | 'ass-lamina-noturna'
  // Curandeiro (11)
  | 'cur-luz'
  | 'cur-onda'
  | 'cur-bencao'
  | 'cur-mana'
  | 'cur-purificar'
  | 'cur-revitalizar'
  | 'cur-anjo-guarda'
  | 'cur-furia-celestial'
  | 'cur-bateria-mana'
  | 'cur-jardim-espinhos'
  | 'cur-juizo-divino';

export interface SuperPowerDef {
  id: PowerId;
  classe: ClassId;
  icon: string;
  nome: string;
  desc: string;
  /** Etiqueta curta de estilo/papel (ex.: "ÁREA", "RESET", "STUN", "TIME") */
  tag: string;
}

/** Habilidade base padrão da classe (legado: hoje cada carta usa uma skill do pool, ver baseSkills.ts). */
export const CLASS_BASE_ULT: Record<ClassId, { icon: string; nome: string; desc: string }> = {
  mago: {
    icon: '🌀',
    nome: 'Esfera Arcana',
    desc: 'Lança uma bola de energia que explode no alvo e inimigos vizinhos.',
  },
  guerreiro: {
    icon: '⚔️',
    nome: 'Golpe Pesado',
    desc: 'Espadada dourada de alto impacto no alvo atual.',
  },
  tanque: {
    icon: '🛡️',
    nome: 'Escudo Hextech',
    desc: 'Gera escudo de 38% do PV máx. e onda de choque nos inimigos próximos.',
  },
  assassino: {
    icon: '⚡',
    nome: 'Golpe Sombrio',
    desc: 'Salta no inimigo mais ferido com crítico garantido e relâmpago.',
  },
  curandeiro: {
    icon: '💚',
    nome: 'Luz Curativa',
    desc: 'Feixe de cura forte + pequeno escudo no aliado mais ferido.',
  },
};

export const SUPER_POWERS: Record<PowerId, SuperPowerDef> = {
  // ==================== MAGO (11) ====================
  'mago-rasengan': {
    id: 'mago-rasengan',
    classe: 'mago',
    icon: '🌀',
    nome: 'Mega Rasengan',
    desc: 'Esfera arcana gigante que explode em raio de 2 hexágonos com dano devastador!',
    tag: 'ÁREA GIGANTE',
  },
  'mago-raios': {
    id: 'mago-raios',
    classe: 'mago',
    icon: '⚡',
    nome: 'Fúria dos Céus',
    desc: 'Invoca relâmpagos celestiais em TODOS os inimigos vivos ao mesmo tempo!',
    tag: 'GLOBAL',
  },
  'mago-meteoro': {
    id: 'mago-meteoro',
    classe: 'mago',
    icon: '☄️',
    nome: 'Chuva de Meteoros',
    desc: 'Meteoro arcano que atinge o alvo e vizinhos e atordoa todos por 2,0s!',
    tag: 'STUN ÁREA',
  },
  'mago-dreno': {
    id: 'mago-dreno',
    classe: 'mago',
    icon: '🩸',
    nome: 'Eclipse Vampírico',
    desc: 'Drena 3 inimigos de uma vez e cura 70% de todo o dano causado!',
    tag: 'DRENO',
  },
  'mago-nova': {
    id: 'mago-nova',
    classe: 'mago',
    icon: '❄️',
    nome: 'Zero Absoluto',
    desc: 'Explosão glacial gigante que congela (Stun 1,6s) e causa lentidão em área!',
    tag: 'CONGELAR',
  },
  'mago-barrage': {
    id: 'mago-barrage',
    classe: 'mago',
    icon: '✨',
    nome: 'Bombardeio Arcano',
    desc: 'Dispara 7 mísseis arcanos teleguiados críticos contra os inimigos!',
    tag: 'RAJADA',
  },
  'mago-buraco-negro': {
    id: 'mago-buraco-negro',
    classe: 'mago',
    icon: '🕳️',
    nome: 'Buraco Negro',
    desc: 'Singularidade arcana que causa dano alto e lentidão pesada em TODOS os inimigos!',
    tag: 'GLOBAL',
  },
  'mago-sobrecarga': {
    id: 'mago-sobrecarga',
    classe: 'mago',
    icon: '🔋',
    nome: 'Sobrecarga Infinita',
    desc: 'Dispara 4 cometas críticos e recupera 55% da mana na hora para ultar de novo!',
    tag: 'RESET MANA',
  },
  'mago-chamas': {
    id: 'mago-chamas',
    classe: 'mago',
    icon: '🔥',
    nome: 'Inferno Arcano',
    desc: 'Incendeia 4 inimigos causando dano contínuo brutal por 5s + explosão inicial!',
    tag: 'QUEIMAR',
  },
  'mago-corrente': {
    id: 'mago-corrente',
    classe: 'mago',
    icon: '⛓️',
    nome: 'Corrente Elétrica',
    desc: 'Relâmpago em cadeia que salta por até 5 inimigos e atordoa o alvo por 1,6s!',
    tag: 'CADEIA',
  },
  'mago-escudo-arcano': {
    id: 'mago-escudo-arcano',
    classe: 'mago',
    icon: '🔮',
    nome: 'Barreira Arcana',
    desc: 'Concede escudo mágico pra si e 2 aliados + dispara explosão no inimigo mais forte!',
    tag: 'ESCUDO',
  },

  // ==================== GUERREIRO (11) ====================
  'gue-devastador': {
    id: 'gue-devastador',
    classe: 'guerreiro',
    icon: '⚔️',
    nome: 'Corte Celestial',
    desc: 'Espadada colossal de 3,4x ATK com explosão dourada em área!',
    tag: 'BURST',
  },
  'gue-redemoinho': {
    id: 'gue-redemoinho',
    classe: 'guerreiro',
    icon: '🌪️',
    nome: 'Furacão Dourado',
    desc: 'Giro 360° em raio dobrado com dano físico massivo em todos os inimigos próximos!',
    tag: 'ÁREA GIGANTE',
  },
  'gue-furia': {
    id: 'gue-furia',
    classe: 'guerreiro',
    icon: '🔥',
    nome: 'Deus da Guerra',
    desc: 'Ganha +120% velocidade de ataque e 60% roubo de vida por 6 segundos!',
    tag: 'BERSERKER',
  },
  'gue-quebra': {
    id: 'gue-quebra',
    classe: 'guerreiro',
    icon: '🔨',
    nome: 'Esmagamento Titânico',
    desc: 'Atordoa inimigos próximos por 2,0s e destrói 60% da defesa deles!',
    tag: 'STUN + QUEBRA',
  },
  'gue-onda': {
    id: 'gue-onda',
    classe: 'guerreiro',
    icon: '🌊',
    nome: 'Fenda Solar',
    desc: 'Onda cortante gigante que atravessa 4 inimigos com dano crítico garantido!',
    tag: 'PERFURAR',
  },
  'gue-execucao': {
    id: 'gue-execucao',
    classe: 'guerreiro',
    icon: '🪓',
    nome: 'Veredito Final',
    desc: 'Dano extremo quanto menos vida o alvo tiver + recupera 65% da mana se abater!',
    tag: 'EXECUÇÃO',
  },
  'gue-imortal': {
    id: 'gue-imortal',
    classe: 'guerreiro',
    icon: '👑',
    nome: 'Lorde Imortal',
    desc: 'Ganha escudo de 55% PV + 50% roubo de vida por 5s e golpe dourado em área!',
    tag: 'TANQUEAR',
  },
  'gue-lanca-trovao': {
    id: 'gue-lanca-trovao',
    classe: 'guerreiro',
    icon: '🔱',
    nome: 'Lança do Trovão',
    desc: 'Invoca 3 raios dourados em inimigos próximos e atordoa o alvo principal por 1,6s!',
    tag: 'RAIO + STUN',
  },
  'gue-sangramento': {
    id: 'gue-sangramento',
    classe: 'guerreiro',
    icon: '🩸',
    nome: 'Lâmina Sangrenta',
    desc: '2 cortes pesados + aplica sangramento letal por 5s no alvo e vizinhos!',
    tag: 'SANGRAMENTO',
  },
  'gue-colosso': {
    id: 'gue-colosso',
    classe: 'guerreiro',
    icon: '⚡',
    nome: 'Fúria Relâmpago',
    desc: 'Ganha +100% velocidade de ataque por 5s e recupera 50% da mana na hora!',
    tag: 'VELOCIDADE',
  },
  'gue-contra': {
    id: 'gue-contra',
    classe: 'guerreiro',
    icon: '🛡️',
    nome: 'Espada e Escudo',
    desc: 'Escudo (45% PV), reflete 65% do dano por 4,5s e acerta corte de 2,5x ATK!',
    tag: 'REFLETIR',
  },

  // ==================== TANQUE (11) ====================
  'tan-bastiao': {
    id: 'tan-bastiao',
    classe: 'tanque',
    icon: '🛡️',
    nome: 'Fortaleza Viva',
    desc: 'Ganha escudo massivo de 80% do PV máx. + mega onda de choque nos inimigos!',
    tag: 'ESCUDO MAX',
  },
  'tan-terremoto': {
    id: 'tan-terremoto',
    classe: 'tanque',
    icon: '🌋',
    nome: 'Cataclismo',
    desc: 'Atordoa por 2,2s e causa dano em TODOS os inimigos em 2 hexágonos de raio!',
    tag: 'STUN GIGANTE',
  },
  'tan-espinhos': {
    id: 'tan-espinhos',
    classe: 'tanque',
    icon: '🌵',
    nome: 'Couraça Imortal',
    desc: 'Escudo de 55% PV e reflete 85% de todo dano recebido por 6 segundos!',
    tag: 'ESPINHOS',
  },
  'tan-muralha': {
    id: 'tan-muralha',
    classe: 'tanque',
    icon: '🏰',
    nome: 'Égide Global',
    desc: 'Concede um escudo protetor gigante para TODO o time aliado ao mesmo tempo!',
    tag: 'TIME TODO',
  },
  'tan-regeneracao': {
    id: 'tan-regeneracao',
    classe: 'tanque',
    icon: '❤️‍🔥',
    nome: 'Titã Imbatível',
    desc: 'Ganha escudo de 50% PV e recupera 48% da vida máxima instantaneamente!',
    tag: 'CURA + ESCUDO',
  },
  'tan-impacto': {
    id: 'tan-impacto',
    classe: 'tanque',
    icon: '💥',
    nome: 'Aríete Dourado',
    desc: 'Impacto em área escalado na defesa com Stun de 1,8s + escudo de 45% PV!',
    tag: 'IMPACTO',
  },
  'tan-ira-colosso': {
    id: 'tan-ira-colosso',
    classe: 'tanque',
    icon: '🦍',
    nome: 'Ira do Colosso',
    desc: 'Escudo de 45% PV + explosão nos vizinhos que destrói 55% da armadura deles!',
    tag: 'QUEBRA DEF',
  },
  'tan-prisao-glacial': {
    id: 'tan-prisao-glacial',
    classe: 'tanque',
    icon: '🧊',
    nome: 'Prisão Glacial',
    desc: 'Congela (Stun 1,8s) e reduz a velocidade de todos os inimigos em 2 hexágonos!',
    tag: 'CONGELAR',
  },
  'tan-vampiro': {
    id: 'tan-vampiro',
    classe: 'tanque',
    icon: '🩸',
    nome: 'Muralha Vampírica',
    desc: 'Drena vida de todos os inimigos próximos, curando 85% do dano + escudo!',
    tag: 'DRENO',
  },
  'tan-grito-guerra': {
    id: 'tan-grito-guerra',
    classe: 'tanque',
    icon: '📯',
    nome: 'Grito de Guerra',
    desc: 'Concede escudo (35% PV) e +60% velocidade de ataque para TODO o time por 4s!',
    tag: 'BUFF TIME',
  },
  'tan-martelo-trovao': {
    id: 'tan-martelo-trovao',
    classe: 'tanque',
    icon: '⚡',
    nome: 'Martelo do Trovão',
    desc: 'Faz cair 4 relâmpagos nos inimigos mais próximos + ganha escudo de 50% PV!',
    tag: 'RAIOS',
  },

  // ==================== ASSASSINO (11) ====================
  'ass-execucao': {
    id: 'ass-execucao',
    classe: 'assassino',
    icon: '⚡',
    nome: 'Tempestade Letal',
    desc: 'Salta no inimigo mais ferido com crítico 3,0x + Relâmpago explodindo nos vizinhos!',
    tag: 'EXECUÇÃO',
  },
  'ass-veneno': {
    id: 'ass-veneno',
    classe: 'assassino',
    icon: '☠️',
    nome: 'Praga Mortal',
    desc: 'Envenena 3 inimigos de uma vez com veneno 2x mais forte por 4,5s!',
    tag: 'VENENO',
  },
  'ass-kunais': {
    id: 'ass-kunais',
    classe: 'assassino',
    icon: '🗡️',
    nome: 'Tempestade de Lâminas',
    desc: 'Arremessa 6 adagas neon críticas atingindo todos os inimigos vivos!',
    tag: 'RAJADA',
  },
  'ass-sede': {
    id: 'ass-sede',
    classe: 'assassino',
    icon: '🧛',
    nome: 'Ceifador Infinito',
    desc: 'Golpe crítico letal — recupera 100% da mana + cura 25% PV se abater o alvo!',
    tag: 'RESET TOTAL',
  },
  'ass-corte-x': {
    id: 'ass-corte-x',
    classe: 'assassino',
    icon: '❌',
    nome: 'Dança das Sombras',
    desc: 'Desfere 4 golpes críticos seguidos que pulam automaticamente para o próximo alvo!',
    tag: 'COMBO 4X',
  },
  'ass-sombra': {
    id: 'ass-sombra',
    classe: 'assassino',
    icon: '👤',
    nome: 'Senhor das Sombras',
    desc: 'Golpe crítico + escudo sombrio (50% PV) e +90% vel. de ataque por 5s!',
    tag: 'VELOCIDADE',
  },
  'ass-clones': {
    id: 'ass-clones',
    classe: 'assassino',
    icon: '🌀',
    nome: 'Fúria dos Clones',
    desc: '5 cortes críticos ultra-rápidos no inimigo mais ferido (muda de alvo se abater)!',
    tag: 'COMBO 5X',
  },
  'ass-bomba-toxica': {
    id: 'ass-bomba-toxica',
    classe: 'assassino',
    icon: '🧪',
    nome: 'Bomba Tóxica',
    desc: 'Envenena TODOS os inimigos vivos por 4,5s e reduz a velocidade deles!',
    tag: 'GLOBAL',
  },
  'ass-cacador-gigantes': {
    id: 'ass-cacador-gigantes',
    classe: 'assassino',
    icon: '💀',
    nome: 'Caçador de Gigantes',
    desc: 'Destrói 65% da armadura e causa dano crítico bônus baseado na vida máxima do alvo!',
    tag: 'ANTI-TANQUE',
  },
  'ass-tempestade-ninja': {
    id: 'ass-tempestade-ninja',
    classe: 'assassino',
    icon: '🌩️',
    nome: 'Tempestade Ninja',
    desc: 'Faz cair relâmpagos críticos em 4 inimigos e ganha +80% vel. ataque por 4,5s!',
    tag: 'RAIOS',
  },
  'ass-lamina-noturna': {
    id: 'ass-lamina-noturna',
    classe: 'assassino',
    icon: '🦇',
    nome: 'Lâmina Noturna',
    desc: 'Corte crítico de 2,8x ATK + 80% roubo de vida por 5s + escudo sombrio (35% PV)!',
    tag: 'VAMPIRISMO',
  },

  // ==================== CURANDEIRO (11) ====================
  'cur-luz': {
    id: 'cur-luz',
    classe: 'curandeiro',
    icon: '💚',
    nome: 'Milagre Divino',
    desc: 'Cura massiva + escudo gigante nos 2 aliados mais feridos ao mesmo tempo!',
    tag: 'CURA MAX',
  },
  'cur-onda': {
    id: 'cur-onda',
    classe: 'curandeiro',
    icon: '✨',
    nome: 'Santuário Celestial',
    desc: 'Cura 2x maior + escudo protetor em TODO o time aliado!',
    tag: 'TIME TODO',
  },
  'cur-bencao': {
    id: 'cur-bencao',
    classe: 'curandeiro',
    icon: '🌟',
    nome: 'Hino da Vitória',
    desc: 'Cura e concede +90% velocidade de ataque aos 3 aliados mais fortes por 5s!',
    tag: 'BUFF FÚRIA',
  },
  'cur-mana': {
    id: 'cur-mana',
    classe: 'curandeiro',
    icon: '💧',
    nome: 'Despertar Arcano',
    desc: 'Cura e injeta +75 de mana instantânea em 2 aliados de uma vez!',
    tag: 'MANA',
  },
  'cur-purificar': {
    id: 'cur-purificar',
    classe: 'curandeiro',
    icon: '☀️',
    nome: 'Julgamento Sagrado',
    desc: 'Cura 3 aliados e faz cair 3 relâmpagos de luz nos inimigos!',
    tag: 'CURA + DANO',
  },
  'cur-revitalizar': {
    id: 'cur-revitalizar',
    classe: 'curandeiro',
    icon: '🌿',
    nome: 'Imortalidade',
    desc: 'Aplica regeneração contínua + escudo em TODOS os aliados por 5 segundos!',
    tag: 'REGEN TIME',
  },
  'cur-anjo-guarda': {
    id: 'cur-anjo-guarda',
    classe: 'curandeiro',
    icon: '🕊️',
    nome: 'Anjo da Guarda',
    desc: 'Restaura 55% da vida máx. + escudo gigante + regeneração no aliado mais ferido!',
    tag: 'SALVA-VIDAS',
  },
  'cur-furia-celestial': {
    id: 'cur-furia-celestial',
    classe: 'curandeiro',
    icon: '⚡',
    nome: 'Fúria Celestial',
    desc: 'Invoca 4 raios de luz nos inimigos e cura todo o time aliado em 45% do dano!',
    tag: 'RAIO + CURA',
  },
  'cur-bateria-mana': {
    id: 'cur-bateria-mana',
    classe: 'curandeiro',
    icon: '🔋',
    nome: 'Sobrecarga de Mana',
    desc: 'Injeta +65 de mana instantânea em TODOS os aliados vivos ao mesmo tempo!',
    tag: 'MANA GLOBAL',
  },
  'cur-jardim-espinhos': {
    id: 'cur-jardim-espinhos',
    classe: 'curandeiro',
    icon: '🌹',
    nome: 'Jardim de Espinhos',
    desc: 'Cura 3 aliados e concede escudo + Espinhos (reflete 55% do dano) por 4,5s!',
    tag: 'ESPINHOS',
  },
  'cur-juizo-divino': {
    id: 'cur-juizo-divino',
    classe: 'curandeiro',
    icon: '☄️',
    nome: 'Juízo Divino',
    desc: 'Atordoa (Stun 1,7s) os 2 inimigos mais fortes e cura os 2 aliados mais feridos!',
    tag: 'STUN + CURA',
  },
};

export const POWERS_BY_CLASS: Record<ClassId, readonly PowerId[]> = {
  mago: [
    'mago-rasengan',
    'mago-raios',
    'mago-meteoro',
    'mago-dreno',
    'mago-nova',
    'mago-barrage',
    'mago-buraco-negro',
    'mago-sobrecarga',
    'mago-chamas',
    'mago-corrente',
    'mago-escudo-arcano',
  ],
  guerreiro: [
    'gue-devastador',
    'gue-redemoinho',
    'gue-furia',
    'gue-quebra',
    'gue-onda',
    'gue-execucao',
    'gue-imortal',
    'gue-lanca-trovao',
    'gue-sangramento',
    'gue-colosso',
    'gue-contra',
  ],
  tanque: [
    'tan-bastiao',
    'tan-terremoto',
    'tan-espinhos',
    'tan-muralha',
    'tan-regeneracao',
    'tan-impacto',
    'tan-ira-colosso',
    'tan-prisao-glacial',
    'tan-vampiro',
    'tan-grito-guerra',
    'tan-martelo-trovao',
  ],
  assassino: [
    'ass-execucao',
    'ass-veneno',
    'ass-kunais',
    'ass-sede',
    'ass-corte-x',
    'ass-sombra',
    'ass-clones',
    'ass-bomba-toxica',
    'ass-cacador-gigantes',
    'ass-tempestade-ninja',
    'ass-lamina-noturna',
  ],
  curandeiro: [
    'cur-luz',
    'cur-onda',
    'cur-bencao',
    'cur-mana',
    'cur-purificar',
    'cur-revitalizar',
    'cur-anjo-guarda',
    'cur-furia-celestial',
    'cur-bateria-mana',
    'cur-jardim-espinhos',
    'cur-juizo-divino',
  ],
};

/** Mapa de Super Poderes ★★★ escolhidos (chave = char.id). */
export type MatchPowerMap = Record<string, PowerId>;

/**
 * Sorteia 2 opções distintas de Super Poder ★★★ para uma classe,
 * priorizando poderes que ainda não foram escolhidos nesta partida.
 */
export function rollAwakeningChoices(
  classe: ClassId,
  alreadyChosen: ReadonlySet<PowerId> | ReadonlyArray<PowerId> = [],
  rng: () => number = Math.random,
  count = 2,
): PowerId[] {
  const excluded = alreadyChosen instanceof Set ? alreadyChosen : new Set(alreadyChosen);
  const all = [...POWERS_BY_CLASS[classe]];
  const fresh = all.filter((id) => !excluded.has(id));
  const used = all.filter((id) => excluded.has(id));

  const shuffle = (arr: PowerId[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  shuffle(fresh);
  shuffle(used);
  return [...fresh, ...used].slice(0, Math.min(count, all.length));
}

export function getHeroPower(charId: string, powerMap?: MatchPowerMap | null): SuperPowerDef | null {
  const id = powerMap?.[charId];
  return id ? SUPER_POWERS[id] ?? null : null;
}
