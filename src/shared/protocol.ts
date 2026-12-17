// Contrato entre o navegador e a sala no servidor. O servidor manda em tudo (relógio, saldo,
// lances, lutas); o navegador só manda comandos e mostra a última `RoomView` que recebeu.

import type { CaretaId } from '../features/tft/economy/liarsDraft';
import type { AuctionState, Modo } from '../legacy/engine/auction';
import type { CartasView, Opcao } from '../legacy/engine/cartas';
import type { BattleEvent, Fighter, Stance, TeamInput } from '../legacy/engine/battle';
import type { Fixture } from '../legacy/engine/championship';
import type { TeamSize } from '../legacy/engine/formations';
import type { Champ } from '../legacy/game';
import type { TftOnlineCommand, TftOnlineView } from '../features/tft/online/onlineRoom';

export type Fase = 'espera' | 'formacao' | 'leilao' | 'cartas' | 'campeonato' | 'tft' | 'fim';

/** Quem joga ocupa uma vaga no leilão e no campeonato; quem assiste só vê. */
export type Papel = 'jogador' | 'espectador';

export interface RoomConfig {
  /** Com formação ou sem (cada um monta o time que quiser). */
  modo: Modo;
  teamSize: TeamSize;
  /** Duração de cada lote. */
  lotMs: number;
  /** Bots que completam a sala. */
  bots: number;
  /** Intervalo entre os lances mostrados nas lutas ao vivo (igual para todos da sala). */
  batalhaMs: number;
  /** TFT: tempo de preparação entre lutas (segundos). */
  tftPrepSec?: number;
  /** TFT: vida inicial dos jogadores (60 ou 100 HP). */
  tftStartHp?: number;
  /** TFT: pular leilão inicial (partida relâmpago). */
  tftSkipAuction?: boolean;
}

export const LIMITES = {
  minParticipantes: 4,
  maxParticipantes: 12,
  lotMs: [1_500, 30_000] as const,
  batalhaMs: [120, 1_000] as const,
  tftPrepSec: [20, 90] as const,
  tftStartHp: [40, 150] as const,
  nome: 24,
  /** Foto de perfil vem como data URL; acima disso a sala recusa. */
  avatar: 150_000,
};

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  modo: 'formacao',
  teamSize: 5,
  lotMs: 8_000,
  bots: 3,
  batalhaMs: 520,
  tftPrepSec: 50,
  tftStartHp: 100,
  tftSkipAuction: false,
};

export interface Perfil {
  nome: string;
  avatar: string;
}

/** Guardado no navegador (localStorage) para voltar à mesma vaga depois de fechar a aba. */
export interface Credenciais {
  playerId: string;
  token: string;
}

// ---------- Comandos (navegador → sala) ----------

export type Command =
  | {
      t: 'config';
      modo?: Modo;
      teamSize?: TeamSize;
      lotMs?: number;
      bots?: number;
      batalhaMs?: number;
      tftPrepSec?: number;
      tftStartHp?: number;
      tftSkipAuction?: boolean;
    }
  | { t: 'expulsar'; id: string }
  | { t: 'passarHost'; id: string }
  | { t: 'iniciar' }
  /** Espectador pega uma vaga de jogador (só na espera). */
  | { t: 'vaga' }
  /** Jogador vira espectador (só na espera). */
  | { t: 'assistir' }
  | { t: 'sair' }
  | { t: 'formacao'; id: string }
  | { t: 'postura'; postura: Stance }
  | { t: 'pronto'; pronto: boolean }
  /** Host: encerra a fase de formação ou de time, ou começa já a próxima rodada do campeonato. */
  | { t: 'avancar' }
  | { t: 'lance'; valor: number; lote: number }
  | { t: 'passar'; lote: number }
  /** Quem ganhou o lote com o time cheio (Chorinho ou modo livre) escolhe qual lutador sai (pela vaga). */
  | { t: 'trocar'; slot: number }
  /** Quem ganhou um lutador põe ele na vaga escolhida da formação atual (a reserva espera por isso). */
  | { t: 'posicionar'; slot: number }
  /** Cartas de poder: pega uma das 5 viradas, guarda na manga (pronto), joga ou segura na sua vez e, depois de jogar, passa a vez. */
  | { t: 'escolherCarta'; indice: number }
  | { t: 'guardarCarta' }
  | { t: 'jogarCarta'; jogada: Opcao }
  | { t: 'segurarCarta' }
  | { t: 'passarVez' }
  /** T-Fight TFT 3D Multiplayer */
  | { t: 'iniciarTft' }
  | { t: 'encerrarSala' }
  | TftOnlineCommand;

export type CommandResult = { ok: true } | { ok: false; erro: string };

// ---------- O que cada um vê ----------

export interface MemberView {
  id: string;
  nome: string;
  avatar: string;
  papel: Papel;
  bot: boolean;
  online: boolean;
  host: boolean;
  pronto: boolean;
  formacao: string | null;
  /** Fora do ar há algum tempo no leilão ou nas cartas: um bot joga por ele até voltar. */
  piloto: boolean;
}

/** Leilão sem o que entregaria o futuro: a semente, o pool e os lotes depois do próximo. */
export type AuctionView = Omit<AuctionState, 'pool' | 'seed' | 'lots'> & {
  /** Lotes até o próximo (inclusive); os seguintes ficam escondidos. */
  lots: AuctionState['lots'];
  totalLotes: number;
};

/**
 * Campeonato sem o sal das sementes (com ele dava para simular a luta antes e escolher a postura).
 * Os registros vêm sem a luta lance a lance (`luta`): ela pesa e iria em toda atualização; o replay
 * busca a luta quando alguém abre (GET API.luta).
 */
export type ChampView = Omit<Champ, 'salt'>;

/** GET /api/salas/:code/lutas/:fixture — a luta já jogada, para o replay. */
export type LutaResposta = { luta: { inicial: Fighter[]; eventos: BattleEvent[] } } | { erro: string };

export interface LiveMatchView {
  fixture: Fixture;
  times: [TeamInput, TeamInput];
  inicial: Fighter[];
  /** Eventos já mostrados. */
  eventos: BattleEvent[];
  fim: boolean;
}

export interface LiveView {
  /** 'liga': rodada da tabela; 'mata': jogos de semifinal ou da final. */
  kind: 'liga' | 'mata';
  rodada: number;
  matches: LiveMatchView[];
}

export interface RoomView {
  code: string;
  versao: number;
  /** Relógio do servidor no momento da view: o navegador usa a diferença para desenhar as contagens. */
  agora: number;
  fase: Fase;
  config: RoomConfig;
  voce: { id: string; papel: Papel; host: boolean; postura: Stance } | null;
  membros: MemberView[];
  /** Fim da fase de formação/time ou início da próxima rodada do campeonato. */
  prazo: number | null;
  leilao: AuctionView | null;
  /** Etapa das cartas de poder, sem as cartas dos outros. */
  cartas: CartasView | null;
  campeonato: ChampView | null;
  aoVivo: LiveView | null;
  /** Estado da partida T-Fight TFT 3D online (quando fase === 'tft'). */
  tft?: TftOnlineView | null;
}

// ---------- Mensagens no fio (WebSocket) ----------

/**
 * A primeira mensagem de cada conexão é `auth` (as credenciais não vão no endereço, para não
 * aparecerem em logs). Sem ela, a sala não manda nada e fecha a conexão.
 */
export type ClientMessage = { t: 'auth'; cred: Credenciais } | { t: 'cmd'; id: number; cmd: Command } | { t: 'ping' };

export type MotivoFechado = 'outra-aba' | 'expulso' | 'sala-encerrada' | 'credenciais';

/** A carinha de um jogador no Liar's Bar (cabeça, olhos e careta). */
export interface Expressao {
  id: string;
  look: number;
  moveY: number;
  eyeX: number;
  eyeY: number;
  careta: CaretaId;
}

export type ServerMessage =
  | { t: 'estado'; view: RoomView }
  /** Só a carinha de alguém mudou: o navegador aplica sobre a última view. */
  | ({ t: 'expressao' } & Expressao)
  | { t: 'resposta'; id: number; result: CommandResult }
  /** A conexão vai fechar: outra aba do mesmo jogador assumiu, expulso, sala apagada ou credenciais inválidas. */
  | { t: 'fechado'; motivo: MotivoFechado }
  | { t: 'pong'; agora: number };

/** Códigos de fechamento do WebSocket usados pela sala (faixa livre para aplicações: 4000-4999). */
export const CLOSE_CODES: Record<MotivoFechado, number> = {
  'outra-aba': 4001,
  expulso: 4002,
  'sala-encerrada': 4003,
  credenciais: 4004,
};

// ---------- HTTP ----------

/** POST /api/salas */
export interface CriarSalaBody {
  perfil: Perfil;
  config?: Partial<RoomConfig>;
}

/** POST /api/salas/:code/entrar (credenciais guardadas, se houver, para voltar à mesma vaga) */
export interface EntrarBody {
  perfil: Perfil;
  cred: Credenciais | null;
}

export type CriarSalaResposta = { code: string; cred: Credenciais } | { erro: string };
export type EntrarResposta = { code: string; cred: Credenciais; papel: Papel; voltou: boolean } | { erro: string };
/** GET /api/salas/:code — a sala existe e em que fase está (para o link do convite e a volta à partida). */
export type StatusResposta =
  | { existe: false }
  | {
      existe: true;
      code: string;
      fase: Fase;
      jogadores: number;
      espectadores: number;
      hostId?: string;
    };

/** Caminhos da API, iguais no navegador e no servidor. */
export const API = {
  salas: '/api/salas',
  sala: (code: string) => `/api/salas/${code}`,
  entrar: (code: string) => `/api/salas/${code}/entrar`,
  encerrar: (code: string) => `/api/salas/${code}/encerrar`,
  ws: (code: string) => `/api/salas/${code}/ws`,
  luta: (code: string, fixture: string) => `/api/salas/${code}/lutas/${encodeURIComponent(fixture)}`,
};

// ---------- Código e convite ----------

/** Sem 0/O, 1/I/L: dá para ditar o código em voz alta. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export function newRoomCode(random: () => number): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

/** Aceita o código digitado de qualquer jeito ("abc 123", "ABC-123") ou o link inteiro do convite. */
export function normalizeCode(text: string): string | null {
  const fromLink = text.match(/\/s\/([A-Za-z0-9]+)/);
  const raw = (fromLink ? fromLink[1] : text).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.length !== CODE_LENGTH) return null;
  return [...raw].every((ch) => CODE_ALPHABET.includes(ch)) ? raw : null;
}

export const inviteUrl = (origin: string, code: string) => `${origin.replace(/\/$/, '')}/s/${code}`;

export const inviteMessage = (host: string, code: string, url: string) =>
  `${host} te chamou para uma sala de T-Fight. Entre pelo link ${url} ou com o código ${code}.`;
