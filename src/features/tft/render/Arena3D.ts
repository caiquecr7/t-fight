// Controlador da Arena 3D em Three.js para o T-Fight TFT:
// Tabuleiro hexagonal 3D iluminado, cartas-totem 3D com fotos reais, VFX 3D (Rasengan, cura, impactos, escudo),
// barras de vida/mana projetadas em 2D sem lag e Drag & Drop direto nos hexágonos.

import { curaLuz, disparo, golpe, relampago } from './heroAtaque';
import * as THREE from 'three';
import arenaTiUrl from '../../../assets/tft-arenas/arena-ti-montadoras.webp';
import type { Character } from '../../../core/characters';
import { CLASSES, type ClassId } from '../../../core/classes';
import { play as playSound, type SoundName } from '../../../ui/sound';
import { animateChibiRig, createChibiRig, type ChibiRig, type SkinCustomization } from './chibi';
import { animateMonsterRig, createMonsterRig, disposeMonsterRig, type MonsterRig } from './monsters3d';
import { pveRoleOf } from '../battle/pve';
import {
  applyPowerChoice,
  extractTeamDamageRecap,
  stepBattle,
  type PlacedPiece,
  type StarLevel,
  type TeamSide,
  type TftBattleState,
  type UnitDamageEntry,
  type VfxEvent,
} from '../battle/engine';
import {
  HEX_COLS,
  HEX_RADIUS,
  HEX_ROWS,
  hexKey,
  hexToWorld,
  isPlayerHex,
  sameHex,
  worldToHex,
  type HexCoord,
} from '../battle/hex';
import { SUPER_POWERS, type PowerId } from '../battle/powers';
import { skillAnimOf } from '../battle/baseSkills';
import type { BaseSkillId } from '../battle/baseSkills';
import { playBaseFx } from './baseFx';
import { playSuperFx } from './superFx';
import { ITEMS, type ItemId } from '../battle/items';
import { ITEM_IMAGE } from '../components/ItemVisuals';
import { attachShieldOutline, attachStarOutline, createHexShieldMesh, VfxManager, type HexShieldVisual, type KiAuraVisual, type ShieldOutlineVisual } from './vfx';

const UNIT_SCALE = 0.78;

interface TotemVisual {
  uid: string;
  team: TeamSide;
  char: Character;
  stars: StarLevel;
  homePos: THREE.Vector3;
  homeHex: HexCoord | null;
  currentFacing: number;
  group: THREE.Group;
  cardPivot: THREE.Group;
  hitbox: THREE.Mesh;
  rig: ChibiRig | null;
  monsterRig: MonsterRig | null;
  barHeight: number;
  baseScale: number;
  baseRingMat: THREE.MeshBasicMaterial;
  shield: HexShieldVisual;
  kiAura: KiAuraVisual | null;
  /** Contorno verde na silhueta (escudo de aliado/curandeiro); Tanque usa só o aro */
  shieldOutline: ShieldOutlineVisual | null;
  prevShield: number;
  /** Elemento DOM projetado (HP + Mana + Estrelas) */
  barEl: HTMLDivElement;
  hpFillEl: HTMLDivElement;
  shieldFillEl: HTMLDivElement;
  manaFillEl: HTMLDivElement;
  /** Linha de ícones dos itens equipados (embaixo da barra de mana, como no TFT do LoL). */
  itemsEl: HTMLDivElement;
  itemsKey: string;
}

interface FloatingPopup {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  elapsed: number;
  dur: number;
  /** Chave de agrupamento (estilo + alvo): números do mesmo alvo em sequência viram um só */
  key?: string;
  total?: number;
  prefix?: string;
  /** Velocidade de subida (unid./s). Padrão 1.4; o banner de Super Poder sobe devagar. */
  rise?: number;
}

// Geometrias e materiais estáticos compartilhados entre todos os totens (ZERO vazamento de VRAM!)
const TOTEM_SHADOW_GEO = (() => {
  const g = new THREE.PlaneGeometry(1.48, 1.48);
  g.rotateX(-Math.PI / 2);
  return g;
})();
const TOTEM_BASE_GEO = new THREE.CylinderGeometry(0.66, 0.76, 0.16, 20);
const TOTEM_BASE_MAT = new THREE.MeshStandardMaterial({
  color: 0x161126,
  roughness: 0.35,
  metalness: 0.75,
});
const TOTEM_RING_GEO = (() => {
  const g = new THREE.TorusGeometry(0.7, 0.045, 8, 24);
  g.rotateX(Math.PI / 2);
  return g;
})();
// Contorno fino e translúcido rente ao chão ao redor dos pés (usado na Arena de Batalha!)
const TOTEM_GROUND_RING_GEO = (() => {
  const g = new THREE.RingGeometry(0.46, 0.525, 32);
  g.rotateX(-Math.PI / 2);
  return g;
})();
// Cilindro invisível que envolve o boneco (ajustado para não invadir o hexágono vizinho!)
/** Só o que é desenho "de verdade" conta no clique: auras, brilhos e peças escondidas não roubam o boneco vizinho. */
function isSolidHit(obj: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (!o.visible) return false;
  if (!(obj instanceof THREE.Mesh)) return false;
  const mat = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as THREE.Material;
  if (mat instanceof THREE.ShaderMaterial || mat.blending === THREE.AdditiveBlending || mat.side === THREE.BackSide) return false;
  return !mat.transparent || mat.opacity >= 0.5;
}

const TOTEM_HITBOX_GEO = new THREE.CylinderGeometry(0.58, 0.66, 2.3, 10);
const TOTEM_HITBOX_MAT = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
  colorWrite: false,
});
let sharedContactShadowMat: THREE.MeshBasicMaterial | null = null;

const ARENA_PALETTE = {
  bg: 0x0b121c,
  imageUrl: arenaTiUrl,
  playerRing: 0x38bdf8,
  enemyRing: 0xf472b6,
  playerFill: 0x0ea5e9,
  enemyFill: 0xec4899,
  divider: 0x38bdf8,
  brazierGlow: 0x38f2ff,
  particle: 0xf9a8d4,
  keyLight: 0xfff7eb,
  rimLight: 0x38bdf8,
  warmLight: 0xf472b6,
};

let softGlowTex: THREE.CanvasTexture | null = null;
function getSoftGlowTexture(): THREE.CanvasTexture {
  if (softGlowTex) return softGlowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,240,180,0.65)');
  g.addColorStop(0.7, 'rgba(255,190,80,0.18)');
  g.addColorStop(1, 'rgba(255,160,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  softGlowTex = new THREE.CanvasTexture(c);
  return softGlowTex;
}

let contactShadowTex: THREE.CanvasTexture | null = null;
function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTex) return contactShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  contactShadowTex = new THREE.CanvasTexture(c);
  return contactShadowTex;
}

export interface ArenaCallbacks {
  onSelectUnit: (info: { char: Character; stars: StarLevel; team: TeamSide; uid: string } | null) => void;
  onHoverUnit?: (info: { char: Character; stars: StarLevel; team: TeamSide; uid: string; x: number; y: number } | null) => void;
  onBoardDragState?: (info: { uid: string; char: Character; stars: StarLevel; x: number; y: number } | null) => void;
  onBoardDropClient?: (uid: string, clientX: number, clientY: number) => boolean;
  onMoveBoardPiece: (uid: string, toHex: HexCoord) => void;
  onSendToBench: (uid: string) => void;
  onBattleEnd: (winner: TeamSide, recap0?: UnitDamageEntry[], recap1?: UnitDamageEntry[]) => void;
  onBattleTick?: (elapsed: number, alive0: number, alive1: number) => void;
  onOvertime?: (tier: 1 | 2, bonusPct: number, atSec: number) => void;
  /** Passou o mouse num item equipado na barra de uma carta; null = saiu. */
  onItemHover?: (id: ItemId | null, clientX: number, clientY: number) => void;
}

/** Ícone 2D (arte pintada) de um item, em HTML puro para as barras dos bonecos na Arena 3D. */
function itemIconHtml(id: ItemId, size: number): string {
  const def = ITEMS[id];
  const duplo = def.duplo ? ' data-duplo="true"' : '';
  return `<span class="tft-item-ico" data-kind="${def.kind}"${duplo} style="width:${size}px;height:${size}px;--item-cor:${def.cor}"><img src="${ITEM_IMAGE[id]}" alt="" class="tft-item-ico__img" draggable="false" /></span>`;
}

export type GalleryAnimMode = 'idle' | 'walk' | 'attack' | 'ult';

export interface ArenaOptions {
  /** Apresentação de modelos para a galeria: câmera frontal e sem hexágonos interativos. */
  gallery?: boolean;
  skinOverrides?: Record<string, SkinCustomization>;
  backgroundUrl?: string;
}

const CLASS_SVG: Record<ClassId, string> = {
  tanque: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M8 1.5L2.5 3.8v4.1c0 3.3 2.3 5.8 5.5 6.6 3.2-.8 5.5-3.3 5.5-6.6V3.8L8 1.5z" fill="currentColor"/></svg>',
  guerreiro: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M13.5 2.5L9.8 3.2 4.8 8.2 3.4 6.8 2 8.2l2.1 2.1-1.9 1.9 1.6 1.6 1.9-1.9L7.8 14l1.4-1.4-1.4-1.4 5-5 .7-3.7z" fill="currentColor"/></svg>',
  assassino: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M13.8 2.2L6.6 7.5 4.2 5.1 2.7 6.6l2.4 2.4-2.8 2.8 1.9 1.9 2.8-2.8 2.4 2.4 1.5-1.5-2.4-2.4 5.3-7.2z" fill="currentColor"/></svg>',
  mago: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M8 1l1.8 4.6L14.5 7l-4.7 1.4L8 13l-1.8-4.6L1.5 7l4.7-1.4L8 1z" fill="currentColor"/></svg>',
  curandeiro: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M6.2 2h3.6v4.2H14v3.6H9.8V14H6.2V9.8H2V6.2h4.2V2z" fill="currentColor"/></svg>',
};

export class Arena3D {
  private container: HTMLDivElement;
  private overlayLayer: HTMLDivElement;
  private callbacks: ArenaCallbacks;
  private galleryMode: boolean;
  private galleryYaw = 0;
  private galleryAnim: GalleryAnimMode = 'idle';
  private galleryAnimTime = 0;
  private galleryAttackCount = 0;
  private skinOverrides: Record<string, SkinCustomization>;
  private backgroundUrl: string;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private hexMeshes = new Map<string, { mesh: THREE.Mesh; ring: THREE.Mesh; coord: HexCoord; baseColor: number }>();
  private totems = new Map<string, TotemVisual>();

  private popups: FloatingPopup[] = [];
  private mergeSpins = new Map<string, number>();
  private vfx: VfxManager;

  private ambientParticles: THREE.Points;
  private dragBeam: THREE.Mesh;
  private brazierSprites: THREE.Sprite[] = [];
  private goldOrbs: THREE.Mesh[] = [];
  private litGoldOrbs = 0;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private tmpVec = new THREE.Vector3();
  private projVec = new THREE.Vector3();
  private lerpVec = new THREE.Vector3();

  private mode: 'prep' | 'combat' = 'prep';
  private battleState: TftBattleState | null = null;
  /** Quando true (online como jogador B), espelha visualmente X/Z e cores de time sem alterar a simulação determinística! */
  private flipCombatView = false;
  private battleSpeed = 1;
  private battleEndNotified = false;
  private tickAccumulator = 0;
  private lastHudReport = 0;

  // Estado de Drag & Drop no 3D
  private draggingUid: string | null = null;
  private dragStartClient = { x: 0, y: 0 };
  private isDraggingMoved = false;
  private dragWorldPos = new THREE.Vector3();
  private hoveredHex: HexCoord | null = null;
  private hoveredUnitUid: string | null = null;
  private externalHighlight = false;

  private rafId = 0;
  private lastTime = 0;
  private clockElapsed = 0;
  private shakeTime = 0;
  /** Congela a simulação por instantes ao conjurar Super Poder ★★★ (peso de impacto). */
  private hitStopLeft = 0;
  /** Agenda de efeitos atrasados das coreografias de Super Poder. */
  private fxTimers: Array<{ t: number; fn: () => void }> = [];
  /** Acumulador por unidade para as baforadas dos status persistentes (queimadura, veneno, sangramento). */
  private statusFxAcc = new Map<string, number>();
  private baseCamPos = new THREE.Vector3(0, 18.6, 20.6);
  private baseCamLook = new THREE.Vector3(0, 0, 2.0);

  private resizeObserver: ResizeObserver;

  constructor(container: HTMLDivElement, overlayLayer: HTMLDivElement, callbacks: ArenaCallbacks, options: ArenaOptions = {}) {
    this.container = container;
    this.overlayLayer = overlayLayer;
    this.overlayLayer.dataset.mode = 'prep';
    this.callbacks = callbacks;
    this.galleryMode = Boolean(options.gallery);
    this.skinOverrides = options.skinOverrides ?? {};
    this.backgroundUrl = options.backgroundUrl ?? ARENA_PALETTE.imageUrl;

    if (this.galleryMode) {
      this.baseCamPos.set(0, 3.6, 6.2);
      this.baseCamLook.set(0, 1.35, 0);
    } else {
      // Aplica a arte da arena como fundo 2D direto (zero distorção ou dupla perspectiva!)
      this.container.style.backgroundImage = `url(${this.backgroundUrl})`;
      this.container.style.backgroundSize = 'cover';
      this.container.style.backgroundPosition = 'center center';
      this.container.style.backgroundRepeat = 'no-repeat';
    }

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.scene.fog = null;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(this.computeFov(w / h), w / h, 0.1, 100);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamLook);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    if (!this.galleryMode) {
      this.buildArenaStage();
    }
    this.vfx = new VfxManager(this.scene);
    this.vfx.tex.setCamera(this.camera);
    this.ambientParticles = this.buildAmbientParticles();
    this.dragBeam = this.buildDragBeam();
    this.scene.add(this.dragBeam);

    // A galeria é uma vitrine: não permite arrastar peças nem iniciar a lógica
    // de posicionamento, para os corpos aparecerem exatamente apoiados no pedestal.
    if (!this.galleryMode) this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private setupLights() {
    const pal = ARENA_PALETTE;
    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x101828, 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(pal.keyLight, 1.85);
    key.position.set(7, 16, 10);
    this.scene.add(key);

    const rimCyan = new THREE.DirectionalLight(pal.rimLight, 1.05);
    rimCyan.position.set(-10, 8, -9);
    this.scene.add(rimCyan);

    const rimWarm = new THREE.PointLight(pal.warmLight, 1.3, 26);
    rimWarm.position.set(0, 4.5, 8);
    this.scene.add(rimWarm);
  }

  private buildArenaStage() {
    const pal = ARENA_PALETTE;

    // 4 Brilhos suaves de luz ciano nos 4 cantos da arena (sobrepostos à arte 2D intacta!)
    const glowTex = getSoftGlowTexture();
    const corners: [number, number][] = [
      [-7.2, -5.2],
      [7.2, -5.2],
      [-7.2, 5.2],
      [7.2, 5.2],
    ];
    for (const [cx, cz] of corners) {
      const sMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: pal.brazierGlow,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sMat);
      sp.position.set(cx, 0.65, cz);
      sp.scale.set(2.4, 2.4, 1);
      this.scene.add(sp);
      this.brazierSprites.push(sp);
    }

    // 8 Pedestais discretos de Orbes de Ouro 3D nas laterais do jogador (1 orbe a cada 5g de incoming!)
    const ringBaseGeo = new THREE.RingGeometry(0.18, 0.3, 18);
    ringBaseGeo.rotateX(-Math.PI / 2);
    const ringBaseMat = new THREE.MeshBasicMaterial({
      color: 0xc89b3c,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const orbGeo = new THREE.SphereGeometry(0.24, 14, 12);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffe45e,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
      roughness: 0.15,
      metalness: 0.85,
    });
    for (let i = 0; i < 8; i++) {
      const sideX = i < 4 ? -7.35 : 7.35;
      const idx = i % 4;
      const z = -2.0 + idx * 1.35;
      const baseRing = new THREE.Mesh(ringBaseGeo, ringBaseMat);
      baseRing.position.set(sideX, 0.03, z);
      this.scene.add(baseRing);

      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(sideX, 0.36, z);
      orb.visible = false;
      this.scene.add(orb);
      this.goldOrbs.push(orb);
    }

    // 42 Hexágonos translúcidos estilo TFT Mobile (o cenário ilustrado aparece lindo por baixo!)
    const hexFillGeo = new THREE.CircleGeometry(HEX_RADIUS * 0.9, 6);
    hexFillGeo.rotateX(-Math.PI / 2);
    hexFillGeo.rotateY(Math.PI / 6);
    const ringGeo = new THREE.RingGeometry(HEX_RADIUS * 0.86, HEX_RADIUS * 0.93, 6);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.rotateY(Math.PI / 6);

    for (let row = 0; row < HEX_ROWS; row++) {
      for (let col = 0; col < HEX_COLS; col++) {
        const coord = { col, row };
        const w = hexToWorld(coord);
        const isMine = isPlayerHex(coord);
        const baseColor = isMine ? pal.playerFill : pal.enemyFill;

        const mat = new THREE.MeshBasicMaterial({
          color: baseColor,
          transparent: true,
          opacity: isMine ? 0.12 : 0.05,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(hexFillGeo, mat);
        mesh.position.set(w.x, 0.012, w.z);
        mesh.userData = { hex: coord };
        this.scene.add(mesh);

        const ringMat = new THREE.MeshBasicMaterial({
          color: isMine ? pal.playerRing : pal.enemyRing,
          transparent: true,
          opacity: isMine ? 0.45 : 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(w.x, 0.018, w.z);
        this.scene.add(ring);

        this.hexMeshes.set(hexKey(coord), { mesh, ring, coord, baseColor });
      }
    }
  }

  /** Acende os Orbes de Ouro 3D nas laterais do tabuleiro (0..8 orbes = 0g..40g de incoming). */
  public setGoldOrbs(count: number) {
    this.litGoldOrbs = Math.max(0, Math.min(this.goldOrbs.length, count));
    for (let i = 0; i < this.goldOrbs.length; i++) {
      this.goldOrbs[i].visible = i < this.litGoldOrbs;
    }
  }

  private buildAmbientParticles(): THREE.Points {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 28;
      positions[i * 3 + 1] = Math.random() * 8 - 1;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd43b,
      size: 0.12,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    return pts;
  }

  private buildDragBeam(): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(0.12, 0.42, 1.5, 16, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd43b,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    return m;
  }

  private createTotem(uid: string, char: Character, stars: StarLevel, team: TeamSide): TotemVisual {
    const group = new THREE.Group();
    const pveRole = pveRoleOf(char.id);
    // Heróis menores para o tabuleiro respirar (monstros PvE e a vitrine de skins seguem no tamanho cheio).
    const scale = pveRole ? 1.0 : (stars === 3 ? 1.28 : stars === 2 ? 1.18 : stars === 1 ? 1.08 : 0.98) * UNIT_SCALE;
    group.scale.setScalar(scale);

    const teamColor =
      pveRole === 'hydra'
        ? 0xc084fc
        : pveRole === 'dragon'
          ? 0xff6b1a
          : pveRole === 'golem'
            ? 0xf59e0b
            : team === 0
              ? 0x38bdf8
              : 0xff3b5c;

    // Sombra suave de contato no chão (geometria e material compartilhados!)
    if (!sharedContactShadowMat) {
      sharedContactShadowMat = new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      });
    }
    const shadowMesh = new THREE.Mesh(TOTEM_SHADOW_GEO, sharedContactShadowMat);
    shadowMesh.position.y = 0.02;
    if (pveRole === 'hydra') shadowMesh.scale.setScalar(3.1);
    else if (pveRole === 'dragon') shadowMesh.scale.setScalar(2.45);
    else if (pveRole === 'golem') shadowMesh.scale.setScalar(1.45);
    group.add(shadowMesh);

    let baseRingMat: THREE.MeshBasicMaterial;
    if (this.galleryMode) {
      // Na Oficina de Skins (/skins), mantém o pedestal de vitrine giratória
      const base = new THREE.Mesh(TOTEM_BASE_GEO, TOTEM_BASE_MAT);
      base.position.y = 0.1;
      group.add(base);

      baseRingMat = new THREE.MeshBasicMaterial({ color: teamColor });
      const baseRing = new THREE.Mesh(TOTEM_RING_GEO, baseRingMat);
      baseRing.position.y = 0.2;
      group.add(baseRing);
    } else {
      // Na Arena: SEM base preta! Só um contorno fino, luminoso e translúcido rente ao chão ao redor dos pés!
      baseRingMat = new THREE.MeshBasicMaterial({
        color: teamColor,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const groundRing = new THREE.Mesh(TOTEM_GROUND_RING_GEO, baseRingMat);
      groundRing.position.y = 0.032;
      group.add(groundRing);
    }

    // Bonequinho 3D Chibi (heróis) OU Monstro/Dragão 3D articulado (eventos PvE!)
    let rig: ChibiRig | null = null;
    let monsterRig: MonsterRig | null = null;
    let cardPivot: THREE.Group;
    let barHeight = 2.3 * scale;

    if (pveRole) {
      monsterRig = createMonsterRig(pveRole, char.id);
      cardPivot = monsterRig.root;
      barHeight = monsterRig.barHeight;
      cardPivot.position.y = 0.02;
      group.add(cardPivot);
    } else {
      rig = createChibiRig(uid, char, team, this.skinOverrides[char.id]);
      cardPivot = rig.root;
      cardPivot.position.y = this.galleryMode ? 0.2 : 0.02;
      group.add(cardPivot);
    }

    // Hitbox cilíndrica invisível cobrindo dos pés até o topo da cabeça/chapéu (pega clique em qualquer parte do boneco!)
    const hitbox = new THREE.Mesh(TOTEM_HITBOX_GEO, TOTEM_HITBOX_MAT);
    hitbox.position.y = pveRole === 'hydra' ? 2.1 : pveRole === 'dragon' ? 2.2 : this.galleryMode ? 1.28 : 1.12;
    if (pveRole === 'hydra') hitbox.scale.set(2.8, 1.8, 2.8);
    else if (pveRole === 'dragon') hitbox.scale.set(2.1, 1.5, 2.1);
    else if (pveRole === 'golem') hitbox.scale.set(1.4, 1.2, 1.4);
    hitbox.userData = { unitUid: uid };
    group.add(hitbox);

    // Domo de Escudo Hextech com Shader GLSL (Fresnel + colmeia hexagonal + flash dourado ao tomar dano)
    const shield = createHexShieldMesh('ring', 0x7dd3fc);
    if (pveRole === 'golem') shield.mesh.scale.setScalar(1.45);
    group.add(shield.mesh);

    // Contorno luminoso fluido na silhueta (apenas para heróis com estrelas)
    const kiAura = !pveRole && rig && stars >= 1 ? attachStarOutline(rig.root, stars as 1 | 2 | 3) : null;

    // Escudo de não-Tanques: contorno verde fino que abraça o corpo
    const shieldOutline = !pveRole && rig && char.classe !== 'tanque' ? attachShieldOutline(rig.root, 0x4ade80) : null;

    this.scene.add(group);

    // Barra DOM projetada (Ícone colorido da Classe + Estrelas + Nome + HP + Escudo + Mana)
    const barEl = document.createElement('div');
    const bossCls =
      pveRole === 'hydra' || pveRole === 'dragon'
        ? ' tft-unitbar--boss'
        : pveRole === 'golem'
          ? ' tft-unitbar--miniboss'
          : '';
    barEl.className = `tft-unitbar tft-unitbar--${team === 0 ? 'ally' : 'enemy'}${bossCls}`;
    const chev = Array.from({ length: stars }, (_, i) => `<path d="M2 ${10 - i * 3.4} L6 ${7.4 - i * 3.4} L10 ${10 - i * 3.4}"/>`).join('');
    const starsHtml = !pveRole && stars > 0
      ? `<span class="tft-unitbar__lvl" data-stars="${stars}" title="${stars}★"><svg viewBox="0 0 12 14" aria-hidden="true"><path class="tft-unitbar__lvl-bg" d="M1 1 H11 V9 L6 13 L1 9 Z"/>${chev}</svg></span>`
      : '';
    barEl.innerHTML = `
      <div class="tft-unitbar__top">
        <span class="tft-unitbar__cls" data-classe="${char.classe}" title="${CLASSES[char.classe].nome}">${CLASS_SVG[char.classe]}</span>
        ${pveRole ? '' : `<span class="tft-unitbar__ovr">${char.ovr}</span>`}
        <span class="tft-unitbar__name">${char.nome}</span>
      </div>
      <div class="tft-unitbar__hprow">
        ${starsHtml}
        <div class="tft-unitbar__hp">
          <div class="tft-unitbar__hp-fill"></div>
          <div class="tft-unitbar__shield-fill"></div>
        </div>
      </div>
      <div class="tft-unitbar__mana">
        <div class="tft-unitbar__mana-fill"></div>
      </div>
      <div class="tft-unitbar__items"></div>
    `;
    this.overlayLayer.appendChild(barEl);
    const itemsEl = barEl.querySelector('.tft-unitbar__items') as HTMLDivElement;
    itemsEl.addEventListener('mouseover', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
      if (el) this.callbacks.onItemHover?.(el.dataset.item as ItemId, e.clientX, e.clientY);
    });
    itemsEl.addEventListener('mouseleave', () => this.callbacks.onItemHover?.(null, 0, 0));

    return {
      uid,
      team,
      char,
      stars,
      homePos: new THREE.Vector3(),
      homeHex: null,
      currentFacing: team === 0 ? Math.PI : 0,
      group,
      cardPivot,
      hitbox,
      rig,
      monsterRig,
      barHeight,
      baseScale: scale,
      baseRingMat,
      shield,
      kiAura,
      shieldOutline,
      prevShield: 0,
      barEl,
      hpFillEl: barEl.querySelector('.tft-unitbar__hp-fill') as HTMLDivElement,
      shieldFillEl: barEl.querySelector('.tft-unitbar__shield-fill') as HTMLDivElement,
      manaFillEl: barEl.querySelector('.tft-unitbar__mana-fill') as HTMLDivElement,
      itemsEl,
      itemsKey: '',
    };
  }

  /** Mostra os ícones dos itens equipados na barra da carta (só refaz o HTML se a lista mudou). */
  private applyUnitItems(t: TotemVisual, items: ReadonlyArray<ItemId> | undefined) {
    const list = items ?? [];
    const key = list.join(',');
    if (key === t.itemsKey) return;
    t.itemsKey = key;
    t.itemsEl.innerHTML = list.map((id) => `<span class="tft-unitbar__item" data-item="${id}">${itemIconHtml(id, 18)}</span>`).join('');
    t.itemsEl.style.display = list.length > 0 ? 'flex' : 'none';
  }

  private disposeTotem(t: TotemVisual) {
    this.scene.remove(t.group);
    t.baseRingMat.dispose();
    if (t.rig) {
      t.rig.headFaceMat.dispose();
      t.rig.headRimMat.dispose();
      for (const mat of t.rig.disposableMaterials) mat.dispose();
    }
    if (t.monsterRig) {
      disposeMonsterRig(t.monsterRig);
    }
    t.shield.mat.dispose();
    t.kiAura?.dispose();
    t.shieldOutline?.dispose();
    t.barEl.remove();
  }

  private clearTotems() {
    for (const t of this.totems.values()) this.disposeTotem(t);
    this.totems.clear();
  }

  private clearVfx() {
    for (const pop of this.popups) pop.el.remove();
    this.popups = [];
    this.vfx.clear();
  }

  /** Atualiza apenas o boneco da vitrine `/skins` no lugar (0ms de lag, sem recriar WebGLRenderer!). */
  public setGalleryPreview(char: Character, customization: SkinCustomization | undefined, stars: 0 | 1 | 2 | 3) {
    if (!this.galleryMode) return;
    this.mode = 'prep';
    this.overlayLayer.dataset.mode = 'prep';
    if (customization) this.skinOverrides[char.id] = customization;
    else delete this.skinOverrides[char.id];

    this.clearTotems();
    const uid = `skin-preview-${char.id}`;
    const t = this.createTotem(uid, char, stars, 0);
    t.homePos.set(0, 0, 0);
    t.group.position.set(0, 0, 0);
    t.currentFacing = this.galleryYaw;
    const baseScale = stars === 3 ? 1.24 : stars === 2 ? 1.16 : stars === 1 ? 1.08 : 1.0;
    t.group.scale.setScalar(baseScale);
    t.barEl.style.display = 'none';
    this.totems.set(uid, t);
  }

  public setGalleryRotation(yaw: number) {
    this.galleryYaw = yaw;
  }

  public setGalleryAnim(mode: GalleryAnimMode) {
    this.galleryAnim = mode;
    this.galleryAnimTime = 0;
  }

  /**
   * Sincroniza as peças no tabuleiro durante a Preparação REAPROVEITANDO os totens já existentes!
   * Evita destruir e recompilar shaders GLSL (Escudo + Aura Ki) ao mover/trocar peças → 0ms de lag!
   */
  public setPrepPieces(playerPieces: ReadonlyArray<PlacedPiece>, enemyPieces: ReadonlyArray<PlacedPiece>) {
    const wasCombat = this.mode === 'combat';
    this.mode = 'prep';
    this.overlayLayer.dataset.mode = 'prep';
    this.battleState = null;
    this.battleEndNotified = false;
    if (wasCombat) this.clearVfx();

    const wanted = new Map<string, { piece: PlacedPiece; team: TeamSide }>();
    for (const p of playerPieces) wanted.set(p.uid, { piece: p, team: 0 });
    for (const e of enemyPieces) wanted.set(e.uid, { piece: e, team: 1 });

    // Remove apenas totens que saíram do tabuleiro ou mudaram de estrela/personagem/time
    for (const [uid, t] of Array.from(this.totems.entries())) {
      const next = wanted.get(uid);
      if (!next || next.piece.stars !== t.stars || next.piece.char.id !== t.char.id || next.team !== t.team) {
        this.disposeTotem(t);
        this.totems.delete(uid);
      }
    }

    for (const [uid, { piece: p, team }] of wanted.entries()) {
      const w = hexToWorld(p.hex);
      const existing = this.totems.get(uid);
      if (existing) {
        existing.homePos.set(w.x, 0, w.z);
        existing.homeHex = { ...p.hex };
        existing.currentFacing = this.galleryMode ? 0 : team === 0 ? Math.PI : 0;
        existing.group.visible = true;
        existing.group.scale.setScalar(existing.baseScale);
        existing.shield.mesh.visible = false;
        existing.shieldOutline?.setVisible(false);
        existing.hpFillEl.style.width = '100%';
        existing.shieldFillEl.style.width = '0%';
        existing.manaFillEl.style.width = '20%';
        this.applyUnitItems(existing, p.items);
        if (wasCombat) existing.group.position.copy(existing.homePos);
      } else {
        const t = this.createTotem(p.uid, p.char, p.stars, team);
        t.homePos.set(w.x, 0, w.z);
        t.homeHex = { ...p.hex };
        t.currentFacing = this.galleryMode ? 0 : team === 0 ? Math.PI : 0;
        t.group.position.copy(t.homePos);
        t.hpFillEl.style.width = '100%';
        t.shieldFillEl.style.width = '0%';
        t.manaFillEl.style.width = '20%';
        this.applyUnitItems(t, p.items);
        this.totems.set(p.uid, t);
      }
    }
  }

  /** Inicia o combate em tempo real na arena 3D (reaproveitando os totens da preparação sem travar!). */
  /** Escolha de Super Poder ★★★ feita com a luta em andamento (modo local): vale na hora. */
  /** Vitrine de skills (/vitrine): dispara o visual de uma skill do 1º aliado nos inimigos, `vezes` seguidas. */
  public previewSkill(id: string, superPoder: boolean, vezes = 1) {
    const todos = [...this.totems.values()].map((t) => t.group.position);
    const [eu, ...alvos] = todos;
    if (!eu || alvos.length === 0) return;
    for (let i = 0; i < vezes; i++) {
      this.fxTimers.push({
        t: i * 0.18,
        fn: () => {
          const a = alvos[i % alvos.length];
          const base = { uid: 'vitrine', x: eu.x, z: eu.z, tx: a.x, tz: a.z };
          this.handleVfxEvent(
            superPoder
              ? { ...base, kind: 'super-cast', powerId: id as PowerId, tier: 'lendario', radius: 3 }
              : { ...base, kind: 'skill-cast', skillId: id as BaseSkillId, stars: 2, pts: [a, ...alvos.filter((p) => p !== a)].map((p) => [p.x, p.z] as const) },
          );
        },
      });
    }
  }

  /** Vitrine: mostra um ataque básico, raio ou cura usando os dois primeiros bonecos. */
  public previewAttack(tipo: 'guerreiro' | 'tanque' | 'assassino' | 'mago' | 'curandeiro' | 'raio' | 'cura') {
    const [eu, alvo] = [...this.totems.values()].map((t) => t.group.position);
    if (!eu || !alvo) return;
    const de = [eu.x, eu.z] as const;
    const ate = [alvo.x, alvo.z] as const;
    if (tipo === 'raio') relampago(this.vfx.hero, ate, 0xffd43b);
    else if (tipo === 'cura') curaLuz(this.vfx.hero, de, ate);
    else if (tipo === 'mago') disparo(this.vfx.hero, de, ate, 0x38f2ff, true, false);
    else if (tipo === 'curandeiro') disparo(this.vfx.hero, de, ate, 0x5ef278, false, false);
    else golpe(this.vfx.hero, ate, tipo, false);
  }

  public applyPowerChoice(team: TeamSide, charId: string, powerId: PowerId) {
    if (this.battleState) applyPowerChoice(this.battleState, team, charId, powerId);
  }

  public startCombat(state: TftBattleState, opts?: { flipView?: boolean }) {
    this.mode = 'combat';
    this.overlayLayer.dataset.mode = 'combat';
    this.flipCombatView = Boolean(opts?.flipView);
    this.draggingUid = null;
    this.dragBeam.visible = false;
    this.battleState = state;
    this.battleEndNotified = false;
    this.tickAccumulator = 0;
    this.clearVfx();

    const visualTeam = (team: TeamSide): TeamSide => (this.flipCombatView ? (team === 0 ? 1 : 0) : team);
    const vx = (x: number) => (this.flipCombatView ? -x : x);
    const vz = (z: number) => (this.flipCombatView ? -z : z);
    const vf = (f: number) => (this.flipCombatView ? f + Math.PI : f);

    const wanted = new Map(state.units.map((u) => [u.uid, u]));
    for (const [uid, t] of Array.from(this.totems.entries())) {
      const u = wanted.get(uid);
      if (!u || u.stars !== t.stars || u.char.id !== t.char.id || visualTeam(u.team) !== t.team) {
        this.disposeTotem(t);
        this.totems.delete(uid);
      }
    }

    for (const u of state.units) {
      const vt = visualTeam(u.team);
      const existing = this.totems.get(u.uid);
      if (existing) {
        existing.group.visible = true;
        existing.group.scale.setScalar(existing.baseScale);
        existing.group.position.set(vx(u.x), 0, vz(u.z));
        existing.currentFacing = vf(u.facing);
        existing.cardPivot.position.y = this.galleryMode ? 0.2 : 0.02;
        existing.cardPivot.rotation.set(0, existing.currentFacing, 0);
        existing.shield.mesh.visible = u.shield > 0 && !existing.shieldOutline;
        existing.shieldOutline?.setVisible(u.shield > 0);
        this.applyUnitItems(existing, u.items);
      } else {
        const t = this.createTotem(u.uid, u.char, u.stars, vt);
        t.group.position.set(vx(u.x), 0, vz(u.z));
        t.currentFacing = vf(u.facing);
        this.applyUnitItems(t, u.items);
        this.totems.set(u.uid, t);
      }
    }
  }

  public setSpeed(speed: number) {
    this.battleSpeed = speed;
  }

  public setExternalDragHighlight(active: boolean) {
    this.externalHighlight = active;
  }

  /** Dispara explosão 3D, ondas rúnicas e giro 360° na carta que acabou de evoluir no tabuleiro! */
  public playMergeFx(uid: string, newStars: StarLevel) {
    const t = this.totems.get(uid);
    if (!t) return;
    const x = t.homePos.x;
    const z = t.homePos.z;
    const color = newStars === 3 ? 0xffd43b : newStars === 2 ? 0x38f2ff : 0x4ade80;

    // 1) Três peças convergem em espiral; 2) ao se unirem: flash, giro e explosão
    const CONVERGE = 0.55;
    this.vfx.spawnConvergence(x, z, color, CONVERGE);
    this.vfx.spawnDelayed(CONVERGE, () => {
      if (!this.totems.has(uid)) return;
      this.mergeSpins.set(uid, 0.95);
      this.shakeTime = Math.max(this.shakeTime, newStars === 3 ? 0.36 : 0.24);
      this.vfx.spawnEvolutionBurst(x, z, color, newStars === 3);
    });
  }

  /**
   * Detecta qual boneco está sob o cursor, na ordem do que o jogador enxerga:
   * 1) o desenho do boneco sob o mouse (o da frente, se houver sobreposição);
   * 2) a casa onde ele está parado (clique na base, só na preparação);
   * 3) a folga em volta (hitbox): ganha quem tiver o centro mais perto do cursor, não quem está na frente.
   */
  private pickTotem(
    ndc: THREE.Vector2,
    opts?: { excludeUid?: string; alliesOnly?: boolean; allowHexFallback?: boolean },
  ): TotemVisual | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const candidates = [...this.totems.values()].filter(
      (t) => t.group.visible && !(opts?.excludeUid && t.uid === opts.excludeUid) && !(opts?.alliesOnly && t.team !== 0),
    );

    let best: TotemVisual | null = null;
    let bestDist = Infinity;
    for (const t of candidates) {
      if (!t.rig) continue;
      const hit = this.raycaster.intersectObject(t.rig.root, true).find((h) => isSolidHit(h.object));
      if (hit && hit.distance < bestDist) {
        best = t;
        bestDist = hit.distance;
      }
    }
    if (best) return best;

    // Fallback em prep: se clicou na borda/base do hex onde o boneco está parado, seleciona ele também!
    if (opts?.allowHexFallback && this.mode === 'prep') {
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
        const hex = worldToHex(hit.x, hit.z);
        const onHex = hex && candidates.find((t) => t.homeHex && sameHex(t.homeHex, hex));
        if (onHex) return onHex;
      }
    }

    const center = new THREE.Vector3();
    for (const t of candidates) {
      if (this.raycaster.intersectObject(t.hitbox, false).length === 0) continue;
      t.hitbox.getWorldPosition(center);
      const dist = this.raycaster.ray.distanceSqToPoint(center);
      if (dist < bestDist) {
        best = t;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * Resolve o hexágono de destino sob o cursor (precisão estilo TFT real!):
   * 1) Prioriza o hexágono do CHÃO se for uma casa válida do jogador — assim o chapéu/corpo de um boneco
   *    da fila de trás/meio NUNCA "rouba" o drop quando você mira na base de um boneco da linha de frente!
   * 2) Se o raio no chão cair fora do seu lado (ex.: você soltou em cima da cabeça de um boneco da linha
   *    de frente onde o chão atrás já é campo inimigo), usa a hitbox do boneco aliado para trocar certinho!
   */
  private resolveDropHex(ndc: THREE.Vector2, excludeUid?: string): HexCoord | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const groundHex = this.raycaster.ray.intersectPlane(this.groundPlane, hit) ? worldToHex(hit.x, hit.z) : null;
    if (groundHex && isPlayerHex(groundHex)) {
      return groundHex;
    }
    if (this.mode === 'prep') {
      const targetAlly = this.pickTotem(ndc, { excludeUid, alliesOnly: true });
      if (targetAlly?.homeHex) return { ...targetAlly.homeHex };
    }
    return groundHex;
  }

  /** Uid do boneco ALIADO sob o ponto da tela (vale também em combate, quando os bonecos andam). */
  public pickAllyUidAtClient(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    return this.pickTotem(new THREE.Vector2(nx, ny), { alliesOnly: true, allowHexFallback: true })?.uid ?? null;
  }

  /** Atualiza só os ícones de itens de um boneco (equipar em plena luta, sem mexer na simulação). */
  public setUnitItems(uid: string, items: ReadonlyArray<ItemId> | undefined) {
    const t = this.totems.get(uid);
    if (t) this.applyUnitItems(t, items);
  }

  /** Converte coordenadas de tela (ex.: drop vindo do banco React) para o hexágono 3D correspondente. */
  public clientPointToHex(clientX: number, clientY: number): HexCoord | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    return this.resolveDropHex(new THREE.Vector2(nx, ny));
  }

  public setHoveredClientPoint(clientX: number | null, clientY: number | null) {
    if (clientX === null || clientY === null) {
      this.hoveredHex = null;
      return;
    }
    this.hoveredHex = this.clientPointToHex(clientX, clientY);
  }

  private bindPointerEvents() {
    const dom = this.renderer.domElement;

    const getNdc = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      return new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const ndc = getNdc(e);

      // Pega clique em QUALQUER parte do boneco (base, pernas, cinto, tronco, arma, cabeça) ou no hex dele!
      const totem = this.pickTotem(ndc, { allowHexFallback: true });
      if (totem) {
        this.callbacks.onSelectUnit({
          char: totem.char,
          stars: totem.stars,
          team: totem.team,
          uid: totem.uid,
        });
        if (this.mode === 'prep' && totem.team === 0) {
          this.draggingUid = totem.uid;
          this.dragStartClient = { x: e.clientX, y: e.clientY };
          this.isDraggingMoved = false;
          this.dragWorldPos.copy(totem.group.position);
          dom.style.cursor = 'grabbing';
          dom.setPointerCapture(e.pointerId);
          playSound('lance');
        }
        return;
      }
      this.callbacks.onSelectUnit(null);
    };

    const onMove = (e: PointerEvent) => {
      const ndc = getNdc(e);

      // Hover preview no boneco 3D inteiro acompanhando o mouse (quando não está arrastando)
      if (!this.draggingUid) {
        const hoveredTotem = this.pickTotem(ndc, { allowHexFallback: false });
        dom.style.cursor = hoveredTotem && this.mode === 'prep' && hoveredTotem.team === 0 ? 'grab' : 'default';
        this.hoveredUnitUid = hoveredTotem?.uid ?? null;
        if (this.callbacks.onHoverUnit) {
          if (hoveredTotem) {
            this.callbacks.onHoverUnit({
              char: hoveredTotem.char,
              stars: hoveredTotem.stars,
              team: hoveredTotem.team,
              uid: hoveredTotem.uid,
              x: e.clientX,
              y: e.clientY,
            });
          } else {
            this.callbacks.onHoverUnit(null);
          }
        }
      }

      // Atualiza hexágono sob o mouse (se estiver arrastando em cima de outro aliado, ilumina o hex dele para troca!)
      this.hoveredHex = this.resolveDropHex(ndc, this.draggingUid ?? undefined);

      if (this.draggingUid) {
        if (Math.hypot(e.clientX - this.dragStartClient.x, e.clientY - this.dragStartClient.y) > 6) {
          this.isDraggingMoved = true;
        }
        this.raycaster.setFromCamera(ndc, this.camera);
        const hit = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
          this.dragWorldPos.set(hit.x, 0, hit.z);
        }
        if (this.isDraggingMoved && this.callbacks.onBoardDragState) {
          const t = this.totems.get(this.draggingUid);
          if (t) {
            this.callbacks.onBoardDragState({ uid: t.uid, char: t.char, stars: t.stars, x: e.clientX, y: e.clientY });
          }
        }
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!this.draggingUid) return;
      const uid = this.draggingUid;
      const moved = this.isDraggingMoved;
      this.draggingUid = null;
      this.isDraggingMoved = false;
      this.dragBeam.visible = false;
      dom.style.cursor = 'default';
      this.callbacks.onBoardDragState?.(null);
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);

      if (!moved) return;

      // Deixa a UI verificar primeiro se soltou na zona de Venda (Loja) ou no Banco (12 slots)
      if (this.callbacks.onBoardDropClient?.(uid, e.clientX, e.clientY)) return;

      // Usa resolveDropHex(ndc, uid) para trocar de lugar instantaneamente se soltou em cima de outro boneco aliado!
      const hex = this.resolveDropHex(getNdc(e), uid);
      if (hex && isPlayerHex(hex)) {
        this.callbacks.onMoveBoardPiece(uid, hex);
        playSound('carta');
      }
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    // Guarda limpeza no dispose
    this.cleanupPointer = () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }

  private cleanupPointer = () => {};

  private spawnPopup(x: number, z: number, value: number, style: 'normal' | 'crit' | 'magic' | 'heal' | 'shield') {
    // Legibilidade: soma números do mesmo tipo/alvo que chegam em sequência (em vez de empilhar vários)
    if (style !== 'crit') {
      const key = `${style}:${Math.round(x * 1.5)},${Math.round(z * 1.5)}`;
      const prev = this.popups.find((p) => p.key === key && p.elapsed < 0.4);
      if (prev && prev.total !== undefined) {
        prev.total += value;
        prev.el.textContent = `${prev.prefix}${prev.total}`;
        prev.elapsed = Math.min(prev.elapsed, 0.15);
        return;
      }
      // Limite de números na tela: descarta o mais antigo quando passa do teto
      if (this.popups.length >= 14) {
        const old = this.popups.findIndex((p) => p.key !== undefined);
        if (old >= 0) {
          this.popups[old].el.remove();
          this.popups.splice(old, 1);
        }
      }
    }
    const el = document.createElement('div');
    el.className = `tft-dmg tft-dmg--${style}`;
    if (style === 'crit') {
      // Crítico discreto: risco de lâmina + brilho de 4 pontas + número dourado
      el.innerHTML =
        `<span class="tft-dmg-crit-slash" aria-hidden="true"></span>` +
        `<svg class="tft-dmg-crit-icon" viewBox="0 0 24 24" aria-hidden="true">` +
        `<path d="M12 0 14.6 9.4 24 12 14.6 14.6 12 24 9.4 14.6 0 12 9.4 9.4Z" />` +
        `</svg>` +
        `<span class="tft-dmg-crit-num">-${value}</span>`;
    } else {
      el.textContent =
        style === 'heal'
          ? `+${value}`
          : style === 'shield'
            ? `🛡 +${value}`
            : `-${value}`;
    }
    this.overlayLayer.appendChild(el);
    const prefix = style === 'heal' ? '+' : style === 'shield' ? '🛡 +' : '-';
    this.popups.push({
      el,
      worldPos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.5, style === 'crit' ? 2.45 : 2.3, z),
      elapsed: 0,
      dur: style === 'crit' ? 1.0 : 0.72,
      ...(style === 'crit' ? {} : { key: `${style}:${Math.round(x * 1.5)},${Math.round(z * 1.5)}`, total: value, prefix }),
    });
  }

  private handleVfxEvent(ev: VfxEvent) {
    const flip = this.flipCombatView ? -1 : 1;
    switch (ev.kind) {
      case 'melee-hit': {
        const target = this.battleState?.units.find((u) => u.uid === ev.toUid);
        const attacker = this.battleState?.units.find((u) => u.uid === ev.fromUid);
        if (target) {
          const tx = target.x * flip;
          const tz = target.z * flip;
          const cls = attacker?.char.classe ?? 'guerreiro';
          const critSfx: Record<ClassId, SoundName> = {
            guerreiro: 'crit-guerreiro',
            tanque: 'crit-tanque',
            assassino: 'crit-assassino',
            mago: 'crit-mago',
            curandeiro: 'crit-curandeiro',
          };
          golpe(this.vfx.hero, [tx, tz], cls, Boolean(ev.crit || ev.heavy));
          if (ev.crit || ev.heavy) {
            this.shakeTime = Math.max(this.shakeTime, 0.22);
            playSound(critSfx[cls]);
          } else {
            playSound('lance');
          }
          if (target.shield > 0) {
            const targetTotem = this.totems.get(target.uid);
            if (targetTotem) targetTotem.shield.uniforms.uHit.value = 1.0;
          }
        }
        break;
      }
      case 'projectile': {
        disparo(this.vfx.hero, [ev.fromX * flip, ev.fromZ * flip], [ev.toX * flip, ev.toZ * flip], ev.color, ev.isMagic, ev.isCrit);
        if (ev.isCrit) {
          playSound(ev.isMagic ? 'crit-mago' : 'crit-curandeiro');
        } else if (ev.isMagic) {
          playSound('magia');
        }
        break;
      }
      case 'rasengan': {
        const coreColor = ev.crit ? 0xff4fd8 : 0x38f2ff;
        this.vfx.spawnArcaneComet(ev.fromX * flip, ev.fromZ * flip, ev.toX * flip, ev.toZ * flip, coreColor, {
          big: true,
          crit: ev.crit,
          onImpact: () => {
            this.shakeTime = Math.max(this.shakeTime, ev.crit ? 0.34 : 0.26);
          },
        });
        playSound(ev.crit ? 'crit-mago' : 'magia');
        break;
      }
      case 'lightning': {
        relampago(this.vfx.hero, [ev.x * flip, ev.z * flip], ev.color);
        this.shakeTime = Math.max(this.shakeTime, 0.2);
        playSound('magia-critico-impacto');
        break;
      }
      case 'heal-beam': {
        curaLuz(this.vfx.hero, [ev.fromX * flip, ev.fromZ * flip], [ev.toX * flip, ev.toZ * flip]);
        playSound('cura');
        break;
      }
      case 'shield-pop':
        // Proteção não leva anel de chão
        playSound('carta-rara');
        break;
      case 'shockwave':
        // O anel de impacto vem de superFx (só em poder de impacto real, no momento do impacto)
        break;
      case 'leap':
        this.vfx.spawnSparks(ev.fromX * flip, 0.65, ev.fromZ * flip, 0xc084fc, 10, 3.6);
        break;
      case 'dmg-number':
        this.spawnPopup(ev.x * flip, ev.z * flip, ev.value, ev.style);
        break;
      case 'status-tag': {
        const sx = ev.x * flip;
        const sz = ev.z * flip;
        if (ev.text.startsWith('★★★')) {
          this.vfx.spawnSparks(sx, 1.0, sz, 0xffd43b, 16, 4.8);
          this.vfx.spawnFlashLight(sx, 1.5, sz, 0xffd43b, 5.2, 8.5, 0.38);
          this.shakeTime = Math.max(this.shakeTime, 0.18);
        }
        // Legibilidade: evita o mesmo texto repetido no mesmo lugar e limita quantos ficam na tela
        const tagKey = `tag:${ev.text}:${Math.round(sx * 1.5)},${Math.round(sz * 1.5)}`;
        if (this.popups.some((p) => p.key === tagKey && p.elapsed < 0.9)) break;
        if (this.popups.filter((p) => p.key?.startsWith('tag:')).length >= 5) break;
        const el = document.createElement('div');
        el.className = 'tft-dmg tft-dmg--status';
        el.style.color = ev.color;
        el.textContent = ev.text;
        this.overlayLayer.appendChild(el);
        this.popups.push({
          el,
          worldPos: new THREE.Vector3(sx, 2.75, sz),
          elapsed: 0,
          dur: 0.9,
          key: tagKey,
        });
        break;
      }
      case 'skill-cast': {
        // Habilidade Base (0★–2★): coreografia leve, ver render/baseFx.ts
        playBaseFx(
          {
            vfx: this.vfx,
            flip,
            shake: (s) => {
              this.shakeTime = Math.max(this.shakeTime, s);
            },
            after: (delay, fn) => {
              this.fxTimers.push({ t: delay, fn });
            },
            sound: (name) => playSound(name),
          },
          { skillId: ev.skillId, stars: ev.stars, x: ev.x, z: ev.z, tx: ev.tx, tz: ev.tz, pts: ev.pts },
        );
        break;
      }
      case 'super-cast': {
        const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
        playSuperFx(
          {
            vfx: this.vfx,
            flip,
            shake: (s) => {
              this.shakeTime = Math.max(this.shakeTime, s);
            },
            hitStop: (s) => {
              this.hitStopLeft = Math.max(this.hitStopLeft, s);
            },
            screenFlash: (c, strength) => {
              const el = document.createElement('div');
              el.className = 'tft-super-flash';
              el.style.setProperty('--tft-super-color', css(c));
              el.style.setProperty('--tft-super-strength', String(Math.min(1, strength) * 0.35));
              this.overlayLayer.appendChild(el);
              window.setTimeout(() => el.remove(), 700);
            },
            banner: (powerId, c, bx, bz) => {
              // Banner ancorado acima da cabeça de quem usou o Super Poder (segue o boneco; sem anúncio de tela cheia)
              const def = SUPER_POWERS[powerId];
              const el = document.createElement('div');
              el.className = 'tft-super-banner';
              el.dataset.classe = def.classe;
              el.style.setProperty('--tft-super-color', css(c));
              // Só o nome da skill (sem ★, ícone ou tag)
              el.textContent = def.nome;
              this.overlayLayer.appendChild(el);
              // Várias etiquetas ao mesmo tempo: desloca na vertical para não empilhar uma sobre a outra
              const ativos = this.popups.filter((p) => p.el.classList.contains('tft-super-banner')).length;
              this.popups.push({ el, worldPos: new THREE.Vector3(bx, 3.0 + ativos * 0.45, bz), elapsed: 0, dur: 1.4, rise: 0.2 });
            },
            after: (delay, fn) => {
              this.fxTimers.push({ t: delay, fn });
            },
            sound: (name) => playSound(name),
          },
          { powerId: ev.powerId, tier: ev.tier, x: ev.x, z: ev.z, tx: ev.tx, tz: ev.tz, radius: ev.radius },
        );
        break;
      }
      case 'ko':
        this.vfx.spawnStarburst(ev.x * flip, 1.0, ev.z * flip, 0xf43f5e, 2.8, 0.36);
        this.vfx.spawnRuneRing(ev.x * flip, ev.z * flip, 0xf43f5e, 2.0, 0.52);
        this.vfx.spawnSparks(ev.x * flip, 0.9, ev.z * flip, 0xf43f5e, 18, 5.8);
        this.vfx.spawnFlashLight(ev.x * flip, 1.3, ev.z * flip, 0xf43f5e, 5.5, 9.0, 0.3);
        this.shakeTime = Math.max(this.shakeTime, 0.22);
        playSound('ko');
        break;
      case 'overtime': {
        const isTier2 = ev.tier === 2;
        const primary = isTier2 ? 0xff1e2d : 0xff4d1a;
        const accent = isTier2 ? 0xff7b00 : 0xffb703;
        // Ondas de fogo cruzando toda a arena + pilares de brasas + tremor dramático!
        this.vfx.spawnRuneRing(0, 0, primary, isTier2 ? 8.5 : 6.8, 0.95);
        this.vfx.spawnRuneRing(0, 0, accent, isTier2 ? 6.2 : 4.8, 0.72);
        this.vfx.spawnStarburst(0, 1.4, 0, primary, isTier2 ? 5.2 : 4.0, 0.55);
        this.vfx.spawnFlashLight(0, 3.2, 0, primary, isTier2 ? 11.0 : 8.5, 18.0, 0.75);
        for (const [bx, bz] of [
          [-4.2, -2.6],
          [4.2, -2.6],
          [-4.2, 2.6],
          [4.2, 2.6],
          [0, 0],
        ] as const) {
          this.vfx.spawnSparks(bx, 0.6, bz, accent, isTier2 ? 22 : 15, 7.2);
          this.vfx.spawnSparks(bx, 0.4, bz, primary, isTier2 ? 16 : 11, 5.4);
        }
        // Aura de fogo instantânea em cada unidade viva na arena
        for (const u of this.battleState?.units ?? []) {
          if (!u.alive) continue;
          const ux = u.x * flip;
          const uz = u.z * flip;
          this.vfx.spawnRuneRing(ux, uz, primary, 1.45, 0.55);
          this.vfx.spawnSparks(ux, 0.8, uz, accent, 8, 4.2);
        }
        this.shakeTime = Math.max(this.shakeTime, isTier2 ? 0.55 : 0.4);
        playSound('carta-lendaria');
        this.callbacks.onOvertime?.(ev.tier, ev.bonusPct, ev.atSec);
        break;
      }
    }
  }

  private updateHexHighlights() {
    const pal = ARENA_PALETTE;
    // O grid só aparece enquanto o jogador está segurando um boneco (do campo, do banco ou da loja).
    const showDropZones = this.mode === 'prep' && (Boolean(this.draggingUid) || this.externalHighlight);
    for (const { mesh, ring, coord } of this.hexMeshes.values()) {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const rMat = ring.material as THREE.MeshBasicMaterial;
      const isMine = isPlayerHex(coord);
      const isHovered = this.hoveredHex && sameHex(this.hoveredHex, coord);
      mesh.visible = ring.visible = showDropZones && isMine;

      if (showDropZones && isMine) {
        if (isHovered) {
          mat.color.setHex(0xffd43b);
          mat.opacity = 0.36;
          rMat.color.setHex(0xfff3a1);
          rMat.opacity = 0.95;
        } else {
          mat.color.setHex(pal.playerFill);
          mat.opacity = 0.2;
          rMat.color.setHex(pal.playerRing);
          rMat.opacity = 0.72;
        }
      }
    }
  }

  private projectToScreen(worldPos: THREE.Vector3): { x: number; y: number; visible: boolean } {
    this.tmpVec.copy(worldPos).project(this.camera);
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    return {
      x: (this.tmpVec.x * 0.5 + 0.5) * w,
      y: (-this.tmpVec.y * 0.5 + 0.5) * h,
      visible: this.tmpVec.z < 1,
    };
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.12, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.clockElapsed += rawDt;

    // 1. Avança simulação de combate em passos fixos
    if (this.mode === 'combat' && this.battleState) {
      if (!this.battleState.finished) {
        if (this.hitStopLeft > 0) this.hitStopLeft = Math.max(0, this.hitStopLeft - rawDt);
        else this.tickAccumulator += rawDt * this.battleSpeed;
        const fixedStep = 1 / 60;
        while (this.tickAccumulator >= fixedStep && !this.battleState.finished) {
          const evs = stepBattle(this.battleState, fixedStep);
          for (const ev of evs) this.handleVfxEvent(ev);
          this.tickAccumulator -= fixedStep;
        }
        if (this.clockElapsed - this.lastHudReport > 0.12) {
          this.lastHudReport = this.clockElapsed;
          const a0 = this.battleState.units.filter((u) => u.alive && u.team === 0).length;
          const a1 = this.battleState.units.filter((u) => u.alive && u.team === 1).length;
          this.callbacks.onBattleTick?.(this.battleState.elapsed, a0, a1);
        }
      } else if (!this.battleEndNotified && this.battleState.winner !== null) {
        this.battleEndNotified = true;
        const a0 = this.battleState.units.filter((u) => u.alive && u.team === 0).length;
        const a1 = this.battleState.units.filter((u) => u.alive && u.team === 1).length;
        this.callbacks.onBattleTick?.(this.battleState.elapsed, a0, a1);
        const reportedWinner: TeamSide = this.flipCombatView
          ? (this.battleState.winner === 0 ? 1 : 0)
          : this.battleState.winner;
        const r0 = extractTeamDamageRecap(this.battleState, this.flipCombatView ? 1 : 0);
        const r1 = extractTeamDamageRecap(this.battleState, this.flipCombatView ? 0 : 1);
        this.callbacks.onBattleEnd(reportedWinner, r0, r1);
      }
    }

    // 2. Atualiza visual das cartas-totem
    if (this.mode === 'prep') {
      for (const t of this.totems.values()) {
        if (this.draggingUid === t.uid && this.isDraggingMoved) {
          this.lerpVec.set(this.dragWorldPos.x, 1.35, this.dragWorldPos.z);
          t.group.position.lerp(this.lerpVec, 0.32);
          t.cardPivot.rotation.set(0.1, 0, Math.sin(this.clockElapsed * 8) * 0.06);
          this.dragBeam.visible = true;
          this.dragBeam.position.set(t.group.position.x, 0.72, t.group.position.z);
        } else {
          // Volta suavemente para o hexágono de origem se foi solta fora de uma casa válida (nunca fica fora do tabuleiro!)
          t.group.position.lerp(t.homePos, 0.28);
          const spinLeft = this.mergeSpins.get(t.uid) ?? 0;
          if (spinLeft > 0) {
            const nextSpin = Math.max(0, spinLeft - rawDt);
            if (nextSpin <= 0) this.mergeSpins.delete(t.uid);
            else this.mergeSpins.set(t.uid, nextSpin);
            const p = 1 - nextSpin / 0.95;
            t.cardPivot.position.y = 0.2 + Math.sin(p * Math.PI) * 1.15;
            t.cardPivot.rotation.set(0, p * Math.PI * 2, 0);
            if (t.rig) t.rig.headFaceMat.emissiveIntensity = 0.5 + Math.sin(p * Math.PI) * 1.4;
          } else if (this.galleryMode) {
            t.cardPivot.position.y = 0.2;
            t.cardPivot.rotation.set(0, this.galleryYaw, 0);
            this.galleryAnimTime += rawDt;
            let walking = false;
            let attackProgress = 0;
            let castGlow = 0;
            let castProgress = 0;
            if (this.galleryAnim === 'walk') {
              walking = true;
            } else if (this.galleryAnim === 'attack') {
              const cycle = 0.95;
              const prevCount = Math.floor((this.galleryAnimTime - rawDt) / cycle);
              const curCount = Math.floor(this.galleryAnimTime / cycle);
              if (curCount > prevCount) this.galleryAttackCount++;
              const local = (this.galleryAnimTime % cycle) / 0.65;
              attackProgress = local <= 1 ? local : 0;
            } else if (this.galleryAnim === 'ult') {
              const cycle = 1.4;
              const local = (this.galleryAnimTime % cycle) / 1.05;
              if (local <= 1) {
                castGlow = 1 - local * 0.85;
                castProgress = local;
              }
            }
            if (t.rig) {
              animateChibiRig(t.rig, this.clockElapsed, 0, {
                walking,
                attackProgress,
                attackCount: this.galleryAttackCount,
                castGlow,
                castProgress,
                isStar3Cast: t.stars === 3,
                hitFlash: 0,
                facingY: 0,
              });
            }
          } else {
            // Animação idle viva do bonequinho Chibi OU dos Monstros/Dragão 3D (já batendo asas na preparação!)
            t.cardPivot.position.y = this.galleryMode ? 0.2 : 0.02;
            t.cardPivot.rotation.set(0, t.currentFacing, 0);
            if (t.monsterRig) {
              animateMonsterRig(t.monsterRig, this.clockElapsed, t.homePos.x * 0.9 + t.homePos.z, {
                walking: false,
                attackProgress: 0,
                castGlow: 0,
                castProgress: 0,
                hitFlash: 0,
                stunned: false,
              });
            } else if (t.rig) {
              animateChibiRig(t.rig, this.clockElapsed, t.homePos.x * 0.9 + t.homePos.z, {
                walking: false,
                attackProgress: 0,
                castGlow: 0,
                hitFlash: 0,
                facingY: t.currentFacing,
              });
            }
          }
        }
        if (t.kiAura) t.kiAura.uniforms.uTime.value = this.clockElapsed;
        if (this.galleryMode) {
          t.barEl.style.display = 'none';
        } else {
          this.projVec.set(t.group.position.x, t.group.position.y + t.barHeight, t.group.position.z);
          const pos = this.projectToScreen(this.projVec);
          t.barEl.style.display = pos.visible ? 'flex' : 'none';
          t.barEl.classList.toggle('tft-unitbar--hover', this.hoveredUnitUid === t.uid);
          t.barEl.style.transform = `translate(-50%, -100%) translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
        }
      }
    } else if (this.battleState) {
      const flip = this.flipCombatView ? -1 : 1;
      for (const u of this.battleState.units) {
        const t = this.totems.get(u.uid);
        if (!t) continue;

        if (!u.alive) {
          const k = Math.min(1, u.deathTimer / 0.56);
          const popY = Math.sin(k * Math.PI) * 0.65;
          t.group.position.set((u.x - u.lungeDirX * k * 0.45) * flip, popY, (u.z - u.lungeDirZ * k * 0.45) * flip);
          t.cardPivot.rotation.set(-k * 2.1, k * Math.PI * 2.5, k * 0.6);
          const baseScale = t.baseScale;
          t.group.scale.setScalar(Math.max(0.01, (1 - k * k) * baseScale));
          t.group.visible = k < 0.98;
          t.barEl.style.display = 'none';
          continue;
        }

        // Garante que nenhuma unidade viva fique presa invisível ou encolhida após reutilização de totem!
        t.group.visible = true;
        t.group.scale.setScalar(t.baseScale);

        // Salto / passo
        const hopY = u.moveTo ? Math.sin(u.moveProgress * Math.PI) * u.leapHeight : 0;
        // Progresso normalizado do ataque básico (3 tempos) e da Ultimate / Super Poder ★★★
        const atkDur = Math.max(0.01, u.attackDuration || 0.34);
        const attackProgress = u.lungeTimer > 0 ? Math.min(1, 1 - u.lungeTimer / atkDur) : 0;
        const castDur = Math.max(0.01, u.castDuration || 0.72);
        const castProgress = u.castGlow > 0 ? Math.min(1, 1 - u.castGlow / castDur) : 0;

        // Lunge físico para corpo-a-corpo (explosão no golpe) ou leve recuo para Mago/Curandeiro
        let lungeAmt = 0;
        if (attackProgress > 0 && u.castGlow <= 0.02) {
          if (u.range === 1) {
            const strikeCurve = attackProgress < 0.25 ? -attackProgress * 0.5 : Math.sin(((attackProgress - 0.25) / 0.75) * Math.PI);
            lungeAmt = strikeCurve * 0.62;
          } else {
            const recoilCurve = attackProgress > 0.3 ? Math.sin(((attackProgress - 0.3) / 0.7) * Math.PI) : 0;
            lungeAmt = -recoilCurve * 0.16;
          }
        }
        const safeX = Number.isFinite(u.x) ? u.x : 0;
        const safeZ = Number.isFinite(u.z) ? u.z : 0;
        const safeHop = Number.isFinite(hopY) ? hopY : 0;
        t.group.position.set((safeX + u.lungeDirX * lungeAmt) * flip, safeHop, (safeZ + u.lungeDirZ * lungeAmt) * flip);

        // Gira suavemente o corpo inteiro para encarar o inimigo/alvo (pelo caminho angular mais curto!)
        const targetFacing = this.flipCombatView ? u.facing + Math.PI : u.facing;
        let angleDiff = ((targetFacing - t.currentFacing + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        t.currentFacing += angleDiff * Math.min(1, rawDt * 15);
        t.cardPivot.rotation.set(0, t.currentFacing, 0);

        // Anima pernas, tronco, braços, armas, ults exclusivas OU monstros/Dragão 3D voador!
        if (t.monsterRig) {
          animateMonsterRig(t.monsterRig, this.clockElapsed, u.uid.charCodeAt(u.uid.length - 1), {
            walking: Boolean(u.moveTo),
            attackProgress,
            attackCount: u.attackCount,
            castGlow: u.castGlow,
            castProgress,
            hitFlash: u.hitFlash,
            stunned: u.stunTimer > 0,
          });
        } else if (t.rig) {
          animateChibiRig(t.rig, this.clockElapsed, u.uid.charCodeAt(u.uid.length - 1), {
            walking: Boolean(u.moveTo),
            attackProgress,
            attackCount: u.attackCount,
            castGlow: u.castGlow,
            castProgress,
            isStar3Cast: Boolean(u.powerId && u.stars >= 3),
            skillAnim: u.powerId ? undefined : skillAnimOf(u.skillId),
            hitFlash: u.hitFlash,
            stunned: u.stunTimer > 0,
            hasted: u.hasteTimer > 0,
            facingY: t.currentFacing,
          });
        }

        // Status persistentes: fogo (queimadura), fumaça verde (veneno) e gotas vermelhas (sangramento) saindo do alvo
        if ((u.burnTimer > 0 || u.poisonTimer > 0) && this.hitStopLeft <= 0) {
          const acc = (this.statusFxAcc.get(u.uid) ?? 0) + rawDt * this.battleSpeed;
          if (acc >= 0.16) {
            const sx = u.x * flip;
            const sz = u.z * flip;
            if (u.burnTimer > 0) this.vfx.spawnStatusPuff(sx, sz, 'fogo');
            if (u.poisonTimer > 0) this.vfx.spawnStatusPuff(sx, sz, u.poisonBleed ? 'sangue' : 'veneno');
            this.statusFxAcc.set(u.uid, acc - 0.16);
          } else {
            this.statusFxAcc.set(u.uid, acc);
          }
        }

        // Escudo Hextech 3D (Shader Fresnel + colmeia hexagonal + flash dourado ao absorver dano)
        t.shield.mesh.visible = u.shield > 0 && !t.shieldOutline;
        t.shieldOutline?.setVisible(u.shield > 0);
        if (u.shield > 0) {
          t.shield.uniforms.uTime.value = this.clockElapsed;
          if (t.shieldOutline) {
            const so = t.shieldOutline.uniforms;
            so.uTime.value = this.clockElapsed;
            so.uAmount.value = Math.min(1, u.shield / Math.max(1, u.maxHp * 0.35));
            // Pulso de brilho quando ganha escudo, depois fade suave
            if (u.shield > t.prevShield + 0.5) so.uGlow.value = 1;
            else so.uGlow.value = Math.max(0, so.uGlow.value - rawDt * 1.3);
          }
          // Intensidade acompanha a quantidade de escudo restante (apaga conforme cai)
          t.shield.uniforms.uAmount.value = Math.min(1, u.shield / Math.max(1, u.maxHp * 0.35));
          if (u.hitFlash > 0) {
            t.shield.uniforms.uHit.value = Math.max(t.shield.uniforms.uHit.value, Math.min(1, u.hitFlash * 1.2));
          } else {
            t.shield.uniforms.uHit.value = Math.max(0, t.shield.uniforms.uHit.value - rawDt * 4.2);
          }
        }

        t.prevShield = u.shield;

        // Atualiza barra projetada
        const totalPool = Math.max(u.maxHp, u.hp + u.shield);
        t.hpFillEl.style.width = `${Math.max(0, (u.hp / totalPool) * 100).toFixed(1)}%`;
        t.shieldFillEl.style.width = `${Math.max(0, (u.shield / totalPool) * 100).toFixed(1)}%`;
        t.manaFillEl.style.width = `${Math.min(100, (u.mana / u.maxMana) * 100).toFixed(1)}%`;

        if (t.kiAura) t.kiAura.uniforms.uTime.value = this.clockElapsed;
        this.projVec.set(t.group.position.x, t.group.position.y + t.barHeight, t.group.position.z);
        const pos = this.projectToScreen(this.projVec);
        t.barEl.style.display = pos.visible ? 'flex' : 'none';
        t.barEl.classList.toggle('tft-unitbar--hover', this.hoveredUnitUid === t.uid);
        t.barEl.style.transform = `translate(-50%, -100%) translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
      }
    }

    // 3. Atualiza VFX 3D otimizados (pool de luzes + pool de partículas + cortes/cometas/raios)
    this.vfx.update(rawDt, this.battleSpeed);

    // 4. Atualiza números de dano flutuantes
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.elapsed += rawDt;
      const t = Math.min(1, pop.elapsed / pop.dur);
      pop.worldPos.y += rawDt * (pop.rise ?? 1.4);
      const pos = this.projectToScreen(pop.worldPos);
      pop.el.style.transform = `translate(-50%, -100%) translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) scale(${t < 0.18 ? 0.7 + t * 2.6 : 1.05 - t * 0.15})`;
      pop.el.style.opacity = String(t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1);
      if (t >= 1) {
        pop.el.remove();
        this.popups.splice(i, 1);
      }
    }

    // 8. Animações ambientais leves (tochas suaves, orbes de ouro 3D, partículas e tremor de câmera)
    this.ambientParticles.rotation.y = this.clockElapsed * 0.03;
    for (let i = 0; i < this.brazierSprites.length; i++) {
      const sp = this.brazierSprites[i];
      const pulse = 2.15 + Math.sin(this.clockElapsed * 5.2 + i * 1.7) * 0.28;
      sp.scale.set(pulse, pulse, 1);
      sp.material.opacity = 0.62 + Math.sin(this.clockElapsed * 6.5 + i * 2.1) * 0.16;
    }
    for (let i = 0; i < this.litGoldOrbs; i++) {
      const orb = this.goldOrbs[i];
      orb.position.y = 0.36 + Math.sin(this.clockElapsed * 3.0 + i * 0.7) * 0.06;
    }
    if (this.fxTimers.length > 0) {
      const dtFx = rawDt * this.battleSpeed;
      const due: Array<() => void> = [];
      this.fxTimers = this.fxTimers.filter((f) => {
        f.t -= dtFx;
        if (f.t <= 0) {
          due.push(f.fn);
          return false;
        }
        return true;
      });
      for (const fn of due) fn();
    }
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - rawDt);
      const amp = this.shakeTime * 0.45;
      this.camera.position.set(
        this.baseCamPos.x + (Math.random() - 0.5) * amp,
        this.baseCamPos.y + (Math.random() - 0.5) * amp,
        this.baseCamPos.z,
      );
    } else {
      this.camera.position.lerp(this.baseCamPos, 0.14);
    }
    this.camera.lookAt(this.baseCamLook);

    this.updateHexHighlights();
    this.renderer.render(this.scene, this.camera);
  };

  private computeFov(aspect: number): number {
    if (this.galleryMode) return 38;
    const baseFov = 34;
    const refAspect = 16 / 9;
    // Em monitores mais largos que 16:9, background-size: cover dá zoom vertical de (aspect / refAspect);
    // compensar o FOV vertical mantém os hexágonos 3D 100% travados dentro do pátio em qualquer resolução!
    if (aspect > refAspect) {
      const halfRad = THREE.MathUtils.degToRad(baseFov * 0.5);
      return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfRad) * (refAspect / aspect)));
    }
    return baseFov;
  }

  private handleResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.fov = this.computeFov(w / h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.cleanupPointer();
    this.resizeObserver.disconnect();
    this.clearTotems();
    this.clearVfx();
    this.vfx.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
