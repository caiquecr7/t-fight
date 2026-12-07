// Peças visuais do campo de batalha: retrato, card por classe, mapa da formação e escolha de formação.

import type { Owned } from '../engine/auction';
import { CLASSES, type ClassId } from '../engine/classes';
import type { Character } from '../engine/characters';
import { linhaDa, type Line } from '../engine/battle';
import { compositionParts, compositionText, formacaoLivre, getFormation, LIVRE, placeTeam, type Formation } from '../engine/formations';
import { imageFor } from './images';
import { Photo } from './photo';

export function initials(nome: string): string {
  const words = nome.split(/\s+/).filter((w) => /\p{L}/u.test(w[0] ?? ''));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase();
}

export type PortraitSize = 'xl' | 'md' | 'sm' | 'xs';

export function Portrait({ char, size }: { char: Character; size: PortraitSize }) {
  const src = imageFor(char.id);
  return (
    <span className={`portrait portrait--${size}`} data-classe={char.classe}>
      {src ? (
        <Photo src={src} nome={char.nome} zoom={false} priority={size === 'xl'} />
      ) : (
        <span className="portrait__mono" aria-hidden="true">
          {initials(char.nome)}
        </span>
      )}
    </span>
  );
}

/** Nome da classe com uma dica curta do que ela faz (aparece ao passar o mouse ou focar). */
export function ClassName({ classe, className, label, focusable = true }: { classe: ClassId; className?: string; label?: string; focusable?: boolean }) {
  const c = CLASSES[classe];
  return (
    <span className={`class-tip ${className ?? ''}`} data-classe={classe} tabIndex={focusable ? 0 : undefined}>
      {label ?? c.nome}
      <span className="class-tip__bubble" role="tooltip">
        <strong>{c.nome}.</strong> {c.resumo}
      </span>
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

const LINE_NAME = { frente: 'Frente', tras: 'Trás', vaga: 'Livre' } as const;

export interface MapSlot {
  /** Modo sem formação: vaga ainda sem lutador não tem classe nem linha ('vaga'). */
  slot: { classe: ClassId | null; linha: Line | 'vaga' };
  char: Character | null;
  foraDePosicao?: boolean;
  tirica?: boolean;
  preco?: number;
}

export function slotsFromOwned(f: Formation, owned: Owned[]): MapSlot[] {
  return f.slots.map((slot, i) => {
    const o = owned.find((x) => x.slot === i);
    // Fora de posição, o lutador aparece na linha da classe dele, não na da vaga que ocupa.
    return { slot: o ? { ...slot, linha: linhaDa(o.char.classe) } : slot, char: o?.char ?? null, tirica: o?.tirica, preco: o?.preco, foraDePosicao: !!o && o.char.classe !== slot.classe };
  });
}

export function slotsFromChars(f: Formation, chars: Character[]): MapSlot[] {
  return placeTeam(chars, f).map((p) => ({ slot: p.slot, char: p.char, foraDePosicao: p.foraDePosicao }));
}

/** Mapa de um time no leilão, com ou sem formação. */
export function mapSlots(formacao: string, owned: Owned[], size: number): MapSlot[] {
  if (formacao !== LIVRE) return slotsFromOwned(getFormation(formacao), owned);
  const f = formacaoLivre(owned.map((o) => o.char));
  const cheias: MapSlot[] = owned.map((o, i) => ({ slot: f.slots[i], char: o.char, tirica: o.tirica, preco: o.preco }));
  const vazias: MapSlot[] = Array.from({ length: size - owned.length }, () => ({ slot: { classe: null, linha: 'vaga' }, char: null }));
  return [...cheias, ...vazias];
}

interface MapProps {
  slots: MapSlot[];
  size: 'full' | 'mini';
  /** Destaca as vagas livres dessa classe (onde o lote atual pode entrar). */
  highlight?: ClassId | null;
  /** Vagas destacadas viram botões: clicar numa delas escolhe o lugar (índice da vaga). */
  onPick?: (slot: number) => void;
  label: string;
}

/** O campo: a linha da frente em cima (mais perto do inimigo), a de trás embaixo. */
export function FormationMap({ slots, size, highlight, onPick, label }: MapProps) {
  const linhas = slots.some((s) => s.slot.linha === 'vaga') ? (['frente', 'tras', 'vaga'] as const) : (['frente', 'tras'] as const);
  const lanes = linhas.map((linha) => ({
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
              ) : !s.slot.classe ? (
                <div key={s.i} className="slot slot--empty">
                  <span className="slot__hint">vaga livre</span>
                </div>
              ) : onPick ? (
                <button key={s.i} type="button" className="slot slot--empty slot--pick" data-classe={s.slot.classe} data-eligible={highlight === s.slot.classe || undefined} onClick={() => onPick(s.i)}>
                  <ClassName classe={s.slot.classe} className="slot__class" focusable={false} />
                  {size === 'full' && <span className="slot__hint">{highlight === s.slot.classe ? 'clique para colocar' : 'fora de posição'}</span>}
                </button>
              ) : (
                <div
                  key={s.i}
                  className="slot slot--empty"
                  data-classe={s.slot.classe}
                  data-eligible={highlight === s.slot.classe || undefined}
                >
                  <ClassName classe={s.slot.classe} className="slot__class" />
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
      {size === 'mini' && (
        <span className="card__ovr-badge num" title={`OVR ${c.ovr}`} aria-label={`OVR ${c.ovr}`}>
          {c.ovr}
        </span>
      )}
      {size === 'full' && (
        <span className="card__meta">
          <ClassName classe={c.classe} className="card__class" />
          <span className="card__ovr num" title={`OVR ${c.ovr}`} aria-label={`OVR ${c.ovr}`}>
            {c.ovr}
          </span>
        </span>
      )}
      {size === 'full' && (s.foraDePosicao || s.tirica) && (
        <span className="card__flag">{s.foraDePosicao ? `Fora de posição, OVR ${Math.round(c.ovr * 0.9)}` : 'Tiriça'}</span>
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
                <span key={i} className="chip" data-classe={sl.classe} title={`${CLASSES[sl.classe].nome} (${LINE_NAME[sl.linha].toLowerCase()}): ${CLASSES[sl.classe].resumo}`}>
                  {CLASSES[sl.classe].nome.slice(0, 1)}
                </span>
              ))}
            </span>
            <span className="picker__comp">
              {reason ??
                compositionParts(f).map((p, i) => (
                  <span key={p.classe}>
                    {i > 0 && ', '}
                    <ClassName classe={p.classe} label={p.label} focusable={false} />
                  </span>
                ))}
            </span>
          </label>
        );
      })}
    </div>
  );
}

interface StripProps {
  formations: Formation[];
  value: string;
  onChange: (id: string) => void;
  /** Motivo para não poder escolher (ou null). */
  blocked?: (f: Formation) => string | null;
}

/** Troca rápida de formação: uma linha de opções compactas, embaixo do mapa. */
export function FormationStrip({ formations, value, onChange, blocked }: StripProps) {
  return (
    <div className="strip" role="radiogroup" aria-label="Trocar formação">
      {formations.map((f) => {
        const reason = blocked?.(f) ?? null;
        const checked = value === f.id;
        return (
          <label key={f.id} className="strip__option" data-blocked={reason ? true : undefined} title={reason ?? compositionText(f)}>
            <input type="radio" name="formacao-rapida" value={f.id} checked={checked} disabled={!!reason} onChange={() => onChange(f.id)} />
            <span className="strip__name">{f.nome}</span>
            <span className="strip__dots" aria-hidden="true">
              {f.slots.map((sl, i) => (
                <span key={i} className="strip__dot" data-classe={sl.classe} data-linha={sl.linha} />
              ))}
            </span>
          </label>
        );
      })}
    </div>
  );
}
