import { CLASSES, displayStats, tierOf, TIER_NAME, type ClassId } from '../engine/classes';
import type { Character } from '../engine/characters';

export function ClassTag({ classe }: { classe: ClassId }) {
  return <span className="tag">{CLASSES[classe].nome}</span>;
}

export function TierTag({ ovr }: { ovr: number }) {
  const tier = tierOf(ovr);
  return (
    <span className="tag" data-tier={tier}>
      {TIER_NAME[tier]}
    </span>
  );
}

const STAT_LABELS = [
  ['vida', 'Vida'],
  ['ataque', 'Ataque'],
  ['defesa', 'Defesa'],
  ['velocidade', 'Velocidade'],
] as const;

/** Os quatro atributos de 0 a 100, cada um com uma barra. */
export function StatBars({ char }: { char: Character }) {
  const s = displayStats(char.classe, char.ovr);
  return (
    <dl className="stats">
      {STAT_LABELS.map(([key, label]) => (
        <div key={key} className="stats__row">
          <dt>{label}</dt>
          <dd>
            <span className="stats__value">{s[key]}</span>
            <span className="meter" aria-hidden="true">
              <span className="meter__fill" style={{ transform: `scaleX(${Math.min(1, s[key] / 100)})` }} />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export const money = (n: number) => `R$${n}`;
