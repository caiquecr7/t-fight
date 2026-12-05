import { describe, expect, it } from 'vitest';
import { canStillBid, chooseSwap, createAuction, currentLot, type AuctionState, finish, freeSlots, lotCount, lotInfo, maxBid, passLot, placeBid, setFormation, tick } from './auction';
import { getFormation } from './formations';
import { createBattle, defaultLines, simulateBattle, type TeamInput } from './battle';
import { POOL } from './characters';
import { roundRobin, standings, type MatchRecord } from './championship';
import { tierOf } from './classes';

const F5 = ['vanguarda', 'artilharia', 'cacadores', 'santuario'];
const people = ['eu', 'b1', 'b2', 'b3'].map((id, i) => ({ id, nome: id, bot: id !== 'eu', formacao: F5[i] }));
/** Põe 'eu' numa formação com vaga para a classe do lote atual. */
function fit(s: AuctionState): AuctionState {
  const lot = currentLot(s)!;
  const f = ['ferro', 'vanguarda', 'artilharia', 'cacadores', 'santuario'].find((x) => getFormation(x).slots.some((sl) => sl.classe === lot.classe))!;
  const r = setFormation(s, 'eu', f);
  if (!r.ok) throw new Error(r.erro);
  return r.state;
}
const T0 = 2_200; // o primeiro lote abre depois da pausa inicial

describe('pool', () => {
  it('tem todos os nomes, ids únicos e nenhum Tiriça', () => {
    expect(POOL.length).toBe(77);
    expect(new Set(POOL.map((c) => c.id)).size).toBe(POOL.length);
    expect(POOL.every((c) => tierOf(c.ovr) !== 'tirica' && c.ovr <= 95)).toBe(true);
  });
});

describe('leilão', () => {
  it('cria 8 lotes por jogador com time de 5 e 5 com time de 3', () => {
    expect(createAuction(5, people, POOL, 1, 0).lots).toHaveLength(lotCount(5, 4));
    const p3 = people.map((p, i) => ({ ...p, formacao: ['muralha', 'emboscada', 'faisca', 'duelo'][i] }));
    expect(createAuction(3, p3, POOL, 1, 0).lots).toHaveLength(20);
  });

  it('valida lances', () => {
    const s = fit(createAuction(5, people, POOL, 1, 0));
    expect(maxBid(s, 'eu')).toBe(96);
    expect(placeBid(s, 'eu', 5, 100).ok).toBe(false); // lote ainda não abriu
    expect(placeBid(s, 'eu', 0, T0).ok).toBe(false);
    expect(placeBid(s, 'eu', 97, T0).ok).toBe(false);
    expect(placeBid(s, 'eu', 1.5, T0).ok).toBe(false);
    const r = placeBid(s, 'eu', 10, T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(placeBid(r.state, 'b1', 10, T0 + 100).ok).toBe(false);
    expect(placeBid(r.state, 'eu', 11, T0 + 100).ok).toBe(false);
    expect(placeBid(s, 'eu', 10, T0, 3).ok).toBe(false);
  });

  it('todo lance garante pelo menos 3 s', () => {
    const s = fit(createAuction(5, people, POOL, 1, 0));
    const r = placeBid(s, 'eu', 5, T0 + 9_000);
    expect(r.ok && r.state.lotEndsAt).toBe(T0 + 12_000);
    const r2 = placeBid(s, 'eu', 5, T0 + 1_000);
    expect(r2.ok && r2.state.lotEndsAt).toBe(T0 + 10_000);
  });

  it('só aceita lance se a formação tem vaga livre da classe', () => {
    const s = fit(createAuction(5, people, POOL, 3, 0));
    const lot = currentLot(s)!;
    const semVaga = getFormation(s.players[0].formacao).slots.every((sl) => sl.classe !== lot.classe);
    expect(semVaga).toBe(false);
    const other = ['ferro', 'vanguarda', 'artilharia', 'cacadores', 'santuario'].find((f) => !getFormation(f).slots.some((sl) => sl.classe === lot.classe));
    if (!other) return;
    const changed = setFormation(s, 'eu', other);
    expect(changed.ok).toBe(true);
    if (changed.ok) expect(placeBid(changed.state, 'eu', 1, T0).ok).toBe(false);
  });

  it('fecha na hora quando todos passam, vendendo para quem estava levando', () => {
    let s = fit(createAuction(5, people, POOL, 7, 0));
    for (const id of ['b1', 'b2', 'b3']) {
      const same = setFormation(s, id, s.players[0].formacao);
      if (same.ok) s = same.state;
    }
    const r = placeBid(s, 'eu', 3, T0);
    if (!r.ok) throw new Error(r.erro);
    s = r.state;
    const rivals = s.players.filter((p) => canStillBid(s, p)).map((p) => p.id);
    expect(rivals.length).toBeGreaterThan(0);
    for (const id of rivals.slice(0, -1)) {
      const p = passLot(s, id, T0 + 10);
      if (!p.ok) throw new Error(p.erro);
      s = p.state;
    }
    expect(tick(s, T0 + 20).lotIndex).toBe(0);
    const p = passLot(s, rivals.at(-1)!, T0 + 30);
    if (!p.ok) throw new Error(p.erro);
    const closed = tick(p.state, T0 + 40);
    expect(closed.lotIndex).toBeGreaterThan(0);
    expect(closed.vendas.find((v) => v.char.id === currentLot(s)!.id)).toMatchObject({ playerId: 'eu', valor: 3, motivo: 'todos-passaram' });
    expect(passLot(r.state, 'eu', T0 + 50).ok).toBe(false); // quem está levando não passa
  });

  it('lote em que ninguém tem vaga da classe é pulado', () => {
    const tanks = people.map((p) => ({ ...p, formacao: 'muralha' }));
    const s = createAuction(3, tanks, POOL, 11, 0);
    const lot = currentLot(s)!;
    expect(['tanque', 'guerreiro']).toContain(lot.classe);
    expect(s.vendas.every((v) => v.motivo === 'sem-interessados')).toBe(true);
  });

  it('troca de formação só se os comprados couberem', () => {
    let s = fit(createAuction(5, people, POOL, 7, 0));
    const r = placeBid(s, 'eu', 30, T0);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, T0 + 10_000);
    const bought = s.players.find((p) => p.id === 'eu')!.time[0].char.classe;
    const fits = ['ferro', 'vanguarda', 'artilharia', 'cacadores', 'santuario'].filter((f) => getFormation(f).slots.some((sl) => sl.classe === bought));
    const nope = ['ferro', 'vanguarda', 'artilharia', 'cacadores', 'santuario'].filter((f) => !fits.includes(f));
    expect(setFormation(s, 'eu', fits[0]).ok).toBe(true);
    if (nope[0]) expect(setFormation(s, 'eu', nope[0]).ok).toBe(false);
    expect(setFormation(s, 'eu', 'muralha').ok).toBe(false); // tamanho errado
  });

  it('cobra o vencedor e preenche vagas com Tiriça da mesma classe no fim', () => {
    let s = fit(createAuction(5, people, POOL, 7, 0));
    const r = placeBid(s, 'eu', 30, T0);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, T0 + 10_000);
    const eu = s.players.find((p) => p.id === 'eu')!;
    expect(eu.saldo).toBe(70);
    expect(eu.time).toHaveLength(1);
    s = finish(s);
    expect(s.status).toBe('encerrado');
    for (const p of s.players) {
      expect(p.time).toHaveLength(5);
      const f = getFormation(p.formacao);
      p.time.forEach((o) => expect(o.char.classe).toBe(f.slots[o.slot].classe));
      p.time.filter((o) => o.tirica).forEach((o) => expect(tierOf(o.char.ovr)).toBe('tirica'));
    }
    const ids = s.players.flatMap((p) => p.time.map((o) => o.char.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('quando os lotes normais acabam, vagas vazias viram Tiriça e começa o Chorinho', () => {
    // Ninguém dá lance: todos os lotes normais fecham sem dono.
    let s = createAuction(3, people.map((p) => ({ ...p, formacao: 'muralha' })), POOL, 5, 0);
    const normais = s.lots.length;
    while (s.fase === 'leilao') s = tick(s, s.lotEndsAt);
    expect(s.status).toBe('rodando');
    // Os Tiriças já estão no time antes do primeiro lote do Chorinho.
    for (const p of s.players) {
      expect(p.time).toHaveLength(3);
      p.time.forEach((o) => {
        expect(o.tirica).toBe(true);
        expect(tierOf(o.char.ovr)).toBe('tirica');
        expect(o.char.classe).toBe(getFormation('muralha').slots[o.slot].classe);
      });
    }
    expect(s.chorinho!.inicio).toBe(normais);
    // Muralha = 2 tanques + 1 guerreiro: 2 Tiriças de tanque no mesmo time = 2 rodadas, cada uma com tanque e guerreiro.
    expect(s.chorinho!.rodadas).toEqual([1, 1, 2, 2]);
    const extras = s.lots.slice(normais);
    expect(extras.filter((c) => c.classe === 'tanque')).toHaveLength(2);
    expect(extras.filter((c) => c.classe === 'guerreiro')).toHaveLength(2);
    const tiricaIds = new Set(s.players.flatMap((p) => p.time.map((o) => o.char.id)));
    expect(extras.some((c) => tiricaIds.has(c.id))).toBe(false);
    expect(lotInfo(s, normais)).toMatchObject({ chorinho: true, rodada: 1, rodadas: 2, lote: 1, total: 2 });
    expect(lotInfo(s, 0)).toMatchObject({ chorinho: false, lote: 1, total: normais });
    expect(setFormation(s, 'eu', 'muralha').ok).toBe(false); // formação travada no Chorinho

    const tanques = (id: string) =>
      s.players.find((p) => p.id === id)!.time.filter((o) => o.slot < 2).sort((a, b) => a.char.ovr - b.char.ovr); // Muralha: vagas 0 e 1 são de tanque
    const ateTanque = () => {
      while (s.status === 'rodando' && currentLot(s)!.classe !== 'tanque') s = tick(s, s.lotEndsAt);
    };
    const ganha = (valor: number) => {
      const r = placeBid(s, 'eu', valor, s.lotStartsAt);
      if (!r.ok) throw new Error(r.erro);
      s = tick(r.state, r.state.lotEndsAt);
    };

    // 1º tanque do Chorinho: 'eu' ganha e escolhe manter o pior, tirando o melhor.
    ateTanque();
    const lot = currentLot(s)!;
    const [pior, melhor] = tanques('eu');
    ganha(10);
    expect(s.troca).toMatchObject({ playerId: 'eu', char: lot, opcoes: [0, 1], padrao: pior.slot });
    expect(s.players.find((p) => p.id === 'eu')!.saldo).toBe(100); // só paga quando a troca fecha
    expect(tick(s, s.troca!.prazo - 1)).toBe(s); // o próximo lote espera a escolha
    expect(chooseSwap(s, 'b1', melhor.slot, s.troca!.prazo - 1).ok).toBe(false);
    expect(chooseSwap(s, 'eu', 2, s.troca!.prazo - 1).ok).toBe(false); // vaga de guerreiro
    const c = chooseSwap(s, 'eu', melhor.slot, s.troca!.prazo - 1);
    if (!c.ok) throw new Error(c.erro);
    s = c.state;
    let eu = s.players.find((p) => p.id === 'eu')!;
    expect(eu.saldo).toBe(90);
    expect(eu.time).toHaveLength(3);
    expect(eu.time.find((o) => o.slot === melhor.slot)).toMatchObject({ char: lot, tirica: false, preco: 10 });
    expect(eu.time.find((o) => o.slot === pior.slot)!.char.id).toBe(pior.char.id);
    expect(s.vendas.at(-1)!.substituiu!.id).toBe(melhor.char.id);

    // 2º tanque: 'eu' não escolhe; quando o tempo acaba, sai o de menor OVR.
    ateTanque();
    const lot2 = currentLot(s)!;
    const menor = tanques('eu')[0];
    ganha(5);
    s = tick(s, s.troca!.prazo);
    eu = s.players.find((p) => p.id === 'eu')!;
    expect(s.troca).toBeNull();
    expect(eu.saldo).toBe(85);
    expect(eu.time.find((o) => o.slot === menor.slot)!.char.id).toBe(lot2.id);

    while (s.status === 'rodando') s = tick(s, s.troca?.prazo ?? s.lotEndsAt);
    for (const p of s.players) expect(p.time).toHaveLength(3);
  });

  it('no leilão normal time completo não dá lance; no Chorinho dá, trocando o pior da classe', () => {
    let s = createAuction(3, [{ ...people[0], formacao: 'muralha' }, { ...people[1], formacao: 'muralha' }], POOL, 21, 0);
    let completoNoNormal = false;
    while (s.fase === 'leilao') {
      const eu = s.players[0];
      if (freeSlots(s, eu) === 0) {
        completoNoNormal = true;
        expect(placeBid(s, 'eu', 1, s.lotStartsAt).ok).toBe(false);
      }
      const r = placeBid(s, 'eu', 1, s.lotStartsAt);
      s = r.ok ? tick(r.state, r.state.lotEndsAt) : tick(s, s.lotEndsAt);
    }
    expect(completoNoNormal).toBe(true);
    const eu = s.players[0];
    expect(eu.time.every((o) => !o.tirica)).toBe(true);
    // No Chorinho, mesmo completo, pode dar lance com o saldo inteiro.
    expect(maxBid(s, 'eu')).toBe(eu.saldo);
    expect(placeBid(s, 'eu', eu.saldo, s.lotStartsAt).ok).toBe(true);
  });

  it('no Chorinho saem bem mais comuns que no leilão normal', () => {
    const count = { comum: 0, raro: 0, lendario: 0, tirica: 0 };
    for (let seed = 1; seed <= 150; seed++) {
      let s = createAuction(5, people, POOL, seed, 0);
      while (s.fase === 'leilao') s = tick(s, s.lotEndsAt);
      for (const c of s.lots.slice(s.chorinho!.inicio)) count[tierOf(c.ovr)]++;
    }
    const total = count.comum + count.raro + count.lendario;
    expect(total).toBeGreaterThan(500);
    expect(count.comum / total).toBeGreaterThan(0.72);
    expect(count.lendario / total).toBeLessThan(0.08);
  });
});

describe('batalha', () => {
  const team = (offset: number): TeamInput => ({
    nome: 'T',
    postura: 'equilibrada',
    membros: defaultLines(POOL.slice(offset, offset + 5)),
  });

  it('é determinística pela semente', () => {
    const x = simulateBattle(team(0), team(5), 42);
    const y = simulateBattle(team(0), team(5), 42);
    expect(x).toEqual(y);
  });

  it('ao vivo, rodada a rodada, dá a mesma luta; trocar a postura no meio muda o resto', () => {
    const live = createBattle(team(0), team(5), 42);
    const eventos = [];
    while (!live.done) eventos.push(...live.step());
    expect(eventos).toEqual(simulateBattle(team(0), team(5), 42).eventos);

    const changed = createBattle(team(0), team(5), 42);
    const first = changed.step();
    changed.stances[0] = 'agressiva';
    while (!changed.done) changed.step();
    expect(changed.result().eventos.slice(0, first.length)).toEqual(eventos.slice(0, first.length));
    expect(changed.result().eventos).not.toEqual(eventos);
  });

  it('termina com vencedor ou empate em até 20 rodadas', () => {
    for (let seed = 0; seed < 200; seed++) {
      const r = simulateBattle(team(0), team(10), seed);
      expect(r.rodadas).toBeLessThanOrEqual(20);
      if (r.vencedor !== null) expect(r.vivos[r.vencedor === 0 ? 1 : 0]).toBe(0);
      expect(r.eventos.at(-1)).toEqual({ tipo: 'fim', vencedor: r.vencedor });
    }
  });

  it('erro não causa dano e crítico dobra o dano (zebra)', () => {
    let erros = 0;
    let criticos = 0;
    for (let seed = 0; seed < 200; seed++) {
      for (const e of simulateBattle(team(0), team(5), seed).eventos) {
        if (e.tipo !== 'ataque') continue;
        if (e.errou) {
          erros++;
          expect(e.dano).toBe(0);
        } else if (e.critico) {
          criticos++;
          expect(e.dano).toBeGreaterThan(0);
        }
      }
    }
    expect(erros).toBeGreaterThan(0);
    expect(criticos).toBeGreaterThan(0);
  });
});

describe('campeonato', () => {
  it('todos se enfrentam uma vez', () => {
    for (const n of [4, 5, 8]) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const f = roundRobin(ids);
      expect(f).toHaveLength((n * (n - 1)) / 2);
      const pairs = new Set(f.map((x) => [x.a, x.b].sort().join('|')));
      expect(pairs.size).toBe(f.length);
    }
  });

  it('ordena por pontos, depois vivos, depois PV', () => {
    const rec = (a: string, b: string, vencedor: string | null, vivos: [number, number], pv: [number, number]): MatchRecord => ({
      fixtureId: `${a}${b}`, a, b, seed: 0, times: [] as never, vencedor, vivos, pvRestante: pv, rodadas: 1,
    });
    const t = standings(
      [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }, { id: 'c', nome: 'C' }],
      [rec('a', 'b', null, [2, 3], [10, 10]), rec('c', 'a', 'a', [0, 1], [0, 5])],
    );
    expect(t.map((s) => [s.id, s.pts])).toEqual([['a', 4], ['b', 1], ['c', 0]]);
  });
});
