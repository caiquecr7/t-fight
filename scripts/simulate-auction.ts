// Simula leilões só com bots, em tempo falso, para medir duração e gastos.
// Uso: npm run simulate:auction

import { createAuction, passLot, placeBid, tick, type TeamSize } from '../src/legacy/engine/auction';
import { botDecide, botFormation, botValuation } from '../src/legacy/engine/bots';
import { POOL } from '../src/core/characters';
import { mulberry32, shuffle } from '../src/core/rng';

const TICK = 200;

function run(players: number, teamSize: TeamSize, seed: number) {
  const rng = mulberry32(seed);
  const people = Array.from({ length: players }, (_, i) => ({ id: `b${i}`, nome: `Bot ${i}`, bot: true, formacao: botFormation(teamSize, rng) }));
  let now = 0;
  let s = createAuction(teamSize, people, POOL, seed, now);
  let limitsLot = -1;
  let limits: Record<string, number> = {};
  while (s.status === 'rodando') {
    now += TICK;
    s = tick(s, now);
    if (s.status !== 'rodando') break;
    if (limitsLot !== s.lotIndex) {
      limits = Object.fromEntries(s.players.map((p) => [p.id, botValuation(s, p.id, rng)]));
      limitsLot = s.lotIndex;
    }
    for (const p of shuffle(rng, s.players)) {
      const v = botDecide(s, p.id, limits[p.id], rng, now);
      if (v === null) continue;
      const r = v === 'passar' ? passLot(s, p.id, now) : placeBid(s, p.id, v, now);
      if (r.ok) {
        s = r.state;
        break;
      }
    }
  }
  const sold = s.vendas.filter((v) => v.playerId);
  return {
    minutes: now / 60000,
    lots: s.vendas.length,
    unsold: s.vendas.length - sold.length,
    tiricas: s.players.reduce((n, p) => n + p.time.filter((o) => o.tirica).length, 0),
    chorinho: s.chorinho?.rodadas.length ?? 0,
    avgPrice: sold.reduce((n, v) => n + v.valor, 0) / Math.max(1, sold.length),
    leftover: s.players.reduce((n, p) => n + p.saldo, 0) / players,
  };
}

for (const [players, size] of [[4, 3], [4, 5], [8, 3], [8, 5]] as [number, TeamSize][]) {
  const runs = Array.from({ length: 30 }, (_, i) => run(players, size, i + 1));
  const avg = (k: keyof (typeof runs)[0]) => (runs.reduce((n, r) => n + r[k], 0) / runs.length).toFixed(1);
  console.log(
    `${players} jogadores, time de ${size}: ${avg('minutes')} min, ${avg('lots')} lotes abertos, ${avg('unsold')} sem dono, ` +
      `${avg('chorinho')} lotes no Chorinho, ${avg('tiricas')} Tiriças no fim, preço médio R$${avg('avgPrice')}, sobra média R$${avg('leftover')}`,
  );
}
