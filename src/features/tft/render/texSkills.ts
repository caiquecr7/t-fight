// Mapa skill -> texturas pintadas (22 PNGs em render/texFx.ts). Camada visual sobre superFx.ts e baseFx.ts:
// não mexe em gameplay, hitbox ou área; suporta billboards, projéteis orientados e decais no chão (ground: true).

import type { Tier } from '../../../core/classes';
import type { PowerId } from '../battle/powers';
import type { BaseSkillId } from '../battle/baseSkills';
import type { TexFx, TexSpawn } from './texFx';
import type { HeroFx } from './heroFx';

/** Fator de câmera lenta dos Supers (atrasos e durações) e de tamanho dos efeitos. */
export const SUPER_SLOW = 1.45;
export const SUPER_SIZE = 1.45;

const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;
const clampX = (x: number) => Math.max(-5.2, Math.min(5.2, x));
const clampZ = (z: number) => Math.max(-3.6, Math.min(3.6, z));

/** Aplica fn em n pontos de um anel (ângulo inicial aleatório). */
function ring(x: number, z: number, r: number, n: number, fn: (px: number, pz: number, i: number, ang: number) => void) {
  const a0 = Math.random() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const ang = a0 + (i / n) * Math.PI * 2;
    fn(x + Math.cos(ang) * r, z + Math.sin(ang) * r * 0.8, i, ang);
  }
}

/** Raio vertical em pé no chão: dois lampejos seguidos. */
function strike(T: TexFx, x: number, z: number, delay: number, w: number, tint?: number) {
  T.spawn({ id: 'raio', x, z, base: true, w, w1: w * 1.12, stretch: 1.5, dur: 0.5, delay, fadeIn: 0.06, fadeOut: 0.6, tint });
  T.spawn({ id: 'raio', x, z, base: true, w: w * 0.9, w1: w, stretch: 1.5, dur: 0.3, delay: delay + 0.12, fadeIn: 0.1, fadeOut: 0.6, alpha: 0.75, mirror: true, tint });
}

/** Raios caindo um atrás do outro, do conjurador até o alvo. */
function strikeLine(T: TexFx, cx: number, cz: number, tx: number, tz: number, n: number, w: number, d0 = 0.15) {
  let dx = tx - cx;
  let dz = tz - cz;
  const len = Math.hypot(dx, dz);
  if (len < 0.5) {
    dx = 1;
    dz = 0;
  } else {
    dx /= len;
    dz /= len;
  }
  const dist = Math.max(len, 2.5);
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n;
    strike(T, clampX(cx + dx * dist * f + rnd(0.3)), clampZ(cz + dz * dist * f + rnd(0.3)), d0 + i * 0.09, w);
  }
}

/** Chuva de meteoros cobrindo o mapa: cada um cai em diagonal, aterrissa com cratera + rocha + fogo. */
function meteorRain(T: TexFx, tx: number, tz: number, flip: number, n: number, w: number, d0 = 0.12) {
  for (let i = 0; i < n; i++) {
    const lx = i === 0 ? tx : clampX(rnd(4.8));
    const lz = i === 0 ? tz : clampZ(rnd(3.2));
    const d = d0 + i * 0.08;
    const big = i === 0 || i === n - 1;
    T.spawn({ id: 'meteoro', x: lx + 2.4 * flip, y: 6.5, z: lz - 0.6, to: { x: lx, y: 0.5, z: lz }, w: w * (big ? 1.3 : 1), dur: 0.5, delay: d, ease: 'in', aim: true, fadeIn: 0.1, fadeOut: 0.1 });
    if (big || i % 2 === 0) {
      T.spawn({ id: 'cratera', x: lx, z: lz, ground: true, w: w * 1.1, w1: w * (big ? 2.2 : 1.5), dur: 1.0, delay: d + 0.45, rot: rnd(3), fadeIn: 0.08, fadeOut: 0.5 });
    }
    T.spawn({ id: 'rocha', x: lx, z: lz, base: true, w: w * 0.7, w1: w * (big ? 1.4 : 1.0), dur: 0.65, delay: d + 0.46, fadeIn: 0.1, fadeOut: 0.55 });
    T.spawn({ id: 'fogo', x: lx, y: 0.6, z: lz, w: w * 0.5, w1: w * 1.4, dur: 0.4, delay: d + 0.46, alpha: 0.9, fadeOut: 0.6 });
  }
}

/** Ondas saindo do centro em leque (nova de água). */
function waveBurst(T: TexFx, cx: number, cz: number, R: number, n: number, w: number, tint?: number) {
  ring(cx, cz, 0, n, (_px, _pz, i, ang) => {
    T.spawn({ id: 'onda', x: cx + Math.cos(ang) * 0.9, z: cz + Math.sin(ang) * 0.7, to: { x: cx + Math.cos(ang) * R * 0.9, z: cz + Math.sin(ang) * R * 0.75 }, base: true, w: w * 0.7, w1: w * 1.15, dur: 0.9, delay: 0.16 + i * 0.03, faceDir: true, fadeOut: 0.45, tint });
  });
}

export interface SuperTexCtx {
  T: TexFx;
  hero?: HeroFx;
  flip: number;
  tier?: Tier;
  /** Centro do conjurador e do alvo (já espelhados). */
  cx: number;
  cz: number;
  tx: number;
  tz: number;
  /** Raio real da área (0 = sem área fixa). */
  R: number;
}

const SUPER_TEX: Partial<Record<PowerId, (c: SuperTexCtx) => void>> = {
  // === MAGO (11) ===
  'mago-rasengan': (c) => {
    c.T.spawn({ id: 'arcana', x: c.cx, y: 1.3, z: c.cz, to: { x: c.tx, y: 1.1, z: c.tz }, w: 1.8, w1: 2.6, dur: 0.32, delay: 0.06, aim: true, ease: 'in', fadeOut: 0.1 });
    c.T.spawn({ id: 'vortice', x: c.tx, z: c.tz, ground: true, w: 1.6, w1: 4.2, dur: 1.0, delay: 0.28, spin: 5, tint: 0x7dd3fc, fadeOut: 0.45 });
    c.T.spawn({ id: 'arcana', x: c.tx, y: 1.2, z: c.tz, w: 2.4, w1: 3.6, dur: 0.65, delay: 0.28, spin: 4, fadeOut: 0.5 });
  },
  'mago-raios': (c) => strikeLine(c.T, c.cx, c.cz, c.tx, c.tz, 8, 2.2),
  'mago-meteoro': (c) => meteorRain(c.T, c.tx, c.tz, c.flip, 10, 1.55),
  'mago-dreno': (c) => {
    for (let i = 0; i < 3; i++) {
      c.T.spawn({ id: 'dardo', x: c.cx + rnd(0.8), y: 1.2, z: c.cz + rnd(0.6), to: { x: clampX(c.tx + rnd(0.9)), y: 1.0, z: clampZ(c.tz + rnd(0.8)) }, w: 1.9, dur: 0.52, delay: 0.06 + i * 0.09, aim: true, hoverFrac: 0.34, hoverLift: 1.6, tint: 0xf43f5e, fadeOut: 0.15 });
    }
    c.T.spawn({ id: 'vortice', x: c.tx, z: c.tz, ground: true, w: 3.4, w1: 1.4, dur: 1.0, delay: 0.12, spin: -6, tint: 0xf43f5e, fadeOut: 0.4 });
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.2, w1: 3.0, dur: 0.7, delay: 0.25, fadeOut: 0.5 });
  },
  'mago-nova': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.5, w1: 4.6, dur: 1.1, delay: 0.1, spin: 2, tint: 0x7dd3fc, fadeOut: 0.45 });
    ring(c.cx, c.cz, (c.R > 0 ? c.R : 3.6) * 0.65, 7, (x, z, i) => c.T.spawn({ id: 'gelo', x, z, base: true, w: 0.4, w1: 2.1, dur: 1.3, delay: 0.15 + i * 0.04, mirror: i % 2 === 0, fadeOut: 0.45 }));
  },
  'mago-barrage': (c) => {
    for (let i = 0; i < 7; i++) {
      c.T.spawn({ id: 'dardo', x: c.cx + rnd(1.0), y: 1.25, z: c.cz + rnd(0.8), to: { x: clampX(c.tx + rnd(2.2)), y: 1.0, z: clampZ(c.tz + rnd(1.8)) }, w: 1.85, dur: 0.52, delay: 0.06 + i * 0.07, aim: true, hoverFrac: 0.35, hoverLift: 1.9 + (i % 3) * 0.35, fadeOut: 0.14 });
    }
  },
  'mago-buraco-negro': (c) => {
    c.T.spawn({ id: 'vortice', x: 0, z: 0, ground: true, w: 5.4, w1: 2.0, dur: 1.25, delay: 0.08, spin: 7, fadeOut: 0.35 });
    c.T.spawn({ id: 'vortice', x: 0, y: 1.1, z: 0, w: 4.0, w1: 1.4, dur: 1.15, delay: 0.12, spin: -6, alpha: 0.9, fadeOut: 0.35 });
  },
  'mago-sobrecarga': (c) => {
    for (let i = 0; i < 5; i++) {
      c.T.spawn({ id: 'dardo', x: c.cx + rnd(0.9), y: 1.3, z: c.cz + rnd(0.7), to: { x: clampX(c.tx + rnd(1.4)), y: 1.0, z: clampZ(c.tz + rnd(1.1)) }, w: 2.0, dur: 0.56, delay: 0.08 + i * 0.09, aim: true, hoverFrac: 0.34, hoverLift: 1.8, fadeOut: 0.15 });
    }
  },
  'mago-chamas': (c) => {
    const R = c.R > 0 ? c.R : 3.6;
    c.T.spawn({ id: 'cratera', x: c.cx, z: c.cz, ground: true, w: 1.5, w1: 3.6, dur: 1.1, delay: 0.18, fadeOut: 0.45 });
    ring(c.cx, c.cz, 0, 6, (_x, _z, i, ang) => {
      c.T.spawn({ id: 'fogo', x: c.cx, y: 0.9, z: c.cz, to: { x: c.cx + Math.cos(ang) * R * 0.85, z: c.cz + Math.sin(ang) * R * 0.7 }, w: 1.4, w1: 1.9, dur: 0.75, delay: 0.18 + i * 0.03, aim: true, fadeOut: 0.45 });
    });
  },
  'mago-corrente': (c) => strikeLine(c.T, c.cx, c.cz, c.tx, c.tz, 6, 2.0),
  'mago-escudo-arcano': (c) => {
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.1, z: c.cz, w: 2.2, w1: 2.9, dur: 1.2, delay: 0.12, tint: 0xc084fc, fadeOut: 0.45 });
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.4, w1: 3.4, dur: 1.2, delay: 0.1, spin: 3, tint: 0xa78bfa, fadeOut: 0.45 });
  },

  // === GUERREIRO (11) ===
  'gue-devastador': (c) => {
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.1, z: c.tz, w: 3.2, w1: 4.2, dur: 0.65, delay: 0.24, rot: -0.3, fadeOut: 0.5 });
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.8, w1: 4.0, dur: 1.1, delay: 0.26, fadeOut: 0.45 });
  },
  'gue-redemoinho': (c) => {
    const reach = (c.R > 0 ? c.R : 3.6) * 0.85;
    const a = Math.atan2(c.tz - c.cz, c.tx - c.cx) + Math.PI / 2;
    for (const s of [1, -1] as const) {
      const ate = [clampX(c.cx + Math.cos(a) * reach * s), clampZ(c.cz + Math.sin(a) * reach * s * 0.8)] as const;
      c.hero?.tornado({ de: [c.cx, c.cz], ate, escala: 0.95, cor: 0xf0a35e, delay: 0.18, dur: 2.3, lado: s });
    }
    c.T.spawn({ id: 'corte', x: c.cx, y: 1.0, z: c.cz, w: 3.0, w1: 4.0, dur: 0.8, delay: 0.16, spin: 9, fadeOut: 0.45 });
  },
  'gue-furia': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.6, w1: 3.4, dur: 1.1, delay: 0.12, spin: 4, tint: 0xff4d4d, fadeOut: 0.45 });
    c.T.spawn({ id: 'fogo', x: c.cx, y: 1.0, z: c.cz, w: 2.0, w1: 3.0, dur: 0.9, delay: 0.18, fadeOut: 0.5 });
  },
  'gue-quebra': (c) => rockRings(c),
  'gue-onda': (c) => {
    for (let i = 0; i < 3; i++) {
      c.T.spawn({ id: 'corte', x: c.cx, y: 1.0, z: c.cz, to: { x: clampX(c.tx + rnd(1.0)), y: 1.0, z: clampZ(c.tz + rnd(0.8)) }, w: 2.0, w1: 2.6, dur: 0.5, delay: 0.12 + i * 0.1, aim: true, fadeOut: 0.35 });
    }
  },
  'gue-execucao': (c) => {
    c.T.spawn({ id: 'espada', x: c.tx, y: 5.0, z: c.tz, to: { x: c.tx, y: 1.5, z: c.tz }, w: 1.8, w1: 2.1, dur: 0.38, delay: 0.12, ease: 'in', fadeIn: 0.08, fadeOut: 0.25 });
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.6, w1: 3.4, dur: 1.0, delay: 0.36, fadeOut: 0.45 });
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.2, w1: 3.2, dur: 0.6, delay: 0.36, fadeOut: 0.5 });
  },
  'gue-imortal': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.0, w1: 3.8, dur: 1.3, delay: 0.12, spin: 2.5, tint: 0xffd43b, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x: c.cx, z: c.cz, base: true, w: 2.8, w1: 3.4, dur: 1.2, delay: 0.18, fadeIn: 0.18, fadeOut: 0.45 });
  },
  'gue-lanca-trovao': (c) => strikeLine(c.T, c.cx, c.cz, c.tx, c.tz, 5, 2.0),
  'gue-sangramento': (c) => {
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.6, w1: 3.8, dur: 0.7, delay: 0.15, fadeOut: 0.45 });
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.1, z: c.tz, w: 2.4, w1: 3.4, dur: 0.55, delay: 0.22, tint: 0xdc2626, mirror: true, fadeOut: 0.5 });
  },
  'gue-colosso': (c) => rockRings(c),
  'gue-contra': (c) => {
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.1, z: c.cz, w: 2.1, w1: 2.8, dur: 1.0, delay: 0.1, fadeOut: 0.45 });
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.0, z: c.tz, w: 2.4, w1: 3.2, dur: 0.55, delay: 0.25, fadeOut: 0.45 });
  },

  // === TANQUE (11) ===
  'tan-bastiao': (c) => {
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.15, z: c.cz, w: 2.6, w1: 3.6, dur: 1.2, delay: 0.12, fadeOut: 0.45 });
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.0, w1: 4.4, dur: 1.2, delay: 0.15, spin: 2, tint: 0x38bdf8, fadeOut: 0.45 });
  },
  'tan-terremoto': (c) => rockRings(c),
  'tan-espinhos': (c) => ring(c.cx, c.cz, 1.6, 6, (x, z, i) => c.T.spawn({ id: 'espinhos', x, z, base: true, w: 0.3, w1: 1.7, dur: 1.4, delay: 0.1 + i * 0.05, mirror: i % 2 === 0, fadeOut: 0.4 })),
  'tan-muralha': (c) => {
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.2, z: c.cz, w: 2.8, w1: 3.8, dur: 1.3, delay: 0.12, fadeOut: 0.45 });
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.6, w1: 4.6, dur: 1.3, delay: 0.12, spin: 2, tint: 0x38bdf8, fadeOut: 0.45 });
  },
  'tan-regeneracao': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.2, w1: 3.6, dur: 1.3, delay: 0.12, spin: 2.5, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x: c.cx, z: c.cz, base: true, w: 2.4, w1: 3.0, dur: 1.2, delay: 0.18, tint: 0x86efac, fadeOut: 0.45 });
  },
  'tan-impacto': (c) => {
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 2.0, w1: 4.2, dur: 1.15, delay: 0.25, fadeOut: 0.45 });
    c.T.spawn({ id: 'rocha', x: c.tx, z: c.tz, base: true, w: 2.8, w1: 3.6, dur: 0.85, delay: 0.26, fadeOut: 0.5 });
  },
  'tan-ira-colosso': (c) => rockRings(c),
  'tan-prisao-glacial': (c) => {
    const R = c.R > 0 ? c.R : 3.6;
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.8, w1: 4.6, dur: 1.3, delay: 0.12, spin: -2, tint: 0xbae6fd, fadeOut: 0.45 });
    ring(c.cx, c.cz, R * 0.78, 8, (x, z, i) => c.T.spawn({ id: 'gelo', x, z, base: true, w: 0.4, w1: 2.0, dur: 1.4, delay: 0.14 + Math.random() * 0.25, mirror: i % 2 === 0, fadeOut: 0.45 }));
    ring(c.cx, c.cz, R * 0.4, 4, (x, z, i) => c.T.spawn({ id: 'gelo', x, z, base: true, w: 0.4, w1: 1.8, dur: 1.3, delay: 0.28 + i * 0.05, mirror: i % 2 === 1, fadeOut: 0.45 }));
  },
  'tan-vampiro': (c) => {
    c.T.spawn({ id: 'vortice', x: c.cx, z: c.cz, ground: true, w: 4.2, w1: 1.6, dur: 1.1, delay: 0.12, spin: -5, tint: 0xf43f5e, fadeOut: 0.4 });
    c.T.spawn({ id: 'sangue', x: c.cx, y: 1.0, z: c.cz, w: 2.4, w1: 3.4, dur: 0.7, delay: 0.35, fadeOut: 0.45 });
  },
  'tan-grito-guerra': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.8, w1: 4.6, dur: 1.2, delay: 0.1, spin: 3, tint: 0xffd43b, fadeOut: 0.45 });
    c.T.spawn({ id: 'corrente', x: c.cx, y: 1.1, z: c.cz, w: 2.2, w1: 3.4, dur: 0.85, delay: 0.18, fadeOut: 0.45 });
  },
  'tan-martelo-trovao': (c) => {
    c.T.spawn({ id: 'cratera', x: c.cx, z: c.cz, ground: true, w: 1.6, w1: 3.4, dur: 1.0, delay: 0.25, fadeOut: 0.45 });
    strikeLine(c.T, c.cx, c.cz, c.tx, c.tz, 4, 2.3, 0.24);
  },

  // === ASSASSINO (11) ===
  'ass-execucao': (c) => {
    c.T.spawn({ id: 'adaga', x: c.cx, y: 1.2, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 2.2, dur: 0.44, delay: 0.06, aim: true, hoverFrac: 0.35, hoverLift: 1.8, fadeOut: 0.14 });
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.8, w1: 3.8, dur: 0.6, delay: 0.28, fadeOut: 0.45 });
    c.T.spawn({ id: 'sombra', x: c.tx, y: 0.9, z: c.tz, w: 2.6, w1: 3.4, dur: 0.55, delay: 0.32, mirror: true, fadeOut: 0.5 });
  },
  'ass-veneno': (c) => poison(c, 3.0, 3),
  'ass-kunais': (c) => {
    for (let i = 0; i < 7; i++) {
      c.T.spawn({ id: i % 2 === 0 ? 'kunai' : 'adaga', x: c.cx + rnd(0.9), y: 1.15, z: c.cz + rnd(0.7), to: { x: clampX(c.tx + rnd(2.0)), y: 1.0, z: clampZ(c.tz + rnd(1.5)) }, w: 1.85, dur: 0.48, delay: 0.05 + i * 0.06, aim: true, hoverFrac: 0.34, hoverLift: 1.7 + (i % 3) * 0.3, fadeIn: 0.08, fadeOut: 0.14 });
    }
  },
  'ass-sede': (c) => {
    c.T.spawn({ id: 'adaga', x: c.cx, y: 1.2, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 2.3, dur: 0.44, delay: 0.06, aim: true, hoverFrac: 0.34, hoverLift: 1.7, fadeOut: 0.14 });
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 3.0, w1: 4.0, dur: 0.65, delay: 0.26, fadeOut: 0.45 });
  },
  'ass-corte-x': (c) => {
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 3.0, w1: 4.2, dur: 0.65, delay: 0.14, fadeOut: 0.45 });
    c.T.spawn({ id: 'sombra', x: c.tx, y: 0.9, z: c.tz, w: 2.8, w1: 3.4, dur: 0.5, delay: 0.22, mirror: true, fadeOut: 0.5 });
  },
  'ass-sombra': (c) => {
    c.T.spawn({ id: 'fumaca', x: c.cx, y: 0.9, z: c.cz, w: 2.4, w1: 3.8, dur: 1.0, delay: 0.08, fadeOut: 0.45 });
    c.T.spawn({ id: 'sombra', x: c.cx, y: 1.0, z: c.cz, w: 2.4, w1: 3.2, dur: 0.9, delay: 0.15, spin: 7, alpha: 0.85, fadeOut: 0.5 });
  },
  'ass-clones': (c) => {
    c.T.spawn({ id: 'fumaca', x: c.cx, y: 0.8, z: c.cz, w: 2.0, w1: 3.0, dur: 0.8, delay: 0.06, fadeOut: 0.45 });
    shadowFlurry(c, 5);
  },
  'ass-bomba-toxica': (c) => {
    c.T.spawn({ id: 'fumaca', x: c.cx, y: 0.8, z: c.cz, w: 2.4, w1: 4.0, dur: 1.0, delay: 0.1, tint: 0x4ade80, fadeOut: 0.45 });
    poison(c, 3.6, 4);
  },
  'ass-cacador-gigantes': (c) => {
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.8, w1: 3.8, dur: 0.65, delay: 0.24, fadeOut: 0.45 });
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.8, w1: 3.4, dur: 0.95, delay: 0.26, fadeOut: 0.45 });
  },
  'ass-tempestade-ninja': (c) => {
    for (let i = 0; i < 6; i++) {
      c.T.spawn({ id: i % 2 === 0 ? 'adaga' : 'kunai', x: c.cx + rnd(0.8), y: 1.15, z: c.cz + rnd(0.6), to: { x: clampX(c.tx + rnd(2.2)), y: 1.0, z: clampZ(c.tz + rnd(1.8)) }, w: 1.75, dur: 0.46, delay: 0.08 + i * 0.06, aim: true, hoverFrac: 0.32, hoverLift: 1.8, fadeOut: 0.14 });
    }
    c.hero?.tornado({ de: [c.cx, c.cz], ate: [c.tx, c.tz], escala: 0.95, cor: 0xa77bea, delay: 0.2, dur: 2.0 });
  },
  'ass-lamina-noturna': (c) => {
    c.T.spawn({ id: 'adaga', x: c.cx, y: 1.2, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 2.2, dur: 0.44, delay: 0.06, aim: true, hoverFrac: 0.34, hoverLift: 1.6, fadeOut: 0.14 });
    c.T.spawn({ id: 'sombra', x: c.tx, y: 1.0, z: c.tz, w: 3.0, w1: 3.8, dur: 0.6, delay: 0.24, fadeOut: 0.45 });
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.4, w1: 3.2, dur: 0.55, delay: 0.3, fadeOut: 0.45 });
  },

  // === CURANDEIRO (11) ===
  'cur-luz': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.4, w1: 4.0, dur: 1.4, delay: 0.1, spin: 2, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x: c.cx, z: c.cz, base: true, w: 2.8, w1: 3.4, dur: 1.3, delay: 0.18, fadeIn: 0.18, fadeOut: 0.4 });
  },
  'cur-onda': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.0, w1: 5.0, dur: 1.4, delay: 0.1, spin: 1.8, fadeOut: 0.45 });
    waveBurst(c.T, c.cx, c.cz, 4.0, 6, 1.9, 0x86efac);
  },
  'cur-bencao': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.4, w1: 4.2, dur: 1.4, delay: 0.1, spin: 2.5, tint: 0xfde68a, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x: c.cx, z: c.cz, base: true, w: 2.8, w1: 3.3, dur: 1.3, delay: 0.18, fadeIn: 0.18, fadeOut: 0.4 });
  },
  'cur-mana': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.2, w1: 4.0, dur: 1.3, delay: 0.1, spin: 3, tint: 0x38bdf8, fadeOut: 0.45 });
    c.T.spawn({ id: 'arcana', x: c.cx, y: 1.1, z: c.cz, w: 2.2, w1: 3.0, dur: 1.0, delay: 0.18, spin: 4, fadeOut: 0.45 });
  },
  'cur-purificar': (c) => {
    c.T.spawn({ id: 'lanca-luz', x: c.cx, y: 1.3, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 2.2, dur: 0.48, delay: 0.08, aim: true, hoverFrac: 0.32, hoverLift: 1.7, fadeOut: 0.15 });
    pillars(c, 2.2);
  },
  'cur-revitalizar': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.6, w1: 4.8, dur: 1.5, delay: 0.1, spin: 2, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x: c.cx, z: c.cz, base: true, w: 3.0, w1: 3.6, dur: 1.3, delay: 0.18, fadeIn: 0.18, fadeOut: 0.4 });
  },
  'cur-anjo-guarda': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.6, w1: 4.4, dur: 1.5, delay: 0.1, spin: 2.2, tint: 0xfff7ae, fadeOut: 0.45 });
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.2, z: c.cz, w: 2.4, w1: 3.2, dur: 1.3, delay: 0.16, tint: 0xfde68a, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x: c.cx, z: c.cz, base: true, w: 3.4, w1: 4.0, dur: 1.4, delay: 0.2, fadeIn: 0.18, fadeOut: 0.4 });
  },
  'cur-furia-celestial': (c) => {
    for (let i = 0; i < 3; i++) {
      c.T.spawn({ id: 'lanca-luz', x: c.cx + rnd(0.8), y: 1.3, z: c.cz + rnd(0.6), to: { x: clampX(c.tx + rnd(2.0)), y: 1.0, z: clampZ(c.tz + rnd(1.5)) }, w: 2.1, dur: 0.48, delay: 0.08 + i * 0.09, aim: true, hoverFrac: 0.34, hoverLift: 1.9, fadeOut: 0.15 });
    }
    pillars(c, 2.3);
  },
  'cur-bateria-mana': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.0, w1: 4.8, dur: 1.3, delay: 0.1, spin: 3, tint: 0x38bdf8, fadeOut: 0.45 });
    waveBurst(c.T, c.cx, c.cz, 3.8, 6, 1.9);
  },
  'cur-jardim-espinhos': (c) => {
    const R = c.R > 0 ? c.R : 3;
    ring(c.tx, c.tz, R * 0.65, 7, (x, z, i) => c.T.spawn({ id: 'espinhos', x, z, base: true, w: 0.3, w1: 1.9, dur: 1.6, delay: 0.15 + i * 0.06, mirror: i % 2 === 0, fadeOut: 0.4 }));
    c.T.spawn({ id: 'veneno', x: c.tx, z: c.tz, base: true, w: 1.4, w1: 3.0, dur: 1.4, delay: 0.28, alpha: 0.9, fadeOut: 0.45 });
  },
  'cur-juizo-divino': (c) => {
    c.T.spawn({ id: 'espada', x: c.tx, y: 5.2, z: c.tz, to: { x: c.tx, y: 1.5, z: c.tz }, w: 1.9, w1: 2.2, dur: 0.4, delay: 0.12, ease: 'in', fadeIn: 0.08, fadeOut: 0.25 });
    c.T.spawn({ id: 'corrente', x: c.tx, y: 1.0, z: c.tz, w: 2.2, w1: 3.2, dur: 0.9, delay: 0.35, fadeOut: 0.45 });
    pillars(c, 2.6);
  },
};

function rockRings(c: SuperTexCtx) {
  const R = c.R > 0 ? c.R : 3.6;
  c.T.spawn({ id: 'cratera', x: c.cx, z: c.cz, ground: true, w: 2.0, w1: R * 1.35, dur: 1.3, delay: 0.18, fadeOut: 0.45 });
  ring(c.cx, c.cz, R * 0.42, 5, (x, z, i) => c.T.spawn({ id: 'rocha', x, z, base: true, w: 1.5, w1: 2.0, dur: 0.85, delay: 0.2 + i * 0.03, mirror: i % 2 === 0, fadeOut: 0.5 }));
  ring(c.cx, c.cz, R * 0.8, 7, (x, z, i) => c.T.spawn({ id: 'rocha', x, z, base: true, w: 1.7, w1: 2.2, dur: 0.85, delay: 0.36 + i * 0.03, mirror: i % 2 === 1, fadeOut: 0.5 }));
}

function poison(c: SuperTexCtx, w: number, extra: number) {
  c.T.spawn({ id: 'veneno', x: c.tx, z: c.tz, base: true, w: w * 0.5, w1: w, dur: 1.4, delay: 0.26, fadeOut: 0.45 });
  const R = c.R > 0 ? c.R * 0.6 : 2.2;
  ring(c.tx, c.tz, R, extra, (x, z, i) => c.T.spawn({ id: 'veneno', x: clampX(x), z: clampZ(z), base: true, w: w * 0.3, w1: w * 0.6, dur: 1.2, delay: 0.38 + i * 0.07, mirror: i % 2 === 0, fadeOut: 0.45 }));
}

function pillars(c: SuperTexCtx, w: number) {
  const pts: Array<[number, number]> = [[c.tx, c.tz], [rnd(3), rnd(2)], [rnd(3), rnd(2)], [rnd(3), rnd(2)]];
  pts.forEach(([x, z], i) => {
    c.T.spawn({ id: 'selo', x, z, ground: true, w: w * 0.7, w1: w * 1.1, dur: 1.0, delay: 0.12 + i * 0.11, spin: 2, tint: 0xffe45e, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x, z, base: true, w, w1: w * 1.15, dur: 1.0, delay: 0.14 + i * 0.12, fadeIn: 0.15, fadeOut: 0.45 });
  });
  c.T.spawn({ id: 'luz', x: 0, z: 0, base: true, w: w * 1.5, w1: w * 1.8, dur: 1.1, delay: 0.75, fadeIn: 0.15, fadeOut: 0.45 });
}

function shadowFlurry(c: SuperTexCtx, n: number) {
  for (let i = 0; i < n; i++) {
    c.T.spawn({ id: 'sombra', x: c.tx + rnd(0.9), y: 0.9, z: c.tz + rnd(0.7), w: 2.2, w1: 2.8, dur: 0.45, delay: 0.1 + i * 0.07, rot: rnd(1.2), mirror: i % 2 === 0, fadeOut: 0.5 });
  }
}

// ---------------------------------------------------------------------------------------------
// Padrão por elemento (fallback)
// ---------------------------------------------------------------------------------------------

type Elemento = 'quente' | 'ouro' | 'verde' | 'azul' | 'roxo' | 'neutro';

function elementoDe(color: number): Elemento {
  const r = ((color >> 16) & 255) / 255;
  const g = ((color >> 8) & 255) / 255;
  const b = (color & 255) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  if (mx < 0.2 || d / (mx || 1) < 0.25) return 'neutro';
  let h = 0;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 45 || h >= 340) return 'quente';
  if (h < 70) return 'ouro';
  if (h < 170) return 'verde';
  if (h < 255) return 'azul';
  return 'roxo';
}

function hitEl(T: TexFx, x: number, z: number, el: Elemento, w: number, delay: number) {
  switch (el) {
    case 'quente':
      T.spawn({ id: 'fogo', x, y: 0.7, z, w: w * 0.5, w1: w * 1.3, dur: 0.55, delay, fadeOut: 0.5 });
      T.spawn({ id: 'cratera', x, z, ground: true, w: w * 0.7, w1: w * 1.2, dur: 0.85, delay, fadeOut: 0.5 });
      break;
    case 'ouro':
      T.spawn({ id: 'corte', x, y: 1.0, z, w: w * 0.9, w1: w * 1.2, dur: 0.5, delay, fadeOut: 0.5 });
      break;
    case 'verde':
      T.spawn({ id: 'veneno', x, z, base: true, w: w * 0.5, w1: w, dur: 1.1, delay, fadeOut: 0.45 });
      break;
    case 'azul':
      T.spawn({ id: 'gelo', x, z, base: true, w: w * 0.4, w1: w, dur: 1.0, delay, fadeOut: 0.45 });
      break;
    case 'roxo':
      T.spawn({ id: 'sombra', x, y: 0.9, z, w, w1: w * 1.2, dur: 0.5, delay, rot: rnd(0.8), fadeOut: 0.5 });
      break;
    default:
      T.spawn({ id: 'rocha', x, z, base: true, w: w * 0.7, w1: w, dur: 0.8, delay, fadeOut: 0.5 });
  }
}

function supportEl(T: TexFx, x: number, z: number, el: Elemento, w: number, delay: number) {
  if (el === 'azul') T.spawn({ id: 'escudo', x, y: 1.0, z, w: w * 0.8, w1: w * 1.05, dur: 0.95, delay, fadeOut: 0.45 });
  else if (el === 'roxo') T.spawn({ id: 'arcana', x, y: 1.0, z, w: w * 0.8, w1: w, dur: 0.9, delay, spin: 4, alpha: 0.9, fadeOut: 0.5 });
  else if (el === 'verde') T.spawn({ id: 'selo', x, z, ground: true, w: w * 0.8, w1: w * 1.3, dur: 1.1, delay, spin: 2, fadeOut: 0.45 });
  else T.spawn({ id: 'luz', x, z, base: true, w, w1: w * 1.1, dur: 1.1, delay, fadeIn: 0.2, fadeOut: 0.4 });
}

function defaultSuper(c: SuperTexCtx, style: string, color: number) {
  const el = elementoDe(color);
  switch (style) {
    case 'impacto':
      hitEl(c.T, c.tx, c.tz, el, 3.2, 0.26);
      break;
    case 'nova':
      if (el === 'azul') waveBurst(c.T, c.cx, c.cz, c.R > 0 ? c.R : 3.6, 6, 2.0);
      else ring(c.cx, c.cz, (c.R > 0 ? c.R : 3.6) * 0.7, 6, (x, z, i) => hitEl(c.T, x, z, el, 2.2, 0.2 + i * 0.04));
      break;
    case 'tempestade':
      strikeLine(c.T, c.cx, c.cz, c.tx, c.tz, 6, 2.2);
      break;
    case 'meteoros':
      meteorRain(c.T, c.tx, c.tz, c.flip, 8, 1.5);
      break;
    case 'singularidade':
      c.T.spawn({ id: 'vortice', x: c.tx, z: c.tz, ground: true, w: 3.8, w1: 1.6, dur: 1.0, delay: 0.1, spin: -6, fadeOut: 0.4 });
      break;
    case 'retalho':
      shadowFlurry(c, 4);
      break;
    case 'terremoto':
      rockRings(c);
      break;
    case 'furia':
    case 'bencao':
      supportEl(c.T, c.cx, c.cz, el, 3.0, 0.18);
      break;
    case 'julgamento':
      pillars(c, 2.4);
      break;
    case 'investida':
      c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.8, w1: 3.6, dur: 0.6, delay: 0.26, fadeOut: 0.45 });
      break;
    case 'veneno':
      poison(c, 3.2, 3);
      break;
  }
}

/** Super Poder ★★★: camada de texturas pintadas (chamada dentro de playSuperFx). Escala ainda mais em Raro e Lendário 3★! */
const SUPER_TIER_VISUAL: Record<Tier, number> = { tirica: 0.96, comum: 1.04, raro: 1.2, lendario: 1.38 };

export function playSuperTex(ctx: SuperTexCtx, powerId: PowerId, style: string, color: number) {
  const real = ctx.T;
  const mul = SUPER_SIZE * SUPER_TIER_VISUAL[ctx.tier ?? 'comum'];
  const T = {
    spawn: (o: TexSpawn) =>
      real.spawn({
        ...o,
        w: o.w * mul,
        w1: o.w1 === undefined ? undefined : o.w1 * mul,
        dur: o.dur * SUPER_SLOW,
        delay: (o.delay ?? 0) * SUPER_SLOW,
        pulse: o.pulse ?? (o.ground ? 0.04 : 0.07),
      }),
  } as unknown as TexFx;
  ctx = { ...ctx, T };
  const fn = SUPER_TEX[powerId];
  if (fn) fn(ctx);
  else defaultSuper(ctx, style, color);
}

// ---------------------------------------------------------------------------------------------
// Todas as 50 Habilidades Base (hb-*) com identidade visual, projéteis pontudos e escala por ★!
// ---------------------------------------------------------------------------------------------

export interface BaseTexCtx {
  T: TexFx;
  hero?: HeroFx;
  cx: number;
  cz: number;
  tx: number;
  tz: number;
  /** Afetados (inimigos ou aliados), já espelhados. */
  pts: ReadonlyArray<readonly [number, number]>;
  /** Escala progressiva pela estrela (0★=0.64, 1★=0.74, 2★=0.94). */
  scale?: number;
}

/** Atraso padrão do "respiro" do baseFx. */
const D0 = 0.12;

const BASE_TEX: Record<BaseSkillId, (c: BaseTexCtx) => void> = {
  // === MAGO (10) ===
  'hb-mago-esfera': (c) => {
    // Esfera arcana voa com textura real de arcana.png (sincronizada com TRAVEL_TIMING.orbita: prep 0.5, flight 0.4)
    c.T.spawn({ id: 'arcana', x: c.cx, y: 1.4, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 1.5, w1: 2.0, dur: 0.42, delay: 0.52, aim: true, ease: 'linear', fadeIn: 0.1, fadeOut: 0.1 });
  },
  'hb-mago-gelo': () => {}, // lança animada em render/heroFx.ts
  'hb-mago-raio': (c) => c.pts.slice(0, 4).forEach(([x, z], i) => strike(c.T, x, z, D0 + 0.18 + i * 0.13, 1.85)),
  'hb-mago-rubro': (c) => c.pts.slice(0, 4).forEach(([x, z], i) => strike(c.T, x, z, D0 + 0.1 + i * 0.13, 1.95, 0xff2d3d)),
  'hb-mago-fogo': () => {}, // bola de fogo animada em render/heroFx.ts
  'hb-mago-veneno': (c) => {
    c.T.spawn({ id: 'selo', x: c.tx, z: c.tz, ground: true, w: 0.8, w1: 2.4, dur: 1.1, delay: 0.35, spin: 2, tint: 0x4ade80, fadeOut: 0.45 });
  },
  'hb-mago-misseis': (c) =>
    c.pts.slice(0, 4).forEach(([x, z], i) => c.T.spawn({ id: 'dardo', x: c.cx + rnd(0.7), y: 1.25, z: c.cz + rnd(0.5), to: { x, y: 1.0, z }, w: 1.65, dur: 0.56, delay: D0 + 0.04 + i * 0.08, aim: true, hoverFrac: 0.36, hoverLift: 1.6 + (i % 2) * 0.35, fadeOut: 0.14 })),
  'hb-mago-passo': (c) => {
    c.T.spawn({ id: 'vortice', x: c.cx, z: c.cz, ground: true, w: 1.3, w1: 2.0, dur: 0.65, delay: 0.02, spin: 6, fadeOut: 0.5 });
    c.T.spawn({ id: 'dardo', x: c.cx, y: 1.3, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 1.75, dur: 0.62, delay: 0.2, aim: true, hoverFrac: 0.32, hoverLift: 1.4, fadeOut: 0.12 });
  },
  'hb-mago-feixe': (c) => {
    c.pts.slice(0, 3).forEach(([x, z], i) => {
      c.T.spawn({ id: 'arcana', x, y: 1.0, z, w: 1.4, w1: 2.3, dur: 0.55, delay: D0 + 0.18 + i * 0.06, spin: i % 2 ? -5 : 5, fadeOut: 0.45 });
    });
  },
  'hb-mago-vortice': (c) => {
    c.T.spawn({ id: 'vortice', x: c.tx, z: c.tz, ground: true, w: 3.4, w1: 1.5, dur: 1.05, delay: D0 + 0.08, spin: 7, fadeOut: 0.35 });
    c.T.spawn({ id: 'vortice', x: c.tx, y: 0.85, z: c.tz, w: 2.2, w1: 1.0, dur: 0.95, delay: D0 + 0.12, spin: -6, alpha: 0.85, fadeOut: 0.35 });
  },

  // === GUERREIRO (10) ===
  'hb-gue-golpe': (c) => {
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.05, z: c.tz, w: 2.2, w1: 3.1, dur: 0.5, delay: D0 + 0.08, rot: -0.25, fadeOut: 0.45 });
  },
  'hb-gue-giro': (c) => {
    c.hero?.tornado({ de: [c.cx, c.cz], ate: [clampX(c.cx + rnd(1.2)), clampZ(c.cz + rnd(0.9))], escala: 0.6, cor: 0xd9e4f2, delay: D0, dur: 1.3 });
    c.T.spawn({ id: 'corte', x: c.cx, y: 1.0, z: c.cz, w: 2.3, w1: 3.0, dur: 0.6, delay: D0 + 0.06, spin: 10, fadeOut: 0.45 });
  },
  'hb-gue-grito': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.4, w1: 3.2, dur: 0.9, delay: D0, spin: 3, tint: 0xff6b35, fadeOut: 0.45 });
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.0, z: c.tz, w: 1.8, w1: 2.4, dur: 0.45, delay: D0 + 0.14, fadeOut: 0.5 });
  },
  'hb-gue-quebra': (c) => {
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.2, w1: 2.6, dur: 0.9, delay: D0 + 0.18, fadeOut: 0.45 });
    c.T.spawn({ id: 'rocha', x: c.tx, z: c.tz, base: true, w: 1.6, w1: 2.2, dur: 0.7, delay: D0 + 0.2, fadeOut: 0.5 });
  },
  'hb-gue-investida': (c) => {
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.05, z: c.tz, w: 2.0, w1: 2.9, dur: 0.5, delay: D0 + 0.24, rot: 0.2, fadeOut: 0.45 });
  },
  'hb-gue-sangria': (c) => {
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.0, w1: 2.8, dur: 0.55, delay: D0 + 0.12, fadeOut: 0.45 });
  },
  'hb-gue-soco': (c) => {
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.4, w1: 3.4, dur: 1.05, delay: D0 + 0.3, fadeOut: 0.45 });
    c.T.spawn({ id: 'rocha', x: c.tx, z: c.tz, base: true, w: 1.9, w1: 2.5, dur: 0.7, delay: D0 + 0.32, fadeOut: 0.5 });
  },
  'hb-gue-machado': (c) => {
    c.pts.slice(0, 2).forEach(([x, z], i) => {
      c.T.spawn({ id: 'corte', x, y: 1.05, z, w: 1.7, w1: 2.3, dur: 0.45, delay: D0 + 0.18 + i * 0.22, mirror: i === 1, fadeOut: 0.45 });
    });
  },
  'hb-gue-espada': (c) => {
    const [px, pz] = c.pts[0] ?? [c.tx, c.tz];
    c.T.spawn({ id: 'espada', x: px, y: 5.2, z: pz, to: { x: px, y: 1.5, z: pz }, w: 1.55, w1: 1.85, dur: 0.36, delay: D0 + 0.08, ease: 'in', fadeIn: 0.08, fadeOut: 0.28 });
    c.T.spawn({ id: 'cratera', x: px, z: pz, ground: true, w: 1.3, w1: 3.2, dur: 1.05, delay: D0 + 0.4, fadeOut: 0.45 });
    c.T.spawn({ id: 'corte', x: px, y: 1.1, z: pz, w: 1.8, w1: 2.8, dur: 0.5, delay: D0 + 0.4, fadeOut: 0.45 });
  },
  'hb-gue-fissura': (c) => {
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const px = c.cx + ((c.tx - c.cx) * i) / steps;
      const pz = c.cz + ((c.tz - c.cz) * i) / steps;
      c.T.spawn({ id: 'cratera', x: px, z: pz, ground: true, w: 1.0, w1: 2.1, dur: 1.0, delay: D0 + 0.06 + i * 0.08, rot: rnd(3), fadeOut: 0.45 });
      c.T.spawn({ id: 'fogo', x: px, y: 0.7, z: pz, w: 0.8, w1: 1.7, dur: 0.48, delay: D0 + 0.08 + i * 0.08, fadeOut: 0.55 });
    }
  },

  // === TANQUE (10) ===
  'hb-tan-bastiao': (c) => {
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.1, z: c.cz, w: 1.9, w1: 2.6, dur: 0.95, delay: D0, fadeOut: 0.45 });
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.5, w1: 3.0, dur: 0.95, delay: D0, spin: 2, tint: 0x38bdf8, fadeOut: 0.45 });
  },
  'hb-tan-provocar': (c) => {
    c.T.spawn({ id: 'corrente', x: c.cx, y: 1.05, z: c.cz, w: 1.6, w1: 2.6, dur: 0.8, delay: D0 + 0.04, fadeOut: 0.45 });
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.4, w1: 3.2, dur: 0.9, delay: D0, spin: -2, tint: 0xfb923c, fadeOut: 0.45 });
  },
  'hb-tan-abalo': (c) => {
    c.T.spawn({ id: 'cratera', x: c.cx, z: c.cz, ground: true, w: 1.5, w1: 3.6, dur: 1.1, delay: D0 + 0.08, fadeOut: 0.45 });
    ring(c.cx, c.cz, 1.8, 4, (x, z, i) => c.T.spawn({ id: 'rocha', x, z, base: true, w: 1.1, w1: 1.55, dur: 0.7, delay: D0 + 0.1 + i * 0.05, mirror: i % 2 === 0, fadeOut: 0.5 }));
  },
  'hb-tan-guarda': (c) => {
    c.pts.slice(0, 4).forEach(([x, z], i) => {
      c.T.spawn({ id: 'escudo', x, y: 1.05, z, w: 1.4, w1: 1.95, dur: 0.85, delay: D0 + 0.04 + i * 0.06, tint: 0x86efac, fadeOut: 0.45 });
    });
  },
  'hb-tan-cabecada': (c) => {
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.2, w1: 2.5, dur: 0.85, delay: D0 + 0.24, fadeOut: 0.45 });
    c.T.spawn({ id: 'escudo', x: c.tx, y: 1.0, z: c.tz, w: 1.6, w1: 2.2, dur: 0.5, delay: D0 + 0.24, fadeOut: 0.45 });
  },
  'hb-tan-represalia': (c) => ring(c.cx, c.cz, 1.25, 4, (x, z, i) => c.T.spawn({ id: 'espinhos', x, z, base: true, w: 0.3, w1: 1.35, dur: 1.05, delay: D0 + i * 0.05, mirror: i % 2 === 1, fadeOut: 0.4 })),
  'hb-tan-escudada': (c) => {
    c.pts.slice(0, 2).forEach(([x, z], i) => {
      c.T.spawn({ id: 'escudo', x, y: 1.05, z, w: 1.4, w1: 2.0, dur: 0.5, delay: D0 + 0.18 + i * 0.2, fadeOut: 0.45 });
    });
  },
  'hb-tan-martelo': (c) => {
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.3, w1: 3.0, dur: 0.95, delay: D0 + 0.28, fadeOut: 0.45 });
    c.pts.slice(0, 3).forEach(([x, z], i) => strike(c.T, x, z, D0 + 0.28 + i * 0.05, i === 0 ? 2.3 : 1.55));
  },
  'hb-tan-corrente': (c) => {
    const [px, pz] = c.pts[0] ?? [c.tx, c.tz];
    c.T.spawn({ id: 'corrente', x: px, y: 1.05, z: pz, w: 1.8, w1: 2.8, dur: 0.75, delay: D0 + 0.18, fadeOut: 0.45 });
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.05, z: c.cz, w: 1.4, w1: 1.9, dur: 0.7, delay: D0 + 0.1, fadeOut: 0.45 });
  },
  'hb-tan-muralha': (c) => {
    c.T.spawn({ id: 'escudo', x: c.cx, y: 1.2, z: c.cz, w: 2.1, w1: 2.9, dur: 1.15, delay: D0 + 0.05, fadeOut: 0.45 });
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.6, w1: 3.2, dur: 1.15, delay: D0 + 0.04, spin: 1.8, tint: 0x38bdf8, fadeOut: 0.45 });
  },

  // === ASSASSINO (10) ===
  'hb-ass-execucao': (c) => {
    c.T.spawn({ id: 'adaga', x: c.cx, y: 1.1, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 1.8, dur: 0.42, delay: D0 + 0.02, aim: true, hoverFrac: 0.34, hoverLift: 1.4, fadeOut: 0.14 });
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 1.9, w1: 2.6, dur: 0.45, delay: D0 + 0.26, fadeOut: 0.45 });
  },
  'hb-ass-lamina': (c) => {
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.0, z: c.tz, w: 1.9, w1: 2.5, dur: 0.4, delay: D0 + 0.08, tint: 0xe879f9, rot: 0.35, fadeOut: 0.45 });
    c.T.spawn({ id: 'corte', x: c.tx, y: 1.0, z: c.tz, w: 1.9, w1: 2.5, dur: 0.4, delay: D0 + 0.18, tint: 0xc084fc, rot: -0.35, mirror: true, fadeOut: 0.45 });
  },
  'hb-ass-fumaca': (c) => {
    c.T.spawn({ id: 'fumaca', x: c.cx, y: 0.85, z: c.cz, w: 1.8, w1: 3.4, dur: 0.95, delay: D0, fadeOut: 0.45 });
    c.T.spawn({ id: 'fumaca', x: c.cx + 0.4, y: 1.1, z: c.cz - 0.3, w: 1.3, w1: 2.4, dur: 0.85, delay: D0 + 0.1, mirror: true, alpha: 0.85, fadeOut: 0.45 });
  },
  'hb-ass-dardo': () => {
    // Textura sai no impacto (playBaseTexImpact -> veneno.png)
  },
  'hb-ass-danca': (c) => {
    for (let i = 0; i < 2; i++) c.T.spawn({ id: 'sombra', x: c.cx, y: 0.9, z: c.cz, w: 2.2, w1: 2.9, dur: 0.6, delay: D0 + i * 0.1, spin: i ? -9 : 9, alpha: 0.9, fadeOut: 0.5 });
  },
  'hb-ass-passo': (c) => {
    c.T.spawn({ id: 'fumaca', x: c.cx, y: 0.85, z: c.cz, w: 1.4, w1: 2.4, dur: 0.7, delay: 0.02, fadeOut: 0.45 });
    c.T.spawn({ id: 'sombra', x: c.tx, y: 0.95, z: c.tz, w: 2.0, w1: 2.6, dur: 0.45, delay: D0 + 0.24, rot: rnd(0.6), fadeOut: 0.5 });
  },
  'hb-ass-mortal': (c) => {
    c.T.spawn({ id: 'sangue', x: c.tx, y: 1.0, z: c.tz, w: 2.2, w1: 3.0, dur: 0.5, delay: D0 + 0.46, fadeOut: 0.45 });
  },
  'hb-ass-adaga': (c) => {
    c.pts.slice(0, 2).forEach(([x, z], i) => {
      c.T.spawn({ id: 'adaga', x: c.cx + rnd(0.4), y: 1.15, z: c.cz + rnd(0.3), to: { x, y: 1.0, z }, w: 1.8, dur: 0.44, delay: D0 + 0.02 + i * 0.14, aim: true, hoverFrac: 0.36, hoverLift: 1.5, fadeOut: 0.14 });
    });
  },
  'hb-ass-kunais': (c) => {
    c.pts.slice(0, 5).forEach(([x, z], i) => {
      c.T.spawn({ id: i % 2 === 0 ? 'kunai' : 'adaga', x: c.cx + rnd(0.6), y: 1.1, z: c.cz + rnd(0.5), to: { x, y: 1.0, z }, w: 1.65, dur: 0.44, delay: D0 + 0.03 + i * 0.06, aim: true, hoverFrac: 0.34, hoverLift: 1.45 + (i % 2) * 0.3, fadeIn: 0.08, fadeOut: 0.14 });
    });
  },
  'hb-ass-corte-x': (c) => {
    const [px, pz] = c.pts[0] ?? [c.tx, c.tz];
    c.T.spawn({ id: 'sangue', x: px, y: 1.05, z: pz, w: 2.3, w1: 3.4, dur: 0.6, delay: D0 + 0.1, fadeOut: 0.45 });
  },

  // === CURANDEIRO (10) ===
  'hb-cur-luz': (c) => {
    c.pts.slice(0, 2).forEach(([x, z], i) => {
      c.T.spawn({ id: 'selo', x, z, ground: true, w: 1.4, w1: 2.5, dur: 1.0, delay: D0 + 0.06 + i * 0.08, spin: 2.2, fadeOut: 0.45 });
      c.T.spawn({ id: 'luz', x, z, base: true, w: 1.9, w1: 2.3, dur: 0.95, delay: D0 + 0.1 + i * 0.07, fadeIn: 0.18, fadeOut: 0.4 });
    });
  },
  'hb-cur-onda': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.6, w1: 3.8, dur: 1.0, delay: D0, spin: 2, fadeOut: 0.45 });
    waveBurst(c.T, c.cx, c.cz, 3.0, 4, 1.5, 0x86efac);
  },
  'hb-cur-veu': (c) => {
    c.pts.slice(0, 3).forEach(([x, z], i) => {
      c.T.spawn({ id: 'escudo', x, y: 1.05, z, w: 1.5, w1: 2.1, dur: 0.9, delay: D0 + 0.06 + i * 0.08, tint: 0xfde68a, fadeOut: 0.45 });
    });
  },
  'hb-cur-raio': (c) => {
    c.T.spawn({ id: 'lanca-luz', x: c.cx, y: 1.25, z: c.cz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 1.9, dur: 0.46, delay: D0 + 0.04, aim: true, hoverFrac: 0.32, hoverLift: 1.4, fadeOut: 0.15 });
    c.T.spawn({ id: 'luz', x: c.tx, z: c.tz, base: true, w: 1.4, w1: 1.9, dur: 0.65, delay: D0 + 0.3, alpha: 0.85, fadeIn: 0.12, fadeOut: 0.45 });
  },
  'hb-cur-grilhao': (c) => {
    c.pts.slice(0, 3).forEach(([x, z], i) => {
      c.T.spawn({ id: 'corrente', x, y: 1.0, z, w: i === 0 ? 2.0 : 1.4, w1: i === 0 ? 2.7 : 1.9, dur: 0.85, delay: D0 + 0.14 + i * 0.06, fadeOut: 0.45 });
    });
  },
  'hb-cur-passo': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 1.5, w1: 2.4, dur: 0.8, delay: 0.02, spin: 3, fadeOut: 0.45 });
    const [ax, az] = c.pts[0] ?? [c.cx, c.cz];
    c.T.spawn({ id: 'luz', x: ax, z: az, base: true, w: 1.8, w1: 2.2, dur: 0.85, delay: D0 + 0.1, fadeOut: 0.45 });
  },
  'hb-cur-chuva': (c) => {
    c.pts.slice(0, 3).forEach(([x, z], i) => {
      c.T.spawn({ id: 'selo', x, z, ground: true, w: 1.2, w1: 2.2, dur: 1.0, delay: D0 + 0.1 + i * 0.08, spin: 2, tint: 0x5eead4, fadeOut: 0.45 });
      c.T.spawn({ id: 'onda', x, z, base: true, w: 1.1, w1: 1.7, dur: 0.75, delay: D0 + 0.14 + i * 0.1, faceDir: false, tint: 0x5eead4, fadeOut: 0.45 });
    });
  },
  'hb-cur-prece': (c) => {
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.0, w1: 3.8, dur: 1.15, delay: D0, spin: 2, tint: 0xfff7ae, fadeOut: 0.45 });
    c.pts.slice(0, 3).forEach(([x, z], i) => c.T.spawn({ id: 'luz', x, z, base: true, w: 2.0, w1: 2.4, dur: 1.0, delay: D0 + 0.1 + i * 0.07, fadeIn: 0.18, fadeOut: 0.4 }));
  },
  'hb-cur-santuario': (c) => {
    const [ax, az] = c.pts[0] ?? [c.cx, c.cz];
    c.T.spawn({ id: 'selo', x: ax, z: az, ground: true, w: 2.0, w1: 4.2, dur: 1.45, delay: D0 + 0.04, spin: 1.8, fadeOut: 0.4 });
    c.T.spawn({ id: 'luz', x: ax, z: az, base: true, w: 2.2, w1: 2.8, dur: 1.1, delay: D0 + 0.12, fadeIn: 0.18, fadeOut: 0.45 });
  },
  'hb-cur-pilar': (c) => {
    c.T.spawn({ id: 'lanca-luz', x: c.tx, y: 5.0, z: c.tz, to: { x: c.tx, y: 1.0, z: c.tz }, w: 1.7, dur: 0.34, delay: D0 + 0.06, aim: true, ease: 'in', fadeIn: 0.08, fadeOut: 0.18 });
    c.T.spawn({ id: 'selo', x: c.tx, z: c.tz, ground: true, w: 1.2, w1: 2.2, dur: 0.9, delay: D0 + 0.1, spin: 2.5, tint: 0xffe45e, alpha: 0.82, fadeOut: 0.45 });
    c.T.spawn({ id: 'luz', x: c.tx, z: c.tz, base: true, w: 1.5, w1: 2.0, dur: 0.7, delay: D0 + 0.24, alpha: 0.72, fadeIn: 0.1, fadeOut: 0.45 });
  },
  // === BOSSES PvE ===
  'hb-pve-golem-slam': (c) => {
    c.T.spawn({ id: 'cratera', x: c.cx, z: c.cz, ground: true, w: 1.8, w1: 4.4, dur: 1.15, delay: D0 + 0.12, fadeOut: 0.45 });
    c.T.spawn({ id: 'rocha', x: c.cx, z: c.cz, base: true, w: 1.2, w1: 2.4, dur: 0.7, delay: D0 + 0.14, fadeOut: 0.5 });
    for (const [px, pz] of c.pts.slice(0, 5)) {
      c.T.spawn({ id: 'fogo', x: px, y: 0.75, z: pz, w: 1.0, w1: 2.0, dur: 0.48, delay: D0 + 0.18, fadeOut: 0.5 });
    }
  },
  'hb-pve-dragon-breath': (c) => {
    // Leque épico de 10 rajadas de fogo saindo da boca do Dragão (y=2.3) até o cone de impacto!
    for (let i = 0; i < 10; i++) {
      const spread = ((i % 5) - 2) * 0.78;
      const dx = c.tx - c.cx;
      const dz = c.tz - c.cz;
      const len = Math.hypot(dx, dz) || 1;
      const px = -dz / len;
      const pz = dx / len;
      const ex = clampX(c.tx + px * spread + rnd(0.45));
      const ez = clampZ(c.tz + pz * spread + rnd(0.45));
      c.T.spawn({
        id: 'fogo',
        x: c.cx + dx * 0.12,
        y: 2.35,
        z: c.cz + dz * 0.12,
        to: { x: ex, y: 0.65, z: ez },
        w: 1.35,
        w1: 3.1,
        dur: 0.46,
        delay: D0 + 0.08 + i * 0.045,
        alpha: 0.94,
        fadeOut: 0.42,
      });
    }
    c.T.spawn({ id: 'cratera', x: c.tx, z: c.tz, ground: true, w: 1.8, w1: 4.8, dur: 1.25, delay: D0 + 0.22, tint: 0xff6b1a, fadeOut: 0.45 });
  },
  'hb-pve-hydra-triad': (c) => {
    // Explosão simultânea de FOGO + GELO + RAIO pintados nos alvos atingidos!
    const targets = c.pts.length > 0 ? c.pts.slice(0, 6) : [[c.tx, c.tz] as const];
    targets.forEach(([px, pz], i) => {
      const elem = i % 3;
      if (elem === 0) {
        c.T.spawn({ id: 'fogo', x: px, y: 0.8, z: pz, w: 1.2, w1: 3.1, dur: 0.62, delay: D0 + 0.14 + i * 0.05, alpha: 0.95, fadeOut: 0.45 });
        c.T.spawn({ id: 'cratera', x: px, z: pz, ground: true, w: 1.2, w1: 2.8, dur: 1.0, delay: D0 + 0.18, tint: 0xff5a14, fadeOut: 0.45 });
      } else if (elem === 1) {
        c.T.spawn({ id: 'gelo', x: px, z: pz, base: true, w: 0.7, w1: 2.8, dur: 1.0, delay: D0 + 0.16 + i * 0.05, fadeOut: 0.45 });
      } else {
        c.T.spawn({ id: 'raio', x: px, z: pz, base: true, w: 1.2, w1: 2.4, dur: 0.55, delay: D0 + 0.18 + i * 0.05, tint: 0xc084fc, fadeOut: 0.5 });
      }
    });
    c.T.spawn({ id: 'selo', x: c.cx, z: c.cz, ground: true, w: 2.2, w1: 5.2, dur: 1.1, delay: D0 + 0.06, spin: 3.5, tint: 0xc084fc, fadeOut: 0.45 });
  },
};

/** Habilidade base: receita própria garantida para todas as 50 skills, escalada pelo nível de estrela! */
export function playBaseTex(ctx: BaseTexCtx, skillId: BaseSkillId, _style: string, _color: number) {
  const s = ctx.scale ?? 0.74;
  const real = ctx.T;
  const T = {
    spawn: (o: TexSpawn) => {
      // Decais no chão em skills base ficam ainda mais contidos pra não poluir a arena!
      const mul = o.ground ? s * 0.84 : s;
      return real.spawn({
        ...o,
        w: o.w * mul,
        w1: o.w1 === undefined ? undefined : o.w1 * mul,
      });
    },
  } as unknown as TexFx;
  BASE_TEX[skillId]({ ...ctx, T });
}

/** Impacto de projétil (hb-mago-gelo/fogo/veneno/esfera/passo, hb-ass-dardo): chamado no instante real da chegada. */
export function playBaseTexImpact(T: TexFx, skillId: BaseSkillId, x: number, z: number, main: boolean, color: number, scale = 0.74) {
  const s = (main ? 1 : 0.62) * scale;
  switch (skillId) {
    case 'hb-mago-esfera':
      T.spawn({ id: 'arcana', x, y: 1.0, z, w: 1.6 * s, w1: 2.4 * s, dur: 0.5, rot: rnd(0.8), fadeOut: 0.5 });
      if (main && scale >= 0.9) T.spawn({ id: 'selo', x, z, ground: true, w: 1.0 * s, w1: 2.2 * s, dur: 0.75, spin: 3, tint: 0x38f2ff, fadeOut: 0.5 });
      break;
    case 'hb-mago-gelo':
      T.spawn({ id: 'gelo', x, z, base: true, w: 0.5 * s, w1: 2.2 * s, dur: 0.95, fadeOut: 0.45 });
      break;
    case 'hb-mago-fogo':
      T.spawn({ id: 'fogo', x, y: 0.75, z, w: 1.1 * s, w1: 2.9 * s, dur: 0.5, alpha: 0.95, fadeOut: 0.55 });
      if (main) T.spawn({ id: 'cratera', x, z, ground: true, w: 1.1 * s, w1: 2.4 * s, dur: 0.85, fadeOut: 0.45 });
      break;
    case 'hb-mago-veneno':
    case 'hb-ass-dardo':
      T.spawn({ id: 'veneno', x, z, base: true, w: 0.8 * s, w1: (skillId === 'hb-mago-veneno' ? 2.4 : 1.7) * s, dur: 1.0, fadeOut: 0.45 });
      break;
    case 'hb-mago-passo':
      T.spawn({ id: 'arcana', x, y: 1.0, z, w: 1.3 * s, w1: 1.9 * s, dur: 0.42, rot: rnd(0.8), alpha: 0.9, fadeOut: 0.55 });
      break;
    default:
      hitEl(T, x, z, elementoDe(color), 1.9 * s, 0);
  }
}
