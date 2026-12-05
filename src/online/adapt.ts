// Converte o que a sala manda (RoomView) para os tipos que as telas já usam no treino contra bots,
// para o mesmo tabuleiro servir aos dois modos.

import type { AuctionState } from '../engine/auction';
import type { BattleResult, LiveBattle, Stance, TeamInput } from '../engine/battle';
import { getFormation, lineupFrom } from '../engine/formations';
import { applyEvents } from '../engine/playback';
import type { Champ } from '../game';
import type { LiveSession } from '../ui/live';
import type { AuctionView, ChampView, LiveMatchView, LiveView, RoomView } from '../shared/protocol';

/**
 * O leilão da view esconde os lotes depois do próximo. As telas só leem o lote atual e o próximo;
 * o resto da lista serve apenas para contar o total, então é completado com o último lote conhecido.
 */
export function toAuctionState(v: AuctionView): AuctionState {
  const lots = v.lots.slice();
  while (lots.length < v.totalLotes && lots.length) lots.push(lots[lots.length - 1]);
  const { totalLotes: _total, ...rest } = v;
  return { ...rest, lots, pool: [], seed: 0 } as AuctionState;
}

/** O campeonato sem o sal (as telas não usam: as lutas vêm prontas do servidor). */
export const toChamp = (c: ChampView): Champ => ({ ...c, salt: '' });

/** Times do campeonato como a sala monta: lutadores comprados + formação atual + postura. */
export function lineupsOf(view: RoomView): Record<string, TeamInput> {
  const out: Record<string, TeamInput> = {};
  if (!view.leilao) return out;
  for (const p of view.leilao.players) {
    const m = view.membros.find((x) => x.id === p.id);
    const postura: Stance = view.voce?.id === p.id ? view.voce.postura : 'equilibrada';
    out[p.id] = lineupFrom(
      p.nome,
      p.time.map((o) => o.char),
      getFormation(m?.formacao ?? p.formacao),
      postura,
    );
  }
  return out;
}

function resultOf(m: LiveMatchView): BattleResult {
  const fighters = applyEvents(m.inicial, m.eventos, m.eventos.length);
  const side = (s: 0 | 1) => fighters.filter((f) => f.team === s && f.pv > 0);
  const fim = [...m.eventos].reverse().find((e) => e.tipo === 'fim');
  const rodadas = m.eventos.filter((e) => e.tipo === 'rodada').length;
  return {
    vencedor: fim && fim.tipo === 'fim' ? fim.vencedor : null,
    rodadas,
    vivos: [side(0).length, side(1).length],
    pvRestante: [side(0).reduce((t, f) => t + f.pv, 0), side(1).reduce((t, f) => t + f.pv, 0)],
    inicial: m.inicial,
    eventos: m.eventos,
  };
}

/**
 * A rodada ao vivo no formato das telas. A luta em si roda no servidor: aqui só chegam os eventos já
 * mostrados, então a "batalha" é de leitura (não anda sozinha).
 */
export function toSession(v: LiveView, me: { id: string; postura: Stance } | null, committed = false): LiveSession {
  return {
    kind: v.kind,
    rodada: v.rodada,
    committed,
    matches: v.matches.map((m) => {
      const stances: [Stance, Stance] = [m.times[0].postura, m.times[1].postura];
      if (me && m.fixture.a === me.id) stances[0] = me.postura;
      if (me && m.fixture.b === me.id) stances[1] = me.postura;
      const battle: LiveBattle = {
        stances,
        inicial: m.inicial,
        done: m.fim,
        step: () => [],
        result: () => resultOf(m),
      };
      return {
        fixture: m.fixture,
        times: m.times,
        seed: 0,
        battle,
        eventos: m.eventos,
        shown: m.eventos.length,
      };
    }),
  };
}

/** Vencedor da luta (lado 0 ou 1, null se empate), quando ela já acabou. */
export const winnerOf = (m: LiveMatchView): 0 | 1 | null | undefined => {
  const fim = [...m.eventos].reverse().find((e) => e.tipo === 'fim');
  return fim && fim.tipo === 'fim' ? fim.vencedor : undefined;
};
