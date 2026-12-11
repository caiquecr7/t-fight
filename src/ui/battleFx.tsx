// Micro-ícone geométrico de cada classe usado nas cartas da loja, banco, sinergias e leilão.

import type { ClassId } from '../engine/classes';

export function ClassIcon({ classe }: { classe: ClassId }) {
  switch (classe) {
    case 'tanque':
      return (
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M6 1L10.5 2.6V6c0 2.5-1.9 4.2-4.5 5C3.4 10.2 1.5 8.5 1.5 6V2.6L6 1z" fill="currentColor" />
        </svg>
      );
    case 'guerreiro':
      return (
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M9.8 1.2L10.8 2.2 5.4 7.6 6.7 8.9 5.7 9.9 4.4 8.6 2.5 10.5 1.5 9.5 3.4 7.6 2.1 6.3 3.1 5.3 4.4 6.6z" fill="currentColor" />
        </svg>
      );
    case 'assassino':
      return (
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M10.5 1.5L6.2 7.4 7.2 8.4 6.2 9.4 5.2 8.4 2.7 10.5 1.5 9.3 3.6 6.8 2.6 5.8 3.6 4.8 4.6 5.8z" fill="currentColor" />
        </svg>
      );
    case 'mago':
      return (
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M6 0.8L7.4 4.6 11.2 6 7.4 7.4 6 11.2 4.6 7.4 0.8 6 4.6 4.6z" fill="currentColor" />
        </svg>
      );
    case 'curandeiro':
      return (
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M4.5 1.5h3v3h3v3h-3v3h-3v-3h-3v-3h3z" fill="currentColor" />
        </svg>
      );
  }
}
