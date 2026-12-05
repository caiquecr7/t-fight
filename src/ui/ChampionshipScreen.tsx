// Campeonato numa tela só: jogos e classificação à esquerda, a luta no centro, seu time e postura à direita.
// A rodada é jogada ao vivo: todas as lutas correm juntas e você pode assistir qualquer uma.

import { useEffect, useRef, useState } from 'react';
import type { Stance, TeamInput } from '../engine/battle';
import { replay, standings, type Fixture, type MatchRecord } from '../engine/championship';
import { getFormation } from '../engine/formations';
import { applyFinalGame, applyRound, entrantName, leagueOver, ME, nextFixtures, startFinal, type Champ } from '../game';
import { Avatar } from './avatar';
import { MatchViewer, SPEEDS } from './BattleView';
import { FormationMap, slotsFromChars } from './field';
import { Confetti, Toasts, useToasts } from './fx';
import { liveRecord, matchOver, newSession, partialRecord, useLiveSession, type LiveMatch } from './live';
import { play as playSound } from './sound';
import { StancePicker } from './TeamSetup';

interface Props {
  champ: Champ;
  lineups: Record<string, TeamInput>;
  onChange: (c: Champ) => void;
  postura: Stance;
  onPostura: (p: Stance) => void;
  onEditTeam: () => void;
  onNewGame: () => void;
}

const sideOf = (f: { a: string; b: string }): 0 | 1 | undefined => (f.a === ME ? 0 : f.b === ME ? 1 : undefined);

export function ChampionshipScreen({ champ, lineups, onChange, postura, onPostura, onEditTeam, onNewGame }: Props) {
  const { toasts, push } = useToasts();
  const [speed, setSpeed] = useState(2);
  const [selected, setSelected] = useState<string | null>(null);
  const champRef = useRef(champ);
  champRef.current = champ;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  // Na final a tela inteira fica dourada.
  const isFinal = !!champ.final;
  useEffect(() => {
    if (!isFinal) return;
    document.documentElement.dataset.fase = 'final';
    return () => {
      delete document.documentElement.dataset.fase;
    };
  }, [isFinal]);
  const name = (id: string | null) => entrantName(champ, id);

  const live = useLiveSession(SPEEDS.find((s) => s.id === speed)!.ms, {
    onMatchEnd: (m) => {
      const side = sideOf(m.fixture);
      if (side === undefined) return;
      const r = m.battle.result();
      // Se você está vendo a sua luta, o som sai da própria arena; se está em outro jogo, avisa daqui.
      if (selectedRef.current !== m.fixture.id) playSound(r.vencedor === null ? 'empate' : r.vencedor === side ? 'vitoria' : 'derrota');
      const opp = name(side === 0 ? m.fixture.b : m.fixture.a);
      if (r.vencedor === side) push('Vitória!', `Você venceu ${opp}. Dá para assistir os outros jogos na lista.`);
      else if (r.vencedor === null) push('Empate', `Contra ${opp}.`, 'info');
      else push('Derrota', `${opp} venceu esta.`, 'alerta');
    },
    onAllEnd: (s) => {
      const records = s.matches.map(liveRecord);
      const c = champRef.current;
      const next = s.kind === 'liga' ? applyRound(c, records) : applyFinalGame(c, records[0]);
      onChange(next);
      if (next.campeao === ME) playSound('campeao', 1.1);
      if (next.campeao) push(next.campeao === ME ? 'Campeão!' : 'Fim da final', next.campeao === ME ? 'O título é seu.' : `${name(next.campeao)} leva o título.`);
    },
  });

  const session = live.session;
  const running = !!session && !session.committed;
  const upcoming = nextFixtures(champ);

  function play() {
    if (!upcoming || running) return;
    const rodada = upcoming.kind === 'liga' ? champ.rodada : upcoming.fixtures[0].rodada;
    const s = newSession(upcoming.kind, rodada, upcoming.fixtures, lineups, champ.salt);
    live.start(s);
    playSound('apito');
    const mine = s.matches.find((m) => sideOf(m.fixture) !== undefined) ?? s.matches[0];
    setSelected(mine?.fixture.id ?? null);
  }

  function changeStance(s: Stance) {
    onPostura(s);
    live.setStance(ME, s);
  }

  // Classificação ao vivo: resultados fechados + o placar parcial das lutas em andamento.
  const partials = running && session.kind === 'liga' ? session.matches.map(partialRecord) : [];
  const table = standings(champ.entrants, [...champ.records, ...partials]);
  const liveIds = new Set(running ? session.matches.filter((m) => !matchOver(m)).flatMap((m) => [m.fixture.a, m.fixture.b]) : []);

  const liveMatch = session?.matches.find((m) => m.fixture.id === selected);
  // Na tabela, só os dois times da luta que você está assistindo ganham destaque.
  const watchIds = new Set(liveMatch && !matchOver(liveMatch) ? [liveMatch.fixture.a, liveMatch.fixture.b] : []);
  const allRecords = [...champ.records, ...(champ.final?.records ?? [])];
  const record = !liveMatch ? allRecords.find((r) => r.fixtureId === selected) : undefined;

  let action: { label: string; run: () => void } | null = null;
  if (upcoming?.kind === 'liga') action = { label: `Jogar rodada ${champ.rodada} de ${champ.totalRodadas}`, run: play };
  else if (upcoming?.kind === 'final') action = { label: `Jogar jogo ${champ.final!.records.length + 1} da final`, run: play };
  else if (leagueOver(champ) && !champ.final) action = { label: 'Ir para a final', run: () => {
        onChange(startFinal(champ));
        playSound('final');
      },
    };

  const heading = running
    ? session.kind === 'liga'
      ? `Rodada ${session.rodada} ao vivo`
      : `Final, jogo ${session.matches[0].fixture.id.split('-')[1]} ao vivo`
    : champ.campeao
      ? 'Temos campeão'
      : champ.final
        ? 'Final'
        : `Rodada ${Math.min(champ.rodada, champ.totalRodadas)}`;

  const speedControl = (
    <fieldset className="segmented segmented--small">
      <legend className="visually-hidden">Velocidade</legend>
      {SPEEDS.map((s) => (
        <label key={s.id} className="segmented__option">
          <input type="radio" name="speed" checked={speed === s.id} onChange={() => setSpeed(s.id)} />
          <span>{s.label}</span>
        </label>
      ))}
    </fieldset>
  );

  return (
    <div className="champ-live">
      <Toasts toasts={toasts} />
      {champ.campeao && <Confetti />}

      <aside className="champ-live__left">
        <section className="panel" aria-labelledby="classificacao">
          <h2 id="classificacao" className="panel__title">
            Classificação {running && session.kind === 'liga' && <span className="live-tag">Ao vivo</span>}
          </h2>
          <table className="table table--compact">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Time</th>
                <th scope="col" className="num" title="Pontos">P</th>
                <th scope="col" className="num" title="Jogos">J</th>
                <th scope="col" className="num" title="Vitórias">V</th>
                <th scope="col" className="num" title="Empates">E</th>
                <th scope="col" className="num" title="Derrotas">D</th>
                <th scope="col" className="num table__viv" title="Lutadores que terminaram de pé">Viv</th>
              </tr>
            </thead>
            <tbody>
              {table.map((s, i) => (
                <tr key={s.id} aria-current={s.id === ME ? 'true' : undefined} data-final={i < 2 || undefined} data-watch={watchIds.has(s.id) || undefined}>
                  <td className="num">{i + 1}</td>
                  <th scope="row">
                    <span className="with-avatar">
                      <Avatar id={s.id} nome={name(s.id)} />
                      <span className="table__name">{name(s.id)}</span>
                      {liveIds.has(s.id) && <span className="visually-hidden">, jogando agora</span>}
                    </span>
                  </th>
                  <td className="num table__pts">{s.pts}</td>
                  <td className="num">{s.j}</td>
                  <td className="num">{s.v}</td>
                  <td className="num">{s.e}</td>
                  <td className="num">{s.d}</td>
                  <td className="num table__viv">{s.vivos}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="panel__note">Vitória 3, empate 1. Os 2 primeiros fazem a final.</p>
        </section>

        <GamesPanel champ={champ} session={session?.matches ?? []} selected={selected} onSelect={setSelected} name={name} />
      </aside>

      <section className="champ-live__center" aria-labelledby="centro-titulo">
        <div className="center-bar">
          <h1 id="centro-titulo" className="center-bar__title">
            {heading}
          </h1>
          <div className="center-bar__actions">
            {running ? (
              <>
                {speedControl}
                <button type="button" className="btn btn--secondary" onClick={live.finishAll}>
                  Pular para o fim
                </button>
              </>
            ) : action ? (
              <button type="button" className="btn" onClick={action.run}>
                {action.label}
              </button>
            ) : (
              <button type="button" className="btn" onClick={onNewGame}>
                Nova partida
              </button>
            )}
          </div>
        </div>

        {champ.campeao && !running && (
          <p className="champion-band" role="status">
            {champ.campeao === ME ? 'Você' : name(champ.campeao)} leva o título.
          </p>
        )}

        {liveMatch ? (
          <LiveViewer key={liveMatch.fixture.id} m={liveMatch} running={running} label={matchLabel(liveMatch.fixture, champ)} />
        ) : record ? (
          <ReplayViewer key={record.fixtureId} record={record} tickMs={SPEEDS.find((s) => s.id === speed)!.ms} label={matchLabel(record, champ)} speedControl={speedControl} />
        ) : (
          <Pregame champ={champ} lineups={lineups} fixtures={upcoming?.fixtures ?? []} name={name} />
        )}

        {selected && !running && (
          <button type="button" className="link-btn center-back" onClick={() => setSelected(null)}>
            {upcoming ? 'Ver o próximo jogo' : 'Fechar a luta'}
          </button>
        )}
      </section>

      <aside className="champ-live__right">
        <MyTeamPanel champ={champ} lineup={lineups[ME]} postura={postura} onPostura={changeStance} running={running} onEditTeam={onEditTeam} />
      </aside>
    </div>
  );
}

function matchLabel(f: { fixtureId?: string; id?: string }, champ: Champ) {
  const id = f.fixtureId ?? f.id ?? '';
  if (id.startsWith('final-')) return `Final, jogo ${id.split('-')[1]}`;
  const fx = champ.fixtures.find((x) => x.id === id);
  return fx ? `Rodada ${fx.rodada}` : '';
}

function LiveViewer({ m, running, label }: { m: LiveMatch; running: boolean; label: string }) {
  const teams = m.times.map((t, i) => ({ ...t, postura: m.battle.stances[i] })) as [TeamInput, TeamInput];
  return (
    <MatchViewer
      ids={[m.fixture.a, m.fixture.b]}
      teams={teams}
      inicial={m.battle.inicial}
      eventos={m.eventos}
      step={m.shown}
      done={matchOver(m)}
      live={running}
      mine={sideOf(m.fixture)}
      label={label}
    />
  );
}

/** Uma luta que já acabou, passada de novo do começo. */
function ReplayViewer({ record, tickMs, label, speedControl }: { record: MatchRecord; tickMs: number; label: string; speedControl: React.ReactNode }) {
  const result = replay(record);
  const total = result.eventos.length;
  const [step, setStep] = useState(0);
  const done = step >= total;

  useEffect(() => {
    if (done) return;
    const id = window.setTimeout(() => setStep((s) => Math.min(total, s + 1)), tickMs);
    return () => window.clearTimeout(id);
  }, [step, done, total, tickMs]);

  return (
    <MatchViewer
      ids={[record.a, record.b]}
      teams={record.times}
      inicial={result.inicial}
      eventos={result.eventos}
      step={step}
      done={done}
      live={false}
      mine={sideOf(record)}
      label={`${label} · replay`}
      controls={
        <div className="viewer__controls">
          {!done && speedControl}
          <button type="button" className="link-btn" onClick={() => setStep(done ? 0 : total)}>
            {done ? 'Rever' : 'Pular para o fim'}
          </button>
        </div>
      }
    />
  );
}

function Pregame({ champ, lineups, fixtures, name }: { champ: Champ; lineups: Record<string, TeamInput>; fixtures: Fixture[]; name: (id: string | null) => string }) {
  if (!fixtures.length) {
    if (champ.campeao) return null;
    return (
      <div className="pregame">
        <h2 className="pregame__title">Fase de liga encerrada</h2>
        <p className="muted">Os dois primeiros da classificação disputam a final em melhor de 3.</p>
      </div>
    );
  }
  const mine = fixtures.find((f) => sideOf(f) !== undefined);
  if (!mine)
    return (
      <div className="pregame">
        <h2 className="pregame__title">Você folga nesta rodada</h2>
        <p className="muted">Jogue a rodada para assistir os outros jogos ao vivo e ver a tabela mexer.</p>
      </div>
    );
  return (
    <div className="pregame">
      <h2 className="pregame__title">
        {name(mine.a)} <span className="muted">x</span> {name(mine.b)}
      </h2>
      <p className="muted">Todos os jogos da rodada começam juntos. Você pode trocar a postura durante a luta, no painel ao lado.</p>
      <div className="pregame__maps">
        {[mine.a, mine.b].map((id, i) => {
          const l = lineups[id];
          const f = getFormation(l.formacao!);
          return (
            <div key={id} className="next-match__side" data-side={i}>
              <p className="next-match__name with-avatar">
                <Avatar id={id} nome={name(id)} />
                {name(id)} {id === ME && <span className="scoreboard__you">você</span>} <span className="muted">{f.nome}</span>
              </p>
              <FormationMap slots={slotsFromChars(f, l.membros.map((m) => m.char))} size="mini" label={`Time de ${name(id)}`} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface GamesProps {
  champ: Champ;
  session: LiveMatch[];
  selected: string | null;
  onSelect: (id: string) => void;
  name: (id: string | null) => string;
}

function GamesPanel({ champ, session, selected, onSelect, name }: GamesProps) {
  const rounds = Array.from({ length: champ.totalRodadas }, (_, i) => i + 1);
  const finalGames = champ.final
    ? [
        ...champ.final.records.map((r) => ({ id: r.fixtureId, a: r.a, b: r.b })),
        ...session.filter((m) => m.fixture.id.startsWith('final-') && !champ.final!.records.some((r) => r.fixtureId === m.fixture.id)).map((m) => m.fixture),
      ]
    : [];

  function row(f: { id: string; a: string; b: string }) {
    const m = session.find((x) => x.fixture.id === f.id);
    const rec = [...champ.records, ...(champ.final?.records ?? [])].find((r) => r.fixtureId === f.id);
    const isLive = !!m && !matchOver(m);
    // Rodada da liga inteira ao vivo: a etiqueta da classificação basta (a final, jogo único, mantém a do jogo); ela volta nos jogos que seguem quando outros já acabaram.
    const allLive = session.length > 1 && session.every((x) => !matchOver(x));
    const r = m ? partialRecord(m) : rec;
    const score = r ? ([r.times[1].membros.length - r.vivos[1], r.times[0].membros.length - r.vivos[0]] as const) : null;
    const clickable = !!m || !!rec;
    const win = (id: string) => !isLive && r?.vencedor === id;
    return (
      <li key={f.id}>
        <button
          type="button"
          className="game"
          data-live={isLive || undefined}
          data-mine={sideOf(f) !== undefined || undefined}
          aria-pressed={selected === f.id}
          disabled={!clickable}
          onClick={() => onSelect(f.id)}
        >
          {isLive && !allLive && <span className="live-tag">Ao vivo</span>}
          {[f.a, f.b].map((id, i) => (
            <span key={id} className="game__team" data-win={win(id) || undefined}>
              <Avatar id={id} nome={name(id)} />
              <span className="game__name">{name(id)}</span>
              <span className="game__score num">{score ? score[i] : '–'}</span>
            </span>
          ))}
        </button>
      </li>
    );
  }

  return (
    <section className="panel" aria-labelledby="jogos">
      <h2 id="jogos" className="panel__title">
        Jogos
      </h2>
      <p className="panel__note">Placar: quantos adversários cada time derrubou. Toque num jogo para assistir.</p>
      {rounds.map((n) => (
        <div key={n} className="games__round">
          <h3 className="games__label" data-current={n === champ.rodada || undefined}>
            Rodada {n}
          </h3>
          <ul className="games">{champ.fixtures.filter((f) => f.rodada === n).map(row)}</ul>
        </div>
      ))}
      {champ.final && (
        <div className="games__round">
          <h3 className="games__label" data-current>
            Final · melhor de 3
          </h3>
          {finalGames.length ? (
            <ul className="games">{finalGames.map(row)}</ul>
          ) : (
            <p className="panel__note">
              {name(champ.final.a)} x {name(champ.final.b)}, a jogar.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

interface MyTeamProps {
  champ: Champ;
  lineup: TeamInput;
  postura: Stance;
  onPostura: (s: Stance) => void;
  running: boolean;
  onEditTeam: () => void;
}

function MyTeamPanel({ champ, lineup, postura, onPostura, running, onEditTeam }: MyTeamProps) {
  const f = getFormation(lineup.formacao!);
  return (
    <section className="panel" aria-labelledby="meu-time">
      <h2 id="meu-time" className="panel__title">
        Seu time e tática
      </h2>
      <p className="with-avatar my-team__name">
        <Avatar id={ME} nome={entrantName(champ, ME)} size="md" />
        <span>
          {entrantName(champ, ME)} <span className="scoreboard__you">você</span>
          <span className="my-team__meta">{f.nome}</span>
        </span>
      </p>

      <fieldset className="field stance stance--compact">
        <legend>Postura</legend>
        <StancePicker value={postura} onChange={onPostura} name="postura-camp" disabled={!!champ.campeao} />
      </fieldset>
      <p className="panel__note">
        {running ? 'Sua escolha vale na hora: a luta usa a nova postura a partir da próxima rodada.' : 'Dá para trocar também durante a luta.'}
      </p>

      <div className="my-team__map">
        <FormationMap slots={slotsFromChars(f, lineup.membros.map((m) => m.char))} size="mini" label={`Seu time na formação ${f.nome}`} />
      </div>

      <button type="button" className="btn btn--secondary" onClick={onEditTeam} disabled={running || !!champ.campeao}>
        Mudar formação
      </button>
      {running && <p className="panel__note">A formação só muda entre as rodadas.</p>}
    </section>
  );
}
