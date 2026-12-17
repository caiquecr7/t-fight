// Servidor para rodar em qualquer máquina com Node (Docker, VPS). Faz o mesmo papel do Worker
// (worker/index.ts) e do Durable Object (worker/sala.ts) da Cloudflare: serve o jogo (pasta dist),
// a API das salas e o WebSocket, e anda o relógio de cada sala. As regras continuam em
// src/server/room.ts, que não sabe onde está rodando.
//
// Só aqui existem as sugestões de personagens (/sugerir e /admin): os aprovados ficam num banco
// SQLite em DATA_DIR/personagens.db e entram no próximo leilão.
//
// Diferença para a Cloudflare: o estado das salas fica em arquivos JSON (DATA_DIR/salas), não no
// armazenamento do Durable Object. Mantenha esse diretório num volume: sem ele, um redeploy apaga
// as salas e os personagens aprovados.
//
// Variáveis de ambiente: PORT (3000), HOST (0.0.0.0), DATA_DIR (./data), STATIC_DIR (./dist),
// MAX_SALAS (500), ADMIN_USUARIO e ADMIN_SENHA (sem os dois, o painel /admin fica desligado).

import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { WebSocket, WebSocketServer } from 'ws';
import {
  API,
  CLOSE_CODES,
  newRoomCode,
  normalizeCode,
  type ClientMessage,
  type CriarSalaBody,
  type CriarSalaResposta,
  type EntrarBody,
  type EntrarResposta,
  type MotivoFechado,
  type ServerMessage,
  type StatusResposta,
} from '../src/shared/protocol';
import { Room, TEMPOS, type RoomState } from '../src/features/room/server/room';
import { POOL } from '../src/core/characters';
import { apiPersonagens } from './api-personagens';
import { json, readBody } from './http';
import { Personagens } from './personagens';

const gzipAsync = promisify(gzip);

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? './data');
const STATIC_DIR = path.resolve(process.env.STATIC_DIR ?? './dist');
const MAX_SALAS = Number(process.env.MAX_SALAS ?? 500);

/** Corpo maior que isso é recusado (a foto de perfil é o que mais pesa). */
const MAX_BODY = 200_000;
/** Estado salvo no máximo a cada SAVE_MS enquanto o relógio anda (comandos salvam na hora). */
const SAVE_MS = 1_000;
/** Mensagens maiores que isso são ignoradas (a maior é a entrada com foto, que vai por HTTP). */
const MAX_MESSAGE = 4_096;
/** Intervalo do ping do protocolo WebSocket: derruba conexões mortas (celular que sumiu da rede). */
const HEARTBEAT_MS = 30_000;
/** De quanto em quanto tempo apaga as salas que expiraram. */
const SWEEP_MS = 60_000;

const log = (...args: unknown[]) => console.log(new Date().toISOString(), ...args);

// ---------- Personagens ----------

const ADMIN =
  process.env.ADMIN_USUARIO && process.env.ADMIN_SENHA ? { usuario: process.env.ADMIN_USUARIO, senha: process.env.ADMIN_SENHA } : null;

/** Abertos em main(), antes de carregar as salas. */
let banco: Personagens | null = null;
const temPartidaEmAndamento = () =>
  Array.from(salas.values()).some((s) => s.room.s.fase !== 'espera' && s.room.s.fase !== 'fim' && s.conexoes.size > 0);
let personagens = apiPersonagens(null, ADMIN, temPartidaEmAndamento);
const pool = () => banco?.pool() ?? POOL;

async function abrirBanco() {
  try {
    await mkdir(DATA_DIR, { recursive: true });
    banco = new Personagens(path.join(DATA_DIR, 'personagens.db'));
  } catch (e) {
    log(`ATENÇÃO: não deu para abrir o banco de personagens em ${DATA_DIR}; as sugestões ficam desligadas.`, e);
  }
  personagens = apiPersonagens(banco, ADMIN, temPartidaEmAndamento);
  if (!ADMIN) log('Sem ADMIN_USUARIO e ADMIN_SENHA: o painel /admin está desligado.');
}

// ---------- Uma sala ----------

interface Conexao {
  playerId: string | null;
  viva: boolean;
}

class Sala {
  readonly conexoes = new Map<WebSocket, Conexao>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private sentVersao: number;
  // -1: ainda não foi salva (a primeira chamada de changed(true) grava o arquivo).
  private savedVersao = -1;
  private lastSave = 0;
  private gravando: Promise<void> = Promise.resolve();
  private encerrada = false;

  constructor(
    readonly room: Room,
    private readonly aoApagar: (code: string) => void,
  ) {
    this.sentVersao = room.s.versao;
  }

  get code() {
    return this.room.code;
  }

  // ---------- Chamadas da API HTTP ----------

  entrar(body: EntrarBody): EntrarResposta {
    const now = Date.now();
    const r = this.room.join(body.cred ?? null, body.perfil, now);
    if ('erro' in r) return r;
    if (!this.sockets(r.cred.playerId).length) this.room.disconnect(r.cred.playerId, now);
    this.changed(true);
    return { ...r, code: this.room.code };
  }

  status(): StatusResposta {
    this.room.tick(Date.now());
    const humans = this.room.s.members.filter((m) => !m.bot);
    return {
      existe: true,
      code: this.room.code,
      fase: this.room.s.fase,
      jogadores: humans.filter((m) => m.papel === 'jogador').length,
      espectadores: humans.filter((m) => m.papel === 'espectador').length,
      hostId: this.room.s.hostId,
    };
  }

  // ---------- WebSocket ----------

  aceitar(ws: WebSocket) {
    this.conexoes.set(ws, { playerId: null, viva: true });
    ws.on('pong', () => {
      const c = this.conexoes.get(ws);
      if (c) c.viva = true;
    });
    ws.on('message', (raw, isBinary) => {
      if (isBinary) return;
      this.onMessage(ws, raw.toString());
    });
    ws.on('close', () => this.soltar(ws));
    ws.on('error', () => this.soltar(ws));
  }

  private onMessage(ws: WebSocket, raw: string) {
    if (this.encerrada) return;
    const room = this.room;
    if (raw.length > MAX_MESSAGE) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const conn = this.conexoes.get(ws);
    if (!conn || !msg || typeof msg !== 'object') return;
    const now = Date.now();

    if (msg.t === 'ping') return this.send(ws, { t: 'pong', agora: now });

    if (msg.t === 'auth') {
      const cred = msg.cred;
      if (!cred || typeof cred.playerId !== 'string' || typeof cred.token !== 'string' || !room.authenticate(cred)) return this.fechar(ws, 'credenciais');
      // Outra aba do mesmo jogador: a mais nova assume.
      for (const other of this.sockets(cred.playerId)) if (other !== ws) this.fechar(other, 'outra-aba');
      conn.playerId = cred.playerId;
      room.connect(cred.playerId, now);
      this.send(ws, { t: 'estado', view: room.viewFor(cred.playerId, now) });
      return this.changed(false);
    }

    if (msg.t === 'cmd') {
      const me = conn.playerId;
      if (!me) return this.fechar(ws, 'credenciais');
      if (typeof msg.id !== 'number' || !msg.cmd || typeof msg.cmd !== 'object') return;
      const result = room.command(me, msg.cmd, now);
      this.send(ws, { t: 'resposta', id: msg.id, result });
      if (result.ok && msg.cmd.t === 'encerrarSala') {
        this.fecharSala();
        return;
      }
      if (result.ok && msg.cmd.t === 'expulsar') for (const s of this.sockets(msg.cmd.id)) this.fechar(s, 'expulso');
      if (result.ok && msg.cmd.t === 'tftExpressao') {
        const carinha = room.expressaoDe(me);
        if (carinha) for (const s of this.sockets()) this.send(s, { t: 'expressao', ...carinha });
      }
      return this.changed(true);
    }
  }

  private soltar(ws: WebSocket) {
    const conn = this.conexoes.get(ws);
    if (!conn) return;
    this.conexoes.delete(ws);
    const id = conn.playerId;
    if (!id || this.encerrada) return;
    // Ainda tem outra aba aberta? Então continua conectado.
    if (this.sockets(id).length) return;
    this.room.disconnect(id, Date.now());
    this.changed(true);
  }

  /** Conexões abertas e autenticadas (de um jogador, ou de todos). */
  private sockets(playerId?: string): WebSocket[] {
    const out: WebSocket[] = [];
    for (const [ws, c] of this.conexoes) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (playerId === undefined ? c.playerId : c.playerId === playerId) out.push(ws);
    }
    return out;
  }

  private send(ws: WebSocket, msg: ServerMessage) {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // A conexão caiu no meio; o evento de close cuida do resto.
    }
  }

  private fechar(ws: WebSocket, motivo: MotivoFechado) {
    this.send(ws, { t: 'fechado', motivo });
    const conn = this.conexoes.get(ws);
    if (conn) conn.playerId = null;
    try {
      ws.close(CLOSE_CODES[motivo], motivo);
    } catch {
      // já fechada
    }
  }

  /** Ping do protocolo: quem não respondeu desde o último ping é derrubado. */
  batida() {
    for (const [ws, c] of this.conexoes) {
      if (!c.viva) {
        ws.terminate();
        continue;
      }
      c.viva = false;
      try {
        ws.ping();
      } catch {
        // some no próximo ciclo
      }
    }
  }

  // ---------- Relógio, envio e armazenamento ----------

  /** Encerra a sala imediatamente a pedido do host: derruba conexões, apaga o arquivo e remove da memória. */
  fecharSala() {
    if (this.encerrada) return;
    this.encerrar();
    void rm(this.arquivo(), { force: true });
    this.aoApagar(this.code);
  }

  /** Chamado de tempos em tempos: apaga a sala se ninguém voltou a tempo. Devolve true se apagou. */
  varrer(now: number): boolean {
    if (this.encerrada || !this.room.expired(now)) return false;
    this.fecharSala();
    return true;
  }

  private encerrar() {
    this.encerrada = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.timer = this.saveTimer = null;
    for (const ws of [...this.conexoes.keys()]) this.fechar(ws, 'sala-encerrada');
  }

  private onTimer = () => {
    this.timer = null;
    if (this.encerrada) return;
    this.room.tick(Date.now());
    this.changed(false);
  };

  /** Depois de qualquer mudança: manda a view nova para todos, salva e marca o próximo passo do relógio. */
  changed(saveNow: boolean) {
    if (this.encerrada) return;
    const room = this.room;
    const now = Date.now();
    if (room.s.versao !== this.sentVersao) {
      this.sentVersao = room.s.versao;
      for (const ws of this.sockets()) {
        const id = this.conexoes.get(ws)!.playerId!;
        // Quem foi tirado da sala (ou saiu) não recebe mais nada.
        if (!room.has(id)) {
          this.fechar(ws, 'expulso');
          continue;
        }
        this.send(ws, { t: 'estado', view: room.viewFor(id, now) });
      }
    }
    this.save(saveNow);
    this.agendar(now);
  }

  private agendar(now: number) {
    if (this.timer) clearTimeout(this.timer);
    const wake = this.room.nextWakeAt();
    this.timer = wake === null ? null : setTimeout(this.onTimer, Math.min(2_000_000_000, Math.max(0, wake - now)));
  }

  private arquivo() {
    return path.join(DATA_DIR, 'salas', `${this.code}.json`);
  }

  private save(force: boolean) {
    const room = this.room;
    if (room.s.versao === this.savedVersao) return;
    const now = Date.now();
    if (!force && now - this.lastSave < SAVE_MS) {
      // Salva depois; assim o último estado não fica de fora.
      this.saveTimer ??= setTimeout(() => {
        this.saveTimer = null;
        this.save(true);
      }, SAVE_MS);
      return;
    }
    this.lastSave = now;
    this.savedVersao = room.s.versao;
    this.gravar();
  }

  /** Grava o estado atual (uma gravação por vez; escreve num arquivo temporário e troca, para não deixar um JSON pela metade). */
  private gravar() {
    const file = this.arquivo();
    this.gravando = this.gravando
      .then(async () => {
        if (this.encerrada) return;
        const tmp = `${file}.tmp`;
        await writeFile(tmp, JSON.stringify(this.room.toJSON()));
        await rename(tmp, file);
      })
      .catch((e) => log('erro ao salvar sala', this.code, e));
  }

  /** Salva já, mesmo que não tenha mudado desde o último save, e espera terminar (usado ao desligar). */
  async flush(): Promise<void> {
    if (this.encerrada) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.gravar();
    await this.gravando;
  }
}

// ---------- Todas as salas ----------

const salas = new Map<string, Sala>();

function novaSala(room: Room) {
  const sala = new Sala(room, (code) => salas.delete(code));
  salas.set(room.code, sala);
  return sala;
}

/** Lê as salas salvas. Quem estava conectado antes de o servidor parar volta como desconectado. */
async function carregarSalas() {
  const dir = path.join(DATA_DIR, 'salas');
  try {
    await mkdir(dir, { recursive: true });
  } catch (e) {
    // Ex.: volume montado como root. O jogo funciona, mas as salas se perdem se o servidor reiniciar.
    log(`ATENÇÃO: sem permissão para gravar em ${DATA_DIR}; as salas ficam só na memória.`, e);
    return;
  }
  const now = Date.now();
  let carregadas = 0;
  for (const nome of await readdir(dir)) {
    const file = path.join(dir, nome);
    if (nome.endsWith('.tmp')) {
      await rm(file, { force: true });
      continue;
    }
    if (!nome.endsWith('.json')) continue;
    try {
      const state = JSON.parse(await readFile(file, 'utf8')) as RoomState;
      if (now - state.relogio > TEMPOS.expiraMs) {
        await rm(file, { force: true });
        continue;
      }
      const room = Room.restore(state, undefined, undefined, pool);
      for (const m of room.s.members) if (!m.bot && m.online) room.disconnect(m.id, now);
      novaSala(room).changed(true);
      carregadas++;
    } catch (e) {
      log('sala ilegível, ignorada:', nome, e);
    }
  }
  log(`${carregadas} sala(s) carregada(s)`);
}

// ---------- HTTP ----------

async function api(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (pathname === API.salas) {
    if (req.method !== 'POST') return json(res, { erro: 'Use POST.' }, 405);
    const body = await readBody<CriarSalaBody>(req, MAX_BODY);
    if (!body?.perfil) return json(res, { erro: 'Pedido inválido.' }, 400);
    if (salas.size >= MAX_SALAS) return json(res, { erro: 'O servidor está cheio agora. Tente de novo daqui a pouco.' }, 503);
    let code = newRoomCode(Math.random);
    while (salas.has(code)) code = newRoomCode(Math.random);
    let created;
    try {
      created = Room.create(
        {
          code,
          seed: crypto.getRandomValues(new Uint32Array(1))[0],
          now: Date.now(),
          host: body.perfil,
          config: body.config,
        },
        undefined,
        pool,
      );
    } catch (e) {
      return json(res, { erro: e instanceof Error ? e.message : 'Não deu para criar a sala.' }, 400);
    }
    // Conta como conectado só quando o WebSocket abrir.
    created.room.disconnect(created.cred.playerId, Date.now());
    novaSala(created.room).changed(true);
    return json(res, { code, cred: created.cred } satisfies CriarSalaResposta, 201);
  }

  const m = pathname.match(/^\/api\/salas\/([^/]+)(\/entrar|\/encerrar|\/ws|\/lutas\/([^/]+))?$/);
  const code = m && normalizeCode(m[1]);
  const sala = code ? salas.get(code) : undefined;
  if (!m || !code || !sala) {
    // Sala que não existe: o status responde com existe:false; o resto, 404.
    if (m && code && !m[2] && req.method === 'GET') return json(res, { existe: false } satisfies StatusResposta);
    return json(res, { erro: 'Sala não encontrada. Confira o código.' }, 404);
  }

  if (m[2] === '/ws') return json(res, { erro: 'Esperava um WebSocket.' }, 426);

  if (m[2] === '/entrar') {
    if (req.method !== 'POST') return json(res, { erro: 'Use POST.' }, 405);
    const body = await readBody<EntrarBody>(req, MAX_BODY);
    if (!body?.perfil) return json(res, { erro: 'Pedido inválido.' }, 400);
    const r = sala.entrar(body);
    return json(res, r, 'erro' in r ? 404 : 200);
  }

  if (m[2] === '/encerrar') {
    if (req.method !== 'POST') return json(res, { erro: 'Use POST.' }, 405);
    const body = await readBody<{ cred?: { playerId?: string; token?: string } }>(req, 4_000);
    const cred = body?.cred;
    if (!cred || typeof cred.playerId !== 'string' || typeof cred.token !== 'string' || !sala.room.authenticate({ playerId: cred.playerId, token: cred.token })) {
      return json(res, { erro: 'Credenciais inválidas.' }, 401);
    }
    if (sala.room.s.hostId !== cred.playerId) {
      return json(res, { erro: 'Só o host pode fechar a sala.' }, 403);
    }
    sala.fecharSala();
    return json(res, { ok: true });
  }

  if (req.method !== 'GET') return json(res, { erro: 'Use GET.' }, 405);
  // Luta já jogada, para o replay: não muda mais, então pode ficar em cache.
  if (m[3]) {
    const luta = sala.room.luta(decodeURIComponent(m[3]));
    if (!luta) return json(res, { erro: 'Luta não encontrada.' }, 404);
    return json(res, { luta }, 200, { 'cache-control': 'private, max-age=3600' });
  }
  return json(res, sala.status());
}

// ---------- Arquivos estáticos (o jogo) ----------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};
const COMPRIMIVEL = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt']);

/** Arquivos de texto comprimidos, guardados na memória (são poucos e pequenos). */
const cacheGzip = new Map<string, { mtime: number; buf: Buffer }>();

async function arquivoEm(rel: string): Promise<{ file: string; size: number; mtime: number } | null> {
  const file = path.resolve(STATIC_DIR, '.' + path.posix.normalize('/' + rel));
  if (file !== STATIC_DIR && !file.startsWith(STATIC_DIR + path.sep)) return null;
  try {
    const s = await stat(file);
    return s.isFile() ? { file, size: s.size, mtime: s.mtimeMs } : null;
  } catch {
    return null;
  }
}

async function estatico(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, { erro: 'Método não permitido.' }, 405);
  let rel: string;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return json(res, { erro: 'Endereço inválido.' }, 400);
  }
  if (rel.endsWith('/')) rel += 'index.html';
  let achado = await arquivoEm(rel);
  // /s/CÓDIGO e qualquer outra rota do jogo abrem o index.html; arquivo com extensão que não existe é 404 de verdade.
  if (!achado && !path.extname(rel)) achado = await arquivoEm('index.html');
  if (!achado) return json(res, { erro: 'Não encontrado.' }, 404);

  const ext = path.extname(achado.file).toLowerCase();
  const headers: Record<string, string | number> = {
    'content-type': MIME[ext] ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    // O Vite põe um hash no nome de tudo que está em /assets, então esses arquivos nunca mudam.
    'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    vary: 'Accept-Encoding',
  };

  if (COMPRIMIVEL.has(ext) && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
    let hit = cacheGzip.get(achado.file);
    if (!hit || hit.mtime !== achado.mtime) {
      hit = { mtime: achado.mtime, buf: await gzipAsync(await readFile(achado.file)) };
      cacheGzip.set(achado.file, hit);
    }
    res.writeHead(200, { ...headers, 'content-encoding': 'gzip', 'content-length': hit.buf.length });
    return res.end(req.method === 'HEAD' ? undefined : hit.buf);
  }

  res.writeHead(200, { ...headers, 'content-length': achado.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(achado.file)
    .on('error', () => res.destroy())
    .pipe(res);
}

// ---------- Servidor ----------

const server = createServer((req, res) => {
  const pathname = new URL(req.url ?? '/', 'http://x').pathname;
  const handle = async () => {
    if (pathname === '/healthz') return json(res, { ok: true, salas: salas.size });
    if (await personagens(req, res, pathname)) return;
    if (pathname.startsWith('/api/')) return api(req, res, pathname);
    return estatico(req, res, pathname);
  };
  handle().catch((e) => {
    log('erro no pedido', req.method, pathname, e);
    if (!res.headersSent) json(res, { erro: 'Erro no servidor.' }, 500);
    else res.destroy();
  });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 16_384 });

server.on('upgrade', (req, socket, head) => {
  const pathname = new URL(req.url ?? '/', 'http://x').pathname;
  const m = pathname.match(/^\/api\/salas\/([^/]+)\/ws$/);
  const code = m && normalizeCode(m[1]);
  const sala = code ? salas.get(code) : undefined;
  if (!sala) {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => sala.aceitar(ws));
});

// Timers do processo: ping das conexões e limpeza das salas expiradas.
setInterval(() => {
  for (const sala of salas.values()) sala.batida();
}, HEARTBEAT_MS).unref();
setInterval(() => {
  const now = Date.now();
  for (const sala of [...salas.values()]) sala.varrer(now);
}, SWEEP_MS).unref();

async function desligar(sinal: string) {
  log(`${sinal}: salvando as salas e desligando`);
  const forca = setTimeout(() => process.exit(1), 8_000);
  forca.unref();
  server.close();
  for (const ws of wss.clients) ws.close(1001, 'servidor reiniciando');
  await Promise.all([...salas.values()].map((s) => s.flush()));
  banco?.fechar();
  process.exit(0);
}
process.on('SIGTERM', () => void desligar('SIGTERM'));
process.on('SIGINT', () => void desligar('SIGINT'));

async function main() {
  await abrirBanco();
  await carregarSalas();
  server.listen(PORT, HOST, () => log(`T-Fight no ar em http://${HOST}:${PORT} (jogo: ${STATIC_DIR}, dados: ${DATA_DIR})`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
