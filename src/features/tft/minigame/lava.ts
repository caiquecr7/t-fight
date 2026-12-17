// Motor compartilhado (Online até 12 jogadores + Offline com bots) do Minigame 3D "O CHÃO É LAVA" (estilo Fall Guys Hex-a-Gone):
// - 10 camadas empilhadas de hexágonos neon suspensas lá no alto sobre um mar de lava derretida!
// - Intro chamativa (1,8s) → Câmera 3D ao vivo centralizada NO SEU BONECO no 10º andar + contagem regressiva de 5 segundos!
// - TODOS os jogadores da sala participam — inclusive ELIMINADOS!
// - Se um eliminado vencer em 1º lugar: RENASCE na partida com 30 HP + 50 de ouro!
// - Se um jogador vivo vencer: leva Duplicador Duplo (x2!) + Item Combinado + 10g!

import { hashSeed, mulberry32 } from '../../../core/rng';
import { rollComboItemDrop, type ItemId } from '../battle/items';

export const LAVA_INTRO_BANNER_MS = 1_800;
export const LAVA_COUNTDOWN_MS = 5_000;
export const LAVA_INTRO_MS = LAVA_INTRO_BANNER_MS + LAVA_COUNTDOWN_MS;
export const LAVA_PLAY_MS = 75_000;
export const LAVA_REVEAL_MS = 6_000;

/** Tempo entre alguém pisar num hexágono e ele cair na lava (650ms). */
export const LAVA_TILE_WARN_MS = 650;
/** Carência inicial após o "VAI!" (1,4s) antes dos hexágonos de spawn começarem a rachar sozinhos. */
export const LAVA_SPAWN_GRACE_MS = 1_400;
/** Intervalo de tick dos bots no servidor/offline. */
export const LAVA_BOT_TICK_MS = 110;

export const LAVA_HEX_R = 1.05;
export const LAVA_FLOOR_COUNT = 10;
export const LAVA_FLOOR_GAP = 3.2;

/**
 * 10 camadas empilhadas de cima para baixo:
 * Índice 0 = 10º andar (topo, y = 28.8) ... Índice 9 = 1º andar (último chão, y = 0.0)!
 */
export const LAVA_FLOOR_Y: readonly number[] = Array.from(
  { length: LAVA_FLOOR_COUNT },
  (_, i) => Math.round((LAVA_FLOOR_COUNT - 1 - i) * LAVA_FLOOR_GAP * 10) / 10,
);

/** Paleta vibrante estilo Fall Guys para cada uma das 10 camadas (do topo ciano até a base carmesim/dourada). */
export const LAVA_FLOOR_COLORS: readonly number[] = [
  0x22d3ee, // 10º andar (Topo): Ciano Neon
  0x38bdf8, // 9º andar: Azul Celeste
  0x6366f1, // 8º andar: Índigo
  0xa855f7, // 7º andar: Roxo
  0xd946ef, // 6º andar: Fúcsia
  0xec4899, // 5º andar: Pink
  0xf43f5e, // 4º andar: Rosa Coral
  0xf97316, // 3º andar: Laranja Vulcânico
  0xf59e0b, // 2º andar: Âmbar
  0xeab308, // 1º andar (Último chão!): Ouro Solar
];

export const LAVA_KILL_Y = -2.8;
export const LAVA_GRAVITY = 26;
export const LAVA_JUMP_VEL = 9.4;
export const LAVA_MOVE_SPEED = 5.6;

export const LAVA_RESURRECT_HP = 30;
export const LAVA_RESURRECT_GOLD = 50;

export type LavaStatus = 'intro' | 'playing' | 'reveal';

export interface LavaHexTile {
  key: string;
  floor: number;
  q: number;
  r: number;
  x: number;
  z: number;
  y: number;
}

export interface LavaReward {
  gold: number;
  items: ItemId[];
  resurrected: boolean;
  hpRestored: number;
}

export interface LavaPlayerState {
  id: string;
  nome: string;
  bot: boolean;
  charId: string;
  wasEliminated: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  rot: number;
  alive: boolean;
  diedAt: number | null;
  targetKey?: string | null;
  reward: LavaReward | null;
}

export interface TftLavaState {
  stage: number;
  status: LavaStatus;
  startedAt: number;
  deadline: number;
  nextBotTickAt: number | null;
  lastBotAt: number;
  seed: number;
  /** Mapa `floor:q:r` -> timestamp em que o primeiro jogador pisou (some após LAVA_TILE_WARN_MS). */
  brokenTiles: Record<string, number>;
  players: LavaPlayerState[];
}

export interface LavaStandingEntry {
  id: string;
  nome: string;
  bot: boolean;
  wasEliminated: boolean;
  alive: boolean;
  place: number;
  survivedSec: number | null;
  reward: LavaReward | null;
}

export interface TftLavaPublicView {
  stage: number;
  status: LavaStatus;
  startedAt: number;
  deadline: number;
  brokenTiles: Record<string, number>;
  players: Array<{
    id: string;
    nome: string;
    bot: boolean;
    charId: string;
    wasEliminated: boolean;
    x: number;
    y: number;
    z: number;
    rot: number;
    alive: boolean;
  }>;
  standings: LavaStandingEntry[];
  alivePrizeDesc: string;
}

// ============================================================================
// 1. GERAÇÃO DETERMINÍSTICA DAS 10 CAMADAS HEXAGONAIS
// ============================================================================

const SQRT3 = Math.sqrt(3);

function buildFloorTiles(floor: number, radius: number): LavaHexTile[] {
  const tiles: LavaHexTile[] = [];
  const y = LAVA_FLOOR_Y[floor];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      const x = LAVA_HEX_R * (SQRT3 * q + (SQRT3 / 2) * r);
      const z = LAVA_HEX_R * (1.5 * r);
      tiles.push({ key: `${floor}:${q}:${r}`, floor, q, r, x, z, y });
    }
  }
  return tiles;
}

/**
 * 10 camadas empilhadas:
 * - Andares 0..8 (10º ao 2º andar): raio 3 (37 hexágonos cada = 333 placas)
 * - Andar 9 (1º andar, último chão antes da lava!): raio 4 (61 hexágonos)
 * Total = 394 placas (desenhadas em 1 ÚNICO InstancedMesh na GPU → 60–120 FPS!).
 */
export const LAVA_TILES_BY_FLOOR: readonly (readonly LavaHexTile[])[] = Array.from(
  { length: LAVA_FLOOR_COUNT },
  (_, fl) => buildFloorTiles(fl, fl === LAVA_FLOOR_COUNT - 1 ? 4 : 3),
);
export const LAVA_TILES: readonly LavaHexTile[] = LAVA_TILES_BY_FLOOR.flat();
export const LAVA_TILE_MAP = new Map<string, LavaHexTile>(LAVA_TILES.map((t) => [t.key, t]));

/** Retorna o índice da camada (0 = topo 10º andar ... 9 = base 1º andar) mais próxima de uma altura `y`. */
export function lavaFloorIndexForY(y: number): number {
  const raw = Math.round((LAVA_FLOOR_Y[0] - y) / LAVA_FLOOR_GAP);
  return Math.max(0, Math.min(LAVA_FLOOR_COUNT - 1, raw));
}

/** Número humano do andar (10 = topo, 1 = último chão). */
export function lavaFloorNumberForY(y: number): number {
  return LAVA_FLOOR_COUNT - lavaFloorIndexForY(y);
}

/** Verifica se uma placa ainda sustenta o peso (intacta, em carência de spawn, ou ainda piscando no aviso de 650ms). */
export function isLavaTileSolid(brokenTiles: Readonly<Record<string, number>>, key: string, now: number): boolean {
  const t0 = brokenTiles[key];
  if (t0 === undefined) return true;
  return now < t0 + LAVA_TILE_WARN_MS;
}

/** Encontra a placa hexagonal sob (x, z) em um dado andar (se houver e estiver sólida). */
export function findSolidTileAt(
  floor: number,
  x: number,
  z: number,
  brokenTiles: Readonly<Record<string, number>>,
  now: number,
): LavaHexTile | null {
  const list = LAVA_TILES_BY_FLOOR[floor];
  if (!list) return null;
  let best: LavaHexTile | null = null;
  let bestD2 = (LAVA_HEX_R * 0.96) ** 2;
  for (let i = 0; i < list.length; i++) {
    const tile = list[i];
    const dx = x - tile.x;
    const dz = z - tile.z;
    const d2 = dx * dx + dz * dz;
    if (d2 <= bestD2 && isLavaTileSolid(brokenTiles, tile.key, now)) {
      bestD2 = d2;
      best = tile;
    }
  }
  return best;
}

// ============================================================================
// 2. CICLO DE VIDA & RESSURREIÇÃO
// ============================================================================

export function lavaAlivePrizeDesc(): string {
  return '🧬 Duplicador Duplo (x2!) + Item Combinado + 🪙 10g';
}

export function createLavaState(opts: {
  stage: number;
  players: Array<{ id: string; nome: string; bot: boolean; charId: string; wasEliminated: boolean }>;
  seed: number;
  now: number;
}): TftLavaState {
  // Espalha os até 12 jogadores num anel bem distribuído lá no 10º ANDAR (topo, y = 28.8)!
  const upperRing = LAVA_TILES_BY_FLOOR[0].filter((t) => Math.hypot(t.x, t.z) >= LAVA_HEX_R * 2.1);
  const n = Math.max(1, opts.players.length);
  const usedKeys = new Set<string>();

  const players: LavaPlayerState[] = opts.players.map((p, i) => {
    const targetAng = (i / n) * Math.PI * 2;
    let spawn = upperRing[0] ?? LAVA_TILES_BY_FLOOR[0][0];
    let bestScore = Infinity;
    for (const tile of upperRing) {
      if (usedKeys.has(tile.key)) continue;
      const ang = Math.atan2(tile.z, tile.x);
      let diff = Math.abs(ang - targetAng);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < bestScore) {
        bestScore = diff;
        spawn = tile;
      }
    }
    usedKeys.add(spawn.key);
    return {
      id: p.id,
      nome: p.nome,
      bot: p.bot,
      charId: p.charId,
      wasEliminated: p.wasEliminated,
      x: spawn.x,
      y: LAVA_FLOOR_Y[0],
      z: spawn.z,
      vy: 0,
      rot: Math.atan2(-spawn.x, -spawn.z),
      alive: true,
      diedAt: null,
      targetKey: null,
      reward: null,
    };
  });

  return {
    stage: opts.stage,
    status: 'intro',
    startedAt: opts.now,
    deadline: opts.now + LAVA_INTRO_MS,
    nextBotTickAt: null,
    lastBotAt: opts.now,
    seed: opts.seed,
    brokenTiles: {},
    players,
  };
}

export function startLavaPlaying(state: TftLavaState, now: number) {
  if (state.status !== 'intro') return;
  state.status = 'playing';
  state.startedAt = now;
  state.deadline = now + LAVA_PLAY_MS;
  state.lastBotAt = now;
  state.nextBotTickAt = state.players.some((p) => p.bot) ? now + LAVA_BOT_TICK_MS : null;
  // Dá 1,4s de carência no hexágono de spawn para todos reagirem após o "VAI!" antes do chão começar a cair!
  const spawnBreakAt = now + LAVA_SPAWN_GRACE_MS;
  for (const p of state.players) {
    const tile = findSolidTileAt(0, p.x, p.z, state.brokenTiles, now);
    if (tile && state.brokenTiles[tile.key] === undefined) {
      state.brokenTiles[tile.key] = spawnBreakAt;
    }
  }
}

export function sortLavaPlayers(players: readonly LavaPlayerState[]): LavaPlayerState[] {
  return players.slice().sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (a.alive && b.alive) return b.y - a.y || a.nome.localeCompare(b.nome);
    return (b.diedAt ?? 0) - (a.diedAt ?? 0);
  });
}

export function revealLava(state: TftLavaState, now: number) {
  if (state.status === 'reveal') return;
  state.status = 'reveal';
  state.deadline = now + LAVA_REVEAL_MS;
  state.nextBotTickAt = null;

  const ranked = sortLavaPlayers(state.players);
  const winner = ranked[0];
  if (!winner) return;

  const rng = mulberry32(hashSeed(`lava-rew:${state.seed}:${state.stage}:${winner.id}`));
  if (winner.wasEliminated) {
    winner.reward = {
      gold: LAVA_RESURRECT_GOLD,
      items: [],
      resurrected: true,
      hpRestored: LAVA_RESURRECT_HP,
    };
  } else {
    winner.reward = {
      gold: 10,
      items: ['duplicador_duplo', rollComboItemDrop(rng)],
      resurrected: false,
      hpRestored: 0,
    };
  }
}

/** Aplica um pacote leve de movimento/salto enviado por um jogador humano (~12–15 Hz). */
export function applyLavaPlayerMove(
  state: TftLavaState,
  playerId: string,
  input: { x: number; y: number; z: number; rot: number; alive: boolean; steppedKey?: string | null },
  now: number,
): boolean {
  if (state.status !== 'playing') return false;
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || p.bot || !p.alive) return false;

  const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
  const maxY = LAVA_FLOOR_Y[0] + 6;
  p.x = clamp(input.x, -12, 12);
  p.y = clamp(input.y, -6, maxY);
  p.z = clamp(input.z, -12, 12);
  p.rot = Number.isFinite(input.rot) ? input.rot : p.rot;

  if (input.steppedKey && LAVA_TILE_MAP.has(input.steppedKey)) {
    const existing = state.brokenTiles[input.steppedKey];
    if (existing === undefined || existing > now) {
      const tile = LAVA_TILE_MAP.get(input.steppedKey)!;
      // Pequena checagem anti-grief de distância para só quebrar onde o boneco realmente pisou
      if (Math.hypot(p.x - tile.x, p.z - tile.z) <= LAVA_HEX_R * 2.15 && Math.abs(p.y - tile.y) <= 1.4) {
        if (existing === undefined || now >= state.startedAt + 400) {
          state.brokenTiles[input.steppedKey] = existing !== undefined ? Math.min(existing, now) : now;
        }
      }
    }
  }

  if (!input.alive || p.y <= LAVA_KILL_Y) {
    p.alive = false;
    p.y = LAVA_KILL_Y - 0.6;
    p.diedAt = now;
  }

  // Se sobrou apenas 1 vivo (ou 0), encerra imediatamente e coroa o vencedor!
  const aliveCount = state.players.filter((x) => x.alive).length;
  if (aliveCount <= 1 && state.players.length > 1) {
    revealLava(state, now);
  }
  return true;
}

/** IA divertida dos bots correndo e pulando hexágonos pelas 10 camadas na arena 3D. */
function stepLavaBots(state: TftLavaState, now: number) {
  const dt = Math.max(0.02, Math.min(0.2, (now - state.lastBotAt) / 1000));
  state.lastBotAt = now;

  for (let i = 0; i < state.players.length; i++) {
    const b = state.players[i];
    if (!b.bot || !b.alive) continue;

    // Descobre em qual das 10 camadas o bot está agora
    const floor = lavaFloorIndexForY(b.y);
    const floorY = LAVA_FLOOR_Y[floor];
    const onGround = Math.abs(b.y - floorY) <= 0.16 && b.vy <= 0;
    const under = onGround ? findSolidTileAt(floor, b.x, b.z, state.brokenTiles, now) : null;

    if (under && (state.brokenTiles[under.key] === undefined || (state.brokenTiles[under.key] > now && now >= state.startedAt + 450))) {
      state.brokenTiles[under.key] = now;
    }

    // Escolhe placa alvo intacta mais próxima na mesma camada (evita placas prestes a cair!)
    let target = b.targetKey ? LAVA_TILE_MAP.get(b.targetKey) ?? null : null;
    if (
      !target ||
      target.floor !== floor ||
      !isLavaTileSolid(state.brokenTiles, target.key, now + 220) ||
      Math.hypot(target.x - b.x, target.z - b.z) < 0.44
    ) {
      const candidates = LAVA_TILES_BY_FLOOR[floor].filter(
        (t) => isLavaTileSolid(state.brokenTiles, t.key, now + 260) && Math.hypot(t.x - b.x, t.z - b.z) > 0.5,
      );
      if (candidates.length > 0) {
        const rng = mulberry32(hashSeed(`lbot:${state.seed}:${b.id}:${Math.floor(now / 150)}`));
        candidates.sort((t1, t2) => {
          const s1 = (state.brokenTiles[t1.key] === undefined ? 0 : 1.9) + Math.hypot(t1.x - b.x, t1.z - b.z);
          const s2 = (state.brokenTiles[t2.key] === undefined ? 0 : 1.9) + Math.hypot(t2.x - b.x, t2.z - b.z);
          return s1 - s2;
        });
        const pickIdx = Math.min(candidates.length - 1, Math.floor(rng() * Math.min(3, candidates.length)));
        target = candidates[pickIdx];
        b.targetKey = target.key;
      } else {
        target = null;
        b.targetKey = null;
      }
    }

    if (target) {
      const dx = target.x - b.x;
      const dz = target.z - b.z;
      const dist = Math.hypot(dx, dz) || 1;
      const speed = LAVA_MOVE_SPEED * 0.85;
      const step = Math.min(dist, speed * dt);
      b.x += (dx / dist) * step;
      b.z += (dz / dist) * step;
      b.rot = Math.atan2(dx, dz);

      // Pula se houver buraco no caminho!
      if (under && onGround && dist > LAVA_HEX_R * 1.48) {
        b.vy = LAVA_JUMP_VEL * 0.94;
      }
    }

    // Gravidade e pouso em qualquer uma das 10 camadas abaixo
    const prevY = b.y;
    const groundedNow = onGround && Boolean(under) && b.vy <= 0;
    if (!groundedNow) {
      b.vy -= LAVA_GRAVITY * dt;
      b.y += b.vy * dt;
      if (b.vy <= 0) {
        for (let fl = 0; fl < LAVA_FLOOR_COUNT; fl++) {
          const fy = LAVA_FLOOR_Y[fl];
          if (prevY >= fy - 0.08 && b.y <= fy) {
            const landTile = findSolidTileAt(fl, b.x, b.z, state.brokenTiles, now);
            if (landTile) {
              b.y = fy;
              b.vy = 0;
              if (state.brokenTiles[landTile.key] === undefined) state.brokenTiles[landTile.key] = now;
              break;
            }
          }
        }
      }
    }

    if (b.y <= LAVA_KILL_Y) {
      b.alive = false;
      b.diedAt = now;
    }
  }
}

export function stepLavaState(
  state: TftLavaState,
  now: number,
): { changed: boolean; justStarted: boolean; justRevealed: boolean; finished: boolean } {
  if (state.status === 'intro') {
    if (now >= state.deadline) {
      startLavaPlaying(state, now);
      return { changed: true, justStarted: true, justRevealed: false, finished: false };
    }
    return { changed: false, justStarted: false, justRevealed: false, finished: false };
  }

  if (state.status === 'playing') {
    let changed = false;
    if (state.nextBotTickAt !== null && now >= state.nextBotTickAt && now < state.deadline) {
      stepLavaBots(state, now);
      state.nextBotTickAt = now + LAVA_BOT_TICK_MS;
      changed = true;
    }
    const aliveCount = state.players.filter((p) => p.alive).length;
    if (now >= state.deadline || (aliveCount <= 1 && state.players.length > 1)) {
      revealLava(state, now);
      return { changed: true, justStarted: false, justRevealed: true, finished: false };
    }
    return { changed, justStarted: false, justRevealed: false, finished: false };
  }

  if (now >= state.deadline) {
    return { changed: true, justStarted: false, justRevealed: false, finished: true };
  }
  return { changed: false, justStarted: false, justRevealed: false, finished: false };
}

export function toPublicLavaView(state: TftLavaState): TftLavaPublicView {
  const ranked = sortLavaPlayers(state.players);
  const standings: LavaStandingEntry[] = ranked.map((p, i) => ({
    id: p.id,
    nome: p.nome,
    bot: p.bot,
    wasEliminated: p.wasEliminated,
    alive: p.alive,
    place: i + 1,
    survivedSec:
      state.status === 'intro'
        ? null
        : p.alive
          ? null
          : p.diedAt !== null
            ? Math.max(0, Math.round(((p.diedAt - state.startedAt) / 1000) * 10) / 10)
            : 0,
    reward: p.reward ? { ...p.reward, items: p.reward.items.slice() } : null,
  }));

  return {
    stage: state.stage,
    status: state.status,
    startedAt: state.startedAt,
    deadline: state.deadline,
    brokenTiles: { ...state.brokenTiles },
    players: state.players.map((p) => ({
      id: p.id,
      nome: p.nome,
      bot: p.bot,
      charId: p.charId,
      wasEliminated: p.wasEliminated,
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      z: Math.round(p.z * 100) / 100,
      rot: Math.round(p.rot * 100) / 100,
      alive: p.alive,
    })),
    standings,
    alivePrizeDesc: lavaAlivePrizeDesc(),
  };
}
