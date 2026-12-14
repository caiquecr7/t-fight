// Controlador da Arena 3D em Three.js para o T-Fight TFT:
// Tabuleiro hexagonal 3D iluminado, cartas-totem 3D com fotos reais, VFX 3D (Rasengan, cura, impactos, escudo),
// barras de vida/mana projetadas em 2D sem lag e Drag & Drop direto nos hexágonos.

import * as THREE from 'three';
import arenaTiUrl from '../../../assets/tft-arenas/arena-ti-montadoras.jpg';
import type { Character } from '../../../core/characters';
import { CLASSES, type ClassId } from '../../../core/classes';
import { play as playSound, type SoundName } from '../../../ui/sound';
import { animateChibiRig, createChibiRig, type ChibiRig, type SkinCustomization } from './chibi';
import {
  stepBattle,
  type PlacedPiece,
  type StarLevel,
  type TeamSide,
  type TftBattleState,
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
import { SUPER_POWERS } from '../battle/powers';
import { playBaseFx } from './baseFx';
import { playSuperFx } from './superFx';
import { combineItems, ITEMS, type ItemId } from '../battle/items';
import { attachStarOutline, createHexShieldMesh, VfxManager, type HexShieldVisual, type KiAuraVisual } from './vfx';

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
  rig: ChibiRig;
  baseRingMat: THREE.MeshBasicMaterial;
  shield: HexShieldVisual;
  kiAura: KiAuraVisual | null;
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
  onBattleEnd: (winner: TeamSide) => void;
  onBattleTick?: (elapsed: number, alive0: number, alive1: number) => void;
  onOvertime?: (tier: 1 | 2, bonusPct: number, atSec: number) => void;
  /** Passou o mouse num item (flutuante ou na barra de uma carta); null = saiu. */
  onItemHover?: (id: ItemId | null, clientX: number, clientY: number) => void;
  /** Soltou um item flutuante em (x, y) da tela: quem chama descobre a carta (campo/banco) e equipa. */
  onItemDrop?: (itemIdx: number, clientX: number, clientY: number) => void;
  /** Soltou um item flutuante em cima de outro: tenta combinar. */
  onItemCombine?: (a: number, b: number) => void;
}

/** Ícone 2D (emoji sobre degradê) de um item, em HTML puro para as barras e sprites projetados. */
function itemIconHtml(id: ItemId, size: number): string {
  const def = ITEMS[id];
  return `<span class="tft-item-ico" data-kind="${def.kind}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.58)}px;--item-cor:${def.cor}">${def.icone}</span>`;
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
  private baseCamPos = new THREE.Vector3(0, 16.5, 22.5);
  private baseCamLook = new THREE.Vector3(0, 0, 2.0);

  private resizeObserver: ResizeObserver;

  constructor(container: HTMLDivElement, overlayLayer: HTMLDivElement, callbacks: ArenaCallbacks, options: ArenaOptions = {}) {
    this.container = container;
    this.overlayLayer = overlayLayer;
    this.overlayLayer.dataset.mode = 'prep';
    this.callbacks = callbacks;
    this.galleryMode = Boolean(options.gallery);
    if (!this.galleryMode) this.initNeonFx();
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
    const scale = stars === 3 ? 1.28 : stars === 2 ? 1.18 : stars === 1 ? 1.08 : 0.98;
    group.scale.setScalar(scale);

    const teamColor = team === 0 ? 0x38bdf8 : 0xff3b5c;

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

    // Bonequinho 3D Chibi articulado pisando direto no chão na Arena (ou sobre o pedestal em /skins)
    const rig = createChibiRig(uid, char, team, this.skinOverrides[char.id]);
    const cardPivot = rig.root;
    cardPivot.position.y = this.galleryMode ? 0.2 : 0.02;
    group.add(cardPivot);

    // Hitbox cilíndrica invisível cobrindo dos pés até o topo da cabeça/chapéu (pega clique em qualquer parte do boneco!)
    const hitbox = new THREE.Mesh(TOTEM_HITBOX_GEO, TOTEM_HITBOX_MAT);
    hitbox.position.y = this.galleryMode ? 1.28 : 1.12;
    hitbox.userData = { unitUid: uid };
    group.add(hitbox);

    // Domo de Escudo Hextech com Shader GLSL (Fresnel + colmeia hexagonal + flash dourado ao tomar dano)
    const shield = createHexShieldMesh();
    group.add(shield.mesh);

    // Contorno luminoso fluido na silhueta (★ prata fino | ★★ azul Instinto Superior | ★★★ arco-íris prismático!)
    const kiAura = stars >= 1 ? attachStarOutline(rig.root, stars as 1 | 2 | 3) : null;

    this.scene.add(group);

    // Barra DOM projetada (Ícone colorido da Classe + Estrelas + Nome + HP + Escudo + Mana)
    const barEl = document.createElement('div');
    barEl.className = `tft-unitbar tft-unitbar--${team === 0 ? 'ally' : 'enemy'}`;
    const starsHtml = stars > 0 ? `<span class="tft-unitbar__stars" data-stars="${stars}">${'★'.repeat(stars)}</span>` : '';
    barEl.innerHTML = `
      <div class="tft-unitbar__top">
        <span class="tft-unitbar__cls" data-classe="${char.classe}" title="${CLASSES[char.classe].nome}">${CLASS_SVG[char.classe]}</span>
        ${starsHtml}
        <span class="tft-unitbar__name">${char.nome}</span>
      </div>
      <div class="tft-unitbar__hp">
        <div class="tft-unitbar__hp-fill"></div>
        <div class="tft-unitbar__shield-fill"></div>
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
      baseRingMat,
      shield,
      kiAura,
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

  // ---------- Itens flutuantes (sprites 2D projetados na faixa neon à esquerda da arena) ----------
  private floatEls: HTMLDivElement[] = [];
  private floatItems: ItemId[] = [];
  private floatKey = '';
  private floatEnabled = false;
  private floatDrag: { idx: number; ghost: HTMLDivElement } | null = null;
  private floatSafeTick = 0;
  /** Posição livre de cada item dentro da faixa neon, em coordenadas (u, v) de 0 a 1 (u = largura, v = comprimento). */
  private floatPos: Array<{ u: number; v: number }> = [];
  /** Memória das posições por id de item (sobrevive a equipar/combinar e a recarregar a página). */
  private floatMemory: Array<{ id: ItemId; u: number; v: number }> = (() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem('tft-item-pos-4') ?? '[]');
      return Array.isArray(raw) ? raw.filter((r) => r && ITEMS[r.id as ItemId] && Number.isFinite(r.u) && Number.isFinite(r.v)) : [];
    } catch {
      return [];
    }
  })();

  /**
   * Cantos do painel de vidro ciano à direita do campo (abaixo dos Confrontos), em fração da ARTE de fundo (1344x756):
   * topo-esq, topo-dir, base-esq, base-dir. Como o fundo usa `cover`, a conversão para pixels acompanha o zoom/corte da tela.
   */
  private static readonly STRIP = {
    tl: [0.767, 0.3826],
    tr: [0.8656, 0.3782],
    bl: [0.7887, 0.465],
    br: [0.874, 0.4615],
  } as const;

  /** Contorno exato da área dos itens (desenhado pela pessoa sobre o vidro), com o degrau no topo; mesma ancoragem na arte. */
  private static readonly ZONE_POLY: ReadonlyArray<readonly [number, number]> = [
    [0.767, 0.3826],
    [0.8099, 0.3764],
    [0.8148, 0.3869],
    [0.8409, 0.3904],
    [0.8459, 0.379],
    [0.8656, 0.3782],
    [0.874, 0.4615],
    [0.7887, 0.465],
  ];

  /** Fração da arte de fundo → pixels do contêiner (mesma conta do `background-size: cover` centralizado). */
  private imgToPx(fx: number, fy: number): { x: number; y: number } {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const s = Math.max(w / 1344, h / 756);
    return { x: (w - 1344 * s) / 2 + fx * 1344 * s, y: (h - 756 * s) / 2 + fy * 756 * s };
  }

  /** (u, v) da faixa → pixels do contêiner (interpolação bilinear entre os 4 cantos). */
  private stripToPx(u: number, v: number): { x: number; y: number } {
    const S = Arena3D.STRIP;
    const lx = (1 - u) * S.tl[0] + u * S.tr[0];
    const ly = (1 - u) * S.tl[1] + u * S.tr[1];
    const rx = (1 - u) * S.bl[0] + u * S.br[0];
    const ry = (1 - u) * S.bl[1] + u * S.br[1];
    return this.imgToPx(lx * (1 - v) + rx * v, ly * (1 - v) + ry * v);
  }

  /** Pixels da tela → (u, v) da faixa (Newton), ou null se o ponto estiver fora da faixa. */
  private pxToStrip(clientX: number, clientY: number): { u: number; v: number } | null {
    const rect = this.container.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let u = 0.5;
    let v = 0.5;
    for (let k = 0; k < 12; k++) {
      const p = this.stripToPx(u, v);
      const du = this.stripToPx(u + 0.01, v);
      const dv = this.stripToPx(u, v + 0.01);
      const a = (du.x - p.x) / 0.01;
      const b = (dv.x - p.x) / 0.01;
      const c = (du.y - p.y) / 0.01;
      const d = (dv.y - p.y) / 0.01;
      const det = a * d - b * c;
      if (Math.abs(det) < 1e-6) return null;
      const ex = px - p.x;
      const ey = py - p.y;
      u += (ex * d - ey * b) / det;
      v += (a * ey - c * ex) / det;
    }
    if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) return null;
    return { u: Math.min(0.92, Math.max(0.08, u)), v: Math.min(0.8, Math.max(0.26, v)) };
  }

  /** Retângulos (tela) dos HUDs que podem cobrir a área dos itens: Confrontos, barra do topo e banco/loja. */
  private hudRects(): DOMRect[] {
    return Array.from(document.querySelectorAll('.tft-standings, .tft-topbar, .tft-bottom-hud'))
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
  }

  /** O ponto (u, v) da faixa fica escondido atrás de algum HUD (ou fora da tela)? Usa folga para o sprite inteiro. */
  private spotCovered(u: number, v: number, rects: ReadonlyArray<DOMRect>, margin = 20): boolean {
    const c = this.container.getBoundingClientRect();
    const p = this.stripToPx(u, v);
    const x = c.left + p.x;
    const y = c.top + p.y;
    if (x < c.left + margin || x > c.right - margin || y < c.top + margin || y > c.bottom - margin) return true;
    return rects.some((r) => x > r.left - margin && x < r.right + margin && y > r.top - margin && y < r.bottom + margin);
  }

  /** Ponto livre de HUD mais próximo de (u, v); null se a área inteira estiver coberta. */
  private nearestSafeSpot(u: number, v: number, rects: ReadonlyArray<DOMRect>): { u: number; v: number } | null {
    let best: { u: number; v: number } | null = null;
    let bestD = Infinity;
    for (let cu = 0.08; cu <= 0.921; cu += 0.06) {
      for (let cv = 0.28; cv <= 0.801; cv += 0.26) {
        if (this.spotCovered(cu, cv, rects)) continue;
        const d = Math.hypot((cu - u) * 190, (cv - v) * 85);
        if (d < bestD) {
          bestD = d;
          best = { u: cu, v: cv };
        }
      }
    }
    return best;
  }

  /** Acha um lugar livre (sem sobrepor outros itens e fora de qualquer HUD) para um item novo. */
  private freeStripSpot(taken: ReadonlyArray<{ u: number; v: number }>): { u: number; v: number } {
    let best = { u: 0.5, v: 0.5 };
    let bestDist = -1;
    const rects = this.hudRects();
    for (let k = 0; k < 40; k++) {
      const cand = { u: 0.12 + ((k * 0.137) % 0.76), v: 0.3 + ((k * 0.37) % 0.48) };
      if (this.spotCovered(cand.u, cand.v, rects)) continue;
      let minD = Infinity;
      // Distância aproximada em pixels (área dos itens ≈ 190px de largura x 64px de altura), independente do tamanho atual da tela
      for (const t of taken) minD = Math.min(minD, Math.hypot((cand.u - t.u) * 190, (cand.v - t.v) * 85));
      if (minD >= 36) return cand;
      if (minD > bestDist) {
        bestDist = minD;
        best = cand;
      }
    }
    return best;
  }

  private saveFloatMemory() {
    this.floatMemory = this.floatItems.map((id, i) => ({ id, u: this.floatPos[i].u, v: this.floatPos[i].v }));
    try {
      window.localStorage.setItem('tft-item-pos-4', JSON.stringify(this.floatMemory));
    } catch {
      /* sem armazenamento: segue só em memória */
    }
  }

  private neonFxEl: HTMLDivElement | null = null;
  private neonZoneEl: SVGSVGElement | null = null;
  private neonZonePoly: SVGPolygonElement | null = null;
  private neonHaloPoly: SVGPolygonElement | null = null;
  private neonSparks: Array<{ el: HTMLSpanElement; u: number; v: number }> = [];

  /** Highlight pulsante da área dos itens + faíscas azuis subindo do chão de vidro (discreto, só CSS/SVG). */
  private initNeonFx() {
    const fx = document.createElement('div');
    fx.className = 'tft-neon-fx';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'tft-neon-zone');
    const halo = document.createElementNS(ns, 'polygon');
    halo.setAttribute('class', 'tft-neon-halo');
    svg.appendChild(halo);
    const poly = document.createElementNS(ns, 'polygon');
    svg.appendChild(poly);
    this.neonHaloPoly = halo;
    fx.appendChild(svg);
    for (let i = 0; i < 28; i++) {
      const s = document.createElement('span');
      s.className = 'tft-neon-spark';
      s.style.setProperty('--rise', `${50 + Math.random() * 70}px`);
      s.style.animationDuration = `${3.2 + Math.random() * 2.6}s`;
      s.style.animationDelay = `${-Math.random() * 5}s`;
      fx.appendChild(s);
      this.neonSparks.push({ el: s, u: 0.1 + Math.random() * 0.8, v: 0.3 + Math.random() * 0.65 });
    }
    this.overlayLayer.insertBefore(fx, this.overlayLayer.firstChild);
    this.neonFxEl = fx;
    this.neonZoneEl = svg;
    this.neonZonePoly = poly;
    this.layoutNeonFx();
  }

  /** Recalcula (em pixels) o contorno do highlight e a posição das faíscas; chamado ao redimensionar. */
  private layoutNeonFx() {
    if (!this.neonZonePoly || this.container.clientWidth === 0) return;
    const base = Arena3D.ZONE_POLY.map(([fx, fy]) => this.imgToPx(fx, fy));
    const cx = base.reduce((s, p) => s + p.x, 0) / base.length;
    const cy = base.reduce((s, p) => s + p.y, 0) / base.length;
    const grow = (sx: number, sy: number) => base.map((p) => ({ x: cx + (p.x - cx) * sx, y: cy + (p.y - cy) * sy }));
    const pts = grow(1.03, 1.06);
    // Publica o topo real da área dos itens: a lista de Confrontos usa isso para nunca chegar até ela (ver `.tft-standings`)
    const cTop = this.container.getBoundingClientRect().top;
    const hTop = Math.min(...pts.map((p) => p.y)) + cTop - 14;
    document.documentElement.style.setProperty('--tft-items-top', `${Math.round(hTop)}px`);
    this.neonZonePoly.setAttribute('points', pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
    if (this.neonHaloPoly) {
      // Halo mais largo e alto que a área, desfocado por CSS: dá o "campo brilhando" em volta da faixa
      const hp = grow(1.14, 1.7);
      this.neonHaloPoly.setAttribute('points', hp.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
    }
    for (const s of this.neonSparks) {
      const p = this.stripToPx(s.u, s.v);
      s.el.style.left = `${p.x.toFixed(1)}px`;
      s.el.style.top = `${p.y.toFixed(1)}px`;
    }
  }

  /** Define os itens do inventário que flutuam na lateral esquerda; arrastar solta em carta (equipa) ou em outro item (combina). */
  public setFloatingItems(items: ReadonlyArray<ItemId>, enabled: boolean) {
    const key = `${items.join(',')}|${enabled ? 1 : 0}`;
    if (key === this.floatKey) return;
    this.floatKey = key;
    this.floatItems = items.slice();
    this.floatEnabled = enabled;
    // Mantém a posição de cada item (casando por id); novos entram num lugar livre sem sobrepor
    const pool = this.floatMemory.map((m) => ({ ...m, used: false }));
    const placed: Array<{ u: number; v: number }> = [];
    this.floatPos = items.map((id) => {
      const hit = pool.find((m) => !m.used && m.id === id);
      if (hit) {
        hit.used = true;
        placed.push({ u: hit.u, v: hit.v });
        return { u: hit.u, v: hit.v };
      }
      return { u: -1, v: -1 };
    });
    this.floatPos = this.floatPos.map((p) => {
      if (p.u >= 0) return p;
      const spot = this.freeStripSpot(placed);
      placed.push(spot);
      return spot;
    });
    this.saveFloatMemory();
    for (const el of this.floatEls) el.remove();
    this.floatEls = items.map((id, idx) => {
      const el = document.createElement('div');
      el.className = 'tft-float-item';
      el.dataset.itemIdx = String(idx);
      el.dataset.kind = ITEMS[id].kind;
      if (!enabled) el.dataset.locked = '1';
      el.innerHTML = itemIconHtml(id, 32);
      el.addEventListener('mouseenter', (e) => {
        if (!this.floatDrag) this.callbacks.onItemHover?.(id, e.clientX, e.clientY);
      });
      el.addEventListener('mouseleave', () => this.callbacks.onItemHover?.(null, 0, 0));
      el.addEventListener('pointerdown', (e) => this.startItemDrag(idx, e));
      this.overlayLayer.appendChild(el);
      return el;
    });
  }

  private startItemDrag(idx: number, e: PointerEvent) {
    if (!this.floatEnabled || e.button !== 0 || this.floatDrag) return;
    e.preventDefault();
    this.callbacks.onItemHover?.(null, 0, 0);
    const id = this.floatItems[idx];
    const ghost = document.createElement('div');
    ghost.className = 'tft-item-ghost';
    ghost.innerHTML = itemIconHtml(id, 46);
    ghost.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
    document.body.appendChild(ghost);
    this.floatDrag = { idx, ghost };
    this.externalHighlight = true;
    this.neonZoneEl?.setAttribute('data-drag', '1');
    this.floatEls.forEach((el, i) => {
      el.dataset.dragging = i === idx ? '1' : '';
      el.dataset.combina = i !== idx && combineItems(id, this.floatItems[i]) ? '1' : '';
    });

    const onMove = (ev: PointerEvent) => {
      ghost.style.transform = `translate3d(${ev.clientX}px, ${ev.clientY}px, 0) translate(-50%, -50%)`;
      this.setHoveredClientPoint(ev.clientX, ev.clientY);
    };
    const finish = (ev: PointerEvent | null) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      ghost.remove();
      this.floatDrag = null;
      this.externalHighlight = false;
      this.neonZoneEl?.removeAttribute('data-drag');
      this.setHoveredClientPoint(null, null);
      this.floatEls.forEach((el) => {
        el.dataset.dragging = '';
        el.dataset.combina = '';
      });
      if (!ev) return;
      // 0) soltou dentro da faixa neon: o item fica exatamente onde foi solto (posição livre)
      const overItem = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>('.tft-float-item');
      let strip = overItem ? null : this.pxToStrip(ev.clientX, ev.clientY);
      if (strip) {
        // Se o ponto estiver atrás de algum HUD, empurra para o lugar seguro mais próximo (ou mantém onde estava)
        const rects = this.hudRects();
        if (this.spotCovered(strip.u, strip.v, rects)) strip = this.nearestSafeSpot(strip.u, strip.v, rects);
        if (strip) {
          this.floatPos[idx] = strip;
          this.saveFloatMemory();
        }
        return;
      }
      // 1) soltou em cima de outro item flutuante: combina
      const other = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>('.tft-float-item');
      if (other) {
        const o = Number(other.dataset.itemIdx);
        if (Number.isInteger(o) && o !== idx) this.callbacks.onItemCombine?.(idx, o);
        return;
      }
      // 2) soltou numa carta (campo ou banco): equipa
      this.callbacks.onItemDrop?.(idx, ev.clientX, ev.clientY);
    };
    const onUp = (ev: PointerEvent) => finish(ev);
    const onCancel = () => finish(null);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  /** Posiciona os sprites ao longo da faixa neon (diagonal à esquerda do campo) com leve sobe-e-desce. */
  private updateFloatingItems() {
    const n = this.floatEls.length;
    if (n === 0) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    void w;
    void h;
    // A cada ~0,5s confere se algum HUD (Confrontos com 12 jogadores, tela menor…) passou a cobrir um item e o reposiciona
    if (++this.floatSafeTick % 30 === 0 && !this.floatDrag) {
      const rects = this.hudRects();
      let moved = false;
      for (let i = 0; i < n; i++) {
        const pos = this.floatPos[i];
        if (pos && this.spotCovered(pos.u, pos.v, rects)) {
          const safe = this.nearestSafeSpot(pos.u, pos.v, rects);
          if (safe) {
            this.floatPos[i] = safe;
            moved = true;
          }
        }
      }
      if (moved) this.saveFloatMemory();
    }
    for (let i = 0; i < n; i++) {
      const pos = this.floatPos[i];
      if (!pos) continue;
      const bob = Math.sin(this.clockElapsed * 2.2 + i * 0.9) * 4;
      const p = this.stripToPx(pos.u, pos.v);
      const x = p.x;
      const y = p.y + bob;
      this.floatEls[i].style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  private disposeTotem(t: TotemVisual) {
    this.scene.remove(t.group);
    t.baseRingMat.dispose();
    t.rig.headFaceMat.dispose();
    t.rig.headRimMat.dispose();
    for (const mat of t.rig.disposableMaterials) mat.dispose();
    t.shield.mat.dispose();
    t.kiAura?.dispose();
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
        const baseScale = p.stars === 3 ? 1.28 : p.stars === 2 ? 1.18 : p.stars === 1 ? 1.08 : 0.98;
        existing.group.scale.setScalar(baseScale);
        existing.shield.mesh.visible = false;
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
        const baseScale = u.stars === 3 ? 1.28 : u.stars === 2 ? 1.18 : u.stars === 1 ? 1.08 : 0.98;
        existing.group.scale.setScalar(baseScale);
        existing.group.position.set(vx(u.x), 0, vz(u.z));
        existing.currentFacing = vf(u.facing);
        existing.shield.mesh.visible = u.shield > 0;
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

    this.mergeSpins.set(uid, 0.95);
    this.shakeTime = Math.max(this.shakeTime, newStars === 3 ? 0.36 : 0.24);
    this.vfx.spawnEvolutionBurst(x, z, color, newStars === 3);
  }

  /** Detecta qual boneco está sob o cursor (usando hitbox cilíndrica do corpo inteiro + fallback pelo hexágono em prep). */
  private pickTotem(
    ndc: THREE.Vector2,
    opts?: { excludeUid?: string; alliesOnly?: boolean; allowHexFallback?: boolean },
  ): TotemVisual | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hitboxes: THREE.Object3D[] = [];
    for (const t of this.totems.values()) {
      if (!t.group.visible) continue;
      if (opts?.excludeUid && t.uid === opts.excludeUid) continue;
      if (opts?.alliesOnly && t.team !== 0) continue;
      hitboxes.push(t.hitbox);
    }
    const hits = this.raycaster.intersectObjects(hitboxes, false);
    if (hits.length > 0) {
      const uid = hits[0].object.userData.unitUid as string | undefined;
      if (uid) {
        const found = this.totems.get(uid);
        if (found) return found;
      }
    }
    // Fallback em prep: se clicou na borda/base do hex onde o boneco está parado, seleciona ele também!
    if (opts?.allowHexFallback && this.mode === 'prep') {
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
        const hex = worldToHex(hit.x, hit.z);
        if (hex) {
          for (const t of this.totems.values()) {
            if (!t.group.visible || !t.homeHex) continue;
            if (opts?.excludeUid && t.uid === opts.excludeUid) continue;
            if (opts?.alliesOnly && t.team !== 0) continue;
            if (sameHex(t.homeHex, hex)) return t;
          }
        }
      }
    }
    return null;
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
        if (this.callbacks.onHoverUnit) {
          if (hoveredTotem) {
            this.hoveredUnitUid = hoveredTotem.uid;
            this.callbacks.onHoverUnit({
              char: hoveredTotem.char,
              stars: hoveredTotem.stars,
              team: hoveredTotem.team,
              uid: hoveredTotem.uid,
              x: e.clientX,
              y: e.clientY,
            });
          } else if (this.hoveredUnitUid !== null) {
            this.hoveredUnitUid = null;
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
    this.popups.push({
      el,
      worldPos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.5, style === 'crit' ? 2.45 : 2.3, z),
      elapsed: 0,
      dur: style === 'crit' ? 1.0 : 0.72,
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
          if (cls === 'assassino' && (ev.crit || ev.heavy)) {
            // Corte seco em X sem raio (raio fica exclusivo do Mago!)
            this.vfx.spawnSlash(tx, tz, 0xc084fc, true);
            this.vfx.spawnSlash(tx, tz, 0xff2d55, false);
            this.vfx.spawnSparks(tx, 1.0, tz, 0xf43f5e, 14, 5.2);
            this.shakeTime = Math.max(this.shakeTime, 0.22);
            playSound(critSfx.assassino);
          } else if (cls === 'assassino') {
            this.vfx.spawnSlash(tx, tz, 0xc084fc, false);
            playSound('lance');
          } else if (ev.crit || ev.heavy) {
            this.vfx.spawnSlash(tx, tz, cls === 'tanque' ? 0x38bdf8 : 0xffd43b, true);
            this.vfx.spawnSparks(tx, 1.0, tz, 0xff4d4d, 12, 4.6);
            this.shakeTime = Math.max(this.shakeTime, 0.22);
            playSound(critSfx[cls]);
          } else {
            this.vfx.spawnSlash(tx, tz, 0xff8c42, false);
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
        this.vfx.spawnArcaneComet(ev.fromX * flip, ev.fromZ * flip, ev.toX * flip, ev.toZ * flip, ev.color, {
          big: false,
          crit: ev.isCrit,
        });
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
        this.vfx.spawnLightningStrike(ev.x * flip, ev.z * flip, ev.color);
        this.shakeTime = Math.max(this.shakeTime, 0.2);
        playSound('magia-critico-impacto');
        break;
      }
      case 'heal-beam': {
        this.vfx.spawnHeal(ev.fromX * flip, ev.fromZ * flip, ev.toX * flip, ev.toZ * flip);
        playSound('cura');
        break;
      }
      case 'shield-pop':
        this.vfx.spawnRuneRing(ev.x * flip, ev.z * flip, 0x38e8ff, 1.55, 0.55);
        this.vfx.spawnSparks(ev.x * flip, 0.9, ev.z * flip, 0x7dd3fc, 10, 3.6);
        this.vfx.spawnFlashLight(ev.x * flip, 1.2, ev.z * flip, 0x38e8ff, 3.8, 7.0, 0.3);
        playSound('carta-rara');
        break;
      case 'shockwave':
        this.vfx.spawnRuneRing(ev.x * flip, ev.z * flip, ev.color, ev.radius, 0.5);
        break;
      case 'leap':
        this.vfx.spawnRuneRing(ev.fromX * flip, ev.fromZ * flip, 0xc084fc, 1.35, 0.42);
        this.vfx.spawnSparks(ev.fromX * flip, 0.65, ev.fromZ * flip, 0xc084fc, 10, 3.6);
        break;
      case 'dmg-number':
        this.spawnPopup(ev.x * flip, ev.z * flip, ev.value, ev.style);
        break;
      case 'status-tag': {
        const sx = ev.x * flip;
        const sz = ev.z * flip;
        if (ev.text.startsWith('★★★')) {
          this.vfx.spawnRuneRing(sx, sz, 0xffd43b, 2.35, 0.72);
          this.vfx.spawnSparks(sx, 1.0, sz, 0xffd43b, 16, 4.8);
          this.vfx.spawnFlashLight(sx, 1.5, sz, 0xffd43b, 5.2, 8.5, 0.38);
          this.shakeTime = Math.max(this.shakeTime, 0.18);
        }
        const el = document.createElement('div');
        el.className = 'tft-dmg tft-dmg--status';
        el.style.color = ev.color;
        el.textContent = ev.text;
        this.overlayLayer.appendChild(el);
        this.popups.push({
          el,
          worldPos: new THREE.Vector3(sx, 2.75, sz),
          elapsed: 0,
          dur: 1.05,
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
          { skillId: ev.skillId, x: ev.x, z: ev.z, tx: ev.tx, tz: ev.tz, pts: ev.pts },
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
              el.style.setProperty('--tft-super-strength', String(Math.min(1, strength)));
              this.overlayLayer.appendChild(el);
              window.setTimeout(() => el.remove(), 700);
            },
            banner: (powerId, c) => {
              this.overlayLayer.querySelectorAll('.tft-super-banner').forEach((n) => n.remove());
              const def = SUPER_POWERS[powerId];
              const el = document.createElement('div');
              el.className = 'tft-super-banner';
              el.dataset.classe = def.classe;
              el.style.setProperty('--tft-super-color', css(c));
              el.innerHTML =
                `<span class="tft-super-banner__stars">★★★</span>` +
                `<span class="tft-super-banner__icon">${def.icon}</span>` +
                `<span class="tft-super-banner__name">${def.nome}</span>` +
                `<span class="tft-super-banner__tag">${def.tag}</span>`;
              this.overlayLayer.appendChild(el);
              window.setTimeout(() => el.remove(), 1500);
            },
            after: (delay, fn) => {
              this.fxTimers.push({ t: delay, fn });
            },
            sound: (name) => playSound(name),
          },
          { powerId: ev.powerId, x: ev.x, z: ev.z, tx: ev.tx, tz: ev.tz },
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
    const showDropZones = this.mode === 'prep' && (Boolean(this.draggingUid && this.isDraggingMoved) || this.externalHighlight);
    for (const { mesh, ring, coord, baseColor } of this.hexMeshes.values()) {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const rMat = ring.material as THREE.MeshBasicMaterial;
      const isMine = isPlayerHex(coord);
      const isHovered = this.hoveredHex && sameHex(this.hoveredHex, coord);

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
      } else if (this.mode === 'prep' && isHovered && isMine) {
        mat.color.setHex(pal.playerRing);
        mat.opacity = 0.22;
        rMat.color.setHex(0xfff3a1);
        rMat.opacity = 0.85;
      } else if (this.mode === 'combat') {
        // Durante o combate, hexágonos ficam super sutis igual TFT Mobile para o cenário brilhar!
        mat.color.setHex(baseColor);
        mat.opacity = 0.03;
        rMat.color.setHex(isMine ? pal.playerRing : pal.enemyRing);
        rMat.opacity = 0.16;
      } else {
        mat.color.setHex(baseColor);
        mat.opacity = isMine ? 0.12 : 0.05;
        rMat.color.setHex(isMine ? pal.playerRing : pal.enemyRing);
        rMat.opacity = isMine ? 0.45 : 0.22;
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
    this.updateFloatingItems();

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
        this.callbacks.onBattleEnd(reportedWinner);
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
            t.rig.headFaceMat.emissiveIntensity = 0.5 + Math.sin(p * Math.PI) * 1.4;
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
          } else {
            // Animação idle viva do bonequinho Chibi (corpo encarando o lado inimigo + foto do meme pra câmera!)
            t.cardPivot.position.y = this.galleryMode ? 0.2 : 0.02;
            t.cardPivot.rotation.set(0, t.currentFacing, 0);
            animateChibiRig(t.rig, this.clockElapsed, t.homePos.x * 0.9 + t.homePos.z, {
              walking: false,
              attackProgress: 0,
              castGlow: 0,
              hitFlash: 0,
              facingY: t.currentFacing,
            });
          }
        }
        if (t.kiAura) t.kiAura.uniforms.uTime.value = this.clockElapsed;
        if (this.galleryMode) {
          t.barEl.style.display = 'none';
        } else {
          this.projVec.set(t.group.position.x, t.group.position.y + 2.38, t.group.position.z);
          const pos = this.projectToScreen(this.projVec);
          t.barEl.style.display = pos.visible ? 'flex' : 'none';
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
          const baseScale = u.stars === 3 ? 1.28 : u.stars === 2 ? 1.18 : u.stars === 1 ? 1.08 : 0.98;
          t.group.scale.setScalar(Math.max(0.01, (1 - k * k) * baseScale));
          t.group.visible = k < 0.98;
          t.barEl.style.display = 'none';
          continue;
        }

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
        t.group.position.set((u.x + u.lungeDirX * lungeAmt) * flip, hopY, (u.z + u.lungeDirZ * lungeAmt) * flip);

        // Gira suavemente o corpo inteiro para encarar o inimigo/alvo (pelo caminho angular mais curto!)
        const targetFacing = this.flipCombatView ? u.facing + Math.PI : u.facing;
        let angleDiff = ((targetFacing - t.currentFacing + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        t.currentFacing += angleDiff * Math.min(1, rawDt * 15);
        t.cardPivot.rotation.set(0, t.currentFacing, 0);

        // Anima pernas, tronco, braços, armas, ults exclusivas por classe e reações de impacto!
        animateChibiRig(t.rig, this.clockElapsed, u.uid.charCodeAt(u.uid.length - 1), {
          walking: Boolean(u.moveTo),
          attackProgress,
          attackCount: u.attackCount,
          castGlow: u.castGlow,
          castProgress,
          isStar3Cast: Boolean(u.powerId && u.stars >= 3),
          hitFlash: u.hitFlash,
          stunned: u.stunTimer > 0,
          hasted: u.hasteTimer > 0,
          facingY: t.currentFacing,
        });

        // Escudo Hextech 3D (Shader Fresnel + colmeia hexagonal + flash dourado ao absorver dano)
        t.shield.mesh.visible = u.shield > 0;
        if (u.shield > 0) {
          t.shield.uniforms.uTime.value = this.clockElapsed;
          if (u.hitFlash > 0) {
            t.shield.uniforms.uHit.value = Math.max(t.shield.uniforms.uHit.value, u.hitFlash * 2.2);
          } else {
            t.shield.uniforms.uHit.value = Math.max(0, t.shield.uniforms.uHit.value - rawDt * 4.2);
          }
        }

        // Atualiza barra projetada
        const totalPool = Math.max(u.maxHp, u.hp + u.shield);
        t.hpFillEl.style.width = `${Math.max(0, (u.hp / totalPool) * 100).toFixed(1)}%`;
        t.shieldFillEl.style.width = `${Math.max(0, (u.shield / totalPool) * 100).toFixed(1)}%`;
        t.manaFillEl.style.width = `${Math.min(100, (u.mana / u.maxMana) * 100).toFixed(1)}%`;

        if (t.kiAura) t.kiAura.uniforms.uTime.value = this.clockElapsed;
        this.projVec.set(t.group.position.x, t.group.position.y + 2.38, t.group.position.z);
        const pos = this.projectToScreen(this.projVec);
        t.barEl.style.display = pos.visible ? 'flex' : 'none';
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
      pop.worldPos.y += rawDt * 1.4;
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
    this.layoutNeonFx();
  }

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.cleanupPointer();
    this.resizeObserver.disconnect();
    this.clearTotems();
    this.clearVfx();
    for (const el of this.floatEls) el.remove();
    this.floatEls = [];
    this.neonFxEl?.remove();
    document.documentElement.style.removeProperty('--tft-items-top');
    this.vfx.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
