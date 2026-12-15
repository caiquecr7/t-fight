import { describe, expect, it } from 'vitest';
import { Room } from '../../room/server/room';
import { SLOTS_DURATION_MS } from '../economy/liarsDraft';

describe('T-Fight TFT Online Multiplayer (Room)', () => {
  it('inicia sala TFT online, roda Máquina T-Systems + Liar Bar (12s roleta, 10s carta, tutorial, WASD/mouse), trava Rodada 1 e libera loja na Rodada 2', () => {
    let now = 1_000_000;
    const { room, cred: host } = Room.create({
      code: 'TFT123',
      seed: 4242,
      now,
      host: { nome: 'Edu', avatar: '' },
      config: { bots: 2, tftPrepSec: 40, tftStartHp: 100, tftSkipAuction: false },
    });

    const p2 = room.join(null, { nome: 'Amigo', avatar: '' }, now);
    expect('erro' in p2).toBe(false);
    if ('erro' in p2) return;

    // Host inicia partida TFT online
    const startRes = room.command(host.playerId, { t: 'iniciarTft' }, now);
    expect(startRes.ok).toBe(true);

    const v1 = room.viewFor(host.playerId, now);
    expect(v1.fase).toBe('tft');
    expect(v1.tft?.subfase).toBe('leilao');
    expect(v1.tft?.liarsDraft?.players.length).toBe(4);
    expect(v1.tft?.liarsDraft?.stage).toBe('roulette');
    expect(v1.tft?.liarsDraft?.round?.meDice.length).toBe(0);
    expect(v1.tft?.liarsDraft?.round?.allDice).toBeNull();

    // Roleta de 12.8s -> Card Intro de 10s ("CARTA SORTEADA!")
    now += 12_900;
    room.tick(now);
    expect(room.viewFor(host.playerId, now).tft?.liarsDraft?.stage).toBe('card_intro');

    // Amigo abre o tutorial para toda a sala -> tempo pausa -> ambos dão check ✅ -> jogo retoma!
    expect(room.command(p2.cred.playerId, { t: 'tftAbrirTutorial' }, now).ok).toBe(true);
    expect(room.viewFor(host.playerId, now).tft?.liarsDraft?.tutorial.open).toBe(true);
    expect(room.command(host.playerId, { t: 'tftTutorialPronto' }, now).ok).toBe(true);
    expect(room.command(p2.cred.playerId, { t: 'tftTutorialPronto' }, now).ok).toBe(true);
    expect(room.viewFor(host.playerId, now).tft?.liarsDraft?.tutorial.open).toBe(false);

    // Não-host não pode pular a espera da carta, mas o Host pode pular na hora para sortear os dados!
    expect(room.command(p2.cred.playerId, { t: 'tftAvancarCartaIntro' }, now).ok).toBe(false);
    expect(room.command(host.playerId, { t: 'tftAvancarCartaIntro' }, now).ok).toBe(true);
    expect(room.viewFor(host.playerId, now).tft?.liarsDraft?.stage).toBe('dice_roll');
    expect(room.viewFor(host.playerId, now).tft?.liarsDraft?.round?.meDice.length).toBe(5);

    now += 4500;
    room.tick(now);
    expect(room.viewFor(host.playerId, now).tft?.liarsDraft?.stage).toBe('slots');

    now += SLOTS_DURATION_MS + 100;
    room.tick(now);
    const vBidding = room.viewFor(host.playerId, now);
    expect(vBidding.tft?.liarsDraft?.stage).toBe('bidding');

    // Host mexe a cabeça com WASD, olhos seguindo o mouse e faz careta -> todos na sala veem ao vivo!
    expect(
      room.command(
        host.playerId,
        { t: 'tftExpressao', look: 1, moveY: -1, eyeX: 0.65, eyeY: -0.4, careta: 'sus' },
        now,
      ).ok,
    ).toBe(true);
    const p2SeesHost = room.viewFor(p2.cred.playerId, now).tft?.liarsDraft?.players.find((p) => p.id === host.playerId);
    expect(p2SeesHost?.look).toBe(1);
    expect(p2SeesHost?.moveY).toBe(-1);
    expect(p2SeesHost?.eyeX).toBe(0.65);
    expect(p2SeesHost?.careta).toBe('sus');

    const turnId = vBidding.tft?.liarsDraft?.round?.turnPlayerId;
    if (turnId === host.playerId || turnId === p2.cred.playerId) {
      expect(room.command(turnId, { t: 'tftDadoAposta', qtd: 2, face: 4 }, now).ok).toBe(true);
    }
    expect(room.command(host.playerId, { t: 'tftPularLeilao' }, now).ok).toBe(true);

    // Rodada 1: Loja e reposicionamento TRAVADOS (todos lutam apenas com os 3 heróis do Bar + início rápido em 10s!)
    const vPrep1 = room.viewFor(host.playerId, now);
    expect(vPrep1.tft?.subfase).toBe('prep');
    expect(vPrep1.tft?.round).toBe(1);
    expect(vPrep1.tft?.players.find((p) => p.id === host.playerId)?.board.length).toBe(3);
    expect(room.command(host.playerId, { t: 'tftComprar', slotIdx: 0 }, now).ok).toBe(false);
    expect(room.command(host.playerId, { t: 'tftReroll' }, now).ok).toBe(false);

    // Após 10s (5s banner alegre + 5s na arena), a luta da Rodada 1 começa automaticamente!
    now += 10_200;
    room.tick(now);
    const vCombat = room.viewFor(host.playerId, now);
    expect(vCombat.tft?.subfase).toBe('combat');
    expect(vCombat.tft?.combats.length).toBeGreaterThanOrEqual(2);

    // Avança além do fim do combate -> entra na Rodada 2 (prep) com Loja LIBERADA!
    now = (vCombat.tft!.phaseDeadline ?? now) + 500;
    room.tick(now);
    const vRound2 = room.viewFor(host.playerId, now);
    expect(vRound2.tft?.subfase).toBe('prep');
    expect(vRound2.tft?.round).toBe(2);

    const goldBefore = vRound2.tft!.players.find((p) => p.id === host.playerId)!.gold;
    expect(room.command(host.playerId, { t: 'tftComprar', slotIdx: 0 }, now).ok).toBe(true);
    expect(room.command(host.playerId, { t: 'tftReroll' }, now).ok).toBe(true);
    const vAfterBuy = room.viewFor(host.playerId, now);
    expect(vAfterBuy.tft!.players.find((p) => p.id === host.playerId)!.gold).toBeLessThan(goldBefore);
  });

  it('entra no Minigame Contexto após a rodada 3 com 12 jogadores, processa chutes e entrega prêmios na Rodada 4', () => {
    let now = 2_000_000;
    const { room, cred: host } = Room.create({
      code: 'CTX12P',
      seed: 9001,
      now,
      host: { nome: 'Edu', avatar: '' },
      config: { bots: 8, tftPrepSec: 25, tftStartHp: 100, tftSkipAuction: true },
    });

    const humans = [host];
    for (let i = 0; i < 3; i++) {
      const joined = room.join(null, { nome: `Amigo${i + 1}`, avatar: '' }, now);
      expect('erro' in joined).toBe(false);
      if (!('erro' in joined)) humans.push(joined.cred);
    }

    expect(room.command(host.playerId, { t: 'iniciarTft' }, now).ok).toBe(true);
    expect(room.viewFor(host.playerId, now).tft?.players.length).toBe(12);

    // Avança rodadas 1, 2 e 3 (prep -> combat)
    for (let r = 1; r <= 3; r++) {
      const vPrep = room.viewFor(host.playerId, now).tft!;
      expect(vPrep.subfase).toBe('prep');
      expect(vPrep.round).toBe(r);
      now = (vPrep.phaseDeadline ?? now) + 200;
      room.tick(now);

      const vComb = room.viewFor(host.playerId, now).tft!;
      expect(vComb.subfase).toBe('combat');
      now = (vComb.phaseDeadline ?? now) + 200;
      room.tick(now);
    }

    // Fim da Rodada 3 -> entra no Minigame CONTEXTO (Estágio 1-4) na fase 'intro' (banner + 5s)!
    const vIntro = room.viewFor(host.playerId, now).tft!;
    expect(vIntro.subfase).toBe('minigame');
    expect(vIntro.minigame?.stage).toBe(1);
    expect(vIntro.minigame?.status).toBe('intro');
    expect(vIntro.minigame?.secretWord).toBeNull();
    expect(vIntro.minigame?.standings.length).toBe(12);

    // Passa o banner + contagem regressiva de 5s -> abre os chutes ('playing')!
    now = (vIntro.phaseDeadline ?? now) + 200;
    room.tick(now);
    const vMg = room.viewFor(host.playerId, now).tft!;
    expect(vMg.minigame?.status).toBe('playing');

    // Todos os humanos chutam palavras ao mesmo tempo
    const words = ['comida', 'agua', 'casa', 'futebol'];
    humans.forEach((h, idx) => {
      expect(room.command(h.playerId, { t: 'tftContextoChute', palavra: words[idx] }, now).ok).toBe(true);
    });

    const vAfterGuess = room.viewFor(host.playerId, now).tft!;
    expect(vAfterGuess.minigame?.meGuesses.length).toBe(1);
    expect(vAfterGuess.minigame?.meGuesses[0].rank).toBeGreaterThanOrEqual(1);

    // Tempo do Contexto acaba -> entra em 'reveal', revela palavra e premia SOMENTE o 1º lugar!
    now = (vAfterGuess.phaseDeadline ?? now) + 200;
    room.tick(now);
    const vReveal = room.viewFor(host.playerId, now).tft!;
    expect(vReveal.subfase).toBe('minigame');
    expect(vReveal.minigame?.status).toBe('reveal');
    expect(vReveal.minigame?.secretWord).toBeTruthy();
    const rewardedCount = vReveal.minigame!.standings.filter((s) => s.reward !== null).length;
    expect(rewardedCount).toBe(1);

    // Fim do reveal -> avança para Rodada 4 (Estágio 2-1, prep)
    now = (vReveal.phaseDeadline ?? now) + 200;
    room.tick(now);
    const vRound4 = room.viewFor(host.playerId, now).tft!;
    expect(vRound4.subfase).toBe('prep');
    expect(vRound4.round).toBe(4);
    expect(vRound4.minigame).toBeNull();
  });
});
