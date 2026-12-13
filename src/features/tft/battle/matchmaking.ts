// Pareamento de rodadas do T-Fight TFT (4 a 12 jogadores, ou qualquer quantidade viva):
// Quando o número de jogadores vivos é ímpar (ex.: 5, 7, 11, ou após eliminações),
// o jogador que sobra enfrenta um Clone ("👻 Fantasma") do tabuleiro de outro jogador vivo.
// O dono original do Fantasma NÃO perde HP se o Fantasma perder!

import { hashSeed, mulberry32 } from '../../../core/rng';

export interface RoundPairing {
  /** Jogador principal deste confronto (sempre real). */
  a: string;
  /** Oponente deste confronto (real quando bIsGhost=false; dono do clone quando bIsGhost=true). */
  b: string;
  /** True quando `a` está enfrentando uma cópia Fantasma do tabuleiro de `b`. */
  bIsGhost: boolean;
}

export interface PlayerMatchup {
  opponentId: string;
  /** True quando este jogador está lutando contra o Fantasma do oponente (dono não perde HP). */
  againstGhost: boolean;
}

/**
 * Sorteia os confrontos da rodada para todos os jogadores vivos.
 * - Com número par (2, 4, 6, ..., 12): todos duelam PvP 1v1.
 * - Com número ímpar (3, 5, 7, ..., 11): forma pares reais e o último enfrenta um 👻 Fantasma.
 */
export function pairRoundMatchups(
  aliveIds: readonly string[],
  seed: number,
  lastOpponent?: ReadonlyMap<string, string>,
): RoundPairing[] {
  if (aliveIds.length < 2) return [];

  const rng = mulberry32(hashSeed(`tft-pair:${seed}:${aliveIds.join(',')}`));
  const shuffled = [...aliveIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Tentativa leve de evitar revanche imediata quando há 4+ vivos
  if (lastOpponent && shuffled.length >= 4) {
    for (let i = 0; i + 1 < shuffled.length; i += 2) {
      if (lastOpponent.get(shuffled[i]) === shuffled[i + 1]) {
        const swapIdx = (i + 2) % (shuffled.length - (shuffled.length % 2));
        if (swapIdx !== i && swapIdx !== i + 1) {
          [shuffled[i + 1], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[i + 1]];
        }
      }
    }
  }

  const pairings: RoundPairing[] = [];
  const pairedLimit = shuffled.length - (shuffled.length % 2);
  for (let i = 0; i < pairedLimit; i += 2) {
    pairings.push({ a: shuffled[i], b: shuffled[i + 1], bIsGhost: false });
  }

  // Número ímpar: o jogador restante enfrenta um 👻 Fantasma de outro jogador vivo
  if (shuffled.length % 2 === 1) {
    const oddId = shuffled[shuffled.length - 1];
    const candidates = shuffled.slice(0, pairedLimit);
    const prevOpp = lastOpponent?.get(oddId);
    const preferred = candidates.filter((id) => id !== prevOpp);
    const pool = preferred.length > 0 ? preferred : candidates;
    const ghostOwner = pool[Math.floor(rng() * pool.length)];
    pairings.push({ a: oddId, b: ghostOwner, bIsGhost: true });
  }

  return pairings;
}

/** Encontra o confronto de um jogador específico na rodada atual. */
export function findMatchupFor(pairings: readonly RoundPairing[], playerId: string): PlayerMatchup | null {
  for (const p of pairings) {
    if (p.a === playerId) return { opponentId: p.b, againstGhost: p.bIsGhost };
    if (!p.bIsGhost && p.b === playerId) return { opponentId: p.a, againstGhost: false };
  }
  return null;
}
