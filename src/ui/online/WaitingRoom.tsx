// Sala de espera: convite (link e código), regras da partida (só o host muda) e quem está na sala.

import { useState } from 'react';
import { lotCount, type TeamSize } from '../../engine/auction';
import { BOT_NAMES } from '../../engine/bots';
import { inviteMessage, inviteUrl, LIMITES, type Command, type CommandResult, type MemberView, type RoomView } from '../../shared/protocol';
import { Avatar, AvatarFace, botAvatars } from '../avatar';
import { copyText } from '../clipboard';
import { SPEEDS } from '../BattleView';
import { ModoPicker } from '../Lobby';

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

  const lots = lotCount(cfg.teamSize, Math.max(total, LIMITES.minParticipantes));
  const minutes = Math.max(1, Math.round((lots * (cfg.lotMs / 1000 + 2)) / 60));

  return (
    <div className="lobby">
      <section className="lobby__form" aria-labelledby="espera-titulo">
        <h1 id="espera-titulo" className="display">
          Sala de espera
        </h1>
        <p className="lobby__lead">
          {isHost ? 'Mande o convite para a galera. Quando todo mundo estiver aqui, comece a partida.' : `Esperando ${host?.nome ?? 'o host'} começar a partida.`}
        </p>

        <Invite code={view.code} hostName={host?.nome ?? 'Alguém'} />

        <form className="form" onSubmit={(e) => e.preventDefault()}>
          <ModoPicker value={cfg.modo ?? 'formacao'} onChange={(modo) => run({ t: 'config', modo })} disabled={!isHost} />

          <fieldset className="field" disabled={!isHost}>
            <legend>Lutadores por time</legend>
            <div className="segmented">
              {([3, 5] as TeamSize[]).map((n) => (
                <label key={n} className="segmented__option">
                  <input type="radio" name="teamSize" checked={cfg.teamSize === n} onChange={() => run({ t: 'config', teamSize: n })} />
                  <span>{n} lutadores</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="field" disabled={!isHost}>
            <legend>Tempo de cada lote</legend>
            <div className="segmented">
              {[10, 5].map((n) => (
                <label key={n} className="segmented__option">
                  <input type="radio" name="lotSeconds" checked={cfg.lotMs === n * 1000} onChange={() => run({ t: 'config', lotMs: n * 1000 })} />
                  <span>{n} segundos</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="field" disabled={!isHost}>
            <legend>Velocidade das lutas</legend>
            <div className="segmented">
              {SPEEDS.map((s) => (
                <label key={s.id} className="segmented__option">
                  <input type="radio" name="speed" checked={cfg.batalhaMs === s.ms} onChange={() => run({ t: 'config', batalhaMs: s.ms })} />
                  <span>{s.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <label htmlFor="bots">Bots</label>
            <select id="bots" className="input input--small" disabled={!isHost} value={cfg.bots} onChange={(e) => run({ t: 'config', bots: Number(e.target.value) })}>
              {Array.from({ length: maxBots + 1 }, (_, n) => (
                <option key={n} value={n}>
                  {n === 0 ? 'Nenhum' : `${n} ${n === 1 ? 'bot' : 'bots'}`}
                </option>
              ))}
            </select>
            <p className="field__help">{isHost ? 'Quem entrar pelo convite ocupa o lugar de um bot.' : 'Só o host muda as regras.'}</p>
          </div>

          {isHost ? (
            <div className="start">
              <button type="button" className="btn" disabled={faltam > 0} onClick={() => run({ t: 'iniciar' })}>
                Começar partida
              </button>
              <p className="field__help">
                {faltam > 0 ? `Faltam ${faltam} ${faltam === 1 ? 'participante' : 'participantes'}: chame mais gente ou adicione bots.` : `${total} participantes. Leilão de uns ${minutes} min.`}
              </p>
            </div>
          ) : null}
          <p className="field__help field__help--error" role="alert">
            {erro}
          </p>
        </form>
      </section>

      <aside className="lobby__room well" aria-labelledby="mesa-titulo">
        <h2 id="mesa-titulo">
          Na sala <span className="muted num">({total} de {LIMITES.maxParticipantes})</span>
        </h2>
        <ol className="roster">
          {players.map((m) => (
            <MemberRow key={m.id} m={m} me={me.id} isHost={isHost} run={run} />
          ))}
          <BotRows count={cfg.bots} />
        </ol>

        {watchers.length > 0 && (
          <>
            <h3 className="roster__title">Assistindo</h3>
            <ol className="roster">
              {watchers.map((m) => (
                <MemberRow key={m.id} m={m} me={me.id} isHost={isHost} run={run} />
              ))}
            </ol>
          </>
        )}

        <div className="self-actions">
          {me.papel === 'espectador' ? (
            <button type="button" className="btn btn--secondary" disabled={players.length >= LIMITES.maxParticipantes} onClick={() => run({ t: 'vaga' })}>
              Quero jogar
            </button>
          ) : (
            !isHost && (
              <button type="button" className="btn btn--secondary" onClick={() => run({ t: 'assistir' })}>
                Só assistir
              </button>
            )
          )}
          <button
            type="button"
            className="link-btn"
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
  );
}

function MemberRow({ m, me, isHost, run }: { m: MemberView; me: string; isHost: boolean; run: (c: Command) => Promise<CommandResult> }) {
  const isMe = m.id === me;
  return (
    <li className={isMe ? 'roster__row roster__row--me' : 'roster__row'}>
      <span className="roster__who">
        <Avatar id={m.id} nome={m.nome} />
        {m.nome}
        {isMe && <span className="badge">você</span>}
        {m.host && <span className="badge badge--host">host</span>}
        {!m.online && <span className="badge badge--off">fora do ar</span>}
      </span>
      {isHost && !isMe && (
        <span className="roster__actions">
          {m.papel === 'jogador' && (
            <button type="button" className="link-btn" onClick={() => run({ t: 'passarHost', id: m.id })}>
              Tornar host
            </button>
          )}
          <button type="button" className="link-btn link-btn--danger" onClick={() => run({ t: 'expulsar', id: m.id })} aria-label={`Tirar ${m.nome} da sala`}>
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
        <li key={i} className="roster__row">
          <span className="roster__who">
            <AvatarFace value={icons[i]} size="sm" nome={BOT_NAMES[i % BOT_NAMES.length]} />
            {BOT_NAMES[i % BOT_NAMES.length]}
          </span>
          <span className="muted">bot</span>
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
    <section className="invite" aria-labelledby="convite-titulo">
      <h2 id="convite-titulo" className="invite__title">
        Convite
      </h2>
      <div className="invite__code-row">
        <span className="invite__code num" aria-label={`Código da sala: ${code.split('').join(' ')}`}>
          {code}
        </span>
        <button type="button" className="link-btn" onClick={() => copy(code, 'codigo')}>
          Copiar código
        </button>
      </div>
      <label className="visually-hidden" htmlFor="convite-link">
        Link do convite
      </label>
      <input id="convite-link" className="input invite__link" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
      <div className="invite__actions">
        <button type="button" className="btn" onClick={() => copy(url, 'link')}>
          Copiar link
        </button>
        {canShare && (
          <button type="button" className="btn btn--secondary" onClick={() => navigator.share({ title: 'T-Fight', text, url }).catch(() => undefined)}>
            Compartilhar
          </button>
        )}
        <span className="invite__feedback" role="status">
          {copied === 'link' ? 'Link copiado.' : copied === 'codigo' ? 'Código copiado.' : copied === 'erro' ? 'Não deu para copiar: selecione o link e copie.' : ''}
        </span>
      </div>
    </section>
  );
}
