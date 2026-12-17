// Arena 3D estilo Fall Guys (Hex-a-Gone) para "O CHÃO É LAVA" em Three.js:
// - 10 camadas empilhadas (394 hexágonos neon em 1 ÚNICO InstancedMesh → 60–120 FPS cravados!).
// - Câmera pessoal em 3ª pessoa seguindo o SEU boneco (estilo Fall Guys), ocultando camadas acima da sua cabeça!
// - Durante os 5s de contagem regressiva: câmera focada e centralizada NO SEU BONECO no 10º andar + feixe dourado "VOCÊ ESTÁ AQUI!".
// - Sombra/mira de pouso projetada no hexágono abaixo dos pés durante pulos e quedas entre camadas!

import * as THREE from 'three';
import { POOL, type Character } from '../../../core/characters';
import { play as playSound } from '../../../ui/sound';
import {
  findSolidTileAt,
  LAVA_FLOOR_COLORS,
  LAVA_FLOOR_COUNT,
  LAVA_FLOOR_Y,
  LAVA_GRAVITY,
  LAVA_HEX_R,
  LAVA_JUMP_VEL,
  LAVA_KILL_Y,
  LAVA_MOVE_SPEED,
  LAVA_TILE_WARN_MS,
  LAVA_TILES,
  lavaFloorNumberForY,
  type TftLavaPublicView,
} from '../minigame/lava';
import { animateChibiRig, createChibiRig, type ChibiRig } from './chibi';

export interface LavaLocalMovePayload {
  x: number;
  y: number;
  z: number;
  rot: number;
  alive: boolean;
  steppedKey?: string | null;
}

interface RunnerVisual {
  id: string;
  nome: string;
  wasEliminated: boolean;
  group: THREE.Group;
  rig: ChibiRig;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  labelEl: HTMLDivElement;
  targetPos: THREE.Vector3;
  targetRot: number;
  alive: boolean;
}

function makeLavaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b0804';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 36; i++) {
    const x = (i * 73) % 256;
    const y = (i * 47) % 256;
    const r = 24 + (i % 4) * 14;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255,230,90,0.92)' : 'rgba(255,110,20,0.86)');
    g.addColorStop(0.55, 'rgba(220,38,16,0.55)');
    g.addColorStop(1, 'rgba(60,8,4,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

const CHAR_BY_ID = new Map<string, Character>(POOL.map((c) => [c.id, c]));
const FLASH_WHITE = new THREE.Color(0xffffff);
const FLASH_WARN = new THREE.Color(0xff3b30);
const FLOOR_BASE_COLORS = LAVA_FLOOR_COLORS.map((hex) => new THREE.Color(hex));
const FLOOR_GRACE_COLORS = LAVA_FLOOR_COLORS.map((hex) => new THREE.Color(hex).lerp(FLASH_WHITE, 0.25));

export class LavaArena3D {
  private host: HTMLElement;
  private overlay: HTMLElement;
  private myId: string;
  private onLocalMove: (p: LavaLocalMovePayload) => void;
  private onLocalFloor?: (floorNum: number, alive: boolean) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private lavaTex: THREE.CanvasTexture;
  private lavaMat: THREE.MeshBasicMaterial;
  private embers: THREE.Points;

  // 1 ÚNICO InstancedMesh para todas as 394 placas nas 10 camadas!
  private tileGeo: THREE.CylinderGeometry;
  private tileMat: THREE.MeshStandardMaterial;
  private tileInstanced: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  // Feixe dourado de localização "VOCÊ ESTÁ AQUI!" na contagem de 5s + mira de pouso no chão
  private beaconGroup: THREE.Group;
  private beaconMat: THREE.MeshBasicMaterial;
  private landingRing: THREE.Mesh;
  private landingRingMat: THREE.MeshBasicMaterial;
  private hereBadgeEl: HTMLDivElement;

  private ringGeo: THREE.RingGeometry;
  private runners = new Map<string, RunnerVisual>();
  private towerPillars: THREE.Mesh[] = [];
  private towerMat: THREE.MeshStandardMaterial;

  private view: TftLavaPublicView | null = null;
  private serverOffsetMs = 0;
  private localBroken: Record<string, number> = {};

  // Física local responsiva (60 FPS, 0ms de lag para o próprio jogador!)
  private localInit = false;
  private lx = 0;
  private ly: number = LAVA_FLOOR_Y[0];
  private lz = 0;
  private lvy = 0;
  private lrot = 0;
  private lAlive = true;
  private lastReportedFloor = LAVA_FLOOR_COUNT;
  private coyoteLeft = 0;
  private jumpBuffer = 0;
  private lastSentAt = 0;
  private lastSteppedKey: string | null = null;

  private keys = new Set<string>();
  private rafId = 0;
  private lastTime = performance.now();
  private clock = 0;
  private disposed = false;
  private projVec = new THREE.Vector3();
  private camLookTarget = new THREE.Vector3(0, LAVA_FLOOR_Y[0], 0);
  private camInit = false;

  constructor(opts: {
    host: HTMLElement;
    overlay: HTMLElement;
    myId: string;
    onLocalMove: (p: LavaLocalMovePayload) => void;
    onLocalFloor?: (floorNum: number, alive: boolean) => void;
    initialView?: TftLavaPublicView;
    initialNow?: number;
  }) {
    this.host = opts.host;
    this.overlay = opts.overlay;
    this.myId = opts.myId;
    this.onLocalMove = opts.onLocalMove;
    this.onLocalFloor = opts.onLocalFloor;

    const w = Math.max(320, this.host.clientWidth || window.innerWidth);
    const h = Math.max(240, this.host.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x130618);
    this.scene.fog = new THREE.FogExp2(0x1a081e, 0.014);

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.2, 130);
    this.camera.position.set(0, LAVA_FLOOR_Y[0] + 6, 8);
    this.camera.lookAt(0, LAVA_FLOOR_Y[0], 0);

    // Iluminação vibrante estilo arena de show + brilho quente vindo da lava lá embaixo
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0xff5a1f, 1.25));
    const sun = new THREE.DirectionalLight(0xfff7ed, 1.4);
    sun.position.set(10, LAVA_FLOOR_Y[0] + 22, 14);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rim.position.set(-14, LAVA_FLOOR_Y[0] + 8, -12);
    this.scene.add(rim);
    const lavaLight = new THREE.PointLight(0xff4d14, 5.0, 52);
    lavaLight.position.set(0, -2.0, 0);
    this.scene.add(lavaLight);

    // Mar de Lava derretida lá no fundo da torre (y = -4.0)
    this.lavaTex = makeLavaTexture();
    this.lavaMat = new THREE.MeshBasicMaterial({ map: this.lavaTex });
    const lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), this.lavaMat);
    lavaMesh.rotation.x = -Math.PI / 2;
    lavaMesh.position.y = -4.0;
    this.scene.add(lavaMesh);

    // 4 Pilares verticais neon em volta da torre de 10 andares (dá noção de altura absurda ao cair!)
    this.towerMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.55,
      roughness: 0.4,
      metalness: 0.65,
    });
    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.65, LAVA_FLOOR_Y[0] + 10, 6);
    const pillarDist = 11.2;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pMesh = new THREE.Mesh(pillarGeo, this.towerMat);
      pMesh.position.set(Math.cos(ang) * pillarDist, (LAVA_FLOOR_Y[0] - 4) / 2, Math.sin(ang) * pillarDist);
      this.scene.add(pMesh);
      this.towerPillars.push(pMesh);
    }

    // Brasas subindo por toda a altura da torre (10 andares!)
    const emberCount = 160;
    const emberPos = new Float32Array(emberCount * 3);
    const towerTop = LAVA_FLOOR_Y[0] + 6;
    for (let i = 0; i < emberCount; i++) {
      emberPos[i * 3] = (Math.random() - 0.5) * 26;
      emberPos[i * 3 + 1] = -3.8 + Math.random() * (towerTop + 4);
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = new THREE.PointsMaterial({ color: 0xffb703, size: 0.22, transparent: true, opacity: 0.85 });
    this.embers = new THREE.Points(emberGeo, emberMat);
    this.scene.add(this.embers);

    // 394 Placas Hexagonais em 10 Camadas num ÚNICO InstancedMesh (1 draw call!)
    this.tileGeo = new THREE.CylinderGeometry(LAVA_HEX_R * 0.93, LAVA_HEX_R * 0.86, 0.28, 6);
    this.tileMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.26,
    });
    this.tileInstanced = new THREE.InstancedMesh(this.tileGeo, this.tileMat, LAVA_TILES.length);
    this.tileInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < LAVA_TILES.length; i++) {
      const t = LAVA_TILES[i];
      this.dummy.position.set(t.x, t.y - 0.14, t.z);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.tileInstanced.setMatrixAt(i, this.dummy.matrix);
      this.tileInstanced.setColorAt(i, FLOOR_BASE_COLORS[t.floor] ?? FLOOR_BASE_COLORS[0]);
    }
    this.tileInstanced.instanceMatrix.needsUpdate = true;
    if (this.tileInstanced.instanceColor) this.tileInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.tileInstanced);

    // Geometria compartilhada do anel sob os pés dos bonecos
    this.ringGeo = new THREE.RingGeometry(0.46, 0.64, 24);
    this.ringGeo.rotateX(-Math.PI / 2);

    // Feixe dourado vertical "VOCÊ ESTÁ AQUI!" durante os 5s de contagem regressiva
    this.beaconGroup = new THREE.Group();
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.92, 12, 18, 1, true), this.beaconMat);
    beamMesh.position.y = 6.0;
    this.beaconGroup.add(beamMesh);
    const pulseRingGeo = new THREE.RingGeometry(0.75, 1.02, 28);
    pulseRingGeo.rotateX(-Math.PI / 2);
    const pulseRing = new THREE.Mesh(
      pulseRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    pulseRing.position.y = 0.08;
    this.beaconGroup.add(pulseRing);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // Mira de pouso (projeta no hexágono sólido diretamente abaixo do jogador durante pulos/quedas!)
    const landGeo = new THREE.RingGeometry(0.32, 0.56, 24);
    landGeo.rotateX(-Math.PI / 2);
    this.landingRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.landingRing = new THREE.Mesh(landGeo, this.landingRingMat);
    this.landingRing.visible = false;
    this.scene.add(this.landingRing);

    // Badge flutuante "⬇ VOCÊ ESTÁ AQUI!" durante a contagem regressiva de 5s
    this.hereBadgeEl = document.createElement('div');
    this.hereBadgeEl.className = 'tft-lava-here-badge keep-motion';
    this.hereBadgeEl.innerHTML = '<span>🎯 VOCÊ ESTÁ AQUI!</span><em>⬇</em>';
    this.hereBadgeEl.style.display = 'none';
    this.overlay.appendChild(this.hereBadgeEl);

    if (opts.initialView) {
      this.syncView(opts.initialView, opts.initialNow ?? Date.now());
    }

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.rafId = window.requestAnimationFrame(this.loop);
  }

  public syncView(view: TftLavaPublicView, serverNow: number) {
    this.view = view;
    this.serverOffsetMs = serverNow - Date.now();

    for (const [k, ts] of Object.entries(view.brokenTiles)) {
      if (this.localBroken[k] === undefined || ts < this.localBroken[k]) {
        this.localBroken[k] = ts;
      }
    }

    const activeIds = new Set(view.players.map((p) => p.id));
    for (const [id, r] of Array.from(this.runners.entries())) {
      if (!activeIds.has(id)) {
        this.disposeRunner(r);
        this.runners.delete(id);
      }
    }

    for (const p of view.players) {
      let r = this.runners.get(p.id);
      if (!r) {
        r = this.createRunner(p);
        this.runners.set(p.id, r);
      }
      r.alive = p.alive;
      if (p.id === this.myId) {
        if (!this.localInit || view.status === 'intro') {
          this.localInit = true;
          this.lx = p.x;
          this.ly = p.y;
          this.lz = p.z;
          this.lvy = 0;
          this.lrot = p.rot;
          this.lAlive = p.alive;
          r.group.position.set(p.x, p.y, p.z);
          if (!this.camInit) {
            this.camInit = true;
            this.camera.position.set(p.x, p.y + 4.4, p.z + 6.4);
            this.camLookTarget.set(p.x, p.y + 1.0, p.z);
            this.camera.lookAt(this.camLookTarget);
          }
        } else if (!p.alive) {
          this.lAlive = false;
        }
      } else {
        r.targetPos.set(p.x, p.y, p.z);
        r.targetRot = p.rot;
      }
    }
  }

  private createRunner(p: TftLavaPublicView['players'][number]): RunnerVisual {
    const char = CHAR_BY_ID.get(p.charId) ?? POOL[0];
    const isMe = p.id === this.myId;
    const group = new THREE.Group();
    group.scale.setScalar(0.84);
    const rig = createChibiRig(`lava-${p.id}`, char, isMe ? 0 : 1);
    group.add(rig.root);

    const ringMat = new THREE.MeshBasicMaterial({
      color: isMe ? 0xfde047 : p.wasEliminated ? 0xf43f5e : 0x38bdf8,
      transparent: true,
      opacity: isMe ? 0.95 : 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
    ringMesh.position.y = 0.05;
    group.add(ringMesh);
    group.position.set(p.x, p.y, p.z);
    this.scene.add(group);

    const labelEl = document.createElement('div');
    labelEl.className = `tft-lava-tag${isMe ? ' tft-lava-tag--me' : ''}${p.wasEliminated ? ' tft-lava-tag--revive' : ''}`;
    labelEl.textContent = isMe ? `★ ${p.nome}` : p.wasEliminated ? `💀 ${p.nome}` : p.nome;
    this.overlay.appendChild(labelEl);

    return {
      id: p.id,
      nome: p.nome,
      wasEliminated: p.wasEliminated,
      group,
      rig,
      ringMesh,
      ringMat,
      labelEl,
      targetPos: new THREE.Vector3(p.x, p.y, p.z),
      targetRot: p.rot,
      alive: p.alive,
    };
  }

  private disposeRunner(r: RunnerVisual) {
    this.scene.remove(r.group);
    r.ringMat.dispose();
    r.rig.headFaceMat.dispose();
    r.rig.headRimMat.dispose();
    for (const m of r.rig.disposableMaterials) m.dispose();
    r.labelEl.remove();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
      if (code === 'Space' && !e.repeat) {
        this.jumpBuffer = 0.14;
      }
      this.keys.add(code);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = Math.max(320, this.host.clientWidth || window.innerWidth);
    const h = Math.max(240, this.host.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private stepLocalPlayer(dt: number, serverNow: number) {
    if (!this.localInit || !this.view || this.view.status !== 'playing' || !this.lAlive) return;

    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    const moving = mx !== 0 || mz !== 0;
    if (moving) {
      const len = Math.hypot(mx, mz) || 1;
      mx /= len;
      mz /= len;
      this.lx = Math.max(-10.5, Math.min(10.5, this.lx + mx * LAVA_MOVE_SPEED * dt));
      this.lz = Math.max(-10.5, Math.min(10.5, this.lz + mz * LAVA_MOVE_SPEED * dt));
      this.lrot = Math.atan2(mx, mz);
    }

    // Verifica qual das 10 camadas tem uma placa sólida diretamente sob os pés
    let groundedFloor: number | null = null;
    let steppedNow: string | null = null;
    for (let fl = 0; fl < LAVA_FLOOR_COUNT; fl++) {
      const fy = LAVA_FLOOR_Y[fl];
      if (Math.abs(this.ly - fy) <= 0.16 && this.lvy <= 0) {
        const tile = findSolidTileAt(fl, this.lx, this.lz, this.localBroken, serverNow);
        if (tile) {
          groundedFloor = fl;
          steppedNow = tile.key;
          break;
        }
      }
    }

    if (groundedFloor !== null) {
      this.coyoteLeft = 0.12;
      if (steppedNow && this.localBroken[steppedNow] === undefined) {
        this.localBroken[steppedNow] = serverNow;
      }
    } else {
      this.coyoteLeft = Math.max(0, this.coyoteLeft - dt);
    }

    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    // Pulo responsivo com jump buffer + coyote time!
    if (this.jumpBuffer > 0 && this.coyoteLeft > 0) {
      this.lvy = LAVA_JUMP_VEL;
      this.jumpBuffer = 0;
      this.coyoteLeft = 0;
      groundedFloor = null;
      playSound('carta');
    }

    const prevY = this.ly;
    if (groundedFloor === null) {
      this.lvy -= LAVA_GRAVITY * dt;
      this.ly += this.lvy * dt;
      // Checa pouso em qualquer uma das 10 camadas!
      if (this.lvy <= 0) {
        for (let fl = 0; fl < LAVA_FLOOR_COUNT; fl++) {
          const fy = LAVA_FLOOR_Y[fl];
          if (prevY >= fy - 0.12 && this.ly <= fy) {
            const tile = findSolidTileAt(fl, this.lx, this.lz, this.localBroken, serverNow);
            if (tile) {
              this.ly = fy;
              this.lvy = 0;
              steppedNow = tile.key;
              if (this.localBroken[tile.key] === undefined) this.localBroken[tile.key] = serverNow;
              break;
            }
          }
        }
      }
    }

    let justDied = false;
    if (this.ly <= LAVA_KILL_Y) {
      this.lAlive = false;
      this.ly = LAVA_KILL_Y - 0.6;
      justDied = true;
      playSound('ko');
    }

    const curFloorNum = lavaFloorNumberForY(this.ly);
    if (curFloorNum !== this.lastReportedFloor || justDied) {
      this.lastReportedFloor = curFloorNum;
      this.onLocalFloor?.(curFloorNum, this.lAlive);
    }

    const isNewStep = Boolean(steppedNow && steppedNow !== this.lastSteppedKey);
    if (isNewStep) this.lastSteppedKey = steppedNow;

    const nowWall = performance.now();
    if (justDied || isNewStep || nowWall - this.lastSentAt >= 72) {
      this.lastSentAt = nowWall;
      this.onLocalMove({
        x: this.lx,
        y: this.ly,
        z: this.lz,
        rot: this.lrot,
        alive: this.lAlive,
        steppedKey: steppedNow,
      });
    }
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.clock += dt;
    const serverNow = Date.now() + this.serverOffsetMs;
    const isIntro = this.view?.status === 'intro';

    // 1. Anima mar de lava e brasas subindo pelos 10 andares
    this.lavaTex.offset.x = this.clock * 0.035;
    this.lavaTex.offset.y = Math.sin(this.clock * 0.35) * 0.14;
    const towerTop = LAVA_FLOOR_Y[0] + 6;
    const ep = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < ep.count; i++) {
      let y = ep.getY(i) + dt * (1.5 + (i % 4) * 0.45);
      if (y > towerTop) y = -3.8;
      ep.setY(i, y);
    }
    ep.needsUpdate = true;

    // 2. Física local do próprio jogador (só destrava quando sair da contagem regressiva!)
    this.stepLocalPlayer(dt, serverNow);

    // Define quem a câmera está acompanhando (você vivo, ou o sobrevivente mais alto ao assistir!)
    let focusX = this.lx;
    let focusY = this.ly;
    let focusZ = this.lz;
    if (!this.lAlive) {
      let bestRunner: RunnerVisual | null = null;
      for (const r of this.runners.values()) {
        if (r.alive && (!bestRunner || r.group.position.y > bestRunner.group.position.y)) {
          bestRunner = r;
        }
      }
      if (bestRunner) {
        focusX = bestRunner.group.position.x;
        focusY = bestRunner.group.position.y;
        focusZ = bestRunner.group.position.z;
      } else {
        focusX = 0;
        focusY = LAVA_FLOOR_Y[LAVA_FLOOR_COUNT - 1];
        focusZ = 0;
      }
    }

    // 3. Atualiza TODAS as 394 placas nas 10 camadas num único InstancedMesh!
    // Camadas estritamente acima da sua cabeça somem automaticamente (estilo Fall Guys!) pra NUNCA tampar a câmera!
    const hideAboveY = focusY + 2.35;
    for (let i = 0; i < LAVA_TILES.length; i++) {
      const tile = LAVA_TILES[i];
      if (tile.y > hideAboveY) {
        this.dummy.position.set(tile.x, tile.y - 0.14, tile.z);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.tileInstanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const brokenAt = this.localBroken[tile.key];
      const baseColor = FLOOR_BASE_COLORS[tile.floor] ?? FLOOR_BASE_COLORS[0];

      if (brokenAt === undefined || serverNow < brokenAt) {
        this.dummy.position.set(tile.x, tile.y - 0.14, tile.z);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.tileInstanced.setMatrixAt(i, this.dummy.matrix);
        this.tileInstanced.setColorAt(i, brokenAt !== undefined ? FLOOR_GRACE_COLORS[tile.floor] ?? baseColor : baseColor);
      } else {
        const elapsed = serverNow - brokenAt;
        if (elapsed < LAVA_TILE_WARN_MS) {
          const frac = Math.max(0, elapsed / LAVA_TILE_WARN_MS);
          const shake = (0.03 + frac * 0.09) * Math.sin(this.clock * 55 + tile.x);
          this.dummy.position.set(tile.x + shake, tile.y - 0.14 - frac * 0.14, tile.z - shake);
          this.dummy.scale.setScalar(1 - frac * 0.08);
          this.dummy.updateMatrix();
          this.tileInstanced.setMatrixAt(i, this.dummy.matrix);
          const flash = Math.sin(this.clock * 32) > 0;
          this.tileInstanced.setColorAt(i, flash ? FLASH_WHITE : FLASH_WARN);
        } else {
          const fallT = Math.min(1, (elapsed - LAVA_TILE_WARN_MS) / 480);
          if (fallT >= 0.98) {
            this.dummy.scale.setScalar(0);
          } else {
            this.dummy.position.set(tile.x, tile.y - 0.14 - fallT * fallT * 5.2, tile.z);
            this.dummy.scale.setScalar(Math.max(0.01, 1 - fallT));
          }
          this.dummy.updateMatrix();
          this.tileInstanced.setMatrixAt(i, this.dummy.matrix);
          this.tileInstanced.setColorAt(i, FLASH_WARN);
        }
      }
    }
    this.tileInstanced.instanceMatrix.needsUpdate = true;
    if (this.tileInstanced.instanceColor) this.tileInstanced.instanceColor.needsUpdate = true;

    // 4. Feixe dourado "VOCÊ ESTÁ AQUI!" na contagem regressiva de 5s + Mira de pouso durante o jogo
    const cw = this.renderer.domElement.clientWidth || 1;
    const ch = this.renderer.domElement.clientHeight || 1;
    if (isIntro && this.localInit) {
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(this.lx, this.ly, this.lz);
      this.beaconGroup.rotation.y = this.clock * 1.8;
      this.beaconMat.opacity = 0.24 + Math.sin(this.clock * 6) * 0.12;
      this.landingRing.visible = false;

      this.projVec.set(this.lx, this.ly + 2.55, this.lz);
      this.projVec.project(this.camera);
      if (this.projVec.z < 1) {
        const sx = (this.projVec.x * 0.5 + 0.5) * cw;
        const sy = (-this.projVec.y * 0.5 + 0.5) * ch;
        this.hereBadgeEl.style.display = 'flex';
        this.hereBadgeEl.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      } else {
        this.hereBadgeEl.style.display = 'none';
      }
    } else {
      this.beaconGroup.visible = false;
      this.hereBadgeEl.style.display = 'none';

      // Mira de pouso: encontra o primeiro hexágono sólido abaixo dos pés do jogador enquanto pula/cai!
      if (this.lAlive && this.view?.status === 'playing') {
        let landY: number | null = null;
        for (let fl = 0; fl < LAVA_FLOOR_COUNT; fl++) {
          const fy = LAVA_FLOOR_Y[fl];
          if (fy <= this.ly - 0.22) {
            const under = findSolidTileAt(fl, this.lx, this.lz, this.localBroken, serverNow);
            if (under) {
              landY = fy;
              break;
            }
          }
        }
        if (landY !== null) {
          this.landingRing.visible = true;
          this.landingRing.position.set(this.lx, landY + 0.05, this.lz);
          const pulse = 1 + Math.sin(this.clock * 14) * 0.12;
          this.landingRing.scale.setScalar(pulse);
        } else {
          this.landingRing.visible = false;
        }
      } else {
        this.landingRing.visible = false;
      }
    }

    // 5. Atualiza os até 12 bonequinhos Chibi 3D + tags projetadas
    for (const r of this.runners.values()) {
      const isMe = r.id === this.myId;
      const aliveNow = isMe ? this.lAlive : r.alive;
      const tooHigh = !isMe && r.group.position.y > hideAboveY + 0.5;
      r.group.visible = aliveNow && !tooHigh;
      if (!r.group.visible) {
        r.labelEl.style.display = 'none';
        continue;
      }

      let walking = false;
      if (isMe) {
        const prevX = r.group.position.x;
        const prevZ = r.group.position.z;
        r.group.position.set(this.lx, this.ly, this.lz);
        r.rig.root.rotation.y = this.lrot;
        walking = Math.hypot(this.lx - prevX, this.lz - prevZ) > 0.005;
      } else {
        const dist = r.group.position.distanceTo(r.targetPos);
        walking = dist > 0.04;
        r.group.position.lerp(r.targetPos, Math.min(1, dt * 14));
        let diff = ((r.targetRot - r.rig.root.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        r.rig.root.rotation.y += diff * Math.min(1, dt * 14);
      }

      const nearestY = LAVA_FLOOR_Y[Math.max(0, Math.min(LAVA_FLOOR_COUNT - 1, Math.round((LAVA_FLOOR_Y[0] - r.group.position.y) / 3.2)))];
      const inAir = Math.abs(r.group.position.y - nearestY) > 0.25;
      animateChibiRig(r.rig, this.clock, r.id.charCodeAt(r.id.length - 1), {
        walking: walking || inAir,
        attackProgress: 0,
        castGlow: isIntro && isMe ? 0.5 : inAir ? 0.35 : 0,
        hitFlash: 0,
        facingY: r.rig.root.rotation.y,
      });

      // Na contagem de 5s, a tag do próprio jogador é substituída pelo badge chamativo "VOCÊ ESTÁ AQUI!"
      if (isIntro && isMe) {
        r.labelEl.style.display = 'none';
        continue;
      }

      this.projVec.set(r.group.position.x, r.group.position.y + 1.95, r.group.position.z);
      this.projVec.project(this.camera);
      if (this.projVec.z < 1) {
        const sx = (this.projVec.x * 0.5 + 0.5) * cw;
        const sy = (-this.projVec.y * 0.5 + 0.5) * ch;
        r.labelEl.style.display = 'block';
        r.labelEl.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      } else {
        r.labelEl.style.display = 'none';
      }
    }

    // 6. Câmera pessoal estilo Fall Guys:
    // - Nos 5s de contagem regressiva: close centralizado NO SEU BONECO (e recua suavemente nos últimos 2s pro ângulo de jogo!)
    // - No jogo: segue o SEU boneco de perto pelos 10 andares, olhando levemente pra baixo pros próximos chãos!
    if (isIntro && this.localInit && this.view) {
      const msLeft = Math.max(0, this.view.deadline - serverNow);
      // Nos últimos 2s da contagem, faz transição suave do close (4.4/6.2) pro ângulo de corrida (8.4/9.2)!
      const pullT = msLeft < 2000 ? 1 - msLeft / 2000 : 0;
      const smooth = pullT * pullT * (3 - 2 * pullT);
      const camDy = 4.4 + smooth * 4.0;
      const camDz = 6.2 + smooth * 3.0;
      const lookDy = 1.0 - smooth * 1.3;
      const targetCam = new THREE.Vector3(this.lx, this.ly + camDy, this.lz + camDz);
      this.camera.position.lerp(targetCam, Math.min(1, dt * 6));
      this.camLookTarget.lerp(new THREE.Vector3(this.lx, this.ly + lookDy, this.lz), Math.min(1, dt * 7));
    } else if (this.lAlive && this.view?.status === 'playing') {
      const targetCam = new THREE.Vector3(this.lx, this.ly + 8.4, this.lz + 9.2);
      this.camera.position.lerp(targetCam, Math.min(1, dt * 6.5));
      this.camLookTarget.lerp(new THREE.Vector3(this.lx, this.ly - 0.35, this.lz), Math.min(1, dt * 7.5));
    } else {
      // Espectador / reveal: acompanha o sobrevivente mais alto de cima!
      const orbitX = Math.sin(this.clock * 0.35) * 2.5;
      const targetCam = new THREE.Vector3(focusX + orbitX, Math.max(4.5, focusY + 9.2), focusZ + 10.6);
      this.camera.position.lerp(targetCam, Math.min(1, dt * 3.2));
      this.camLookTarget.lerp(new THREE.Vector3(focusX, focusY - 0.4, focusZ), Math.min(1, dt * 4));
    }
    this.camera.lookAt(this.camLookTarget);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    for (const r of this.runners.values()) this.disposeRunner(r);
    this.runners.clear();
    this.tileGeo.dispose();
    this.tileMat.dispose();
    this.ringGeo.dispose();
    this.beaconMat.dispose();
    this.landingRingMat.dispose();
    this.towerMat.dispose();
    this.lavaTex.dispose();
    this.lavaMat.dispose();
    this.embers.geometry.dispose();
    (this.embers.material as THREE.Material).dispose();
    this.hereBadgeEl.remove();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
