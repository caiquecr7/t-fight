// Helpers visuais compartilhados pelas cartas (iniciais de fallback e selo de classe no LotCard).

import { CLASSES, type ClassId } from '../engine/classes';

export function initials(nome: string): string {
  const words = nome.split(/\s+/).filter((w) => /\p{L}/u.test(w[0] ?? ''));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase();
}

export function ClassTag({ classe }: { classe: ClassId }) {
  return (
    <span className="class-tag" data-classe={classe}>
      {CLASSES[classe].nome}
    </span>
  );
}
