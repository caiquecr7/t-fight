// Matemática do tabuleiro hexagonal (7 colunas x 6 linhas, pointy-top odd-r).
// Linhas 0..2 = lado inimigo (norte, z < 0); Linhas 3..5 = lado do jogador (sul, z > 0).

export const HEX_COLS = 7;
export const HEX_ROWS = 6;
export const PLAYER_ROW_START = 3;

export const HEX_RADIUS = 1.05;
export const HEX_WIDTH = Math.sqrt(3) * HEX_RADIUS;
export const HEX_ROW_STEP = 1.5 * HEX_RADIUS;

export interface HexCoord {
  col: number;
  row: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

export const hexKey = (c: HexCoord) => `${c.col},${c.row}`;
export const sameHex = (a: HexCoord, b: HexCoord) => a.col === b.col && a.row === b.row;

export function inBounds(c: HexCoord): boolean {
  return c.col >= 0 && c.col < HEX_COLS && c.row >= 0 && c.row < HEX_ROWS;
}

export function isPlayerHex(c: HexCoord): boolean {
  return inBounds(c) && c.row >= PLAYER_ROW_START;
}

/** Converte (col, row) odd-r para coordenadas axiais (q, r) para distância exata. */
export function offsetToAxial(c: HexCoord): { q: number; r: number } {
  const q = c.col - Math.floor((c.row - (c.row & 1)) / 2);
  return { q, r: c.row };
}

/** Distância em número de hexágonos entre duas casas. */
export function hexDistance(a: HexCoord, b: HexCoord): number {
  const aa = offsetToAxial(a);
  const bb = offsetToAxial(b);
  const dq = aa.q - bb.q;
  const dr = aa.r - bb.r;
  const ds = -aa.q - aa.r - (-bb.q - bb.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

const EVEN_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

const ODD_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 1],
];

export function hexNeighbors(c: HexCoord): HexCoord[] {
  const dirs = (c.row & 1) === 1 ? ODD_DIRS : EVEN_DIRS;
  const out: HexCoord[] = [];
  for (const [dc, dr] of dirs) {
    const n = { col: c.col + dc, row: c.row + dr };
    if (inBounds(n)) out.push(n);
  }
  return out;
}

/** Posição no plano XZ (3D) centrada na origem (0, 0). */
export function hexToWorld(c: HexCoord): Vec2 {
  const totalW = (HEX_COLS - 0.5) * HEX_WIDTH;
  const totalH = (HEX_ROWS - 1) * HEX_ROW_STEP;
  const x = (c.col + (c.row & 1) * 0.5) * HEX_WIDTH - totalW / 2;
  const z = c.row * HEX_ROW_STEP - totalH / 2;
  return { x, z };
}

/** Encontra o hexágono mais próximo de um ponto (x, z) no mundo 3D. */
export function worldToHex(x: number, z: number): HexCoord | null {
  let best: HexCoord | null = null;
  let bestDist = Infinity;
  for (let row = 0; row < HEX_ROWS; row++) {
    for (let col = 0; col < HEX_COLS; col++) {
      const p = hexToWorld({ col, row });
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = { col, row };
      }
    }
  }
  return best && bestDist <= HEX_RADIUS * 1.15 ? best : null;
}

/**
 * Próximo passo livre em direção ao alvo usando BFS (desvia de unidades paradas).
 * Retorna o próximo hexágono adjacente livre, ou null se estiver cercado.
 */
export function nextStepToward(from: HexCoord, goal: HexCoord, blocked: Set<string>): HexCoord | null {
  if (sameHex(from, goal)) return null;
  const startKey = hexKey(from);
  const goalKey = hexKey(goal);
  const queue: HexCoord[] = [from];
  const parent = new Map<string, HexCoord | null>([[startKey, null]]);

  let bestFallback: HexCoord | null = null;
  let bestFallbackDist = hexDistance(from, goal);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const neighbors = hexNeighbors(cur);
    // Ordena vizinhos pelo mais próximo do alvo para caminhos naturais.
    neighbors.sort((a, b) => hexDistance(a, goal) - hexDistance(b, goal));
    for (const n of neighbors) {
      const k = hexKey(n);
      if (k === goalKey) {
        // Reconstrói o primeiro passo saindo de `from`.
        let step: HexCoord = cur;
        if (sameHex(step, from)) return null;
        while (true) {
          const p = parent.get(hexKey(step));
          if (!p || sameHex(p, from)) return step;
          step = p;
        }
      }
      if (blocked.has(k) || parent.has(k)) continue;
      parent.set(k, cur);
      queue.push(n);

      const d = hexDistance(n, goal);
      if (sameHex(cur, from) && d < bestFallbackDist) {
        bestFallbackDist = d;
        bestFallback = n;
      }
    }
  }

  // Se o caminho exato até o alvo está totalmente bloqueado, tenta se aproximar pelo vizinho livre mais próximo.
  if (bestFallback) return bestFallback;
  const freeAdj = hexNeighbors(from).filter((n) => !blocked.has(hexKey(n)));
  if (freeAdj.length === 0) return null;
  freeAdj.sort((a, b) => hexDistance(a, goal) - hexDistance(b, goal));
  return hexDistance(freeAdj[0], goal) <= hexDistance(from, goal) ? freeAdj[0] : null;
}
