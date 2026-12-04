import type { Stance, TeamInput } from '../engine/battle';
import { standings, type MatchRecord } from '../engine/championship';
import { getFormation } from '../engine/formations';
import { entrantName, leagueOver, ME, playFinalGame, playRound, startFinal, type Champ } from '../game';
import { FormationMap, slotsFromChars } from './field';
import { Confetti, Toasts, useToasts } from './fx';
import { StancePicker } from './TeamSetup';

interface Props {
  champ: Champ;
  lineups: Record<string, TeamInput>;
  onChange: (c: Champ) => void;
  postura: Stance;
  onPostura: (p: Stance) => void;
  onEditTeam: () => void;
  onWatch: (r: MatchRecord) => void;
  onNewGame: () => void;
}

export function ChampionshipScreen({ champ, lineups, onChange, postura, onPostura, onEditTeam, onWatch, onNewGame }: Props) {
  const { toasts, push } = useToasts();
  const table = standings(champ.entrants, champ.records);
  const over = leagueOver(champ);
  const name = (id: string | null) => (id === ME ? `${entrantName(champ, id)} (você)` : entrantName(champ, id));
  const lastRound = champ.rodada - 1;
  const lastFixtures = champ.fixtures.filter((f) => f.rodada === lastRound);
  const resultOf = (fixtureId: string) => champ.records.find((r) => r.fixtureId === fixtureId);

  /** Próxima luta do jogador (liga ou final). */
  const nextFixture = !over ? champ.fixtures.find((f) => f.rodada === champ.rodada && (f.a === ME || f.b === ME)) : null;
  const nextOpponent = nextFixture
    ? nextFixture.a === ME
      ? nextFixture.b
      : nextFixture.a
    : champ.final && !champ.campeao && (champ.final.a === ME || champ.final.b === ME)
      ? champ.final.a === ME
        ? champ.final.b
        : champ.final.a
      : null;

  function announce(records: MatchRecord[]) {
    const mine = records.find((r) => r.a === ME || r.b === ME);
    if (!mine) return push('Rodada jogada', 'Você folgou nesta rodada.', 'info');
    const opp = name(mine.a === ME ? mine.b : mine.a);
    if (mine.vencedor === ME) push('Vitória!', `Você venceu ${opp}. +3 pontos.`);
    else if (mine.vencedor === null) push('Empate', `Contra ${opp}. +1 ponto.`, 'info');
    else push('Derrota', `${opp} venceu esta.`, 'alerta');
  }

  let action: { label: string; run: () => void } | null = null;
  if (!over)
    action = {
      label: `Jogar rodada ${champ.rodada} de ${champ.totalRodadas}`,
      run: () => {
        const next = playRound(champ, lineups);
        onChange(next);
        announce(next.records.slice(champ.records.length));
      },
    };
  else if (!champ.final) action = { label: 'Ir para a final', run: () => onChange(startFinal(champ)) };
  else if (!champ.campeao)
    action = {
      label: `Jogar jogo ${champ.final.records.length + 1} da final`,
      run: () => {
        const next = playFinalGame(champ, lineups);
        onChange(next);
        if (next.final!.a === ME || next.final!.b === ME) announce(next.final!.records.slice(-1));
        if (next.campeao === ME) push('Campeão!', 'O título é seu.');
      },
    };

  return (
    <div className="champ">
      <Toasts toasts={toasts} />
      {champ.campeao && <Confetti />}

      <div className="champ__head">
        <h1 className="display">{champ.campeao ? 'Temos campeão' : champ.final ? 'Final' : 'Campeonato'}</h1>
        {action ? (
          <button type="button" className="btn" onClick={action.run}>
            {action.label}
          </button>
        ) : (
          <button type="button" className="btn" onClick={onNewGame}>
            Nova partida
          </button>
        )}
      </div>

      {champ.campeao && (
        <p className="champion-band" role="status">
          {name(champ.campeao)} leva o título.
        </p>
      )}

      {nextOpponent && (
        <section className="next-match" aria-labelledby="proxima-luta">
          <h2 id="proxima-luta">
            Sua próxima luta: você x {name(nextOpponent)}
          </h2>
          <div className="next-match__maps">
            {[ME, nextOpponent].map((id) => {
              const l = lineups[id];
              const f = getFormation(l.formacao!);
              return (
                <div key={id} className="next-match__side" data-side={id === ME ? 0 : 1}>
                  <p className="next-match__name">
                    {name(id)} <span className="muted">{f.nome}</span>
                  </p>
                  <FormationMap slots={slotsFromChars(f, l.membros.map((m) => m.char))} size="mini" label={`Time de ${name(id)}`} />
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="champ__grid">
        <section className="table-wrap" aria-labelledby="tabela-titulo">
          <h2 id="tabela-titulo">Tabela</h2>
          <table className="table">
            <thead>
              <tr>
                <th scope="col" className="num">#</th>
                <th scope="col">Time</th>
                <th scope="col" className="num">Pts</th>
                <th scope="col" className="num">J</th>
                <th scope="col" className="num">V</th>
                <th scope="col" className="num">E</th>
                <th scope="col" className="num">D</th>
                <th scope="col" className="num">Vivos</th>
                <th scope="col" className="num">PV</th>
              </tr>
            </thead>
            <tbody>
              {table.map((s, i) => (
                <tr key={s.id} aria-current={s.id === ME ? 'true' : undefined}>
                  <td className="num">{i + 1}</td>
                  <th scope="row">{name(s.id)}</th>
                  <td className="num">{s.pts}</td>
                  <td className="num">{s.j}</td>
                  <td className="num">{s.v}</td>
                  <td className="num">{s.e}</td>
                  <td className="num">{s.d}</td>
                  <td className="num">{s.vivos}</td>
                  <td className="num">{s.pv}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="field__help">Vitória 3, empate 1. Desempate: lutadores vivos, depois PV restante. Os 2 primeiros fazem a final.</p>
        </section>

        <div className="champ__side">
          {champ.final ? (
            <section aria-labelledby="final-titulo">
              <h2 id="final-titulo">
                Final: {name(champ.final.a)} x {name(champ.final.b)}
              </h2>
              <p className="muted">Melhor de 3.</p>
              <MatchList records={champ.final.records} name={name} onWatch={onWatch} empty="Nenhum jogo da final ainda." />
            </section>
          ) : (
            <section aria-labelledby="rodada-titulo">
              <h2 id="rodada-titulo">{lastRound >= 1 ? `Resultados da rodada ${lastRound}` : 'Rodada 1'}</h2>
              {lastRound >= 1 ? (
                <MatchList
                  records={lastFixtures.map((f) => resultOf(f.id)).filter((r): r is MatchRecord => !!r)}
                  name={name}
                  onWatch={onWatch}
                  empty=""
                />
              ) : (
                <ul className="matches">
                  {champ.fixtures
                    .filter((f) => f.rodada === 1)
                    .map((f) => (
                      <li key={f.id} className="matches__row">
                        <span>
                          {name(f.a)} x {name(f.b)}
                        </span>
                        <span className="muted">a jogar</span>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          )}

          <fieldset className="field stance stance--compact">
            <legend>Sua postura na próxima luta</legend>
            <StancePicker value={postura} onChange={onPostura} name="postura-camp" disabled={!!champ.campeao} />
          </fieldset>
          <button type="button" className="btn btn--secondary" onClick={onEditTeam} disabled={!!champ.campeao}>
            Mudar formação
          </button>
        </div>
      </div>
    </div>
  );
}

function MatchList({
  records,
  name,
  onWatch,
  empty,
}: {
  records: MatchRecord[];
  name: (id: string | null) => string;
  onWatch: (r: MatchRecord) => void;
  empty: string;
}) {
  if (!records.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="matches">
      {records.map((r) => (
        <li key={r.fixtureId} className="matches__row" data-mine={r.a === ME || r.b === ME || undefined}>
          <span>
            {name(r.a)} <span className="num">{r.vivos[0]}</span> x <span className="num">{r.vivos[1]}</span> {name(r.b)}
          </span>
          <span className="muted">{r.vencedor ? `vence ${name(r.vencedor)}` : 'empate'}</span>
          <button type="button" className="link-btn" onClick={() => onWatch(r)}>
            Ver luta
          </button>
        </li>
      ))}
    </ul>
  );
}
