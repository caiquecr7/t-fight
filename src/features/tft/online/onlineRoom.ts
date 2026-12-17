// Motor de Partida Online Multiplayer do T-Fight TFT 3D (JSON-serializável para Node & Cloudflare Durable Objects).
// Controla: Leilão Inicial sincronizado -> Preparação com Timer (50s/60s) -> Combate 3D determinístico por seed ->
// 👻 Fantasma automático em número ímpar -> Escolhas de Super Poder ★★★ -> Scouting ao vivo -> Campeão!

import type { Character } from '../../../core/characters';
import {
  autoCompleteLiarsDraft,
  callLiarsBluff,
  createLiarsDraft,
  finalizeLiarsDraft,
  markLiarsTutorialReady,
  openLiarsTutorial,
  placeLiarsBid,
  setLiarsPlayerExpression,
  skipCardIntroStage,
  stepLiarsDraft,
  toPublicLiarsDraftView,
  type CaretaId,
  type LiarsExpressionInput,
  type TftLiarsDraftPublicView,
  type TftLiarsDraftState,
} from '../economy/liarsDraft';
import { placeCharsForSide } from '../economy/bots';
import {
  addXp,
  computePlayerDamage,
  computeRoundIncome,
  countCopiesInPlay,
  rivalCopies,
  firstFreePlayerHex,
  moverNoBanco,
  placeBought,
  type BuyDestination,
  normalizarSlotsBanco,
  ordenarBanco,
  resolveAutoMerges,
  rollShop,
  runBotPrepTurn,
  sellValueOf,
  stageOfRound,
  TFT_BENCH_SLOTS,
  TFT_MAX_LEVEL,
  TFT_PASSIVE_XP,
  TFT_POST_AUCTION_BONUS,
  TFT_REROLL_COST,
  TFT_XP_COST,
  TFT_XP_GAIN,
  updateStreak,
  wouldMergeOnBuy,
  type BotMatchPlayer,
  type IncomeBreakdown,
  type ShopSlot,
} from '../economy/economy';
import {
  createBattleState,
  extractTeamDamageRecap,
  stepBattle,
  type BattlePowerEvent,
  type BenchPiece,
  type LastFightRecap,
  type PlacedPiece,
  type TeamSide,
  type UnitDamageEntry,
} from '../battle/engine';
import { HEX_COLS, HEX_ROWS, isPlayerHex, sameHex, type HexCoord } from '../battle/hex';
import { pairRoundMatchups, type RoundPairing } from '../battle/matchmaking';
import { equipItem, mergeInBag, isConsumableItem, ITEM_INVENTORY_MAX, rollRoundItemDrops, type ItemId } from '../battle/items';
import { applyConsumableItem } from '../battle/consumables';
import { hashSeed, mulberry32 } from '../../../core/rng';
import { buildPveEncounter, rollPveReward, stageEventFor, type PveEncounterInfo, type PveReward } from '../battle/pve';
import { rollAwakeningChoices, SUPER_POWERS, type MatchPowerMap, type PowerId } from '../battle/powers';
import {
  createContextoState,
  revealContexto,
  startContextoPlaying,
  stepContextoState,
  submitContextoGuess,
  toPublicContextoView,
  type TftContextoPublicView,
  type TftContextoState,
} from '../minigame/contexto';
import {
  applyLavaPlayerMove,
  createLavaState,
  LAVA_RESURRECT_GOLD,
  LAVA_RESURRECT_HP,
  revealLava,
  startLavaPlaying,
  stepLavaState,
  toPublicLavaView,
  type TftLavaPublicView,
  type TftLavaState,
} from '../minigame/lava';

export type TftOnlineSubfase = 'leilao' | 'prep' | 'combat' | 'minigame' | 'fim';

export interface TftPendingAwakening {
  char: Character;
  options: PowerId[];
}

export interface TftRoundOutcome {
  won: boolean;
  dmg: number;
  oppName: string;
  againstGhost: boolean;
  income: IncomeBreakdown;
  /** Preenchido após encontro PvE (Monstros / Dragão) para mostrar o saque ganho! */
  pveReward?: PveReward | null;
}

export interface TftOnlinePlayer {
  id: string;
  nome: string;
  bot: boolean;
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number;
  eliminated: boolean;
  eliminatedOrder: number;
  ready: boolean;
  board: PlacedPiece[];
  bench: BenchPiece[];
  shop: ShopSlot[];
  shopLocked: boolean;
  powers: MatchPowerMap;
  pendingAwakenings: TftPendingAwakening[];
  /** Itens soltos no inventário (prateleira lateral). Privado: só o dono recebe na view. */
  items: ItemId[];
  lastResult: TftRoundOutcome | null;
  /** Dano por boneco na última luta deste jogador (para o hover estilo TFT do LoL). */
  lastFightRecap: LastFightRecap | null;
}

export interface TftOnlineCombatMatch {
  id: string;
  aId: string;
  bId: string;
  bIsGhost: boolean;
  seed: number;
  /** Tabuleiro do jogador A no lado de baixo (linhas 3..5). */
  boardA: PlacedPiece[];
  /** Tabuleiro do jogador B espelhado no lado de cima (linhas 0..2). */
  boardB: PlacedPiece[];
  powersA: MatchPowerMap;
  powersB: MatchPowerMap;
  /** Super Poderes ★★★ escolhidos com a luta em andamento (tick fixo de 1/60s). Entram na simulação do servidor e do cliente. */
  powerEvents: BattlePowerEvent[];
  winnerSide: TeamSide;
  survivors: number;
  dmg: number;
  durationSec: number;
  /** Preenchido em combates PvE (Monstros / Dragão) para calcular saque parcial e velocidade de abate. */
  isPve?: boolean;
  pveEnemiesKilled?: number;
  pveBossHpLostFrac?: number;
  /** Dano por unidade de cada lado nesta luta (usado ao gravar `lastFightRecap` no fim do combate). */
  recapA?: UnitDamageEntry[];
  recapB?: UnitDamageEntry[];
}

export interface TftOnlineState {
  subfase: TftOnlineSubfase;
  round: number;
  startHp: number;
  prepSec: number;
  lotMs: number;
  seed: number;
  matchRoster: Character[];
  draft: TftLiarsDraftState | null;
  players: TftOnlinePlayer[];
  pairings: RoundPairing[];
  combats: TftOnlineCombatMatch[];
  minigame: TftContextoState | null;
  /** Minigame 3D "O Chão é Lava" (WASD + ESPAÇO; TODOS os 12 jogam e eliminado pode renascer!). */
  lavaMinigame: TftLavaState | null;
  /** Encontro PvE ativo no fim do estágio (1-4 Monstros, 3-4 Dragão, 5-4 Hidra 3 Cabeças...). */
  pveEvent: PveEncounterInfo | null;
  usedContextoPuzzles: string[];
  phaseStartedAt: number;
  phaseDeadline: number | null;
  elimCounter: number;
  championId: string | null;
}

export interface TftOnlinePublicPlayer {
  id: string;
  nome: string;
  bot: boolean;
  hp: number;
  gold: number;
  level: number;
  xp: number;
  streak: number;
  eliminated: boolean;
  eliminatedOrder: number;
  ready: boolean;
  board: PlacedPiece[];
  bench: BenchPiece[];
  powers: MatchPowerMap;
  lastResult: TftRoundOutcome | null;
  lastFightRecap: LastFightRecap | null;
}

export interface TftOnlineView {
  subfase: TftOnlineSubfase;
  round: number;
  startHp: number;
  prepSec: number;
  matchRoster: Character[];
  liarsDraft: TftLiarsDraftPublicView | null;
  players: TftOnlinePublicPlayer[];
  /** Loja e escolhas ★★★ privadas apenas do jogador conectado. */
  meShop: ShopSlot[];
  meShopLocked: boolean;
  /** Inventário de itens soltos privado do jogador conectado. */
  meItems: ItemId[];
  mePendingAwakenings: TftPendingAwakeningsList;
  pairings: RoundPairing[];
  combats: TftOnlineCombatMatch[];
  minigame: TftContextoPublicView | null;
  lavaMinigame: TftLavaPublicView | null;
  pveEvent: PveEncounterInfo | null;
  phaseStartedAt: number;
  phaseDeadline: number | null;
  championId: string | null;
}

type TftPendingAwakeningsList = TftPendingAwakening[];

/** Espelha um tabuleiro de lado 0 (linhas 3..5) para lado 1 (linhas 0..2) ou vice-versa. */
export function mirrorBoardPieces(pieces: ReadonlyArray<PlacedPiece>, uidPrefix = ''): PlacedPiece[] {
  return pieces.map((p) => ({
    ...p,
    uid: uidPrefix ? `${uidPrefix}${p.uid}` : p.uid,
    hex: {
      col: HEX_COLS - 1 - p.hex.col,
      row: HEX_ROWS - 1 - p.hex.row,
    },
  }));
}

function liveInPlayFor(players: ReadonlyArray<TftOnlinePlayer>): Map<string, number> {
  const rosters: Array<ReadonlyArray<{ char: Character; stars: 0 | 1 | 2 | 3; progress?: number }>> = [];
  for (const p of players) {
    if (!p.eliminated) rosters.push(p.board, p.bench);
  }
  return countCopiesInPlay(rosters);
}

function unmaxedIdsFor(p: TftOnlinePlayer): Set<string> {
  return new Set([...p.board, ...p.bench].filter((x) => x.stars < 3).map((x) => x.char.id));
}

export function createTftOnlineState(opts: {
  entrants: Array<{ id: string; nome: string; bot: boolean }>;
  pool: readonly Character[];
  seed: number;
  now: number;
  lotMs: number;
  prepSec: number;
  startHp: number;
  skipAuction: boolean;
}): TftOnlineState {
  const draft = createLiarsDraft(opts.entrants, opts.pool, opts.seed, opts.now, opts.startHp);
  const state: TftOnlineState = {
    subfase: 'leilao',
    round: 1,
    startHp: opts.startHp,
    prepSec: opts.prepSec,
    lotMs: opts.lotMs,
    seed: opts.seed,
    matchRoster: draft.matchRoster,
    draft,
    players: [],
    pairings: [],
    combats: [],
    minigame: null,
    lavaMinigame: null,
    pveEvent: null,
    usedContextoPuzzles: [],
    phaseStartedAt: opts.now,
    phaseDeadline: null,
    elimCounter: 0,
    championId: null,
  };

  if (opts.skipAuction) {
    state.draft = autoCompleteLiarsDraft(draft, opts.pool);
    finishDraftAndStartPrep(state, opts.now, opts.pool);
  }

  return state;
}

function finishDraftAndStartPrep(s: TftOnlineState, now: number, pool: readonly Character[]) {
  if (!s.draft) return;
  if (!s.draft.done) {
    s.draft = finalizeLiarsDraft(s.draft, pool);
  }
  const d = s.draft;
  s.matchRoster = d.matchRoster;

  s.players = d.players.map((dp, i) => {
    const rawBoard = placeCharsForSide(
      dp.team.map((u) => u.char),
      0,
      `${dp.id}-`,
      3,
      i + 1,
    ).map((piece, idx) => ({
      ...piece,
      stars: dp.team[idx]?.stars ?? 0,
      progress: 0,
    }));

    const rawBench: BenchPiece[] = dp.benchCopies.map((c, bi) => ({
      uid: `${dp.id}-b0-${bi}-${c.id}`,
      char: c,
      stars: 0,
      progress: 0,
    }));

    const merged = resolveAutoMerges(rawBoard, rawBench);
    const p: TftOnlinePlayer = {
      id: dp.id,
      nome: dp.nome,
      bot: dp.bot,
      hp: dp.hp,
      gold: dp.gold + TFT_POST_AUCTION_BONUS,
      level: 3,
      xp: 0,
      streak: 0,
      eliminated: false,
      eliminatedOrder: 0,
      ready: false,
      board: merged.board,
      bench: merged.bench,
      shop: [],
      shopLocked: false,
      powers: {},
      pendingAwakenings: [],
      items: [],
      lastResult: null,
      lastFightRecap: null,
    };
    queueAwakeningsIfNeeded(p, merged.merged);
    return p;
  });

  const inPlay = liveInPlayFor(s.players);
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i];
    p.shop = rollShop(s.matchRoster, p.level, s.seed + 101 + i * 19, 1, rivalCopies(inPlay, [...p.board, ...p.bench]), unmaxedIdsFor(p));
  }

  s.pairings = pairRoundMatchups(
    s.players.map((p) => p.id),
    s.seed + 77,
  );
  s.subfase = 'prep';
  s.round = 1;
  s.draft = null;
  s.phaseStartedAt = now;
  // Rodada 1: 5s de Banner Alegre pré-carregando a Arena 3D + 5s na Arena travada antes da luta começar sozinha!
  s.phaseDeadline = now + 10_000;
}

/** Fecha o tutorial se só faltavam jogadores que ficaram offline (chamado quando alguém desconecta). */
export function releaseTftTutorialIfReady(s: TftOnlineState, now: number, onlineIds: ReadonlySet<string>): boolean {
  if (s.subfase !== 'leilao' || !s.draft?.tutorial.open) return false;
  const next = markLiarsTutorialReady(s.draft, '', now, false, onlineIds);
  if (next === s.draft || next.tutorial.open) return false;
  s.draft = next;
  return true;
}

export function tftNextWakeAt(s: TftOnlineState): number | null {
  if (s.subfase === 'leilao' && s.draft) {
    if (s.draft.tutorial.open) return null;
    const ts: number[] = [];
    if (s.draft.stageDeadline !== null) ts.push(s.draft.stageDeadline);
    if (s.draft.nextBotAt !== null) ts.push(s.draft.nextBotAt);
    return ts.length ? Math.min(...ts) : null;
  }
  if (s.subfase === 'minigame' && s.minigame) {
    const ts: number[] = [s.minigame.deadline];
    if (s.minigame.nextBotGuessAt !== null) ts.push(s.minigame.nextBotGuessAt);
    return Math.min(...ts);
  }
  if (s.subfase === 'minigame' && s.lavaMinigame) {
    const ts: number[] = [s.lavaMinigame.deadline];
    if (s.lavaMinigame.nextBotTickAt !== null) ts.push(s.lavaMinigame.nextBotTickAt);
    return Math.min(...ts);
  }
  if (s.subfase === 'prep' || s.subfase === 'combat') {
    return s.phaseDeadline;
  }
  return null;
}

/** Avança o relógio do estado TFT online. Retorna true se houve mudança de estado. */
export function stepTftOnline(s: TftOnlineState, now: number, pool: readonly Character[]): boolean {
  if (s.subfase === 'leilao' && s.draft) {
    if (s.draft.done) {
      finishDraftAndStartPrep(s, now, pool);
      return true;
    }
    const res = stepLiarsDraft(s.draft, pool, now);
    if (res.changed) {
      s.draft = res.state;
      if (s.draft.done) {
        finishDraftAndStartPrep(s, now, pool);
      }
      return true;
    }
    return false;
  }

  if (s.subfase === 'prep' && s.phaseDeadline !== null && now >= s.phaseDeadline) {
    startTftCombatRound(s, now);
    return true;
  }

  if (s.subfase === 'combat' && s.phaseDeadline !== null && now >= s.phaseDeadline) {
    finishCombatAndStartNextPrep(s, now);
    return true;
  }

  if (s.subfase === 'minigame' && s.minigame) {
    const res = stepContextoState(s.minigame, now);
    if (res.justStarted) {
      s.phaseStartedAt = s.minigame.startedAt;
      s.phaseDeadline = s.minigame.deadline;
    }
    if (res.justRevealed) {
      applyContextoRewardsOnline(s);
      s.phaseDeadline = s.minigame.deadline;
    }
    if (res.finished) {
      s.minigame = null;
      startNextPrepRound(s, now);
      return true;
    }
    return res.changed;
  }

  if (s.subfase === 'minigame' && s.lavaMinigame) {
    const res = stepLavaState(s.lavaMinigame, now);
    if (res.justStarted) {
      s.phaseStartedAt = s.lavaMinigame.startedAt;
      s.phaseDeadline = s.lavaMinigame.deadline;
    }
    if (res.justRevealed) {
      applyLavaRewardsOnline(s);
      s.phaseDeadline = s.lavaMinigame.deadline;
    }
    if (res.finished) {
      s.lavaMinigame = null;
      startNextPrepRound(s, now);
      return true;
    }
    return res.changed;
  }

  return false;
}

/** Simula a luta inteira (determinística) e devolve o resultado; `powerEvents` = escolhas de Super Poder feitas durante a luta. */
function simulateTftCombat(
  round: number,
  boardA: PlacedPiece[],
  boardB: PlacedPiece[],
  seed: number,
  powersA: MatchPowerMap,
  powersB: MatchPowerMap,
  powerEvents: BattlePowerEvent[],
) {
  const sim = createBattleState(boardA, boardB, seed, powersA, powersB, powerEvents);
  for (let step = 0; step < 10800 && !sim.finished; step++) {
    stepBattle(sim, 1 / 60);
  }
  const winnerSide: TeamSide = sim.winner ?? 0;
  const survivors = sim.units.filter((u) => u.alive && u.team === winnerSide).length;
  const dmg = computePlayerDamage(round, survivors);
  const enemies = sim.units.filter((u) => u.team === 1);
  const pveEnemiesKilled = enemies.filter((u) => !u.alive).length;
  const totalEnemyMax = enemies.reduce((acc, u) => acc + u.maxHp, 0);
  const totalEnemyLeft = enemies.reduce((acc, u) => acc + (u.alive ? u.hp : 0), 0);
  const pveBossHpLostFrac = totalEnemyMax > 0 ? Math.max(0, Math.min(1, (totalEnemyMax - totalEnemyLeft) / totalEnemyMax)) : 0;
  const recapA = extractTeamDamageRecap(sim, 0);
  const recapB = extractTeamDamageRecap(sim, 1);
  return { winnerSide, survivors, dmg, durationSec: Math.max(2, sim.elapsed), pveEnemiesKilled, pveBossHpLostFrac, recapA, recapB };
}

function startTftCombatRound(s: TftOnlineState, now: number) {
  // 1. Sem auto-escolha: o modal de Super Poder ★★★ fica aberto até o jogador escolher (vale mesmo com a luta rolando)
  for (const p of s.players) {
    if (p.eliminated) continue;
    p.ready = false;
  }

  // 2. Bots fazem turno de preparação SOMENTE a partir da Rodada 2 (na Rodada 1 todos lutam com o time puro do Bar!)
  if (s.round > 1) {
    const inPlay = liveInPlayFor(s.players);
    for (let i = 0; i < s.players.length; i++) {
      const p = s.players[i];
      if (!p.bot || p.eliminated) continue;
      const asBot: BotMatchPlayer = {
        id: p.id,
        nome: p.nome,
        hp: p.hp,
        gold: p.gold,
        level: p.level,
        xp: p.xp,
        streak: p.streak,
        eliminated: p.eliminated,
        eliminatedOrder: p.eliminatedOrder,
        board: mirrorBoardPieces(p.board),
        bench: p.bench,
        powers: p.powers,
      };
      const nextBot = runBotPrepTurn(asBot, inPlay, s.matchRoster, s.round, s.seed + s.round * 37 + i * 13);
      p.gold = nextBot.gold;
      p.level = nextBot.level;
      p.xp = nextBot.xp;
      p.board = mirrorBoardPieces(nextBot.board);
      p.bench = nextBot.bench;
      p.powers = nextBot.powers ?? p.powers;
    }
  }

  // 3. Simula deterministicamente todos os confrontos da rodada (PvE: cada vivo contra os Monstros/Dragão; PvP: duelos pareados)
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const combats: TftOnlineCombatMatch[] = [];
  let maxDuration = 6;

  if (s.pveEvent) {
    const alive = s.players.filter((p) => !p.eliminated);
    for (let i = 0; i < alive.length; i++) {
      const pA = alive[i];
      const boardA = pA.board.map((x) => ({ ...x, hex: { ...x.hex } }));
      const boardB = s.pveEvent.pieces.map((x) => ({ ...x, hex: { ...x.hex } }));
      const matchSeed = s.seed + s.round * 2029 + i * 113;

      const { winnerSide, survivors, durationSec, pveEnemiesKilled, pveBossHpLostFrac, recapA } = simulateTftCombat(
        s.round,
        boardA,
        boardB,
        matchSeed,
        pA.powers,
        {},
        [],
      );
      if (durationSec > maxDuration) maxDuration = durationSec;

      combats.push({
        id: `pve-s${s.pveEvent.stage}-${i}`,
        aId: pA.id,
        bId: 'pve',
        bIsGhost: false,
        seed: matchSeed,
        boardA,
        boardB,
        powersA: { ...pA.powers },
        powersB: {},
        powerEvents: [],
        winnerSide,
        survivors,
        dmg: 0, // Estilo TFT do LoL: perder pro PvE não tira HP de jogador!
        durationSec,
        isPve: true,
        pveEnemiesKilled,
        pveBossHpLostFrac,
        recapA,
      });
    }
  } else {
    for (let i = 0; i < s.pairings.length; i++) {
      const pair = s.pairings[i];
      const pA = byId.get(pair.a);
      const pB = byId.get(pair.b);
      if (!pA || !pB) continue;

      const boardA = pA.board.map((x) => ({ ...x, hex: { ...x.hex } }));
      const boardB = mirrorBoardPieces(pB.board, 'opp-');
      const matchSeed = s.seed + s.round * 1009 + i * 97;

      const { winnerSide, survivors, dmg, durationSec, recapA, recapB } = simulateTftCombat(
        s.round,
        boardA,
        boardB,
        matchSeed,
        pA.powers,
        pB.powers,
        [],
      );
      if (durationSec > maxDuration) maxDuration = durationSec;

      combats.push({
        id: `r${s.round}-${i}`,
        aId: pA.id,
        bId: pB.id,
        bIsGhost: pair.bIsGhost,
        seed: matchSeed,
        boardA,
        boardB,
        powersA: { ...pA.powers },
        powersB: { ...pB.powers },
        powerEvents: [],
        winnerSide,
        survivors,
        dmg,
        durationSec,
        recapA,
        recapB,
      });
    }
  }

  s.combats = combats;
  s.subfase = 'combat';
  s.phaseStartedAt = now;
  // Tempo de combate = luta mais longa + 4s para mostrar o banner de resultado com folga antes da próxima preparação
  s.phaseDeadline = now + Math.ceil(maxDuration + 4) * 1000;
}

function finishCombatAndStartNextPrep(s: TftOnlineState, now: number) {
  const byId = new Map(s.players.map((p) => [p.id, p]));

  // 0. Se acabou um combate PvE (Monstros 1-4 ou Boss Dragão 3-4+): ZERO dano no HP + entrega baús de loot + avança estágio!
  if (s.pveEvent) {
    const ev = s.pveEvent;
    let fastestWinnerId: string | null = null;
    if (ev.kind === 'dragon' || ev.kind === 'hydra') {
      const winners = s.combats.filter((c) => c.winnerSide === 0).sort((a, b) => a.durationSec - b.durationSec);
      fastestWinnerId = winners[0]?.aId ?? null;
    }

    for (const c of s.combats) {
      const pA = byId.get(c.aId);
      if (!pA || pA.eliminated) continue;
      const won = c.winnerSide === 0;
      const reward = rollPveReward({
        kind: ev.kind,
        stage: ev.stage,
        won,
        enemiesKilled: c.pveEnemiesKilled ?? 0,
        bossHpLostFrac: c.pveBossHpLostFrac ?? 0,
        fastestSlayer: (ev.kind === 'dragon' || ev.kind === 'hydra') && fastestWinnerId === pA.id,
        seedKey: `${s.seed}:${pA.id}`,
      });
      pA.gold += reward.gold;
      for (const it of reward.items) {
        if (pA.items.length < ITEM_INVENTORY_MAX) pA.items.push(it);
        else pA.gold += 4;
      }
      pA.lastResult = {
        won,
        dmg: 0,
        oppName: ev.enemyName,
        againstGhost: false,
        income: { base: reward.gold, interest: 0, winBonus: 0, streakBonus: 0, total: reward.gold },
        pveReward: reward,
      };
      if (c.recapA) {
        pA.lastFightRecap = {
          round: s.round,
          oppName: ev.enemyName,
          won,
          isPve: true,
          units: c.recapA,
        };
      }
    }

    s.pveEvent = null;
    startNextPrepRound(s, now);
    return;
  }

  // 1. Aplica dano, streaks, renda da rodada e eliminações (PvP normal)
  for (const c of s.combats) {
    const pA = byId.get(c.aId);
    const pB = byId.get(c.bId);
    if (!pA || !pB) continue;

    const aWon = c.winnerSide === 0;
    const nextStreakA = updateStreak(pA.streak, aWon);
    const incomeA = computeRoundIncome(s.round, pA.gold, aWon, nextStreakA);
    pA.streak = nextStreakA;
    pA.gold += incomeA.total;
    if (!aWon) pA.hp = Math.max(0, pA.hp - c.dmg);
    pA.lastResult = {
      won: aWon,
      dmg: c.dmg,
      oppName: pB.nome,
      againstGhost: c.bIsGhost,
      income: incomeA,
    };
    if (c.recapA) {
      pA.lastFightRecap = {
        round: s.round,
        oppName: pB.nome,
        won: aWon,
        againstGhost: c.bIsGhost,
        units: c.recapA,
      };
    }
    if (pA.hp <= 0 && !pA.eliminated) {
      pA.eliminated = true;
      pA.eliminatedOrder = ++s.elimCounter;
    }

    // Dono do 👻 Fantasma nunca perde HP pela luta do clone!
    if (!c.bIsGhost) {
      const bWon = !aWon;
      const nextStreakB = updateStreak(pB.streak, bWon);
      const incomeB = computeRoundIncome(s.round, pB.gold, bWon, nextStreakB);
      pB.streak = nextStreakB;
      pB.gold += incomeB.total;
      if (!bWon) pB.hp = Math.max(0, pB.hp - c.dmg);
      pB.lastResult = {
        won: bWon,
        dmg: c.dmg,
        oppName: pA.nome,
        againstGhost: false,
        income: incomeB,
      };
      if (c.recapB) {
        pB.lastFightRecap = {
          round: s.round,
          oppName: pA.nome,
          won: bWon,
          units: c.recapB,
        };
      }
      if (pB.hp <= 0 && !pB.eliminated) {
        pB.eliminated = true;
        pB.eliminatedOrder = ++s.elimCounter;
      }
    }
  }

  const alive = s.players.filter((p) => !p.eliminated);
  if (alive.length <= 1) {
    s.subfase = 'fim';
    s.championId = alive[0]?.id ?? s.players.slice().sort((a, b) => b.eliminatedOrder - a.eliminatedOrder)[0]?.id ?? null;
    s.phaseStartedAt = now;
    s.phaseDeadline = null;
    return;
  }

  // Ao fechar cada Estágio (a cada 3 batalhas: 1-4 Monstros, 2-4 Contexto, 3-4 Dragão, 4-4 Chão é Lava, 5-4 Hidra...)
  if (s.round % 3 === 0) {
    const stage = stageOfRound(s.round);
    const kind = stageEventFor(stage);
    if (kind === 'contexto') {
      startContextoMinigame(s, now, alive);
    } else if (kind === 'lava') {
      startLavaMinigame(s, now, stage);
    } else {
      startPvePrepRound(s, now, kind, stage);
    }
    return;
  }

  startNextPrepRound(s, now);
}

function startLavaMinigame(s: TftOnlineState, now: number, stage: number) {
  // TODOS os jogadores (inclusive os eliminados!) participam do Chão é Lava — eliminado que ganhar RENASCE!
  const lava = createLavaState({
    stage,
    players: s.players.map((p, idx) => ({
      id: p.id,
      nome: p.nome,
      bot: p.bot,
      charId: p.board[0]?.char.id ?? p.bench[0]?.char.id ?? s.matchRoster[idx % Math.max(1, s.matchRoster.length)]?.id ?? 'edu',
      wasEliminated: p.eliminated,
    })),
    seed: s.seed + s.round * 733,
    now,
  });
  s.lavaMinigame = lava;
  s.minigame = null;
  s.combats = [];
  s.subfase = 'minigame';
  s.phaseStartedAt = now;
  s.phaseDeadline = lava.deadline;
}

function applyLavaRewardsOnline(s: TftOnlineState) {
  if (!s.lavaMinigame) return;
  const byId = new Map(s.players.map((p) => [p.id, p]));
  for (const lp of s.lavaMinigame.players) {
    if (!lp.reward) continue;
    const p = byId.get(lp.id);
    if (!p) continue;
    if (lp.reward.resurrected) {
      // RESSURREIÇÃO ÉPICA: volta vivo com 30 HP + 50 de ouro para gastar na próxima preparação!
      p.eliminated = false;
      p.eliminatedOrder = 0;
      p.hp = LAVA_RESURRECT_HP;
      p.gold = Math.max(LAVA_RESURRECT_GOLD, p.gold + LAVA_RESURRECT_GOLD);
      p.streak = 0;
      p.shopLocked = false;
    } else {
      p.gold += lp.reward.gold;
      for (const it of lp.reward.items) {
        if (p.items.length < ITEM_INVENTORY_MAX) p.items.push(it);
        else p.gold += 4;
      }
    }
  }
}

function startPvePrepRound(s: TftOnlineState, now: number, kind: 'monsters' | 'dragon' | 'hydra', stage: number) {
  for (const p of s.players) {
    if (p.eliminated) continue;
    p.ready = false;
    // Resolve fusões pendentes de compras feitas durante o combate anterior
    const merged = resolveAutoMerges(p.board, p.bench);
    p.board = merged.board;
    p.bench = normalizarSlotsBanco(merged.bench);
    p.items.push(...merged.spill);
    queueAwakeningsIfNeeded(p, merged.merged);
  }
  s.pveEvent = buildPveEncounter(kind, stage);
  s.combats = [];
  s.subfase = 'prep';
  s.phaseStartedAt = now;
  const hasAliveHumans = s.players.some((p) => !p.bot && !p.eliminated);
  // Se só restarem bots vivos (humanos eliminados esperando o Chão é Lava), acelera a preparação para 5s!
  s.phaseDeadline = now + (hasAliveHumans ? 22_000 : 5_000);
}

function startContextoMinigame(s: TftOnlineState, now: number, alive: TftOnlinePlayer[]) {
  const stage = stageOfRound(s.round);
  const mg = createContextoState({
    stage,
    players: alive.map((p) => ({ id: p.id, nome: p.nome, bot: p.bot })),
    seed: s.seed + s.round * 431,
    now,
    usedPuzzleIds: s.usedContextoPuzzles,
  });
  s.usedContextoPuzzles.push(mg.puzzleId);
  s.minigame = mg;
  s.combats = [];
  s.subfase = 'minigame';
  s.phaseStartedAt = now;
  s.phaseDeadline = mg.deadline;
}

function applyContextoRewardsOnline(s: TftOnlineState) {
  if (!s.minigame) return;
  const byId = new Map(s.players.map((p) => [p.id, p]));
  for (const mp of s.minigame.players) {
    const p = byId.get(mp.id);
    if (!p || p.eliminated || !mp.reward) continue;
    p.gold += mp.reward.gold;
    for (const it of mp.reward.items) {
      if (p.items.length < ITEM_INVENTORY_MAX) p.items.push(it);
      else p.gold += 4;
    }
  }
}

function startNextPrepRound(s: TftOnlineState, now: number) {
  const alive = s.players.filter((p) => !p.eliminated);
  // 2. Avança rodada: +XP passivo, fusões pendentes, nova loja e novos confrontos
  const nextRound = s.round + 1;
  s.round = nextRound;

  const inPlay = liveInPlayFor(s.players);
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i];
    if (p.eliminated) continue;
    const xpRes = addXp(p.level, p.xp, TFT_PASSIVE_XP);
    p.level = xpRes.level;
    p.xp = xpRes.xp;
    p.ready = false;

    const merged = resolveAutoMerges(p.board, p.bench);
    p.board = merged.board;
    p.bench = normalizarSlotsBanco(merged.bench);
    p.items.push(...merged.spill);
    queueAwakeningsIfNeeded(p, merged.merged);

    // Drop de itens da rodada (componentes aleatórios; some se o inventário estiver cheio)
    for (const it of rollRoundItemDrops(`${s.seed}:${p.id}`, nextRound)) {
      if (p.items.length < ITEM_INVENTORY_MAX) p.items.push(it);
    }

    if (!p.shopLocked) {
      p.shop = rollShop(s.matchRoster, p.level, s.seed + nextRound * 313 + i * 29, nextRound, rivalCopies(inPlay, [...p.board, ...p.bench]), unmaxedIdsFor(p));
    }
  }

  const lastOpp = new Map<string, string>();
  for (const pair of s.pairings) {
    lastOpp.set(pair.a, pair.b);
    if (!pair.bIsGhost) lastOpp.set(pair.b, pair.a);
  }
  s.pairings = pairRoundMatchups(
    alive.map((p) => p.id),
    s.seed + nextRound * 97,
    lastOpp,
  );
  s.combats = [];
  s.subfase = 'prep';
  s.phaseStartedAt = now;
  const hasAliveHumans = alive.some((p) => !p.bot);
  // Se só bots estiverem vivos (humanos eliminados aguardando o Chão é Lava para reviver!), não trava 50s!
  s.phaseDeadline = now + (hasAliveHumans ? s.prepSec * 1000 : 5_000);
}

function queueAwakeningsIfNeeded(p: TftOnlinePlayer, merged: Array<{ char: Character; newStars: 0 | 1 | 2 | 3 }>) {
  for (const ev of merged) {
    if (ev.newStars === 3 && !p.powers[ev.char.id] && !p.pendingAwakenings.some((q) => q.char.id === ev.char.id)) {
      const options = rollAwakeningChoices(ev.char.classe, Object.values(p.powers), Math.random, 2);
      p.pendingAwakenings.push({ char: ev.char, options });
    }
  }
}

export type TftOnlineCommand =
  | { t: 'tftDadoAposta'; qtd: number; face: number }
  | { t: 'tftDadoMentiroso' }
  | { t: 'tftAbrirTutorial' }
  | { t: 'tftTutorialPronto' }
  | { t: 'tftForcarFecharTutorial' }
  | { t: 'tftAvancarCartaIntro' }
  | {
      t: 'tftExpressao';
      look?: number;
      moveY?: number;
      eyeX?: number;
      eyeY?: number;
      careta?: CaretaId;
    }
  | { t: 'tftPularLeilao' }
  | { t: 'tftComprar'; slotIdx: number; destino?: BuyDestination }
  | { t: 'tftReroll' }
  | { t: 'tftComprarXp' }
  | { t: 'tftTravarLoja' }
  | { t: 'tftMoverPeca'; uid: string; toHex: HexCoord }
  | { t: 'tftColocarBanco'; uid: string; targetHex?: HexCoord }
  | { t: 'tftRecolherPeca'; uid: string }
  | { t: 'tftMoverBanco'; uid: string; slot: number }
  | { t: 'tftOrdenarBanco' }
  | { t: 'tftVender'; uid: string; onBoard: boolean }
  | { t: 'tftEquiparItem'; itemIdx: number; uid: string }
  | { t: 'tftCombinarItens'; a: number; b: number }
  | { t: 'tftEscolherPoder'; charId: string; powerId: PowerId }
  | { t: 'tftPronto'; pronto: boolean }
  | { t: 'tftContextoChute'; palavra: string }
  | { t: 'tftContextoPular' }
  | { t: 'tftLavaMove'; x: number; y: number; z: number; rot: number; alive: boolean; steppedKey?: string | null }
  | { t: 'tftLavaPular' };

/** Executa o comando e mantém os slots do banco sempre únicos e estáveis. */
export function runTftOnlineCommand(
  s: TftOnlineState,
  playerId: string,
  isHost: boolean,
  cmd: TftOnlineCommand,
  now: number,
  pool: readonly Character[],
  onlineIds?: ReadonlySet<string>,
): { ok: true } | { ok: false; erro: string } {
  const res = runTftOnlineCommandInner(s, playerId, isHost, cmd, now, pool, onlineIds);
  const me = s.players.find((x) => x.id === playerId);
  if (res.ok && me) me.bench = normalizarSlotsBanco(me.bench);
  return res;
}

function runTftOnlineCommandInner(
  s: TftOnlineState,
  playerId: string,
  isHost: boolean,
  cmd: TftOnlineCommand,
  now: number,
  pool: readonly Character[],
  onlineIds?: ReadonlySet<string>,
): { ok: true } | { ok: false; erro: string } {
  const fail = (erro: string) => ({ ok: false as const, erro });

  // ---- ABERTURA: MÁQUINA T-SYSTEMS + DADOS DO MENTIROSO ----
  if (
    cmd.t === 'tftDadoAposta' ||
    cmd.t === 'tftDadoMentiroso' ||
    cmd.t === 'tftAbrirTutorial' ||
    cmd.t === 'tftTutorialPronto' ||
    cmd.t === 'tftForcarFecharTutorial' ||
    cmd.t === 'tftAvancarCartaIntro' ||
    cmd.t === 'tftExpressao' ||
    cmd.t === 'tftPularLeilao'
  ) {
    if (s.subfase !== 'leilao' || !s.draft) return fail('A fase de abertura já terminou.');
    if (cmd.t === 'tftAvancarCartaIntro') {
      if (!isHost) return fail('Só o host pode pular esta espera.');
      s.draft = skipCardIntroStage(s.draft, now);
      return { ok: true };
    }
    if (cmd.t === 'tftPularLeilao') {
      if (!isHost) return fail('Só o host pode pular a abertura.');
      s.draft = autoCompleteLiarsDraft(s.draft, pool);
      finishDraftAndStartPrep(s, now, pool);
      return { ok: true };
    }
    if (cmd.t === 'tftAbrirTutorial') {
      s.draft = openLiarsTutorial(s.draft, playerId, now);
      return { ok: true };
    }
    if (cmd.t === 'tftTutorialPronto') {
      s.draft = markLiarsTutorialReady(s.draft, playerId, now, false, onlineIds);
      return { ok: true };
    }
    if (cmd.t === 'tftForcarFecharTutorial') {
      if (!isHost) return fail('Só o host pode destravar o tutorial.');
      s.draft = markLiarsTutorialReady(s.draft, playerId, now, true);
      return { ok: true };
    }
    if (cmd.t === 'tftExpressao') {
      const patch: LiarsExpressionInput = {
        look: cmd.look,
        moveY: cmd.moveY,
        eyeX: cmd.eyeX,
        eyeY: cmd.eyeY,
        careta: cmd.careta,
      };
      s.draft = setLiarsPlayerExpression(s.draft, playerId, patch);
      return { ok: true };
    }
    if (cmd.t === 'tftDadoAposta') {
      const next = placeLiarsBid(s.draft, playerId, Number(cmd.qtd), Number(cmd.face), now);
      if (next === s.draft) return fail('Aposta inválida ou fora da sua vez.');
      s.draft = next;
      return { ok: true };
    }
    const next = callLiarsBluff(s.draft, playerId, now);
    if (next === s.draft) return fail('Não é possível gritar MENTIROSO agora.');
    s.draft = next;
    return { ok: true };
  }

  // ---- COMANDOS DA ARENA TFT ----
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return fail('Você está assistindo como espectador.');
  if (s.subfase === 'fim') return fail('A partida já terminou.');

  // No minigame "O Chão é Lava", jogadores ELIMINADOS também podem jogar (e vencer para RENASCER)!
  if (cmd.t === 'tftLavaMove') {
    if (s.subfase !== 'minigame' || !s.lavaMinigame) return fail('O Chão é Lava não está ativo.');
    const wasReveal = s.lavaMinigame.status === 'reveal';
    const moved = applyLavaPlayerMove(
      s.lavaMinigame,
      p.id,
      {
        x: Number(cmd.x),
        y: Number(cmd.y),
        z: Number(cmd.z),
        rot: Number(cmd.rot),
        alive: Boolean(cmd.alive),
        steppedKey: typeof cmd.steppedKey === 'string' ? cmd.steppedKey : null,
      },
      now,
    );
    if (!moved) return { ok: true };
    if (!wasReveal && s.lavaMinigame.status === 'reveal') {
      applyLavaRewardsOnline(s);
      s.phaseDeadline = s.lavaMinigame.deadline;
    }
    return { ok: true };
  }
  if (cmd.t === 'tftLavaPular') {
    if (!isHost) return fail('Só o host pode avançar o minigame.');
    if (s.subfase !== 'minigame' || !s.lavaMinigame) return fail('O Chão é Lava não está ativo.');
    if (s.lavaMinigame.status === 'intro') {
      startLavaPlaying(s.lavaMinigame, now);
      s.phaseStartedAt = s.lavaMinigame.startedAt;
      s.phaseDeadline = s.lavaMinigame.deadline;
    } else if (s.lavaMinigame.status === 'playing') {
      revealLava(s.lavaMinigame, now);
      applyLavaRewardsOnline(s);
      s.phaseDeadline = s.lavaMinigame.deadline;
    } else {
      s.lavaMinigame = null;
      startNextPrepRound(s, now);
    }
    return { ok: true };
  }

  // Host eliminado pode pular espera de bots na preparação (quando 0 humanos estão vivos) e avançar o Contexto dos bots!
  if (cmd.t === 'tftContextoPular') {
    if (!isHost) return fail('Só o host pode avançar o minigame.');
    if (s.subfase !== 'minigame' || !s.minigame) return fail('O minigame Contexto não está ativo.');
    if (s.minigame.status === 'intro') {
      startContextoPlaying(s.minigame, now);
      s.phaseStartedAt = s.minigame.startedAt;
      s.phaseDeadline = s.minigame.deadline;
    } else if (s.minigame.status === 'playing') {
      revealContexto(s.minigame, now);
      applyContextoRewardsOnline(s);
      s.phaseDeadline = s.minigame.deadline;
    } else {
      s.minigame = null;
      startNextPrepRound(s, now);
    }
    return { ok: true };
  }
  if (cmd.t === 'tftPronto' && p.eliminated && isHost) {
    if (s.subfase !== 'prep') return fail('A luta já começou.');
    const aliveHumans = s.players.filter((x) => !x.bot && !x.eliminated);
    if (aliveHumans.length === 0) {
      startTftCombatRound(s, now);
      return { ok: true };
    }
  }

  if (p.eliminated) return fail('Você já foi eliminado desta partida.');

  if (
    s.round === 1 &&
    (cmd.t === 'tftComprar' ||
      cmd.t === 'tftReroll' ||
      cmd.t === 'tftComprarXp' ||
      cmd.t === 'tftTravarLoja' ||
      cmd.t === 'tftMoverPeca' ||
      cmd.t === 'tftColocarBanco' ||
      cmd.t === 'tftRecolherPeca' ||
      cmd.t === 'tftVender')
  ) {
    return fail('Na Rodada 1 todos lutam com o time inicial do Bar! A loja abre na Rodada 2.');
  }

  switch (cmd.t) {
    case 'tftComprar': {
      const slot = p.shop[cmd.slotIdx];
      if (!slot || slot.bought) return fail('Carta indisponível.');
      if (p.gold < slot.cost) return fail('Ouro insuficiente.');
      const inPrep = s.subfase === 'prep';
      const canMergeNow = inPrep
        ? wouldMergeOnBuy(p.board, p.bench, slot.char.id)
        : !p.board.some((x) => x.char.id === slot.char.id) && wouldMergeOnBuy([], p.bench, slot.char.id);
      if (p.bench.length >= TFT_BENCH_SLOTS && !canMergeNow) return fail('Banco lotado.');

      p.gold -= slot.cost;
      p.shop[cmd.slotIdx] = { ...slot, bought: true };
      const newPiece: BenchPiece = {
        uid: `${p.id}-${slot.char.id}-${now}-${Math.floor(Math.random() * 9999)}`,
        char: slot.char,
        stars: 0,
        progress: 0,
      };
      if (inPrep) {
        const next = resolveAutoMerges(p.board, [...p.bench, newPiece]);
        p.board = next.board;
        p.bench = next.bench;
        p.items.push(...next.spill);
        queueAwakeningsIfNeeded(p, next.merged);
      } else if (p.board.some((x) => x.char.id === slot.char.id)) {
        p.bench.push(newPiece);
      } else {
        const next = resolveAutoMerges([], [...p.bench, newPiece]);
        p.bench = next.bench;
        p.items.push(...next.spill);
        queueAwakeningsIfNeeded(p, next.merged);
      }
      if (cmd.destino) {
        const moved = placeBought(p.board, p.bench, newPiece.uid, cmd.destino, p.level, inPrep);
        p.board = moved.board;
        p.bench = moved.bench;
      }
      return { ok: true };
    }

    case 'tftReroll': {
      if (p.gold < TFT_REROLL_COST) return fail('Ouro insuficiente.');
      p.gold -= TFT_REROLL_COST;
      p.shopLocked = false;
      p.shop = rollShop(s.matchRoster, p.level, now + p.gold * 17, s.round, rivalCopies(liveInPlayFor(s.players), [...p.board, ...p.bench]), unmaxedIdsFor(p));
      return { ok: true };
    }

    case 'tftComprarXp': {
      if (p.level >= TFT_MAX_LEVEL) return fail('Nível máximo atingido.');
      if (p.gold < TFT_XP_COST) return fail('Ouro insuficiente.');
      p.gold -= TFT_XP_COST;
      const res = addXp(p.level, p.xp, TFT_XP_GAIN);
      p.level = res.level;
      p.xp = res.xp;
      return { ok: true };
    }

    case 'tftTravarLoja': {
      p.shopLocked = !p.shopLocked;
      return { ok: true };
    }

    case 'tftEscolherPoder': {
      const pending = p.pendingAwakenings.find((q) => q.char.id === cmd.charId);
      if (!pending || !pending.options.includes(cmd.powerId) || !SUPER_POWERS[cmd.powerId]) {
        return fail('Opção de Super Poder inválida.');
      }
      p.powers[cmd.charId] = cmd.powerId;
      p.pendingAwakenings = p.pendingAwakenings.filter((q) => q.char.id !== cmd.charId);

      // Escolha com a luta em andamento: registra o tick e refaz a simulação do confronto (servidor e clientes convergem)
      if (s.subfase === 'combat') {
        const tick = Math.max(1, Math.floor(((now - s.phaseStartedAt) / 1000) * 60));
        for (const c of s.combats) {
          const team: TeamSide | null = c.aId === p.id ? 0 : !c.bIsGhost && c.bId === p.id ? 1 : null;
          if (team === null) continue;
          const board = team === 0 ? c.boardA : c.boardB;
          if (!board.some((x) => x.char.id === cmd.charId && x.stars >= 3)) continue;
          c.powerEvents.push({ tick, team, charId: cmd.charId, powerId: cmd.powerId });
          const r = simulateTftCombat(s.round, c.boardA, c.boardB, c.seed, c.powersA, c.powersB, c.powerEvents);
          c.winnerSide = r.winnerSide;
          c.survivors = r.survivors;
          c.dmg = r.dmg;
          c.durationSec = r.durationSec;
          c.recapA = r.recapA;
          c.recapB = r.recapB;
        }
        const maxDur = Math.max(6, ...s.combats.map((c) => c.durationSec));
        s.phaseDeadline = Math.max(s.phaseDeadline ?? 0, s.phaseStartedAt + Math.ceil(maxDur + 4) * 1000);
      }
      return { ok: true };
    }

    case 'tftMoverPeca': {
      if (s.subfase !== 'prep') return fail('Só dá para reposicionar na preparação.');
      if (!isPlayerHex(cmd.toHex)) return fail('Casa inválida.');
      const moving = p.board.find((x) => x.uid === cmd.uid);
      if (!moving) return fail('Peça não encontrada no campo.');
      if (sameHex(moving.hex, cmd.toHex)) return { ok: true };
      const occupant = p.board.find((x) => sameHex(x.hex, cmd.toHex));
      const oldHex = { ...moving.hex };
      moving.hex = { ...cmd.toHex };
      if (occupant) occupant.hex = oldHex;
      return { ok: true };
    }

    case 'tftColocarBanco': {
      if (s.subfase !== 'prep') return fail('Só dá para escalar na preparação.');
      const piece = p.bench.find((b) => b.uid === cmd.uid);
      if (!piece) return fail('Peça não encontrada no banco.');

      if (cmd.targetHex && isPlayerHex(cmd.targetHex)) {
        const occupant = p.board.find((x) => sameHex(x.hex, cmd.targetHex!));
        if (occupant) {
          p.board = p.board.map((x) =>
            x.uid === occupant.uid
              ? { uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items, hex: { ...cmd.targetHex! } }
              : x,
          );
          p.bench = p.bench.map((b) =>
            b.uid === piece.uid
              ? { uid: occupant.uid, char: occupant.char, stars: occupant.stars, progress: occupant.progress ?? 0, items: occupant.items, slot: b.slot }
              : b,
          );
          return { ok: true };
        }
        if (p.board.length >= p.level) return fail('Limite do nível atingido.');
        p.board.push({ uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items, hex: { ...cmd.targetHex } });
        p.bench = p.bench.filter((b) => b.uid !== piece.uid);
        return { ok: true };
      }

      if (p.board.length >= p.level) return fail('Limite do nível atingido.');
      const freeHex = firstFreePlayerHex(p.board);
      if (!freeHex) return fail('Tabuleiro cheio.');
      p.board.push({ uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items, hex: freeHex });
      p.bench = p.bench.filter((b) => b.uid !== piece.uid);
      return { ok: true };
    }

    case 'tftRecolherPeca': {
      if (s.subfase !== 'prep') return fail('Só dá para guardar na preparação.');
      if (p.bench.length >= TFT_BENCH_SLOTS) return fail('Banco lotado.');
      const piece = p.board.find((x) => x.uid === cmd.uid);
      if (!piece) return fail('Peça não encontrada no campo.');
      p.board = p.board.filter((x) => x.uid !== cmd.uid);
      p.bench.push({ uid: piece.uid, char: piece.char, stars: piece.stars, progress: piece.progress ?? 0, items: piece.items });
      return { ok: true };
    }

    case 'tftMoverBanco': {
      if (!p.bench.some((b) => b.uid === cmd.uid)) return fail('Peça não encontrada no banco.');
      const slot = Math.trunc(Number(cmd.slot));
      if (!(slot >= 0 && slot < TFT_BENCH_SLOTS)) return fail('Espaço do banco inválido.');
      p.bench = moverNoBanco(p.bench, cmd.uid, slot);
      return { ok: true };
    }

    case 'tftOrdenarBanco': {
      p.bench = ordenarBanco(p.bench);
      return { ok: true };
    }

    case 'tftVender': {
      if (s.subfase !== 'prep') return fail('Só dá para vender na preparação.');
      if (cmd.onBoard) {
        const piece = p.board.find((x) => x.uid === cmd.uid);
        if (!piece) return fail('Peça não encontrada.');
        p.gold += sellValueOf(piece.char, piece.stars, piece.progress ?? 0);
        p.items.push(...(piece.items ?? []));
        p.board = p.board.filter((x) => x.uid !== cmd.uid);
        return { ok: true };
      }
      const piece = p.bench.find((b) => b.uid === cmd.uid);
      if (!piece) return fail('Peça não encontrada.');
      p.gold += sellValueOf(piece.char, piece.stars, piece.progress ?? 0);
      p.items.push(...(piece.items ?? []));
      p.bench = p.bench.filter((b) => b.uid !== cmd.uid);
      return { ok: true };
    }

    case 'tftEquiparItem': {
      if (s.subfase !== 'prep' && s.subfase !== 'combat') return fail('Só dá para usar itens na preparação ou na luta.');
      const idx = Math.trunc(Number(cmd.itemIdx));
      const item = p.items[idx];
      if (!item) return fail('Item não encontrado no inventário.');
      if (isConsumableItem(item)) {
        const applied = applyConsumableItem({
          consumable: item,
          itemIdx: idx,
          targetUid: cmd.uid,
          board: p.board,
          bench: p.bench,
          items: p.items,
          inPrep: s.subfase === 'prep',
          uidPrefix: p.id,
          seed: now + idx * 31,
        });
        if (!applied.ok) return fail(applied.erro);
        p.board = applied.board;
        p.bench = applied.bench;
        p.items = applied.items;
        queueAwakeningsIfNeeded(p, applied.merged);
        return { ok: true };
      }
      // Em luta o resultado já foi simulado no servidor (cópia do tabuleiro): o item fica na carta e vale a partir da próxima luta
      const target = p.board.find((x) => x.uid === cmd.uid) ?? p.bench.find((b) => b.uid === cmd.uid);
      if (!target) return fail('Carta não encontrada.');
      const res = equipItem(target.items ?? [], item);
      if (!res) return fail('Essa carta já está com 3 itens.');
      target.items = res.items;
      p.items.splice(idx, 1);
      return { ok: true };
    }

    case 'tftCombinarItens': {
      if (s.subfase !== 'prep' && s.subfase !== 'combat') return fail('Só dá para combinar itens na preparação ou na luta.');
      const ia = Math.trunc(Number(cmd.a));
      const ib = Math.trunc(Number(cmd.b));
      if (ia === ib || !p.items[ia] || !p.items[ib]) return fail('Item não encontrado no inventário.');
      const combo = mergeInBag(p.items[ia], p.items[ib], mulberry32(hashSeed(`arq:${p.id}:${now}:${ia}:${ib}`)));
      if (!combo) return fail('Esses dois itens não combinam.');
      p.items = p.items.filter((_, i) => i !== ia && i !== ib);
      p.items.push(combo);
      return { ok: true };
    }

    case 'tftPronto': {
      if (s.subfase !== 'prep') return fail('A luta já começou.');
      p.ready = cmd.pronto;
      // Se TODOS os humanos vivos marcaram Pronto, começa o combate na hora!
      const aliveHumans = s.players.filter((x) => !x.bot && !x.eliminated);
      if (aliveHumans.length > 0 && aliveHumans.every((x) => x.ready)) {
        startTftCombatRound(s, now);
      }
      return { ok: true };
    }

    case 'tftContextoChute': {
      if (s.subfase !== 'minigame' || !s.minigame) return fail('O minigame Contexto não está ativo.');
      const res = submitContextoGuess(s.minigame, p.id, String(cmd.palavra ?? ''), now);
      if (!res.ok) return fail(res.erro);
      if (res.allHumansSolved) {
        revealContexto(s.minigame, now);
        applyContextoRewardsOnline(s);
        s.phaseDeadline = s.minigame.deadline;
      }
      return { ok: true };
    }
  }
}

export function tftViewFor(s: TftOnlineState, viewerId: string | null): TftOnlineView {
  const me = viewerId ? s.players.find((p) => p.id === viewerId) : undefined;
  return {
    subfase: s.subfase,
    round: s.round,
    startHp: s.startHp,
    prepSec: s.prepSec,
    matchRoster: s.matchRoster,
    liarsDraft:
      s.subfase === 'leilao' && s.draft
        ? structuredClone(toPublicLiarsDraftView(s.draft, viewerId ?? ''))
        : null,
    players: s.players.map((p) => ({
      id: p.id,
      nome: p.nome,
      bot: p.bot,
      hp: p.hp,
      gold: p.gold,
      level: p.level,
      xp: p.xp,
      streak: p.streak,
      eliminated: p.eliminated,
      eliminatedOrder: p.eliminatedOrder,
      ready: p.ready,
      board: structuredClone(p.board),
      bench: structuredClone(p.bench),
      powers: { ...p.powers },
      lastResult: p.lastResult ? structuredClone(p.lastResult) : null,
      lastFightRecap: p.lastFightRecap ? structuredClone(p.lastFightRecap) : null,
    })),
    meShop: me ? structuredClone(me.shop) : [],
    meShopLocked: me ? me.shopLocked : false,
    meItems: me ? me.items.slice() : [],
    mePendingAwakenings: me ? structuredClone(me.pendingAwakenings) : [],
    pairings: structuredClone(s.pairings),
    combats: structuredClone(s.combats),
    minigame: s.subfase === 'minigame' && s.minigame ? toPublicContextoView(s.minigame, viewerId) : null,
    lavaMinigame: s.subfase === 'minigame' && s.lavaMinigame ? toPublicLavaView(s.lavaMinigame) : null,
    pveEvent: s.pveEvent ? structuredClone(s.pveEvent) : null,
    phaseStartedAt: s.phaseStartedAt,
    phaseDeadline: s.phaseDeadline,
    championId: s.championId,
  };
}
