// Sala de espera Hextech do T-Fight TFT Online:
// Convite (código e link), configurações TFT da partida (só o host altera) e mesa de jogadores/bots/espectadores.

import { useState } from 'react';
import { BOT_NAMES } from '../../../legacy/engine/bots';
import {
  inviteMessage,
  inviteUrl,
  LIMITES,
  type Command,
  type CommandResult,
  type MemberView,
  type RoomView,
} from '../../../shared/protocol';
import { Avatar, AvatarFace, botAvatars } from '../../../ui/avatar';
import { copyText } from '../../../ui/clipboard';
import '../../tft/styles/tft.css';

interface Props {
  view: RoomView;
  send: (cmd: Command) => Promise<CommandResult>;
  onSair: () => Promise<CommandResult>;
}

export function WaitingRoom({ view, send, onSair }: Props) {
  const [erro, setErro] = useState('');
  const me = view.voce!;
  const isHost = me.host;
  const cfg = view.config;
  const prepSec = cfg.tftPrepSec ?? 50;
  const startHp = cfg.tftStartHp ?? 100;
  const skipAuction = Boolean(cfg.tftSkipAuction);

  const humans = view.membros.filter((m) => !m.bot);
  const players = humans.filter((m) => m.papel === 'jogador');
  const watchers = humans.filter((m) => m.papel === 'espectador');
  const total = players.length + cfg.bots;
  const faltam = Math.max(0, LIMITES.minParticipantes - total);
  const maxBots = LIMITES.maxParticipantes - players.length;
  const host = view.membros.find((m) => m.host);

  async function run(cmd: Command) {
    const r = await send(cmd);
    setErro(r.ok ? '' : r.erro);
    return r;
  }

  const estMin = startHp <= 60 ? 15 : 25;

  return (
    <div className="tft-wait-wrap">
      <div className="tft-lobby-grid">
        {/* Coluna Esquerda: Convite + Regras da Partida TFT */}
        <section className="tft-lobby-card" aria-labelledby="espera-titulo">
          <div className="tft-lobby-card__head">
            <span className="tft-lobby-badge">SALA DE ESPERA · TFT 3D</span>
            <h1 id="espera-titulo">Pré-configuração da partida</h1>
            <p className="tft-lobby-sub">
              {isHost
                ? 'Envie o convite para a galera. Ajuste as regras e clique em Começar quando todos estiverem prontos.'
                : `Aguardando ${host?.nome ?? 'o host'} configurar e iniciar a partida.`}
            </p>
          </div>

          <Invite code={view.code} hostName={host?.nome ?? 'Alguém'} />

          <div className="tft-wait-rules" data-readonly={!isHost || undefined}>
            <div className="tft-wait-rules__head">
              <strong>Regras da Partida</strong>
              {!isHost && <span className="tft-readonly-tag">🔒 Só o host altera</span>}
            </div>

            <div className="tft-cfg-row">
              <label>Tempo de preparação (entre lutas)</label>
              <div className="tft-seg-group">
                {([
                  [35, '35s · Rápido'],
                  [50, '50s · Padrão'],
                  [65, '65s · Calmo'],
                ] as const).map(([sec, label]) => (
                  <button
                    key={sec}
                    type="button"
                    className="tft-seg-btn"
                    data-active={prepSec === sec || undefined}
                    disabled={!isHost}
                    onClick={() => void run({ t: 'config', tftPrepSec: sec })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <small className="tft-cfg-hint">Se todos clicarem em &ldquo;Pronto&rdquo;, o combate começa na hora.</small>
            </div>

            <div className="tft-cfg-row">
              <label>Vida inicial dos jogadores</label>
              <div className="tft-seg-group">
                <button
                  type="button"
                  className="tft-seg-btn"
                  data-active={startHp === 60 || undefined}
                  disabled={!isHost}
                  onClick={() => void run({ t: 'config', tftStartHp: 60 })}
                >
                  60 HP (Rápida ~15 min)
                </button>
                <button
                  type="button"
                  className="tft-seg-btn"
                  data-active={startHp === 100 || undefined}
                  disabled={!isHost}
                  onClick={() => void run({ t: 'config', tftStartHp: 100 })}
                >
                  100 HP (Padrão ~25 min)
                </button>
              </div>
            </div>

            <div className="tft-cfg-row">
              <label>Leilão inicial (tempo por lote)</label>
              <div className="tft-seg-group">
                {([5, 8, 10] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className="tft-seg-btn"
                    data-active={Math.round(cfg.lotMs / 1000) === sec || undefined}
                    disabled={!isHost || skipAuction}
                    onClick={() => void run({ t: 'config', lotMs: sec * 1000 })}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
              <label className="tft-check-row">
                <input
                  type="checkbox"
                  checked={skipAuction}
                  disabled={!isHost}
                  onChange={(e) => void run({ t: 'config', tftSkipAuction: e.target.checked })}
                />
                <span>Pular Leilão Inicial (sorteia 3 cartas para cada jogador e já começa na Arena 3D)</span>
              </label>
            </div>

            <div className="tft-cfg-row">
              <label htmlFor="tft-wait-bots">Bots completando a mesa</label>
              <select
                id="tft-wait-bots"
                className="tft-select"
                disabled={!isHost}
                value={cfg.bots}
                onChange={(e) => void run({ t: 'config', bots: Number(e.target.value) })}
              >
                {Array.from({ length: Math.max(0, maxBots) + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n === 0 ? 'Nenhum bot' : `${n} ${n === 1 ? 'bot' : 'bots'}`}
                  </option>
                ))}
              </select>
              <small className="tft-cfg-hint">Quem entrar pelo link ocupa automaticamente a vaga de um bot.</small>
            </div>
          </div>

          {isHost && (
            <div className="tft-wait-start">
              <button
                type="button"
                className="tft-hex-btn tft-hex-btn--primary tft-hex-btn--lg"
                disabled={faltam > 0}
                onClick={() => void run({ t: 'iniciarTft' })}
              >
                ⚔️ Começar Partida
              </button>
              <p className="tft-cfg-hint">
                {faltam > 0
                  ? `Faltam ${faltam} ${faltam === 1 ? 'participante' : 'participantes'} (mín. ${LIMITES.minParticipantes}): convide amigos ou adicione bots.`
                  : `${total} participantes na mesa · Duração estimada ~${estMin} min`}
              </p>
            </div>
          )}

          {erro && (
            <p className="tft-lobby-error" role="alert">
              {erro}
            </p>
          )}
        </section>

        {/* Coluna Direita: Jogadores na sala, Bots e Espectadores */}
        <aside className="tft-lobby-card tft-lobby-card--side" aria-labelledby="mesa-titulo">
          <div className="tft-lobby-card__head">
            <span className="tft-lobby-badge tft-lobby-badge--gold">
              MESA ({total}/{LIMITES.maxParticipantes})
            </span>
            <h2 id="mesa-titulo">Na sala</h2>
          </div>

          <ol className="tft-roster">
            {players.map((m) => (
              <MemberRow key={m.id} m={m} me={me.id} isHost={isHost} run={run} />
            ))}
            <BotRows count={cfg.bots} />
          </ol>

          {watchers.length > 0 && (
            <div className="tft-watchers">
              <h3>👀 Assistindo ({watchers.length})</h3>
              <ol className="tft-roster">
                {watchers.map((m) => (
                  <MemberRow key={m.id} m={m} me={me.id} isHost={isHost} run={run} />
                ))}
              </ol>
            </div>
          )}

          <div className="tft-self-actions">
            {me.papel === 'espectador' ? (
              <button
                type="button"
                className="tft-hex-btn tft-hex-btn--secondary"
                disabled={players.length >= LIMITES.maxParticipantes}
                onClick={() => void run({ t: 'vaga' })}
              >
                🎮 Quero jogar
              </button>
            ) : (
              !isHost && (
                <button type="button" className="tft-hex-btn tft-hex-btn--secondary" onClick={() => void run({ t: 'assistir' })}>
                  👀 Só assistir
                </button>
              )
            )}
            <button
              type="button"
              className="tft-text-btn tft-text-btn--danger"
              onClick={async () => {
                const r = await onSair();
                if (!r.ok) setErro(r.erro);
              }}
            >
              Sair da sala
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function MemberRow({
  m,
  me,
  isHost,
  run,
}: {
  m: MemberView;
  me: string;
  isHost: boolean;
  run: (c: Command) => Promise<CommandResult>;
}) {
  const isMe = m.id === me;
  return (
    <li className="tft-roster__row" data-me={isMe || undefined}>
      <span className="tft-roster__who">
        <Avatar id={m.id} nome={m.nome} />
        <span className="tft-roster__name">{m.nome}</span>
        {isMe && <span className="tft-tag tft-tag--me">você</span>}
        {m.host && <span className="tft-tag tft-tag--host">host</span>}
        {!m.online && <span className="tft-tag tft-tag--off">offline</span>}
      </span>
      {isHost && !isMe && (
        <span className="tft-roster__actions">
          {m.papel === 'jogador' && (
            <button type="button" className="tft-text-btn" onClick={() => void run({ t: 'passarHost', id: m.id })}>
              Tornar host
            </button>
          )}
          <button
            type="button"
            className="tft-text-btn tft-text-btn--danger"
            onClick={() => void run({ t: 'expulsar', id: m.id })}
            aria-label={`Tirar ${m.nome} da sala`}
          >
            Tirar
          </button>
        </span>
      )}
    </li>
  );
}

function BotRows({ count }: { count: number }) {
  const icons = botAvatars(count, '');
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="tft-roster__row tft-roster__row--bot">
          <span className="tft-roster__who">
            <AvatarFace value={icons[i]} size="sm" nome={BOT_NAMES[i % BOT_NAMES.length]} />
            <span className="tft-roster__name">{BOT_NAMES[i % BOT_NAMES.length]}</span>
          </span>
          <span className="tft-tag tft-tag--bot">bot</span>
        </li>
      ))}
    </>
  );
}

function Invite({ code, hostName }: { code: string; hostName: string }) {
  const [copied, setCopied] = useState<'' | 'link' | 'codigo' | 'erro'>('');
  const url = inviteUrl(location.origin, code);
  const text = inviteMessage(hostName, code, url);
  const canShare = typeof navigator.share === 'function';

  async function copy(value: string, what: 'link' | 'codigo') {
    setCopied((await copyText(value)) ? what : 'erro');
    setTimeout(() => setCopied(''), 2500);
  }

  return (
    <div className="tft-invite-box">
      <div className="tft-invite-box__top">
        <div>
          <span className="tft-field-label">Código da sala</span>
          <strong className="tft-invite-code" aria-label={`Código da sala: ${code.split('').join(' ')}`}>
            {code}
          </strong>
        </div>
        <div className="tft-invite-box__btns">
          <button type="button" className="tft-hex-btn tft-hex-btn--gold" onClick={() => void copy(url, 'link')}>
            {copied === 'link' ? '✓ Link copiado!' : '🔗 Copiar link'}
          </button>
          <button type="button" className="tft-hex-btn tft-hex-btn--secondary" onClick={() => void copy(code, 'codigo')}>
            {copied === 'codigo' ? '✓ Copiado!' : 'Copiar código'}
          </button>
          {canShare && (
            <button
              type="button"
              className="tft-hex-btn tft-hex-btn--secondary"
              onClick={() => navigator.share({ title: 'T-Fight TFT', text, url }).catch(() => undefined)}
            >
              Compartilhar
            </button>
          )}
        </div>
      </div>
      <input className="tft-invite-link" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link do convite" />
      {copied === 'erro' && <small className="tft-lobby-error">Não deu para copiar — selecione o link acima.</small>}
    </div>
  );
}
