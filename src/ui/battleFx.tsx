// Animações e efeitos visuais da arena de batalha: investida corpo a corpo, Rasengan do Mago, luz do Curandeiro e ícones de classe.

import type { BattleEvent } from '../engine/battle';
import type { ClassId } from '../engine/classes';

/** Classes corpo a corpo que avançam até a carta alvo para dar a trombada. */
export const MELEE_CLASSES = new Set<ClassId>(['tanque', 'guerreiro', 'assassino']);

/** Números que sobem do card no evento atual: dano, cura, golpe forte, crítico e erro. */
export type Fx = { valor: number; kind: 'dano' | 'cura' | 'forte' | 'critico' | 'erro' };
export type PopupFx = Fx & { id: number; x: number; y: number };

export type OrbKind = 'magia' | 'magia-critico' | 'cura' | 'luz';
export type OrbFx = {
  id: number;
  kind: OrbKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  arcY: number;
  angleDeg: number;
  dur: number;
};

export type BurstFx = {
  id: number;
  kind: 'magia' | 'magia-critico' | 'critico';
  x: number;
  y: number;
  angleDeg?: number;
  dur: number;
};

/** Verifica se o evento é um crítico especial (físico ou explosão do mago) que precisa de fôlego extra. */
export function isCritStepEvent(e: BattleEvent | undefined, fighters: readonly { uid: string; classe: ClassId }[]): boolean {
  if (!e) return false;
  if (e.tipo === 'explosao') return e.alvos.some((a) => a.critico && !a.errou);
  if (e.tipo === 'ataque' && e.critico && !e.errou) {
    const ator = fighters.find((f) => f.uid === e.ator);
    return Boolean(ator && MELEE_CLASSES.has(ator.classe));
  }
  return false;
}

export function hitFx(h: { errou: boolean; critico: boolean }, dano: number, forte: boolean): Fx {
  if (h.errou) return { valor: 0, kind: 'erro' };
  if (h.critico) return { valor: dano, kind: 'critico' };
  return { valor: dano, kind: forte ? 'forte' : 'dano' };
}

export function effectsOf(e: BattleEvent | undefined): Map<string, Fx> {
  const fx = new Map<string, Fx>();
  if (!e) return fx;
  if (e.tipo === 'ataque') fx.set(e.alvo, hitFx(e, e.dano, e.golpeForte));
  if (e.tipo === 'explosao') e.alvos.forEach((a) => fx.set(a.alvo, hitFx(a, a.dano, false)));
  if (e.tipo === 'cura') fx.set(e.alvo, { valor: e.valor, kind: 'cura' });
  return fx;
}

/** Centro e dimensões de uma carta em coordenadas locais da arena. */
export function boxInArena(cardEl: HTMLElement, arenaEl: HTMLElement) {
  const a = arenaEl.getBoundingClientRect();
  const c = cardEl.getBoundingClientRect();
  return {
    x: c.left - a.left + c.width / 2,
    y: c.top - a.top + c.height / 2,
    top: c.top - a.top,
    width: c.width,
    height: c.height,
  };
}

/** Investida corpo a corpo (Tanque, Guerreiro e Assassino): impulso, trombada na borda do alvo e retorno. */
export function animateMeleeLunge(
  el: HTMLElement,
  ux: number,
  uy: number,
  stopDist: number,
  opts: { heavy: boolean; dur: number; impactRatio: number },
): Animation {
  const dx = ux * stopDist;
  const dy = uy * stopDist;
  const windup = opts.heavy ? 22 : 15;
  const tilt = (ux >= 0 ? 1 : -1) * (opts.heavy ? 10 : 6);
  const peakScale = opts.heavy ? 1.14 : 1.09;
  const holdRatio = opts.heavy ? 0.52 : 0.48;
  return el.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      {
        transform: `translate(${-ux * windup}px, ${-uy * windup * 0.75}px) scale(${opts.heavy ? 1.08 : 1.05}) rotate(${-tilt * 0.75}deg)`,
        offset: 0.16,
        easing: 'cubic-bezier(0.25, 0.8, 0.4, 1)',
      },
      {
        transform: `translate(${dx}px, ${dy}px) scale(${peakScale}) rotate(${tilt}deg)`,
        offset: opts.impactRatio,
        easing: 'cubic-bezier(0.2, 0.95, 0.3, 1)',
      },
      {
        transform: `translate(${dx - ux * 5}px, ${dy - uy * 5}px) scale(${peakScale - 0.03}) rotate(${tilt * 0.8}deg)`,
        offset: holdRatio,
        easing: 'ease-out',
      },
      {
        transform: 'translate(0, 0) scale(1) rotate(0deg)',
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    ],
    { duration: opts.dur, fill: 'none' },
  );
}

/** Investida CRÍTICA corpo a corpo: preparo mais longo e exagerado, disparo fulminante e pausa pesada no impacto. */
export function animateMeleeCritLunge(
  el: HTMLElement,
  ux: number,
  uy: number,
  stopDist: number,
  opts: { dur: number; impactRatio: number },
): Animation {
  const dx = ux * stopDist;
  const dy = uy * stopDist;
  const windup = 34;
  const tilt = (ux >= 0 ? 1 : -1) * 14;
  return el.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      {
        transform: `translate(${-ux * windup}px, ${-uy * windup * 0.85 - 6}px) scale(1.22) rotate(${-tilt * 0.85}deg)`,
        offset: 0.28,
        easing: 'cubic-bezier(0.2, 0.8, 0.35, 1)',
      },
      {
        transform: `translate(${-ux * (windup + 4)}px, ${-uy * (windup + 4) * 0.85 - 8}px) scale(1.25) rotate(${-tilt * 0.95}deg)`,
        offset: 0.34,
        easing: 'ease-in',
      },
      {
        transform: `translate(${dx}px, ${dy}px) scale(1.26) rotate(${tilt}deg)`,
        offset: opts.impactRatio,
        easing: 'cubic-bezier(0.12, 0.95, 0.25, 1)',
      },
      {
        transform: `translate(${dx - ux * 6}px, ${dy - uy * 6}px) scale(1.2) rotate(${tilt * 0.85}deg)`,
        offset: 0.62,
        easing: 'ease-out',
      },
      {
        transform: 'translate(0, 0) scale(1) rotate(0deg)',
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    ],
    { duration: opts.dur, fill: 'none' },
  );
}

/** Recuo direcional no impacto ou esquiva rápida quando o ataque erra. */
export function animateTargetReaction(
  el: HTMLElement,
  ux: number,
  uy: number,
  opts: { errou: boolean; heavy: boolean; crit?: boolean; dur: number },
): Animation {
  if (opts.errou) {
    const side = ux >= 0 ? 1 : -1;
    return el.animate(
      [
        { transform: 'translate(0, 0) rotate(0deg)' },
        { transform: `translate(${side * 10}px, -12px) rotate(${side * 6}deg)`, offset: 0.35, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        { transform: 'translate(0, 0) rotate(0deg)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      ],
      { duration: opts.dur, fill: 'none' },
    );
  }
  const push = opts.crit ? 28 : opts.heavy ? 20 : 12;
  const tilt = (ux >= 0 ? 1 : -1) * (opts.crit ? 12 : opts.heavy ? 8 : 5);
  const squash = opts.crit ? 0.86 : opts.heavy ? 0.92 : 0.96;
  return el.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      {
        transform: `translate(${ux * push}px, ${uy * push}px) scale(${squash}) rotate(${tilt}deg)`,
        offset: 0.2,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      {
        transform: `translate(${-ux * push * 0.38}px, ${-uy * push * 0.3}px) scale(1.04) rotate(${-tilt * 0.45}deg)`,
        offset: 0.5,
        easing: 'ease-out',
      },
      {
        transform: `translate(${ux * push * 0.18}px, ${uy * push * 0.14}px) scale(1) rotate(${tilt * 0.22}deg)`,
        offset: 0.76,
        easing: 'ease-out',
      },
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
    ],
    { duration: opts.dur, fill: 'none' },
  );
}

/** Pulso de conjuração (Mago e Curandeiro): levita brevemente ao disparar magia ou luz. */
export function animateCasterPulse(el: HTMLElement, dur: number): Animation {
  return el.animate(
    [
      { transform: 'translateY(0) scale(1)' },
      { transform: 'translateY(-7px) scale(1.07)', offset: 0.35, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      { transform: 'translateY(0) scale(1)', easing: 'ease-out' },
    ],
    { duration: dur, fill: 'none' },
  );
}

/** Esfera de energia giratória estilo Rasengan para a Explosão do Mago. */
export function RasenganSvg() {
  return (
    <svg className="rasengan__svg keep-motion" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="rg-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="32%" stopColor="#b8f7ff" stopOpacity="0.98" />
          <stop offset="62%" stopColor="#38d9ff" stopOpacity="0.72" />
          <stop offset="85%" stopColor="#7c4dff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#7c4dff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Halo e núcleo luminoso */}
      <circle cx="50" cy="50" r="46" fill="url(#rg-core)" />
      <circle cx="50" cy="50" r="16" fill="#ffffff" opacity="0.95" />
      {/* Correntes de chakra/energia girando em sentidos opostos */}
      <g className="rasengan__spin-a keep-motion" fill="none" strokeLinecap="round">
        <ellipse cx="50" cy="50" rx="36" ry="15" stroke="#ffffff" strokeWidth="3.2" strokeDasharray="44 18 22 20" transform="rotate(18 50 50)" />
        <ellipse cx="50" cy="50" rx="34" ry="14" stroke="#5cf0ff" strokeWidth="2.8" strokeDasharray="36 22 28 18" transform="rotate(78 50 50)" />
        <ellipse cx="50" cy="50" rx="32" ry="13" stroke="#d9faff" strokeWidth="2.4" strokeDasharray="30 20 26 22" transform="rotate(138 50 50)" />
      </g>
      <g className="rasengan__spin-b keep-motion" fill="none" strokeLinecap="round">
        <circle cx="50" cy="50" r="28" stroke="#7ef6ff" strokeWidth="2.6" strokeDasharray="24 14 16 14 20 14" />
        <circle cx="50" cy="50" r="39" stroke="#a855f7" strokeWidth="2.2" strokeDasharray="18 16 26 16" opacity="0.9" />
        <path d="M50 14 A36 36 0 0 1 84 44" stroke="#ffffff" strokeWidth="2.6" />
        <path d="M50 86 A36 36 0 0 1 16 56" stroke="#5cf0ff" strokeWidth="2.6" />
      </g>
      {/* Faíscas orbitando a esfera */}
      <g className="rasengan__spin-a keep-motion" fill="#ffffff">
        <circle cx="88" cy="46" r="2.6" />
        <circle cx="14" cy="58" r="2.2" />
        <circle cx="56" cy="11" r="2.4" />
        <circle cx="42" cy="89" r="2" />
      </g>
    </svg>
  );
}

/** Explosão em vórtice + raios de energia quando o Rasengan acerta o time inimigo. */
export function MagicBurstSvg() {
  return (
    <svg className="burst__svg keep-motion" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <radialGradient id="rg-burst" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="35%" stopColor="#5cf0ff" stopOpacity="0.7" />
          <stop offset="70%" stopColor="#8b5cf6" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="56" fill="url(#rg-burst)" />
      <circle cx="60" cy="60" r="48" fill="none" stroke="#b8f7ff" strokeWidth="3.5" />
      <circle cx="60" cy="60" r="36" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="18 12" className="rasengan__spin-a keep-motion" />
      <g stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" opacity="0.9">
        <line x1="60" y1="6" x2="60" y2="20" />
        <line x1="60" y1="100" x2="60" y2="114" />
        <line x1="6" y1="60" x2="20" y2="60" />
        <line x1="100" y1="60" x2="114" y2="60" />
        <line x1="22" y1="22" x2="32" y2="32" />
        <line x1="88" y1="88" x2="98" y2="98" />
        <line x1="98" y1="22" x2="88" y2="32" />
        <line x1="32" y1="88" x2="22" y2="98" />
      </g>
    </svg>
  );
}

/** Super Rasengan prismático (várias cores brilhando juntas) para Crítico do Mago. */
export function RasenganCritSvg() {
  return (
    <svg className="rasengan__svg keep-motion" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <radialGradient id="rgc-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="24%" stopColor="#fff7b2" stopOpacity="0.98" />
          <stop offset="48%" stopColor="#38f2ff" stopOpacity="0.88" />
          <stop offset="72%" stopColor="#ff4fd8" stopOpacity="0.65" />
          <stop offset="90%" stopColor="#8b5cf6" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Halo prismático intenso e núcleo branco */}
      <circle cx="60" cy="60" r="56" fill="url(#rgc-core)" />
      <circle cx="60" cy="60" r="20" fill="#ffffff" opacity="0.98" />
      {/* Anéis multicoloridos girando rápido em sentidos opostos */}
      <g className="rasengan__spin-a keep-motion" style={{ transformOrigin: '60px 60px' }} fill="none" strokeLinecap="round">
        <ellipse cx="60" cy="60" rx="46" ry="18" stroke="#38f2ff" strokeWidth="3.6" strokeDasharray="52 18 26 20" transform="rotate(15 60 60)" />
        <ellipse cx="60" cy="60" rx="44" ry="17" stroke="#ff4fd8" strokeWidth="3.4" strokeDasharray="44 20 30 18" transform="rotate(75 60 60)" />
        <ellipse cx="60" cy="60" rx="42" ry="16" stroke="#ffe45e" strokeWidth="3.2" strokeDasharray="40 20 28 20" transform="rotate(135 60 60)" />
      </g>
      <g className="rasengan__spin-b keep-motion" style={{ transformOrigin: '60px 60px' }} fill="none" strokeLinecap="round">
        <circle cx="60" cy="60" r="34" stroke="#ffffff" strokeWidth="3" strokeDasharray="28 14 20 14 22 14" />
        <circle cx="60" cy="60" r="48" stroke="#4dff9b" strokeWidth="2.6" strokeDasharray="22 16 28 16" opacity="0.95" />
        <path d="M60 12 A48 48 0 0 1 106 54" stroke="#ffe45e" strokeWidth="3.2" />
        <path d="M60 108 A48 48 0 0 1 14 66" stroke="#ff4fd8" strokeWidth="3.2" />
      </g>
      {/* Estrelinhas / faíscas coloridas orbitando */}
      <g className="rasengan__spin-a keep-motion" style={{ transformOrigin: '60px 60px' }}>
        <circle cx="108" cy="54" r="3.4" fill="#ffe45e" />
        <circle cx="12" cy="66" r="3.2" fill="#38f2ff" />
        <circle cx="66" cy="11" r="3.4" fill="#ff4fd8" />
        <circle cx="52" cy="109" r="3.2" fill="#4dff9b" />
        <circle cx="96" cy="24" r="2.8" fill="#ffffff" />
        <circle cx="24" cy="96" r="2.8" fill="#ffffff" />
      </g>
    </svg>
  );
}

/** Explosão prismática gigante para Crítico do Mago: múltiplas ondas de cor, raios e estrelinhas. */
export function MagicCritBurstSvg() {
  return (
    <svg className="burst__svg keep-motion" viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <radialGradient id="rgc-burst" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="26%" stopColor="#fff7b2" stopOpacity="0.92" />
          <stop offset="50%" stopColor="#38f2ff" stopOpacity="0.72" />
          <stop offset="74%" stopColor="#ff4fd8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="80" cy="80" r="76" fill="url(#rgc-burst)" />
      {/* Ondas de choque concêntricas de várias cores */}
      <circle cx="80" cy="80" r="68" fill="none" stroke="#ff4fd8" strokeWidth="3.6" opacity="0.92" />
      <circle cx="80" cy="80" r="56" fill="none" stroke="#38f2ff" strokeWidth="3.6" opacity="0.95" />
      <circle cx="80" cy="80" r="44" fill="none" stroke="#ffe45e" strokeWidth="3" strokeDasharray="20 12" className="rasengan__spin-a keep-motion" style={{ transformOrigin: '80px 80px' }} />
      <circle cx="80" cy="80" r="32" fill="none" stroke="#4dff9b" strokeWidth="2.4" strokeDasharray="14 10" className="rasengan__spin-b keep-motion" style={{ transformOrigin: '80px 80px' }} />
      {/* Clarão estelar central */}
      <path d="M80 12 L90 68 L148 80 L90 92 L80 148 L70 92 L12 80 L70 68 Z" fill="#ffffff" opacity="0.9" />
      {/* Raios de energia coloridos */}
      <g strokeWidth="3" strokeLinecap="round">
        <line x1="80" y1="4" x2="80" y2="22" stroke="#ffe45e" />
        <line x1="80" y1="138" x2="80" y2="156" stroke="#38f2ff" />
        <line x1="4" y1="80" x2="22" y2="80" stroke="#ff4fd8" />
        <line x1="138" y1="80" x2="156" y2="80" stroke="#4dff9b" />
        <line x1="24" y1="24" x2="38" y2="38" stroke="#38f2ff" />
        <line x1="122" y1="122" x2="136" y2="136" stroke="#ff4fd8" />
        <line x1="136" y1="24" x2="122" y2="38" stroke="#ffe45e" />
        <line x1="38" y1="122" x2="24" y2="136" stroke="#4dff9b" />
      </g>
      {/* Estrelinhas brilhantes */}
      <g fill="#ffffff">
        <path d="M30 56 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
        <path d="M132 50 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
        <path d="M126 126 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
        <path d="M36 120 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 z" />
      </g>
    </svg>
  );
}

/** Explosão brilhante de luz, corte luminoso e faíscas para ataques físicos CRÍTICOS. */
export function CritBurstSvg() {
  return (
    <svg className="crit-burst__svg keep-motion" viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <radialGradient id="cb-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="28%" stopColor="#fff3a1" stopOpacity="0.95" />
          <stop offset="58%" stopColor="#ffae2b" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cb-slash" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fff3a1" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="100%" stopColor="#fff3a1" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Clarão central + anel de impacto dourado */}
      <circle cx="80" cy="80" r="72" fill="url(#cb-glow)" />
      <circle cx="80" cy="80" r="56" fill="none" stroke="#fff7c2" strokeWidth="3.5" opacity="0.92" />
      <circle cx="80" cy="80" r="40" fill="none" stroke="#ffcf40" strokeWidth="2.4" strokeDasharray="16 10" />
      {/* Estrela de luz brilhante de 4 pontas + 4 pontas menores */}
      <path
        d="M80 4 L90 66 L156 80 L90 94 L80 156 L70 94 L4 80 L70 66 Z"
        fill="#ffffff"
        opacity="0.96"
      />
      <path
        d="M28 28 L76 68 L132 28 L92 76 L132 132 L84 92 L28 132 L68 84 Z"
        fill="#ffe45e"
        opacity="0.88"
      />
      {/* Corte diagonal brilhante estilo anime */}
      <ellipse cx="80" cy="80" rx="76" ry="5.5" fill="url(#cb-slash)" transform="rotate(-28 80 80)" />
      {/* Estrelinhas / faíscas brilhantes */}
      <g fill="#ffffff">
        <path d="M26 52 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
        <path d="M134 46 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 z" />
        <path d="M126 122 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
        <path d="M36 118 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 z" />
      </g>
    </svg>
  );
}

/** Micro-ícone geométrico de cada classe para o selo da carta na arena. */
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
