// Camada de VFX com texturas pintadas (22 PNGs em assets/tft-vfx): billboards + decais no chão em pool fixo (zero GC / zero material novo por efeito).
// - alpha pré-multiplicado + mipmaps (sem halo nas bordas); blending próprio (normal ou aditivo) sem recompilar shader
// - sprites em pé no chão (base), decais deitados no piso (ground: crateras, selos, vórtices), projéteis orientados pela trajetória com arco (arcY)
// - teto de efeitos simultâneos (TEX_POOL_SIZE + GROUND_POOL_SIZE): se o pool lota, o efeito extra é descartado (o FX procedural continua tocando)

import * as THREE from 'three';
import raioUrl from '../../../assets/tft-vfx/raio.webp';
import fogoUrl from '../../../assets/tft-vfx/fogo.webp';
import arcanaUrl from '../../../assets/tft-vfx/arcana.webp';
import geloUrl from '../../../assets/tft-vfx/gelo.webp';
import rochaUrl from '../../../assets/tft-vfx/rocha.webp';
import sombraUrl from '../../../assets/tft-vfx/sombra.webp';
import tornadoUrl from '../../../assets/tft-vfx/tornado.webp';
import espinhosUrl from '../../../assets/tft-vfx/espinhos.webp';
import luzUrl from '../../../assets/tft-vfx/luz.webp';
import ondaUrl from '../../../assets/tft-vfx/onda.webp';
import venenoUrl from '../../../assets/tft-vfx/veneno.webp';
import meteoroUrl from '../../../assets/tft-vfx/meteoro.webp';
import corteUrl from '../../../assets/tft-vfx/corte.webp';
import seloUrl from '../../../assets/tft-vfx/selo.webp';
import escudoUrl from '../../../assets/tft-vfx/escudo.webp';
import vorticeUrl from '../../../assets/tft-vfx/vortice.webp';
import espadaUrl from '../../../assets/tft-vfx/espada.webp';
import correnteUrl from '../../../assets/tft-vfx/corrente.webp';
import crateraUrl from '../../../assets/tft-vfx/cratera.webp';
import fumacaUrl from '../../../assets/tft-vfx/fumaca.webp';
import sangueUrl from '../../../assets/tft-vfx/sangue.webp';
import kunaiUrl from '../../../assets/tft-vfx/kunai.webp';
import adagaUrl from '../../../assets/tft-vfx/adaga.webp';
import dardoUrl from '../../../assets/tft-vfx/dardo.webp';
import lancaLuzUrl from '../../../assets/tft-vfx/lanca-luz.webp';

export type TexId =
  | 'raio'
  | 'fogo'
  | 'arcana'
  | 'gelo'
  | 'rocha'
  | 'sombra'
  | 'tornado'
  | 'espinhos'
  | 'luz'
  | 'onda'
  | 'veneno'
  | 'meteoro'
  | 'corte'
  | 'selo'
  | 'escudo'
  | 'vortice'
  | 'espada'
  | 'corrente'
  | 'cratera'
  | 'fumaca'
  | 'sangue'
  | 'kunai'
  | 'adaga'
  | 'dardo'
  | 'lanca-luz';

const URLS: Record<TexId, string> = {
  raio: raioUrl,
  fogo: fogoUrl,
  arcana: arcanaUrl,
  gelo: geloUrl,
  rocha: rochaUrl,
  sombra: sombraUrl,
  tornado: tornadoUrl,
  espinhos: espinhosUrl,
  luz: luzUrl,
  onda: ondaUrl,
  veneno: venenoUrl,
  meteoro: meteoroUrl,
  corte: corteUrl,
  selo: seloUrl,
  escudo: escudoUrl,
  vortice: vorticeUrl,
  espada: espadaUrl,
  corrente: correnteUrl,
  cratera: crateraUrl,
  fumaca: fumacaUrl,
  sangue: sangueUrl,
  kunai: kunaiUrl,
  adaga: adagaUrl,
  dardo: dardoUrl,
  'lanca-luz': lancaLuzUrl,
};

/** Direção (rad, anti-horário na imagem, 0 = direita) para onde cada desenho "aponta"; usada para alinhar projéteis à trajetória. */
export const TEX_HEADING: Partial<Record<TexId, number>> = {
  fogo: 0.62,
  arcana: 0.7,
  gelo: 0.5,
  meteoro: Math.PI * 1.2,
  kunai: 0,
  adaga: 0,
  dardo: 0,
  'lanca-luz': 0,
  corte: 0.55,
};

/** Teto de sprites de textura e decais no chão simultâneos. */
const TEX_POOL_SIZE = 108;
const GROUND_POOL_SIZE = 32;

const GROUND_GEO = (() => {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  return g;
})();

interface TexEntry {
  tex: THREE.Texture;
  ready: boolean;
  aspect: number;
}

const cache = new Map<TexId, TexEntry>();

function getTex(id: TexId): TexEntry {
  let e = cache.get(id);
  if (e) return e;
  const entry: TexEntry = { tex: new THREE.Texture(), ready: false, aspect: 1 };
  cache.set(id, entry);
  const img = new Image();
  img.onload = () => {
    const t = entry.tex;
    t.image = img;
    t.colorSpace = THREE.SRGBColorSpace;
    t.premultiplyAlpha = true;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    entry.aspect = img.naturalHeight / img.naturalWidth;
    entry.ready = true;
  };
  img.src = URLS[id];
  e = entry;
  return e;
}

/** Pré-carrega todas as texturas (chamado no carregamento da arena). */
export function preloadTexFx() {
  for (const id of Object.keys(URLS) as TexId[]) getTex(id);
}

export interface TexSpawn {
  id: TexId;
  x: number;
  z: number;
  /** Altura inicial (0 = chão). */
  y?: number;
  /** Destino (movimento com ease). */
  to?: { x: number; z: number; y?: number };
  /** Altura extra em arco parabólico no meio do voo (projéteis). */
  arcY?: number;
  /** Coreografia "sobe, mira e dispara" (fração 0..0.6 da duração reservada para subir/pausar acima da origem antes de disparar). */
  hoverFrac?: number;
  /** Altura (em unidades do mundo) até onde o projétil sobe na fase de mira de `hoverFrac`. */
  hoverLift?: number;
  /** Largura no mundo no início e no fim (w1 padrão = w). */
  w: number;
  w1?: number;
  /** Multiplica a altura (1 = proporção original). */
  stretch?: number;
  dur: number;
  delay?: number;
  /** Frações da duração com fade-in e fade-out. */
  fadeIn?: number;
  fadeOut?: number;
  alpha?: number;
  additive?: boolean;
  tint?: number;
  /** true = base do desenho apoiada no ponto (em pé no chão). */
  base?: boolean;
  /** true = renderiza DEITADO no chão em perspectiva 3D (cratera, selo mágico, vórtice, poça). */
  ground?: boolean;
  /** Alinha o desenho à trajetória (tela) usando TEX_HEADING. */
  aim?: boolean;
  /** Espelha o desenho conforme o sentido horizontal do movimento na tela (padrão: desenho olha para a direita). */
  faceDir?: boolean;
  mirror?: boolean;
  /** Rotação extra fixa (rad) e giro contínuo (rad/s). */
  rot?: number;
  spin?: number;
  /** Balanço lateral em unidades do mundo (perpendicular ao movimento). */
  sway?: number;
  /** Curva do movimento/escala: 'out' desacelera, 'in' acelera. */
  ease?: 'linear' | 'in' | 'out';
  /** Oscilação rápida de largura (0–0.3) que simula o giro do tornado. */
  shimmer?: number;
  /** Pulso (0–0.3): largura e brilho oscilam, dando vida à textura. */
  pulse?: number;
}

interface SpriteSlot {
  kind: 'sprite';
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  busy: boolean;
}

interface GroundSlot {
  kind: 'ground';
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  busy: boolean;
  layerOffset: number;
}

type Slot = SpriteSlot | GroundSlot;

interface Act {
  slot: Slot;
  o: TexSpawn;
  entry: TexEntry;
  elapsed: number;
  rot0: number;
  mirror: number;
  tint: THREE.Color;
}

const EASES = {
  linear: (u: number) => u,
  in: (u: number) => u * u,
  out: (u: number) => 1 - (1 - u) * (1 - u),
};

export class TexFx {
  private scene: THREE.Scene;
  private pool: SpriteSlot[] = [];
  private groundPool: GroundSlot[] = [];
  private acts: Act[] = [];
  private camera: THREE.PerspectiveCamera | null = null;
  private va = new THREE.Vector3();
  private vb = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    preloadTexFx();
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    blank.needsUpdate = true;
    for (let i = 0; i < TEX_POOL_SIZE; i++) {
      const mat = new THREE.SpriteMaterial({
        map: blank,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      scene.add(sprite);
      this.pool.push({ kind: 'sprite', sprite, mat, busy: false });
    }
    for (let i = 0; i < GROUND_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: blank,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        fog: false,
      });
      const mesh = new THREE.Mesh(GROUND_GEO, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.groundPool.push({ kind: 'ground', mesh, mat, busy: false, layerOffset: (i % 12) * 0.004 });
    }
  }

  public setCamera(cam: THREE.PerspectiveCamera) {
    this.camera = cam;
  }

  /** Quantos sprites/decais estão em uso agora (para limitar rajadas). */
  public get busyCount() {
    return this.acts.length;
  }

  /** Ângulo de tela (rad, anti-horário) e sentido horizontal do movimento de a→b. */
  private screenDir(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const cam = this.camera;
    if (!cam) return { ang: 0, dx: bx - ax };
    this.va.set(ax, ay, az).project(cam);
    this.vb.set(bx, by, bz).project(cam);
    const dx = (this.vb.x - this.va.x) * cam.aspect;
    const dy = this.vb.y - this.va.y;
    return { ang: Math.atan2(dy, dx), dx };
  }

  public spawn(o: TexSpawn): boolean {
    const entry = getTex(o.id);
    if (!entry.ready) return false;

    if (o.ground) {
      const slot = this.groundPool.find((s) => !s.busy);
      if (!slot) return false;
      slot.busy = true;
      const rot0 = o.rot ?? 0;
      const mirror = o.mirror ? -1 : 1;
      slot.mat.map = entry.tex;
      slot.mat.needsUpdate = true;
      slot.mesh.rotation.set(0, rot0, 0);
      slot.mesh.visible = false;
      this.acts.push({
        slot,
        o,
        entry,
        elapsed: 0,
        rot0,
        mirror,
        tint: new THREE.Color(o.tint ?? 0xffffff),
      });
      return true;
    }

    const slot = this.pool.find((s) => !s.busy);
    if (!slot) return false;
    slot.busy = true;
    const y0 = o.y ?? 0;
    let rot0 = o.rot ?? 0;
    let mirror = o.mirror ? -1 : 1;
    if (o.to && (o.aim || o.faceDir)) {
      const aimY0 = o.hoverFrac ? y0 + (o.hoverLift ?? 1.7) : y0;
      const d = this.screenDir(o.x, aimY0, o.z, o.to.x, o.to.y ?? y0, o.to.z);
      if (o.aim) rot0 += d.ang - (TEX_HEADING[o.id] ?? 0);
      if (o.faceDir && d.dx < 0) mirror = -mirror;
    }
    slot.mat.map = entry.tex;
    slot.mat.rotation = rot0;
    slot.sprite.center.set(0.5, o.base ? 0.04 : 0.5);
    slot.sprite.visible = false;
    this.acts.push({
      slot,
      o,
      entry,
      elapsed: 0,
      rot0,
      mirror,
      tint: new THREE.Color(o.tint ?? 0xffffff),
    });
    return true;
  }

  public update(dt: number) {
    for (let i = this.acts.length - 1; i >= 0; i--) {
      const a = this.acts[i];
      const o = a.o;
      a.elapsed += dt;
      const u = (a.elapsed - (o.delay ?? 0)) / o.dur;
      const obj = a.slot.kind === 'ground' ? a.slot.mesh : a.slot.sprite;
      if (u < 0) continue;
      if (u >= 1) {
        obj.visible = false;
        a.slot.busy = false;
        this.acts.splice(i, 1);
        continue;
      }
      const e = EASES[o.ease ?? 'out'](u);
      let x = o.x;
      let z = o.z;
      let y = o.y ?? (a.slot.kind === 'ground' ? 0.09 + a.slot.layerOffset : 0);
      if (o.to) {
        if (o.hoverFrac && a.slot.kind === 'sprite') {
          const hf = Math.min(0.65, o.hoverFrac);
          const lift = o.hoverLift ?? 1.7;
          if (u < hf) {
            // Fase 1: sobe acima do conjurador e trava mirando no alvo!
            const rise = Math.min(1, u / (hf * 0.65));
            const easeRise = 1 - (1 - rise) * (1 - rise);
            y = (o.y ?? 1.0) + lift * easeRise;
          } else {
            // Fase 2: dispara em alta velocidade cravando no alvo!
            const fl = Math.min(1, (u - hf) / (1 - hf));
            const fe = fl * fl;
            const sy = (o.y ?? 1.0) + lift;
            x += (o.to.x - o.x) * fe;
            z += (o.to.z - o.z) * fe;
            y = sy + ((o.to.y ?? o.y ?? 1.0) - sy) * fe;
          }
        } else {
          x += (o.to.x - o.x) * e;
          z += (o.to.z - o.z) * e;
          if (a.slot.kind === 'sprite') {
            y += ((o.to.y ?? o.y ?? 0) - (o.y ?? 0)) * e;
            if (o.arcY) y += Math.sin(u * Math.PI) * o.arcY;
          }
          if (o.sway) {
            const dx = o.to.x - o.x;
            const dz = o.to.z - o.z;
            const len = Math.hypot(dx, dz) || 1;
            const s = Math.sin(u * Math.PI * 3) * o.sway * Math.sin(u * Math.PI);
            x += (-dz / len) * s;
            z += (dx / len) * s;
          }
        }
      }
      obj.position.set(x, y, z);

      const pop = 0.55 + 0.45 * Math.min(1, u / 0.12);
      let w = (o.w + ((o.w1 ?? o.w) - o.w) * e) * pop;
      if (o.pulse) w *= 1 + o.pulse * Math.sin(a.elapsed * 9);
      if (o.shimmer) w *= 1 + o.shimmer * Math.sin(a.elapsed * 22);
      const h = w * a.entry.aspect * (o.stretch ?? 1);

      const fi = o.fadeIn ?? 0.12;
      const fo = o.fadeOut ?? 0.4;
      const op = (o.alpha ?? 1) * Math.min(1, u / fi) * Math.min(1, (1 - u) / fo);
      const bright = op * (o.pulse ? 1 + o.pulse * 2.5 * Math.sin(a.elapsed * 9 + 1) : 1);

      if (a.slot.kind === 'ground') {
        a.slot.mesh.scale.set(w * a.mirror, 1, h);
        if (o.spin) a.slot.mesh.rotation.y = a.rot0 + o.spin * a.elapsed;
        a.slot.mat.color.copy(a.tint).multiplyScalar(bright);
        a.slot.mat.opacity = op;
        a.slot.mat.blendDst = o.additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
      } else {
        a.slot.sprite.scale.set(w * a.mirror, h, 1);
        if (o.spin) a.slot.mat.rotation = a.rot0 + o.spin * a.elapsed;
        a.slot.mat.color.copy(a.tint).multiplyScalar(bright);
        a.slot.mat.opacity = op;
        a.slot.mat.blendDst = o.additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
      }
      obj.visible = true;
    }
  }

  public clear() {
    for (const a of this.acts) {
      if (a.slot.kind === 'ground') a.slot.mesh.visible = false;
      else a.slot.sprite.visible = false;
      a.slot.busy = false;
    }
    this.acts = [];
  }

  public dispose() {
    this.clear();
    for (const s of this.pool) {
      this.scene.remove(s.sprite);
      s.mat.dispose();
    }
    this.pool = [];
    for (const s of this.groundPool) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    this.groundPool = [];
    for (const e of cache.values()) e.tex.dispose();
    cache.clear();
  }
}
