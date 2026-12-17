import { describe, expect, it } from 'vitest';
import { POOL } from '../../../core/characters';
import { createTftOnlineState, runTftOnlineCommand, stepTftOnline, tftViewFor } from '../online/onlineRoom';
import {
  applyLavaPlayerMove,
  createLavaState,
  isLavaTileSolid,
  LAVA_FLOOR_COUNT,
  LAVA_FLOOR_Y,
  LAVA_INTRO_MS,
  LAVA_KILL_Y,
  LAVA_RESURRECT_GOLD,
  LAVA_RESURRECT_HP,
  LAVA_SPAWN_GRACE_MS,
  LAVA_TILE_WARN_MS,
  LAVA_TILES,
  LAVA_TILES_BY_FLOOR,
  lavaFloorNumberForY,
  stepLavaState,
  toPublicLavaView,
} from './lava';

describe('Minigame 3D O Chão é Lava (Hex-a-Gone + Ressurreição)', () => {
  it('inicia na intro (5s), inclui todos os 12 jogadores (vivos e eliminados) e quebra hexágonos pisados em 650ms', () => {
    const players = Array.from({ length: 12 }, (_, i) => ({
      id: `p${i}`,
      nome: `Jog${i}`,
      bot: i >= 2,
      charId: 'edu',
      wasEliminated: i === 1, // p1 estava eliminado!
    }));
    const st = createLavaState({ stage: 4, players, seed: 42, now: 10_000 });
    expect(st.status).toBe('intro');
    expect(st.players).toHaveLength(12);
    expect(LAVA_FLOOR_COUNT).toBe(10);
    expect(LAVA_TILES_BY_FLOOR).toHaveLength(10);
    expect(LAVA_TILES.length).toBe(394);
    expect(st.players[0].y).toBe(LAVA_FLOOR_Y[0]);
    expect(lavaFloorNumberForY(st.players[0].y)).toBe(10);
    expect(lavaFloorNumberForY(LAVA_FLOOR_Y[9])).toBe(1);

    // Após intro + 5s -> abre fase 'playing'
    const opened = stepLavaState(st, 10_000 + LAVA_INTRO_MS);
    expect(opened.justStarted).toBe(true);
    expect(st.status).toBe('playing');

    // Jogador pisa em uma placa intacta -> fica sólida durante o aviso e some após 650ms
    const t0 = 10_000 + LAVA_INTRO_MS + 100;
    const tile = LAVA_TILES_BY_FLOOR[0].find((t) => st.brokenTiles[t.key] === undefined)!;
    const moved = applyLavaPlayerMove(
      st,
      'p0',
      { x: tile.x, y: LAVA_FLOOR_Y[0], z: tile.z, rot: 0, alive: true, steppedKey: tile.key },
      t0,
    );
    expect(moved).toBe(true);
    expect(isLavaTileSolid(st.brokenTiles, tile.key, t0 + 200)).toBe(true);
    expect(isLavaTileSolid(st.brokenTiles, tile.key, t0 + LAVA_TILE_WARN_MS + 10)).toBe(false);
  });

  it('quando um jogador ELIMINADO vence em 1º lugar, renasce com 30 HP + 50 de ouro!', () => {
    const st = createLavaState({
      stage: 4,
      players: [
        { id: 'alive1', nome: 'Vivo', bot: false, charId: 'edu', wasEliminated: false },
        { id: 'dead1', nome: 'Fenix', bot: false, charId: 'edu', wasEliminated: true },
      ],
      seed: 99,
      now: 10_000,
    });
    const tPlay = 10_000 + LAVA_INTRO_MS;
    stepLavaState(st, tPlay);

    // Jogador vivo cai na lava -> sobra apenas 'dead1' (que estava eliminado!)
    applyLavaPlayerMove(st, 'alive1', { x: 0, y: LAVA_KILL_Y - 1, z: 0, rot: 0, alive: false }, tPlay + 5_000);
    expect(st.status).toBe('reveal');

    const view = toPublicLavaView(st);
    const champ = view.standings[0];
    expect(champ.id).toBe('dead1');
    expect(champ.reward?.resurrected).toBe(true);
    expect(champ.reward?.hpRestored).toBe(LAVA_RESURRECT_HP);
    expect(champ.reward?.gold).toBe(LAVA_RESURRECT_GOLD);
  });

  it('quando um jogador VIVO vence, recebe Duplicador Duplo + Combinado + 10g', () => {
    const st = createLavaState({
      stage: 4,
      players: [
        { id: 'alive1', nome: 'Vivo', bot: false, charId: 'edu', wasEliminated: false },
        { id: 'dead1', nome: 'Eliminado', bot: false, charId: 'edu', wasEliminated: true },
      ],
      seed: 101,
      now: 10_000,
    });
    const tPlay = 10_000 + LAVA_INTRO_MS;
    stepLavaState(st, tPlay);

    applyLavaPlayerMove(st, 'dead1', { x: 0, y: LAVA_KILL_Y - 1, z: 0, rot: 0, alive: false }, tPlay + 4_000);
    expect(st.status).toBe('reveal');

    const view = toPublicLavaView(st);
    expect(view.standings[0].id).toBe('alive1');
    expect(view.standings[0].reward?.resurrected).toBe(false);
    expect(view.standings[0].reward?.gold).toBe(10);
    expect(view.standings[0].reward?.items).toContain('duplicador_duplo');
  });

  it('Online: jogador eliminado participa do Chão é Lava, renasce com 30 HP + 50g e cada luta grava lastFightRecap ordenado por dano', () => {
    let now = 50_000;
    const st = createTftOnlineState({
      entrants: [
        { id: 'h1', nome: 'EDT', bot: false },
        { id: 'b1', nome: 'Bot 1', bot: true },
        { id: 'b2', nome: 'Bot 2', bot: true },
        { id: 'b3', nome: 'Bot 3', bot: true },
      ],
      pool: POOL,
      seed: 1234,
      now,
      lotMs: 5000,
      prepSec: 50,
      startHp: 100,
      skipAuction: true,
    });

    // 1. Termina a Rodada 1 e verifica que o relatório de dano da última luta foi gravado em ordem decrescente
    now = st.phaseDeadline! + 1;
    stepTftOnline(st, now, POOL); // inicia combate R1
    expect(st.subfase).toBe('combat');
    now = st.phaseDeadline! + 1;
    stepTftOnline(st, now, POOL); // fecha R1 -> prep R2

    const viewR2 = tftViewFor(st, 'h1');
    const meR2 = viewR2.players.find((p) => p.id === 'h1')!;
    expect(meR2.lastFightRecap).not.toBeNull();
    expect(meR2.lastFightRecap!.units.length).toBeGreaterThan(0);
    const dmgs = meR2.lastFightRecap!.units.map((u) => u.dmg);
    expect(dmgs).toEqual(dmgs.slice().sort((a, b) => b - a));
    expect(dmgs[0]).toBeGreaterThan(0);

    // 2. Elimina o jogador humano na Rodada 12 (Estágio 4-3) -> o Estágio 4-4 DEVE abrir O Chão é Lava com ele participando!
    const me = st.players.find((p) => p.id === 'h1')!;
    me.eliminated = true;
    me.hp = 0;
    me.gold = 0;
    me.eliminatedOrder = 1;
    st.round = 12;

    // Host eliminado com 0 humanos vivos pode disparar luta dos bots direto com tftPronto!
    const skipPrep = runTftOnlineCommand(st, 'h1', true, { t: 'tftPronto', pronto: true }, now, POOL);
    expect(skipPrep.ok).toBe(true);
    expect(st.subfase).toBe('combat');

    // Fecha o combate da Rodada 12 -> abre O Chão é Lava (4-4) com todos os 4 jogadores!
    now = st.phaseDeadline! + 1;
    stepTftOnline(st, now, POOL);
    expect(st.subfase).toBe('minigame');
    expect(st.lavaMinigame).not.toBeNull();
    const meInLava = st.lavaMinigame!.players.find((p) => p.id === 'h1')!;
    expect(meInLava.alive).toBe(true);
    expect(meInLava.wasEliminated).toBe(true);

    // Entra no modo 'playing': o hexágono de spawn tem carência de 1,6s (não cai no t=0!)
    now += LAVA_INTRO_MS + 10;
    stepTftOnline(st, now, POOL);
    expect(st.lavaMinigame!.status).toBe('playing');
    const spawnKey = Object.keys(st.lavaMinigame!.brokenTiles)[0];
    expect(isLavaTileSolid(st.lavaMinigame!.brokenTiles, spawnKey, now + LAVA_SPAWN_GRACE_MS - 100)).toBe(true);

    // Jogador eliminado envia tftLavaMove (aceito!) e bots caem na lava -> jogador RENASCE!
    const moveRes = runTftOnlineCommand(
      st,
      'h1',
      true,
      { t: 'tftLavaMove', x: meInLava.x, y: LAVA_FLOOR_Y[0], z: meInLava.z, rot: 0, alive: true },
      now + 200,
      POOL,
    );
    expect(moveRes.ok).toBe(true);

    for (const lp of st.lavaMinigame!.players) {
      if (lp.id !== 'h1') {
        lp.alive = false;
        lp.diedAt = now + 500;
      }
    }
    stepTftOnline(st, now + 800, POOL);
    expect(st.lavaMinigame!.status).toBe('reveal');
    expect(me.eliminated).toBe(false);
    expect(me.hp).toBe(LAVA_RESURRECT_HP);
    expect(me.gold).toBeGreaterThanOrEqual(LAVA_RESURRECT_GOLD);
  });
});
