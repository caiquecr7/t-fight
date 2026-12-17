// Uma sala = um Durable Object. Guarda o estado da sala (src/server/room.ts) no armazenamento,
// anda o relógio dela e conversa com os navegadores por WebSocket.

import { DurableObject } from 'cloudflare:workers';
import { Room, type RoomState } from '../src/features/room/server/room';
import {
  CLOSE_CODES,
  type ClientMessage,
  type CriarSalaResposta,
  type Credenciais,
  type EntrarResposta,
  type MotivoFechado,
  type Perfil,
  type RoomConfig,
  type ServerMessage,
  type LutaResposta,
  type StatusResposta,
} from '../src/shared/protocol';

export interface Env {
  SALAS: DurableObjectNamespace<SalaDO>;
  ASSETS: Fetcher;
}

interface Attachment {
  playerId: string | null;
}

/** Estado salvo no máximo a cada SAVE_MS enquanto o relógio anda (comandos salvam na hora). */
const SAVE_MS = 1_000;
/** O alarme é só a rede de segurança caso o objeto seja tirado da memória: fica um pouco depois do timer. */
const ALARM_SLACK_MS = 2_000;
/** Mensagens maiores que isso são ignoradas (a maior é a entrada com foto, que vai por HTTP). */
const MAX_MESSAGE = 4_096;

export class SalaDO extends DurableObject<Env> {
  private room: Room | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private sentVersao = -1;
  private savedVersao = -1;
  private lastSave = 0;
  private alarmAt: number | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<RoomState>('room');
      if (saved) {
        this.room = Room.restore(saved);
        this.savedVersao = this.sentVersao = saved.versao;
      }
      this.alarmAt = await ctx.storage.getAlarm();
    });
  }

  // ---------- Chamadas do Worker (RPC) ----------

  async criar(code: string, perfil: Perfil, config: Partial<RoomConfig> | undefined): Promise<CriarSalaResposta | { erro: 'existe' }> {
    if (this.room) return { erro: 'existe' };
    const now = Date.now();
    let created;
    try {
      created = Room.create({
        code,
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
        now,
        host: perfil,
        config,
      });
    } catch (e) {
      return {
        erro: e instanceof Error ? e.message : 'Não deu para criar a sala.',
      };
    }
    this.room = created.room;
    // Conta como conectado só quando o WebSocket abrir.
    this.room.disconnect(created.cred.playerId, now);
    await this.changed(true);
    return { code, cred: created.cred };
  }

  async entrar(cred: Credenciais | null, perfil: Perfil): Promise<EntrarResposta> {
    const room = this.room;
    if (!room) return { erro: 'Sala não encontrada. Confira o código.' };
    const now = Date.now();
    const r = room.join(cred, perfil, now);
    if ('erro' in r) return r;
    if (!this.sockets(r.cred.playerId).length) room.disconnect(r.cred.playerId, now);
    await this.changed(true);
    return { ...r, code: room.code };
  }

  async luta(fixtureId: string): Promise<LutaResposta> {
    const luta = this.room?.luta(fixtureId);
    return luta ? { luta } : { erro: 'Luta não encontrada.' };
  }

  async status(): Promise<StatusResposta> {
    const room = this.room;
    if (!room) return { existe: false };
    room.tick(Date.now());
    const humans = room.s.members.filter((m) => !m.bot);
    return {
      existe: true,
      code: room.code,
      fase: room.s.fase,
      jogadores: humans.filter((m) => m.papel === 'jogador').length,
      espectadores: humans.filter((m) => m.papel === 'espectador').length,
    };
  }

  // ---------- WebSocket ----------

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Esperava um WebSocket.', { status: 426 });
    if (!this.room) return new Response('Sala não encontrada.', { status: 404 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const room = this.room;
    if (!room) return this.close(ws, 'sala-encerrada');
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const now = Date.now();
    const me = (ws.deserializeAttachment() as Attachment).playerId;

    if (msg.t === 'ping') return this.send(ws, { t: 'pong', agora: now });

    if (msg.t === 'auth') {
      const cred = msg.cred;
      if (!cred || typeof cred.playerId !== 'string' || typeof cred.token !== 'string' || !room.authenticate(cred)) return this.close(ws, 'credenciais');
      // Outra aba do mesmo jogador: a mais nova assume.
      for (const other of this.sockets(cred.playerId)) if (other !== ws) this.close(other, 'outra-aba');
      ws.serializeAttachment({ playerId: cred.playerId } satisfies Attachment);
      room.connect(cred.playerId, now);
      this.send(ws, { t: 'estado', view: room.viewFor(cred.playerId, now) });
      return this.changed(false);
    }

    if (msg.t === 'cmd') {
      if (!me) return this.close(ws, 'credenciais');
      if (typeof msg.id !== 'number' || !msg.cmd || typeof msg.cmd !== 'object') return;
      const result = room.command(me, msg.cmd, now);
      this.send(ws, { t: 'resposta', id: msg.id, result });
      if (result.ok && msg.cmd.t === 'expulsar') for (const s of this.sockets(msg.cmd.id)) this.close(s, 'expulso');
      if (result.ok && msg.cmd.t === 'tftExpressao') {
        const carinha = room.expressaoDe(me);
        if (carinha) for (const s of this.sockets()) this.send(s, { t: 'expressao', ...carinha });
      }
      return this.changed(true);
    }
  }

  async webSocketClose(ws: WebSocket) {
    await this.dropSocket(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.dropSocket(ws);
  }

  private async dropSocket(ws: WebSocket) {
    const id = (ws.deserializeAttachment() as Attachment | null)?.playerId;
    if (!id || !this.room) return;
    // Ainda tem outra aba aberta? Então continua conectado.
    if (this.sockets(id).some((s) => s !== ws)) return;
    this.room.disconnect(id, Date.now());
    await this.changed(true);
  }

  /** Conexões abertas e autenticadas (de um jogador, ou de todos). */
  private sockets(playerId?: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => {
      if (ws.readyState !== WebSocket.OPEN) return false;
      const id = (ws.deserializeAttachment() as Attachment | null)?.playerId;
      return playerId === undefined ? !!id : id === playerId;
    });
  }

  private send(ws: WebSocket, msg: ServerMessage) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // A conexão caiu no meio; webSocketClose cuida do resto.
    }
  }

  private close(ws: WebSocket, motivo: MotivoFechado) {
    this.send(ws, { t: 'fechado', motivo });
    ws.serializeAttachment({ playerId: null } satisfies Attachment);
    try {
      ws.close(CLOSE_CODES[motivo], motivo);
    } catch {
      // já fechada
    }
  }

  // ---------- Relógio, envio e armazenamento ----------

  async alarm() {
    this.alarmAt = null;
    const room = this.room;
    if (!room) return;
    const now = Date.now();
    if (room.expired(now)) {
      for (const ws of this.ctx.getWebSockets()) this.close(ws, 'sala-encerrada');
      this.room = null;
      if (this.timer) clearTimeout(this.timer);
      if (this.saveTimer) clearTimeout(this.saveTimer);
      await this.ctx.storage.deleteAll();
      return;
    }
    room.tick(now);
    await this.changed(false);
  }

  private onTimer = () => {
    this.timer = null;
    if (!this.room) return;
    this.room.tick(Date.now());
    void this.changed(false);
  };

  /** Depois de qualquer mudança: manda a view nova para todos, salva e marca o próximo passo do relógio. */
  private async changed(saveNow: boolean) {
    const room = this.room;
    if (!room) return;
    const now = Date.now();
    if (room.s.versao !== this.sentVersao) {
      this.sentVersao = room.s.versao;
      for (const ws of this.sockets()) {
        const id = (ws.deserializeAttachment() as Attachment).playerId!;
        // Quem foi tirado da sala (ou saiu) não recebe mais nada.
        if (!room.has(id)) {
          this.close(ws, 'expulso');
          continue;
        }
        this.send(ws, { t: 'estado', view: room.viewFor(id, now) });
      }
    }
    await this.save(saveNow);
    await this.schedule(now);
  }

  private async save(force: boolean) {
    const room = this.room;
    if (!room || room.s.versao === this.savedVersao) return;
    const now = Date.now();
    if (!force && now - this.lastSave < SAVE_MS) {
      // Salva depois; o timer também impede que o objeto saia da memória com estado não salvo.
      this.saveTimer ??= setTimeout(() => {
        this.saveTimer = null;
        void this.save(true);
      }, SAVE_MS);
      return;
    }
    this.lastSave = now;
    this.savedVersao = room.s.versao;
    await this.ctx.storage.put('room', room.toJSON());
  }

  private async schedule(now: number) {
    const room = this.room;
    if (!room) return;
    const wake = room.nextWakeAt();
    if (this.timer) clearTimeout(this.timer);
    this.timer = wake === null ? null : setTimeout(this.onTimer, Math.max(0, wake - now));
    const expires = room.expiresAt();
    const target = Math.min(wake === null ? Infinity : wake + ALARM_SLACK_MS, expires ?? Infinity);
    if (target === Infinity) {
      if (this.alarmAt !== null) {
        this.alarmAt = null;
        await this.ctx.storage.deleteAlarm();
      }
      return;
    }
    // Alarme adiantado não faz mal (só anda o relógio e marca de novo); atrasado, sim. Então só mexe
    // nele quando precisa ser mais cedo: no leilão o relógio anda a cada 200 ms e isso evita gravar a cada passo.
    if (this.alarmAt === null || this.alarmAt > target) {
      this.alarmAt = target;
      await this.ctx.storage.setAlarm(target);
    }
  }
}
