// Coreografias visuais dos Super Poderes ★★★ (55 poderes, 12 estilos de efeito).
// Cada poder escolhe um "estilo" + paleta; o Arena3D só fornece o contexto (vfx, tremor, flash, banner).

import type { PowerId } from '../battle/powers';
import type { SoundName } from '../../../ui/sound';
import type { VfxManager } from './vfx';

export interface SuperFxCtx {
  vfx: VfxManager;
  /** Espelhamento da câmera (-1 quando a visão de combate está invertida). */
  flip: number;
  shake: (sec: number) => void;
  /** Congela a simulação por instantes (hit-stop) para dar peso ao impacto. */
  hitStop: (sec: number) => void;
  screenFlash: (color: number, strength: number) => void;
  banner: (powerId: PowerId, color: number) => void;
  after: (delaySec: number, fn: () => void) => void;
  sound: (name: SoundName) => void;
}

export interface SuperCastInfo {
  powerId: PowerId;
  x: number;
  z: number;
  tx: number;
  tz: number;
}

type FxStyle =
  | 'impacto' // explosão gigante no alvo
  | 'nova' // onda em volta do conjurador
  | 'tempestade' // raios caindo pela arena inteira
  | 'meteoros' // chuva de cometas no alvo
  | 'singularidade' // anéis colapsando no centro da arena
  | 'retalho' // cortes múltiplos no alvo
  | 'terremoto' // ondas de chão + tremor longo
  | 'furia' // aura de buff subindo + pulso
  | 'bencao' // cura em flor, anéis dourados/verdes
  | 'julgamento' // pilares de luz + raios
  | 'investida' // salto/dash até o alvo
  | 'veneno'; // nuvem tóxica

interface FxDef {
  style: FxStyle;
  color: number;
  accent: number;
  /** Intensidade geral 1 = padrão. */
  power?: number;
}

const D = (style: FxStyle, color: number, accent: number, power = 1): FxDef => ({ style, color, accent, power });

export const SUPER_FX: Record<PowerId, FxDef> = {
  // Mago
  'mago-rasengan': D('impacto', 0xffd43b, 0x38f2ff, 1.25),
  'mago-raios': D('tempestade', 0xffe45e, 0x7dd3fc, 1.2),
  'mago-meteoro': D('meteoros', 0xff7a1a, 0xffd43b, 1.2),
  'mago-dreno': D('singularidade', 0xe879f9, 0xf43f5e, 0.9),
  'mago-nova': D('nova', 0x7dd3fc, 0xffffff, 1.2),
  'mago-barrage': D('meteoros', 0x38f2ff, 0xffd43b, 0.9),
  'mago-buraco-negro': D('singularidade', 0xa855f7, 0x1e1b4b, 1.35),
  'mago-sobrecarga': D('furia', 0x38f2ff, 0xffd43b, 1.0),
  'mago-chamas': D('nova', 0xff6b4a, 0xffd43b, 1.1),
  'mago-corrente': D('tempestade', 0x38f2ff, 0xffffff, 0.9),
  'mago-escudo-arcano': D('bencao', 0xa78bfa, 0x38f2ff, 1.0),
  // Guerreiro
  'gue-devastador': D('impacto', 0xffb703, 0xff4d4d, 1.3),
  'gue-redemoinho': D('nova', 0xff6b4a, 0xffb703, 1.2),
  'gue-furia': D('furia', 0xff3b30, 0xffb703, 1.2),
  'gue-quebra': D('terremoto', 0xf59e0b, 0xff4d4d, 1.2),
  'gue-onda': D('retalho', 0xffb703, 0xffffff, 1.0),
  'gue-execucao': D('investida', 0xff2d55, 0xffd43b, 1.2),
  'gue-imortal': D('furia', 0xffd43b, 0xffffff, 1.2),
  'gue-lanca-trovao': D('tempestade', 0xffd43b, 0xffffff, 1.0),
  'gue-sangramento': D('retalho', 0xdc2626, 0xff8c42, 1.1),
  'gue-colosso': D('terremoto', 0xffd43b, 0xff6b4a, 1.0),
  'gue-contra': D('investida', 0x38bdf8, 0xffb703, 1.0),
  // Tanque
  'tan-bastiao': D('nova', 0x38bdf8, 0xffffff, 1.2),
  'tan-terremoto': D('terremoto', 0xf59e0b, 0x92400e, 1.4),
  'tan-espinhos': D('furia', 0x4ade80, 0x38bdf8, 1.0),
  'tan-muralha': D('bencao', 0x38bdf8, 0xffffff, 1.1),
  'tan-regeneracao': D('bencao', 0x4ade80, 0x38bdf8, 1.0),
  'tan-impacto': D('impacto', 0x38bdf8, 0xffd43b, 1.2),
  'tan-ira-colosso': D('terremoto', 0x38bdf8, 0xff6b4a, 1.2),
  'tan-prisao-glacial': D('nova', 0xbae6fd, 0x38bdf8, 1.3),
  'tan-vampiro': D('singularidade', 0xf43f5e, 0x7f1d1d, 1.0),
  'tan-grito-guerra': D('furia', 0xffd43b, 0xff6b4a, 1.3),
  'tan-martelo-trovao': D('tempestade', 0x38bdf8, 0xffd43b, 1.2),
  // Assassino
  'ass-execucao': D('investida', 0xc084fc, 0xff2d55, 1.3),
  'ass-veneno': D('veneno', 0x4ade80, 0xc084fc, 1.0),
  'ass-kunais': D('retalho', 0xe879f9, 0xffffff, 1.0),
  'ass-sede': D('investida', 0xf43f5e, 0xc084fc, 1.1),
  'ass-corte-x': D('retalho', 0xff2d55, 0xc084fc, 1.3),
  'ass-sombra': D('furia', 0x6d28d9, 0xc084fc, 1.1),
  'ass-clones': D('retalho', 0xc084fc, 0x38f2ff, 1.2),
  'ass-bomba-toxica': D('veneno', 0x4ade80, 0xbef264, 1.4),
  'ass-cacador-gigantes': D('impacto', 0xff2d55, 0xffd43b, 1.2),
  'ass-tempestade-ninja': D('tempestade', 0xc084fc, 0xff2d55, 1.1),
  'ass-lamina-noturna': D('investida', 0x7c3aed, 0xf43f5e, 1.2),
  // Curandeiro
  'cur-luz': D('bencao', 0xfde68a, 0x4ade80, 1.0),
  'cur-onda': D('nova', 0x4ade80, 0xfde68a, 1.3),
  'cur-bencao': D('furia', 0xfde68a, 0x4ade80, 1.0),
  'cur-mana': D('bencao', 0x38bdf8, 0xa78bfa, 1.0),
  'cur-purificar': D('julgamento', 0xffe45e, 0x4ade80, 1.0),
  'cur-revitalizar': D('bencao', 0x4ade80, 0xffffff, 1.3),
  'cur-anjo-guarda': D('bencao', 0xffffff, 0xfde68a, 1.4),
  'cur-furia-celestial': D('julgamento', 0x86efac, 0xffffff, 1.2),
  'cur-bateria-mana': D('nova', 0x38bdf8, 0xffffff, 1.2),
  'cur-jardim-espinhos': D('veneno', 0x4ade80, 0xf472b6, 0.9),
  'cur-juizo-divino': D('julgamento', 0xffe45e, 0xffffff, 1.4),
};

/** Pontos aleatórios dentro da arena (usado por tempestades e pilares). */
const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;

/** Executa a coreografia do Super Poder. Todas as coordenadas chegam no espaço da simulação (sem flip). */
export function playSuperFx(ctx: SuperFxCtx, info: SuperCastInfo) {
  const def = SUPER_FX[info.powerId];
  if (!def) return;
  const { vfx, flip, after } = ctx;
  const k = def.power ?? 1;
  const cx = info.x * flip;
  const cz = info.z * flip;
  const tx = info.tx * flip;
  const tz = info.tz * flip;
  const { color, accent } = def;

  // Prelúdio comum: anel dourado de ★★★ + flash + banner com o nome do poder
  ctx.banner(info.powerId, color);
  ctx.screenFlash(color, 0.35 * k);
  vfx.spawnRuneRing(cx, cz, 0xffd43b, 2.8, 0.6);
  vfx.spawnRuneRing(cx, cz, color, 1.8, 0.4);
  vfx.spawnFlashLight(cx, 1.6, cz, color, 7 * k, 10, 0.5);
  vfx.spawnSparks(cx, 0.8, cz, 0xffd43b, 22, 5.5, true);
  ctx.hitStop(0.09);
  ctx.sound('carta-rara');

  switch (def.style) {
    case 'impacto': {
      after(0.28, () => {
        vfx.spawnStarburst(tx, 1.1, tz, color, 5.2 * k, 0.5);
        vfx.spawnStarburst(tx, 1.1, tz, accent, 3.4 * k, 0.4);
        vfx.spawnRuneRing(tx, tz, color, 5.4 * k, 0.8);
        vfx.spawnRuneRing(tx, tz, accent, 3.4 * k, 0.55);
        vfx.spawnFlashLight(tx, 2.2, tz, color, 11 * k, 16, 0.7);
        vfx.spawnSparks(tx, 0.9, tz, color, 34, 8.5);
        vfx.spawnSparks(tx, 0.9, tz, accent, 22, 6, true);
        ctx.screenFlash(0xffffff, 0.55 * k);
        ctx.shake(0.55 * k);
        ctx.hitStop(0.12);
        ctx.sound('magia-critico-impacto');
      });
      after(0.5, () => vfx.spawnRuneRing(tx, tz, accent, 6.5 * k, 0.7));
      break;
    }
    case 'nova': {
      for (let i = 0; i < 4; i++) {
        after(0.14 + i * 0.12, () => {
          vfx.spawnRuneRing(cx, cz, i % 2 ? accent : color, (2.6 + i * 1.6) * k, 0.65);
          vfx.spawnSparks(cx, 0.6, cz, i % 2 ? accent : color, 16, 6 + i, i === 3);
        });
      }
      after(0.2, () => {
        vfx.spawnStarburst(cx, 1.2, cz, color, 5.5 * k, 0.55);
        vfx.spawnFlashLight(cx, 2.4, cz, color, 12 * k, 18, 0.75);
        ctx.screenFlash(color, 0.5 * k);
        ctx.shake(0.5 * k);
        ctx.sound('crit-tanque');
      });
      break;
    }
    case 'tempestade': {
      const bolts = Math.round(9 * k);
      for (let i = 0; i < bolts; i++) {
        after(0.15 + i * 0.07, () => {
          const bx = i === 0 ? tx : rnd(4.8);
          const bz = i === 0 ? tz : rnd(3.2);
          vfx.spawnLightningStrike(bx, bz, i % 2 ? accent : color);
          vfx.spawnSparks(bx, 0.7, bz, color, 10, 5);
          if (i % 3 === 0) {
            ctx.shake(0.28);
            ctx.screenFlash(accent, 0.25);
            ctx.sound('magia-critico-impacto');
          }
        });
      }
      after(0.15 + bolts * 0.07, () => {
        vfx.spawnRuneRing(0, 0, color, 8 * k, 0.9);
        ctx.shake(0.5);
      });
      break;
    }
    case 'meteoros': {
      const n = Math.round(6 * k);
      for (let i = 0; i < n; i++) {
        after(0.12 + i * 0.1, () => {
          const mx = tx + rnd(1.6);
          const mz = tz + rnd(1.3);
          vfx.spawnArcaneComet(mx - 3 * flip, mz - 6 * flip, mx, mz, i % 2 ? accent : color, { big: i === n - 1, crit: true });
          after(0.22, () => {
            vfx.spawnStarburst(mx, 0.9, mz, i % 2 ? accent : color, 3.2 * k, 0.34);
            vfx.spawnRuneRing(mx, mz, color, 2.6, 0.45);
            vfx.spawnSparks(mx, 0.7, mz, color, 14, 6.5);
            ctx.shake(0.3);
            ctx.sound('crit-mago');
          });
        });
      }
      after(0.12 + n * 0.1 + 0.2, () => {
        vfx.spawnFlashLight(tx, 2.4, tz, color, 12 * k, 16, 0.6);
        ctx.screenFlash(0xffffff, 0.45);
        ctx.shake(0.6);
      });
      break;
    }
    case 'singularidade': {
      const ox = def.color === 0xa855f7 ? 0 : tx;
      const oz = def.color === 0xa855f7 ? 0 : tz;
      // Anéis grandes encolhendo = sensação de sucção, depois colapso
      for (let i = 0; i < 5; i++) {
        after(0.08 + i * 0.1, () => {
          vfx.spawnRuneRing(ox, oz, i % 2 ? accent : color, (8 - i * 1.5) * k, 0.55);
          vfx.spawnSparks(ox, 1.0, oz, color, 12, 3.2, true);
        });
      }
      after(0.62, () => {
        vfx.spawnStarburst(ox, 1.1, oz, color, 6.5 * k, 0.6);
        vfx.spawnFlashLight(ox, 2.0, oz, color, 12 * k, 18, 0.8);
        vfx.spawnSparks(ox, 0.9, oz, accent, 34, 9);
        ctx.screenFlash(color, 0.6);
        ctx.shake(0.65 * k);
        ctx.hitStop(0.12);
        ctx.sound('magia-critico-impacto');
      });
      break;
    }
    case 'retalho': {
      const cuts = Math.round(6 * k);
      for (let i = 0; i < cuts; i++) {
        after(0.1 + i * 0.07, () => {
          const sx = tx + rnd(0.9);
          const sz = tz + rnd(0.9);
          vfx.spawnSlash(sx, sz, i % 2 ? accent : color, i % 2 === 0);
          vfx.spawnSparks(sx, 1.0, sz, color, 10, 5.4);
          ctx.shake(0.2);
          ctx.sound(i % 2 ? 'lance' : 'crit-assassino');
        });
      }
      after(0.1 + cuts * 0.07 + 0.05, () => {
        vfx.spawnStarburst(tx, 1.1, tz, color, 4.4 * k, 0.4);
        vfx.spawnRuneRing(tx, tz, color, 4.2 * k, 0.6);
        vfx.spawnFlashLight(tx, 2.0, tz, color, 9 * k, 14, 0.5);
        ctx.screenFlash(color, 0.4);
        ctx.shake(0.45);
      });
      break;
    }
    case 'terremoto': {
      for (let i = 0; i < 5; i++) {
        after(0.18 + i * 0.13, () => {
          vfx.spawnRuneRing(cx, cz, i % 2 ? accent : color, (2.2 + i * 1.4) * k, 0.6);
          vfx.spawnSparks(cx + rnd(2), 0.3, cz + rnd(2), 0x92400e, 14, 6.5);
          ctx.shake(0.4 * k);
        });
      }
      after(0.2, () => {
        vfx.spawnStarburst(cx, 0.7, cz, color, 5.8 * k, 0.5);
        vfx.spawnFlashLight(cx, 1.8, cz, color, 11 * k, 16, 0.7);
        ctx.screenFlash(color, 0.45);
        ctx.hitStop(0.14);
        ctx.sound('crit-tanque');
      });
      break;
    }
    case 'furia': {
      for (let i = 0; i < 5; i++) {
        after(0.05 + i * 0.12, () => {
          vfx.spawnSparks(cx + rnd(0.5), 0.3 + i * 0.35, cz + rnd(0.5), i % 2 ? accent : color, 14, 4.2, true);
          vfx.spawnRuneRing(cx, cz, color, 1.4 + i * 0.5, 0.45);
        });
      }
      after(0.3, () => {
        vfx.spawnStarburst(cx, 1.4, cz, color, 4.8 * k, 0.5);
        vfx.spawnFlashLight(cx, 2.4, cz, color, 12 * k, 16, 0.8);
        ctx.screenFlash(color, 0.45);
        ctx.shake(0.4);
        ctx.sound('crit-guerreiro');
      });
      break;
    }
    case 'bencao': {
      for (let i = 0; i < 4; i++) {
        after(0.1 + i * 0.12, () => {
          vfx.spawnRuneRing(cx, cz, i % 2 ? accent : color, (2.4 + i * 1.5) * k, 0.7);
          vfx.spawnSparks(cx + rnd(1.4), 0.2 + i * 0.3, cz + rnd(1.4), i % 2 ? accent : color, 14, 3.6, true);
        });
      }
      after(0.25, () => {
        vfx.spawnStarburst(cx, 1.6, cz, color, 4.6 * k, 0.6);
        vfx.spawnFlashLight(cx, 3.0, cz, color, 12 * k, 18, 0.9);
        ctx.screenFlash(color, 0.4);
        ctx.shake(0.22);
        ctx.sound('cura');
      });
      break;
    }
    case 'julgamento': {
      const hits = [[tx, tz], [rnd(3), rnd(2)], [rnd(3), rnd(2)], [rnd(3), rnd(2)], [0, 0]] as const;
      hits.forEach(([jx, jz], i) => {
        after(0.14 + i * 0.12, () => {
          vfx.spawnLightningStrike(jx, jz, i % 2 ? accent : color);
          vfx.spawnRuneRing(jx, jz, color, 2.4 * k, 0.5);
          vfx.spawnSparks(jx, 0.5, jz, accent, 16, 4.2, true);
          ctx.shake(0.3);
          ctx.sound('magia-critico-impacto');
        });
      });
      after(0.8, () => {
        vfx.spawnStarburst(0, 1.5, 0, color, 7 * k, 0.65);
        vfx.spawnFlashLight(0, 3.4, 0, color, 13 * k, 20, 0.9);
        ctx.screenFlash(0xffffff, 0.6);
        ctx.shake(0.5);
      });
      break;
    }
    case 'investida': {
      // Rastro do conjurador até o alvo + corte final
      const steps = 5;
      for (let i = 1; i <= steps; i++) {
        after(0.05 + i * 0.04, () => {
          const px = cx + ((tx - cx) * i) / steps;
          const pz = cz + ((tz - cz) * i) / steps;
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, 1.5, 0.4);
          vfx.spawnSparks(px, 0.8, pz, color, 8, 4.5);
        });
      }
      after(0.3, () => {
        vfx.spawnSlash(tx, tz, color, true);
        vfx.spawnSlash(tx, tz, accent, true);
        vfx.spawnStarburst(tx, 1.1, tz, color, 4.8 * k, 0.45);
        vfx.spawnRuneRing(tx, tz, accent, 4.4 * k, 0.65);
        vfx.spawnFlashLight(tx, 2.0, tz, color, 11 * k, 14, 0.6);
        vfx.spawnSparks(tx, 1.0, tz, color, 30, 8.5);
        ctx.screenFlash(0xffffff, 0.5);
        ctx.shake(0.55 * k);
        ctx.hitStop(0.13);
        ctx.sound('crit-assassino');
      });
      break;
    }
    case 'veneno': {
      for (let i = 0; i < 4; i++) {
        after(0.12 + i * 0.14, () => {
          const px = i === 0 ? cx : tx + rnd(2.2);
          const pz = i === 0 ? cz : tz + rnd(1.8);
          vfx.spawnRuneRing(px, pz, i % 2 ? accent : color, (2.8 + i * 1.2) * k, 0.8);
          vfx.spawnSparks(px, 0.4, pz, color, 16, 3.4, true);
          vfx.spawnFlashLight(px, 1.2, pz, color, 6, 9, 0.5);
        });
      }
      after(0.3, () => {
        vfx.spawnStarburst(tx, 1.0, tz, color, 5 * k, 0.55);
        ctx.screenFlash(color, 0.4);
        ctx.shake(0.35);
        ctx.sound('magia');
      });
      break;
    }
  }
}
