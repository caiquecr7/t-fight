// Campeonato numa tela só: jogos e classificação à esquerda, a luta no centro, seu time e postura à direita.
// A rodada é jogada ao vivo: todas as lutas correm juntas e você pode assistir qualquer uma.
// ChampionshipScreen roda as lutas no navegador (treino contra bots); ChampionshipBoard só mostra, e o online usa ele também.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BattleEvent, Fighter, Stance, TeamInput } from '../engine/battle';
import { replay, standings, type Fixture, type MatchRecord } from '../engine/championship';
import { formationOf } from '../engine/formations';
import { applyKnockout, applyRound, classificados, entrantName, leagueOver, ME, nextFixtures, startKnockout, temSemis, todosOsJogos, type Champ } from '../game';
import { Avatar } from './avatar';
import { ClassIcon, isCritStepEvent } from './battleFx';
import { FeedSlot, MatchViewer, SPEEDS } from './BattleView';
import { ChampionCelebration } from './ChampionCelebration';
import { FormationMap, initials, slotsFromChars } from './field';
import { extractFinalBlow, FinalBlowOverlay, type FinalBlowData } from './FinalBlowOverlay';
import { Confetti, Toasts, useToasts, type Toast } from './fx';
import { imageFor } from './images';
import { liveRecord, matchOver, newSession, partialRecord, useLiveSession, type LiveMatch, type LiveSession } from './live';
import { sideOf as sideFor, useMe } from './me';
import { play as playSound } from './sound';
import { StancePicker } from './Stance';

interface Props {
  champ: Champ;
  lineups: Record<string, TeamInput>;
  onChange: (c: Champ) => void;
  postura: Stance;
  onPostura: (p: Stance) => void;
  onNewGame: () => void;
}

const sideOf = (f: { a: string; b: string }) => sideFor(f, ME);

/** Treino contra bots: as lutas rodam aqui, na velocidade que o jogador escolher. */
export function ChampionshipScreen({ champ, lineups, onChange, postura, onPostura, onNewGame }: Props) {
  const { toasts, push } = useToasts();
  const [speed, setSpeed] = useState(2);
  const champRef = useRef(champ);
  champRef.current = champ;
  const selectedRef = useRef<string | null>(null);
  const name = (id: string | null) => entrantName(champ, id);

  const live = useLiveSession(SPEEDS.find((s) => s.id === speed)!.ms, {
    onMatchEnd: (m) => {
      const side = sideOf(m.fixture);
      if (side === undefined) return;
      const r = m.battle.result();
      // Se você está vendo a sua luta, o som sai da própria arena; se está em outro jogo, avisa daqui.
      matchEndNotice(r.vencedor, side, name(side === 0 ? m.fixture.b : m.fixture.a), push, selectedRef.current !== m.fixture.id);
    },
    onAllEnd: (s) => {
      const records = s.matches.map(liveRecord);
      const c = champRef.current;
      const next = s.kind === 'liga' ? applyRound(c, records) : applyKnockout(c, records);
      onChange(next);
      championNotice(next.campeao, ME, name, push);
    },
  });

  const session = live.session;
  const running = !!session && !session.committed;
  const upcoming = nextFixtures(champ);

  function play() {
    if (!upcoming || running) return;
    const rodada = upcoming.kind === 'liga' ? champ.rodada : upcoming.fixtures[0].rodada;
    live.start(newSession(upcoming.kind, rodada, upcoming.fixtures, lineups, champ.salt));
    playSound('apito');
  }

  function changeStance(s: Stance) {
    onPostura(s);
    live.setStance(ME, s);
  }

  let action: { label: string; run: () => void } | null = null;
  if (upcoming?.kind === 'liga')
    action = {
      label: `Jogar rodada ${champ.rodada} de ${champ.totalRodadas}`,
      run: play,
    };
  else if (upcoming?.kind === 'mata')
    action = {
      label: upcoming.fixtures[0].id.startsWith('final-')
        ? `Jogar jogo ${champ.final!.records.length + 1} da final`
        : upcoming.fixtures.length > 1
          ? 'Jogar as semifinais'
          : 'Jogar a semifinal',
      run: play,
    };
  else if (leagueOver(champ) && !champ.final && !champ.semis)
    action = {
      label: temSemis(champ) ? 'Ir para as semifinais' : 'Ir para a final',
      run: () => {
        onChange(startKnockout(champ));
        playSound('final');
      },
    };
  else action = { label: 'Nova partida', run: onNewGame };

  const speedControl = <SpeedControl speed={speed} onChange={setSpeed} />;

  return (
    <ChampionshipBoard
      champ={champ}
      lineups={lineups}
      session={session}
      running={running}
      toasts={toasts}
      postura={postura}
      onPostura={changeStance}
      action={action}
      liveControls={
        <>
          {speedControl}
          <button type="button" className="btn btn--secondary" onClick={live.finishAll}>
            Pular para o fim
          </button>
        </>
      }
      replayMs={SPEEDS.find((s) => s.id === speed)!.ms}
      speedControl={speedControl}
      selectedRef={selectedRef}
    />
  );
}

function SpeedControl({ speed, onChange }: { speed: number; onChange: (id: number) => void }) {
  return (
    <fieldset className="segmented segmented--small">
      <legend className="visually-hidden">Velocidade</legend>
      {SPEEDS.map((s) => (
        <label key={s.id} className="segmented__option">
          <input type="radio" name="speed" checked={speed === s.id} onChange={() => onChange(s.id)} />
          <span>{s.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

type Push = (titulo: string, texto: string, kind?: 'conquista' | 'alerta' | 'info') => void;

/** Som e aviso quando a luta do jogador acaba. */
export function matchEndNotice(vencedor: 0 | 1 | null, side: 0 | 1, opp: string, push: Push, playSoundToo = true) {
  if (playSoundToo) playSound(vencedor === null ? 'empate' : vencedor === side ? 'vitoria' : 'derrota');
  if (vencedor === side) push('Vitória!', `Você venceu ${opp}. Dá para assistir os outros jogos na lista.`);
  else if (vencedor === null) push('Empate', `Contra ${opp}.`, 'info');
  else push('Derrota', `${opp} venceu esta.`, 'alerta');
}

/** Aviso quando sai o campeão (a fanfarra toca no ChampionshipBoard ao abrir a celebração após o Golpe Final). */
export function championNotice(campeao: string | null, me: string | null, name: (id: string | null) => string, push: Push) {
  if (!campeao) return;
  push(campeao === me ? 'Campeão!' : 'Fim da final', campeao === me ? 'O título é seu.' : `${name(campeao)} leva o título.`);
}

interface BoardProps {
  champ: Champ;
  lineups: Record<string, TeamInput>;
  session: LiveSession | null;
  running: boolean;
  toasts: Toast[];
  postura: Stance;
  /** Ausente para quem só assiste. */
  onPostura?: (s: Stance) => void;
  /** Botão da barra central quando não há luta rolando (jogar rodada, ir para a final, nova partida). */
  action: { label: string; run: () => void } | null;
  /** Controles da barra central durante a rodada (velocidade, pular). */
  liveControls?: ReactNode;
  /** Texto ao lado do título (no online: quando começa a próxima rodada). */
  note?: ReactNode;
  replayMs: number;
  speedControl?: ReactNode;
  /** Recebe a luta que está aberta no centro (para decidir de onde sai o som do fim da luta). */
  selectedRef?: { current: string | null };
}

export function ChampionshipBoard({
  champ,
  lineups,
  session,
  running,
  toasts,
  postura,
  onPostura,
  action,
  liveControls,
  note,
  replayMs,
  speedControl,
  selectedRef,
}: BoardProps) {
  const me = useMe();
  const [selected, setSelected] = useState<string | null>(null);
  const [feedSlot, setFeedSlot] = useState<HTMLDivElement | null>(null);
  const [finalBlow, setFinalBlow] = useState<FinalBlowData | null>(null);
  const [finalReplay, setFinalReplay] = useState<{ record: MatchRecord; key: number } | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const prevChampRef = useRef<string | null>(champ.campeao);
  const replayTimerRef = useRef<number | null>(null);
  const finalSourceRef = useRef({ session, final: champ.final });
  finalSourceRef.current = { session, final: champ.final };
  if (selectedRef) selectedRef.current = selected;

  const decidingFinalRecord = champ.campeao ? (champ.final?.records.at(-1) ?? null) : null;

  useEffect(() => {
    return () => {
      if (replayTimerRef.current !== null) window.clearTimeout(replayTimerRef.current);
    };
  }, []);

  const handleFinalBlowDone = useCallback(() => {
    setFinalBlow(null);
    setShowCelebration(true);
    playSound('campeao', 0.1);
  }, []);

  const handleReplayFinal = useCallback(() => {
    const rec = finalSourceRef.current.final?.records.at(-1);
    if (!rec) return;
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    setShowCelebration(false);
    setFinalBlow(null);
    setSelected(rec.fixtureId);
    setFinalReplay((prev) => ({ record: rec, key: (prev?.key ?? 0) + 1 }));
  }, []);

  const handleFinalReplayComplete = useCallback((inicial: Fighter[], eventos: BattleEvent[]) => {
    const blow = extractFinalBlow(inicial, eventos);
    setFinalReplay(null);
    if (replayTimerRef.current !== null) window.clearTimeout(replayTimerRef.current);
    if (blow) {
      replayTimerRef.current = window.setTimeout(() => {
        replayTimerRef.current = null;
        setFinalBlow(blow);
      }, 350);
    } else {
      replayTimerRef.current = window.setTimeout(() => {
        replayTimerRef.current = null;
        setShowCelebration(true);
      }, 450);
    }
  }, []);

  // Assim que o campeão é definido (última carta da Final decisiva caiu), dispara o Golpe Final cinematográfico e em seguida a celebração épica.
  useEffect(() => {
    const prev = prevChampRef.current;
    prevChampRef.current = champ.campeao;
    if (!champ.campeao) {
      if (replayTimerRef.current !== null) {
        window.clearTimeout(replayTimerRef.current);
        replayTimerRef.current = null;
      }
      setFinalReplay(null);
      setFinalBlow(null);
      setShowCelebration(false);
      return;
    }
    if (champ.campeao !== prev) {
      const { session: curSession, final: curFinal } = finalSourceRef.current;
      let blow: FinalBlowData | null = null;
      const m0 = curSession?.matches[0];
      if (m0 && m0.eventos.length > 0) {
        blow = extractFinalBlow(m0.battle.inicial, m0.eventos);
      }
      if (!blow) {
        const lastFinal = curFinal?.records.at(-1);
        if (lastFinal) {
          const r = replay(lastFinal);
          blow = extractFinalBlow(r.inicial, r.eventos);
        }
      }
      if (blow) {
        const captured = blow;
        const id = window.setTimeout(() => setFinalBlow(captured), 350);
        return () => window.clearTimeout(id);
      }
      const id = window.setTimeout(() => {
        setShowCelebration(true);
        playSound('campeao', 0.1);
      }, 650);
      return () => window.clearTimeout(id);
    }
  }, [champ.campeao]);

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

  // Rodada nova começou: abre a luta do jogador (ou a primeira, para quem folga ou assiste).
  const sessionKey = session ? `${session.kind}:${session.rodada}:${session.matches[0]?.fixture.id}` : null;
  useEffect(() => {
    if (!session || session.committed) return;
    const mine = session.matches.find((m) => sideFor(m.fixture, me) !== undefined) ?? session.matches[0];
    setSelected(mine?.fixture.id ?? null);
  }, [sessionKey]);

  const upcoming = nextFixtures(champ);

  // Classificação ao vivo: resultados fechados + o placar parcial das lutas em andamento.
  const partials = running && session!.kind === 'liga' ? session!.matches.map(partialRecord) : [];
  const table = standings(champ.entrants, [...champ.records, ...partials]);
  const liveIds = new Set(running ? session!.matches.filter((m) => !matchOver(m)).flatMap((m) => [m.fixture.a, m.fixture.b]) : []);

  const liveMatch = session?.matches.find((m) => m.fixture.id === selected);
  // Na tabela, só os dois times da luta que você está assistindo ganham destaque.
  const watchIds = new Set(liveMatch && !matchOver(liveMatch) ? [liveMatch.fixture.a, liveMatch.fixture.b] : []);
  const record = !liveMatch ? todosOsJogos(champ).find((r) => r.fixtureId === selected) : undefined;

  const heading = running
    ? session!.kind === 'liga'
      ? `Rodada ${session!.rodada} ao vivo`
      : `${matchLabel(session!.matches[0].fixture, champ)} ao vivo`
    : champ.campeao
      ? 'Temos campeão'
      : champ.final
        ? 'Final'
        : champ.semis
          ? 'Semifinais'
          : `Rodada ${Math.min(champ.rodada, champ.totalRodadas)}`;

  return (
    <FeedSlot.Provider value={feedSlot}>
    <div className="champ-live">
      <Toasts toasts={toasts} />
      {champ.campeao && !finalBlow && <Confetti />}
      {finalBlow && <FinalBlowOverlay data={finalBlow} onDone={handleFinalBlowDone} />}
      {champ.campeao && showCelebration && lineups[champ.campeao] && (
        <ChampionCelebration
          championId={champ.campeao}
          championName={name(champ.campeao)}
          isMe={champ.campeao === me}
          lineup={lineups[champ.campeao]}
          onClose={() => setShowCelebration(false)}
          onReplayFinal={decidingFinalRecord ? handleReplayFinal : undefined}
          primaryAction={action}
        />
      )}

      <aside className="champ-live__left">
        <section className="panel" aria-labelledby="classificacao">
          <h2 id="classificacao" className="panel__title">
            Classificação {running && session!.kind === 'liga' && <span className="live-tag">Ao vivo</span>}
          </h2>
          <table className="table table--compact">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Time</th>
                <th scope="col" className="num" title="Pontos">
                  P
                </th>
                <th scope="col" className="num" title="Jogos">
                  J
                </th>
                <th scope="col" className="num" title="Vitórias">
                  V
                </th>
                <th scope="col" className="num" title="Empates">
                  E
                </th>
                <th scope="col" className="num" title="Derrotas">
                  D
                </th>
                <th scope="col" className="num table__viv" title="Lutadores que terminaram de pé">
                  Viv
                </th>
              </tr>
            </thead>
            <tbody>
              {table.map((s, i) => (
                <tr key={s.id} aria-current={s.id === me ? 'true' : undefined} data-final={i < classificados(champ) || undefined} data-watch={watchIds.has(s.id) || undefined}>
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
          <p className="panel__note">
            Vitória 3, empate 1. {temSemis(champ) ? 'Os 4 primeiros vão às semifinais.' : 'Os 2 primeiros fazem a final.'}
          </p>
        </section>

        <GamesPanel
          champ={champ}
          session={session?.matches ?? []}
          selected={selected}
          onSelect={(id) => {
            setFinalReplay(null);
            setSelected(id);
          }}
          name={name}
        />
      </aside>

      <section className="champ-live__center" aria-labelledby="centro-titulo">
        <div className="center-bar">
          <h1 id="centro-titulo" className="center-bar__title">
            {heading}
          </h1>
          <div className="center-bar__actions">
            {note}
            {running
              ? liveControls
              : action && (
                  <button type="button" className="btn" onClick={action.run}>
                    {action.label}
                  </button>
                )}
          </div>
        </div>

        {champ.campeao && !running && (
          <p className="champion-band" role="status">
            <span>{champ.campeao === me ? 'Você' : name(champ.campeao)} leva o título.</span>
            {lineups[champ.campeao] && (
              <button type="button" className="champion-band__btn" onClick={() => setShowCelebration(true)}>
                Ver celebração
              </button>
            )}
          </p>
        )}

        {finalReplay ? (
          <ReplayViewer
            key={`final-replay-${finalReplay.key}`}
            record={finalReplay.record}
            tickMs={replayMs}
            label={matchLabel(finalReplay.record, champ)}
            speedControl={speedControl}
            startFromLastTurn
            onComplete={handleFinalReplayComplete}
          />
        ) : liveMatch ? (
          <LiveViewer key={liveMatch.fixture.id} m={liveMatch} running={running} label={matchLabel(liveMatch.fixture, champ)} stepMs={replayMs} />
        ) : record ? (
          <ReplayViewer key={record.fixtureId} record={record} tickMs={replayMs} label={matchLabel(record, champ)} speedControl={speedControl} />
        ) : (
          <Pregame champ={champ} lineups={lineups} fixtures={upcoming?.fixtures ?? []} name={name} />
        )}

        {selected && !running && (
          <button
            type="button"
            className="link-btn center-back"
            onClick={() => {
              setFinalReplay(null);
              setSelected(null);
            }}
          >
            {upcoming ? 'Ver o próximo jogo' : 'Fechar a luta'}
          </button>
        )}
      </section>

      <aside className="champ-live__right">
        {me && lineups[me] && onPostura ? (
          <MyTeamPanel champ={champ} lineup={lineups[me]} postura={postura} onPostura={onPostura} running={running} />
        ) : (
          <section className="panel" aria-labelledby="assistindo">
            <h2 id="assistindo" className="panel__title">
              Assistindo
            </h2>
            <p className="panel__note">Você está só assistindo. Toque num jogo da lista para ver a luta.</p>
          </section>
        )}
        <div ref={setFeedSlot} className="champ-live__feed-slot" />
      </aside>
    </div>
    </FeedSlot.Provider>
  );
}

function matchLabel(f: { fixtureId?: string; id?: string }, champ: Champ) {
  const id = f.fixtureId ?? f.id ?? '';
  if (id.startsWith('final-')) return `Final, jogo ${id.split('-')[1]}`;
  if (id.startsWith('semi-')) return `Semifinal, jogo ${id.split('-')[2]}`;
  const fx = champ.fixtures.find((x) => x.id === id);
  return fx ? `Rodada ${fx.rodada}` : '';
}

function LiveViewer({ m, running, label, stepMs }: { m: LiveMatch; running: boolean; label: string; stepMs: number }) {
  const me = useMe();
  const teams = m.times.map((t, i) => ({
    ...t,
    postura: m.battle.stances[i],
  })) as [TeamInput, TeamInput];
  return (
    <MatchViewer
      ids={[m.fixture.a, m.fixture.b]}
      teams={teams}
      inicial={m.battle.inicial}
      eventos={m.eventos}
      step={m.shown}
      done={matchOver(m)}
      live={running}
      mine={sideFor(m.fixture, me)}
      label={label}
      stepMs={stepMs}
    />
  );
}

/**
 * Busca a luta lance a lance de um registro que veio sem ela (no online, a sala só manda quando alguém
 * abre o replay). No treino os registros já têm a luta e não há busca.
 */
export const LutaLoader = createContext<((fixtureId: string) => Promise<MatchRecord['luta'] | null>) | null>(null);

type ReplayProps = {
  record: MatchRecord;
  tickMs: number;
  label: string;
  speedControl: ReactNode;
  startFromLastTurn?: boolean;
  onComplete?: (inicial: Fighter[], eventos: BattleEvent[]) => void;
};

function lastTurnStartStep(eventos: BattleEvent[]): number {
  for (let i = eventos.length - 1; i >= 0; i--) {
    if (eventos[i].tipo === 'rodada') return i + 1;
  }
  return 0;
}

/** Uma luta que já acabou, passada de novo do começo. */
function ReplayViewer(props: ReplayProps) {
  const load = useContext(LutaLoader);
  const { record } = props;
  const [luta, setLuta] = useState<MatchRecord['luta'] | null | 'erro'>(record.luta ?? null);
  useEffect(() => {
    if (record.luta || !load) return;
    let ok = true;
    load(record.fixtureId).then((l) => ok && setLuta(l ?? 'erro'));
    return () => {
      ok = false;
    };
  }, [record, load]);
  // Sem a luta e sem quem busque: refaz pela semente (vale quando a postura não mudou no meio).
  if (record.luta || !load) return <ReplayPlayer {...props} />;
  if (luta === 'erro')
    return (
      <p className="muted" role="status">
        Não deu para carregar o replay desta luta.
      </p>
    );
  if (!luta)
    return (
      <p className="muted" role="status">
        Carregando o replay…
      </p>
    );
  return <ReplayPlayer {...props} record={{ ...record, luta }} />;
}

function ReplayPlayer({ record, tickMs, label, speedControl, startFromLastTurn, onComplete }: ReplayProps) {
  const me = useMe();
  const result = useMemo(() => replay(record), [record]);
  const total = result.eventos.length;
  const startStep = useMemo(() => (startFromLastTurn ? lastTurnStartStep(result.eventos) : 0), [startFromLastTurn, result.eventos]);
  const [step, setStep] = useState(startStep);
  const done = step >= total;
  const completedRef = useRef(false);

  useEffect(() => {
    if (!done) return;
    if (onComplete && !completedRef.current) {
      completedRef.current = true;
      onComplete(result.inicial, result.eventos);
    }
  }, [done, onComplete, result.inicial, result.eventos]);

  useEffect(() => {
    if (done) return;
    const current = step > 0 ? result.eventos[step - 1] : undefined;
    const delay = isCritStepEvent(current, result.inicial) ? Math.round(tickMs * 1.55) : tickMs;
    const id = window.setTimeout(() => setStep((s) => Math.min(total, s + 1)), delay);
    return () => window.clearTimeout(id);
  }, [step, done, total, tickMs, result.eventos, result.inicial]);

  return (
    <MatchViewer
      ids={[record.a, record.b]}
      teams={record.times}
      inicial={result.inicial}
      eventos={result.eventos}
      step={step}
      done={done}
      live={false}
      mine={sideFor(record, me)}
      label={startFromLastTurn ? `${label} · último turno` : `${label} · replay`}
      stepMs={tickMs}
      controls={
        <div className="viewer__controls">
          {!done && speedControl}
          <button type="button" className="link-btn" onClick={() => setStep(done ? startStep : total)}>
            {done ? 'Rever' : 'Pular para o fim'}
          </button>
        </div>
      }
    />
  );
}

function Pregame({
  champ,
  lineups,
  fixtures,
  name,
}: {
  champ: Champ;
  lineups: Record<string, TeamInput>;
  fixtures: Fixture[];
  name: (id: string | null) => string;
}) {
  const me = useMe();
  if (!fixtures.length) {
    if (champ.campeao) return null;
    return (
      <div className="pregame">
        <h2 className="pregame__title">Fase de liga encerrada</h2>
        <p className="muted">
          {temSemis(champ)
            ? 'Os 4 primeiros disputam as semifinais (1º x 4º e 2º x 3º), em melhor de 3. Os vencedores fazem a final.'
            : 'Os dois primeiros da classificação disputam a final em melhor de 3.'}
        </p>
      </div>
    );
  }
  const mine = fixtures.find((f) => sideFor(f, me) !== undefined) ?? (me === null ? fixtures[0] : undefined);
  if (!mine)
    return champ.rodada > champ.totalRodadas ? (
      <div className="pregame">
        <h2 className="pregame__title">Você ficou fora do mata-mata</h2>
        <p className="muted">Você assiste aos próximos jogos ao vivo, no centro da tela.</p>
      </div>
    ) : (
      <div className="pregame">
        <h2 className="pregame__title">Você folga nesta rodada</h2>
        <p className="muted">Quando a rodada começar, você assiste aos outros jogos ao vivo e vê a tabela mexer.</p>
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
          const chars = l.membros.map((m) => m.char);
          const f = formationOf(l.formacao!, chars);
          return (
            <div key={id} className="next-match__side" data-side={i}>
              <p className="next-match__name with-avatar">
                <Avatar id={id} nome={name(id)} />
                {name(id)} {id === me && <span className="scoreboard__you">você</span>} <span className="muted">{f.nome}</span>
              </p>
              <FormationMap
                slots={slotsFromChars(f, chars)}
                size="mini"
                label={`Time de ${name(id)}`}
              />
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
  const me = useMe();
  // Mais recente primeiro: a rodada atual no topo, as anteriores descendo até a 1ª. As que ainda não começaram ficam no fim, em ordem.
  const atual = Math.min(champ.rodada, champ.totalRodadas);
  const rounds = [
    ...Array.from({ length: atual }, (_, i) => atual - i),
    ...Array.from({ length: champ.totalRodadas - atual }, (_, i) => atual + 1 + i),
  ];

  /** Jogos de uma fase do mata-mata (prefixo 'semi-' ou 'final-'): os já jogados e os que estão rolando. */
  const jogosDe = (prefixo: string) => {
    const lista = new Map<string, { id: string; a: string; b: string }>();
    for (const r of todosOsJogos(champ)) if (r.fixtureId.startsWith(prefixo)) lista.set(r.fixtureId, { id: r.fixtureId, a: r.a, b: r.b });
    for (const m of session) if (m.fixture.id.startsWith(prefixo) && !lista.has(m.fixture.id)) lista.set(m.fixture.id, m.fixture);
    return [...lista.values()];
  };
  const semiGames = champ.semis ? jogosDe('semi-') : [];
  const finalGames = champ.final ? jogosDe('final-') : [];

  function row(f: { id: string; a: string; b: string }) {
    const m = session.find((x) => x.fixture.id === f.id);
    const rec = todosOsJogos(champ).find((r) => r.fixtureId === f.id);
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
          data-mine={sideFor(f, me) !== undefined || undefined}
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
      {champ.semis && (
        <div className="games__round">
          <h3 className="games__label" data-current={!champ.final || undefined}>
            Semifinais · melhor de 3
          </h3>
          {semiGames.length ? (
            <ul className="games">{semiGames.map(row)}</ul>
          ) : (
            <p className="panel__note">
              {champ.semis.map((s) => `${name(s.a)} x ${name(s.b)}`).join(' · ')}, a jogar.
            </p>
          )}
        </div>
      )}
      {rounds.map((n) => (
        <div key={n} className="games__round">
          <h3 className="games__label" data-current={n === champ.rodada || undefined}>
            Rodada {n}
          </h3>
          <ul className="games">{champ.fixtures.filter((f) => f.rodada === n).map(row)}</ul>
        </div>
      ))}
    </section>
  );
}

interface MyTeamProps {
  champ: Champ;
  lineup: TeamInput;
  postura: Stance;
  onPostura: (s: Stance) => void;
  running: boolean;
}

function MyTeamPanel({ champ, lineup, postura, onPostura, running }: MyTeamProps) {
  const me = useMe()!;
  const chars = lineup.membros.map((m) => m.char);
  const f = formationOf(lineup.formacao!, chars);
  const lanes = (['frente', 'tras'] as const).map((linha) => ({
    linha,
    label: linha === 'frente' ? 'Frente' : 'Trás',
    membros: lineup.membros.filter((m) => m.linha === linha),
  }));
  return (
    <section className="panel panel--compact" aria-labelledby="meu-time">
      <h2 id="meu-time" className="panel__title">
        Seu time e tática
      </h2>
      <p className="with-avatar my-team__name">
        <Avatar id={me} nome={entrantName(champ, me)} size="sm" />
        <span>
          {entrantName(champ, me)} <span className="scoreboard__you">você</span>
          <span className="my-team__meta">{f.nome}</span>
        </span>
      </p>

      <fieldset className="field stance stance--compact">
        <legend>Postura</legend>
        <StancePicker value={postura} onChange={onPostura} name="postura-camp" disabled={!!champ.campeao} compact />
      </fieldset>
      <p className="panel__note">
        {running ? 'Vale na próxima rodada da luta.' : 'Pode trocar durante a luta.'}
      </p>

      <div className="my-team__roster" aria-label={`Seu time: ${f.nome}`}>
        {lanes.map((lane) => (
          <div key={lane.linha} className="my-team__lane" data-linha={lane.linha}>
            <span className="my-team__lane-label">{lane.label}</span>
            {lane.membros.length === 0 ? (
              <span className="my-team__empty">Vazio</span>
            ) : (
              <ul className="my-team__list">
                {lane.membros.map((m, idx) => {
                  const src = imageFor(m.char.id);
                  return (
                    <li key={`${m.char.id}-${idx}`} className="my-team__unit" data-classe={m.char.classe}>
                      <span className="my-team__thumb">
                        {src ? <img src={src} alt={m.char.nome} /> : <span aria-hidden="true">{initials(m.char.nome)}</span>}
                      </span>
                      <span className="my-team__unit-name">{m.char.nome}</span>
                      <span className="my-team__unit-cls" aria-hidden="true">
                        <ClassIcon classe={m.char.classe} />
                      </span>
                      <span className="my-team__unit-ovr num">{m.char.ovr}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
