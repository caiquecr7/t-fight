// Efeitos ambientais sutis em loop para cada um dos 10 mapas da arena (neve, brasas, vagalumes, chuva neon, etc.).
// Renderizado tanto dentro da arena (atrás das cartas) quanto no fundo da tela toda (atrás dos painéis).

import { useSyncExternalStore, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { ArenaMapId } from './arenas';
import '../styles/weather.css';

const KEY = 't-fight:clima';
let enabled = typeof localStorage === 'undefined' || localStorage.getItem(KEY) !== 'off';
const listeners = new Set<() => void>();

export function setWeatherEnabled(on: boolean) {
  enabled = on;
  localStorage.setItem(KEY, on ? 'on' : 'off');
  listeners.forEach((l) => l());
}

export function useWeatherEnabled(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => enabled,
  );
}

const rnd = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

interface ParticleSpec {
  style: CSSProperties;
  variant?: string;
}

function makeParticles(
  count: number,
  seed: number,
  opts: {
    durMin: number;
    durMax: number;
    sizeMin: number;
    sizeMax: number;
    ySpread?: boolean;
    edgesOnly?: boolean;
    variants?: string[];
  },
): ParticleSpec[] {
  return Array.from({ length: count }, (_, i) => {
    const r1 = rnd(seed + i * 3);
    const r2 = rnd(seed + i * 7);
    const r3 = rnd(seed + i * 11);
    const r4 = rnd(seed + i * 17);
    const x = opts.edgesOnly ? (i % 2 === 0 ? 3 + r1 * 18 : 79 + r1 * 18) : r1 * 100;
    const dur = opts.durMin + r2 * (opts.durMax - opts.durMin);
    const delay = -r3 * dur;
    const size = opts.sizeMin + r4 * (opts.sizeMax - opts.sizeMin);
    const drift = Math.round((rnd(seed + i * 23) - 0.5) * 60);
    const style: CSSProperties = {
      left: `${x.toFixed(1)}%`,
      top: opts.ySpread ? `${(rnd(seed + i * 29) * 92 + 4).toFixed(1)}%` : undefined,
      width: `${size.toFixed(1)}px`,
      height: `${size.toFixed(1)}px`,
      animationDuration: `${dur.toFixed(2)}s`,
      animationDelay: `${delay.toFixed(2)}s`,
      '--drift': `${drift}px`,
    } as CSSProperties;
    const variant = opts.variants ? opts.variants[i % opts.variants.length] : undefined;
    return { style, variant };
  });
}

const SETS: Record<ArenaMapId, ParticleSpec[]> = {
  gelo: makeParticles(24, 10, { durMin: 5.5, durMax: 10.5, sizeMin: 3, sizeMax: 6.5 }),
  vulcao: makeParticles(24, 20, { durMin: 3.2, durMax: 6.8, sizeMin: 3, sizeMax: 6.5, variants: ['a', 'b'] }),
  floresta: makeParticles(20, 30, { durMin: 4.5, durMax: 8.5, sizeMin: 3.5, sizeMax: 6.5, ySpread: true }),
  cyberpunk: makeParticles(26, 40, { durMin: 0.9, durMax: 1.7, sizeMin: 1.5, sizeMax: 2.2, variants: ['cyan', 'pink'] }),
  coliseu: makeParticles(22, 50, { durMin: 5, durMax: 9, sizeMin: 2.5, sizeMax: 5, ySpread: true }),
  ringue: makeParticles(14, 60, { durMin: 6, durMax: 11, sizeMin: 2.5, sizeMax: 4.5, ySpread: true }),
  oeste: makeParticles(22, 70, { durMin: 4.2, durMax: 8, sizeMin: 2.5, sizeMax: 5.5, ySpread: true }),
  castelo: makeParticles(16, 80, { durMin: 3.6, durMax: 6.8, sizeMin: 3, sizeMax: 5.5, edgesOnly: true }),
  espaco: makeParticles(24, 90, { durMin: 2.8, durMax: 6, sizeMin: 2, sizeMax: 4, ySpread: true }),
  'templo-dourado': makeParticles(24, 100, { durMin: 4.5, durMax: 8.5, sizeMin: 3, sizeMax: 6, variants: ['dot', 'spark'] }),
};

export function ArenaWeather({ mapId, scope }: { mapId: ArenaMapId; scope: 'arena' | 'page' }) {
  const on = useWeatherEnabled();
  if (!on) return null;
  const items = SETS[mapId];
  const layer = (
    <div className={`weather weather--${scope}`} data-map={mapId} aria-hidden="true">
      {mapId === 'ringue' && (
        <>
          <span className="weather__beam weather__beam--a keep-motion" />
          <span className="weather__beam weather__beam--b keep-motion" />
        </>
      )}
      {mapId === 'castelo' && (
        <>
          <span className="weather__mist weather__mist--a keep-motion" />
          <span className="weather__mist weather__mist--b keep-motion" />
        </>
      )}
      {mapId === 'espaco' && (
        <>
          <span className="weather__shoot weather__shoot--a keep-motion" />
          <span className="weather__shoot weather__shoot--b keep-motion" />
        </>
      )}
      {items.map((p, i) => (
        <span key={i} className="weather__p keep-motion" data-v={p.variant} style={p.style} />
      ))}
    </div>
  );
  return scope === 'page' && typeof document !== 'undefined' ? createPortal(layer, document.body) : layer;
}
