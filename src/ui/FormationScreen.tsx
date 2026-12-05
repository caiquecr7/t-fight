import { compositionText, formationsFor, getFormation, type TeamSize } from '../engine/formations';
import { ME } from '../game';
import { Avatar } from './avatar';
import { FormationMap, FormationPicker, slotsFromOwned } from './field';

interface Props {
  nome: string;
  teamSize: TeamSize;
  value: string;
  onChange: (id: string) => void;
  rivals: { id: string; nome: string; formacao: string }[];
  onContinue: () => void;
  /** Modo teste: pula o leilão (resolvido na hora pelos bots). */
  onSkipAuction: () => void;
}

export function FormationScreen({ nome, teamSize, value, onChange, rivals, onContinue, onSkipAuction }: Props) {
  const f = getFormation(value);
  return (
    <div className="formation">
      <section className="formation__pick" aria-labelledby="form-titulo">
        <h1 id="form-titulo" className="display">
          Escolha a formação
        </h1>
        <p className="formation__lead">
          Cada vaga aceita uma classe. No leilão, você só dá lance em quem cabe numa vaga livre. Dá para trocar de formação durante o
          leilão, se os já comprados couberem.
        </p>
        <FormationPicker formations={formationsFor(teamSize)} value={value} onChange={onChange} name="formacao" />
        <div className="formation__actions">
          <button type="button" className="btn" onClick={onContinue}>
            Ir para o leilão
          </button>
          <button type="button" className="link-btn" onClick={onSkipAuction}>
            Modo teste: pular o leilão
          </button>
        </div>
      </section>

      <section className="formation__map" aria-labelledby="mapa-titulo">
        <h2 id="mapa-titulo" className="with-avatar">
          <Avatar id={ME} nome={nome} />
          {nome}: {f.nome}
        </h2>
        <p className="muted">{compositionText(f)}. Passe o mouse no nome de uma classe para ver o que ela faz.</p>
        <FormationMap slots={slotsFromOwned(f, [])} size="full" label={`Mapa da formação ${f.nome}`} />
      </section>

      <aside className="formation__rivals" aria-labelledby="rivais-form">
        <h2 id="rivais-form">Formações da sala</h2>
        <ul className="room-list">
          {rivals.map((r) => {
            const rf = getFormation(r.formacao);
            return (
              <li key={r.id} className="room-list__item">
                <div className="room-list__head">
                  <Avatar id={r.id} nome={r.nome} />
                  <span className="room-list__name">{r.nome}</span>
                  <span className="muted">{rf.nome}</span>
                </div>
                <FormationMap slots={slotsFromOwned(rf, [])} size="mini" label={`Formação de ${r.nome}`} />
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
