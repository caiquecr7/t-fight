// Bots do leilão: cada um calcula quanto um lote vale para ele e dá lances até esse limite.

import { autoPlace, canStillBid, temVagaNoTime, createAuction, currentLot, freeSlots, maxBid, minBid, modoLivre, passLot, placeBid, player, precisaTrocar, replacedBy, replaceSlot, reservaDe, tick, type AuctionState, type Modo } from './auction';
import type { Character } from '../../core/characters';
import { formationsFor, getFormation, type TeamSize } from './formations';
import { mulberry32, pick, shuffle, type Rng } from '../../core/rng';

export const BOT_NAMES = ['Bot Pirolla', 'Bot Fresh', 'Bot Discord', 'Bot Barbearia', 'Bot Develop', 'Bot Ônibus', 'Bot VAR'];

export function botFormation(size: TeamSize, rng: Rng): string {
  return pick(rng, formationsFor(size)).id;
}

/** Valor que o bot aceita pagar pelo lote atual (0 se a formação dele não tem vaga da classe). */
export function botValuation(s: AuctionState, botId: string, rng: Rng): number {
  const bot = player(s, botId);
  const lot = currentLot(s);
  if (!bot || !lot) return 0;
  if (precisaTrocar(s, bot)) return trocaValuation(s, botId, lot, rng);
  const livre = modoLivre(s);
  // Com formação, o bot só compra o que cabe na dele.
  if (!livre && (!temVagaNoTime(s, bot, lot.classe) || vagasDaClasse(s, botId, lot.classe) === 0)) return 0;
  const vagas = freeSlots(s, bot);
  const perSlot = bot.saldo / vagas;
  // OVR 70 vale ~60% da média por vaga; OVR 95 vale ~2x.
  const quality = 0.6 + ((lot.ovr - 70) / 25) * 1.4;
  // Se sobram poucos lotes dessa classe para as vagas dele, o bot aperta.
  let scarcity = 1;
  // Sem formação, o bot só evita encher o time de uma classe.
  let gosto = 1;
  if (livre) {
    const iguais = bot.time.filter((o) => o.char.classe === lot.classe).length;
    gosto = iguais >= Math.ceil(s.config.teamSize / 2) ? 0.4 : iguais > 0 ? 0.85 : 1;
  } else {
    const sameClassLeft = s.lots.slice(s.lotIndex + 1).filter((c) => c.classe === lot.classe).length;
    if (sameClassLeft <= vagasDaClasse(s, botId, lot.classe) * 2) scarcity = 1.3;
  }
  const mood = 0.85 + rng() * 0.3;
  return Math.min(maxBid(s, botId), Math.round(perSlot * quality * scarcity * gosto * mood));
}

/**
 * Quando precisa trocar (Chorinho, ou time cheio no modo livre), o bot só entra se o lote for melhor
 * que o lutador que sairia. Quanto maior o ganho de OVR, mais do saldo ele topa gastar; o resto guarda.
 */
function trocaValuation(s: AuctionState, botId: string, lot: Character, rng: Rng): number {
  const bot = player(s, botId)!;
  const out = replacedBy(s, bot, lot.classe);
  if (replaceSlot(bot, lot.classe) < 0) return 0;
  const gain = lot.ovr - (out?.char.ovr ?? 0);
  if (gain <= 0) return 0;
  const lotsLeft = Math.max(1, s.lots.length - s.lotIndex);
  const share = Math.min(0.9, (gain / 25) * (0.5 + 1.5 / lotsLeft));
  const mood = 0.85 + rng() * 0.3;
  return Math.min(maxBid(s, botId), Math.max(1, Math.round(bot.saldo * share * mood)));
}

function vagasDaClasse(s: AuctionState, botId: string, classe: string): number {
  const bot = player(s, botId)!;
  const taken = new Set(bot.time.map((o) => o.slot));
  return getFormation(bot.formacao).slots.filter((sl, i) => sl.classe === classe && !taken.has(i)).length;
}

export type BotMove = number | 'passar' | null;

/**
 * Decide o que o bot faz neste tique (200 ms): lance, passar ou nada.
 * `limit` fica fixo por lote (passe o mesmo valor a cada tique) para o bot não oscilar.
 */
export function botDecide(s: AuctionState, botId: string, limit: number, rng: Rng, now: number): BotMove {
  const bot = player(s, botId);
  if (!bot || now < s.lotStartsAt || !canStillBid(s, bot)) return null;
  const min = minBid(s);
  const remaining = s.lotEndsAt - now;
  if (min > limit) return rng() < 0.12 ? 'passar' : null;
  // Pouca pressa no começo do lote, mais vontade perto do fim.
  const chance = remaining < 2500 ? 0.07 : 0.025;
  if (rng() > chance) return null;
  // Lances em saltos: a disputa termina em poucos lances, não de R$1 em R$1.
  const roll = rng();
  if (roll < 0.4) return min;
  if (roll < 0.6) return Math.min(limit, min + 4);
  const jump = Math.round((limit - min) * (0.3 + rng() * 0.3));
  return Math.min(limit, min + jump);
}

/**
 * Roda o leilão inteiro na hora, em tempo falso, com todo mundo (inclusive o humano) jogando como bot.
 * Serve para testar as telas depois do leilão sem esperar os lotes.
 */
export function autoAuction(teamSize: TeamSize, people: { id: string; nome: string; bot: boolean; formacao: string }[], pool: Character[], seed: number, modo: Modo = 'formacao'): AuctionState {
  const rng = mulberry32(seed ^ 0x7e57);
  const TICK = 200;
  let now = 0;
  let s = createAuction(teamSize, people, pool, seed, now, { modo });
  let limitsLot = -1;
  let limits: Record<string, number> = {};
  while (s.status === 'rodando') {
    now += TICK;
    s = tick(s, now);
    if (s.status !== 'rodando') break;
    // Quem está só assistindo a simulação não escolhe vaga: a reserva é encaixada na hora.
    for (const p of s.players) if (reservaDe(p)) s = autoPlace(s, p.id, now);
    if (limitsLot !== s.lotIndex) {
      limits = Object.fromEntries(s.players.map((p) => [p.id, botValuation(s, p.id, rng)]));
      limitsLot = s.lotIndex;
    }
    for (const p of shuffle(rng, s.players)) {
      const move = botDecide(s, p.id, limits[p.id], rng, now);
      if (move === null) continue;
      const r = move === 'passar' ? passLot(s, p.id, now) : placeBid(s, p.id, move, now);
      if (r.ok) {
        s = r.state;
        break;
      }
    }
  }
  return s;
}
