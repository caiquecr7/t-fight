// Efeitos de jogo: avisos de conquista (toasts) e confete.

import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastKind = 'conquista' | 'alerta' | 'info';

export interface Toast {
  id: number;
  titulo: string;
  texto: string;
  kind: ToastKind;
}

export function useToasts(ms = 3200) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const timers = useRef<number[]>([]);

  const push = useCallback(
    (titulo: string, texto: string, kind: ToastKind = 'conquista') => {
      const id = next.current++;
      setToasts((t) => [...t.slice(-3), { id, titulo, texto, kind }]);
      timers.current.push(window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms));
    },
    [ms],
  );

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  return { toasts, push };
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast" data-kind={t.kind}>
          <strong className="toast__title">{t.titulo}</strong>
          <span>{t.texto}</span>
        </div>
      ))}
    </div>
  );
}

const CONFETTI_CLASSES = ['tanque', 'guerreiro', 'assassino', 'mago', 'curandeiro'];

/** Confete em CSS: quadrados nas cores das classes caindo uma vez. Some com movimento reduzido. */
export function Confetti({ count = 60 }: { count?: number }) {
  const pieces = Array.from({ length: count }, (_, i) => ({
    left: (i * 37) % 100,
    delay: (i % 12) * 70,
    dur: 1600 + ((i * 53) % 900),
    classe: CONFETTI_CLASSES[i % CONFETTI_CLASSES.length],
    spin: (i % 2 ? 1 : -1) * (180 + ((i * 29) % 360)),
  }));
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti__piece"
          data-classe={p.classe}
          style={
            {
              left: `${p.left}%`,
              animationDelay: `${p.delay}ms`,
              animationDuration: `${p.dur}ms`,
              '--spin': `${p.spin}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
