import { useMemo, useState } from 'react';
import type { AuctionState } from './engine/auction';
import type { Stance, TeamInput } from './engine/battle';
import { BOT_NAMES, botFormation } from './engine/bots';
import type { MatchRecord } from './engine/championship';
import { formationsFor, getFormation, lineupFrom } from './engine/formations';
import { hashSeed, mulberry32 } from './engine/rng';
import { createChamp, ME, type Champ } from './game';
import { AuctionScreen, type Person } from './ui/AuctionScreen';
import { BattleView } from './ui/BattleView';
import { ChampionshipScreen } from './ui/ChampionshipScreen';
import { FormationScreen } from './ui/FormationScreen';
import { Lobby, type RoomSetup } from './ui/Lobby';
import { TeamSetup } from './ui/TeamSetup';

type Phase = 'sala' | 'formacao' | 'leilao' | 'time' | 'campeonato';

const STEPS: { id: Phase; label: string }[] = [
  { id: 'sala', label: 'Sala' },
  { id: 'formacao', label: 'Formação' },
  { id: 'leilao', label: 'Leilão' },
  { id: 'time', label: 'Time' },
  { id: 'campeonato', label: 'Campeonato' },
];

export function App() {
  const [phase, setPhase] = useState<Phase>('sala');
  const [room, setRoom] = useState<RoomSetup | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [auction, setAuction] = useState<AuctionState | null>(null);
  const [myFormation, setMyFormation] = useState('');
  const [myStance, setMyStance] = useState<Stance>('equilibrada');
  const [champ, setChamp] = useState<Champ | null>(null);
  const [watching, setWatching] = useState<MatchRecord | null>(null);

  const lineups = useMemo(() => {
    const out: Record<string, TeamInput> = {};
    if (!auction) return out;
    for (const p of auction.players) {
      const chars = p.time.map((o) => o.char);
      out[p.id] =
        p.id === ME ? lineupFrom(p.nome, chars, getFormation(myFormation), myStance) : lineupFrom(p.nome, chars, getFormation(p.formacao), 'equilibrada');
    }
    return out;
  }, [auction, myFormation, myStance]);

  function startRoom(setup: RoomSetup) {
    const rng = mulberry32(hashSeed(`${setup.nome}:${Date.now()}`));
    const bots = BOT_NAMES.slice(0, setup.total - 1).map((nome, i) => ({ id: `bot${i}`, nome, bot: true, formacao: botFormation(setup.teamSize, rng) }));
    const mine = formationsFor(setup.teamSize)[0].id;
    setRoom(setup);
    setMyFormation(mine);
    setPeople([{ id: ME, nome: setup.nome, bot: false, formacao: mine }, ...bots]);
    setPhase('formacao');
  }

  function newGame() {
    setPhase('sala');
    setRoom(null);
    setPeople([]);
    setAuction(null);
    setChamp(null);
    setWatching(null);
    setMyStance('equilibrada');
  }

  const current = STEPS.findIndex((s) => s.id === phase);

  return (
    <>
      <header className="topbar">
        <div className="topbar__inner">
          <button type="button" className="wordmark" onClick={newGame} aria-label="T-Fight, voltar para a sala e começar outra partida">
            T-Fight
          </button>
          <ol className="steps" aria-label="Etapas da partida">
            {STEPS.map((s, i) => (
              <li key={s.id} className="steps__item" aria-current={i === current ? 'step' : undefined}>
                {s.label}
              </li>
            ))}
          </ol>
        </div>
      </header>

      <main className="screen">
        {phase === 'sala' && <Lobby onStart={startRoom} />}
        {phase === 'formacao' && room && (
          <FormationScreen
            nome={room.nome}
            teamSize={room.teamSize}
            value={myFormation}
            onChange={(id) => {
              setMyFormation(id);
              setPeople((ps) => ps.map((p) => (p.id === ME ? { ...p, formacao: id } : p)));
            }}
            rivals={people.filter((p) => p.id !== ME)}
            onContinue={() => setPhase('leilao')}
          />
        )}
        {phase === 'leilao' && room && (
          <AuctionScreen
            room={room}
            people={people}
            onDone={(final) => {
              setAuction(final);
              setMyFormation(final.players.find((p) => p.id === ME)!.formacao);
            }}
            onContinue={() => setPhase('time')}
          />
        )}
        {phase === 'time' && auction && (
          <TeamSetup
            auction={auction}
            formacao={myFormation}
            postura={myStance}
            onChange={(f, s) => {
              setMyFormation(f);
              setMyStance(s);
            }}
            started={champ !== null}
            onContinue={() => {
              if (!champ) setChamp(createChamp(auction.players.map((p) => ({ id: p.id, nome: p.nome }))));
              setPhase('campeonato');
            }}
          />
        )}
        {phase === 'campeonato' && champ && !watching && (
          <ChampionshipScreen
            champ={champ}
            lineups={lineups}
            onChange={setChamp}
            postura={myStance}
            onPostura={setMyStance}
            onEditTeam={() => setPhase('time')}
            onWatch={setWatching}
            onNewGame={newGame}
          />
        )}
        {phase === 'campeonato' && watching && <BattleView record={watching} onClose={() => setWatching(null)} />}
      </main>
    </>
  );
}
