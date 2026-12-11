// Controlador da Arena 3D em Three.js para o T-Fight TFT:
// Tabuleiro hexagonal 3D iluminado, cartas-totem 3D com fotos reais, VFX 3D (Rasengan, cura, impactos, escudo),
// barras de vida/mana projetadas em 2D sem lag e Drag & Drop direto nos hexágonos.

import * as THREE from 'three';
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

const CLASS_HEX_COLOR: Record<ClassId, string> = {
  tanque: '#38bdf8',
  guerreiro: '#ff6b4a',
  assassino: '#c084fc',
  mago: '#38f2ff',
  curandeiro: '#4ade80',
};

const TIER_FRAME_HEX: Record<Tier, number> = {
  tirica: 0x64748b,
  comum: 0xd97706,
  raro: 0xf97316,
  lendario: 0xffd43b,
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
  group: THREE.Group;
  cardPivot: THREE.Group;
  cardMat: THREE.MeshStandardMaterial;
  frameMat: THREE.MeshStandardMaterial;
  baseRingMat: THREE.MeshBasicMaterial;
  shieldMesh: THREE.Mesh;
  haloMesh?: THREE.Mesh;
  /** Elemento DOM projetado (HP + Mana + Estrelas) */
  barEl: HTMLDivElement;
  hpFillEl: HTMLDivElement;
  shieldFillEl: HTMLDivElement;
  manaFillEl: HTMLDivElement;
}

interface ActiveProjectile {
  mesh: THREE.Object3D;
  light?: THREE.PointLight;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcY: number;
  elapsed: number;
  dur: number;
  spin: boolean;
}

interface ActiveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  maxScale: number;
  elapsed: number;
  dur: number;
}

interface ActivePillar {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  elapsed: number;
  dur: number;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  elapsed: number;
  dur: number;
}

interface FloatingPopup {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  elapsed: number;
  dur: number;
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

/** Cache de texturas de carta (foto full-bleed + moldura brilhante) para não recriar canvas toda hora. */
const textureCache = new Map<string, THREE.CanvasTexture>();

function getCardTexture(char: Character): THREE.CanvasTexture {
  const existing = textureCache.get(char.id);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 312;
  const ctx = canvas.getContext('2d')!;
  const tier = tierOf(char.ovr);
  const frameColor = TIER_FRAME_CSS[tier];
  const clsColor = CLASS_HEX_COLOR[char.classe];

  const drawCard = (img?: HTMLImageElement) => {
    ctx.fillStyle = '#0f0a1b';
    ctx.fillRect(0, 0, 256, 312);

    // Foto ocupando quase 100% da carta 3D (muito mais visível e engraçada!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(10, 10, 236, 282, 12);
    ctx.clip();
    if (img && img.naturalWidth > 0) {
      const scale = Math.max(236 / img.naturalWidth, 282 / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, 10 + (236 - w) / 2, 10 + (282 - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#251a38';
      ctx.fillRect(10, 10, 236, 282);
      ctx.fillStyle = clsColor;
      ctx.font = '900 84px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials(char.nome), 128, 150);
    }
    ctx.restore();

    // Faixa colorida da classe na base
    ctx.fillStyle = clsColor;
    ctx.fillRect(10, 292, 236, 10);

    // Moldura externa brilhante do tier
    ctx.strokeStyle = frameColor;
    ctx.lineWidth = tier === 'lendario' ? 11 : 8;
    ctx.beginPath();
    ctx.roundRect(5, 5, 246, 302, 15);
    ctx.stroke();

    // Badge OVR discreto no canto superior direito
    ctx.fillStyle = 'rgba(10, 6, 18, 0.86)';
    ctx.beginPath();
    ctx.roundRect(186, 16, 52, 34, 8);
    ctx.fill();
    ctx.strokeStyle = frameColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = tier === 'lendario' ? '#ffe45e' : '#ffffff';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(char.ovr), 212, 34);
  };

  drawCard();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(char.id, tex);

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

  private projectiles: ActiveProjectile[] = [];
  private rings: ActiveRing[] = [];
  private pillars: ActivePillar[] = [];
  private particles: ActiveParticle[] = [];
  private popups: FloatingPopup[] = [];

  private ambientParticles: THREE.Points;
  private dragBeam: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private tmpVec = new THREE.Vector3();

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

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0714);
    this.scene.fog = new THREE.FogExp2(0x0b0714, 0.022);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamLook);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.buildArenaStage();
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
    const hemi = new THREE.HemisphereLight(0xd8b4fe, 0x1e1b4b, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 1.9);
    key.position.set(7, 16, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 42;
    const d = 13;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rimCyan = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimCyan.position.set(-10, 8, -9);
    this.scene.add(rimCyan);

    const rimWarm = new THREE.PointLight(0xff8c00, 1.4, 24);
    rimWarm.position.set(0, 4.5, 8);
    this.scene.add(rimWarm);
  }

  private buildArenaStage() {
    // Base principal da plataforma (compacta nas bordas para o tabuleiro aproveitar bem a tela)
    const stageGeo = new THREE.BoxGeometry(15.6, 0.9, 11.4);
    const stageMat = new THREE.MeshStandardMaterial({
      color: 0x140e24,
      roughness: 0.72,
      metalness: 0.35,
    });
    const stage = new THREE.Mesh(stageGeo, stageMat);
    stage.position.set(0, -0.58, 0);
    stage.receiveShadow = true;
    this.scene.add(stage);

    // Moldura dourada chanfrada ao redor do tabuleiro
    const rimGeo = new THREE.BoxGeometry(16.0, 0.22, 11.8);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.85,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(0, -0.22, 0);
    this.scene.add(rim);

    // Linha luminosa dividindo campo aliado e inimigo
    const divGeo = new THREE.BoxGeometry(13.8, 0.04, 0.07);
    const divMat = new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.55 });
    const div = new THREE.Mesh(divGeo, divMat);
    div.position.set(0, 0.03, 0);
    this.scene.add(div);

    // 42 Hexágonos 3D (7x6)
    const hexGeo = new THREE.CylinderGeometry(HEX_RADIUS * 0.93, HEX_RADIUS * 0.97, 0.24, 6);
    const ringGeo = new THREE.RingGeometry(HEX_RADIUS * 0.82, HEX_RADIUS * 0.92, 6);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.rotateY(Math.PI / 6);

    for (let row = 0; row < HEX_ROWS; row++) {
      for (let col = 0; col < HEX_COLS; col++) {
        const coord = { col, row };
        const w = hexToWorld(coord);
        const isMine = isPlayerHex(coord);
        const baseColor = isMine ? 0x1f1938 : 0x26152b;

        const mat = new THREE.MeshStandardMaterial({
          color: baseColor,
          roughness: 0.55,
          metalness: 0.28,
        });
        const mesh = new THREE.Mesh(hexGeo, mat);
        mesh.position.set(w.x, -0.12, w.z);
        mesh.receiveShadow = true;
        mesh.userData = { hex: coord };
        this.scene.add(mesh);

        const ringMat = new THREE.MeshBasicMaterial({
          color: isMine ? 0x38bdf8 : 0xf43f5e,
          transparent: true,
          opacity: isMine ? 0.22 : 0.16,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(w.x, 0.015, w.z);
        this.scene.add(ring);

        this.hexMeshes.set(hexKey(coord), { mesh, ring, coord, baseColor });
      }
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
    const frameColor = TIER_FRAME_HEX[tier];
    const teamColor = team === 0 ? 0x38bdf8 : 0xf43f5e;

    // Pedestal metálico circular
    const baseGeo = new THREE.CylinderGeometry(0.66, 0.76, 0.2, 24);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x161126,
      roughness: 0.35,
      metalness: 0.75,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.1;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Anel luminoso de time na base
    const ringGeo = new THREE.TorusGeometry(0.7, 0.045, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    const baseRingMat = new THREE.MeshBasicMaterial({ color: teamColor });
    const baseRing = new THREE.Mesh(ringGeo, baseRingMat);
    baseRing.position.y = 0.2;
    group.add(baseRing);

    // Aura dourada girando para Lendários
    let haloMesh: THREE.Mesh | undefined;
    if (tier === 'lendario') {
      const haloGeo = new THREE.RingGeometry(0.76, 0.92, 6);
      haloGeo.rotateX(-Math.PI / 2);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffd43b,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      haloMesh = new THREE.Mesh(haloGeo, haloMat);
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

    const cardTex = getCardTexture(char);
    const cardMat = new THREE.MeshStandardMaterial({
      map: cardTex,
      emissiveMap: cardTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.48,
      roughness: 0.35,
      metalness: 0.08,
    });

    // Caixa 3D da carta maior e mais inclinada de frente pra câmera (foto bem nítida!)
    const cardGeo = new THREE.BoxGeometry(1.42, 1.74, 0.13);
    const cardMesh = new THREE.Mesh(cardGeo, [frameMat, frameMat, frameMat, frameMat, cardMat, frameMat]);
    cardMesh.position.y = 0.94;
    cardMesh.rotation.x = -0.36;
    cardMesh.castShadow = true;
    cardMesh.userData = { unitUid: uid };
    cardPivot.add(cardMesh);

    // Domo de escudo (visível quando shield > 0)
    const shieldGeo = new THREE.SphereGeometry(0.95, 18, 14);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.position.y = 0.95;
    shieldMesh.visible = false;
    group.add(shieldMesh);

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
      group,
      cardPivot,
      cardMat,
      frameMat,
      baseRingMat,
      shieldMesh,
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
      t.barEl.remove();
    }
    this.totems.clear();
  }

  private clearVfx() {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      if (p.light) this.scene.remove(p.light);
    }
    this.projectiles = [];
    for (const r of this.rings) this.scene.remove(r.mesh);
    this.rings = [];
    for (const p of this.pillars) this.scene.remove(p.mesh);
    this.pillars = [];
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.particles = [];
    for (const pop of this.popups) pop.el.remove();
    this.popups = [];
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
      t.group.position.set(w.x, 0, w.z);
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

  private spawnBurst(x: number, z: number, color: number, count: number, speed = 4.2) {
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, 0.95, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const vy = 1.6 + Math.random() * 3.4;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * spd, vy, Math.sin(ang) * spd),
        elapsed: 0,
        dur: 0.45 + Math.random() * 0.3,
      });
    }
  }

  private spawnShockwave(x: number, z: number, color: number, radius: number) {
    const geo = new THREE.RingGeometry(0.25, 0.45, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.14, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, maxScale: radius * 2.2, elapsed: 0, dur: 0.46 });
  }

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
        if (target) {
          this.spawnBurst(target.x, target.z, ev.crit ? 0xffd43b : 0xff7b54, ev.crit ? 14 : 6, ev.crit ? 5.2 : 3.2);
          if (ev.crit || ev.heavy) {
            this.shakeTime = Math.max(this.shakeTime, 0.22);
            playSound('critico-impacto');
          } else {
            playSound('lance');
          }
        }
        break;
      }
      case 'projectile': {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(ev.isCrit ? 0.28 : 0.2, 12, 12),
          new THREE.MeshBasicMaterial({ color: ev.color }),
        );
        const light = new THREE.PointLight(ev.color, 1.5, 5);
        this.scene.add(orb, light);
        this.projectiles.push({
          mesh: orb,
          light,
          from: new THREE.Vector3(ev.fromX, 1.25, ev.fromZ),
          to: new THREE.Vector3(ev.toX, 1.1, ev.toZ),
          arcY: 0.7,
          elapsed: 0,
          dur: 0.26,
          spin: false,
        });
        if (ev.isMagic) playSound('magia');
        break;
      }
      case 'rasengan': {
        const g = new THREE.Group();
        const coreColor = ev.crit ? 0xff4fd8 : 0x38f2ff;
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.46, 18, 18),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
        );
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 18, 18),
          new THREE.MeshBasicMaterial({ color: coreColor, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending }),
        );
        const r1 = new THREE.Mesh(
          new THREE.TorusGeometry(0.75, 0.06, 8, 28),
          new THREE.MeshBasicMaterial({ color: ev.crit ? 0xffd43b : 0x7dd3fc }),
        );
        const r2 = new THREE.Mesh(
          new THREE.TorusGeometry(0.75, 0.06, 8, 28),
          new THREE.MeshBasicMaterial({ color: coreColor }),
        );
        r2.rotation.x = Math.PI / 2;
        g.add(core, shell, r1, r2);

        const light = new THREE.PointLight(coreColor, 3.2, 9);
        this.scene.add(g, light);
        this.projectiles.push({
          mesh: g,
          light,
          from: new THREE.Vector3(ev.fromX, 1.4, ev.fromZ),
          to: new THREE.Vector3(ev.toX, 1.15, ev.toZ),
          arcY: 1.2,
          elapsed: 0,
          dur: 0.36,
          spin: true,
        });
        this.spawnBurst(ev.toX, ev.toZ, coreColor, 20, 6.2);
        this.shakeTime = Math.max(this.shakeTime, 0.28);
        playSound(ev.crit ? 'magia-critico-impacto' : 'magia');
        break;
      }
      case 'heal-beam': {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
        );
        const light = new THREE.PointLight(0x4ade80, 1.8, 6);
        this.scene.add(orb, light);
        this.projectiles.push({
          mesh: orb,
          light,
          from: new THREE.Vector3(ev.fromX, 1.3, ev.fromZ),
          to: new THREE.Vector3(ev.toX, 1.1, ev.toZ),
          arcY: 1.4,
          elapsed: 0,
          dur: 0.3,
          spin: false,
        });
        // Pilar de luz verde subindo na carta curada
        const pGeo = new THREE.CylinderGeometry(0.78, 0.78, 2.4, 20, 1, true);
        const pMat = new THREE.MeshBasicMaterial({
          color: 0x4ade80,
          transparent: true,
          opacity: 0.5,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const pillar = new THREE.Mesh(pGeo, pMat);
        pillar.position.set(ev.toX, 1.2, ev.toZ);
        this.scene.add(pillar);
        this.pillars.push({ mesh: pillar, mat: pMat, elapsed: 0, dur: 0.55 });
        playSound('cura');
        break;
      }
      case 'shield-pop':
        this.spawnBurst(ev.x, ev.z, 0x38bdf8, 12, 3.8);
        playSound('carta-rara');
        break;
      case 'shockwave':
        this.spawnShockwave(ev.x, ev.z, ev.color, ev.radius);
        break;
      case 'leap':
        this.spawnShockwave(ev.fromX, ev.fromZ, 0xc084fc, 1.4);
        break;
      case 'dmg-number':
        this.spawnPopup(ev.x, ev.z, ev.value, ev.style);
        break;
      case 'ko':
        this.spawnBurst(ev.x, ev.z, 0xf43f5e, 18, 5.4);
        this.spawnShockwave(ev.x, ev.z, 0xf43f5e, 1.8);
        this.shakeTime = Math.max(this.shakeTime, 0.2);
        playSound('ko');
        break;
    }
  }

  private updateHexHighlights() {
    const showDropZones = this.mode === 'prep' && (Boolean(this.draggingUid && this.isDraggingMoved) || this.externalHighlight);
    for (const { mesh, ring, coord, baseColor } of this.hexMeshes.values()) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const rMat = ring.material as THREE.MeshBasicMaterial;
      const isMine = isPlayerHex(coord);
      const isHovered = this.hoveredHex && sameHex(this.hoveredHex, coord);

      if (showDropZones && isMine) {
        if (isHovered) {
          mat.color.setHex(0x4338ca);
          mat.emissive.setHex(0xffd43b);
          mat.emissiveIntensity = 0.35;
          rMat.color.setHex(0xffd43b);
          rMat.opacity = 0.95;
        } else {
          mat.color.setHex(0x282252);
          mat.emissive.setHex(0x38bdf8);
          mat.emissiveIntensity = 0.12;
          rMat.color.setHex(0x38bdf8);
          rMat.opacity = 0.55;
        }
      } else if (this.mode === 'prep' && isHovered && isMine) {
        mat.color.setHex(0x2e2554);
        mat.emissive.setHex(0x38bdf8);
        mat.emissiveIntensity = 0.16;
        rMat.color.setHex(0x7dd3fc);
        rMat.opacity = 0.65;
      } else {
        mat.color.setHex(baseColor);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        rMat.color.setHex(isMine ? 0x38bdf8 : 0xf43f5e);
        rMat.opacity = isMine ? 0.22 : 0.15;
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
          t.group.position.lerp(new THREE.Vector3(this.dragWorldPos.x, 1.35, this.dragWorldPos.z), 0.32);
          t.cardPivot.rotation.set(0.1, 0, Math.sin(this.clockElapsed * 8) * 0.06);
          this.dragBeam.visible = true;
          this.dragBeam.position.set(t.group.position.x, 0.72, t.group.position.z);
        } else {
          // Leve respiração/flutuação idle
          t.cardPivot.position.y = 0.2 + Math.sin(this.clockElapsed * 2.4 + t.group.position.x) * 0.04;
          t.cardPivot.rotation.set(0, 0, 0);
        }
        const pos = this.projectToScreen(new THREE.Vector3(t.group.position.x, t.group.position.y + 2.48, t.group.position.z));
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

        // Escudo 3D
        t.shieldMesh.visible = u.shield > 0;
        if (u.shield > 0) t.shieldMesh.rotation.y = this.clockElapsed * 1.6;

        // Atualiza barra projetada
        const totalPool = Math.max(u.maxHp, u.hp + u.shield);
        t.hpFillEl.style.width = `${Math.max(0, (u.hp / totalPool) * 100).toFixed(1)}%`;
        t.shieldFillEl.style.width = `${Math.max(0, (u.shield / totalPool) * 100).toFixed(1)}%`;
        t.manaFillEl.style.width = `${Math.min(100, (u.mana / u.maxMana) * 100).toFixed(1)}%`;

        const pos = this.projectToScreen(new THREE.Vector3(t.group.position.x, t.group.position.y + 2.52, t.group.position.z));
        t.barEl.style.display = pos.visible ? 'flex' : 'none';
        t.barEl.style.transform = `translate(-50%, -100%) translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`;
      }
    }

    // 3. Atualiza projéteis 3D
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.elapsed += rawDt * this.battleSpeed;
      const t = Math.min(1, p.elapsed / p.dur);
      p.mesh.position.lerpVectors(p.from, p.to, t);
      p.mesh.position.y += Math.sin(t * Math.PI) * p.arcY;
      if (p.spin) {
        p.mesh.rotation.x += rawDt * 12;
        p.mesh.rotation.y += rawDt * 16;
      }
      if (p.light) p.light.position.copy(p.mesh.position);
      if (t >= 1) {
        this.scene.remove(p.mesh);
        if (p.light) this.scene.remove(p.light);
        this.projectiles.splice(i, 1);
      }
    }

    // 4. Atualiza ondas de choque
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.elapsed += rawDt;
      const t = Math.min(1, r.elapsed / r.dur);
      const s = 0.5 + t * r.maxScale;
      r.mesh.scale.set(s, s, 1);
      r.mat.opacity = (1 - t) * 0.85;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        this.rings.splice(i, 1);
      }
    }

    // 5. Atualiza pilares de cura
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const pl = this.pillars[i];
      pl.elapsed += rawDt;
      const t = Math.min(1, pl.elapsed / pl.dur);
      pl.mesh.rotation.y += rawDt * 3.5;
      pl.mesh.scale.set(1 + t * 0.35, 1, 1 + t * 0.35);
      pl.mat.opacity = (1 - t) * 0.52;
      if (t >= 1) {
        this.scene.remove(pl.mesh);
        this.pillars.splice(i, 1);
      }
    }

    // 6. Atualiza partículas 3D
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.elapsed += rawDt;
      const t = Math.min(1, pt.elapsed / pt.dur);
      pt.vel.y -= 9.5 * rawDt;
      pt.mesh.position.addScaledVector(pt.vel, rawDt);
      pt.mesh.scale.setScalar(Math.max(0.01, 1 - t));
      pt.mesh.rotation.x += rawDt * 6;
      pt.mesh.rotation.y += rawDt * 5;
      if (t >= 1) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }

    // 7. Atualiza números de dano flutuantes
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

    // 8. Partículas ambientais + leve tremor de câmera em críticos
    this.ambientParticles.rotation.y = this.clockElapsed * 0.04;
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
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
