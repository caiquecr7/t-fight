// Rodada ao vivo: todas as lutas da rodada correm juntas, um lance de cada por tique.
// As lutas são geradas uma rodada por vez, então a postura do jogador pode mudar no meio.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createBattle, type BattleEvent, type LiveBattle, type Stance, type TeamInput } from '../engine/battle';
import { matchSeed, recordOf, type Fixture, type MatchRecord } from '../engine/championship';
import { applyEvents } from '../engine/playback';
import { isCritStepEvent } from './battleFx';

export interface LiveMatch {
  fixture: Fixture;
  times: [TeamInput, TeamInput];
  seed: number;
  battle: LiveBattle;
  eventos: BattleEvent[];
  shown: number;
}

export interface LiveSession {
  kind: 'liga' | 'mata';
  rodada: number;
  matches: LiveMatch[];
  /** Todas as lutas acabaram e os resultados já foram para o campeonato. */
  committed: boolean;
}

export const matchOver = (m: LiveMatch) => m.battle.done && m.shown >= m.eventos.length;

export function newSession(kind: 'liga' | 'mata', rodada: number, fixtures: Fixture[], lineups: Record<string, TeamInput>, salt: string): LiveSession {
  return {
    kind,
    rodada,
    committed: false,
    matches: fixtures.map((fixture) => {
      const times: [TeamInput, TeamInput] = [structuredClone(lineups[fixture.a]), structuredClone(lineups[fixture.b])];
      const seed = matchSeed(salt, fixture.id);
      return { fixture, times, seed, battle: createBattle(times[0], times[1], seed), eventos: [], shown: 0 };
    }),
  };
}

/** O registro final da luta, com a postura que cada time terminou usando. */
export function liveRecord(m: LiveMatch): MatchRecord {
  const times = m.times.map((t, i) => ({ ...t, postura: m.battle.stances[i] })) as [TeamInput, TeamInput];
  return recordOf(m.fixture.id, m.fixture.a, m.fixture.b, m.seed, times, m.battle.result());
}

/** Resultado parcial para a classificação ao vivo: vence quem derrubou mais até agora. */
export function partialRecord(m: LiveMatch): MatchRecord {
  if (matchOver(m)) return liveRecord(m);
  const fighters = applyEvents(m.battle.inicial, m.eventos, m.shown);
  const side = (s: 0 | 1) => fighters.filter((f) => f.team === s && f.pv > 0);
  const vivos: [number, number] = [side(0).length, side(1).length];
  const pv: [number, number] = [side(0).reduce((t, f) => t + f.pv, 0), side(1).reduce((t, f) => t + f.pv, 0)];
  const down = (s: 0 | 1) => fighters.filter((f) => f.team === s).length - vivos[s];
  const lead = down(1) - down(0);
  return {
    fixtureId: m.fixture.id,
    a: m.fixture.a,
    b: m.fixture.b,
    seed: m.seed,
    times: m.times,
    vencedor: lead > 0 ? m.fixture.a : lead < 0 ? m.fixture.b : null,
    vivos,
    pvRestante: pv,
    rodadas: 0,
  };
}

/** Mostra o próximo lance; se a rodada da luta acabou, gera a próxima com as posturas atuais. */
function advance(m: LiveMatch) {
  if (matchOver(m)) return;
  if (m.shown >= m.eventos.length) m.eventos.push(...m.battle.step());
  m.shown = Math.min(m.eventos.length, m.shown + 1);
}

interface Handlers {
  onMatchEnd: (m: LiveMatch) => void;
  onAllEnd: (s: LiveSession) => void;
}

export function useLiveSession(tickMs: number, handlers: Handlers) {
  const [session, setSession] = useState<LiveSession | null>(null);
  const [, setTick] = useState(0);
  const cbs = useRef(handlers);
  cbs.current = handlers;

  const settle = useCallback((s: LiveSession, before: boolean[]) => {
    s.matches.forEach((m, i) => {
      if (!before[i] && matchOver(m)) cbs.current.onMatchEnd(m);
    });
    if (!s.committed && s.matches.every(matchOver)) {
      s.committed = true;
      cbs.current.onAllEnd(s);
    }
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!session || session.committed) return;
    let timer = 0;
    const schedule = (delay: number) => {
      timer = window.setTimeout(() => {
        const before = session.matches.map(matchOver);
        session.matches.forEach(advance);
        settle(session, before);
        if (session.committed) return;
        // Dá um fôlego extra quando alguma luta disparou um Crítico especial, para a animação exagerada completar inteira.
        const hasCrit = session.matches.some((m) => isCritStepEvent(m.eventos[m.shown - 1], m.battle.inicial));
        schedule(hasCrit ? Math.round(tickMs * 1.55) : tickMs);
      }, delay);
    };
    schedule(tickMs);
    return () => window.clearTimeout(timer);
  }, [session, tickMs, settle]);

  /** Termina todas as lutas na hora (com as posturas atuais). */
  const finishAll = useCallback(() => {
    if (!session || session.committed) return;
    const before = session.matches.map(matchOver);
    for (const m of session.matches) {
      while (!m.battle.done) m.eventos.push(...m.battle.step());
      m.shown = m.eventos.length;
    }
    settle(session, before);
  }, [session, settle]);

  /** Troca a postura de um time em todas as lutas dele que ainda estão rolando. Vale a partir da próxima rodada da luta. */
  const setStance = useCallback(
    (id: string, s: Stance) => {
      if (!session) return;
      for (const m of session.matches) {
        if (m.battle.done) continue;
        if (m.fixture.a === id) m.battle.stances[0] = s;
        if (m.fixture.b === id) m.battle.stances[1] = s;
      }
      setTick((t) => t + 1);
    },
    [session],
  );

  return { session, start: setSession, finishAll, setStance };
}
