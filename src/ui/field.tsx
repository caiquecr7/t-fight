// Peças visuais do campo de batalha: retrato, card por classe, mapa da formação e escolha de formação.

import type { Owned } from '../engine/auction';
import { CLASSES, type ClassId } from '../engine/classes';
import type { Character } from '../engine/characters';
import { compositionText, placeTeam, type Formation, type Slot } from '../engine/formations';
import { imageFor } from './images';

function initials(nome: string): string {
  const words = nome.split(/\s+/).filter((w) => /\p{L}/u.test(w[0] ?? ''));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase();
}

export type PortraitSize = 'xl' | 'md' | 'sm' | 'xs';

export function Portrait({ char, size }: { char: Character; size: PortraitSize }) {
  const src = imageFor(char.id);
  return (
    <span className={`portrait portrait--${size}`} data-classe={char.classe}>
      {src ? (
        <img src={src} alt="" width="240" height="240" loading={size === 'xl' ? 'eager' : 'lazy'} fetchPriority={size === 'xl' ? 'high' : 'auto'} />
      ) : (
        <span className="portrait__mono" aria-hidden="true">
          {initials(char.nome)}
        </span>
      )}
    </span>
  );
}

export function ClassTag({ classe }: { classe: ClassId }) {
  return (
    <span className="class-tag" data-classe={classe}>
      {CLASSES[classe].nome}
    </span>
  );
}

const LINE_NAME = { frente: 'Frente', tras: 'Trás' } as const;

export interface MapSlot {
  slot: Slot;
  char: Character | null;
  foraDePosicao?: boolean;
  reserva?: boolean;
  preco?: number;
}

export function slotsFromOwned(f: Formation, owned: Owned[]): MapSlot[] {
  return f.slots.map((slot, i) => {
    const o = owned.find((x) => x.slot === i);
    return { slot, char: o?.char ?? null, reserva: o?.reserva, preco: o?.preco, foraDePosicao: !!o && o.char.classe !== slot.classe };
  });
}

export function slotsFromChars(f: Formation, chars: Character[]): MapSlot[] {
  return placeTeam(chars, f).map((p) => ({ slot: p.slot, char: p.char, foraDePosicao: p.foraDePosicao }));
}

interface MapProps {
  slots: MapSlot[];
  size: 'full' | 'mini';
  /** Destaca as vagas livres dessa classe (onde o lote atual pode entrar). */
  highlight?: ClassId | null;
  label: string;
}

/** O campo: a linha da frente em cima (mais perto do inimigo), a de trás embaixo. */
export function FormationMap({ slots, size, highlight, label }: MapProps) {
  const lanes = (['frente', 'tras'] as const).map((linha) => ({
    linha,
    items: slots.map((s, i) => ({ ...s, i })).filter((s) => s.slot.linha === linha),
  }));
  return (
    <div className={`field-map field-map--${size}`} role="group" aria-label={label}>
      {lanes.map((lane) => (
        <div key={lane.linha} className="lane" data-linha={lane.linha}>
          <span className="lane__name">{LINE_NAME[lane.linha]}</span>
          <div className="lane__slots">
            {lane.items.length === 0 && <span className="lane__empty">Ninguém nesta linha</span>}
            {lane.items.map((s) =>
              s.char ? (
                <FilledSlot key={s.i} s={s} size={size} />
              ) : (
                <div
                  key={s.i}
                  className="slot slot--empty"
                  data-classe={s.slot.classe}
                  data-eligible={highlight === s.slot.classe || undefined}
                >
                  <span className="slot__class">{CLASSES[s.slot.classe].nome}</span>
                  {size === 'full' && <span className="slot__hint">vaga livre</span>}
                </div>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function FilledSlot({ s, size }: { s: MapSlot; size: 'full' | 'mini' }) {
  const c = s.char!;
  return (
    <div className="slot slot--filled card" data-classe={c.classe} data-out={s.foraDePosicao || undefined}>
      <Portrait char={c} size={size === 'full' ? 'md' : 'xs'} />
      <span className="card__name">{c.nome}</span>
      {size === 'full' && (
        <span className="card__meta">
          <span>{CLASSES[c.classe].nome}</span>
          <span className="num">OVR {c.ovr}</span>
        </span>
      )}
      {size === 'full' && (s.foraDePosicao || s.reserva) && (
        <span className="card__flag">{s.foraDePosicao ? `Fora de posição, OVR ${Math.round(c.ovr * 0.9)}` : 'Reserva'}</span>
      )}
    </div>
  );
}

interface PickerProps {
  formations: Formation[];
  value: string;
  onChange: (id: string) => void;
  /** Motivo para não poder escolher (ou null). */
  blocked?: (f: Formation) => string | null;
  name: string;
}

export function FormationPicker({ formations, value, onChange, blocked, name }: PickerProps) {
  return (
    <div className="picker" role="radiogroup" aria-label="Formações">
      {formations.map((f) => {
        const reason = blocked?.(f) ?? null;
        return (
          <label key={f.id} className="picker__option" data-blocked={reason ? true : undefined}>
            <input type="radio" name={name} value={f.id} checked={value === f.id} disabled={!!reason} onChange={() => onChange(f.id)} />
            <span className="picker__name">{f.nome}</span>
            <span className="picker__chips">
              {f.slots.map((sl, i) => (
                <span key={i} className="chip" data-classe={sl.classe} title={`${CLASSES[sl.classe].nome}, ${LINE_NAME[sl.linha].toLowerCase()}`}>
                  {CLASSES[sl.classe].nome.slice(0, 1)}
                </span>
              ))}
            </span>
            <span className="picker__comp">{reason ?? compositionText(f)}</span>
          </label>
        );
      })}
    </div>
  );
}
