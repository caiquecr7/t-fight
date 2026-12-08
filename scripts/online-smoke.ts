// Teste de ponta a ponta das salas online contra um servidor de verdade.
// Uso: em um terminal `npm run dev:server`; em outro `npm run test:online` (ou passe outra URL: `npm run test:online -- https://...`).

import {
  API,
  type Command,
  type CommandResult,
  type Credenciais,
  type CriarSalaResposta,
  type EntrarResposta,
  type MotivoFechado,
  type RoomView,
  type ServerMessage,
  type StatusResposta,
} from '../src/shared/protocol';

const BASE = (process.argv[2] ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const RAPIDO = { teamSize: 3 as const, lotMs: 1_500, bots: 2, batalhaMs: 120 };

let failures = 0;
function check(ok: unknown, what: string) {
  console.log(`${ok ? '  ok ' : 'FALHOU'} ${what}`);
  if (!ok) failures++;
}

async function post<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, data: (await r.json()) as T };
}

async function get<T>(path: string): Promise<{ status: number; data: T }> {
  const r = await fetch(BASE + path);
  return { status: r.status, data: (await r.json()) as T };
}

async function criar(nome: string) {
  const r = await post<CriarSalaResposta>(API.salas, { perfil: { nome, avatar: '🐉' }, config: RAPIDO });
  if ('erro' in r.data) throw new Error(r.data.erro);
  return r.data;
}

async function entrar(code: string, nome: string, cred: Credenciais | null = null) {
  const r = await post<EntrarResposta>(API.entrar(code), { perfil: { nome, avatar: '🦊' }, cred });
  if ('erro' in r.data) throw new Error(r.data.erro);
  return r.data;
}

/** Uma aba do navegador: conecta, autentica e guarda a última view. */
class Aba {
  view: RoomView | null = null;
  fechado: MotivoFechado | null = null;
  private ws: WebSocket;
  private seq = 0;
  private pending = new Map<number, (r: CommandResult) => void>();
  private waiters: (() => void)[] = [];

  constructor(
    code: string,
    private cred: Credenciais,
  ) {
    this.ws = new WebSocket(BASE.replace(/^http/, 'ws') + API.ws(code));
    this.ws.addEventListener('open', () => this.ws.send(JSON.stringify({ t: 'auth', cred: this.cred })));
    this.ws.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data)) as ServerMessage;
      if (msg.t === 'estado') this.view = msg.view;
      if (msg.t === 'fechado') this.fechado = msg.motivo;
      if (msg.t === 'resposta') this.pending.get(msg.id)?.(msg.result);
      this.wake();
    });
    this.ws.addEventListener('close', () => this.wake());
  }

  private wake() {
    const w = this.waiters;
    this.waiters = [];
    w.forEach((f) => f());
  }

  async until(pred: (a: Aba) => boolean, what: string, timeoutMs = 10_000): Promise<boolean> {
    const end = Date.now() + timeoutMs;
    while (!pred(this)) {
      const left = end - Date.now();
      if (left <= 0) {
        check(false, `${what} (esperou ${timeoutMs} ms; fase ${this.view?.fase})`);
        return false;
      }
      await new Promise<void>((res) => {
        const t = setTimeout(res, Math.min(left, 500));
        this.waiters.push(() => {
          clearTimeout(t);
          res();
        });
      });
    }
    return true;
  }

  cmd(cmd: Command): Promise<CommandResult> {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ t: 'cmd', id, cmd }));
    return new Promise((res) => this.pending.set(id, res));
  }

  close() {
    this.ws.close();
  }

  member(id: string) {
    return this.view?.membros.find((m) => m.id === id);
  }
}

async function main() {
  console.log(`Servidor: ${BASE}`);

  console.log('\nCriar sala e convite');
  const a = await criar('Ana');
  check(/^[A-Z2-9]{6}$/.test(a.code), `sala criada com código ${a.code}`);
  const st = await get<StatusResposta>(API.sala(a.code));
  check(st.data.existe && st.data.fase === 'espera', 'status: existe, na espera');
  const bia = await entrar(a.code.toLowerCase(), 'Bia');
  check(bia.papel === 'jogador' && bia.code === a.code, 'Bia entra pelo código (minúsculo) como jogadora');
  check((await get<StatusResposta>(API.sala('ZZZZZZ'))).data.existe === false, 'código sem sala: não existe');
  check((await get(API.sala('x'))).status === 404, 'código inválido: 404');

  console.log('\nConexão e reconexão');
  const ana = new Aba(a.code, a.cred);
  const biaAba = new Aba(a.code, bia.cred);
  await ana.until((x) => !!x.member(bia.cred.playerId)?.online && !!x.member(a.cred.playerId)?.online, 'Ana vê as duas conectadas');
  check(ana.view?.voce?.host === true, 'Ana é host');
  biaAba.close();
  await ana.until((x) => x.member(bia.cred.playerId)?.online === false, 'Bia fecha a aba: aparece desconectada');
  const volta = await entrar(a.code, 'Outro nome', bia.cred);
  check(volta.voltou && volta.cred.playerId === bia.cred.playerId, 'Bia volta com as credenciais guardadas, mesma vaga');
  const biaAba2 = new Aba(a.code, bia.cred);
  await ana.until((x) => x.member(bia.cred.playerId)?.online === true, 'Bia conectada de novo');
  const biaAba3 = new Aba(a.code, bia.cred);
  await biaAba2.until((x) => x.fechado === 'outra-aba', 'aba antiga fecha quando abre outra');
  await biaAba3.until((x) => !!x.view, 'aba nova recebe a sala');
  check(ana.member(bia.cred.playerId)?.online === true, 'trocar de aba não desconecta');
  const intruso = new Aba(a.code, { playerId: a.cred.playerId, token: 'chute' });
  await intruso.until((x) => x.fechado === 'credenciais', 'token errado: conexão recusada');

  console.log('\nComeça a partida; quem chega depois assiste');
  check((await biaAba3.cmd({ t: 'iniciar' })).ok === false, 'só o host começa');
  check((await ana.cmd({ t: 'iniciar' })).ok, 'host começa');
  check((await ana.cmd({ t: 'avancar' })).ok, 'host adianta a formação');
  await ana.until((x) => x.view?.fase === 'leilao', 'leilão começou');
  const zeca = await entrar(a.code, 'Zeca');
  check(zeca.papel === 'espectador', 'Zeca entra depois: espectador');
  const zecaAba = new Aba(a.code, zeca.cred);
  await zecaAba.until((x) => !!x.view?.leilao, 'Zeca vê o leilão');
  const lote = zecaAba.view!.leilao!.lotIndex;
  check((await zecaAba.cmd({ t: 'lance', valor: 1, lote })).ok === false, 'espectador não dá lance');
  check(!JSON.stringify(zecaAba.view).includes(a.cred.token), 'view não tem tokens');

  console.log('\nOutra sala, criada depois, anda no seu tempo');
  const b = await criar('Beto');
  check(b.code !== a.code, `segunda sala ${b.code}`);
  const beto = new Aba(b.code, b.cred);
  await beto.until((x) => x.view?.fase === 'espera', 'sala B na espera enquanto A está no leilão');
  const cruzada = new Aba(b.code, a.cred);
  await cruzada.until((x) => x.fechado === 'credenciais', 'credencial da sala A não entra na B');
  const caio = await entrar(b.code, 'Caio');
  const caioAba = new Aba(b.code, caio.cred);
  await caioAba.until((x) => !!x.view, 'Caio na sala B');
  check((await beto.cmd({ t: 'expulsar', id: caio.cred.playerId })).ok, 'host tira Caio');
  await caioAba.until((x) => x.fechado === 'expulso', 'Caio recebe "expulso"');

  console.log('\nLeilão até o fim, campeonato ao vivo');
  await ana.until((x) => x.view?.fase === 'cartas', 'leilão termina sozinho e vai para as cartas (Bia e Ana sem dar lance)', 120_000);
  check((await ana.cmd({ t: 'escolherCarta', indice: 0 })).ok, 'Ana pega uma carta');
  await ana.until((x) => !!x.view?.cartas?.eu?.carta, 'Ana vê a própria carta');
  await zecaAba.until((x) => !!x.view?.cartas && x.view.cartas.eu === null, 'espectador não vê carta de ninguém');
  await ana.until((x) => x.view?.fase === 'campeonato', 'as cartas terminam sozinhas e começa o campeonato', 120_000);
  check((await ana.cmd({ t: 'avancar' })).ok, 'host começa a primeira rodada');
  await zecaAba.until((x) => (x.view?.aoVivo?.matches[0]?.eventos.length ?? 0) > 3, 'espectador assiste a luta ao vivo');
  check((await biaAba3.cmd({ t: 'postura', postura: 'agressiva' })).ok, 'Bia troca a postura no meio da luta');
  await ana.until((x) => (x.view?.campeonato?.records.length ?? 0) >= 2, 'a rodada fecha na tabela', 30_000);

  for (const x of [ana, biaAba3, zecaAba, beto, caioAba, intruso, cruzada]) x.close();
  console.log(failures ? `\n${failures} verificação(ões) falharam.` : '\nTudo certo.');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
