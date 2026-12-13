import { describe, expect, it } from 'vitest';
import type { AuctionPlayer } from './auction';
import { autoAuction, BOT_NAMES, botFormation } from './bots';
import {
  CARTAS,
  CARTA_IDS,
  cartasView,
  createCartas,
  comecarRodadas,
  escolherCarta,
  guardarCarta,
  jogarCarta,
  opcoesDeJogada,
  passarVez,
  segurarCarta,
  tickCartas,
  type CartaId,
  type CartasState,
} from './cartas';
import { tierOf, TIERS } from '../../core/classes';
import { POOL } from '../../core/characters';
import { LIVRE } from './formations';
import { mulberry32 } from '../../core/rng';
import type { Modo } from './auction';

function nova(seed = 7, modo: Modo = 'formacao', gente = 4) {
  const rng = mulberry32(seed);
  const people = BOT_NAMES.slice(0, gente).map((nome, i) => ({ id: `p${i}`, nome, bot: true, formacao: modo === 'livre' ? LIVRE : botFormation(3, rng) }));
  return createCartas(autoAuction(3, people, POOL, seed, modo), 0);
}

/** Rodadas abertas com a carta de cada um definida pelo teste; a ordem começa por quem o teste quiser. */
function rodadas(cartas: Record<string, CartaId>, seed = 7, modo: Modo = 'formacao'): CartasState {
  const c = comecarRodadas(nova(seed, modo), 0);
  const ids = Object.keys(cartas);
  return { ...c, escolhidas: { ...c.escolhidas, ...cartas }, ordem: [...ids, ...c.ordem.filter((x) => !ids.includes(x))], abreEm: 0, prazo: 30_000 };
}

const time = (c: CartasState, id: string) => c.players.find((p) => p.id === id)!.time;
const resumo = (ps: AuctionPlayer[]) => ps.map((p) => p.time.length);

function jogar(c: CartasState, id: string, filtro: Parameters<typeof Array.prototype.find>[0] = () => true) {
  const op = opcoesDeJogada(c, id).find(filtro as (o: unknown) => boolean)!;
  expect(op).toBeDefined();
  const r = jogarCarta(c, id, op, c.abreEm);
  if (!r.ok) throw new Error(r.erro);
  return { c: r.state, j: r.state.jogadas.at(-1)!, op };
}

describe('escolha secreta', () => {
  it('cada um tem 5 cartas diferentes, pega uma e as rodadas começam quando todos guardam', () => {
    let c = nova();
    for (const p of c.players) {
      expect(new Set(c.maos[p.id]).size).toBe(5);
      const r = escolherCarta(c, p.id, 2);
      if (!r.ok) throw new Error(r.erro);
      c = r.state;
      expect(escolherCarta(c, p.id, 3).ok).toBe(false);
      const g = guardarCarta(c, p.id, 100);
      if (!g.ok) throw new Error(g.erro);
      c = g.state;
    }
    expect(c.etapa).toBe('rodadas');
    const forca = (id: string) => time(c, id).reduce((n, o) => n + o.char.ovr, 0);
    for (let i = 1; i < c.ordem.length; i++) expect(forca(c.ordem[i - 1])).toBeGreaterThanOrEqual(forca(c.ordem[i]));
  });

  it('a view não entrega a carta de ninguém nem as mãos', () => {
    let c = nova();
    const r = escolherCarta(c, 'p0', 0);
    if (!r.ok) throw new Error(r.erro);
    c = r.state;
    const outro = JSON.stringify(cartasView(c, 'p1'));
    expect(cartasView(c, 'p0').eu?.carta).toBe(c.maos.p0[0]);
    expect(cartasView(c, 'p1').eu?.carta).toBeNull();
    expect(outro).not.toContain('maos');
    expect(outro).not.toContain('escolhidas');
    expect(cartasView(c, null).eu).toBeNull();
  });
});

describe('melhorias', () => {
  it('Promoção sobe um nível mantendo a classe', () => {
    const c = rodadas({ p0: 'promocao' });
    const { j } = jogar(c, 'p0');
    const [m] = j.mudancas;
    expect(m.entrou.classe).toBe(m.saiu.classe);
    expect(TIERS.indexOf(tierOf(m.entrou.ovr))).toBe(TIERS.indexOf(tierOf(m.saiu.ovr)) + 1);
  });

  it('Segunda chance só traz quem ficou sem dono', () => {
    const c = rodadas({ p0: 'segunda-chance' });
    const { j } = jogar(c, 'p0');
    expect(c.sobras.map((x) => x.id)).toContain(j.mudancas[0].entrou.id);
  });

  it('Olheiro mostra no máximo 3', () => {
    const c = rodadas({ p0: 'olheiro' });
    const { j } = jogar(c, 'p0');
    expect(j.ofertas!.length).toBeLessThanOrEqual(3);
    expect(j.ofertas!.map((x) => x.id)).toContain(j.mudancas[0].entrou.id);
  });
});

describe('ataques e defesas', () => {
  it('Praga transforma o lutador do alvo em Tiriça, e o alvo não pode ser atacado de novo', () => {
    const c = rodadas({ p0: 'praga', p1: 'rebaixamento', p2: 'peter' });
    const a = jogar(c, 'p0', (o: { alvo: string }) => o.alvo === 'p2');
    expect(tierOf(a.j.mudancas[0].entrou.ovr)).toBe('tirica');
    expect(a.j.mudancas[0].dono).toBe('p2');
    expect(opcoesDeJogada(a.c, 'p1').some((o) => o.alvo === 'p2')).toBe(false);
  });

  it('Troca forçada troca os dois e, com formação, só dentro da mesma classe', () => {
    const c = rodadas({ p0: 'troca' });
    const { j } = jogar(c, 'p0');
    const [meu, dele] = j.mudancas;
    expect(meu.entrou.id).toBe(dele.saiu.id);
    expect(dele.entrou.id).toBe(meu.saiu.id);
    expect(meu.saiu.classe).toBe(dele.saiu.classe);
  });

  it('Marmita leva o lutador do alvo e deixa um Tiriça', () => {
    const c = rodadas({ p0: 'marmita' });
    const { j } = jogar(c, 'p0');
    const [meu, dele] = j.mudancas;
    expect(meu.entrou.id).toBe(dele.saiu.id);
    expect(tierOf(dele.entrou.ovr)).toBe('tirica');
  });

  it('Habeas corpus bloqueia e é gasto; a vez de quem se defendeu é pulada', () => {
    const c = rodadas({ p0: 'praga', p1: 'habeas', p2: 'peter' });
    const { c: depois, j } = jogar(c, 'p0', (o: { alvo: string }) => o.alvo === 'p1');
    expect(j.defesa).toBe('habeas');
    expect(j.mudancas).toEqual([]);
    expect(j.mirado).toBeDefined();
    expect(depois.gastas).toContain('p1');
    const r = passarVez(depois, 'p0', depois.abreEm);
    if (!r.ok) throw new Error(r.erro);
    expect(r.state.ordem[r.state.vez]).toBe('p2');
  });

  it('Uno reverso devolve o ataque para quem mandou', () => {
    const c = rodadas({ p0: 'praga', p1: 'reverso' });
    const { j } = jogar(c, 'p0', (o: { alvo: string }) => o.alvo === 'p1');
    expect(j.defesa).toBe('reverso');
    expect(j.mudancas.map((m) => m.dono)).toEqual(['p0']);
    expect(tierOf(j.mudancas[0].entrou.ovr)).toBe('tirica');
  });

  it('defesa segurada continua armada', () => {
    const c = rodadas({ p0: 'habeas', p1: 'praga' });
    const r = segurarCarta(c, 'p0', 0);
    if (!r.ok) throw new Error(r.erro);
    const { j } = jogar(r.state, 'p1', (o: { alvo: string }) => o.alvo === 'p0');
    expect(j.defesa).toBe('habeas');
  });

  it('recusa jogada fora da vez ou que não existe', () => {
    const c = rodadas({ p0: 'praga' });
    expect(jogarCarta(c, 'p1', {}, 0)).toMatchObject({ ok: false, erro: 'Espere a sua vez.' });
    expect(jogarCarta(c, 'p0', { alvo: 'p0', slot: 0 }, 0)).toMatchObject({ ok: false });
  });
});

describe('passar a vez', () => {
  it('quem joga fica com a vez até apertar o botão, e só depois de o efeito terminar', () => {
    const { c } = jogar(rodadas({ p0: 'peter' }), 'p0');
    expect(c.mostrando).toBe(true);
    expect(c.ordem[c.vez]).toBe('p0');
    expect(tickCartas(c, c.prazo - 1, [])).toBe(c);
    expect(segurarCarta(c, 'p0', c.abreEm)).toMatchObject({ ok: false });
    expect(passarVez(c, 'p0', c.abreEm - 1)).toMatchObject({ ok: false, erro: 'Espere o efeito acabar.' });
    expect(passarVez(c, 'p1', c.abreEm)).toMatchObject({ ok: false });
    const r = passarVez(c, 'p0', c.abreEm);
    if (!r.ok) throw new Error(r.erro);
    expect(r.state.mostrando).toBe(false);
    expect(r.state.vez).toBe(1);
  });

  it('sem o botão a vez passa sozinha; bot passa depois do tempo de leitura', () => {
    const { c } = jogar(rodadas({ p0: 'peter' }), 'p0');
    expect(tickCartas(c, c.prazo, []).vez).toBe(1);
    expect(tickCartas(c, c.abreEm + c.config.leituraMs - 1, ['p0']).vez).toBe(0);
    expect(tickCartas(c, c.abreEm + c.config.leituraMs, ['p0']).vez).toBe(1);
  });
});

describe('caos', () => {
  it('Rodízio passa o melhor de cada um para o próximo da ordem', () => {
    const c = rodadas({ p0: 'rodizio' });
    const { j } = jogar(c, 'p0');
    expect(j.mudancas).toHaveLength(4);
    const doAnterior = j.mudancas.find((m) => m.dono === c.ordem[1])!;
    const melhorDoPrimeiro = [...time(c, c.ordem[0])].sort((a, b) => b.char.ovr - a.char.ovr)[0].char;
    expect(doAnterior.entrou.id).toBe(melhorDoPrimeiro.id);
  });

  it('Peter não muda nada', () => {
    const c = rodadas({ p0: 'peter' });
    const { c: depois, j } = jogar(c, 'p0');
    expect(j.mudancas).toEqual([]);
    expect(depois.players).toEqual(c.players);
  });
});

describe('partida inteira no automático', () => {
  it.each(['formacao', 'livre'] as const)('termina, com os times do mesmo tamanho (%s)', (modo) => {
    for (let seed = 1; seed <= 60; seed++) {
      let c = nova(seed, modo, modo === 'livre' ? 8 : 6);
      const tamanhos = resumo(c.players);
      const auto = c.players.map((p) => p.id);
      for (let now = 0; c.etapa !== 'fim' && now < 600_000; now += 500) c = tickCartas(c, now, auto);
      expect(c.etapa).toBe('fim');
      expect(resumo(c.players)).toEqual(tamanhos);
      for (const p of c.players) expect(new Set(p.time.map((o) => o.slot)).size).toBe(p.time.length);
    }
  });

  it('toda carta tem nome e efeito', () => {
    expect(CARTA_IDS).toHaveLength(14);
    for (const id of CARTA_IDS) expect(CARTAS[id].efeito.length).toBeGreaterThan(5);
  });
});
