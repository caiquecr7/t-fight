import { describe, expect, it } from 'vitest';
import { temVagaNoTime, canStillBid, chooseSwap, createAuction, currentLot, type AuctionState, finish, freeSlots, lotCount, lotInfo, maxBid, type Owned, passLot, placeBid, placeReserve, reservaDe, setFormation, tick, chorinhoPausa, chorinhoStarting } from './auction';
import { fitsStrictly, formationsFor, getFormation } from './formations';
import { createBattle, defaultLines, simulateBattle, type TeamInput } from './battle';
import { OVERRIDES, POOL, type Character } from '../../core/characters';
import { roundRobin, standings, type MatchRecord } from './championship';
import { TIER_RANGE, tierOf } from '../../core/classes';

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
const own = (char: Character, slot: number | null): Owned => ({ char, preco: 1, tirica: false, slot });
/** Quem ganhou um lutador escolhe a vaga: troca para uma formação que comporta o time (se houver) e clica numa vaga livre, de preferência da classe dele. */
function posiciona(s0: AuctionState, id: string, now = s0.lotStartsAt): AuctionState {
  const p0 = s0.players.find((p) => p.id === id)!;
  const r0 = reservaDe(p0)!;
  const chars = p0.time.map((o) => o.char);
  const f = formationsFor(s0.config.teamSize).find((x) => fitsStrictly(chars, x)) ?? getFormation(p0.formacao);
  const troca = setFormation(s0, id, f.id);
  if (!troca.ok) throw new Error(troca.erro);
  const p = troca.state.players.find((x) => x.id === id)!;
  const livres = getFormation(p.formacao).slots.map((sl, i) => ({ sl, i })).filter(({ i }) => !p.time.some((o) => o.slot === i));
  const slot = (livres.find(({ sl }) => sl.classe === r0.char.classe) ?? livres[0]).i;
  const r = placeReserve(troca.state, id, slot, now);
  if (!r.ok) throw new Error(r.erro);
  return r.state;
}

describe('pool', () => {
  it('tem todos os nomes, ids únicos e OVR de 62 a 94 definido à mão', () => {
    expect(POOL.length).toBe(105);
    expect(new Set(POOL.map((c) => c.id)).size).toBe(POOL.length);
    expect(POOL.every((c) => c.ovr >= TIER_RANGE[tierOf(c.ovr)][0] && c.ovr <= TIER_RANGE[tierOf(c.ovr)][1])).toBe(true);
    expect(POOL.every((c) => OVERRIDES[c.nome]?.classe === c.classe && OVERRIDES[c.nome]?.ovr === c.ovr)).toBe(true);
  });

  it('mantém os ids que já tinham foto, mesmo com nomes repetidos', () => {
    const id = (nome: string) => POOL.find((c) => c.nome === nome)?.id;
    expect(id('Juan')).toBe('juan');
    expect(id('Juan ???')).toBe('juan-2');
    expect(id('GTA 6')).toBe('gta-6');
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

  it('lance vale mesmo sem vaga da classe na formação atual', () => {
    // 'eu' está em Vanguarda, que não tem mago.
    const s = { ...createAuction(5, people, POOL, 3, 0), lots: [POOL.find((c) => c.classe === 'mago')!], lotIndex: 0 };
    expect(getFormation(s.players[0].formacao).slots.some((sl) => sl.classe === 'mago')).toBe(false);
    expect(temVagaNoTime(s, s.players[0], 'mago')).toBe(true);
    expect(placeBid(s, 'eu', 1, T0).ok).toBe(true);
  });

  it('lance vale até sem vaga da classe em nenhuma formação: o lutador joga fora de posição', () => {
    const base = createAuction(3, people.map((p) => ({ ...p, formacao: 'muralha' })), POOL, 3, 0);
    const [t1, t2, t3] = POOL.filter((c) => c.classe === 'tanque');
    const s = {
      ...base,
      lots: [t3],
      lotIndex: 0,
      players: base.players.map((p) => (p.id === 'eu' ? { ...p, time: [own(t1, 0), own(t2, 1)] } : p)),
    };
    // Time de 3 com 2 tanques: nenhuma formação tem 3 vagas de tanque, mas ainda sobra uma vaga no time.
    expect(temVagaNoTime(s, s.players[0], 'tanque')).toBe(true);
    expect(placeBid(s, 'eu', 1, T0).ok).toBe(true);
  });

  it('lutador ganho fica na reserva sem entrar sozinho numa vaga, e o lance fica travado até a vaga ser escolhida', () => {
    let s = fit(createAuction(5, people, POOL, 7, 0));
    const r = placeBid(s, 'eu', 30, T0);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, T0 + 10_000);
    const eu = s.players.find((p) => p.id === 'eu')!;
    expect(eu.time).toHaveLength(1);
    expect(eu.time[0].slot).toBeNull();
    expect(eu.saldo).toBe(70);
    expect(placeBid(s, 'eu', 1, s.lotStartsAt).ok).toBe(false);
    expect(placeReserve(s, 'eu', 99, s.lotStartsAt).ok).toBe(false);
    // Vaga de outra classe vale (fora de posição).
    const outraClasse = getFormation(eu.formacao).slots.findIndex((sl) => sl.classe !== eu.time[0].char.classe);
    const fora = placeReserve(s, 'eu', outraClasse, s.lotStartsAt);
    expect(fora.ok).toBe(true);
    if (fora.ok) expect(fora.state.players.find((p) => p.id === 'eu')!.time[0].slot).toBe(outraClasse);
    s = posiciona(s, 'eu');
    const depois = s.players.find((p) => p.id === 'eu')!;
    expect(reservaDe(depois)).toBeUndefined();
    expect(depois.time[0].slot).not.toBeNull();
  });

  it('qualquer formação do tamanho do time serve, mesmo sem vaga da classe do lutador da reserva', () => {
    let s = fit(createAuction(5, people, POOL, 7, 0));
    const r = placeBid(s, 'eu', 30, T0);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, T0 + 10_000);
    for (const f of formationsFor(5)) {
      const t = setFormation(s, 'eu', f.id);
      expect(t.ok).toBe(true);
      if (t.ok) expect(reservaDe(t.state.players[0])).toBeDefined(); // continua esperando vaga
    }
  });

  it('se os lotes acabam com lutador na reserva, o leilão espera a vaga e só então segue para o Chorinho', () => {
    let s = createAuction(3, people.map((p) => ({ ...p, formacao: 'muralha' })), POOL, 5, 0);
    // Ninguém dá lance até o último lote, que 'eu' leva.
    while (s.lotIndex < s.lots.length - 1) s = tick(s, s.lotEndsAt);
    const r = placeBid(s, 'eu', 5, s.lotStartsAt);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, r.state.lotEndsAt);
    expect(s.fase).toBe('leilao');
    expect(s.status).toBe('rodando');
    expect(currentLot(s)).toBeUndefined();
    // Espera, mas não para sempre: o relógio da espera começa no primeiro tique e a escolha é a vaga que o jogador der.
    const t0 = s.lotEndsAt + 1_000;
    const esperando = tick(s, t0);
    expect(esperando.esperaDesde).toBe(t0);
    expect(tick(esperando, t0 + esperando.config.reservaMs - 1)).toBe(esperando);
    // Escolheu tarde: mesmo assim o Chorinho ganha a pausa inteira (porta e Tiriças) a partir de agora.
    const tarde = t0 + 15_000;
    s = posiciona(esperando, 'eu', tarde);
    expect(s.fase).toBe('chorinho');
    expect(s.esperaDesde).toBeNull();
    expect(s.lotStartsAt).toBe(tarde + chorinhoPausa(s.config));
    expect(chorinhoStarting(s, tarde)).toBe(true);
    expect(chorinhoStarting(s, s.lotStartsAt)).toBe(false);
  });

  it('se o jogador não escolhe a vaga a tempo, o jogo escolhe por ele e o leilão segue', () => {
    let s = createAuction(3, people.map((p) => ({ ...p, formacao: 'muralha' })), POOL, 5, 0);
    while (s.lotIndex < s.lots.length - 1) s = tick(s, s.lotEndsAt);
    const r = placeBid(s, 'eu', 5, s.lotStartsAt);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, r.state.lotEndsAt);
    const t0 = s.lotEndsAt + 1_000;
    s = tick(s, t0); // começa a espera
    s = tick(s, t0 + s.config.reservaMs); // acabou o prazo
    expect(reservaDe(s.players.find((p) => p.id === 'eu')!)).toBeUndefined();
    expect(s.fase).toBe('chorinho');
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

  it('com time vazio nenhum lote é pulado de cara, já que toda classe cabe em alguma formação', () => {
    const tanks = people.map((p) => ({ ...p, formacao: 'muralha' }));
    const s = createAuction(3, tanks, POOL, 11, 0);
    expect(s.vendas).toHaveLength(0);
    expect(currentLot(s)).toBeDefined();
  });

  it('troca de formação vale para qualquer formação do mesmo tamanho; lutador sem vaga da classe vai para outra vaga', () => {
    let s = fit(createAuction(5, people, POOL, 7, 0));
    const r = placeBid(s, 'eu', 30, T0);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, T0 + 10_000);
    s = posiciona(s, 'eu');
    const eu = s.players.find((p) => p.id === 'eu')!;
    for (const f of formationsFor(5)) {
      const t = setFormation(s, 'eu', f.id);
      expect(t.ok).toBe(true);
      // Com um lutador em campo, ele sempre ganha uma vaga na formação nova (da própria classe, se houver).
      if (t.ok) expect(t.state.players.find((p) => p.id === 'eu')!.time[0].slot).not.toBeNull();
    }
    expect(eu.time).toHaveLength(1);
    expect(setFormation(s, 'eu', 'muralha').ok).toBe(false); // tamanho errado
  });

  it('trocar para uma formação sem vaga da classe põe o lutador em outra vaga (fora de posição)', () => {
    const base = createAuction(3, people.map((p) => ({ ...p, formacao: 'faisca' })), POOL, 3, 0);
    const [m1, m2] = POOL.filter((c) => c.classe === 'mago');
    const s = { ...base, players: base.players.map((p) => (p.id === 'eu' ? { ...p, time: [own(m1, 1), own(m2, 2)] } : p)) };
    const r = setFormation(s, 'eu', 'muralha'); // Muralha: 2 tanques + 1 guerreiro, nenhuma vaga de mago
    expect(r.ok).toBe(true);
    if (r.ok) {
      const slots = r.state.players.find((p) => p.id === 'eu')!.time.map((o) => o.slot);
      expect(slots.every((x) => x !== null)).toBe(true);
      expect(new Set(slots).size).toBe(2);
    }
  });

  it('cobra o vencedor e preenche vagas com Tiriça da mesma classe no fim', () => {
    let s = fit(createAuction(5, people, POOL, 7, 0));
    const r = placeBid(s, 'eu', 30, T0);
    if (!r.ok) throw new Error(r.erro);
    s = tick(r.state, T0 + 10_000);
    const eu = s.players.find((p) => p.id === 'eu')!;
    expect(eu.saldo).toBe(70);
    expect(eu.time).toHaveLength(1);
    s = finish(posiciona(s, 'eu'));
    expect(s.status).toBe('encerrado');
    for (const p of s.players) {
      expect(p.time).toHaveLength(5);
      const f = getFormation(p.formacao);
      p.time.forEach((o) => expect(o.char.classe).toBe(f.slots[o.slot!].classe));
      p.time.filter((o) => o.tirica).forEach((o) => expect(tierOf(o.char.ovr)).toBe('tirica'));
      expect(new Set(p.time.map((o) => o.char.id)).size).toBe(p.time.length);
    }
    const comprados = s.players.flatMap((p) => p.time.filter((o) => !o.tirica).map((o) => o.char.id));
    expect(new Set(comprados).size).toBe(comprados.length);
  });

  it('o Tiriça é sempre alguém que já é Tiriça no pool, da classe da vaga, mesmo quando falta para todos', () => {
    // 8 times de Caçadores sem comprar nada: 16 vagas de assassino para os poucos assassinos Tiriça do pool.
    const oito = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, nome: `p${i}`, bot: false, formacao: 'cacadores' }));
    for (let seed = 1; seed <= 20; seed++) {
      const s = finish(createAuction(5, oito, POOL, seed, 0));
      for (const p of s.players) {
        expect(p.time).toHaveLength(5);
        expect(new Set(p.time.map((o) => o.char.id)).size).toBe(5);
        for (const o of p.time) {
          expect(POOL).toContainEqual(o.char); // mesmo OVR do pool: ninguém é rebaixado
          expect(tierOf(o.char.ovr)).toBe('tirica');
          expect(o.char.classe).toBe(getFormation('cacadores').slots[o.slot!].classe);
        }
      }
      // Só repete entre times depois que todos os Tiriças daquela classe já saíram.
      const assassinos = POOL.filter((c) => c.classe === 'assassino' && tierOf(c.ovr) === 'tirica');
      const saiu = new Set(s.players.flatMap((p) => p.time.map((o) => o.char.id)));
      expect(assassinos.every((c) => saiu.has(c.id))).toBe(true);
    }
  });

  it('a abertura do Chorinho continua se o primeiro lote for pulado e acaba quando um lote é disputado', () => {
    let s = createAuction(3, people.map((p) => ({ ...p, formacao: 'muralha' })), POOL, 5, 0);
    while (s.fase === 'leilao') s = tick(s, s.lotEndsAt);
    const pulado = {
      ...s,
      lotIndex: s.lotIndex + 1,
      vendas: [...s.vendas, { char: currentLot(s)!, playerId: null, valor: 0, motivo: 'sem-interessados' as const, lanceRestante: null }],
    };
    expect(chorinhoStarting(pulado, s.lotStartsAt - 1)).toBe(true);
    const disputado = tick(s, s.lotEndsAt);
    expect(chorinhoStarting(disputado, disputado.lotStartsAt - 1)).toBe(false);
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
        expect(o.char.classe).toBe(getFormation('muralha').slots[o.slot!].classe);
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
      s.players.find((p) => p.id === id)!.time.filter((o) => (o.slot ?? 99) < 2).sort((a, b) => a.char.ovr - b.char.ovr); // Muralha: vagas 0 e 1 são de tanque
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
    expect(chooseSwap(s, 'b1', melhor.slot!, s.troca!.prazo - 1).ok).toBe(false);
    expect(chooseSwap(s, 'eu', 2, s.troca!.prazo - 1).ok).toBe(false); // vaga de guerreiro
    const c = chooseSwap(s, 'eu', melhor.slot!, s.troca!.prazo - 1);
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
    let s = createAuction(3, [{ ...people[0], formacao: 'muralha' }, { ...people[1], formacao: 'muralha' }], POOL, 24, 0);
    let completoNoNormal = false;
    while (s.fase === 'leilao') {
      const eu = s.players[0];
      if (reservaDe(eu)) {
        s = posiciona(s, 'eu');
        continue;
      }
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

  const lutador = (id: string, classe: Character['classe'], ovr: number): Character => ({ id, nome: id, classe, ovr });
  const time = (...chars: Character[]): TeamInput => ({ nome: 'T', postura: 'equilibrada', membros: defaultLines(chars) });

  /** Eventos antes da fadiga (que começa na rodada 8) de várias lutas entre os mesmos times. */
  function antesDaFadiga(a: TeamInput, b: TeamInput) {
    return Array.from({ length: 200 }, (_, seed) => {
      const eventos = simulateBattle(a, b, seed).eventos;
      const fim = eventos.findIndex((e) => e.tipo === 'rodada' && e.n === 8);
      return fim < 0 ? eventos : eventos.slice(0, fim);
    }).flat();
  }

  it('a Guarda protege mais quanto maior o OVR do Tanque (40% no 80)', () => {
    // Assassino 80 no Mago 80: (19 a 24) x 0,85 x 1,25 = 20 a 26 sem Guarda.
    const guardados = (ovr: number) =>
      antesDaFadiga(time(lutador('t', 'tanque', ovr), lutador('m', 'mago', 80)), time(lutador('a', 'assassino', 80)))
        .flatMap((e) => (e.tipo === 'ataque' && e.guarda && !e.errou && !e.critico ? [e.dano] : []));
    const no80 = guardados(80);
    expect(Math.min(...no80)).toBe(12); // 40% a menos
    expect(Math.max(...no80)).toBe(15);
    const no95 = guardados(95);
    expect(Math.min(...no95)).toBe(9); // 56% a menos
    expect(Math.max(...no95)).toBe(11);
  });

  it('a cura cresce forte com o OVR do Curandeiro (18 + 1d6 no 80)', () => {
    const maiorCura = (ovr: number) =>
      Math.max(
        ...antesDaFadiga(time(lutador('g', 'guerreiro', 80), lutador('c', 'curandeiro', ovr)), time(lutador('x', 'guerreiro', 80), lutador('y', 'guerreiro', 80)))
          .flatMap((e) => (e.tipo === 'cura' ? [e.valor] : [])),
      );
    expect(maiorCura(80)).toBe(24);
    expect(maiorCura(95)).toBe(42);
    expect(maiorCura(62)).toBe(12);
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
