// Rotas HTTP dos personagens: o envio de sugestões (aberto) e o painel do administrador, com um
// único usuário e senha vindos das variáveis de ambiente. A sessão é um cookie assinado com a
// própria senha, então sobrevive a reinícios e cai quando a senha muda.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rm, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { API_PERSONAGENS as API, SUGESTAO, type Painel } from '../src/shared/sugestoes';
import { json, readBody } from './http';
import type { Foto, Personagens } from './personagens';

export interface Admin {
  usuario: string;
  senha: string;
}

const COOKIE = 'tfight_admin';
const SESSAO_S = 12 * 60 * 60;
/** Foto em base64 (4/3 do tamanho) mais os campos. */
const MAX_FICHA = Math.ceil((SUGESTAO.fotoBytes * 4) / 3) + 4_000;
const LOGIN = { tentativas: 10, janelaMs: 15 * 60_000 };

const ROTAS = /^\/api\/(personagens|fotos|sugestoes|admin|skins)(\/|$)/;

/** Conta eventos por pessoa dentro de uma janela de tempo. */
function limitador(maximo: number, janelaMs: number) {
  const vistos = new Map<string, number[]>();
  const recentes = (quem: string, now: number) => (vistos.get(quem) ?? []).filter((t) => now - t < janelaMs);
  return {
    cheio: (quem: string) => recentes(quem, Date.now()).length >= maximo,
    contar(quem: string) {
      const now = Date.now();
      if (vistos.size > 5_000) vistos.clear();
      vistos.set(quem, [...recentes(quem, now), now]);
    },
  };
}

/** Atrás do proxy (Coolify), o endereço de quem pediu é o último que o proxy anotou. */
function quemPede(req: IncomingMessage): string {
  const anotado = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .pop()
    ?.trim();
  return anotado || req.socket.remoteAddress || '?';
}

const iguais = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

function enviarFoto(req: IncomingMessage, res: ServerResponse, foto: Foto | null, publica: boolean) {
  if (!foto) return json(res, { erro: 'Foto não encontrada.' }, 404);
  const headers = {
    etag: `"${foto.versao}-${foto.dados.length}"`,
    'cache-control': publica ? 'no-cache' : 'private, no-cache',
    'x-content-type-options': 'nosniff',
  };
  if (req.headers['if-none-match'] === headers.etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  res.writeHead(200, { ...headers, 'content-type': foto.tipo, 'content-length': foto.dados.length });
  res.end(foto.dados);
}

/**
 * `banco` null: não deu para abrir o arquivo. `admin` null: sem usuário e senha configurados,
 * o painel fica desligado (as sugestões continuam chegando).
 */
export function apiPersonagens(banco: Personagens | null, admin: Admin | null, emPartida: () => boolean = () => false) {
  const erros = limitador(LOGIN.tentativas, LOGIN.janelaMs);

  const assinar = (a: Admin, vence: number) => `${vence}.${createHmac('sha256', `${a.usuario}\n${a.senha}`).update(String(vence)).digest('hex')}`;

  function logado(req: IncomingMessage): boolean {
    if (!admin) return false;
    const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.cookie ?? '')?.[1];
    if (!token) return false;
    const vence = Number(token.split('.')[0]);
    return vence > Date.now() && iguais(token, assinar(admin, vence));
  }

  function cookie(req: IncomingMessage, valor: string, segundos: number) {
    const seguro = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return `${COOKIE}=${valor}; Path=/api; Max-Age=${segundos}; HttpOnly; SameSite=Strict${seguro}`;
  }

  async function atender(banco: Personagens, req: IncomingMessage, res: ServerResponse, pathname: string) {
    const metodo = req.method ?? 'GET';
    const naoExiste = () => json(res, { erro: 'Não encontrado.' }, 404);
    // Só aceita escrita em JSON: um formulário de outro site não consegue mandar esse tipo.
    if ((metodo === 'POST' || metodo === 'PUT') && !String(req.headers['content-type'] ?? '').startsWith('application/json')) {
      return json(res, { erro: 'Pedido inválido.' }, 415);
    }

    if (pathname === API.personagens && metodo === 'GET') return json(res, { personagens: banco.aprovados(), ...banco.mudancas() });

    const foto = /^\/api\/fotos\/([^/]+)$/.exec(pathname);
    if (foto && metodo === 'GET') return enviarFoto(req, res, banco.foto(decodeURIComponent(foto[1])), true);

    if (pathname === API.sugestoes && metodo === 'POST') {
      const body = await readBody(req, MAX_FICHA);
      if (!body) return json(res, { erro: 'Pedido inválido ou foto grande demais.' }, 400);
      const r = banco.sugerir(body);
      return 'erro' in r ? json(res, { erro: r.erro }, r.status) : json(res, { ok: true }, 201);
    }

    if (pathname === '/api/skins' && metodo === 'GET') {
      return json(res, { skins: banco.skins(), bloqueado: emPartida() });
    }

    const skinMatch = /^\/api\/skins\/([^/]+)$/.exec(pathname);
    if (skinMatch && (metodo === 'PUT' || metodo === 'DELETE')) {
      // Ver as skins é livre; mudar é só para o administrador.
      if (!admin) return json(res, { erro: 'Para alterar skins, defina ADMIN_USUARIO e ADMIN_SENHA no servidor.' }, 403);
      if (!logado(req)) return json(res, { erro: 'Só o administrador altera skins. Entre em /admin e volte para cá.' }, 401);
      if (emPartida()) {
        return json(res, { erro: 'Há uma partida em andamento. Aguarde terminar para alterar as skins!' }, 409);
      }
      const id = decodeURIComponent(skinMatch[1]);
      if (metodo === 'PUT') {
        const body = await readBody(req, 4_000);
        if (!body) return json(res, { erro: 'Dados da skin inválidos.' }, 400);
        const r = banco.salvarSkin(id, body);
        return 'erro' in r ? json(res, { erro: r.erro }, r.status) : json(res, { ok: true });
      }
      banco.removerSkin(id);
      return json(res, { ok: true });
    }

    if (!pathname.startsWith('/api/admin/')) return naoExiste();
    if (!admin) return json(res, { erro: 'O painel está desligado: defina ADMIN_USUARIO e ADMIN_SENHA no servidor.' }, 503);

    if (pathname === API.login && metodo === 'POST') {
      const quem = quemPede(req);
      if (erros.cheio(quem)) return json(res, { erro: 'Muitas tentativas. Espere alguns minutos.' }, 429);
      const body = await readBody<{ usuario?: unknown; senha?: unknown }>(req, 2_000);
      // Compara os dois sempre, para a resposta não revelar qual errou.
      const usuarioOk = iguais(String(body?.usuario ?? ''), admin.usuario);
      const senhaOk = iguais(String(body?.senha ?? ''), admin.senha);
      if (!usuarioOk || !senhaOk) {
        erros.contar(quem);
        return json(res, { erro: 'Usuário ou senha errados.' }, 401);
      }
      return json(res, { ok: true }, 200, { 'set-cookie': cookie(req, assinar(admin, Date.now() + SESSAO_S * 1000), SESSAO_S) });
    }

    if (pathname === API.sair && metodo === 'POST') return json(res, { ok: true }, 200, { 'set-cookie': cookie(req, '', 0) });

    if (!logado(req)) return json(res, { erro: 'Entre de novo.' }, 401);

    if (pathname === API.painel && metodo === 'GET') return json(res, { sugestoes: banco.sugestoes(), aprovados: banco.aprovados(), ...banco.mudancas() } satisfies Painel);

    if (pathname === API.csv && metodo === 'GET') {
      const csv = banco.csv();
      res.writeHead(200, {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="personagens.csv"',
        'content-length': Buffer.byteLength(csv),
        'cache-control': 'no-store',
      });
      return res.end(csv);
    }

    if (pathname === API.backup && metodo === 'GET') {
      const copia = path.join(tmpdir(), `tfight-backup-${crypto.randomUUID()}.db`);
      banco.copiarPara(copia);
      const apagar = () => void rm(copia, { force: true }).catch(() => {});
      const { size } = await stat(copia);
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-disposition': `attachment; filename="personagens-${new Date().toISOString().slice(0, 10)}.db"`,
        'content-length': size,
        'cache-control': 'no-store',
      });
      createReadStream(copia)
        .on('error', () => res.destroy())
        .on('close', apagar)
        .pipe(res);
      return;
    }

    const sugestao = /^\/api\/admin\/sugestoes\/([\w-]+)(\/foto|\/aprovar)?$/.exec(pathname);
    if (sugestao) {
      const [, id, acao] = sugestao;
      if (acao === '/foto' && metodo === 'GET') return enviarFoto(req, res, banco.fotoSugestao(id), false);
      if (acao === '/aprovar' && metodo === 'POST') {
        const r = banco.aprovar(id, await readBody(req, MAX_FICHA));
        return 'erro' in r ? json(res, { erro: r.erro }, r.status) : json(res, { personagem: r }, 201);
      }
      if (!acao && metodo === 'DELETE') return banco.rejeitar(id) ? json(res, { ok: true }) : naoExiste();
    }

    const personagem = /^\/api\/admin\/personagens\/([^/]+)$/.exec(pathname);
    if (personagem) {
      const id = decodeURIComponent(personagem[1]);
      if (metodo === 'PUT') {
        const r = banco.editar(id, await readBody(req, MAX_FICHA));
        return 'erro' in r ? json(res, { erro: r.erro }, r.status) : json(res, { personagem: r });
      }
      if (metodo === 'DELETE') return banco.remover(id) ? json(res, { ok: true }) : naoExiste();
    }

    return naoExiste();
  }

  /** Devolve false se o endereço não é desta parte da API. */
  return async function tratar(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> {
    if (!ROTAS.test(pathname)) return false;
    if (!banco) json(res, { erro: 'O servidor não conseguiu abrir o banco de personagens.' }, 503);
    else await atender(banco, req, res, pathname);
    return true;
  };
}
