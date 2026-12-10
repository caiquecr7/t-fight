// Mapas ilustrados da arena de batalha: 9 cenários sorteados deterministicamente por duelo + Templo Dourado na Final.

import castelo from '../assets/arenas/castelo.jpg';
import coliseu from '../assets/arenas/coliseu.jpg';
import cyberpunk from '../assets/arenas/cyberpunk.jpg';
import espaco from '../assets/arenas/espaco.jpg';
import floresta from '../assets/arenas/floresta.jpg';
import gelo from '../assets/arenas/gelo.jpg';
import oeste from '../assets/arenas/oeste.jpg';
import ringue from '../assets/arenas/ringue.jpg';
import temploDourado from '../assets/arenas/templo-dourado.jpg';
import vulcao from '../assets/arenas/vulcao.jpg';
import { hashSeed } from '../engine/rng';

export type ArenaMapId =
  | 'coliseu'
  | 'vulcao'
  | 'floresta'
  | 'cyberpunk'
  | 'gelo'
  | 'ringue'
  | 'oeste'
  | 'castelo'
  | 'espaco'
  | 'templo-dourado';

export interface ArenaMap {
  id: ArenaMapId;
  nome: string;
  src: string;
}

const REGULAR_ARENAS: ArenaMap[] = [
  { id: 'coliseu', nome: 'Coliseu', src: coliseu },
  { id: 'vulcao', nome: 'Vulcão', src: vulcao },
  { id: 'floresta', nome: 'Floresta Sombria', src: floresta },
  { id: 'cyberpunk', nome: 'Cyberpunk', src: cyberpunk },
  { id: 'gelo', nome: 'Templo de Gelo', src: gelo },
  { id: 'ringue', nome: 'Ringue Arcade', src: ringue },
  { id: 'oeste', nome: 'Velho Oeste', src: oeste },
  { id: 'castelo', nome: 'Castelo Noturno', src: castelo },
  { id: 'espaco', nome: 'Espaço', src: espaco },
];

const FINAL_ARENA: ArenaMap = {
  id: 'templo-dourado',
  nome: 'Templo Dourado',
  src: temploDourado,
};

/** Escolhe o mapa da luta de forma determinística (igual para todos no online e no replay). */
export function arenaFor(ids: [string, string], label: string): ArenaMap {
  if (/\bfinal\b/i.test(label)) return FINAL_ARENA;
  const cleanLabel = label.replace(/\s*·\s*replay$/i, '').trim();
  const idx = hashSeed(`${ids[0]}:${ids[1]}:${cleanLabel}`) % REGULAR_ARENAS.length;
  return REGULAR_ARENAS[idx];
}
