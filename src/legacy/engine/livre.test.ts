// Modo sem formação: monta o time que quiser até o limite e, com ele cheio, compra e substitui.

import { describe, expect, it } from 'vitest';
import { type AuctionState, chooseSwap, createAuction, currentLot, finish, freeSlots, maxBid, type Owned, placeBid, reservaDe, setFormation, tick } from './auction';
import { buildFighters } from './battle';
import { autoAuction } from './bots';
import { POOL, type Character } from '../../core/characters';
import { tierOf, type ClassId } from '../../core/classes';
import { formationOf, lineupFrom, LIVRE } from './formations';

const people = ['eu', 'b1', 'b2', 'b3'].map((id) => ({ id, nome: id, bot: false, formacao: 'vanguarda' }));
const create = (size: 3 | 5 = 3) => createAuction(size, people, POOL, 7, 0, { modo: 'livre' });
const ofClass = (classe: ClassId) => POOL.filter((c) => c.classe === classe);
const own = (char: Character, slot: number): Owned => ({ char, preco: 1, tirica: false, slot });
const me = (s: AuctionState) => s.players[0];

/** 'eu' com o time já cheio de magos e R$50. */
function full(s: AuctionState): AuctionState {
  const time = ofClass('mago').slice(0, 3).map(own);
  return { ...s, players: s.players.map((p) => (p.id === 'eu' ? { ...p, saldo: 50, time } : p)) };
}

/** Dá o lance de R$5 no lote aberto e fecha pelo tempo. */
function win(s: AuctionState): AuctionState {
  const r = placeBid(s, 'eu', 5, s.lotStartsAt);
  if (!r.ok) throw new Error(r.erro);
  return tick(r.state, r.state.lotEndsAt);
}

describe('modo sem formação', () => {
  it('ninguém tem formação e o lutador comprado entra direto no time, de qualquer classe', () => {
    let s = create();
    expect(s.players.every((p) => p.formacao === LIVRE)).toBe(true);
    expect(setFormation(s, 'eu', 'muralha').ok).toBe(false);
    const lot = currentLot(s)!;
    s = win(s);
    expect(reservaDe(me(s))).toBeUndefined();
    expect(me(s).time).toEqual([{ char: lot, preco: 5, tirica: false, slot: 0 }]);
    expect(freeSlots(s, me(s))).toBe(2);
  });

  it('com o time cheio ainda dá lance com o saldo inteiro, escolhe quem sai e só então paga', () => {
    let s = full(create());
    expect(maxBid(s, 'eu')).toBe(50);
    const lot = currentLot(s)!;
    s = win(s);
    expect(s.fase).toBe('leilao');
    expect(s.troca?.opcoes).toEqual([0, 1, 2]);
    expect(me(s).saldo).toBe(50);
    const sai = me(s).time[1].char;
    const r = chooseSwap(s, 'eu', 1, s.troca!.prazo - 1);
    if (!r.ok) throw new Error(r.erro);
    expect(me(r.state).saldo).toBe(45);
    expect(me(r.state).time).toHaveLength(3);
    expect(me(r.state).time[1].char).toBe(lot);
    expect(r.state.vendas.at(-1)!.substituiu).toBe(sai);
  });

  it('sem escolha no prazo, sai o de menor OVR', () => {
    let s = win(full(create()));
    const pior = [...me(s).time].sort((a, b) => a.char.ovr - b.char.ovr)[0];
    s = tick(s, s.troca!.prazo);
    expect(s.troca).toBeNull();
    expect(me(s).time.map((o) => o.char.id)).not.toContain(pior.char.id);
  });

  it('o leilão normal não acaba só porque todos completaram o time', () => {
    let s = create();
    const time = ofClass('guerreiro').slice(0, 3).map(own);
    s = { ...s, players: s.players.map((p) => ({ ...p, time })) };
    s = tick(s, s.lotEndsAt);
    expect(s.fase).toBe('leilao');
    expect(s.status).toBe('rodando');
  });

  it('no fim, todos têm o time completo e o Chorinho é uma rodada com as 5 classes', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = autoAuction(5, people.map((p) => ({ ...p, bot: true })), POOL, seed, 'livre');
      expect(s.status).toBe('encerrado');
      expect(s.chorinho!.rodadas).toEqual([1, 1, 1, 1, 1]);
      for (const p of s.players) {
        expect(p.saldo).toBeGreaterThanOrEqual(0);
        expect(p.time.map((o) => o.slot)).toEqual([0, 1, 2, 3, 4]);
        expect(new Set(p.time.map((o) => o.char.id)).size).toBe(5);
      }
    }
  });

  it('time vazio recebe Tiriças do pool, de classes diferentes', () => {
    const s = finish(create(5));
    for (const p of s.players) {
      for (const o of p.time) expect(POOL).toContain(o.char);
      expect(p.time.every((o) => o.tirica && tierOf(o.char.ovr) === 'tirica')).toBe(true);
      expect(new Set(p.time.map((o) => o.char.classe)).size).toBe(5);
    }
  });

  it('na luta, a linha vem da classe e ninguém fica fora de posição', () => {
    const chars = [ofClass('mago')[0], ofClass('tanque')[0], ofClass('curandeiro')[0]];
    const t = lineupFrom('eu', chars, formationOf(LIVRE, chars), 'equilibrada');
    const linha = Object.fromEntries(t.membros.map((m) => [m.char.classe, m.linha]));
    expect(linha).toEqual({ tanque: 'frente', mago: 'tras', curandeiro: 'tras' });
    expect(t.membros.map((m) => m.char.ovr).sort()).toEqual(chars.map((c) => c.ovr).sort());
  });

  it('sem Tanque nem Guerreiro ninguém vai para a frente, nem na luta', () => {
    const chars = [...ofClass('curandeiro').slice(0, 2), ofClass('mago')[0]];
    const t = lineupFrom('eu', chars, formationOf(LIVRE, chars), 'equilibrada');
    expect(buildFighters(t, 0).map((f) => f.linha)).toEqual(['tras', 'tras', 'tras']);
  });

  it('fora de posição numa formação, o lutador continua na linha da classe dele', () => {
    // 'duelo' = 2 Guerreiros na frente e 1 Curandeiro atrás.
    const chars = [ofClass('guerreiro')[0], ...ofClass('curandeiro').slice(0, 2)];
    const t = lineupFrom('eu', chars, formationOf('duelo', chars), 'equilibrada');
    expect(t.membros.map((m) => `${m.char.classe}:${m.linha}`).sort()).toEqual(['curandeiro:tras', 'curandeiro:tras', 'guerreiro:frente']);
  });
});
