import type { AuctionState } from '../engine/auction';
import { RULES, type Stance } from '../engine/battle';
import { formationsFor, getFormation, placeTeam } from '../engine/formations';
import { Avatar } from './avatar';
import { FormationMap, FormationPicker, slotsFromChars, slotsFromOwned } from './field';
import { useMe } from './me';
import type { ReactNode } from 'react';

interface Props {
  auction: AuctionState;
  formacao: string;
  postura: Stance;
  onChange: (formacao: string, postura: Stance) => void;
  started: boolean;
  onContinue: () => void;
  /** Texto do botão principal (no online: "Estou pronto"). */
  continueLabel?: string;
  /** Aviso embaixo do botão (prazo, quem já está pronto). */
  note?: ReactNode;
}

const pctText = (m: number) => (m === 1 ? 'normal' : `${m > 1 ? '+' : ''}${Math.round((m - 1) * 100)}%`);

export const STANCES: { id: Stance; nome: string }[] = [
  { id: 'agressiva', nome: 'Agressiva' },
  { id: 'equilibrada', nome: 'Equilibrada' },
  { id: 'defensiva', nome: 'Defensiva' },
];

export function stanceHint(s: Stance) {
  const r = RULES.stance[s];
  return `Dano causado ${pctText(r.dealt)}, recebido ${pctText(r.taken)}`;
}

export function StancePicker({ value, onChange, name, disabled }: { value: Stance; onChange: (s: Stance) => void; name: string; disabled?: boolean }) {
  return (
    <div className="stance__options">
      {STANCES.map((s) => (
        <label key={s.id} className="stance__option">
          <input type="radio" name={name} value={s.id} checked={value === s.id} disabled={disabled} onChange={() => onChange(s.id)} />
          <span className="stance__name">{s.nome}</span>
          <span className="stance__hint">{stanceHint(s.id)}</span>
        </label>
      ))}
    </div>
  );
}

export function TeamSetup({ auction, formacao, postura, onChange, started, onContinue, continueLabel, note }: Props) {
  const meId = useMe();
  const me = auction.players.find((p) => p.id === meId)!;
  const chars = me.time.map((o) => o.char);
  const f = getFormation(formacao);
  const out = (id: string) => placeTeam(chars, getFormation(id)).filter((p) => p.foraDePosicao).length;

  return (
    <div className="setup">
      <section className="setup__main" aria-labelledby="time-titulo">
        <h1 id="time-titulo" className="display">
          Monte o time
        </h1>
        <p className="setup__lead">
          A frente apanha primeiro; quem fica atrás só é atacado quando a frente cai, ou por Assassinos e Magos. Lutador fora da vaga da
          própria classe joga com 90% do OVR.
        </p>
        <FormationMap slots={slotsFromChars(f, chars)} size="full" label={`Seu time na formação ${f.nome}`} />

        <fieldset className="field">
          <legend>Formação</legend>
          <FormationPicker
            formations={formationsFor(auction.config.teamSize)}
            value={formacao}
            name="formacao-time"
            onChange={(id) => onChange(id, postura)}
            blocked={() => null}
          />
          <p className="field__help">
            {out(formacao) ? `${out(formacao)} lutador(es) fora de posição nesta formação.` : 'Todos na vaga da própria classe.'}
          </p>
        </fieldset>

        <fieldset className="field stance">
          <legend>Postura do time</legend>
          <StancePicker value={postura} onChange={(s) => onChange(formacao, s)} name="postura" />
        </fieldset>

        <button type="button" className="btn" onClick={onContinue}>
          {continueLabel ?? (started ? 'Voltar ao campeonato' : 'Começar campeonato')}
        </button>
        {note}
      </section>

      <aside className="setup__rivals" aria-labelledby="rivais-titulo">
        <h2 id="rivais-titulo">Rivais</h2>
        <ul className="room-list">
          {auction.players
            .filter((p) => p.id !== meId)
            .map((p) => {
              const rf = getFormation(p.formacao);
              const avg = Math.round(p.time.reduce((s, o) => s + o.char.ovr, 0) / Math.max(1, p.time.length));
              return (
                <li key={p.id} className="room-list__item">
                  <div className="room-list__head">
                    <Avatar id={p.id} nome={p.nome} />
                    <span className="room-list__name">{p.nome}</span>
                    <span className="muted">
                      {rf.nome}, OVR médio {avg}
                    </span>
                  </div>
                  <FormationMap slots={slotsFromOwned(rf, p.time)} size="mini" label={`Time de ${p.nome}`} />
                </li>
              );
            })}
        </ul>
      </aside>
    </div>
  );
}
