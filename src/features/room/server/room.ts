// Uma sala online: estado de dados simples (vai para o armazenamento do servidor como JSON) e
// funções que recebem o "agora" de fora. Não sabe nada de rede: quem cuida das conexões chama
// join/connect/disconnect/command/tick e manda `viewFor` para cada navegador.

import { autoPlace, chooseSwap, createAuction, passLot, placeBid, placeReserve, reservaDe, setFormation, tick as auctionTick, type AuctionState } from '../../../legacy/engine/auction';
import { createBattle, type BattleEvent, type LiveBattle, type Stance, type TeamInput } from '../../../legacy/engine/battle';
import { botDecide, botFormation, botValuation, BOT_NAMES } from '../../../legacy/engine/bots';
import {
  CARTAS_TEMPOS,
  CARTAS_TEMPOS_RAPIDOS,
  cartasAcabaram,
  cartasView,
  comecarRodadas,
  createCartas,
  escolherCarta,
  guardarCarta,
  jogarCarta,
  passarVez,
  segurarCarta,
  tickCartas,
  type CartasState,
} from '../../../legacy/engine/cartas';
import { POOL, type Character } from '../../../core/characters';
import type { Expressao } from '../../../shared/protocol';
import { matchSeed, recordOf, type Fixture, type MatchRecord } from '../../../legacy/engine/championship';
import { FORMATIONS, formationOf, formationsFor, lineupFrom, LIVRE } from '../../../legacy/engine/formations';
import { hashSeed, mulberry32, shuffle } from '../../../core/rng';
import { applyKnockout, applyRound, createChamp, leagueOver, nextFixtures, startKnockout, todosOsJogos, type Champ, type Serie } from '../../../legacy/game';
import {
  DEFAULT_ROOM_CONFIG,
  LIMITES,
  type AuctionView,
  type Command,
  type CommandResult,
  type Credenciais,
  type Fase,
  type MemberView,
  type Papel,
  type Perfil,
  type RoomConfig,
  type RoomView,
} from '../../../shared/protocol';
import {
  createTftOnlineState,
  runTftOnlineCommand,
  releaseTftTutorialIfReady,
  stepTftOnline,
  tftNextWakeAt,
  tftViewFor,
  type TftOnlineState,
} from '../../tft/online/onlineRoom';

/** Tempos da sala; os testes encurtam. */
export interface Tempos {
  /** Passo do relógio do leilão (bots decidem a cada passo). */
  tickMs: number;
  formacaoMs: number;
  /** Pausa entre as rodadas do campeonato. */
  pausaRodadaMs: number;
  /** Host fora do ar por mais que isso passa o posto para o próximo jogador conectado. */
  hostAusenteMs: number;
  /** Jogador fora do ar por mais que isso no leilão tem os lances feitos por um bot. */
  pilotoMs: number;
  /** Sala sem ninguém conectado por mais que isso pode ser apagada. */
  expiraMs: number;
}

export const TEMPOS: Tempos = {
  tickMs: 200,
  formacaoMs: 60_000,
  pausaRodadaMs: 12_000,
  hostAusenteMs: 30_000,
  pilotoMs: 5_000,
  expiraMs: 2 * 60 * 60_000,
};

interface Member {
  id: string;
  /** Segredo do navegador para voltar à vaga. Nunca sai numa view. */
  token: string;
  nome: string;
  avatar: string;
  papel: Papel;
  bot: boolean;
  online: boolean;
  /** Desde quando está no estado atual de `online`. */
  desde: number;
  ordem: number;
  pronto: boolean;
  formacao: string | null;
  postura: Stance;
}

interface PosturaTroca {
  /** Vale antes de gerar a rodada de número `apos + 1` da luta. */
  apos: number;
  lado: 0 | 1;
  postura: Stance;
}

interface LiveMatchState {
  fixture: Fixture;
  times: [TeamInput, TeamInput];
  seed: number;
  trocas: PosturaTroca[];
  eventos: BattleEvent[];
  shown: number;
  /** Rodadas da luta já geradas. */
  rodadas: number;
  /** A luta acabou (pode ainda ter eventos para mostrar). */
  done: boolean;
}

interface LiveState {
  kind: 'liga' | 'mata';
  rodada: number;
  matches: LiveMatchState[];
  proximoPasso: number;
}

export interface RoomState {
  code: string;
  seed: number;
  criadaEm: number;
  /** Até onde o relógio da sala já andou. */
  relogio: number;
  passos: number;
  fase: Fase;
  versao: number;
  config: RoomConfig;
  members: Member[];
  hostId: string;
  proximaOrdem: number;
  prazo: number | null;
  auction: AuctionState | null;
  botLimits: { lot: number; values: Record<string, number> };
  cartas: CartasState | null;
  champ: Champ | null;
  live: LiveState | null;
  tft?: TftOnlineState | null;
}

export interface JoinResult {
  cred: Credenciais;
  papel: Papel;
  /** Voltou para uma vaga que já era dele. */
  voltou: boolean;
}

const fail = (erro: string): CommandResult => ({ ok: false, erro });
const OK: CommandResult = { ok: true };

function clampInt(n: number, [min, max]: readonly [number, number]) {
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanPerfil(p: Perfil): Perfil | string {
  const nome = String(p.nome ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!nome) return 'Escolha um nome para aparecer na sala.';
  if (nome.length > LIMITES.nome) return `O nome pode ter até ${LIMITES.nome} letras.`;
  const avatar = String(p.avatar ?? '');
  if (avatar.length > LIMITES.avatar) return 'A foto é grande demais.';
  return { nome, avatar };
}

export class Room {
  /** Lutas ao vivo em memória; se o servidor reiniciar, são refeitas a partir do estado. */
  private battles = new Map<string, LiveBattle>();

  constructor(
    public s: RoomState,
    private tempos: Tempos = TEMPOS,
    private newId: () => string = () => crypto.randomUUID(),
    /** Personagens que podem entrar no próximo leilão (o servidor soma os aprovados). */
    private pool: () => Character[] = () => POOL,
  ) {}

  static create(
    opts: {
      code: string;
      seed: number;
      now: number;
      host: Perfil;
      config?: Partial<RoomConfig>;
      tempos?: Partial<Tempos>;
    },
    newId?: () => string,
    pool?: () => Character[],
  ): { room: Room; cred: Credenciais } {
    const perfil = cleanPerfil(opts.host);
    if (typeof perfil === 'string') throw new Error(perfil);
    const room = new Room(
      {
        code: opts.code,
        seed: opts.seed,
        criadaEm: opts.now,
        relogio: opts.now,
        passos: 0,
        fase: 'espera',
        versao: 0,
        config: { ...DEFAULT_ROOM_CONFIG },
        members: [],
        hostId: '',
        proximaOrdem: 0,
        prazo: null,
        auction: null,
        botLimits: { lot: -1, values: {} },
        cartas: null,
        champ: null,
        live: null,
      },
      { ...TEMPOS, ...opts.tempos },
      newId,
      pool,
    );
    const host = room.addMember(perfil, 'jogador', opts.now);
    room.s.hostId = host.id;
    if (opts.config) {
      const r = room.applyConfig(opts.config);
      if (!r.ok) throw new Error(r.erro);
    }
    return { room, cred: { playerId: host.id, token: host.token } };
  }

  /** Volta de um estado salvo (o servidor pode ter sido reiniciado no meio da sala). */
  static restore(s: RoomState, tempos?: Partial<Tempos>, newId?: () => string, pool?: () => Character[]): Room {
    return new Room(structuredClone(s), { ...TEMPOS, ...tempos }, newId, pool);
  }

  toJSON(): RoomState {
    return this.s;
  }

  get code() {
    return this.s.code;
  }

  // ---------- Entrar, sair, conexão ----------

  /**
   * Entra na sala. Com credenciais válidas, volta para a mesma vaga (fechou a aba, caiu a rede).
   * Sem elas: na espera, pega uma vaga de jogador (no lugar de um bot, se a sala estiver cheia de bots);
   * depois de começar, ou com a sala cheia de pessoas, entra para assistir.
   */
  join(cred: Credenciais | null, perfil: Perfil, now: number): JoinResult | { erro: string } {
    this.tick(now);
    const known = cred && this.s.members.find((m) => m.id === cred.playerId && m.token === cred.token && !m.bot);
    if (known) {
      this.setOnline(known, true, now);
      return {
        cred: { playerId: known.id, token: known.token },
        papel: known.papel,
        voltou: true,
      };
    }
    const clean = cleanPerfil(perfil);
    if (typeof clean === 'string') return { erro: clean };
    const papel: Papel = this.s.fase === 'espera' && this.humanPlayers().length < LIMITES.maxParticipantes ? 'jogador' : 'espectador';
    const m = this.addMember(clean, papel, now);
    if (papel === 'jogador') this.fitBots();
    this.bump();
    return { cred: { playerId: m.id, token: m.token }, papel, voltou: false };
  }

  /** Uma conexão (aba) do jogador abriu. */
  connect(id: string, now: number) {
    this.tick(now);
    const m = this.member(id);
    if (m && !m.bot) this.setOnline(m, true, now);
  }

  /** A última conexão do jogador fechou. */
  disconnect(id: string, now: number) {
    this.tick(now);
    const m = this.member(id);
    if (!m || m.bot) return;
    this.setOnline(m, false, now);
    // Tutorial do Liar's Bar esperando só quem acabou de cair: libera o resto.
    if (this.s.fase === 'tft' && this.s.tft) releaseTftTutorialIfReady(this.s.tft, now, this.onlineIds());
    // Quem ficou não precisa esperar o prazo se todos os que estão conectados já confirmaram.
    this.advanceIfReady(now);
  }

  /** Confere as credenciais guardadas no navegador. */
  authenticate(cred: Credenciais): boolean {
    return this.s.members.some((m) => m.id === cred.playerId && m.token === cred.token && !m.bot);
  }

  private setOnline(m: Member, online: boolean, now: number) {
    if (m.online === online) return;
    m.online = online;
    m.desde = now;
    this.bump();
  }

  private addMember(p: Perfil, papel: Papel, now: number): Member {
    const m: Member = {
      id: this.newId(),
      token: this.newId(),
      nome: this.uniqueName(p.nome),
      avatar: p.avatar,
      papel,
      bot: false,
      online: true,
      desde: now,
      ordem: this.s.proximaOrdem++,
      pronto: false,
      formacao: null,
      postura: 'equilibrada',
    };
    this.s.members.push(m);
    return m;
  }

  private uniqueName(nome: string): string {
    const taken = new Set(this.s.members.map((m) => m.nome.toLowerCase()));
    if (!taken.has(nome.toLowerCase())) return nome;
    for (let i = 2; ; i++) if (!taken.has(`${nome} ${i}`.toLowerCase())) return `${nome} ${i}`;
  }

  private member(id: string) {
    return this.s.members.find((m) => m.id === id);
  }

  private humanPlayers() {
    return this.s.members.filter((m) => !m.bot && m.papel === 'jogador');
  }

  /** Ids das pessoas conectadas agora (bots não entram). */
  private onlineIds(): Set<string> {
    return new Set(this.s.members.filter((x) => !x.bot && x.online).map((x) => x.id));
  }

  private players() {
    return this.s.members.filter((m) => m.papel === 'jogador').sort((a, b) => a.ordem - b.ordem);
  }

  /** Na espera, pessoas + bots nunca passam do máximo: quem entra ocupa o lugar de um bot. */
  private fitBots() {
    const max = LIMITES.maxParticipantes - this.humanPlayers().length;
    if (this.s.config.bots > max) this.s.config.bots = Math.max(0, max);
  }

  // ---------- Relógio ----------

  /** Próximo momento em que a sala precisa andar sozinha (para o alarme do servidor). */
  nextWakeAt(): number | null {
    const s = this.s;
    const times: number[] = [];
    if (s.fase === 'leilao' || s.fase === 'cartas') times.push(s.relogio + this.tempos.tickMs);
    if (s.fase === 'tft' && s.tft) {
      const tw = tftNextWakeAt(s.tft);
      if (tw !== null) times.push(tw);
    }
    if (s.live) times.push(s.live.proximoPasso);
    if (s.prazo !== null) times.push(s.prazo);
    const host = this.member(s.hostId);
    const hostAt = host && !host.online ? host.desde + this.tempos.hostAusenteMs : 0;
    // Depois do prazo do host, só vale acordar de novo se houver alguém para assumir (checado a cada passo).
    if (hostAt > s.relogio) times.push(hostAt);
    return times.length ? Math.max(s.relogio, Math.min(...times)) : null;
  }

  /** Anda o relógio da sala até `now`, passo a passo (o resultado não depende de quantas vezes é chamado). */
  tick(now: number) {
    for (let guard = 0; this.s.relogio < now && guard < 200_000; guard++) {
      const wake = this.nextWakeAt();
      const t = wake === null ? now : Math.min(now, Math.max(wake, this.s.relogio + 1));
      this.s.relogio = t;
      this.step(t);
    }
  }

  private step(t: number) {
    this.checkHost(t);
    switch (this.s.fase) {
      case 'formacao':
        if (this.s.prazo !== null && t >= this.s.prazo) this.startAuction(t);
        break;
      case 'leilao':
        this.stepAuction(t);
        break;
      case 'cartas':
        this.stepCartas(t);
        break;
      case 'campeonato':
        this.stepChampionship(t);
        break;
      case 'tft':
        if (this.s.tft && stepTftOnline(this.s.tft, t, this.pool())) this.bump();
        break;
    }
  }

  private checkHost(t: number) {
    const host = this.member(this.s.hostId);
    if (host && (host.online || t < host.desde + this.tempos.hostAusenteMs)) return;
    const next = this.humanPlayers()
      .filter((m) => m.online)
      .sort((a, b) => a.ordem - b.ordem)[0];
    if (next && next.id !== this.s.hostId) {
      this.s.hostId = next.id;
      this.bump();
    }
  }

  /** Expirou: ninguém conectado há muito tempo. Quem cuida do servidor pode apagar a sala. */
  expired(now: number): boolean {
    const at = this.expiresAt();
    return at !== null && now >= at;
  }

  /** Quando a sala expira se ninguém voltar (null enquanto houver alguém conectado). */
  expiresAt(): number | null {
    const humans = this.s.members.filter((m) => !m.bot);
    if (humans.some((m) => m.online)) return null;
    return Math.max(this.s.criadaEm, ...humans.map((m) => m.desde)) + this.tempos.expiraMs;
  }

  /** A pessoa tem uma vaga (jogador ou espectador) nesta sala. */
  has(id: string): boolean {
    return this.s.members.some((m) => m.id === id && !m.bot);
  }

  /** Como está a carinha de alguém no Liar's Bar, para avisar os outros. */
  expressaoDe(id: string): Expressao | null {
    const p = this.s.tft?.draft?.players.find((x) => x.id === id);
    return p ? { id, look: p.look, moveY: p.moveY, eyeX: p.eyeX, eyeY: p.eyeY, careta: p.careta } : null;
  }

  private bump() {
    this.s.versao++;
  }

  private rng() {
    return mulberry32((this.s.seed ^ Math.imul(++this.s.passos, 0x9e3779b1)) >>> 0);
  }

  // ---------- Comandos ----------

  command(id: string, cmd: Command, now: number): CommandResult {
    this.tick(now);
    const m = this.member(id);
    if (!m || m.bot) return fail('Você não está nesta sala.');
    const r = this.run(m, cmd, now);
    // A carinha do bar muda várias vezes por segundo: vai numa mensagem própria (expressaoDe), sem reenviar a sala.
    if (r.ok && cmd.t !== 'tftExpressao') this.bump();
    return r;
  }

  private run(m: Member, cmd: Command, now: number): CommandResult {
    const s = this.s;
    const isHost = m.id === s.hostId;
    const jogador = m.papel === 'jogador';
    switch (cmd.t) {
      case 'config':
        if (!isHost) return fail('Só quem criou a sala muda as regras.');
        if (s.fase !== 'espera') return fail('A partida já começou.');
        return this.applyConfig(cmd);
      case 'expulsar': {
        if (!isHost) return fail('Só o host pode tirar alguém da sala.');
        if (s.fase !== 'espera') return fail('Depois de começar não dá para tirar ninguém.');
        if (cmd.id === m.id) return fail('Você não pode tirar a si mesmo.');
        const alvo = this.member(cmd.id);
        if (!alvo || alvo.bot) return fail('Essa pessoa não está na sala.');
        s.members = s.members.filter((x) => x.id !== alvo.id);
        return OK;
      }
      case 'passarHost': {
        if (!isHost) return fail('Só o host pode passar o posto.');
        const alvo = this.member(cmd.id);
        if (!alvo || alvo.bot || alvo.papel !== 'jogador') return fail('Escolha um jogador da sala.');
        s.hostId = alvo.id;
        return OK;
      }
      case 'iniciar':
        if (!isHost) return fail('Só o host começa a partida.');
        if (s.fase !== 'espera') return fail('A partida já começou.');
        return this.startFormation(now);
      case 'iniciarTft':
        if (!isHost) return fail('Só o host começa a partida.');
        if (s.fase !== 'espera') return fail('A partida já começou.');
        return this.startTftMatch(now);
      case 'encerrarSala':
        if (!isHost) return fail('Só o host pode fechar a sala.');
        s.fase = 'fim';
        return OK;
      case 'tftDadoAposta':
      case 'tftDadoMentiroso':
      case 'tftAbrirTutorial':
      case 'tftTutorialPronto':
      case 'tftForcarFecharTutorial':
      case 'tftAvancarCartaIntro':
      case 'tftExpressao':
      case 'tftPularLeilao':
      case 'tftComprar':
      case 'tftReroll':
      case 'tftComprarXp':
      case 'tftTravarLoja':
      case 'tftMoverPeca':
      case 'tftColocarBanco':
      case 'tftRecolherPeca':
      case 'tftMoverBanco':
      case 'tftOrdenarBanco':
      case 'tftVender':
      case 'tftEquiparItem':
      case 'tftCombinarItens':
      case 'tftEscolherPoder':
      case 'tftPronto':
      case 'tftContextoChute':
      case 'tftContextoPular':
      case 'tftLavaMove':
      case 'tftLavaPular':
        if (s.fase !== 'tft' || !s.tft) return fail('A partida TFT não está ativa.');
        return runTftOnlineCommand(s.tft, m.id, isHost, cmd, now, this.pool(), this.onlineIds());
      case 'vaga':
        if (s.fase !== 'espera') return fail('A partida já começou: dá para assistir.');
        if (jogador) return fail('Você já está jogando.');
        if (this.humanPlayers().length >= LIMITES.maxParticipantes) return fail('A sala está cheia.');
        m.papel = 'jogador';
        this.fitBots();
        return OK;
      case 'assistir':
        if (s.fase !== 'espera') return fail('Depois de começar não dá para trocar.');
        if (isHost) return fail('Passe o posto de host antes de só assistir.');
        m.papel = 'espectador';
        return OK;
      case 'sair':
        if (s.fase === 'espera' || m.papel === 'espectador') {
          s.members = s.members.filter((x) => x.id !== m.id);
          if (isHost) {
            const next = this.humanPlayers().sort((a, b) => a.ordem - b.ordem)[0];
            s.hostId = next?.id ?? '';
          }
        } else this.setOnline(m, false, now);
        return OK;
      case 'formacao':
        if (!jogador) return fail('Quem assiste não escolhe formação.');
        return this.chooseFormation(m, cmd.id);
      case 'postura':
        if (!jogador) return fail('Quem assiste não escolhe postura.');
        if (!['agressiva', 'equilibrada', 'defensiva'].includes(cmd.postura)) return fail('Postura desconhecida.');
        this.setStance(m, cmd.postura);
        return OK;
      case 'pronto':
        if (!jogador) return fail('Quem assiste não precisa ficar pronto.');
        if (s.fase !== 'formacao') return fail('Agora não há o que confirmar.');
        m.pronto = !!cmd.pronto;
        this.advanceIfReady(now);
        return OK;
      case 'avancar':
        if (!isHost) return fail('Só o host adianta a partida.');
        if (s.fase === 'formacao') return this.startAuction(now);
        if (s.fase === 'cartas' && s.cartas?.etapa === 'escolha') {
          this.setCartas(comecarRodadas(s.cartas, now));
          return OK;
        }
        if (s.fase === 'campeonato' && !s.live) {
          s.prazo = now;
          this.stepChampionship(now);
          return OK;
        }
        return fail('Agora não dá para adiantar.');
      case 'lance':
      case 'passar': {
        if (!jogador) return fail('Quem assiste não dá lance.');
        if (s.fase !== 'leilao' || !s.auction) return fail('O leilão não está rolando.');
        const r = cmd.t === 'lance' ? placeBid(s.auction, m.id, Number(cmd.valor), now, Number(cmd.lote)) : passLot(s.auction, m.id, now, Number(cmd.lote));
        if (!r.ok) return fail(r.erro);
        s.auction = r.state;
        return OK;
      }
      case 'trocar': {
        if (!jogador) return fail('Quem assiste não troca lutadores.');
        if (s.fase !== 'leilao' || !s.auction) return fail('O leilão não está rolando.');
        const r = chooseSwap(s.auction, m.id, Number(cmd.slot), now);
        if (!r.ok) return fail(r.erro);
        s.auction = r.state;
        return OK;
      }
      case 'posicionar': {
        if (!jogador) return fail('Quem assiste não escolhe vaga.');
        if (s.fase !== 'leilao' || !s.auction) return fail('O leilão não está rolando.');
        const r = placeReserve(s.auction, m.id, Number(cmd.slot), now);
        if (!r.ok) return fail(r.erro);
        s.auction = r.state;
        this.bump();
        return OK;
      }
      case 'escolherCarta':
      case 'guardarCarta':
      case 'jogarCarta':
      case 'segurarCarta':
      case 'passarVez': {
        if (!jogador) return fail('Quem assiste não joga cartas.');
        if (s.fase !== 'cartas' || !s.cartas) return fail('Não é hora de cartas.');
        const r =
          cmd.t === 'escolherCarta'
            ? escolherCarta(s.cartas, m.id, Number(cmd.indice))
            : cmd.t === 'guardarCarta'
              ? guardarCarta(s.cartas, m.id, now)
              : cmd.t === 'jogarCarta'
                ? jogarCarta(s.cartas, m.id, cmd.jogada ?? {}, now)
                : cmd.t === 'segurarCarta'
                  ? segurarCarta(s.cartas, m.id, now)
                  : passarVez(s.cartas, m.id, now);
        if (!r.ok) return fail(r.erro);
        this.setCartas(r.state);
        return OK;
      }
      default:
        return fail('Comando desconhecido.');
    }
  }

  private applyConfig(c: Partial<RoomConfig>): CommandResult {
    const cfg = { ...this.s.config };
    if (c.modo !== undefined) {
      if (c.modo !== 'formacao' && c.modo !== 'livre') return fail('Modo desconhecido.');
      cfg.modo = c.modo;
    }
    if (c.teamSize !== undefined) {
      if (c.teamSize !== 3 && c.teamSize !== 5) return fail('O time tem 3 ou 5 lutadores.');
      cfg.teamSize = c.teamSize;
    }
    if (c.lotMs !== undefined) cfg.lotMs = clampInt(Number(c.lotMs), LIMITES.lotMs);
    if (c.batalhaMs !== undefined) cfg.batalhaMs = clampInt(Number(c.batalhaMs), LIMITES.batalhaMs);
    if (c.bots !== undefined) {
      const max = LIMITES.maxParticipantes - this.humanPlayers().length;
      cfg.bots = clampInt(Number(c.bots), [0, Math.max(0, max)]);
    }
    if (c.tftPrepSec !== undefined) cfg.tftPrepSec = clampInt(Number(c.tftPrepSec), LIMITES.tftPrepSec);
    if (c.tftStartHp !== undefined) cfg.tftStartHp = clampInt(Number(c.tftStartHp), LIMITES.tftStartHp);
    if (c.tftSkipAuction !== undefined) cfg.tftSkipAuction = Boolean(c.tftSkipAuction);
    this.s.config = cfg;
    return OK;
  }

  // ---------- Fases ----------

  private startTftMatch(now: number): CommandResult {
    const s = this.s;
    const humans = this.humanPlayers().sort((a, b) => a.ordem - b.ordem);
    const total = humans.length + s.config.bots;
    if (total < LIMITES.minParticipantes) {
      return fail(`A sala precisa de pelo menos ${LIMITES.minParticipantes} participantes (pessoas e bots).`);
    }
    s.members = s.members.filter((m) => !m.bot);
    for (let i = 0; i < s.config.bots; i++) {
      s.members.push({
        id: `bot${i}`,
        token: '',
        nome: BOT_NAMES[i % BOT_NAMES.length],
        avatar: '',
        papel: 'jogador',
        bot: true,
        online: true,
        desde: now,
        ordem: s.proximaOrdem++,
        pronto: true,
        formacao: null,
        postura: 'equilibrada',
      });
    }
    const entrants = this.players().map((p) => ({ id: p.id, nome: p.nome, bot: p.bot }));
    s.tft = createTftOnlineState({
      entrants,
      pool: this.pool(),
      seed: ((s.seed ^ Math.imul(now & 0x7fffffff, 2654435761)) >>> 0) || 1,
      now,
      lotMs: s.config.lotMs,
      prepSec: s.config.tftPrepSec ?? 50,
      startHp: s.config.tftStartHp ?? 100,
      skipAuction: Boolean(s.config.tftSkipAuction),
    });
    s.fase = 'tft';
    s.prazo = null;
    return OK;
  }

  private startFormation(now: number): CommandResult {
    const s = this.s;
    const humans = this.humanPlayers();
    const total = humans.length + s.config.bots;
    if (total < LIMITES.minParticipantes) return fail(`A sala precisa de pelo menos ${LIMITES.minParticipantes} participantes (pessoas e bots).`);
    const rng = this.rng();
    const livre = s.config.modo === 'livre';
    const first = livre ? LIVRE : formationsFor(s.config.teamSize)[0].id;
    for (const h of humans) {
      h.formacao = first;
      h.pronto = false;
    }
    s.members = s.members.filter((m) => !m.bot);
    for (let i = 0; i < s.config.bots; i++) {
      s.members.push({
        id: `bot${i}`,
        token: '',
        nome: BOT_NAMES[i % BOT_NAMES.length],
        avatar: '',
        papel: 'jogador',
        bot: true,
        online: true,
        desde: now,
        ordem: s.proximaOrdem++,
        pronto: true,
        formacao: livre ? LIVRE : botFormation(s.config.teamSize, rng),
        postura: 'equilibrada',
      });
    }
    // Sem formação não há o que escolher antes: vai direto ao leilão.
    if (livre) return this.startAuction(now);
    s.fase = 'formacao';
    s.prazo = now + this.tempos.formacaoMs;
    return OK;
  }

  private chooseFormation(m: Member, id: string): CommandResult {
    const s = this.s;
    if (s.config.modo === 'livre') return fail('Neste modo não há formação.');
    const f = FORMATIONS.find((x) => x.id === id);
    if (!f || f.size !== s.config.teamSize) return fail('Essa formação não serve para este tamanho de time.');
    if (s.fase === 'leilao') {
      if (!s.auction) return fail('O leilão não está rolando.');
      const r = setFormation(s.auction, m.id, id);
      if (!r.ok) return fail(r.erro);
      s.auction = r.state;
    } else if (s.fase === 'campeonato') {
      if (s.live) return fail('Espere a rodada acabar para mudar a formação.');
    } else if (s.fase !== 'formacao') return fail('Agora não dá para mudar a formação.');
    m.formacao = id;
    return OK;
  }

  private advanceIfReady(now: number) {
    const online = this.humanPlayers().filter((m) => m.online);
    if (!online.length || !online.every((m) => m.pronto)) return;
    if (this.s.fase === 'formacao') this.startAuction(now);
  }

  private startAuction(now: number): CommandResult {
    const s = this.s;
    const people = this.players().map((m) => ({
      id: m.id,
      nome: m.nome,
      bot: m.bot,
      formacao: m.formacao ?? formationsFor(s.config.teamSize)[0].id,
    }));
    s.auction = createAuction(s.config.teamSize, people, this.pool(), hashSeed(`${s.seed}:leilao`), now, {
      modo: s.config.modo,
      lotMs: s.config.lotMs,
      gapMs: s.config.lotMs < 5000 ? 900 : 2200,
      swapMs: s.config.lotMs < 5000 ? 8000 : 12_000,
    });
    s.botLimits = { lot: -1, values: {} };
    s.fase = 'leilao';
    s.prazo = null;
    for (const m of s.members) m.pronto = m.bot;
    this.bump();
    return OK;
  }

  /** Bots e jogadores que caíram há algum tempo dão lances no automático. */
  private autopilots(t: number) {
    return this.players().filter((m) => m.bot || (!m.online && t - m.desde >= this.tempos.pilotoMs));
  }

  private stepAuction(t: number) {
    const s = this.s;
    if (!s.auction) return;
    let a = auctionTick(s.auction, t);
    if (a.status === 'rodando') {
      // Quem caiu da partida não escolhe vaga: a reserva dele é encaixada no automático.
      for (const m of this.autopilots(t)) if (a.players.some((p) => p.id === m.id && reservaDe(p))) a = autoPlace(a, m.id, t);
      const rng = this.rng();
      if (s.botLimits.lot !== a.lotIndex) {
        s.botLimits = {
          lot: a.lotIndex,
          values: Object.fromEntries(a.players.map((p) => [p.id, botValuation(a, p.id, rng)])),
        };
      }
      for (const p of shuffle(rng, this.autopilots(t))) {
        const move = botDecide(a, p.id, s.botLimits.values[p.id] ?? 0, rng, t);
        if (move === null) continue;
        const r = move === 'passar' ? passLot(a, p.id, t) : placeBid(a, p.id, move, t);
        if (r.ok) {
          a = r.state;
          if (move !== 'passar') break;
        }
      }
    }
    if (a !== s.auction) {
      s.auction = a;
      this.bump();
    }
    if (a.status === 'encerrado') {
      for (const p of a.players) {
        const m = this.member(p.id);
        if (m) m.formacao = p.formacao;
      }
      // Antes do campeonato vem a rodada das cartas de poder.
      this.startCartas(t);
    }
  }

  private startCartas(now: number) {
    const s = this.s;
    s.fase = 'cartas';
    s.prazo = null;
    this.setCartas(createCartas(s.auction!, now, s.config.lotMs < 5000 ? CARTAS_TEMPOS_RAPIDOS : CARTAS_TEMPOS));
  }

  /** As cartas mexem nos times do leilão, que é de onde saem as escalações do campeonato. */
  private setCartas(c: CartasState) {
    const s = this.s;
    s.cartas = c;
    s.auction = { ...s.auction!, players: c.players };
    this.bump();
  }

  private stepCartas(t: number) {
    const s = this.s;
    if (!s.cartas) return;
    const c = tickCartas(s.cartas, t, this.autopilots(t).map((m) => m.id));
    if (c !== s.cartas) this.setCartas(c);
    // Depois da última vez, um tempo para todos verem como ficaram os times.
    if (cartasAcabaram(c, t - c.config.fimMs)) this.startChampionship(t);
  }

  private startChampionship(now: number): CommandResult {
    const s = this.s;
    if (!s.auction) return fail('O leilão ainda não acabou.');
    const entrants = this.players().map((m) => ({ id: m.id, nome: m.nome }));
    s.champ = { ...createChamp(entrants), salt: `sala-${s.code}-${s.seed}` };
    s.fase = 'campeonato';
    s.prazo = now + this.tempos.pausaRodadaMs;
    this.bump();
    return OK;
  }

  private lineup(id: string): TeamInput {
    const m = this.member(id)!;
    const p = this.s.auction!.players.find((x) => x.id === id)!;
    const chars = p.time.map((o) => o.char);
    return lineupFrom(m.nome, chars, formationOf(m.formacao ?? p.formacao, chars), m.postura);
  }

  private stepChampionship(t: number) {
    const s = this.s;
    if (!s.champ) return;
    if (s.live) {
      while (s.live && t >= s.live.proximoPasso) this.stepLive(s.live.proximoPasso);
      return;
    }
    if (s.prazo === null || t < s.prazo) return;
    if (s.champ.campeao) {
      s.fase = 'fim';
      s.prazo = null;
      this.bump();
      return;
    }
    if (leagueOver(s.champ) && !s.champ.final && !s.champ.semis) {
      s.champ = startKnockout(s.champ);
      s.prazo = t + this.tempos.pausaRodadaMs;
      this.bump();
      return;
    }
    const next = nextFixtures(s.champ);
    if (!next) return;
    const rodada = next.kind === 'liga' ? s.champ.rodada : next.fixtures[0].rodada;
    this.battles.clear();
    s.live = {
      kind: next.kind,
      rodada,
      proximoPasso: t + s.config.batalhaMs,
      matches: next.fixtures.map((fixture) => ({
        fixture,
        times: [structuredClone(this.lineup(fixture.a)), structuredClone(this.lineup(fixture.b))],
        seed: matchSeed(s.champ!.salt, fixture.id),
        trocas: [],
        eventos: [],
        shown: 0,
        rodadas: 0,
        done: false,
      })),
    };
    s.prazo = null;
    this.bump();
  }

  private battle(m: LiveMatchState): LiveBattle {
    let b = this.battles.get(m.fixture.id);
    if (b) return b;
    // Refaz a luta do zero com as mesmas trocas de postura: mesma semente, mesmos eventos.
    b = createBattle(m.times[0], m.times[1], m.seed);
    for (let k = 0; ; k++) {
      for (const tr of m.trocas) if (tr.apos === k) b.stances[tr.lado] = tr.postura;
      if (k >= m.rodadas) break;
      b.step();
    }
    this.battles.set(m.fixture.id, b);
    return b;
  }

  private stepLive(t: number) {
    const s = this.s;
    const live = s.live!;
    // Tudo já mostrado no passo anterior (todos viram o fim de cada luta): fecha a rodada.
    if (live.matches.every((m) => m.done && m.shown >= m.eventos.length)) return this.commitLive(t);
    for (const m of live.matches) {
      if (m.done && m.shown >= m.eventos.length) continue;
      if (m.shown >= m.eventos.length) {
        const b = this.battle(m);
        m.eventos.push(...b.step());
        m.rodadas++;
        m.done = b.done;
      }
      m.shown = Math.min(m.eventos.length, m.shown + 1);
    }
    live.proximoPasso = t + s.config.batalhaMs;
    this.bump();
  }

  private commitLive(t: number) {
    const s = this.s;
    const live = s.live!;
    const records = live.matches.map((m) => {
      const b = this.battle(m);
      const times = m.times.map((tm, i) => ({
        ...tm,
        postura: b.stances[i],
      })) as [TeamInput, TeamInput];
      return recordOf(m.fixture.id, m.fixture.a, m.fixture.b, m.seed, times, b.result());
    });
    s.champ = live.kind === 'liga' ? applyRound(s.champ!, records) : applyKnockout(s.champ!, records);
    s.live = null;
    this.battles.clear();
    s.prazo = t + this.tempos.pausaRodadaMs;
    this.bump();
  }

  /** Troca a postura; nas lutas ao vivo, vale a partir da próxima rodada da luta. */
  private setStance(m: Member, postura: Stance) {
    m.postura = postura;
    for (const lm of this.s.live?.matches ?? []) {
      if (lm.done) continue;
      const lado = lm.fixture.a === m.id ? 0 : lm.fixture.b === m.id ? 1 : null;
      if (lado === null) continue;
      this.battle(lm).stances[lado] = postura;
      lm.trocas.push({ apos: lm.rodadas, lado, postura });
    }
  }

  // ---------- O que cada um vê ----------

  /** A luta já jogada, lance a lance (para o replay; a view não leva). */
  luta(fixtureId: string): MatchRecord['luta'] | null {
    const c = this.s.champ;
    if (!c) return null;
    return todosOsJogos(c).find((r) => r.fixtureId === fixtureId)?.luta ?? null;
  }

  viewFor(viewerId: string | null, now: number): RoomView {
    const s = this.s;
    const me = viewerId ? this.member(viewerId) : undefined;
    const membros: MemberView[] = s.members
      .slice()
      .sort((a, b) => a.ordem - b.ordem)
      .map((m) => ({
        id: m.id,
        nome: m.nome,
        avatar: m.avatar,
        papel: m.papel,
        bot: m.bot,
        online: m.online,
        host: m.id === s.hostId,
        pronto: m.pronto,
        formacao: m.formacao,
        piloto: (s.fase === 'leilao' || s.fase === 'cartas') && !m.bot && m.papel === 'jogador' && !m.online && now - m.desde >= this.tempos.pilotoMs,
      }));
    let leilao: AuctionView | null = null;
    if (s.auction) {
      const { pool: _pool, seed: _seed, lots, ...rest } = s.auction;
      leilao = {
        ...structuredClone(rest),
        lots: structuredClone(lots.slice(0, rest.lotIndex + 2)),
        totalLotes: lots.length,
      };
    }
    let campeonato: RoomView['campeonato'] = null;
    if (s.champ) {
      const { salt: _salt, records, semis, final, ...rest } = s.champ;
      const semLuta = (rs: MatchRecord[]) => rs.map(({ luta: _luta, ...r }) => structuredClone(r));
      const serie = (x: Serie): Serie => ({ a: x.a, b: x.b, records: semLuta(x.records) });
      campeonato = {
        ...structuredClone(rest),
        records: semLuta(records),
        semis: semis ? [serie(semis[0]), serie(semis[1])] : null,
        final: final && serie(final),
      };
    }
    return {
      code: s.code,
      versao: s.versao,
      agora: now,
      fase: s.fase,
      config: { ...s.config },
      voce: me
        ? {
            id: me.id,
            papel: me.papel,
            host: me.id === s.hostId,
            postura: me.postura,
          }
        : null,
      membros,
      prazo: s.prazo,
      leilao,
      cartas: s.cartas && s.fase === 'cartas' ? structuredClone(cartasView(s.cartas, me?.papel === 'jogador' ? me.id : null)) : null,
      campeonato,
      aoVivo: s.live
        ? {
            kind: s.live.kind,
            rodada: s.live.rodada,
            matches: s.live.matches.map((m) => ({
              fixture: m.fixture,
              times: structuredClone(m.times),
              inicial: structuredClone(this.battle(m).inicial),
              eventos: m.eventos.slice(0, m.shown),
              fim: m.done && m.shown >= m.eventos.length,
            })),
          }
        : null,
      tft: s.tft ? tftViewFor(s.tft, viewerId) : null,
    };
  }
}
