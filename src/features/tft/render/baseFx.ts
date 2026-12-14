// Coreografias visuais leves das Habilidades Base (0★–2★): 30 skills, 12 estilos, paleta própria por skill.
// Mais discretas que as dos Super Poderes (superFx.ts): sem banner, sem hit-stop e sem flash de tela.

import type { SoundName } from '../../../ui/sound';
import type { BaseSkillId } from '../battle/baseSkills';
import { boomerangDuration, type VfxManager } from './vfx';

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
  | 'veneno' // gotas tóxicas no alvo
  | 'bola' // bola de fogo que voa e explode em área ao contato (o fogo persistente vem do status)
  | 'rubro' // raios vermelhos do alto, com arcos saindo do conjurador
  | 'soco' // soco brutal: onda de choque, poeira e tremor
  | 'mortal' // mortal no ar e facada, com rastro
  | 'boomerang' // arma/escudo girando: vai, acerta e volta
  | 'trovao' // martelada com raio
  | 'chuva' // chuva de luz sobre os aliados
  | 'prece' // purificação: anéis dourados e luz subindo
  | 'planta'; // planta brota do chão e solta esporos (o veneno persistente vem do status)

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
  'hb-mago-rubro': D('rubro', 0xff2d3d, 0xffffff),
  'hb-mago-fogo': D('bola', 0xff6b1a, 0xffd43b, 1.1),
  'hb-mago-misseis': D('cadeia', 0xe879f9, 0x38f2ff),
  'hb-mago-veneno': D('planta', 0x4ade80, 0xbef264),
  'hb-mago-passo': D('salto', 0x8b5cf6, 0xe879f9),
  // Guerreiro
  'hb-gue-golpe': D('corte', 0xffb703, 0xff4d4d, 1.2),
  'hb-gue-giro': D('giro', 0xff6b4a, 0xffb703),
  'hb-gue-grito': D('aura', 0xff3b30, 0xffd43b),
  'hb-gue-quebra': D('orbe', 0xcbd5e1, 0x38bdf8),
  'hb-gue-investida': D('salto', 0xf59e0b, 0xffffff),
  'hb-gue-soco': D('soco', 0xfb923c, 0xfff7ed, 1.2),
  'hb-gue-machado': D('boomerang', 0xcbd5e1, 0xffb703),
  'hb-gue-sangria': D('corte', 0xdc2626, 0xff8c42),
  // Tanque
  'hb-tan-bastiao': D('escudo', 0x38bdf8, 0xffffff, 1.2),
  'hb-tan-provocar': D('pulso', 0xfb923c, 0xfde68a),
  'hb-tan-abalo': D('tremor', 0xf59e0b, 0x92400e),
  'hb-tan-guarda': D('escudo', 0x4ade80, 0x38bdf8),
  'hb-tan-cabecada': D('salto', 0x38bdf8, 0xffd43b),
  'hb-tan-escudada': D('boomerang', 0x38bdf8, 0xffffff),
  'hb-tan-martelo': D('trovao', 0x60a5fa, 0xffe45e),
  'hb-tan-represalia': D('aura', 0x4ade80, 0xf59e0b),
  // Assassino
  'hb-ass-execucao': D('salto', 0xc084fc, 0xff2d55, 1.2),
  'hb-ass-lamina': D('corte', 0xe879f9, 0xffffff),
  'hb-ass-fumaca': D('nevoa', 0x9ca3af, 0xc084fc),
  'hb-ass-dardo': D('veneno', 0x4ade80, 0xc084fc),
  'hb-ass-danca': D('giro', 0xff2d55, 0xc084fc),
  'hb-ass-mortal': D('mortal', 0xf43f5e, 0xc084fc),
  'hb-ass-adaga': D('boomerang', 0xe879f9, 0xffffff),
  'hb-ass-passo': D('salto', 0x7c3aed, 0xf43f5e),
  // Curandeiro
  'hb-cur-luz': D('cura', 0xfde68a, 0x4ade80),
  'hb-cur-onda': D('pulso', 0x4ade80, 0xfde68a),
  'hb-cur-veu': D('escudo', 0xfde68a, 0xffffff),
  'hb-cur-raio': D('orbe', 0xffe45e, 0x4ade80),
  'hb-cur-grilhao': D('nevoa', 0xfde68a, 0xffffff),
  'hb-cur-chuva': D('chuva', 0x5eead4, 0xfde68a),
  'hb-cur-prece': D('prece', 0xfff7ae, 0xffffff),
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
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, 1.5 * k, 0.45);
          vfx.spawnSparks(px, 0.9, pz, color, 3, 2.4);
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
    case 'bola': {
      // Bola de fogo grande voa até o alvo e explode em área ao contato
      vfx.spawnArcaneComet(cx, cz, tx, tz, color, {
        big: true,
        crit: false,
        onImpact: () => {
          for (const [px, pz] of pts) {
            const main = px === tx && pz === tz;
            vfx.spawnStarburst(px, 1.0, pz, main ? color : accent, (main ? 4.4 : 2.6) * k, 0.4);
            vfx.spawnRuneRing(px, pz, color, (main ? 5.2 : 3.0) * k, 0.55);
            vfx.spawnSparks(px, 0.8, pz, color, main ? 16 : 8, 7);
            for (let i = 0; i < (main ? 5 : 2); i++) vfx.spawnStatusPuff(px, pz, 'fogo');
          }
          vfx.spawnFlashLight(tx, 2.0, tz, color, 9 * k, 12, 0.5);
          ctx.shake(0.35);
          ctx.sound('magia-critico-impacto');
        },
      });
      after(0.55, () => vfx.spawnRuneRing(tx, tz, accent, 6.2 * k, 0.5));
      break;
    }
    case 'rubro': {
      pts.forEach(([px, pz], i) => {
        after(0.08 + i * 0.14, () => {
          vfx.spawnBolt(cx, cz, px, pz, color);
          vfx.spawnLightningStrike(px, pz, color);
          vfx.spawnRuneRing(px, pz, color, 2.4, 0.5);
          vfx.spawnSparks(px, 0.9, pz, accent, 8, 5);
          vfx.spawnSparks(px, 2.2, pz, color, 6, 1.2);
          ctx.shake(0.22);
          ctx.sound('magia-critico-impacto');
        });
      });
      break;
    }
    case 'soco': {
      after(0.32, () => {
        vfx.spawnStarburst(tx, 1.0, tz, color, 4.2 * k, 0.4);
        vfx.spawnStarburst(tx, 1.0, tz, accent, 2.6 * k, 0.3);
        vfx.spawnRuneRing(tx, tz, color, 4.6 * k, 0.6);
        vfx.spawnRuneRing(tx, tz, accent, 3.0 * k, 0.45);
        vfx.spawnSparks(tx, 0.6, tz, 0x92400e, 16, 6.5);
        vfx.spawnSparks(tx, 0.9, tz, color, 22, 8);
        vfx.spawnFlashLight(tx, 1.8, tz, color, 8 * k, 11, 0.45);
        for (const [px, pz] of pts) if (px !== tx || pz !== tz) vfx.spawnRuneRing(px, pz, color, 2.0, 0.45);
        ctx.shake(0.5);
        ctx.sound('crit-guerreiro');
      });
      after(0.46, () => vfx.spawnRuneRing(tx, tz, accent, 7.4 * k, 0.7));
      break;
    }
    case 'mortal': {
      const steps = 7;
      for (let i = 1; i <= steps; i++) {
        after(0.03 + i * 0.06, () => {
          const px = cx + ((tx - cx) * i) / steps;
          const pz = cz + ((tz - cz) * i) / steps;
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, 1.2, 0.3);
          vfx.spawnSparks(px, 0.6 + Math.sin((i / steps) * Math.PI) * 1.6, pz, i % 2 ? accent : color, 5, 3.6);
        });
      }
      after(0.5, () => {
        vfx.spawnSlash(tx, tz, color, true);
        vfx.spawnSlash(tx, tz, accent, true);
        vfx.spawnStarburst(tx, 1.0, tz, color, 3.6, 0.35);
        vfx.spawnRuneRing(tx, tz, accent, 3.4, 0.55);
        vfx.spawnSparks(tx, 0.9, tz, 0xff2d3d, 16, 7);
        ctx.shake(0.3);
        ctx.sound('crit-assassino');
      });
      break;
    }
    case 'boomerang': {
      const first = pts.slice(0, 2);
      const path: Array<readonly [number, number]> = [[cx, cz], ...first, [cx, cz]];
      vfx.spawnBoomerang(path, color, accent);
      const dur = boomerangDuration(path);
      let total = 0;
      for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      let acc = 0;
      for (let i = 1; i < path.length - 1; i++) {
        acc += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
        const [px, pz] = path[i];
        after((acc / Math.max(0.01, total)) * dur, () => {
          vfx.spawnSlash(px, pz, color, i === 1);
          vfx.spawnStarburst(px, 1.0, pz, accent, 2.4, 0.3);
          vfx.spawnSparks(px, 0.9, pz, color, 10, 6);
          ctx.shake(0.18);
          ctx.sound('lance');
        });
      }
      after(dur, () => vfx.spawnRuneRing(cx, cz, accent, 1.8, 0.4));
      break;
    }
    case 'trovao': {
      after(0.3, () => {
        vfx.spawnLightningStrike(tx, tz, color);
        vfx.spawnStarburst(tx, 1.0, tz, accent, 3.6 * k, 0.4);
        vfx.spawnRuneRing(tx, tz, color, 4.4 * k, 0.6);
        vfx.spawnSparks(tx, 0.9, tz, accent, 18, 7.5);
        for (const [px, pz] of pts) if (px !== tx || pz !== tz) {
          vfx.spawnLightningStrike(px, pz, accent);
          vfx.spawnRuneRing(px, pz, color, 2.2, 0.45);
        }
        ctx.shake(0.45);
        ctx.sound('crit-tanque');
      });
      break;
    }
    case 'chuva': {
      for (let i = 0; i < 5; i++) {
        after(i * 0.16, () => {
          for (const [px, pz] of pts) vfx.spawnRain(px, pz, i % 2 ? accent : color, 4);
        });
      }
      for (const [px, pz] of pts) {
        after(0.35, () => {
          vfx.spawnRuneRing(px, pz, color, 1.9, 0.6);
          vfx.spawnSparks(px, 0.3, pz, accent, 8, 3, true);
        });
      }
      ctx.sound('cura');
      break;
    }
    case 'prece': {
      vfx.spawnRuneRing(cx, cz, color, 4.0, 0.7);
      pts.forEach(([px, pz], i) => {
        after(0.1 + i * 0.07, () => {
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, 2.2, 0.55);
          vfx.spawnStarburst(px, 1.0, pz, accent, 2.0, 0.35);
          vfx.spawnSparks(px, 0.2, pz, color, 10, 3.2, true);
        });
      });
      vfx.spawnFlashLight(cx, 2.2, cz, color, 6, 10, 0.45);
      ctx.sound('cura');
      break;
    }
    case 'planta': {
      after(0.08, () => {
        vfx.spawnPlant(tx, tz, color, accent);
        vfx.spawnRuneRing(tx, tz, color, 2.4 * k, 0.7);
        ctx.sound('magia');
      });
      pts.slice(1).forEach(([px, pz], i) => {
        after(0.3 + i * 0.08, () => {
          vfx.spawnRuneRing(px, pz, accent, 1.6, 0.5);
          for (let j = 0; j < 3; j++) vfx.spawnStatusPuff(px, pz, 'veneno');
        });
      });
      break;
    }
  }
}
