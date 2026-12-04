import { compositionText, formationsFor, getFormation, type TeamSize } from '../engine/formations';
import { FormationMap, FormationPicker, slotsFromOwned } from './field';

interface Props {
  nome: string;
  teamSize: TeamSize;
  value: string;
  onChange: (id: string) => void;
  rivals: { id: string; nome: string; formacao: string }[];
  onContinue: () => void;
}

export function FormationScreen({ nome, teamSize, value, onChange, rivals, onContinue }: Props) {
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
        <button type="button" className="btn" onClick={onContinue}>
          Ir para o leilão
        </button>
      </section>

      <section className="formation__map" aria-labelledby="mapa-titulo">
        <h2 id="mapa-titulo">
          {nome}: {f.nome}
        </h2>
        <p className="muted">{compositionText(f)}</p>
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
