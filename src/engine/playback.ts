// Reconstrói o estado da luta evento a evento, para a tela de replay.

import type { BattleEvent, Fighter } from './battle';

export function applyEvents(initial: Fighter[], events: BattleEvent[], upTo: number): Fighter[] {
  const fighters = new Map(initial.map((f) => [f.uid, { ...f }]));
  for (let i = 0; i < upTo && i < events.length; i++) {
    const e = events[i];
    if (e.tipo === 'ataque') {
      const t = fighters.get(e.alvo)!;
      t.pv = Math.max(0, t.pv - e.dano);
    } else if (e.tipo === 'explosao') {
      for (const a of e.alvos) {
        const t = fighters.get(a.alvo)!;
        t.pv = Math.max(0, t.pv - a.dano);
      }
    } else if (e.tipo === 'cura') {
      const t = fighters.get(e.alvo)!;
      t.pv = Math.min(t.pvMax, t.pv + e.valor);
    }
  }
  return [...fighters.values()];
}

export function describeEvent(e: BattleEvent, nameOf: (uid: string) => string, teamName: (side: 0 | 1) => string): string {
  switch (e.tipo) {
    case 'rodada':
      return e.fadiga > 1 ? `Turno ${e.n}: fadiga, dano +${Math.round((e.fadiga - 1) * 100)}% e cura pela metade` : `Turno ${e.n}`;
    case 'ataque': {
      if (e.errou) return `${nameOf(e.ator)} erra ${nameOf(e.alvo)}`;
      const extras = [e.golpeForte && 'golpe forte', e.critico && 'crítico', e.vantagem && 'vantagem', e.guarda && 'guarda'].filter(Boolean);
      return `${nameOf(e.ator)} acerta ${nameOf(e.alvo)}: ${e.dano} de dano${extras.length ? ` (${extras.join(', ')})` : ''}`;
    }
    case 'explosao':
      return `${nameOf(e.ator)} solta Explosão: ${e.alvos.map((a) => (a.errou ? `${nameOf(a.alvo)} erra` : `${nameOf(a.alvo)} ${a.dano}${a.critico ? '!' : ''}`)).join(', ')}`;
    case 'cura':
      return `${nameOf(e.ator)} cura ${nameOf(e.alvo)} em ${e.valor}`;
    case 'ko':
      return `${nameOf(e.alvo)} caiu`;
    case 'fim':
      return e.vencedor === null ? 'Empate: 20 turnos sem vencedor' : `Vitória de ${teamName(e.vencedor)}`;
  }
}

/** Quem age no evento (para destacar a linha do lutador). */
export function actorOf(e: BattleEvent | undefined): string | null {
  if (!e) return null;
  return e.tipo === 'ataque' || e.tipo === 'explosao' || e.tipo === 'cura' ? e.ator : null;
}
