import { describe, expect, it } from 'vitest';
import { Room } from '../../room/server/room';

describe('T-Fight TFT Online Multiplayer (Room)', () => {
  it('inicia sala TFT online, roda leilão, preparação, compras, pronto e combate determinístico', () => {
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
    expect(v1.tft?.auction?.players.length).toBe(4); // 2 humanos + 2 bots

    // Host dá um lance no lote 1 e depois pula o leilão para entrar na preparação
    expect(room.command(host.playerId, { t: 'tftLance', valor: 1 }, now).ok).toBe(true);
    expect(room.command(host.playerId, { t: 'tftPularLeilao' }, now).ok).toBe(true);

    const vPrep = room.viewFor(host.playerId, now);
    expect(vPrep.tft?.subfase).toBe('prep');
    expect(vPrep.tft?.meShop.length).toBe(5);
    expect(vPrep.tft?.players.find((p) => p.id === host.playerId)?.board.length).toBe(3);

    // Host compra uma carta da loja e dá reroll
    const goldBefore = vPrep.tft!.players.find((p) => p.id === host.playerId)!.gold;
    expect(room.command(host.playerId, { t: 'tftComprar', slotIdx: 0 }, now).ok).toBe(true);
    expect(room.command(host.playerId, { t: 'tftReroll' }, now).ok).toBe(true);
    const vAfterBuy = room.viewFor(host.playerId, now);
    expect(vAfterBuy.tft!.players.find((p) => p.id === host.playerId)!.gold).toBeLessThan(goldBefore);

    // Ambos humanos clicam Pronto -> combate começa imediatamente!
    expect(room.command(host.playerId, { t: 'tftPronto', pronto: true }, now).ok).toBe(true);
    expect(room.command(p2.cred.playerId, { t: 'tftPronto', pronto: true }, now).ok).toBe(true);

    const vCombat = room.viewFor(host.playerId, now);
    expect(vCombat.tft?.subfase).toBe('combat');
    expect(vCombat.tft?.combats.length).toBeGreaterThanOrEqual(2);
    expect(vCombat.tft?.phaseDeadline).not.toBeNull();

    // Avança o relógio além do fim do combate -> entra na Rodada 2 (prep)!
    now = (vCombat.tft!.phaseDeadline ?? now) + 500;
    room.tick(now);
    const vRound2 = room.viewFor(host.playerId, now);
    expect(vRound2.tft?.subfase).toBe('prep');
    expect(vRound2.tft?.round).toBe(2);
  });
});
