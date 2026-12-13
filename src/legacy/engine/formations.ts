// Formações: cada uma define as vagas do time (classe + linha) no mapa de batalha.
// No leilão dá para dar lance em qualquer personagem enquanto o time não estiver completo; fora da vaga da própria classe ele joga com 90% do OVR.

import { defaultLines, linhaDa, type Line, type Stance, type TeamInput } from './battle';
import { CLASSES, type ClassId } from '../../core/classes';
import type { Character } from '../../core/characters';

export type TeamSize = 3 | 5;

export interface Slot {
  classe: ClassId;
  linha: Line;
}

export interface Formation {
  id: string;
  nome: string;
  size: TeamSize;
  slots: Slot[];
}

const F = (classe: ClassId): Slot => ({ classe, linha: 'frente' });
const T = (classe: ClassId): Slot => ({ classe, linha: 'tras' });

export const FORMATIONS: Formation[] = [
  // Composições escolhidas por simulação (scripts/search-formations.ts): cada uma vence de 47% a 52% na média contra as outras.
  // Time de 3
  { id: 'muralha', nome: 'Muralha', size: 3, slots: [F('tanque'), F('tanque'), F('guerreiro')] },
  { id: 'laminas', nome: 'Lâminas', size: 3, slots: [F('guerreiro'), F('guerreiro'), T('mago')] },
  { id: 'duelo', nome: 'Duelo', size: 3, slots: [F('guerreiro'), F('guerreiro'), T('curandeiro')] },
  { id: 'faisca', nome: 'Faísca', size: 3, slots: [F('guerreiro'), T('mago'), T('mago')] },
  { id: 'emboscada', nome: 'Emboscada', size: 3, slots: [F('tanque'), T('assassino'), T('assassino')] },
  // Time de 5
  { id: 'ferro', nome: 'Muralha de ferro', size: 5, slots: [F('tanque'), F('tanque'), F('tanque'), F('guerreiro'), F('guerreiro')] },
  { id: 'vanguarda', nome: 'Vanguarda', size: 5, slots: [F('tanque'), F('tanque'), F('guerreiro'), F('guerreiro'), T('assassino')] },
  { id: 'artilharia', nome: 'Artilharia', size: 5, slots: [F('guerreiro'), F('guerreiro'), T('mago'), T('mago'), T('mago')] },
  { id: 'cacadores', nome: 'Caçadores', size: 5, slots: [F('guerreiro'), T('assassino'), T('assassino'), T('curandeiro'), T('curandeiro')] },
  { id: 'santuario', nome: 'Santuário', size: 5, slots: [F('guerreiro'), T('assassino'), T('mago'), T('curandeiro'), T('curandeiro')] },
];

export function getFormation(id: string): Formation {
  const f = FORMATIONS.find((x) => x.id === id);
  if (!f) throw new Error(`Formação desconhecida: ${id}`);
  return f;
}

export const formationsFor = (size: TeamSize) => FORMATIONS.filter((f) => f.size === size);

/** Id usado no modo sem formação: o time é o que cada um comprou. */
export const LIVRE = 'livre';
const NOME_LIVRE = 'Time livre';

/** Modo sem formação: as vagas saem do próprio time, na ordem dele, cada um na linha da sua classe. */
export function formacaoLivre(chars: Character[]): Formation {
  const slots = defaultLines(chars).map((m) => ({ classe: m.char.classe, linha: m.linha }));
  return { id: LIVRE, nome: NOME_LIVRE, size: chars.length as TeamSize, slots };
}

/** A formação de um time: a escolhida no catálogo ou, no modo sem formação, a montada pelos lutadores. */
export const formationOf = (id: string, chars: Character[]): Formation => (id === LIVRE ? formacaoLivre(chars) : getFormation(id));

export const formationName = (id: string): string => (id === LIVRE ? NOME_LIVRE : getFormation(id).nome);

/** [{ classe: 'tanque', label: '1 Tanque' }, { classe: 'mago', label: '2 Magos' }] */
export function compositionParts(f: Formation): { classe: ClassId; label: string }[] {
  const counts = new Map<ClassId, number>();
  f.slots.forEach((s) => counts.set(s.classe, (counts.get(s.classe) ?? 0) + 1));
  return [...counts].map(([c, n]) => ({ classe: c, label: `${n} ${n > 1 ? plural(CLASSES[c].nome) : CLASSES[c].nome}` }));
}

/** "1 Tanque, 2 Magos, 1 Curandeiro" */
export const compositionText = (f: Formation): string => compositionParts(f).map((p) => p.label).join(', ');

function plural(nome: string): string {
  return nome.endsWith('o') || nome.endsWith('e') ? `${nome}s` : nome.endsWith('r') ? `${nome}es` : `${nome}s`;
}

/** Penalidade de quem joga numa vaga de outra classe (só acontece com Tiriças ou troca de formação depois do leilão). */
export const OUT_OF_POSITION = 0.9;

export interface Placement {
  slot: Slot;
  char: Character | null;
  foraDePosicao: boolean;
}

/**
 * Encaixa os personagens nas vagas: primeiro cada um na vaga da própria classe,
 * depois quem sobrou nas vagas que sobraram (fora de posição, mas na linha da própria classe).
 */
export function placeTeam(chars: Character[], f: Formation): Placement[] {
  const placed: Placement[] = f.slots.map((slot) => ({ slot, char: null, foraDePosicao: false }));
  const rest: Character[] = [];
  for (const c of chars) {
    const p = placed.find((x) => !x.char && x.slot.classe === c.classe);
    if (p) p.char = c;
    else rest.push(c);
  }
  for (const c of rest) {
    const p = placed.find((x) => !x.char);
    if (p) {
      p.char = c;
      p.foraDePosicao = true;
      p.slot = { ...p.slot, linha: linhaDa(c.classe) };
    }
  }
  return placed;
}

function contagem(classes: ClassId[]): Map<ClassId, number> {
  const m = new Map<ClassId, number>();
  for (const c of classes) m.set(c, (m.get(c) ?? 0) + 1);
  return m;
}

/** Cabe todo mundo na vaga da própria classe? Basta contar: cada classe precisa de vagas suficientes. */
export function fitsClasses(classes: ClassId[], f: Formation): boolean {
  const vagas = contagem(f.slots.map((sl) => sl.classe));
  return [...contagem(classes)].every(([c, n]) => n <= (vagas.get(c) ?? 0));
}

export const fitsStrictly = (chars: Character[], f: Formation) => fitsClasses(chars.map((c) => c.classe), f);

/** Primeiro personagem sem vaga da própria classe nesta formação (ou undefined se todos cabem). */
export function semVaga(chars: Character[], f: Formation): Character | undefined {
  const vagas = contagem(f.slots.map((sl) => sl.classe));
  const usadas = new Map<ClassId, number>();
  for (const c of chars) {
    const n = (usadas.get(c.classe) ?? 0) + 1;
    usadas.set(c.classe, n);
    if (n > (vagas.get(c.classe) ?? 0)) return c;
  }
  return undefined;
}

/** Monta o time da batalha a partir da formação. Fora de posição luta com 90% do OVR. */
export function lineupFrom(nome: string, chars: Character[], f: Formation, postura: Stance): TeamInput {
  const membros = placeTeam(chars, f)
    .filter((p) => p.char)
    .map((p) => ({
      char: p.foraDePosicao ? { ...p.char!, ovr: Math.round(p.char!.ovr * OUT_OF_POSITION) } : p.char!,
      linha: p.slot.linha,
    }));
  return { nome, postura, formacao: f.id, membros };
}
