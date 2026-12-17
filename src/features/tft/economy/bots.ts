// Geração de times de teste (jogador + banco + bots oponentes) usando o catálogo real de personagens do T-Fight.

import type { Character } from '../../../core/characters';
import { hashSeed, mulberry32 } from '../../../core/rng';
import type { BenchPiece, PlacedPiece, StarLevel } from '../battle/engine';
import type { HexCoord } from '../battle/hex';

export const BOT_OPPONENTS = [
  'Bot Pirolla',
  'Bot Fresh',
  'Bot Discord',
  'Bot Capgemini',
  'Bot Red Dead',
  'Bot Motoca',
];

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Escolhe um elenco variado cobrindo diferentes classes para deixar a arena bem divertida. */
function pickBalancedRoster(pool: readonly Character[], count: number, rng: () => number): Character[] {
  const byClass = new Map<string, Character[]>();
  for (const c of pool) {
    const list = byClass.get(c.classe) ?? [];
    list.push(c);
    byClass.set(c.classe, list);
  }
  const classes = shuffle(['tanque', 'guerreiro', 'assassino', 'mago', 'curandeiro'], rng);
  const picked: Character[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < count; i++) {
    const cls = classes[i % classes.length];
    const candidates = shuffle(byClass.get(cls) ?? [], rng).filter((c) => !usedIds.has(c.id));
    const choice = candidates[0] ?? shuffle(pool, rng).find((c) => !usedIds.has(c.id));
    if (choice) {
      picked.push(choice);
      usedIds.add(choice.id);
    }
  }
  return picked;
}

const PLAYER_FRONT_HEXES: HexCoord[] = [
  { col: 2, row: 3 },
  { col: 4, row: 3 },
  { col: 3, row: 3 },
  { col: 1, row: 3 },
  { col: 5, row: 3 },
  { col: 0, row: 3 },
  { col: 6, row: 3 },
  { col: 3, row: 4 },
  { col: 1, row: 4 },
  { col: 5, row: 4 },
];

const PLAYER_BACK_HEXES: HexCoord[] = [
  { col: 3, row: 5 },
  { col: 1, row: 5 },
  { col: 5, row: 5 },
  { col: 2, row: 4 },
  { col: 4, row: 4 },
  { col: 0, row: 5 },
  { col: 6, row: 5 },
  { col: 2, row: 5 },
  { col: 4, row: 5 },
  { col: 0, row: 4 },
  { col: 6, row: 4 },
];

const ENEMY_FRONT_HEXES: HexCoord[] = [
  { col: 2, row: 2 },
  { col: 4, row: 2 },
  { col: 3, row: 2 },
  { col: 1, row: 2 },
  { col: 5, row: 2 },
  { col: 0, row: 2 },
  { col: 6, row: 2 },
  { col: 3, row: 1 },
  { col: 1, row: 1 },
  { col: 5, row: 1 },
];

const ENEMY_BACK_HEXES: HexCoord[] = [
  { col: 3, row: 0 },
  { col: 1, row: 0 },
  { col: 5, row: 0 },
  { col: 2, row: 1 },
  { col: 4, row: 1 },
  { col: 0, row: 0 },
  { col: 6, row: 0 },
  { col: 2, row: 0 },
  { col: 4, row: 0 },
  { col: 0, row: 1 },
  { col: 6, row: 1 },
];

function placeSmart(
  chars: Character[],
  frontSlots: HexCoord[],
  backSlots: HexCoord[],
  prefix: string,
  _level: number,
  rng: () => number,
): PlacedPiece[] {
  const used = new Set<string>();
  const keyOf = (h: HexCoord) => `${h.col},${h.row}`;
  const takeFirstFree = (list: HexCoord[]): HexCoord | null => {
    for (const h of list) {
      const k = keyOf(h);
      if (!used.has(k)) {
        used.add(k);
        return h;
      }
    }
    return null;
  };
  const allSlots = [...frontSlots, ...backSlots];

  return chars.map((char, idx) => {
    const isFront = char.classe === 'tanque' || char.classe === 'guerreiro';
    const hex =
      (isFront ? takeFirstFree(frontSlots) : takeFirstFree(backSlots)) ??
      takeFirstFree(allSlots) ??
      allSlots[idx % allSlots.length];

    // Todas as cartas começam em 0★ (sem estrela) e evoluem via cópias na loja!
    const stars: StarLevel = 0;
    return {
      uid: `${prefix}-${char.id}-${idx}-${Math.floor(rng() * 9999)}`,
      char,
      stars,
      progress: 0,
      hex: { ...hex },
    };
  });
}

export function placeCharsForSide(
  chars: readonly Character[],
  side: 0 | 1,
  prefix: string,
  level = 3,
  seed = 1,
): PlacedPiece[] {
  const rng = mulberry32(hashSeed(`place:${prefix}:${seed}`));
  return placeSmart(
    [...chars],
    side === 0 ? PLAYER_FRONT_HEXES : ENEMY_FRONT_HEXES,
    side === 0 ? PLAYER_BACK_HEXES : ENEMY_BACK_HEXES,
    prefix,
    level,
    rng,
  );
}

export function generatePlayerSetup(
  pool: readonly Character[],
  level: number,
  seed: number = Date.now(),
): { board: PlacedPiece[]; bench: BenchPiece[] } {
  const rng = mulberry32(hashSeed(`player:${level}:${seed}`));
  const totalNeeded = Math.min(pool.length, level + 5);
  const roster = pickBalancedRoster(pool, totalNeeded, rng);
  const boardChars = roster.slice(0, level);
  const benchChars = roster.slice(level, level + 5);

  const board = placeSmart(boardChars, PLAYER_FRONT_HEXES, PLAYER_BACK_HEXES, 'p', level, rng);
  const bench: BenchPiece[] = benchChars.map((char, idx) => ({
    uid: `b-${char.id}-${idx}-${Math.floor(rng() * 9999)}`,
    char,
    stars: 0,
    progress: 0,
  }));

  return { board, bench };
}

export function generateBotTeam(
  pool: readonly Character[],
  level: number,
  seed: number = Date.now(),
): { name: string; pieces: PlacedPiece[] } {
  const rng = mulberry32(hashSeed(`bot:${level}:${seed}`));
  const name = BOT_OPPONENTS[Math.floor(rng() * BOT_OPPONENTS.length)];
  const roster = pickBalancedRoster(pool, Math.min(pool.length, level), rng);
  const pieces = placeSmart(roster, ENEMY_FRONT_HEXES, ENEMY_BACK_HEXES, 'e', level, rng);
  return { name, pieces };
}
