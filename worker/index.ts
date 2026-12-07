// Worker: serve o jogo (pasta dist) e a API das salas. Cada sala é um Durable Object com o
// nome igual ao código, então o mesmo código sempre leva à mesma sala.

import { API, newRoomCode, normalizeCode, type CriarSalaBody, type EntrarBody } from '../src/shared/protocol';
import { SalaDO, type Env } from './sala';

export { SalaDO };

/** Corpo maior que isso é recusado (a foto de perfil é o que mais pesa). */
const MAX_BODY = 200_000;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

async function readBody<T>(request: Request): Promise<T | null> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

const stubFor = (env: Env, code: string) => env.SALAS.get(env.SALAS.idFromName(code));

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    if (/^\/api\/(personagens|fotos|sugestoes|admin)(\/|$)/.test(url.pathname)) {
      // O banco dos personagens só existe no servidor Node (server/node.ts).
      return json({ erro: 'As sugestões de personagens não funcionam nesta versão do jogo.' }, 404);
    }

    if (url.pathname === API.salas) {
      if (request.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
      const body = await readBody<CriarSalaBody>(request);
      if (!body?.perfil) return json({ erro: 'Pedido inválido.' }, 400);
      // Código sorteado; se já existir uma sala com ele, sorteia outro.
      for (let i = 0; i < 5; i++) {
        const code = newRoomCode(Math.random);
        const r = await stubFor(env, code).criar(code, body.perfil, body.config);
        if ('erro' in r && r.erro === 'existe') continue;
        return json(r, 'erro' in r ? 400 : 201);
      }
      return json({ erro: 'Não deu para criar a sala agora. Tente de novo.' }, 503);
    }

    const m = url.pathname.match(/^\/api\/salas\/([^/]+)(\/entrar|\/ws|\/lutas\/([^/]+))?$/);
    const code = m && normalizeCode(m[1]);
    if (!m || !code) return json({ erro: 'Sala não encontrada. Confira o código.' }, 404);
    const stub = stubFor(env, code);

    if (m[2] === '/ws') return stub.fetch(request);

    if (m[2] === '/entrar') {
      if (request.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
      const body = await readBody<EntrarBody>(request);
      if (!body?.perfil) return json({ erro: 'Pedido inválido.' }, 400);
      const r = await stub.entrar(body.cred ?? null, body.perfil);
      return json(r, 'erro' in r ? 404 : 200);
    }

    if (request.method !== 'GET') return json({ erro: 'Use GET.' }, 405);
    // Luta já jogada, para o replay: não muda mais, então pode ficar em cache.
    if (m[3]) {
      const r = await stub.luta(decodeURIComponent(m[3]));
      if ('erro' in r) return json(r, 404);
      return new Response(JSON.stringify(r), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'private, max-age=3600',
        },
      });
    }
    return json(await stub.status());
  },
} satisfies ExportedHandler<Env>;
