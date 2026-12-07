import { useState, type FormEvent } from 'react';
import { lotCount, type Modo, type TeamSize } from '../engine/auction';
import { BOT_NAMES } from '../engine/bots';
import { usePool } from '../online/pool';
import { AVATAR_ICONS, AvatarFace, AvatarPicker, botAvatars, type AvatarValue } from './avatar';

export interface RoomSetup {
  modo: Modo;
  nome: string;
  total: number;
  teamSize: TeamSize;
  lotMs: number;
  avatar: AvatarValue;
}

const FAST = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rapido');

export function Lobby({ onStart }: { onStart: (s: RoomSetup, pularLeilao?: boolean) => void }) {
  const [nome, setNome] = useState('');
  const [modo, setModo] = useState<Modo>('formacao');
  const [total, setTotal] = useState(6);
  const [teamSize, setTeamSize] = useState<TeamSize>(5);
  const [lotSeconds, setLotSeconds] = useState(10);
  const [erro, setErro] = useState('');
  const [avatar, setAvatar] = useState<AvatarValue>(AVATAR_ICONS[0]);
  const pool = usePool();

  const lots = lotCount(teamSize, total);
  const minutes = Math.max(1, Math.round((lots * (lotSeconds + 2)) / 60));
  const bots = BOT_NAMES.slice(0, total - 1);
  const botIcons = botAvatars(bots.length, avatar);

  function submit(e?: FormEvent, pularLeilao = false) {
    e?.preventDefault();
    const clean = nome.trim();
    if (!clean) {
      setErro('Escolha um nome para aparecer na sala.');
      document.getElementById('nome')?.focus();
      return;
    }
    onStart({ modo, nome: clean, total, teamSize, lotMs: FAST ? 1500 : lotSeconds * 1000, avatar }, pularLeilao);
  }

  return (
    <div className="lobby">
      <section className="lobby__form" aria-labelledby="sala-titulo">
        <h1 id="sala-titulo" className="display">Nova sala</h1>
        <p className="lobby__lead">Cada um começa com R$100. Arremate {teamSize} lutadores e leve o campeonato.</p>

        <form onSubmit={submit} noValidate className="form">
          <div className="field">
            <label htmlFor="nome">Seu nome</label>
            <input
              id="nome"
              name="nome"
              className="input"
              autoComplete="nickname"
              maxLength={24}
              value={nome}
              aria-invalid={erro ? true : undefined}
              aria-describedby="nome-ajuda"
              onChange={(e) => {
                setNome(e.target.value);
                if (erro) setErro('');
              }}
            />
            <p id="nome-ajuda" className={erro ? 'field__help field__help--error' : 'field__help'}>
              {erro || 'Aparece no placar e na tabela.'}
            </p>
          </div>

          <AvatarPicker value={avatar} onChange={setAvatar} nome={nome} />

          <div className="field">
            <label htmlFor="total">Participantes</label>
            <select id="total" name="total" className="input" value={total} onChange={(e) => setTotal(Number(e.target.value))}>
              {[4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} (você e {n - 1} bots)
                </option>
              ))}
            </select>
          </div>

          <ModoPicker value={modo} onChange={setModo} />

          <fieldset className="field">
            <legend>Lutadores por time</legend>
            <div className="segmented">
              {([3, 5] as TeamSize[]).map((n) => (
                <label key={n} className="segmented__option">
                  <input type="radio" name="teamSize" value={n} checked={teamSize === n} onChange={() => setTeamSize(n)} />
                  <span>{n} lutadores</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="field">
            <legend>Tempo de cada lote</legend>
            <div className="segmented">
              {[10, 5].map((n) => (
                <label key={n} className="segmented__option">
                  <input type="radio" name="lotSeconds" value={n} checked={lotSeconds === n} onChange={() => setLotSeconds(n)} />
                  <span>{n} segundos</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button type="submit" className="btn">
            {modo === 'livre' ? 'Ir para o leilão' : 'Escolher formação'}
          </button>
          {modo === 'livre' && (
            <button type="button" className="link-btn" onClick={() => submit(undefined, true)}>
              Modo teste: pular o leilão
            </button>
          )}
        </form>
      </section>

      <aside className="lobby__room well" aria-labelledby="mesa-titulo">
        <h2 id="mesa-titulo">Na sala</h2>
        <ol className="roster">
          <li className="roster__row roster__row--me">
            <span className="roster__who">
              <AvatarFace value={avatar} size="sm" nome={nome.trim() || 'Você'} />
              {nome.trim() || 'Você'}
            </span>
            <span className="muted">dono da sala</span>
          </li>
          {bots.map((b, i) => (
            <li key={b} className="roster__row">
              <span className="roster__who">
                <AvatarFace value={botIcons[i]} size="sm" nome={b} />
                {b}
              </span>
              <span className="muted">bot</span>
            </li>
          ))}
        </ol>
        <dl className="score-line">
          <div>
            <dt>Lotes</dt>
            <dd className="figure">{lots}</dd>
          </div>
          <div>
            <dt>Leilão</dt>
            <dd>
              <span className="figure figure--acid">{minutes}</span> min
            </dd>
          </div>
          <div>
            <dt>No pool</dt>
            <dd className="figure">{pool.length}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

const MODOS: { id: Modo; nome: string; ajuda: string }[] = [
  { id: 'formacao', nome: 'Com formação', ajuda: 'Cada um escolhe uma formação e preenche as vagas dela.' },
  { id: 'livre', nome: 'Sem formação', ajuda: 'Cada um monta o time que quiser. Com o time cheio, dá para comprar outro lutador e substituir um dos seus.' },
];

/** Escolha do modo da partida (no treino e na sala online). */
export function ModoPicker({ value, onChange, disabled }: { value: Modo; onChange: (m: Modo) => void; disabled?: boolean }) {
  return (
    <fieldset className="field" disabled={disabled}>
      <legend>Modo</legend>
      <div className="segmented">
        {MODOS.map((m) => (
          <label key={m.id} className="segmented__option">
            <input type="radio" name="modo" value={m.id} checked={value === m.id} onChange={() => onChange(m.id)} />
            <span>{m.nome}</span>
          </label>
        ))}
      </div>
      <p className="field__help">{MODOS.find((m) => m.id === value)?.ajuda}</p>
    </fieldset>
  );
}
