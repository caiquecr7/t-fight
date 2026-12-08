// Contrato das sugestões de personagens (navegador ⇄ servidor Node) e as contas da pirâmide.

import { CLASS_IDS, PIRAMIDE, TIER_RANGE, TIERS, tierOf, type ClassId, type Tier } from '../engine/classes';
import type { Character } from '../engine/characters';

export const SUGESTAO = {
  nome: 40,
  autor: 30,
  /** Tamanho máximo da foto já reduzida, em bytes. */
  fotoBytes: 1_500_000,
  /** Maior lado da foto depois de reduzida no navegador. */
  fotoLado: 1000,
} as const;

export const API_PERSONAGENS = {
  personagens: '/api/personagens',
  foto: (id: string) => `/api/fotos/${encodeURIComponent(id)}`,
  sugestoes: '/api/sugestoes',
  login: '/api/admin/login',
  sair: '/api/admin/sair',
  painel: '/api/admin/painel',
  sugestao: (id: string) => `/api/admin/sugestoes/${id}`,
  sugestaoFoto: (id: string) => `/api/admin/sugestoes/${id}/foto`,
  aprovar: (id: string) => `/api/admin/sugestoes/${id}/aprovar`,
  personagem: (id: string) => `/api/admin/personagens/${encodeURIComponent(id)}`,
  csv: '/api/admin/personagens.csv',
  backup: '/api/admin/backup',
};

export interface SugestaoDados {
  nome: string;
  classe: ClassId;
  nivel: Tier;
  autor: string;
}

export interface EnviarSugestao extends SugestaoDados {
  /** Imagem em data URL ("data:image/webp;base64,..."). */
  foto: string;
}

export interface SugestaoItem extends SugestaoDados {
  id: string;
  criadaEm: number;
}

/** O que o painel manda para aprovar uma sugestão ou mudar um personagem já aprovado. */
export interface FichaBody {
  nome: string;
  classe: ClassId;
  ovr: number;
  /** Só quando a foto foi trocada. */
  foto?: string;
}

/** O que o painel mudou nos personagens do código. */
export interface Mudancas {
  ajustes: Character[];
  /** Fotos trocadas: id → versão (muda a cada troca, para o cache do navegador). */
  fotos: Record<string, number>;
}

export interface Painel extends Mudancas {
  sugestoes: SugestaoItem[];
  /** Na ordem em que foram aprovados. */
  aprovados: Character[];
}

export function limparNome(texto: unknown): string {
  return String(texto ?? '')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** OVR dentro da faixa de algum nível (os vãos entre as faixas não valem). */
export function ovrValido(ovr: unknown): ovr is number {
  return Number.isInteger(ovr) && TIERS.some((t) => (ovr as number) >= TIER_RANGE[t][0] && (ovr as number) <= TIER_RANGE[t][1]);
}

export function sortearOvr(nivel: Tier, random: () => number = Math.random): number {
  const [min, max] = TIER_RANGE[nivel];
  return min + Math.floor(random() * (max - min + 1));
}

export interface Fatia {
  nivel: Tier;
  qtd: number;
  /** De 0 a 1. */
  pct: number;
}

/** Quantos de cada nível há no pool (ou só numa classe dele). */
export function fatias(pool: readonly Character[], classe?: ClassId): { total: number; niveis: Fatia[] } {
  const lista = classe ? pool.filter((c) => c.classe === classe) : pool;
  const niveis = TIERS.map((nivel) => {
    const qtd = lista.filter((c) => tierOf(c.ovr) === nivel).length;
    return { nivel, qtd, pct: lista.length ? qtd / lista.length : 0 };
  });
  return { total: lista.length, niveis };
}

/** Os níveis de um pool (ou de uma classe), do que está mais longe abaixo da meta ao que mais passou dela. */
function porFalta(pool: readonly Character[], classe?: ClassId): Fatia[] {
  const falta = (f: Fatia) => PIRAMIDE[f.nivel] - f.pct;
  return fatias(pool, classe).niveis.sort((a, b) => falta(b) - falta(a));
}

/**
 * O que o pool mais precisa, em ordem. Níveis seguem a pirâmide; classes, a quantidade
 * (a ideia é terem o mesmo tanto), com o nível que mais falta dentro de cada uma.
 */
export function prioridades(pool: readonly Character[]): { niveis: Fatia[]; classes: { classe: ClassId; qtd: number; nivel: Tier }[] } {
  const classes = CLASS_IDS.map((classe) => ({ classe, qtd: fatias(pool, classe).total, nivel: porFalta(pool, classe)[0].nivel }));
  return { niveis: porFalta(pool), classes: classes.sort((a, b) => a.qtd - b.qtd) };
}
