import type { ReactNode } from 'react';
import { compositionText, formationsFor, getFormation, type TeamSize } from '../engine/formations';
import { Avatar } from './avatar';
import { FormationMap, FormationPicker, slotsFromOwned } from './field';
import { useMe } from './me';

interface Props {
  nome: string;
  teamSize: TeamSize;
  value: string;
  onChange: (id: string) => void;
  rivals: { id: string; nome: string; formacao: string }[];
  onContinue: () => void;
  /** Texto do botão principal (no online: "Estou pronto"). */
  continueLabel?: string;
  /** Modo teste: pula o leilão (resolvido na hora pelos bots). Só no treino. */
  onSkipAuction?: () => void;
  /** Aviso embaixo dos botões (prazo da fase, quem já está pronto). */
  note?: ReactNode;
}

export function FormationScreen({ nome, teamSize, value, onChange, rivals, onContinue, continueLabel = 'Ir para o leilão', onSkipAuction, note }: Props) {
  const me = useMe();
  const f = getFormation(value);
  return (
    <div className="formation">
      <section className="formation__pick" aria-labelledby="form-titulo">
        <h1 id="form-titulo" className="display">
          Escolha a formação
        </h1>
        <p className="formation__lead">
          Cada vaga aceita uma classe. No leilão você dá lance em qualquer lutador, enquanto o time não estiver completo; quem fica numa
          vaga de outra classe joga com 90% do OVR. Dá para trocar de formação durante o leilão.
        </p>
        <FormationPicker formations={formationsFor(teamSize)} value={value} onChange={onChange} name="formacao" />
        <div className="formation__actions">
          <button type="button" className="btn" onClick={onContinue}>
            {continueLabel}
          </button>
          {onSkipAuction && (
            <button type="button" className="link-btn" onClick={onSkipAuction}>
              Modo teste: pular o leilão
            </button>
          )}
        </div>
        {note}
      </section>

      <section className="formation__map" aria-labelledby="mapa-titulo">
        <h2 id="mapa-titulo" className="with-avatar">
          {me && <Avatar id={me} nome={nome} />}
          {nome}: {f.nome}
        </h2>
        <p className="muted">{compositionText(f)}. Passe o mouse no nome de uma classe para ver o que ela faz.</p>
        <FormationMap slots={slotsFromOwned(f, [])} size="full" label={`Mapa da formação ${f.nome}`} />
      </section>

      <FormationsAside title="Formações da sala" players={rivals} />
    </div>
  );
}

/** Formações de cada participante (rivais no jogo; todos, para quem assiste). */
export function FormationsAside({ title, players }: { title: string; players: { id: string; nome: string; formacao: string; status?: string }[] }) {
  return (
    <aside className="formation__rivals" aria-labelledby="rivais-form">
      <h2 id="rivais-form">{title}</h2>
      <ul className="room-list">
        {players.map((r) => {
          const rf = getFormation(r.formacao);
          return (
            <li key={r.id} className="room-list__item">
              <div className="room-list__head">
                <Avatar id={r.id} nome={r.nome} />
                <span className="room-list__name">{r.nome}</span>
                {r.status && <span className="room-list__state">{r.status}</span>}
                <span className="muted">{rf.nome}</span>
              </div>
              <FormationMap slots={slotsFromOwned(rf, [])} size="mini" label={`Formação de ${r.nome}`} />
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
