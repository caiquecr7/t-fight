// Coreografias visuais das 50 Habilidades Base (0★–2★): 10 por classe, estilos 3D + 22 texturas pintadas.
// Mais leves que os Super Poderes (superFx.ts): sem banner de tela, sem hit-stop e sem flash de tela inteira.

import type { SoundName } from '../../../ui/sound';
import type { BaseSkillId } from '../battle/baseSkills';
import type { StarLevel } from '../battle/types';
import { playBaseTex, playBaseTexImpact } from './texSkills';
import { ASSASSINO_BASE } from './heroAssassino';
import { GUERREIRO_BASE } from './heroGuerreiro';
import { TANQUE_BASE } from './heroTanque';
import { CURANDEIRO_BASE } from './heroCurandeiro';
import { CHEFE_BASE } from './heroChefe';
import { MAGO_BASE } from './heroMago';
import { boomerangDuration, type TravelKind, type VfxManager } from './vfx';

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
  stars?: StarLevel;
  x: number;
  z: number;
  tx: number;
  tz: number;
  /** Posições dos afetados (inimigos ou aliados), no espaço da simulação. */
  pts: ReadonlyArray<readonly [number, number]>;
}

type BaseFxStyle =
  | 'orbe' // explosão curta no alvo
  | 'cadeia' // raios ligando os alvos em sequência
  | 'nevoa' // bomba de fumaça ninja subindo em área
  | 'pulso' // anéis saindo do conjurador
  | 'corte' // talhos no(s) alvo(s)
  | 'giro' // anel + talhos em volta do conjurador
  | 'aura' // fagulhas subindo nos aliados
  | 'salto' // rastro do conjurador até o alvo
  | 'cura' // cruzes verdes/douradas + selo
  | 'tremor' // cratera + ondas de chão + tremor
  | 'escudo' // escudos rúnicos nos aliados
  | 'missil' // mísseis teleguiados
  | 'missil1' // único míssil teleguiado
  | 'viagem' // projétil com trajetória própria (queda, zigue, espiral, ricochete, órbita, flecha)
  | 'rubro' // raios vermelhos do alto
  | 'soco' // soco brutal com cratera e onda de choque
  | 'mortal' // mortal no ar e facada com rastro
  | 'boomerang' // arma/escudo 3D girando (machado, escudo ou adaga)
  | 'trovao' // martelada com raio
  | 'chuva' // chuva de luz sobre os aliados
  | 'prece' // purificação com selo no chão e luz
  | 'feixe' // laser 3D contínuo atravessando inimigos
  | 'vortice' // buraco negro 3D sugando inimigos
  | 'espada' // espada gigante 3D cravando do céu
  | 'fissura' // linha de fissuras vulcânicas rasgando o chão
  | 'corrente' // corrente 3D puxando inimigo distante
  | 'muralha' // barreira rúnica 3D erguida à frente
  | 'kunais' // leque rápido de kunais pintadas
  | 'corte-x' // rasgo cruzado sangrento em X
  | 'santuario' // selo sagrado persistente no chão com pilar
  | 'pilar' // pilar solar descendo do céu no alvo
  | 'bafo-dragao' // cone gigante de fogo cuspido pelo Dragão 3D voador!
  | 'hidra-triade'; // Fúria Trielemental da Hidra: Fogo + Gelo + Raio simultâneos!

interface BaseFxDef {
  style: BaseFxStyle;
  color: number;
  accent: number;
  power?: number;
}

const D = (style: BaseFxStyle, color: number, accent: number, power = 1): BaseFxDef => ({ style, color, accent, power });

export const BASE_FX: Record<BaseSkillId, BaseFxDef> = {
  // Mago (10)
  'hb-mago-esfera': D('viagem', 0x38f2ff, 0xff4fd8, 1.1),
  'hb-mago-gelo': D('viagem', 0x7dd3fc, 0xffffff),
  'hb-mago-raio': D('cadeia', 0xffe45e, 0x7dd3fc),
  'hb-mago-rubro': D('rubro', 0xff2d3d, 0xffffff),
  'hb-mago-fogo': D('viagem', 0xff6b1a, 0xffd43b, 1.1),
  'hb-mago-misseis': D('missil', 0xe879f9, 0x38f2ff),
  'hb-mago-veneno': D('viagem', 0x4ade80, 0xbef264),
  'hb-mago-passo': D('viagem', 0x8b5cf6, 0xe879f9),
  'hb-mago-feixe': D('feixe', 0x38f2ff, 0xc084fc, 1.15),
  'hb-mago-vortice': D('vortice', 0xa855f7, 0x38f2ff, 1.15),
  // Guerreiro (10)
  'hb-gue-golpe': D('corte', 0xffb703, 0xff4d4d, 1.2),
  'hb-gue-giro': D('giro', 0xff6b4a, 0xffb703),
  'hb-gue-grito': D('aura', 0xff3b30, 0xffd43b),
  'hb-gue-quebra': D('orbe', 0xcbd5e1, 0x38bdf8),
  'hb-gue-investida': D('salto', 0xf59e0b, 0xffffff),
  'hb-gue-soco': D('soco', 0xfb923c, 0xfff7ed, 1.2),
  'hb-gue-machado': D('boomerang', 0xe2e8f0, 0xffb703),
  'hb-gue-sangria': D('corte-x', 0xdc2626, 0xff8c42),
  'hb-gue-espada': D('espada', 0xffd43b, 0xff7a1a, 1.25),
  'hb-gue-fissura': D('fissura', 0xff5a1f, 0xffd43b, 1.15),
  // Tanque (10)
  'hb-tan-bastiao': D('escudo', 0x38bdf8, 0xffffff, 1.2),
  'hb-tan-provocar': D('pulso', 0xfb923c, 0xfde68a),
  'hb-tan-abalo': D('tremor', 0xf59e0b, 0x92400e),
  'hb-tan-guarda': D('escudo', 0x4ade80, 0x38bdf8),
  'hb-tan-cabecada': D('salto', 0x38bdf8, 0xffd43b),
  'hb-tan-escudada': D('boomerang', 0x38bdf8, 0xffffff),
  'hb-tan-martelo': D('trovao', 0x60a5fa, 0xffe45e),
  'hb-tan-represalia': D('aura', 0x4ade80, 0xf59e0b),
  'hb-tan-corrente': D('corrente', 0xfbbf24, 0x38bdf8, 1.15),
  'hb-tan-muralha': D('muralha', 0x38bdf8, 0xbae6fd, 1.2),
  // Assassino (10)
  'hb-ass-execucao': D('salto', 0xc084fc, 0xff2d55, 1.2),
  'hb-ass-lamina': D('corte', 0xe879f9, 0xffffff),
  'hb-ass-fumaca': D('nevoa', 0x9ca3af, 0xc084fc),
  'hb-ass-dardo': D('viagem', 0x4ade80, 0xc084fc),
  'hb-ass-danca': D('giro', 0xff2d55, 0xc084fc),
  'hb-ass-mortal': D('mortal', 0xf43f5e, 0xc084fc),
  'hb-ass-adaga': D('boomerang', 0xe879f9, 0xffffff),
  'hb-ass-passo': D('salto', 0x7c3aed, 0xf43f5e),
  'hb-ass-kunais': D('kunais', 0xe879f9, 0xc084fc, 1.1),
  'hb-ass-corte-x': D('corte-x', 0xff1e3c, 0xc084fc, 1.2),
  // Curandeiro (10)
  'hb-cur-luz': D('cura', 0xfde68a, 0x4ade80),
  'hb-cur-onda': D('pulso', 0x4ade80, 0xfde68a),
  'hb-cur-veu': D('escudo', 0xfde68a, 0xffffff),
  'hb-cur-raio': D('feixe', 0xffe45e, 0x4ade80),
  'hb-cur-grilhao': D('corrente', 0xfde68a, 0xffffff),
  'hb-cur-chuva': D('chuva', 0x5eead4, 0xfde68a),
  'hb-cur-prece': D('prece', 0xfff7ae, 0xffffff),
  'hb-cur-passo': D('salto', 0x86efac, 0xffffff),
  'hb-cur-santuario': D('santuario', 0x4ade80, 0xfde68a, 1.15),
  'hb-cur-pilar': D('pilar', 0xffe45e, 0xffffff, 1.2),
  // Bosses PvE (Golem Colossal, Dragão 3D & Hidra 3 Cabeças)
  'hb-pve-golem-slam': D('tremor', 0xff7a1a, 0xffd43b, 1.45),
  'hb-pve-dragon-breath': D('bafo-dragao', 0xff4500, 0xffd43b, 1.65),
  'hb-pve-hydra-triad': D('hidra-triade', 0xc084fc, 0x38f2ff, 1.85),
};

/** Trajetória de cada skill de longa distância: tipo, se atinge vários alvos (multi), se explode em área, tamanho e cor da mancha no chão. */
type FlightKind = TravelKind | 'flecha';
const VIA: Partial<Record<BaseSkillId, { kind: FlightKind; multi?: boolean; area?: boolean; size?: number; ink?: number }>> = {
  'hb-mago-esfera': { kind: 'orbita', area: true, size: 0.85 },
  'hb-mago-gelo': { kind: 'espiral', size: 0.8 },
  'hb-mago-fogo': { kind: 'queda', area: true, size: 1.0 },
  'hb-mago-veneno': { kind: 'zigue', area: true, ink: 0x07130b, size: 0.8 },
  'hb-mago-passo': { kind: 'ricochete', size: 0.85 },
  'hb-ass-dardo': { kind: 'flecha' },
};

const RING_STYLES = new Set<BaseFxStyle>(['soco', 'tremor', 'orbe', 'trovao', 'rubro', 'espada', 'fissura', 'pilar']);

const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;

/** Executa a coreografia da Habilidade Base com escala progressiva por estrela (0★/1★ contido → 2★ mais forte). */
export function playBaseFx(ctx: BaseFxCtx, info: BaseCastInfo) {
  const def = BASE_FX[info.skillId];
  if (!def) return;
  const { vfx, flip } = ctx;
  const stars = info.stars ?? 0;
  // 0★/1★ bem contidos (sem cobrir bonecos nem roubar cena dos 3★); 2★ visivelmente mais encorpado
  const starScale = stars >= 2 ? 0.94 : stars === 1 ? 0.74 : 0.64;
  const after = (delay: number, fn: () => void) => ctx.after(delay + 0.12, fn);
  const k = (def.power ?? 1) * starScale;
  const { color, accent } = def;
  // Círculo rúnico no chão: quase desligado em 0★/1★ para não poluir; discreto no 2★ apenas em impactos pesados
  const ringOk = stars >= 2 && (RING_STYLES.has(def.style) || (def.style === 'viagem' && Boolean(VIA[info.skillId]?.area)));
  const ring = (x: number, z: number, col: number, r: number, d: number) => {
    if (ringOk) vfx.spawnRuneRing(x, z, col, r * 0.62, d * 0.8);
  };
  const cx = info.x * flip;
  const cz = info.z * flip;
  const tx = info.tx * flip;
  const tz = info.tz * flip;
  const pts = (info.pts.length > 0 ? info.pts : [[info.tx, info.tz] as const]).map(([x, z]) => [x * flip, z * flip] as const);

  // Skills já refeitas em 3D: substituem toda a coreografia antiga
  const nova =
    MAGO_BASE[info.skillId] ??
    ASSASSINO_BASE[info.skillId] ??
    GUERREIRO_BASE[info.skillId] ??
    TANQUE_BASE[info.skillId] ??
    CURANDEIRO_BASE[info.skillId] ??
    CHEFE_BASE[info.skillId];
  if (nova) {
    nova({
      h: vfx.hero,
      de: [cx, cz],
      ate: [tx, tz],
      pts,
      nivel: stars,
      impacto: (forca, col) => {
        vfx.spawnFlashLight(tx, 1.8, tz, col, 4 + forca * 4, 9, 0.3);
        ctx.shake(Math.min(0.3, forca));
        ctx.sound(forca > 0.25 ? 'magia-critico-impacto' : 'magia');
      },
    });
    return;
  }

  // Prelúdio leve (não cobre o boneco nem a textura pintada)
  vfx.spawnFlashLight(cx, 1.5, cz, color, 3.2 * starScale, 7.0, 0.3);
  vfx.spawnSparks(cx, 1.0, cz, accent, 4, 3.0, def.style === 'cura' || def.style === 'santuario' || def.style === 'prece');

  // Camada de texturas pintadas escaladas pela estrela da peça
  playBaseTex({ T: vfx.tex, hero: vfx.hero, cx, cz, tx, tz, pts, scale: starScale }, info.skillId, def.style, color);

  switch (def.style) {
    case 'orbe': {
      after(0.2, () => {
        for (const [px, pz] of pts) {
          vfx.spawnStarburst(px, 1.0, pz, color, 2.0 * k, 0.28);
          ring(px, pz, accent, 2.2 * k, 0.45);
          vfx.spawnSparks(px, 0.8, pz, color, 10, 5.5);
        }
        vfx.spawnFlashLight(tx, 1.8, tz, color, 5.5 * k, 10, 0.35);
        ctx.shake(0.18);
        ctx.sound('magia');
      });
      break;
    }
    case 'cadeia': {
      let fx0 = cx;
      let fz0 = cz;
      pts.forEach(([px, pz], i) => {
        const ax = fx0;
        const az = fz0;
        after(0.2 + i * 0.14, () => {
          vfx.spawnBolt(ax, az, px, pz, color);
          vfx.spawnLightningStrike(px, pz, i % 2 ? accent : color);
          vfx.spawnSparks(px, 0.8, pz, color, 8, 5);
          ctx.shake(0.16);
          ctx.sound('magia-critico-impacto');
        });
        fx0 = px;
        fz0 = pz;
      });
      break;
    }
    case 'nevoa': {
      for (let i = 0; i < 3; i++) {
        after(0.1 + i * 0.14, () => {
          vfx.spawnSparks(cx + rnd(1.0), 0.3 + i * 0.35, cz + rnd(1.0), i % 2 ? accent : color, 8, 2.4, false);
        });
      }
      ctx.sound('magia');
      break;
    }
    case 'pulso': {
      if (stars >= 2) {
        after(0.08, () => vfx.spawnRuneRing(cx, cz, color, 2.0 * k, 0.45));
      }
      vfx.spawnSparks(cx, 0.8, cz, color, 9, 4.0);
      ctx.sound('lance');
      break;
    }
    case 'corte': {
      pts.slice(0, 3).forEach(([px, pz], i) => {
        after(0.1 + i * 0.08, () => {
          vfx.spawnSlash(px, pz, i % 2 ? accent : color, k > 1.3);
          vfx.spawnSparks(px, 1.0, pz, color, 7, 5);
        });
      });
      ctx.shake(0.16);
      ctx.sound('lance');
      break;
    }
    case 'corte-x': {
      const [px, pz] = pts[0] ?? [tx, tz];
      after(0.14, () => {
        vfx.spawnSlash(px, pz, color, true);
        vfx.spawnSparks(px, 1.0, pz, color, 14, 6.2);
        for (let i = 0; i < 4; i++) vfx.spawnStatusPuff(px, pz, 'sangue');
        ctx.shake(0.24);
        ctx.sound('crit-assassino');
      });
      break;
    }
    case 'giro': {
      for (let i = 0; i < 3; i++) {
        after(0.06 + i * 0.08, () => {
          vfx.spawnSlash(cx + rnd(0.9), cz + rnd(0.9), i % 2 ? accent : color, false);
          vfx.spawnSparks(cx, 0.8, cz, color, 7, 5);
        });
      }
      ctx.shake(0.16);
      ctx.sound('lance');
      break;
    }
    case 'aura': {
      pts.forEach(([px, pz], i) => {
        after(0.05 + i * 0.05, () => {
          vfx.spawnSparks(px, 0.3, pz, i % 2 ? accent : color, 9, 3.6, true);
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
          vfx.spawnSparks(px, 0.7, pz, color, 5, 3.8);
        });
      }
      after(0.26, () => {
        vfx.spawnSlash(tx, tz, color, false);
        vfx.spawnSparks(tx, 0.9, tz, accent, 10, 6);
        ctx.shake(0.18);
        ctx.sound('crit-assassino');
      });
      break;
    }
    case 'cura': {
      pts.forEach(([px, pz], i) => {
        after(0.1 + i * 0.06, () => {
          vfx.spawnSparks(px, 0.3, pz, i % 2 ? accent : color, 10, 2.8, true);
        });
      });
      ctx.sound('cura');
      break;
    }
    case 'tremor': {
      for (let i = 0; i < 3; i++) {
        after(0.08 + i * 0.1, () => {
          ring(cx, cz, i % 2 ? accent : color, (2.2 + i * 1.2) * k, 0.5);
          vfx.spawnSparks(cx + rnd(1.4), 0.3, cz + rnd(1.4), accent, 8, 5);
        });
      }
      ctx.shake(0.32);
      ctx.sound('crit-tanque');
      break;
    }
    case 'escudo': {
      pts.forEach(([px, pz], i) => {
        after(0.06 + i * 0.06, () => {
          vfx.spawnSparks(px, 0.9, pz, color, 6, 2.8, true);
        });
      });
      ctx.sound('carta-rara');
      break;
    }
    case 'muralha': {
      after(0.06, () => {
        vfx.spawnBarrierWall(cx, cz, tx, tz, color, accent, 1.45);
        vfx.spawnSparks(cx, 1.0, cz, accent, 12, 4.5, true);
        ctx.shake(0.22);
        ctx.sound('crit-tanque');
      });
      break;
    }
    case 'corrente': {
      const [px, pz] = pts[0] ?? [tx, tz];
      after(0.08, () => {
        vfx.spawnChainPull(cx, cz, px, pz, color, accent, 0.62);
        vfx.spawnSparks(px, 1.0, pz, color, 12, 5.2);
        ctx.shake(0.2);
        ctx.sound('lance');
      });
      break;
    }
    case 'feixe': {
      // Feixe atravessa da posição do conjurador até o alvo mais distante da linha!
      let fxEnd = tx;
      let fzEnd = tz;
      let bestD = Math.hypot(tx - cx, tz - cz);
      for (const [px, pz] of pts) {
        const d = Math.hypot(px - cx, pz - cz);
        if (d > bestD) {
          bestD = d;
          fxEnd = px;
          fzEnd = pz;
        }
      }
      after(0.18, () => {
        vfx.spawnBeam(cx, cz, fxEnd, fzEnd, color, accent, { width: 0.34 * starScale, dur: 0.58 });
        for (const [px, pz] of pts) {
          vfx.spawnSparks(px, 1.0, pz, accent, 8, 5.0);
        }
        ctx.shake(0.2);
        ctx.sound('magia-critico-impacto');
      });
      break;
    }
    case 'vortice': {
      after(0.12, () => {
        vfx.spawnVortex(tx, tz, color, accent, 2.2 * starScale, 0.9);
        vfx.spawnFlashLight(tx, 1.6, tz, color, 5.5, 9, 0.6);
        ctx.shake(0.18);
        ctx.sound('magia');
      });
      after(0.76, () => {
        vfx.spawnSparks(tx, 0.9, tz, color, 12, 6);
        ctx.shake(0.2);
        ctx.sound('magia-critico-impacto');
      });
      break;
    }
    case 'espada': {
      const [px, pz] = pts[0] ?? [tx, tz];
      after(0.08, () => {
        vfx.spawnSkySword(px, pz, color, accent, {
          scale: 0.82 * starScale,
          onImpact: () => {
            ring(px, pz, color, 2.8, 0.5);
            vfx.spawnSparks(px, 0.8, pz, color, 14, 6.2);
            vfx.spawnFlashLight(px, 2.0, pz, color, 6.5, 10, 0.38);
            ctx.shake(0.28);
            ctx.sound('crit-guerreiro');
          },
        });
      });
      break;
    }
    case 'fissura': {
      const steps = 4;
      for (let i = 1; i <= steps; i++) {
        after(0.08 + i * 0.08, () => {
          const px = cx + ((tx - cx) * i) / steps;
          const pz = cz + ((tz - cz) * i) / steps;
          vfx.spawnSparks(px, 0.5, pz, i % 2 ? accent : color, 10, 6);
          vfx.spawnStatusPuff(px, pz, 'fogo');
          if (i === steps) {
            ring(px, pz, color, 2.8, 0.55);
            vfx.spawnFlashLight(px, 1.5, pz, color, 7, 10, 0.4);
          }
        });
      }
      ctx.shake(0.34);
      ctx.sound('crit-tanque');
      break;
    }
    case 'kunais': {
      pts.slice(0, 5).forEach(([px, pz], i) => {
        after(0.18 + i * 0.07, () => {
          vfx.spawnSparks(px, 1.0, pz, i % 2 ? accent : color, 8, 5.2);
          ctx.sound('lance');
        });
      });
      ctx.shake(0.14);
      break;
    }
    case 'santuario': {
      const [ax, az] = pts[0] ?? [cx, cz];
      after(0.1, () => {
        vfx.spawnSkyPillar(ax, az, color, accent, 0.72 * starScale, 0.85);
        for (const [px, pz] of pts) {
          vfx.spawnSparks(px, 0.3, pz, accent, 8, 2.5, true);
        }
        ctx.sound('cura');
      });
      break;
    }
    case 'pilar': {
      after(0.12, () => {
        vfx.spawnSkyPillar(tx, tz, color, accent, 0.68 * starScale, 0.75);
        ring(tx, tz, color, 2.2, 0.45);
        vfx.spawnSparks(tx, 0.9, tz, accent, 10, 5.5);
        ctx.shake(0.2);
        ctx.sound('magia-critico-impacto');
      });
      break;
    }
    case 'viagem': {
      const via = VIA[info.skillId];
      if (!via) break;
      const id = info.skillId;
      if (id === 'hb-mago-fogo' || id === 'hb-mago-gelo') {
        const fogo = id === 'hb-mago-fogo';
        vfx.hero[fogo ? 'fireball' : 'iceLance']({
          de: [cx, cz],
          ate: [tx, tz],
          escala: 0.85 + stars * 0.12,
          onImpacto: () => {
            if (fogo) for (const [px, pz] of pts) vfx.spawnStatusPuff(px, pz, 'fogo');
            vfx.spawnFlashLight(tx, 1.8, tz, color, 5.0 * starScale, 9, 0.35);
            ctx.shake(fogo ? 0.3 : 0.18);
            ctx.sound(fogo ? 'magia-critico-impacto' : 'magia');
          },
        });
        break;
      }
      // Skills que têm sprite pintado próprio voando não desenham a bola redonda de glow!
      const headless = id === 'hb-mago-esfera' || id === 'hb-mago-passo';
      const burst = (px: number, pz: number, main: boolean) => {
        const big = main ? 1.0 : 0.6;
        playBaseTexImpact(vfx.tex, id, px, pz, main, color, starScale);
        vfx.spawnStarburst(px, 1.0, pz, color, 1.6 * big * k, 0.3);
        ring(px, pz, color, 2.6 * big * k, 0.5);
        vfx.spawnSparks(px, 0.9, pz, color, main ? 10 : 5, 5.8);
        vfx.spawnSparks(px, 1.0, pz, accent, main ? 6 : 3, 3.6, true);
        if (id === 'hb-ass-dardo') for (let i = 0; i < 3; i++) vfx.spawnStatusPuff(px, pz, 'veneno');
        if (id === 'hb-mago-veneno') {
          if (main) vfx.spawnPlant(px, pz, color, accent);
          else for (let i = 0; i < 3; i++) vfx.spawnStatusPuff(px, pz, 'veneno');
        }
      };
      const list = via.multi ? pts.slice(0, 5) : [[tx, tz] as const];
      list.forEach(([px, pz], i) => {
        const onImpact = () => {
          burst(px, pz, true);
          if (via.area) for (const [ox, oz] of pts) if (ox !== px || oz !== pz) burst(ox, oz, false);
          if (i === 0) {
            vfx.spawnFlashLight(px, 2.0, pz, color, 6.0 * starScale, 9.5, 0.4);
            ctx.shake(0.16);
            ctx.sound('magia');
          }
        };
        const opts = { delay: 0.04 + i * 0.1, size: (via.size ?? 0.85) * starScale, ink: via.ink, headless, onImpact };
        if (via.kind === 'flecha') vfx.spawnArrowShot(cx, cz, px, pz, color, accent, opts);
        else vfx.spawnTravel(via.kind, cx, cz, px, pz, color, accent, opts);
      });
      break;
    }
    case 'missil':
    case 'missil1': {
      const targets = def.style === 'missil1' ? [[tx, tz] as const] : pts.slice(0, 5);
      const big = (def.style === 'missil1' ? 1.2 : 0.85) * starScale;
      const headless = info.skillId === 'hb-mago-misseis';
      targets.forEach(([px, pz], i) => {
        vfx.spawnHomingMissile(cx, cz, px, pz, i % 2 ? accent : color, i % 2 ? color : accent, {
          delay: 0.16 + i * 0.09,
          flight: def.style === 'missil1' ? 0.65 : 0.56 + Math.random() * 0.12,
          size: big,
          spread: def.style === 'missil1' ? 2.6 : 2.1,
          headless,
          onImpact: () => {
            vfx.spawnSparks(px, 0.9, pz, color, 8, 5.2);
            if (i === 0) {
              vfx.spawnFlashLight(px, 1.8, pz, color, 5.0 * starScale, 9, 0.34);
              ctx.shake(0.14);
              ctx.sound('magia');
            }
          },
        });
      });
      break;
    }
    case 'rubro': {
      pts.forEach(([px, pz], i) => {
        after(0.08 + i * 0.14, () => {
          vfx.spawnBolt(cx, cz, px, pz, color);
          vfx.spawnLightningStrike(px, pz, color);
          vfx.spawnSparks(px, 0.9, pz, accent, 8, 5);
          ctx.shake(0.22);
          ctx.sound('magia-critico-impacto');
        });
      });
      break;
    }
    case 'soco': {
      after(0.32, () => {
        vfx.spawnStarburst(tx, 1.0, tz, color, 3.0 * k, 0.36);
        ring(tx, tz, color, 4.2 * k, 0.55);
        vfx.spawnSparks(tx, 0.6, tz, 0x92400e, 14, 6.5);
        vfx.spawnSparks(tx, 0.9, tz, color, 18, 7.5);
        vfx.spawnFlashLight(tx, 1.8, tz, color, 7 * k, 11, 0.42);
        ctx.shake(0.45);
        ctx.sound('crit-guerreiro');
      });
      break;
    }
    case 'mortal': {
      const steps = 7;
      for (let i = 1; i <= steps; i++) {
        after(0.03 + i * 0.06, () => {
          const px = cx + ((tx - cx) * i) / steps;
          const pz = cz + ((tz - cz) * i) / steps;
          vfx.spawnSparks(px, 0.6 + Math.sin((i / steps) * Math.PI) * 1.6, pz, i % 2 ? accent : color, 5, 3.6);
        });
      }
      after(0.5, () => {
        vfx.spawnSlash(tx, tz, color, true);
        vfx.spawnSlash(tx, tz, accent, true);
        vfx.spawnSparks(tx, 0.9, tz, 0xff2d3d, 16, 7);
        ctx.shake(0.3);
        ctx.sound('crit-assassino');
      });
      break;
    }
    case 'boomerang': {
      const shape = info.skillId === 'hb-tan-escudada' ? 'shield' : info.skillId === 'hb-ass-adaga' ? 'dagger' : 'axe';
      const first = pts.slice(0, 2);
      const path: Array<readonly [number, number]> = [[cx, cz], ...first, [cx, cz]];
      after(0, () => vfx.spawnBoomerang(path, color, accent, shape));
      const dur = boomerangDuration(path);
      let total = 0;
      for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      let acc = 0;
      for (let i = 1; i < path.length - 1; i++) {
        acc += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
        const [px, pz] = path[i];
        after((acc / Math.max(0.01, total)) * dur, () => {
          vfx.spawnSlash(px, pz, color, i === 1);
          vfx.spawnSparks(px, 0.9, pz, accent, 10, 6);
          ctx.shake(0.18);
          ctx.sound('lance');
        });
      }
      break;
    }
    case 'trovao': {
      after(0.3, () => {
        vfx.spawnLightningStrike(tx, tz, color);
        ring(tx, tz, color, 4.0 * k, 0.55);
        vfx.spawnSparks(tx, 0.9, tz, accent, 16, 7.2);
        for (const [px, pz] of pts) {
          if (px !== tx || pz !== tz) vfx.spawnLightningStrike(px, pz, accent);
        }
        ctx.shake(0.42);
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
          vfx.spawnSparks(px, 0.3, pz, accent, 8, 3, true);
        });
      }
      ctx.sound('cura');
      break;
    }
    case 'prece': {
      pts.forEach(([px, pz], i) => {
        after(0.1 + i * 0.07, () => {
          vfx.spawnSparks(px, 0.2, pz, color, 10, 3.2, true);
        });
      });
      vfx.spawnFlashLight(cx, 2.2, cz, color, 5.5, 10, 0.45);
      ctx.sound('cura');
      break;
    }
    case 'bafo-dragao': {
      // Cone gigante de fogo saindo da boca do Dragão (y ~ 2.4) varrendo os alvos na arena!
      vfx.spawnFlashLight(cx, 2.5, cz, accent, 8.5, 14, 0.72);
      ctx.sound('magia-critico-impacto');
      after(0.16, () => {
        vfx.spawnBeam(cx, cz, tx, tz, color, accent, { width: 0.75, dur: 0.75, y: 2.0 });
        vfx.spawnFlashLight(tx, 1.4, tz, color, 9.0, 15, 0.65);
        vfx.spawnRuneRing(tx, tz, color, 4.6, 0.7);
        vfx.spawnRuneRing(tx, tz, accent, 3.2, 0.55);
        ctx.shake(0.55);
        ctx.sound('crit-mago');
      });
      for (let i = 0; i < 6; i++) {
        after(0.14 + i * 0.09, () => {
          const frac = (i + 1) / 6;
          const mx = cx + (tx - cx) * frac + rnd(0.85 * frac);
          const mz = cz + (tz - cz) * frac + rnd(0.85 * frac);
          vfx.spawnSparks(mx, 1.9 - frac * 1.15, mz, i % 2 ? accent : color, 14, 6.8);
        });
      }
      pts.slice(0, 6).forEach(([px, pz], i) => {
        after(0.24 + i * 0.05, () => {
          vfx.spawnSparks(px, 0.85, pz, color, 12, 6.2);
          vfx.spawnStatusPuff(px, pz, 'fogo');
        });
      });
      break;
    }
    case 'hidra-triade': {
      // As 3 cabeças disparam FOGO (laranja), GELO (ciano) e RAIO (roxo/ouro) juntos pela arena!
      vfx.spawnFlashLight(cx, 3.0, cz, 0xc084fc, 10, 16, 0.85);
      vfx.spawnRuneRing(cx, cz, 0xff4d14, 3.4, 0.6);
      vfx.spawnRuneRing(cx, cz, 0x38f2ff, 4.4, 0.72);
      vfx.spawnRuneRing(cx, cz, 0xc084fc, 5.4, 0.84);
      ctx.sound('magia-critico-impacto');
      after(0.18, () => {
        ctx.shake(0.65);
        ctx.sound('crit-mago');
        const cols = [0xff4d14, 0x38f2ff, 0xc084fc];
        pts.slice(0, 6).forEach(([px, pz], i) => {
          const c = cols[i % 3];
          vfx.spawnBeam(cx + ((i % 3) - 1) * 1.1, cz, px, pz, c, 0xffffff, { width: 0.55, dur: 0.65, y: 2.5 });
          vfx.spawnSparks(px, 1.0, pz, c, 14, 6.8);
          if (i % 3 === 2) vfx.spawnLightningStrike(px, pz, 0xc084fc);
          if (i % 3 === 0) vfx.spawnStatusPuff(px, pz, 'fogo');
        });
      });
      break;
    }
  }
}
