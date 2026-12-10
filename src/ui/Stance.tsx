import { RULES, type Stance } from '../engine/battle';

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

function stanceShortHint(s: Stance) {
  const r = RULES.stance[s];
  return r.dealt === 1 ? 'Normal' : `${pctText(r.dealt)} / ${pctText(r.taken)}`;
}

export function StancePicker({
  value,
  onChange,
  name,
  disabled,
  compact,
}: {
  value: Stance;
  onChange: (s: Stance) => void;
  name: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <div className="stance__options">
      {STANCES.map((s) => (
        <label key={s.id} className="stance__option" title={compact ? stanceHint(s.id) : undefined}>
          <input type="radio" name={name} value={s.id} checked={value === s.id} disabled={disabled} onChange={() => onChange(s.id)} />
          <span className="stance__name">{s.nome}</span>
          <span className="stance__hint">{compact ? stanceShortHint(s.id) : stanceHint(s.id)}</span>
        </label>
      ))}
    </div>
  );
}
