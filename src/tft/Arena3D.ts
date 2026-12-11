// Controlador da Arena 3D em Three.js para o T-Fight TFT:
// Tabuleiro hexagonal 3D iluminado, cartas-totem 3D com fotos reais, VFX 3D (Rasengan, cura, impactos, escudo),
// barras de vida/mana projetadas em 2D sem lag e Drag & Drop direto nos hexágonos.

import * as THREE from 'three';
import florestaUrl from '../assets/tft-arenas/floresta.jpg';
import type { Character } from '../engine/characters';
import { CLASSES, tierOf, type ClassId, type Tier } from '../engine/classes';
import { initials } from '../ui/field';
import { imageFor } from '../ui/images';
import { play as playSound } from '../ui/sound';
import {
  stepBattle,
  type PlacedPiece,
  type StarLevel,
  type TeamSide,
  type TftBattleState,
  type VfxEvent,
} from './engine';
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
} from './hex';
import { createHexShieldMesh, VfxManager, type HexShieldVisual } from './vfx';

const CLASS_HEX_COLOR: Record<ClassId, string> = {
  tanque: '#38bdf8',
  guerreiro: '#ff6b4a',
  assassino: '#c084fc',
  mago: '#38f2ff',
  curandeiro: '#4ade80',
};

const TIER_FRAME_CSS: Record<Tier, string> = {
  tirica: '#94a3b8',
  comum: '#f59e0b',
  raro: '#fb923c',
  lendario: '#ffd43b',
};

interface TotemVisual {
  uid: string;
  team: TeamSide;
  char: Character;
  stars: StarLevel;
  homePos: THREE.Vector3;
  group: THREE.Group;
  cardPivot: THREE.Group;
  cardMat: THREE.MeshStandardMaterial;
  frameMat: THREE.MeshStandardMaterial;
  baseRingMat: THREE.MeshBasicMaterial;
  shield: HexShieldVisual;
  haloMesh?: THREE.Mesh;
  /** Elemento DOM projetado (HP + Mana + Estrelas) */
  barEl: HTMLDivElement;
  hpFillEl: HTMLDivElement;
  shieldFillEl: HTMLDivElement;
  manaFillEl: HTMLDivElement;
}

interface FloatingPopup {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  elapsed: number;
  dur: number;
}

// Geometrias e materiais estáticos compartilhados entre todos os totens (ZERO vazamento de VRAM!)
const TOTEM_SHADOW_GEO = (() => {
  const g = new THREE.PlaneGeometry(1.85, 1.85);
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
const TOTEM_HALO_GEO = (() => {
  const g = new THREE.RingGeometry(0.76, 0.92, 6);
  g.rotateX(-Math.PI / 2);
  return g;
})();
const TOTEM_HALO_MAT = new THREE.MeshBasicMaterial({
  color: 0xffd43b,
  transparent: true,
  opacity: 0.65,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const TOTEM_CARD_GEO = new THREE.BoxGeometry(1.42, 1.74, 0.13);
let sharedContactShadowMat: THREE.MeshBasicMaterial | null = null;

const ARENA_PALETTE = {
  bg: 0x0b161b,
  imageUrl: florestaUrl,
  playerRing: 0x38e8d4,
  enemyRing: 0xf4a261,
  playerFill: 0x0ac8b9,
  enemyFill: 0xe76f51,
  divider: 0xf0d68a,
  brazierGlow: 0xffb74d,
  particle: 0xfff0a6,
  keyLight: 0xfff5e0,
  rimLight: 0x4fd1c5,
  warmLight: 0xffb74d,
};

const arenaTextureLoader = new THREE.TextureLoader();
let arenaTexCache: THREE.Texture | null = null;

function getArenaTexture(): THREE.Texture {
  if (arenaTexCache) return arenaTexCache;
  const tex = arenaTextureLoader.load(ARENA_PALETTE.imageUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  arenaTexCache = tex;
  return tex;
}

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
}

const CLASS_SVG: Record<ClassId, string> = {
  tanque: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M8 1.5L2.5 3.8v4.1c0 3.3 2.3 5.8 5.5 6.6 3.2-.8 5.5-3.3 5.5-6.6V3.8L8 1.5z" fill="currentColor"/></svg>',
  guerreiro: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M13.5 2.5L9.8 3.2 4.8 8.2 3.4 6.8 2 8.2l2.1 2.1-1.9 1.9 1.6 1.6 1.9-1.9L7.8 14l1.4-1.4-1.4-1.4 5-5 .7-3.7z" fill="currentColor"/></svg>',
  assassino: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M13.8 2.2L6.6 7.5 4.2 5.1 2.7 6.6l2.4 2.4-2.8 2.8 1.9 1.9 2.8-2.8 2.4 2.4 1.5-1.5-2.4-2.4 5.3-7.2z" fill="currentColor"/></svg>',
  mago: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M8 1l1.8 4.6L14.5 7l-4.7 1.4L8 13l-1.8-4.6L1.5 7l4.7-1.4L8 1z" fill="currentColor"/></svg>',
  curandeiro: '<svg viewBox="0 0 16 16" width="11" height="11"><path d="M6.2 2h3.6v4.2H14v3.6H9.8V14H6.2V9.8H2V6.2h4.2V2z" fill="currentColor"/></svg>',
};

/** Cache de texturas de carta (foto full-bleed + moldura por TIME: azul = aliado, vermelho = inimigo). */
const textureCache = new Map<string, THREE.CanvasTexture>();

function getCardTexture(char: Character, team: TeamSide): THREE.CanvasTexture {
  const cacheKey = `${char.id}:${team}`;
  const existing = textureCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 312;
  const ctx = canvas.getContext('2d')!;
  const tier = tierOf(char.ovr);
  const tierColor = TIER_FRAME_CSS[tier];
  const teamBorderColor = team === 0 ? '#38bdf8' : '#ff3b5c';
  const clsColor = CLASS_HEX_COLOR[char.classe];

  const drawCard = (img?: HTMLImageElement) => {
    ctx.fillStyle = '#0f0a1b';
    ctx.fillRect(0, 0, 256, 312);

    // Foto ocupando quase 100% da carta 3D
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(12, 12, 232, 278, 12);
    ctx.clip();
    if (img && img.naturalWidth > 0) {
      const scale = Math.max(232 / img.naturalWidth, 278 / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, 12 + (232 - w) / 2, 12 + (278 - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#251a38';
      ctx.fillRect(12, 12, 232, 278);
      ctx.fillStyle = clsColor;
      ctx.font = '900 84px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials(char.nome), 128, 150);
    }
    ctx.restore();

    // Faixa colorida da classe na base
    ctx.fillStyle = clsColor;
    ctx.fillRect(12, 290, 232, 10);

    // Moldura externa grossa na cor do TIME (Azul = seu time, Vermelho = inimigo)
    ctx.strokeStyle = teamBorderColor;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.roundRect(6, 6, 244, 300, 15);
    ctx.stroke();

    // Badge OVR no canto superior direito mantém a cor da raridade (Lendário dourado, Raro laranja...)
    ctx.fillStyle = 'rgba(10, 6, 18, 0.9)';
    ctx.beginPath();
    ctx.roundRect(184, 18, 52, 34, 8);
    ctx.fill();
    ctx.strokeStyle = tierColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = tier === 'lendario' ? '#ffe45e' : '#ffffff';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(char.ovr), 210, 36);
  };

  drawCard();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(cacheKey, tex);

  const src = imageFor(char.id);
  if (src) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      drawCard(img);
      tex.needsUpdate = true;
    };
    img.src = src;
  }

  return tex;
}

export class Arena3D {
  private container: HTMLDivElement;
  private overlayLayer: HTMLDivElement;
  private callbacks: ArenaCallbacks;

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
  private baseCamPos = new THREE.Vector3(0, 14.3, 13.2);
  private baseCamLook = new THREE.Vector3(0, 0, 2.05);

  private resizeObserver: ResizeObserver;

  constructor(container: HTMLDivElement, overlayLayer: HTMLDivElement, callbacks: ArenaCallbacks) {
    this.container = container;
    this.overlayLayer = overlayLayer;
    this.callbacks = callbacks;

    const pal = ARENA_PALETTE;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(pal.bg);
    this.scene.fog = new THREE.FogExp2(pal.bg, 0.019);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamLook);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.buildArenaStage();
    this.vfx = new VfxManager(this.scene);
    this.ambientParticles = this.buildAmbientParticles();
    this.dragBeam = this.buildDragBeam();
    this.scene.add(this.dragBeam);

    this.bindPointerEvents();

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

    // Terreno 3D ilustrado pintado à mão estilo TFT Mobile (sem "caixão" primitivo!)
    const terrainGeo = new THREE.PlaneGeometry(29.5, 16.6);
    terrainGeo.rotateX(-Math.PI / 2);
    const terrainMat = new THREE.MeshBasicMaterial({
      map: getArenaTexture(),
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.set(0, -0.02, 0.35);
    this.scene.add(terrain);

    // 4 Brilhos suaves de tocha/braseiro nos cantos (sprites leves, zero geometria dura!)
    const glowTex = getSoftGlowTexture();
    const corners: [number, number][] = [
      [-8.6, -5.2],
      [8.6, -5.2],
      [-8.6, 5.4],
      [8.6, 5.4],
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
      opacity: 0.55,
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
      const sideX = i < 4 ? -7.65 : 7.65;
      const idx = i % 4;
      const z = 0.85 + idx * 1.18;
      const baseRing = new THREE.Mesh(ringBaseGeo, ringBaseMat);
      baseRing.position.set(sideX, 0.03, z);
      this.scene.add(baseRing);

      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(sideX, 0.36, z);
      orb.visible = false;
      this.scene.add(orb);
      this.goldOrbs.push(orb);
    }

    // Linha divisória sutil entre campo aliado e inimigo
    const divGeo = new THREE.PlaneGeometry(13.2, 0.055);
    divGeo.rotateX(-Math.PI / 2);
    const divMat = new THREE.MeshBasicMaterial({ color: pal.divider, transparent: true, opacity: 0.42 });
    const div = new THREE.Mesh(divGeo, divMat);
    div.position.set(0, 0.025, 0);
    this.scene.add(div);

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

    const tier = tierOf(char.ovr);
    const teamColor = team === 0 ? 0x38bdf8 : 0xff3b5c;
    const frameColor = teamColor;

    // Sombra suave de contato no chão (geometria e material compartilhados!)
    if (!sharedContactShadowMat) {
      sharedContactShadowMat = new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      });
    }
    const shadowMesh = new THREE.Mesh(TOTEM_SHADOW_GEO, sharedContactShadowMat);
    shadowMesh.position.y = 0.025;
    group.add(shadowMesh);

    // Pedestal metálico circular compartilhado
    const base = new THREE.Mesh(TOTEM_BASE_GEO, TOTEM_BASE_MAT);
    base.position.y = 0.1;
    group.add(base);

    // Anel luminoso de time na base
    const baseRingMat = new THREE.MeshBasicMaterial({ color: teamColor });
    const baseRing = new THREE.Mesh(TOTEM_RING_GEO, baseRingMat);
    baseRing.position.y = 0.2;
    group.add(baseRing);

    // Aura dourada girando para Lendários
    let haloMesh: THREE.Mesh | undefined;
    if (tier === 'lendario') {
      haloMesh = new THREE.Mesh(TOTEM_HALO_GEO, TOTEM_HALO_MAT);
      haloMesh.position.y = 0.06;
      group.add(haloMesh);
    }

    // Pivô da carta em pé (para inclinar no ataque e tombar no K.O.)
    const cardPivot = new THREE.Group();
    cardPivot.position.y = 0.2;
    group.add(cardPivot);

    const frameMat = new THREE.MeshStandardMaterial({
      color: frameColor,
      emissive: tier === 'lendario' ? 0x92400e : 0x000000,
      emissiveIntensity: tier === 'lendario' ? 0.35 : 0,
      roughness: 0.3,
      metalness: 0.72,
    });

    const cardTex = getCardTexture(char, team);
    const cardMat = new THREE.MeshStandardMaterial({
      map: cardTex,
      emissiveMap: cardTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.48,
      roughness: 0.35,
      metalness: 0.08,
    });

    // Caixa 3D da carta compartilhada
    const cardMesh = new THREE.Mesh(TOTEM_CARD_GEO, [frameMat, frameMat, frameMat, frameMat, cardMat, frameMat]);
    cardMesh.position.y = 0.94;
    cardMesh.rotation.x = -0.36;
    cardMesh.userData = { unitUid: uid };
    cardPivot.add(cardMesh);

    // Domo de Escudo Hextech com Shader GLSL (Fresnel + colmeia hexagonal + flash dourado ao tomar dano)
    const shield = createHexShieldMesh();
    group.add(shield.mesh);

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
    `;
    this.overlayLayer.appendChild(barEl);

    return {
      uid,
      team,
      char,
      stars,
      homePos: new THREE.Vector3(),
      group,
      cardPivot,
      cardMat,
      frameMat,
      baseRingMat,
      shield,
      haloMesh,
      barEl,
      hpFillEl: barEl.querySelector('.tft-unitbar__hp-fill') as HTMLDivElement,
      shieldFillEl: barEl.querySelector('.tft-unitbar__shield-fill') as HTMLDivElement,
      manaFillEl: barEl.querySelector('.tft-unitbar__mana-fill') as HTMLDivElement,
    };
  }

  private clearTotems() {
    for (const t of this.totems.values()) {
      this.scene.remove(t.group);
      t.baseRingMat.dispose();
      t.frameMat.dispose();
      t.cardMat.dispose();
      t.shield.mat.dispose();
      t.barEl.remove();
    }
    this.totems.clear();
  }

  private clearVfx() {
    for (const pop of this.popups) pop.el.remove();
    this.popups = [];
    this.vfx.clear();
  }

  /** Sincroniza as peças no tabuleiro durante a fase de Preparação (Drag & Drop ativo). */
  public setPrepPieces(playerPieces: ReadonlyArray<PlacedPiece>, enemyPieces: ReadonlyArray<PlacedPiece>) {
    this.mode = 'prep';
    this.battleState = null;
    this.battleEndNotified = false;
    this.clearVfx();
    this.clearTotems();

    const add = (p: PlacedPiece, team: TeamSide) => {
      const t = this.createTotem(p.uid, p.char, p.stars, team);
      const w = hexToWorld(p.hex);
      t.homePos.set(w.x, 0, w.z);
      t.group.position.copy(t.homePos);
      t.hpFillEl.style.width = '100%';
      t.shieldFillEl.style.width = '0%';
      t.manaFillEl.style.width = '20%';
      this.totems.set(p.uid, t);
    };

    for (const p of playerPieces) add(p, 0);
    for (const e of enemyPieces) add(e, 1);
  }

  /** Inicia o combate em tempo real na arena 3D. */
  public startCombat(state: TftBattleState) {
    this.mode = 'combat';
    this.draggingUid = null;
    this.dragBeam.visible = false;
    this.battleState = state;
    this.battleEndNotified = false;
    this.tickAccumulator = 0;
    this.clearVfx();
    this.clearTotems();

    for (const u of state.units) {
      const t = this.createTotem(u.uid, u.char, u.stars, u.team);
      t.group.position.set(u.x, 0, u.z);
      this.totems.set(u.uid, t);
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

  /** Converte coordenadas de tela (ex.: drop vindo do banco React) para o hexágono 3D correspondente. */
  public clientPointToHex(clientX: number, clientY: number): HexCoord | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    return worldToHex(hit.x, hit.z);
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
      this.raycaster.setFromCamera(ndc, this.camera);

      // Checa clique em alguma carta-totem
      const cardMeshes: THREE.Object3D[] = [];
      for (const t of this.totems.values()) cardMeshes.push(t.cardPivot);
      const hits = this.raycaster.intersectObjects(cardMeshes, true);
      if (hits.length > 0) {
        const uid = hits[0].object.userData.unitUid as string | undefined;
        const totem = uid ? this.totems.get(uid) : undefined;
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
            dom.setPointerCapture(e.pointerId);
            playSound('lance');
          }
          return;
        }
      }
      this.callbacks.onSelectUnit(null);
    };

    const onMove = (e: PointerEvent) => {
      const ndc = getNdc(e);
      this.raycaster.setFromCamera(ndc, this.camera);

      // Hover preview na carta 3D acompanhando o mouse (quando não está arrastando)
      if (!this.draggingUid && this.callbacks.onHoverUnit) {
        const cardMeshes: THREE.Object3D[] = [];
        for (const t of this.totems.values()) if (t.group.visible) cardMeshes.push(t.cardPivot);
        const hits = this.raycaster.intersectObjects(cardMeshes, true);
        const hitUid = hits.length > 0 ? (hits[0].object.userData.unitUid as string | undefined) ?? null : null;
        if (hitUid) {
          this.hoveredUnitUid = hitUid;
          const t = this.totems.get(hitUid);
          if (t) {
            this.callbacks.onHoverUnit({ char: t.char, stars: t.stars, team: t.team, uid: t.uid, x: e.clientX, y: e.clientY });
          }
        } else if (this.hoveredUnitUid !== null) {
          this.hoveredUnitUid = null;
          this.callbacks.onHoverUnit(null);
        }
      }

      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
        this.hoveredHex = worldToHex(hit.x, hit.z);
        if (this.draggingUid) {
          if (Math.hypot(e.clientX - this.dragStartClient.x, e.clientY - this.dragStartClient.y) > 6) {
            this.isDraggingMoved = true;
          }
          this.dragWorldPos.set(hit.x, 0, hit.z);
          if (this.isDraggingMoved && this.callbacks.onBoardDragState) {
            const t = this.totems.get(this.draggingUid);
            if (t) {
              this.callbacks.onBoardDragState({ uid: t.uid, char: t.char, stars: t.stars, x: e.clientX, y: e.clientY });
            }
          }
        }
      } else {
        this.hoveredHex = null;
        if (this.draggingUid && this.isDraggingMoved && this.callbacks.onBoardDragState) {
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
      this.callbacks.onBoardDragState?.(null);
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);

      if (!moved) return;

      // Deixa a UI verificar primeiro se soltou na zona de Venda (Loja) ou no Banco (12 slots)
      if (this.callbacks.onBoardDropClient?.(uid, e.clientX, e.clientY)) return;

      const hex = this.clientPointToHex(e.clientX, e.clientY);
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
    el.textContent =
      style === 'heal'
        ? `+${value}`
        : style === 'shield'
          ? `🛡 +${value}`
          : style === 'crit'
            ? `${value}!`
            : `-${value}`;
    this.overlayLayer.appendChild(el);
    this.popups.push({
      el,
      worldPos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.5, 2.3, z),
      elapsed: 0,
      dur: style === 'crit' ? 0.95 : 0.72,
    });
  }

  private handleVfxEvent(ev: VfxEvent) {
    switch (ev.kind) {
      case 'melee-hit': {
        const target = this.battleState?.units.find((u) => u.uid === ev.toUid);
        const attacker = this.battleState?.units.find((u) => u.uid === ev.fromUid);
        if (target) {
          const isAssassin = attacker?.char.classe === 'assassino';
          if (isAssassin && (ev.crit || ev.heavy)) {
            this.vfx.spawnLightningStrike(target.x, target.z, 0x38f2ff);
            this.vfx.spawnSlash(target.x, target.z, 0xc084fc, false);
            this.shakeTime = Math.max(this.shakeTime, 0.28);
            playSound('critico-impacto');
          } else if (isAssassin) {
            this.vfx.spawnSlash(target.x, target.z, 0xc084fc, false);
            playSound('lance');
          } else if (ev.crit || ev.heavy) {
            this.vfx.spawnSlash(target.x, target.z, 0xffd43b, true);
            this.shakeTime = Math.max(this.shakeTime, 0.24);
            playSound('critico-impacto');
          } else {
            this.vfx.spawnSlash(target.x, target.z, 0xff8c42, false);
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
        this.vfx.spawnArcaneComet(ev.fromX, ev.fromZ, ev.toX, ev.toZ, ev.color, {
          big: false,
          crit: ev.isCrit,
        });
        if (ev.isMagic) playSound('magia');
        break;
      }
      case 'rasengan': {
        const coreColor = ev.crit ? 0xff4fd8 : 0x38f2ff;
        this.vfx.spawnArcaneComet(ev.fromX, ev.fromZ, ev.toX, ev.toZ, coreColor, {
          big: true,
          crit: ev.crit,
          onImpact: () => {
            this.shakeTime = Math.max(this.shakeTime, ev.crit ? 0.34 : 0.26);
          },
        });
        playSound(ev.crit ? 'magia-critico-impacto' : 'magia');
        break;
      }
      case 'heal-beam': {
        this.vfx.spawnHeal(ev.fromX, ev.fromZ, ev.toX, ev.toZ);
        playSound('cura');
        break;
      }
      case 'shield-pop':
        this.vfx.spawnRuneRing(ev.x, ev.z, 0x38e8ff, 1.55, 0.55);
        this.vfx.spawnSparks(ev.x, 0.9, ev.z, 0x7dd3fc, 10, 3.6);
        this.vfx.spawnFlashLight(ev.x, 1.2, ev.z, 0x38e8ff, 3.8, 7.0, 0.3);
        playSound('carta-rara');
        break;
      case 'shockwave':
        this.vfx.spawnRuneRing(ev.x, ev.z, ev.color, ev.radius, 0.5);
        break;
      case 'leap':
        this.vfx.spawnRuneRing(ev.fromX, ev.fromZ, 0xc084fc, 1.35, 0.42);
        this.vfx.spawnSparks(ev.fromX, 0.65, ev.fromZ, 0xc084fc, 10, 3.6);
        break;
      case 'dmg-number':
        this.spawnPopup(ev.x, ev.z, ev.value, ev.style);
        break;
      case 'ko':
        this.vfx.spawnStarburst(ev.x, 1.0, ev.z, 0xf43f5e, 2.8, 0.36);
        this.vfx.spawnRuneRing(ev.x, ev.z, 0xf43f5e, 2.0, 0.52);
        this.vfx.spawnSparks(ev.x, 0.9, ev.z, 0xf43f5e, 18, 5.8);
        this.vfx.spawnFlashLight(ev.x, 1.3, ev.z, 0xf43f5e, 5.5, 9.0, 0.3);
        this.shakeTime = Math.max(this.shakeTime, 0.22);
        playSound('ko');
        break;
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
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.clockElapsed += rawDt;

    // 1. Avança simulação de combate em passos fixos
    if (this.mode === 'combat' && this.battleState) {
      if (!this.battleState.finished) {
        this.tickAccumulator += rawDt * this.battleSpeed;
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
        this.callbacks.onBattleEnd(this.battleState.winner);
      }
    }

    // 2. Atualiza visual das cartas-totem
    if (this.mode === 'prep') {
      for (const t of this.totems.values()) {
        if (t.haloMesh) t.haloMesh.rotation.z = this.clockElapsed * 0.9;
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
            t.cardMat.emissiveIntensity = 0.48 + Math.sin(p * Math.PI) * 1.4;
          } else {
            // Leve respiração/flutuação idle
            t.cardPivot.position.y = 0.2 + Math.sin(this.clockElapsed * 2.4 + t.homePos.x) * 0.04;
            t.cardPivot.rotation.set(0, 0, 0);
            t.cardMat.emissiveIntensity = 0.48;
          }
        }
        this.projVec.set(t.group.position.x, t.group.position.y + 2.48, t.group.position.z);
        const pos = this.projectToScreen(this.projVec);
        t.barEl.style.display = pos.visible ? 'flex' : 'none';
        t.barEl.style.transform = `translate(-50%, -100%) translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
      }
    } else if (this.battleState) {
      for (const u of this.battleState.units) {
        const t = this.totems.get(u.uid);
        if (!t) continue;
        if (t.haloMesh) t.haloMesh.rotation.z = this.clockElapsed * 1.4;

        if (!u.alive) {
          const k = Math.min(1, u.deathTimer / 0.5);
          t.cardPivot.rotation.x = -k * 1.45;
          const baseScale = u.stars === 3 ? 1.28 : u.stars === 2 ? 1.18 : u.stars === 1 ? 1.08 : 0.98;
          t.group.scale.setScalar(Math.max(0.01, (1 - k) * baseScale));
          t.group.visible = k < 0.98;
          t.barEl.style.display = 'none';
          continue;
        }

        // Salto / passo
        const hopY = u.moveTo ? Math.sin(u.moveProgress * Math.PI) * u.leapHeight : 0;
        // Lunge físico
        const lungeAmt = u.lungeTimer > 0 ? Math.sin((u.lungeTimer / 0.24) * Math.PI) * 0.65 : 0;
        t.group.position.set(u.x + u.lungeDirX * lungeAmt, hopY, u.z + u.lungeDirZ * lungeAmt);

        // Inclinação de ataque ou impacto
        const tiltX = lungeAmt > 0 ? 0.26 : u.hitFlash > 0 ? -0.22 : 0;
        const shakeZ = u.hitFlash > 0 ? Math.sin(this.clockElapsed * 60) * 0.14 : 0;
        t.cardPivot.rotation.set(tiltX, 0, shakeZ);

        // Flash branco ao tomar dano ou brilho dourado ao ultar (mantendo a foto sempre bem clara no normal!)
        if (u.hitFlash > 0) {
          t.cardMat.emissive.setHex(0xffffff);
          t.cardMat.emissiveIntensity = 0.48 + u.hitFlash * 2.4;
        } else if (u.castGlow > 0) {
          t.cardMat.emissive.setHex(0xffd43b);
          t.cardMat.emissiveIntensity = 0.55 + u.castGlow * 1.1;
        } else {
          t.cardMat.emissive.setHex(0xffffff);
          t.cardMat.emissiveIntensity = 0.48;
        }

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

        this.projVec.set(t.group.position.x, t.group.position.y + 2.52, t.group.position.z);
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

  private handleResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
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
