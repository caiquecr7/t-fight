// Coreografias visuais leves das Habilidades Base (0★–2★): 30 skills, 12 estilos, paleta própria por skill.
// Mais discretas que as dos Super Poderes (superFx.ts): sem banner, sem hit-stop e sem flash de tela.

import type { SoundName } from '../../../ui/sound';
import type { BaseSkillId } from '../battle/baseSkills';
import type { VfxManager } from './vfx';

export interface BaseFxCtx {
  vfx: VfxManager;
  /** Espelhamento da câmera (-1 quando a visão de combate está invertida). */
  flip: number;
  shake: (sec: number) => void;
  after: (delaySec: number, fn: () => void) => void;
  sound: (name: SoundName) => void;
}

export interface BaseCastInfo {
  skillId: BaseSkillId;
  x: number;
  z: number;
  tx: number;
  tz: number;
  /** Posições dos afetados (inimigos ou aliados), no espaço da simulação. */
  pts: ReadonlyArray<readonly [number, number]>;
}

type BaseFxStyle =
  | 'orbe' // explosão curta no alvo
  | 'frio' // estilhaços de gelo no alvo
  | 'cadeia' // anéis ligando os alvos em sequência
  | 'nevoa' // nuvem que sobe em área
  | 'pulso' // anéis saindo do conjurador
  | 'corte' // talhos no(s) alvo(s)
  | 'giro' // anel + talhos em volta do conjurador
  | 'aura' // fagulhas subindo nos aliados
  | 'salto' // rastro do conjurador até o alvo
  | 'cura' // cruzes verdes/douradas
  | 'tremor' // ondas de chão + tremor curto
  | 'escudo' // anéis de proteção nos aliados
  | 'veneno'; // gotas tóxicas no alvo

interface BaseFxDef {
  style: BaseFxStyle;
  color: number;
  accent: number;
  power?: number;
}

const D = (style: BaseFxStyle, color: number, accent: number, power = 1): BaseFxDef => ({ style, color, accent, power });

export const BASE_FX: Record<BaseSkillId, BaseFxDef> = {
  // Mago
  'hb-mago-esfera': D('orbe', 0x38f2ff, 0xff4fd8, 1.1),
  'hb-mago-gelo': D('frio', 0x7dd3fc, 0xffffff),
  'hb-mago-raio': D('cadeia', 0xffe45e, 0x7dd3fc),
  'hb-mago-nevoa': D('nevoa', 0xbae6fd, 0xa78bfa, 1.1),
  'hb-mago-barreira': D('escudo', 0xa78bfa, 0x38f2ff),
  'hb-mago-passo': D('salto', 0x8b5cf6, 0xe879f9),
  // Guerreiro
  'hb-gue-golpe': D('corte', 0xffb703, 0xff4d4d, 1.2),
  'hb-gue-giro': D('giro', 0xff6b4a, 0xffb703),
  'hb-gue-grito': D('aura', 0xff3b30, 0xffd43b),
  'hb-gue-quebra': D('orbe', 0xcbd5e1, 0x38bdf8),
  'hb-gue-investida': D('salto', 0xf59e0b, 0xffffff),
  'hb-gue-sangria': D('corte', 0xdc2626, 0xff8c42),
  // Tanque
  'hb-tan-bastiao': D('escudo', 0x38bdf8, 0xffffff, 1.2),
  'hb-tan-provocar': D('pulso', 0xfb923c, 0xfde68a),
  'hb-tan-abalo': D('tremor', 0xf59e0b, 0x92400e),
  'hb-tan-guarda': D('escudo', 0x4ade80, 0x38bdf8),
  'hb-tan-cabecada': D('salto', 0x38bdf8, 0xffd43b),
  'hb-tan-represalia': D('aura', 0x4ade80, 0xf59e0b),
  // Assassino
  'hb-ass-execucao': D('salto', 0xc084fc, 0xff2d55, 1.2),
  'hb-ass-lamina': D('corte', 0xe879f9, 0xffffff),
  'hb-ass-fumaca': D('nevoa', 0x9ca3af, 0xc084fc),
  'hb-ass-dardo': D('veneno', 0x4ade80, 0xc084fc),
  'hb-ass-danca': D('giro', 0xff2d55, 0xc084fc),
  'hb-ass-passo': D('salto', 0x7c3aed, 0xf43f5e),
  // Curandeiro
  'hb-cur-luz': D('cura', 0xfde68a, 0x4ade80),
  'hb-cur-onda': D('pulso', 0x4ade80, 0xfde68a),
  'hb-cur-veu': D('escudo', 0xfde68a, 0xffffff),
  'hb-cur-raio': D('orbe', 0xffe45e, 0x4ade80),
  'hb-cur-grilhao': D('nevoa', 0xfde68a, 0xffffff),
  'hb-cur-passo': D('salto', 0x86efac, 0xffffff),
};

const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;

/** Executa a coreografia leve da Habilidade Base. Coordenadas chegam no espaço da simulação (sem flip). */
export function playBaseFx(ctx: BaseFxCtx, info: BaseCastInfo) {
  const def = BASE_FX[info.skillId];
  if (!def) return;
  const { vfx, flip, after } = ctx;
  const k = def.power ?? 1;
  const { color, accent } = def;
  const cx = info.x * flip;
  const cz = info.z * flip;
  const tx = info.tx * flip;
  const tz = info.tz * flip;
  const pts = (info.pts.length > 0 ? info.pts : [[info.tx, info.tz] as const]).map(([x, z]) => [x * flip, z * flip] as const);

  // Prelúdio comum: anel discreto no conjurador
  vfx.spawnRuneRing(cx, cz, color, 1.5, 0.35);

  switch (def.style) {
    case 'orbe': {
      after(0.2, () => {
        for (const [px, pz] of pts) {
          vfx.spawnStarburst(px, 1.0, pz, color, 2.6 * k, 0.3);
          vfx.spawnRuneRing(px, pz, accent, 2.4 * k, 0.45);
          vfx.spawnSparks(px, 0.8, pz, color, 12, 5.5);
        }
        vfx.spawnFlashLight(tx, 1.8, tz, color, 6 * k, 10, 0.35);
        ctx.shake(0.18);
        ctx.sound('magia');
      });
      break;
    }
    case 'frio': {
      after(0.22, () => {
        vfx.spawnStarburst(tx, 1.0, tz, color, 2.8, 0.34);
        vfx.spawnRuneRing(tx, tz, accent, 2.2, 0.55);
        vfx.spawnSparks(tx, 0.8, tz, accent, 16, 6, true);
        vfx.spawnSparks(tx, 0.4, tz, color, 10, 3.2);
        ctx.shake(0.15);
        ctx.sound('magia');
      });
      break;
    }
    case 'cadeia': {
      pts.forEach(([px, pz], i) => {
        after(0.1 + i * 0.1, () => {
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, 1.9, 0.4);
          vfx.spawnSparks(px, 0.8, pz, color, 10, 5);
        });
      });
      ctx.shake(0.15);
      break;
    }
    case 'nevoa': {
      for (let i = 0; i < 3; i++) {
        after(0.12 + i * 0.12, () => {
          vfx.spawnRuneRing(tx, tz, i % 2 ? accent : color, (2.0 + i * 0.9) * k, 0.65);
          vfx.spawnSparks(tx + rnd(0.8), 0.2 + i * 0.3, tz + rnd(0.8), i % 2 ? accent : color, 10, 2.6, true);
        });
      }
      ctx.sound('magia');
      break;
    }
    case 'pulso': {
      for (let i = 0; i < 3; i++) {
        after(0.08 + i * 0.1, () => {
          vfx.spawnRuneRing(cx, cz, i % 2 ? accent : color, (2.0 + i * 1.3) * k, 0.55);
        });
      }
      vfx.spawnSparks(cx, 0.8, cz, color, 12, 4.4);
      ctx.sound('lance');
      break;
    }
    case 'corte': {
      pts.slice(0, 3).forEach(([px, pz], i) => {
        after(0.1 + i * 0.08, () => {
          vfx.spawnSlash(px, pz, i % 2 ? accent : color, k > 1);
          vfx.spawnSparks(px, 1.0, pz, color, 8, 5);
        });
      });
      ctx.shake(0.16);
      ctx.sound('lance');
      break;
    }
    case 'giro': {
      vfx.spawnRuneRing(cx, cz, accent, 3.0, 0.5);
      for (let i = 0; i < 3; i++) {
        after(0.06 + i * 0.07, () => {
          vfx.spawnSlash(cx + rnd(0.9), cz + rnd(0.9), i % 2 ? accent : color, false);
          vfx.spawnSparks(cx, 0.8, cz, color, 8, 5);
        });
      }
      ctx.shake(0.16);
      ctx.sound('lance');
      break;
    }
    case 'aura': {
      pts.forEach(([px, pz], i) => {
        after(0.05 + i * 0.05, () => {
          vfx.spawnSparks(px, 0.3, pz, i % 2 ? accent : color, 10, 3.6, true);
          vfx.spawnRuneRing(px, pz, color, 1.4, 0.45);
        });
      });
      vfx.spawnFlashLight(cx, 1.8, cz, color, 5, 9, 0.4);
      ctx.sound('crit-guerreiro');
      break;
    }
    case 'salto': {
      const steps = 4;
      for (let i = 1; i <= steps; i++) {
        after(0.04 + i * 0.04, () => {
          const px = cx + ((tx - cx) * i) / steps;
          const pz = cz + ((tz - cz) * i) / steps;
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, 1.2, 0.3);
          vfx.spawnSparks(px, 0.7, pz, color, 5, 3.8);
        });
      }
      after(0.26, () => {
        vfx.spawnSlash(tx, tz, color, false);
        vfx.spawnStarburst(tx, 1.0, tz, accent, 2.4, 0.3);
        vfx.spawnSparks(tx, 0.9, tz, color, 10, 6);
        ctx.shake(0.18);
        ctx.sound('crit-assassino');
      });
      break;
    }
    case 'cura': {
      pts.forEach(([px, pz], i) => {
        after(0.1 + i * 0.06, () => {
          vfx.spawnRuneRing(px, pz, color, 1.8, 0.5);
          vfx.spawnSparks(px, 0.3, pz, i % 2 ? accent : color, 10, 3, true);
        });
      });
      ctx.sound('cura');
      break;
    }
    case 'tremor': {
      for (let i = 0; i < 3; i++) {
        after(0.08 + i * 0.1, () => {
          vfx.spawnRuneRing(cx, cz, i % 2 ? accent : color, (2.0 + i * 1.3) * k, 0.5);
          vfx.spawnSparks(cx + rnd(1.4), 0.3, cz + rnd(1.4), accent, 8, 5);
        });
      }
      ctx.shake(0.28);
      ctx.sound('crit-tanque');
      break;
    }
    case 'escudo': {
      pts.forEach(([px, pz], i) => {
        after(0.06 + i * 0.06, () => {
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, 1.9 * k, 0.55);
          vfx.spawnSparks(px, 0.9, pz, color, 8, 3.2);
        });
      });
      ctx.sound('carta-rara');
      break;
    }
    case 'veneno': {
      after(0.2, () => {
        vfx.spawnRuneRing(tx, tz, color, 2.2, 0.6);
        vfx.spawnSparks(tx, 0.4, tz, color, 14, 3.4, true);
        vfx.spawnSparks(tx, 0.9, tz, accent, 8, 4.5);
        ctx.sound('magia');
      });
      break;
    }
  }
}
