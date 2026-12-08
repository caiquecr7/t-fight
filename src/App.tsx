import { useMemo, useState } from 'react';
import type { AuctionState } from './engine/auction';
import type { Stance, TeamInput } from './engine/battle';
import { autoAuction, BOT_NAMES, botFormation } from './engine/bots';
import { formationOf, formationsFor, lineupFrom, LIVRE } from './engine/formations';
import { hashSeed, mulberry32 } from './engine/rng';
import { createChamp, ME, type Champ } from './game';
import { AuctionScreen, type Person } from './ui/AuctionScreen';
import { AvatarContext, botAvatars, type AvatarMap } from './ui/avatar';
import { CartasScreen } from './ui/CartasScreen';
import { ChampionshipScreen } from './ui/ChampionshipScreen';
import { FormationScreen } from './ui/FormationScreen';
import { Lobby, type RoomSetup } from './ui/Lobby';
import { navigate } from './online/route';
import { getPool } from './online/pool';
import { Topbar } from './ui/Topbar';

type Phase = 'sala' | 'formacao' | 'leilao' | 'cartas' | 'campeonato';

const STEPS: { id: Phase; label: string }[] = [
  { id: 'sala', label: 'Sala' },
  { id: 'formacao', label: 'Formação' },
  { id: 'leilao', label: 'Leilão' },
  { id: 'cartas', label: 'Cartas' },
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
  const [avatars, setAvatars] = useState<AvatarMap>({});

  const lineups = useMemo(() => {
    const out: Record<string, TeamInput> = {};
    if (!auction) return out;
    for (const p of auction.players) {
      const chars = p.time.map((o) => o.char);
      const formacao = formationOf(p.id === ME ? myFormation : p.formacao, chars);
      out[p.id] = lineupFrom(p.nome, chars, formacao, p.id === ME ? myStance : 'equilibrada');
    }
    return out;
  }, [auction, myFormation, myStance]);

  function startRoom(setup: RoomSetup, pularLeilao = false) {
    const rng = mulberry32(hashSeed(`${setup.nome}:${Date.now()}`));
    const livre = setup.modo === 'livre';
    const bots = BOT_NAMES.slice(0, setup.total - 1).map((nome, i) => ({ id: `bot${i}`, nome, bot: true, formacao: livre ? LIVRE : botFormation(setup.teamSize, rng) }));
    const mine = livre ? LIVRE : formationsFor(setup.teamSize)[0].id;
    const icons = botAvatars(bots.length, setup.avatar);
    setRoom(setup);
    setMyFormation(mine);
    const everyone = [{ id: ME, nome: setup.nome, bot: false, formacao: mine }, ...bots];
    setPeople(everyone);
    setAvatars(Object.fromEntries([[ME, setup.avatar], ...bots.map((b, i) => [b.id, icons[i]])]));
    // Sem formação não há tela de escolha antes do leilão.
    if (pularLeilao) skipAuction(setup, everyone);
    else setPhase(livre ? 'leilao' : 'formacao');
  }

  /** Modo teste: resolve o leilão na hora (todos jogam como bot) e vai direto para as cartas. */
  function skipAuction(setup: RoomSetup, everyone: Person[]) {
    const final = autoAuction(setup.teamSize, everyone, getPool(), hashSeed(`${setup.nome}:teste:${Date.now()}`), setup.modo);
    setAuction(final);
    setMyFormation(final.players.find((p) => p.id === ME)!.formacao);
    setPhase('cartas');
  }

  /** Time fechado (leilão + cartas): vai para o campeonato, onde só a postura muda. */
  function goChampionship(a: AuctionState) {
    setChamp(createChamp(a.players.map((p) => ({ id: p.id, nome: p.nome }))));
    setPhase('campeonato');
  }

  function newGame() {
    setPhase('sala');
    setRoom(null);
    setPeople([]);
    setAuction(null);
    setChamp(null);
    setMyStance('equilibrada');
  }

  const current = STEPS.findIndex((s) => s.id === phase);

  return (
    <AvatarContext.Provider value={avatars}>
      <Topbar
        current={current}
        semFormacao={room?.modo === 'livre'}
        onHome={() => (phase === 'sala' ? navigate('/') : newGame())}
        homeLabel={phase === 'sala' ? 'T-Fight, voltar para o início' : 'T-Fight, voltar para a sala e começar outra partida'}
      />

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
            onSkipAuction={() => skipAuction(room, people)}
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
            onContinue={() => auction && setPhase('cartas')}
          />
        )}
        {phase === 'cartas' && auction && (
          <CartasScreen
            auction={auction}
            onDone={(players) => {
              const final = { ...auction, players };
              setAuction(final);
              goChampionship(final);
            }}
          />
        )}
        {phase === 'campeonato' && champ && (
          <ChampionshipScreen
            champ={champ}
            lineups={lineups}
            onChange={setChamp}
            postura={myStance}
            onPostura={setMyStance}
            onNewGame={newGame}
          />
        )}
      </main>
    </AvatarContext.Provider>
  );
}
