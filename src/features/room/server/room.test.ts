import { describe, expect, it } from 'vitest';
import { currentLot, lotOpen } from '../../../legacy/engine/auction';
import { formationsFor } from '../../../legacy/engine/formations';
import { mulberry32 } from '../../../core/rng';
import { CODE_ALPHABET, inviteMessage, inviteUrl, normalizeCode, type Credenciais } from '../../../shared/protocol';
import { Hub } from './hub';
import { Room, type Tempos } from './room';

const T0 = 1_000_000;
const FAST: Partial<Tempos> = { formacaoMs: 5_000, pausaRodadaMs: 1_000 };

function ids() {
  let n = 0;
  return () => `id${++n}`;
}

function newRoom(opts: { lotMs?: number; bots?: number; teamSize?: 3 | 5 } = {}) {
  const { room, cred } = Room.create(
    { code: 'ABC234', seed: 42, now: T0, host: { nome: 'Ana', avatar: '🐉' }, config: { teamSize: 3, lotMs: 1_500, bots: 3, batalhaMs: 120, ...opts }, tempos: FAST },
    ids(),
  );
  return { room, host: cred };
}

function join(room: Room, nome: string, now = T0, cred: Credenciais | null = null) {
  const r = room.join(cred, { nome, avatar: '🦊' }, now);
  if ('erro' in r) throw new Error(r.erro);
  return r;
}

/** Anda o relógio de 1 em 1 s até a condição ou o limite. */
function runUntil(room: Room, from: number, done: () => boolean, limit = 3 * 60 * 60_000) {
  let now = from;
  while (!done() && now - from < limit) {
    now += 1_000;
    room.tick(now);
  }
  if (!done()) throw new Error(`não chegou lá; fase ${room.s.fase}`);
  return now;
}

describe('código e convite', () => {
  it('gera códigos de 6 letras sem caracteres ambíguos e entende o código digitado de qualquer jeito', () => {
    const hub = new Hub(mulberry32(1));
    const { code } = hub.create({ nome: 'Ana', avatar: '' }, T0);
    expect(code).toHaveLength(6);
    expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    const url = inviteUrl('https://tfight.example/', code);
    expect(url).toBe(`https://tfight.example/s/${code}`);
    expect(inviteMessage('Ana', code, url)).toContain(url);
    expect(normalizeCode(url)).toBe(code);
    expect(normalizeCode(` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `)).toBe(code);
    expect(normalizeCode('OI0')).toBeNull();
    expect(hub.get(url)).toBe(hub.get(code));
  });
});

describe('sala de espera', () => {
  it('quem cria é o host e quem chega pelo convite entra como jogador', () => {
    const { room, host } = newRoom();
    const bia = join(room, 'Bia');
    expect(bia.papel).toBe('jogador');
    const v = room.viewFor(host.playerId, T0);
    expect(v.voce).toMatchObject({ host: true, papel: 'jogador' });
    expect(v.membros.map((m) => m.nome)).toEqual(['Ana', 'Bia']);
  });

  it('nomes repetidos ganham um número', () => {
    const { room } = newRoom();
    join(room, 'ana');
    expect(room.viewFor(null, T0).membros.map((m) => m.nome)).toEqual(['Ana', 'ana 2']);
  });

  it('só o host muda as regras e começa, e só com 4 participantes', () => {
    const { room, host } = newRoom({ bots: 0 });
    const bia = join(room, 'Bia');
    expect(room.command(bia.cred.playerId, { t: 'iniciar' }, T0)).toMatchObject({ ok: false });
    expect(room.command(bia.cred.playerId, { t: 'config', bots: 2 }, T0)).toMatchObject({ ok: false });
    expect(room.command(host.playerId, { t: 'iniciar' }, T0)).toMatchObject({ ok: false, erro: expect.stringContaining('4 participantes') });
    expect(room.command(host.playerId, { t: 'config', bots: 2 }, T0)).toEqual({ ok: true });
    expect(room.command(host.playerId, { t: 'iniciar' }, T0)).toEqual({ ok: true });
    expect(room.s.fase).toBe('formacao');
    expect(room.viewFor(null, T0).membros.filter((m) => m.bot)).toHaveLength(2);
  });

  it('pessoa que chega ocupa o lugar de um bot; com 12 pessoas, o resto assiste', () => {
    const { room, host } = newRoom({ bots: 10 });
    join(room, 'Bia');
    expect(room.s.config.bots).toBe(10);
    join(room, 'Caio');
    expect(room.s.config.bots).toBe(9);
    for (const n of ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']) join(room, n);
    expect(room.s.config.bots).toBe(0);
    expect(join(room, 'Treze').papel).toBe('espectador');
    expect(room.command(host.playerId, { t: 'config', bots: 3 }, T0)).toEqual({ ok: true });
    expect(room.s.config.bots).toBe(0);
  });

  it('host pode tirar alguém e passar o posto; espectador pega vaga livre', () => {
    const { room, host } = newRoom();
    const bia = join(room, 'Bia');
    expect(room.command(host.playerId, { t: 'expulsar', id: bia.cred.playerId }, T0)).toEqual({ ok: true });
    expect(room.authenticate(bia.cred)).toBe(false);
    const caio = join(room, 'Caio');
    expect(room.command(caio.cred.playerId, { t: 'assistir' }, T0)).toEqual({ ok: true });
    expect(room.command(caio.cred.playerId, { t: 'vaga' }, T0)).toEqual({ ok: true });
    expect(room.command(host.playerId, { t: 'passarHost', id: caio.cred.playerId }, T0)).toEqual({ ok: true });
    expect(room.viewFor(caio.cred.playerId, T0).voce?.host).toBe(true);
  });
});

describe('reconexão', () => {
  it('com as credenciais guardadas volta para a mesma vaga, em qualquer fase', () => {
    const { room, host } = newRoom();
    const bia = join(room, 'Bia');
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.disconnect(bia.cred.playerId, T0 + 1_000);
    expect(room.viewFor(null, T0 + 1_000).membros.find((m) => m.nome === 'Bia')?.online).toBe(false);
    const back = join(room, 'Outro nome', T0 + 2_000, bia.cred);
    expect(back).toMatchObject({ voltou: true, papel: 'jogador', cred: bia.cred });
    expect(room.viewFor(bia.cred.playerId, T0 + 2_000).membros.find((m) => m.id === bia.cred.playerId)).toMatchObject({ nome: 'Bia', online: true });
  });

  it('token errado não toma a vaga de ninguém', () => {
    const { room, host } = newRoom();
    room.command(host.playerId, { t: 'iniciar' }, T0);
    const r = join(room, 'Intruso', T0, { playerId: host.playerId, token: 'chute' });
    expect(r.voltou).toBe(false);
    expect(r.cred.playerId).not.toBe(host.playerId);
    expect(r.papel).toBe('espectador');
  });

  it('estado salvo e restaurado (servidor reiniciou) continua de onde parou, até no meio de uma luta', () => {
    const { room, host } = newRoom();
    room.command(host.playerId, { t: 'iniciar' }, T0);
    runUntil(room, T0, () => room.s.live !== null && room.s.live.matches[0].shown > 5);
    const now = room.s.relogio;
    room.command(host.playerId, { t: 'postura', postura: 'agressiva' }, now);
    const copy = Room.restore(JSON.parse(JSON.stringify(room.toJSON())), FAST, ids());
    const later = now + 60_000;
    room.tick(later);
    copy.tick(later);
    expect(copy.viewFor(host.playerId, later)).toEqual(room.viewFor(host.playerId, later));
  });
});

describe('espectadores', () => {
  it('quem entra depois de começar assiste: vê tudo, mas não joga', () => {
    const { room, host } = newRoom();
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.command(host.playerId, { t: 'avancar' }, T0);
    const zeca = join(room, 'Zeca', T0);
    expect(zeca.papel).toBe('espectador');
    const now = runUntil(room, T0, () => !!room.s.auction && lotOpen(room.s.auction, room.s.relogio));
    const lote = room.s.auction!.lotIndex;
    expect(room.command(zeca.cred.playerId, { t: 'lance', valor: 1, lote }, now)).toMatchObject({ ok: false, erro: expect.stringContaining('assiste') });
    expect(room.command(zeca.cred.playerId, { t: 'vaga' }, now)).toMatchObject({ ok: false });
    const v = room.viewFor(zeca.cred.playerId, now);
    expect(v.voce?.papel).toBe('espectador');
    expect(v.leilao?.lotIndex).toBe(lote);
    expect(v.campeonato).toBeNull();
  });

  it('a view não entrega segredos: tokens, sementes, pool e lotes futuros', () => {
    const { room, host } = newRoom();
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.command(host.playerId, { t: 'avancar' }, T0);
    const v = room.viewFor(null, T0 + 100);
    const text = JSON.stringify(v);
    expect(text).not.toContain(host.token);
    expect(v.leilao).not.toHaveProperty('seed');
    expect(v.leilao).not.toHaveProperty('pool');
    expect(v.leilao!.lots.length).toBeLessThanOrEqual(v.leilao!.lotIndex + 2);
    expect(v.leilao!.totalLotes).toBe(room.s.auction!.lots.length);
    runUntil(room, T0, () => room.s.live !== null);
    const c = room.viewFor(null, room.s.relogio);
    expect(c.campeonato).not.toHaveProperty('salt');
    expect(JSON.stringify(c.aoVivo)).not.toContain('"seed"');
  });
});

describe('partida inteira', () => {
  it('2 pessoas + 2 bots: formação, leilão, time, campeonato, final e campeão', () => {
    const { room, host } = newRoom({ bots: 2 });
    const bia = join(room, 'Bia');
    room.command(host.playerId, { t: 'iniciar' }, T0);
    expect(room.command(bia.cred.playerId, { t: 'formacao', id: 'muralha' }, T0)).toEqual({ ok: true });
    expect(room.command(bia.cred.playerId, { t: 'formacao', id: 'ferro' }, T0)).toMatchObject({ ok: false });
    room.command(host.playerId, { t: 'pronto', pronto: true }, T0);
    expect(room.s.fase).toBe('formacao');
    room.command(bia.cred.playerId, { t: 'pronto', pronto: true }, T0);
    expect(room.s.fase).toBe('leilao');
    // Ninguém mais mexe: depois de alguns segundos fora, o piloto automático dá os lances.
    room.disconnect(host.playerId, T0);
    room.disconnect(bia.cred.playerId, T0);
    runUntil(room, T0, () => room.s.fase === 'fim');
    const c = room.s.champ!;
    expect(c.records).toHaveLength(6);
    expect(c.campeao).not.toBeNull();
    for (const p of room.s.auction!.players) expect(p.time).toHaveLength(3);
    // As pessoas compraram alguma coisa no automático.
    expect(room.s.auction!.vendas.some((v) => v.playerId === host.playerId || v.playerId === bia.cred.playerId)).toBe(true);
  });

  it('o host adianta as fases e a próxima rodada', () => {
    const { room, host } = newRoom();
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.command(host.playerId, { t: 'avancar' }, T0);
    const now = runUntil(room, T0, () => room.s.fase === 'campeonato');
    expect(room.s.fase).toBe('campeonato');
    expect(room.s.live).toBeNull();
    room.command(host.playerId, { t: 'avancar' }, now);
    expect(room.s.live?.kind).toBe('liga');
    expect(room.command(host.playerId, { t: 'formacao', id: 'duelo' }, now)).toMatchObject({ ok: false });
  });
});

describe('modo sem formação', () => {
  it('começa direto no leilão, não aceita formação e vai até o campeão', () => {
    const { room, host } = newRoom();
    expect(room.command(host.playerId, { t: 'config', modo: 'livre' }, T0).ok).toBe(true);
    expect(room.command(host.playerId, { t: 'iniciar' }, T0).ok).toBe(true);
    expect(room.s.fase).toBe('leilao');
    expect(room.command(host.playerId, { t: 'formacao', id: 'muralha' }, T0).ok).toBe(false);
    runUntil(room, T0, () => room.s.fase === 'fim');
    const v = room.viewFor(host.playerId, room.s.relogio);
    expect(v.membros.every((m) => m.formacao === 'livre')).toBe(true);
    expect(v.leilao!.players.every((p) => p.time.length === 3)).toBe(true);
    expect(v.campeonato!.campeao).toBeTruthy();
  });
});

describe('campeonato ao vivo', () => {
  it('todos veem o fim de cada luta antes da rodada fechar; as lutas jogadas saem da view e vêm sob pedido', () => {
    const { room, host } = newRoom();
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.command(host.playerId, { t: 'avancar' }, T0);
    let now = runUntil(room, T0, () => room.s.live !== null);
    // Passo a passo da luta (120 ms), guardando a última view com a rodada ao vivo.
    let last = room.viewFor(host.playerId, now);
    while (room.s.live) {
      now += 120;
      room.tick(now);
      const v = room.viewFor(host.playerId, now);
      if (v.aoVivo) last = v;
    }
    expect(last.aoVivo!.matches.every((m) => m.fim && m.eventos.at(-1)?.tipo === 'fim')).toBe(true);
    const v = room.viewFor(host.playerId, now);
    expect(v.campeonato!.records.length).toBe(last.aoVivo!.matches.length);
    for (const r of v.campeonato!.records) expect(r).not.toHaveProperty('luta');
    const m = last.aoVivo!.matches[0];
    expect(room.luta(m.fixture.id)?.eventos).toEqual(m.eventos);
    expect(room.luta('nao-existe')).toBeNull();
  });
});

describe('cartas de poder', () => {
  it('vêm depois do leilão, escondem as cartas dos outros e os times jogados vão para o campeonato', () => {
    const { room, host } = newRoom({ bots: 2 });
    const bia = join(room, 'Bia');
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.command(host.playerId, { t: 'avancar' }, T0);
    let now = runUntil(room, T0, () => room.s.fase === 'cartas');
    expect(room.command(host.playerId, { t: 'escolherCarta', indice: 1 }, now)).toEqual({ ok: true });
    const minha = room.viewFor(host.playerId, now).cartas!.eu!.carta;
    expect(minha).toBeTruthy();
    expect(room.viewFor(bia.cred.playerId, now).cartas!.eu!.carta).toBeNull();
    expect(JSON.stringify(room.viewFor(null, now).cartas)).not.toContain('maos');
    expect(room.command(bia.cred.playerId, { t: 'avancar' }, now)).toMatchObject({ ok: false });
    expect(room.command(host.playerId, { t: 'avancar' }, now)).toEqual({ ok: true });
    expect(room.s.cartas!.etapa).toBe('rodadas');
    now = runUntil(room, now, () => room.s.fase === 'campeonato');
    expect(room.viewFor(host.playerId, now).cartas).toBeNull();
    expect(room.s.auction!.players).toEqual(room.s.cartas!.players);
    expect(room.s.cartas!.etapa).toBe('fim');
  });
});

describe('leilão no servidor', () => {
  it('troca no Chorinho: quem assiste não troca e sem troca pendente não há o que escolher', () => {
    const { room, host } = newRoom({ bots: 2 });
    const bia = join(room, 'Bia');
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.command(host.playerId, { t: 'avancar' }, T0);
    const espectador = join(room, 'Caio', T0 + 1);
    expect(room.command(espectador.cred.playerId, { t: 'trocar', slot: 0 }, T0 + 1)).toMatchObject({ ok: false, erro: 'Quem assiste não troca lutadores.' });
    expect(room.command(bia.cred.playerId, { t: 'trocar', slot: 0 }, T0 + 1)).toMatchObject({ ok: false });
  });

  it('recusa lance atrasado, de outro lote ou acima do máximo, e aceita o válido', () => {
    const { room, host } = newRoom({ bots: 2 });
    const bia = join(room, 'Bia');
    room.command(host.playerId, { t: 'iniciar' }, T0);
    room.command(host.playerId, { t: 'avancar' }, T0);
    const a = () => room.s.auction!;
    // Bia entra numa formação com vaga para a classe do lote atual.
    let now = runUntil(room, T0, () => lotOpen(a(), room.s.relogio) && !a().bid);
    const classe = currentLot(a())!.classe;
    const f = formationsFor(3).find((x) => x.slots.some((sl) => sl.classe === classe))!;
    expect(room.command(bia.cred.playerId, { t: 'formacao', id: f.id }, now)).toEqual({ ok: true });
    const lote = a().lotIndex;
    expect(room.command(bia.cred.playerId, { t: 'lance', valor: 1, lote: lote + 1 }, now)).toMatchObject({ ok: false, erro: 'Esse lote já passou.' });
    expect(room.command(bia.cred.playerId, { t: 'lance', valor: 999, lote }, now)).toMatchObject({ ok: false });
    const valor = a().bid ? a().bid!.valor + 1 : 1;
    expect(room.command(bia.cred.playerId, { t: 'lance', valor, lote }, now)).toEqual({ ok: true });
    now = a().lotEndsAt + 5_000;
    expect(room.command(bia.cred.playerId, { t: 'lance', valor: valor + 1, lote }, now)).toMatchObject({ ok: false });
  });
});

describe('host', () => {
  it('host fora do ar por 30 s passa o posto ao próximo jogador conectado', () => {
    const { room, host } = newRoom();
    const bia = join(room, 'Bia');
    room.disconnect(host.playerId, T0);
    room.tick(T0 + 29_000);
    expect(room.viewFor(null, T0 + 29_000).membros.find((m) => m.host)?.id).toBe(host.playerId);
    room.tick(T0 + 31_000);
    expect(room.viewFor(null, T0 + 31_000).membros.find((m) => m.host)?.id).toBe(bia.cred.playerId);
    // Voltar não devolve o posto.
    join(room, 'Ana', T0 + 40_000, host);
    expect(room.viewFor(host.playerId, T0 + 40_000).voce?.host).toBe(false);
  });

  it('host que sai da espera deixa o posto para o próximo', () => {
    const { room, host } = newRoom();
    const bia = join(room, 'Bia');
    room.command(host.playerId, { t: 'sair' }, T0);
    expect(room.viewFor(bia.cred.playerId, T0).voce?.host).toBe(true);
  });
});

describe('várias salas', () => {
  it('salas criadas em momentos diferentes andam cada uma no seu tempo', () => {
    const hub = new Hub(mulberry32(7), FAST, ids());
    const a = hub.create({ nome: 'Ana', avatar: '' }, T0, { teamSize: 3, lotMs: 1_500, bots: 3, batalhaMs: 120 });
    const later = T0 + 7 * 60_000;
    const b = hub.create({ nome: 'Beto', avatar: '' }, later, { teamSize: 3, lotMs: 1_500, bots: 3, batalhaMs: 120 });
    expect(a.code).not.toBe(b.code);
    const ra = hub.get(a.code)!;
    const rb = hub.get(b.code)!;
    ra.command(a.cred.playerId, { t: 'iniciar' }, T0);
    ra.command(a.cred.playerId, { t: 'avancar' }, T0);
    hub.tick(later);
    expect(ra.s.fase).not.toBe('espera');
    expect(rb.s.fase).toBe('espera');
    // Credencial de uma sala não serve na outra.
    expect(rb.authenticate(a.cred)).toBe(false);
    expect(rb.command(a.cred.playerId, { t: 'iniciar' }, later)).toMatchObject({ ok: false });
    rb.command(b.cred.playerId, { t: 'iniciar' }, later);
    rb.command(b.cred.playerId, { t: 'avancar' }, later);
    expect(rb.s.auction!.lotStartsAt).toBeGreaterThanOrEqual(later);
    // Uma sala que entra pelo link do convite da outra vai para a sala certa.
    const r = hub.join(inviteUrl('https://x.test', b.code), null, { nome: 'Caio', avatar: '' }, later);
    expect(r).toMatchObject({ code: b.code, papel: 'espectador' });
  });

  it('sala sem ninguém conectado por 2 h é apagada; com alguém, fica', () => {
    const hub = new Hub(mulberry32(3), FAST, ids());
    const a = hub.create({ nome: 'Ana', avatar: '' }, T0);
    hub.create({ nome: 'Beto', avatar: '' }, T0);
    hub.get(a.code)!.disconnect(a.cred.playerId, T0);
    hub.tick(T0 + 2 * 60 * 60_000 + 1);
    expect(hub.size).toBe(1);
    expect(hub.get(a.code)).toBeUndefined();
  });

  it('somente o host pode fechar a sala manualmente', () => {
    const { room, cred: host } = Room.create({ code: 'ABC234', seed: 1, now: T0, host: { nome: 'Ana', avatar: '' }, tempos: FAST });
    const guest = room.join(null, { nome: 'Beto', avatar: '' }, T0);
    if ('erro' in guest) throw new Error(guest.erro);
    expect(room.command(guest.cred.playerId, { t: 'encerrarSala' }, T0)).toMatchObject({ ok: false });
    expect(room.s.fase).toBe('espera');
    expect(room.command(host.playerId, { t: 'encerrarSala' }, T0)).toEqual({ ok: true });
    expect(room.s.fase).toBe('fim');
  });
});
