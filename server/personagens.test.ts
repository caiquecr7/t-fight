import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { POOL } from '../src/core/characters';
import { TIER_RANGE, TIERS } from '../src/core/classes';
import { Room } from '../src/features/room/server/room';
import { fatias, ovrValido, prioridades, sortearOvr } from '../src/shared/sugestoes';
import { apiPersonagens } from './api-personagens';
import { Personagens } from './personagens';

/** PNG de 1x1. */
const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SUGESTAO = { nome: 'Novo Herói', classe: 'mago', nivel: 'raro', autor: 'Fulano', foto: FOTO };

const bancoNovo = () => new Personagens(':memory:');

function aprovado(banco: Personagens, nome: string, ovr = 83) {
  const s = banco.sugerir({ ...SUGESTAO, nome });
  if ('erro' in s) throw new Error(s.erro);
  const c = banco.aprovar(s.id, { nome, classe: 'mago', ovr });
  if ('erro' in c) throw new Error(c.erro);
  return c;
}

describe('banco de personagens', () => {
  it('guarda a sugestão fora do pool até ser aprovada', () => {
    const banco = bancoNovo();
    expect(banco.sugerir(SUGESTAO)).toHaveProperty('id');
    expect(banco.sugestoes()).toMatchObject([{ nome: 'Novo Herói', classe: 'mago', nivel: 'raro', autor: 'Fulano' }]);
    expect(banco.pool()).toHaveLength(POOL.length);
  });

  it('aprovar põe no pool com os dados do painel e tira da fila', () => {
    const banco = bancoNovo();
    const { id } = banco.sugerir(SUGESTAO) as { id: string };
    const c = banco.aprovar(id, { nome: 'Outro Nome', classe: 'tanque', ovr: 90 });
    expect(c).toEqual({ id: 'outro-nome', nome: 'Outro Nome', classe: 'tanque', ovr: 90 });
    expect(banco.pool()).toHaveLength(POOL.length + 1);
    expect(banco.sugestoes()).toEqual([]);
    expect(banco.foto('outro-nome')?.tipo).toBe('image/png');
  });

  it('recusa dados ruins', () => {
    const banco = bancoNovo();
    for (const ruim of [
      { ...SUGESTAO, nome: '   ' },
      { ...SUGESTAO, nome: 'x'.repeat(41) },
      { ...SUGESTAO, classe: 'bardo' },
      { ...SUGESTAO, nivel: 'mitico' },
      { ...SUGESTAO, foto: 'data:image/png;base64,AAAA' },
      { ...SUGESTAO, foto: 'https://exemplo.test/foto.png' },
    ]) {
      expect(banco.sugerir(ruim)).toHaveProperty('erro');
    }
    expect(banco.sugestoes()).toEqual([]);
  });

  it('não aprova nome repetido (nem sem acento) nem OVR no vão entre os níveis', () => {
    const banco = bancoNovo();
    const { id } = banco.sugerir(SUGESTAO) as { id: string };
    expect(banco.aprovar(id, { nome: 'joao', classe: 'mago', ovr: 83 })).toMatchObject({ status: 409 });
    expect(banco.aprovar(id, { nome: 'Novo', classe: 'mago', ovr: 70 })).toMatchObject({ status: 400 });
    expect(banco.sugestoes()).toHaveLength(1);
  });

  it('nome livre cujo id já está em uso ganha um número no id', () => {
    // "Juan ???" usa o id juan-2; "Juan 2" é outro nome e precisa de outro id.
    expect(aprovado(bancoNovo(), 'Juan 2').id).toBe('juan-2-2');
  });

  it('editar mantém o id; remover tira do pool', () => {
    const banco = bancoNovo();
    const c = aprovado(banco, 'Novo Herói');
    expect(banco.editar(c.id, { nome: 'Herói Velho', classe: 'guerreiro', ovr: 74 })).toEqual({ id: c.id, nome: 'Herói Velho', classe: 'guerreiro', ovr: 74 });
    expect(banco.editar('ninguem', { nome: 'Robin', classe: 'mago', ovr: 74 })).toMatchObject({ status: 404 });
    expect(banco.remover(c.id)).toBe(true);
    expect(banco.pool()).toHaveLength(POOL.length);
  });

  it('muda um personagem do código e depois volta ao original', () => {
    const banco = bancoNovo();
    const batman = () => banco.pool().find((c) => c.id === 'batman');
    const original = batman();
    banco.editar('batman', { nome: 'Robin', classe: 'mago', ovr: 91, foto: FOTO });
    // Salvar de novo sem foto mantém a que já foi trocada.
    banco.editar('batman', { nome: 'Robin', classe: 'tanque', ovr: 90 });
    expect(batman()).toEqual({ id: 'batman', nome: 'Robin', classe: 'tanque', ovr: 90 });
    expect(banco.pool()).toHaveLength(POOL.length);
    expect(banco.aprovados()).toEqual([]);
    expect(banco.mudancas().fotos).toHaveProperty('batman');
    expect(banco.foto('batman')?.tipo).toBe('image/png');

    expect(banco.remover('batman')).toBe(true);
    expect(batman()).toEqual(original);
    expect(banco.foto('batman')).toBeNull();
  });

  it('quem mantém o nome pode ser salvo mesmo havendo um quase igual no código', () => {
    expect(bancoNovo().editar('juan-2', { nome: 'Juan ???', classe: 'assassino', ovr: 76 })).toMatchObject({ ovr: 76 });
  });

  it('o CSV traz o pool inteiro e não deixa um nome virar fórmula', () => {
    const banco = bancoNovo();
    aprovado(banco, '=SOMA(1,2)');
    const linhas = banco.csv().trim().split('\r\n');
    expect(linhas).toHaveLength(POOL.length + 2);
    expect(linhas.find((l) => l.includes('SOMA'))).toBe(`"'=SOMA(1,2)",soma-1-2,Mago,Raro,83`);
  });

  it('continua lá depois de reabrir o arquivo, e a cópia de segurança leva tudo', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tfight-'));
    try {
      const arquivo = path.join(dir, 'personagens.db');
      const banco = new Personagens(arquivo);
      aprovado(banco, 'Novo Herói');
      banco.copiarPara(path.join(dir, 'copia.db'));
      banco.fechar();
      for (const f of [arquivo, path.join(dir, 'copia.db')]) {
        const outro = new Personagens(f);
        expect(outro.aprovados().map((c) => c.nome)).toEqual(['Novo Herói']);
        outro.fechar();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('salva, atualiza e remove skins 3D no SQLite', () => {
    const banco = bancoNovo();
    expect(banco.skins()).toEqual({});
    const skin = { body: 2, legs: 1, arms: 3, boots: 4, weapon: 5, primary: '#2563eb', secondary: '#facc15' };
    expect(banco.salvarSkin('batman', skin)).toEqual({ ok: true });
    expect(banco.skins()).toEqual({ batman: skin });
    expect(banco.salvarSkin('batman', { ...skin, body: 7 })).toEqual({ ok: true });
    expect(banco.skins().batman).toMatchObject({ body: 7 });
    expect(banco.salvarSkin('', skin)).toHaveProperty('erro');
    expect(banco.salvarSkin('batman', null)).toHaveProperty('erro');
    expect(banco.removerSkin('batman')).toBe(true);
    expect(banco.skins()).toEqual({});
  });

  it('o leilão de uma sala usa o pool com os aprovados', () => {
    const banco = bancoNovo();
    aprovado(banco, 'Novo Herói');
    const { room, cred } = Room.create({ code: 'ABC234', seed: 1, now: 0, host: { nome: 'Ana', avatar: '🐉' } }, undefined, () => banco.pool());
    expect(room.command(cred.playerId, { t: 'config', bots: 3 }, 0)).toEqual({ ok: true });
    expect(room.command(cred.playerId, { t: 'iniciar' }, 0)).toEqual({ ok: true });
    expect(room.command(cred.playerId, { t: 'avancar' }, 1)).toEqual({ ok: true });
    expect(room.s.auction?.pool.map((c) => c.id)).toContain('novo-heroi');
  });
});

describe('pirâmide', () => {
  it('conta os níveis do pool e de uma classe', () => {
    const geral = fatias(POOL);
    expect(geral.total).toBe(POOL.length);
    expect(geral.niveis.map((n) => n.nivel)).toEqual(TIERS);
    expect(geral.niveis.reduce((s, n) => s + n.pct, 0)).toBeCloseTo(1);
    expect(fatias(POOL, 'mago').total).toBe(POOL.filter((c) => c.classe === 'mago').length);
  });

  it('põe em primeiro o nível e a classe que mais faltam', () => {
    const carta = (id: string, classe: 'mago' | 'tanque', ovr: number) => ({ id, nome: id, classe, ovr });
    // Pool só de Comuns: Tiriça (35%) é o que mais falta, Comum é o que sobra.
    const { niveis, classes } = prioridades([carta('a', 'mago', 74), carta('b', 'mago', 74), carta('c', 'tanque', 74)]);
    expect(niveis.map((n) => n.nivel)).toEqual(['tirica', 'raro', 'lendario', 'comum']);
    // As três classes sem ninguém vêm antes; o Mago, com mais, por último.
    expect(classes.map((c) => c.classe).slice(-2)).toEqual(['tanque', 'mago']);
    expect(classes.at(-1)).toMatchObject({ qtd: 2, nivel: 'tirica' });
  });

  it('sorteia o OVR dentro da faixa do nível', () => {
    for (const nivel of TIERS) {
      const [min, max] = TIER_RANGE[nivel];
      expect(sortearOvr(nivel, () => 0)).toBe(min);
      expect(sortearOvr(nivel, () => 0.999)).toBe(max);
    }
    expect(ovrValido(88)).toBe(false);
    expect(ovrValido(89)).toBe(true);
  });
});

describe('API dos personagens', () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((ok) => (server ? server.close(() => ok()) : ok())));

  async function subir(
    admin: { usuario: string; senha: string } | null = { usuario: 'admin', senha: 'segredo-de-teste' },
    emPartida: () => boolean = () => false,
  ) {
    const tratar = apiPersonagens(bancoNovo(), admin, emPartida);
    server = createServer((req, res) => {
      void tratar(req, res, new URL(req.url!, 'http://x').pathname).then((tratou) => {
        if (!tratou) res.writeHead(418).end();
      });
    });
    await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return (rota: string, opts: { method?: string; body?: unknown; cookie?: string } = {}) =>
      fetch(base + rota, {
        method: opts.method,
        headers: { ...(opts.body ? { 'content-type': 'application/json' } : {}), ...(opts.cookie ? { cookie: opts.cookie } : {}) },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      });
  }

  it('do envio à aprovação', async () => {
    const pedir = await subir();
    expect((await pedir('/api/sugestoes', { method: 'POST', body: SUGESTAO })).status).toBe(201);
    expect((await pedir('/api/admin/painel')).status).toBe(401);
    expect((await pedir('/api/admin/painel', { cookie: 'tfight_admin=9999999999999.abc' })).status).toBe(401);
    expect((await pedir('/api/admin/login', { method: 'POST', body: { usuario: 'admin', senha: 'errada' } })).status).toBe(401);

    const login = await pedir('/api/admin/login', { method: 'POST', body: { usuario: 'admin', senha: 'segredo-de-teste' } });
    const set = login.headers.get('set-cookie')!;
    expect(set).toContain('HttpOnly');
    expect(set).toContain('SameSite=Strict');
    const cookie = set.split(';')[0];

    const painel = (await (await pedir('/api/admin/painel', { cookie })).json()) as { sugestoes: { id: string }[] };
    const id = painel.sugestoes[0].id;
    expect((await pedir(`/api/admin/sugestoes/${id}/foto`)).status).toBe(401);
    expect((await pedir(`/api/admin/sugestoes/${id}/foto`, { cookie })).headers.get('content-type')).toBe('image/png');

    const ficha = { nome: 'Novo Herói', classe: 'mago', ovr: 83 };
    expect((await pedir(`/api/admin/sugestoes/${id}/aprovar`, { method: 'POST', body: ficha, cookie })).status).toBe(201);
    expect(await (await pedir('/api/personagens')).json()).toEqual({ personagens: [{ id: 'novo-heroi', ...ficha }], ajustes: [], fotos: {} });
    expect((await pedir('/api/fotos/novo-heroi')).status).toBe(200);
    expect((await pedir('/api/fotos/ninguem')).status).toBe(404);
    expect((await pedir('/api/admin/backup', { cookie })).headers.get('content-disposition')).toContain('.db');
    expect((await pedir('/api/admin/personagens/novo-heroi', { method: 'DELETE', cookie })).status).toBe(200);
    expect((await pedir('/api/salas')).status).toBe(418); // não é desta parte da API
  });

  it('não limita quantas sugestões chegam', async () => {
    const pedir = await subir();
    for (let i = 0; i < 12; i++) expect((await pedir('/api/sugestoes', { method: 'POST', body: SUGESTAO })).status).toBe(201);
  });

  it('sem usuário e senha o painel fica desligado, mas as sugestões chegam', async () => {
    const pedir = await subir(null);
    expect((await pedir('/api/sugestoes', { method: 'POST', body: SUGESTAO })).status).toBe(201);
    expect((await pedir('/api/admin/login', { method: 'POST', body: { usuario: '', senha: '' } })).status).toBe(503);
  });

  it('salva e remove skins globalmente, mas bloqueia enquanto houver partida em andamento', async () => {
    let jogando = false;
    const admin = await subir(undefined, () => jogando);
    const login = await admin('/api/admin/login', { method: 'POST', body: { usuario: 'admin', senha: 'segredo-de-teste' } });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    // Sem login não muda nada
    expect((await admin('/api/skins/batman', { method: 'PUT', body: { body: 1 } })).status).toBe(401);
    expect((await admin('/api/skins/batman', { method: 'DELETE' })).status).toBe(401);
    const pedir: typeof admin = (rota, opts = {}) => admin(rota, { ...opts, cookie });
    const skin = { body: 3, legs: 2, arms: 1, boots: 0, weapon: 4, primary: '#ef4444', secondary: '#facc15' };

    expect(await (await pedir('/api/skins')).json()).toEqual({ skins: {}, bloqueado: false });
    expect((await pedir('/api/skins/batman', { method: 'PUT', body: skin })).status).toBe(200);
    expect(await (await pedir('/api/skins')).json()).toEqual({ skins: { batman: skin }, bloqueado: false });

    // Partida começou: GET avisa que está bloqueado e PUT/DELETE retornam 409
    jogando = true;
    expect(await (await pedir('/api/skins')).json()).toEqual({ skins: { batman: skin }, bloqueado: true });
    expect((await pedir('/api/skins/batman', { method: 'PUT', body: { ...skin, body: 9 } })).status).toBe(409);
    expect((await pedir('/api/skins/batman', { method: 'DELETE' })).status).toBe(409);
    // Nada mudou enquanto estava bloqueado
    expect(await (await pedir('/api/skins')).json()).toEqual({ skins: { batman: skin }, bloqueado: true });

    // Partida terminou: volta a liberar edição e remoção
    jogando = false;
    expect((await pedir('/api/skins/batman', { method: 'DELETE' })).status).toBe(200);
    expect(await (await pedir('/api/skins')).json()).toEqual({ skins: {}, bloqueado: false });
  });
});
