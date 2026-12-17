// Modelos 3D articulados dos Monstros PvE e do BOSS DRAGÃO 3D VOADOR (Three.js puro, sem precisar de assets externos):
// - Lacaio Sombrio: fera ágil com chifres, garras e olhos brilhantes
// - Golem Colossal: brutamontes de rocha e magma com punhos gigantes que esmagam o chão
// - Dragão Infernal / Ancião: dragão 3D voando alto, batendo asas articuladas com membrana luminosa, cauda sinuosa e mandíbula abrindo para cuspir fogo!

import * as THREE from 'three';
import type { PveMonsterRole } from '../battle/pve';

export interface MonsterAnimParams {
  walking: boolean;
  attackProgress: number;
  attackCount?: number;
  castGlow: number;
  castProgress: number;
  hitFlash: number;
  stunned: boolean;
}

export interface HydraHeadParts {
  baseNeck: THREE.Group;
  midNeck: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  mouthGlow: THREE.Mesh;
  crestMat: THREE.MeshStandardMaterial;
  elementColor: number;
}

export interface MonsterRig {
  role: PveMonsterRole;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftWingInner?: THREE.Group;
  leftWingOuter?: THREE.Group;
  rightWingInner?: THREE.Group;
  rightWingOuter?: THREE.Group;
  neckPivot?: THREE.Group;
  jawPivot?: THREE.Group;
  mouthGlow?: THREE.Mesh;
  tailSegs?: THREE.Group[];
  /** Hidra de 3 cabeças elementais (Fogo, Gelo, Raio) com corpo brilhante reativo! */
  hydraHeads?: HydraHeadParts[];
  hydraBodyMat?: THREE.MeshStandardMaterial;
  hydraOrbitGroup?: THREE.Group;
  hydraTailLeft?: THREE.Group[];
  hydraTailRight?: THREE.Group[];
  flashMats: THREE.MeshStandardMaterial[];
  disposableMaterials: THREE.Material[];
  disposableGeometries: THREE.BufferGeometry[];
  /** Altura da barra de HP acima do solo (Dragão/Hidra são gigantes!). */
  barHeight: number;
}

let cachedHydraScaleTex: THREE.CanvasTexture | null = null;
let cachedHydraVeinTex: THREE.CanvasTexture | null = null;

/** Gera textura procedural de escamas metálicas hexagonais + mapa de veias bioluminescentes da Hidra! */
function getHydraTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  if (cachedHydraScaleTex && cachedHydraVeinTex) {
    return { map: cachedHydraScaleTex, emissiveMap: cachedHydraVeinTex };
  }
  const size = 256;
  const c1 = document.createElement('canvas');
  c1.width = size;
  c1.height = size;
  const ctx1 = c1.getContext('2d')!;

  const c2 = document.createElement('canvas');
  c2.width = size;
  c2.height = size;
  const ctx2 = c2.getContext('2d')!;

  // Base escura iridescente
  ctx1.fillStyle = '#0e1326';
  ctx1.fillRect(0, 0, size, size);
  ctx2.fillStyle = '#000000';
  ctx2.fillRect(0, 0, size, size);

  const r = 18;
  const stepX = r * 1.75;
  const stepY = r * 1.5;
  for (let row = -1; row < size / stepY + 2; row++) {
    for (let col = -1; col < size / stepX + 2; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
      const cy = row * stepY;

      // Escama sombreada com brilho metálico no topo
      const g = ctx1.createRadialGradient(cx, cy - r * 0.25, 2, cx, cy, r);
      g.addColorStop(0, '#334168');
      g.addColorStop(0.55, '#19223c');
      g.addColorStop(1, '#090d1a');
      ctx1.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * (r * 0.92);
        const py = cy + Math.sin(a) * (r * 0.92);
        if (k === 0) ctx1.moveTo(px, py);
        else ctx1.lineTo(px, py);
      }
      ctx1.closePath();
      ctx1.fillStyle = g;
      ctx1.fill();
      ctx1.strokeStyle = '#64748b';
      ctx1.lineWidth = 1.1;
      ctx1.stroke();

      // Veias luminosas entre as escamas (mapa emissivo que muda de cor conforme o elemento!)
      ctx2.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * (r * 0.95);
        const py = cy + Math.sin(a) * (r * 0.95);
        if (k === 0) ctx2.moveTo(px, py);
        else ctx2.lineTo(px, py);
      }
      ctx2.closePath();
      ctx2.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx2.lineWidth = 2.0;
      ctx2.stroke();

      // Ponto rúnico central brilhando em escamas alternadas
      if ((row + col) % 2 === 0) {
        ctx2.beginPath();
        ctx2.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx2.fillStyle = 'rgba(255,255,255,0.75)';
        ctx2.fill();
      }
    }
  }

  cachedHydraScaleTex = new THREE.CanvasTexture(c1);
  cachedHydraScaleTex.wrapS = THREE.RepeatWrapping;
  cachedHydraScaleTex.wrapT = THREE.RepeatWrapping;
  cachedHydraScaleTex.repeat.set(3, 3);

  cachedHydraVeinTex = new THREE.CanvasTexture(c2);
  cachedHydraVeinTex.wrapS = THREE.RepeatWrapping;
  cachedHydraVeinTex.wrapT = THREE.RepeatWrapping;
  cachedHydraVeinTex.repeat.set(3, 3);

  return { map: cachedHydraScaleTex, emissiveMap: cachedHydraVeinTex };
}

function makeWingMembraneGeo(pts: ReadonlyArray<[number, number, number]>): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array(pts.flat());
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createMonsterRig(role: PveMonsterRole, charId: string): MonsterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const disposableMaterials: THREE.Material[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const flashMats: THREE.MeshStandardMaterial[] = [];

  const trackMat = <T extends THREE.Material>(m: T, flash = false): T => {
    disposableMaterials.push(m);
    if (flash && m instanceof THREE.MeshStandardMaterial) flashMats.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };

  // ==================== 1. LACAIO SOMBRIO (ÁGIL) ====================
  if (role === 'minion') {
    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b1f54, roughness: 0.55, metalness: 0.25 }), true);
    const armorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e132b, roughness: 0.4, metalness: 0.65 }), true);
    const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b5c }));
    const clawMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.7, roughness: 0.25 }));

    const torso = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.42, 0)), skinMat);
    torso.position.y = 0.62;
    torso.scale.set(1.05, 1.15, 0.9);
    bodyPivot.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 12, 10)), skinMat);
    head.position.set(0, 1.06, 0.14);
    head.scale.set(1.0, 0.92, 1.15);
    bodyPivot.add(head);

    // Chifres curvos + olhos brilhantes
    const hornGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.36, 7));
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, armorMat);
      horn.position.set(side * 0.2, 1.32, 0.08);
      horn.rotation.set(-0.35, 0, -side * 0.45);
      bodyPivot.add(horn);

      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 8, 8)), eyeMat);
      eye.position.set(side * 0.12, 1.1, 0.41);
      bodyPivot.add(eye);
    }

    // Braços com garras incandescentes
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.46, 0.76, 0.05);
    const rightArm = new THREE.Group();
    rightArm.position.set(0.46, 0.76, 0.05);

    const armGeo = trackGeo(new THREE.CapsuleGeometry(0.11, 0.34, 4, 8));
    const clawGeo = trackGeo(new THREE.ConeGeometry(0.07, 0.32, 6));
    for (const [grp, s] of [
      [leftArm, -1],
      [rightArm, 1],
    ] as const) {
      const arm = new THREE.Mesh(armGeo, armorMat);
      arm.position.y = -0.2;
      arm.rotation.x = 0.45;
      grp.add(arm);
      const claw = new THREE.Mesh(clawGeo, clawMat);
      claw.position.set(0, -0.44, 0.16);
      claw.rotation.x = 1.25;
      grp.add(claw);
      const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.1, 0.24, 6)), armorMat);
      spike.position.set(s * 0.08, 0.12, 0);
      spike.rotation.z = -s * 0.6;
      grp.add(spike);
      bodyPivot.add(grp);
    }

    // Pernas
    const legGeo = trackGeo(new THREE.CapsuleGeometry(0.11, 0.26, 4, 8));
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, armorMat);
      leg.position.set(s * 0.2, 0.22, 0);
      bodyPivot.add(leg);
    }

    return {
      role,
      root,
      bodyPivot,
      leftArm,
      rightArm,
      flashMats,
      disposableMaterials,
      disposableGeometries,
      barHeight: 2.05,
    };
  }

  // ==================== 2. GOLEM COLOSSAL (TANQUE AoE) ====================
  if (role === 'golem') {
    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82, metalness: 0.22 }), true);
    const darkRockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.35 }), true);
    const magmaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff8c1a,
        emissive: 0xff5a00,
        emissiveIntensity: 1.5,
        roughness: 0.3,
      }),
    );

    // Tronco maciço de pedra com núcleo de magma brilhante
    const torso = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.76, 0)), stoneMat);
    torso.position.set(0, 1.12, 0);
    torso.scale.set(1.25, 1.12, 0.95);
    bodyPivot.add(torso);

    const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.32, 0)), magmaMat);
    core.position.set(0, 1.15, 0.56);
    bodyPivot.add(core);

    // Cabeça afundada entre ombros rochosos + visor incandescente
    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.44, 0.5)), darkRockMat);
    head.position.set(0, 1.76, 0.14);
    bodyPivot.add(head);

    const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.11, 0.08)), magmaMat);
    visor.position.set(0, 1.78, 0.38);
    bodyPivot.add(visor);

    // Ombreiras de cristal/magma + braços enormes de demolição
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.98, 1.38, 0.05);
    const rightArm = new THREE.Group();
    rightArm.position.set(0.98, 1.38, 0.05);

    for (const [grp, s] of [
      [leftArm, -1],
      [rightArm, 1],
    ] as const) {
      const shoulder = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.42, 0)), darkRockMat);
      shoulder.position.set(s * 0.06, 0.1, 0);
      grp.add(shoulder);

      const forearm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.82, 0.38)), stoneMat);
      forearm.position.set(s * 0.06, -0.45, 0.08);
      grp.add(forearm);

      const fist = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.36, 0)), darkRockMat);
      fist.position.set(s * 0.06, -0.92, 0.14);
      grp.add(fist);

      const knuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.28)), magmaMat);
      knuckle.position.set(s * 0.06, -1.04, 0.24);
      grp.add(knuckle);

      bodyPivot.add(grp);
    }

    // Pernas pilar
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.62, 0.4)), darkRockMat);
      leg.position.set(s * 0.38, 0.32, 0);
      bodyPivot.add(leg);
    }

    return {
      role,
      root,
      bodyPivot,
      leftArm,
      rightArm,
      flashMats,
      disposableMaterials,
      disposableGeometries,
      barHeight: 2.75,
    };
  }

  // ==================== 2B. MEGA BOSS: HIDRA ABISSAL DE 3 CABEÇAS (FOGO / GELO / RAIO) ====================
  if (role === 'hydra') {
    const tex = getHydraTextures();
    // Corpo com textura de escamas hexagonais + veias emissivas que MUDAM DE COR a cada elemento atacando!
    const hydraBodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4d7a,
        map: tex.map,
        emissive: new THREE.Color(0xff4d14),
        emissiveMap: tex.emissiveMap,
        emissiveIntensity: 1.45,
        roughness: 0.28,
        metalness: 0.62,
      }),
      true,
    );
    const obsidianMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.35,
        metalness: 0.78,
      }),
      true,
    );
    const fangMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.35 }));

    // Corpo colossal escamado (muito maior e mais largo que o Dragão!)
    const mainTorso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.38, 22, 16)), hydraBodyMat);
    mainTorso.position.set(0, 1.25, -0.1);
    mainTorso.scale.set(1.38, 1.02, 1.48);
    bodyPivot.add(mainTorso);

    // Carapaça dorsal de obsidiana com espinhos colossais
    const carapace = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.18, 1)), obsidianMat);
    carapace.position.set(0, 1.72, -0.35);
    carapace.scale.set(1.3, 0.72, 1.22);
    bodyPivot.add(carapace);

    const dorsalSpikeGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.85, 5));
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(dorsalSpikeGeo, obsidianMat);
      sp.position.set((i % 2 === 0 ? -1 : 1) * 0.42, 2.28 - i * 0.08, 0.4 - i * 0.36);
      sp.rotation.x = -0.42;
      bodyPivot.add(sp);
    }

    // 4 patas musculosas fincadas na arena
    for (const [sx, sz] of [
      [-1.45, 0.75],
      [1.45, 0.75],
      [-1.35, -0.95],
      [1.35, -0.95],
    ] as const) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.32, 0.88, 6, 10)), hydraBodyMat);
      leg.position.set(sx, 0.62, sz);
      leg.rotation.z = sx > 0 ? -0.32 : 0.32;
      bodyPivot.add(leg);
      const foot = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.38, 0)), obsidianMat);
      foot.position.set(sx * 1.08, 0.2, sz + 0.14);
      bodyPivot.add(foot);
    }

    // 3 PESCOÇOS + 3 CABEÇAS ELEMENTAIS INDEPENDENTES:
    // [0] Esquerda = 🔥 FOGO | [1] Direita = ❄️ GELO | [2] Centro (mais alta!) = ⚡ RAIO
    const headSpecs: ReadonlyArray<{ x: number; y: number; z: number; yaw: number; heightScale: number; col: number }> = [
      { x: -1.15, y: 1.75, z: 0.95, yaw: -0.26, heightScale: 0.96, col: 0xff4d14 },
      { x: 1.15, y: 1.75, z: 0.95, yaw: 0.26, heightScale: 0.96, col: 0x38f2ff },
      { x: 0, y: 2.05, z: 1.15, yaw: 0, heightScale: 1.16, col: 0xc084fc },
    ];

    const hydraHeads: HydraHeadParts[] = [];
    for (const spec of headSpecs) {
      const crestMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: spec.col,
          emissive: spec.col,
          emissiveIntensity: 1.35,
          roughness: 0.22,
          metalness: 0.4,
        }),
      );
      const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const mouthMat = trackMat(new THREE.MeshBasicMaterial({ color: spec.col, transparent: true, opacity: 0.94 }));

      const baseNeck = new THREE.Group();
      baseNeck.position.set(spec.x, spec.y, spec.z);
      baseNeck.rotation.y = spec.yaw;
      bodyPivot.add(baseNeck);

      const n1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.44, 1.12 * spec.heightScale, 10)), hydraBodyMat);
      n1.position.set(0, 0.52 * spec.heightScale, 0.22);
      n1.rotation.x = 0.36;
      baseNeck.add(n1);

      const midNeck = new THREE.Group();
      midNeck.position.set(0, 1.02 * spec.heightScale, 0.42);
      baseNeck.add(midNeck);

      const n2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.32, 0.96 * spec.heightScale, 10)), hydraBodyMat);
      n2.position.set(0, 0.45 * spec.heightScale, 0.25);
      n2.rotation.x = 0.55;
      midNeck.add(n2);

      // Crista dorsal luminosa no pescoço
      for (let f = 0; f < 3; f++) {
        const fin = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.44, 4)), crestMat);
        fin.position.set(0, (0.25 + f * 0.3) * spec.heightScale, -0.08 + f * 0.12);
        fin.rotation.x = -0.85;
        midNeck.add(fin);
      }

      const head = new THREE.Group();
      head.position.set(0, 0.88 * spec.heightScale, 0.56);
      midNeck.add(head);

      const skull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.42, 0.86)), hydraBodyMat);
      skull.position.set(0, 0.08, 0.26);
      head.add(skull);

      const snout = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.34, 0.82, 6)), obsidianMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.05, 0.86);
      head.add(snout);

      // Leque/franja elemental brilhante atrás de cada cabeça + chifres + presas + olhos!
      for (const s of [-1, 1]) {
        const frill = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.72, 4)), crestMat);
        frill.position.set(s * 0.38, 0.22, -0.05);
        frill.rotation.set(-0.75, 0, -s * 0.65);
        head.add(frill);

        const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.08, 0.66, 6)), fangMat);
        horn.position.set(s * 0.22, 0.34, -0.1);
        horn.rotation.set(-1.1, 0, -s * 0.25);
        head.add(horn);

        const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 8, 8)), eyeMat);
        eye.position.set(s * 0.26, 0.16, 0.52);
        head.add(eye);

        const fang = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.045, 0.22, 5)), fangMat);
        fang.position.set(s * 0.18, -0.1, 0.74);
        fang.rotation.x = Math.PI;
        head.add(fang);
      }

      const jaw = new THREE.Group();
      jaw.position.set(0, -0.1, 0.24);
      head.add(jaw);

      const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.16, 0.76)), obsidianMat);
      lower.position.set(0, -0.06, 0.36);
      jaw.add(lower);

      const mouthGlow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.26, 10, 10)), mouthMat);
      mouthGlow.position.set(0, 0.04, 0.45);
      mouthGlow.scale.set(0.95, 0.75, 1.35);
      mouthGlow.visible = false;
      jaw.add(mouthGlow);

      hydraHeads.push({ baseNeck, midNeck, head, jaw, mouthGlow, crestMat, elementColor: spec.col });
    }

    // 3 Cristais Elementais orbitando o corpo da Hidra (Fogo, Gelo, Raio!)
    const hydraOrbitGroup = new THREE.Group();
    hydraOrbitGroup.position.set(0, 2.35, 0);
    bodyPivot.add(hydraOrbitGroup);
    const orbitColors = [0xff4d14, 0x38f2ff, 0xc084fc];
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const orbMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: orbitColors[i],
          emissive: orbitColors[i],
          emissiveIntensity: 1.8,
          roughness: 0.15,
        }),
      );
      const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.28, 0)), orbMat);
      crystal.position.set(Math.cos(ang) * 2.35, 0, Math.sin(ang) * 2.35);
      crystal.scale.set(0.85, 1.55, 0.85);
      hydraOrbitGroup.add(crystal);
    }

    // Cauda dupla bifurcada serpenteando atrás
    const buildHydraTail = (side: -1 | 1) => {
      const segs: THREE.Group[] = [];
      let parent: THREE.Object3D = bodyPivot;
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Group();
        seg.position.set(i === 0 ? side * 0.52 : 0, i === 0 ? 0.85 : -0.05, i === 0 ? -1.75 : -0.58);
        if (i === 0) seg.rotation.y = side * 0.35;
        const r = Math.max(0.12, 0.36 - i * 0.065);
        const m = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r * 0.82, r, 0.64, 8)), hydraBodyMat);
        m.rotation.x = Math.PI / 2;
        m.position.z = -0.3;
        seg.add(m);
        parent.add(seg);
        segs.push(seg);
        parent = seg;
      }
      return segs;
    };
    const hydraTailLeft = buildHydraTail(-1);
    const hydraTailRight = buildHydraTail(1);

    return {
      role,
      root,
      bodyPivot,
      hydraHeads,
      hydraBodyMat,
      hydraOrbitGroup,
      hydraTailLeft,
      hydraTailRight,
      flashMats,
      disposableMaterials,
      disposableGeometries,
      barHeight: 4.85,
    };
  }

  // ==================== 3. BOSS DRAGÃO 3D VOADOR (INFERNAL / ANCIÃO) ====================
  const isElder = /-s([5-9]|\d{2,})$/.test(charId);
  const scalePrimary = isElder ? 0x2e1065 : 0x7f1d1d;
  const scaleArmor = isElder ? 0x0f172a : 0x29151a;
  const bellyCol = isElder ? 0xf59e0b : 0xf97316;
  const flameCol = isElder ? 0x38f2ff : 0xff5a14;
  const wingMemCol = isElder ? 0xa855f7 : 0xdc2626;

  const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: scalePrimary, roughness: 0.42, metalness: 0.38 }), true);
  const armorMat = trackMat(new THREE.MeshStandardMaterial({ color: scaleArmor, roughness: 0.35, metalness: 0.65 }), true);
  const bellyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: bellyCol, emissive: bellyCol, emissiveIntensity: 0.55, roughness: 0.35 }),
    true,
  );
  const hornMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.32, metalness: 0.3 }));
  const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: isElder ? 0x67e8f9 : 0xffe45e }));
  const mouthMat = trackMat(new THREE.MeshBasicMaterial({ color: flameCol, transparent: true, opacity: 0.92 }));
  const membraneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: wingMemCol,
      emissive: flameCol,
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
    true,
  );

  // Eleva todo o corpo do Dragão para voar majestosamente acima do tabuleiro!
  bodyPivot.position.y = 2.05;
  if (isElder) bodyPivot.scale.setScalar(1.14);

  // Tronco alongado + peitoral incandescente
  const chest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.72, 16, 12)), bodyMat);
  chest.scale.set(0.92, 0.88, 1.55);
  bodyPivot.add(chest);

  const belly = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.58, 12, 10)), bellyMat);
  belly.position.set(0, -0.22, 0.12);
  belly.scale.set(0.78, 0.65, 1.38);
  bodyPivot.add(belly);

  // Espinhos dorsais ao longo das costas
  const spineGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.42, 5));
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(spineGeo, armorMat);
    sp.position.set(0, 0.62 - i * 0.04, 0.55 - i * 0.38);
    sp.rotation.x = -0.45;
    bodyPivot.add(sp);
  }

  // Garras / patas recolhidas em voo
  for (const s of [-1, 1]) {
    const clawLeg = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.14, 0.42, 4, 8)), armorMat);
    clawLeg.position.set(s * 0.48, -0.52, 0.25);
    clawLeg.rotation.set(0.55, 0, s * 0.25);
    bodyPivot.add(clawLeg);

    const hindLeg = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.16, 0.46, 4, 8)), bodyMat);
    hindLeg.position.set(s * 0.52, -0.46, -0.52);
    hindLeg.rotation.set(-0.4, 0, s * 0.2);
    bodyPivot.add(hindLeg);
  }

  // Pescoço articulado + Cabeça feroz + Chifres + Mandíbula que abre para cuspir fogo!
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.28, 0.88);
  bodyPivot.add(neckPivot);

  const neck1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.38, 0.78, 10)), bodyMat);
  neck1.position.set(0, 0.32, 0.24);
  neck1.rotation.x = 0.52;
  neckPivot.add(neck1);

  const headGrp = new THREE.Group();
  headGrp.position.set(0, 0.68, 0.58);
  neckPivot.add(headGrp);

  const skull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.4, 0.76)), bodyMat);
  skull.position.set(0, 0.08, 0.22);
  headGrp.add(skull);

  const snout = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.72, 6)), armorMat);
  snout.position.set(0, 0.04, 0.78);
  snout.rotation.x = Math.PI / 2;
  headGrp.add(snout);

  // Chifres grandes curvados para trás + olhos incandescentes
  const dHornGeo = trackGeo(new THREE.ConeGeometry(0.09, 0.78, 7));
  for (const s of [-1, 1]) {
    const h1 = new THREE.Mesh(dHornGeo, hornMat);
    h1.position.set(s * 0.24, 0.36, -0.14);
    h1.rotation.set(-1.05, 0, -s * 0.32);
    headGrp.add(h1);

    const h2 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.06, 0.42, 6)), hornMat);
    h2.position.set(s * 0.3, 0.14, -0.05);
    h2.rotation.set(-1.15, 0, -s * 0.62);
    headGrp.add(h2);

    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 8, 8)), eyeMat);
    eye.position.set(s * 0.24, 0.16, 0.46);
    headGrp.add(eye);
  }

  // Mandíbula inferior articulada + núcleo flamejante dentro da boca!
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.08, 0.26);
  headGrp.add(jawPivot);

  const lowerJaw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.15, 0.68)), armorMat);
  lowerJaw.position.set(0, -0.06, 0.32);
  jawPivot.add(lowerJaw);

  const mouthGlow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 10)), mouthMat);
  mouthGlow.position.set(0, 0.02, 0.42);
  mouthGlow.scale.set(0.9, 0.7, 1.3);
  mouthGlow.visible = false;
  jawPivot.add(mouthGlow);

  // ASAS GIGANTES ARTICULADAS (braço interno + ponta externa com membrana translúcida!)
  const buildWing = (side: -1 | 1) => {
    const inner = new THREE.Group();
    inner.position.set(side * 0.56, 0.34, 0.24);
    bodyPivot.add(inner);

    const bone1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.12, 1.48, 8)), armorMat);
    bone1.rotation.z = side * (Math.PI / 2 - 0.15);
    bone1.position.set(side * 0.72, 0.1, -0.06);
    inner.add(bone1);

    // Membrana interna da asa
    const memInnerGeo = trackGeo(
      makeWingMembraneGeo([
        [0, 0, 0.12],
        [side * 1.42, 0.2, -0.14],
        [side * 1.15, -0.08, -1.35],
        [0, 0, 0.12],
        [side * 1.15, -0.08, -1.35],
        [0, -0.1, -1.12],
      ]),
    );
    inner.add(new THREE.Mesh(memInnerGeo, membraneMat));

    const outer = new THREE.Group();
    outer.position.set(side * 1.42, 0.2, -0.14);
    inner.add(outer);

    const bone2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.09, 1.56, 7)), armorMat);
    bone2.rotation.z = side * (Math.PI / 2 + 0.12);
    bone2.position.set(side * 0.74, -0.08, -0.16);
    outer.add(bone2);

    // Garra na dobra da asa
    const wingClaw = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.07, 0.32, 6)), hornMat);
    wingClaw.position.set(0, 0.12, 0.14);
    wingClaw.rotation.x = 0.85;
    outer.add(wingClaw);

    // Membrana externa pontuda da asa
    const memOuterGeo = trackGeo(
      makeWingMembraneGeo([
        [0, 0, 0],
        [side * 1.52, -0.18, -0.34],
        [side * 0.92, -0.22, -1.48],
        [0, 0, 0],
        [side * 0.92, -0.22, -1.48],
        [-side * 0.26, -0.26, -1.2],
      ]),
    );
    outer.add(new THREE.Mesh(memOuterGeo, membraneMat));

    return { inner, outer };
  };

  const lw = buildWing(-1);
  const rw = buildWing(1);

  // Cauda articulada de 5 segmentos com ponta em lança
  const tailSegs: THREE.Group[] = [];
  let tailParent: THREE.Object3D = bodyPivot;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? -0.06 : -0.03, i === 0 ? -1.02 : -0.46);
    const r = Math.max(0.09, 0.32 - i * 0.052);
    const mesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r * 0.82, r, 0.52, 8)), i % 2 === 0 ? bodyMat : armorMat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.z = -0.24;
    seg.add(mesh);
    if (i === 4) {
      const tip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.2, 0.58, 4)), bellyMat);
      tip.rotation.x = -Math.PI / 2;
      tip.position.z = -0.62;
      seg.add(tip);
    }
    tailParent.add(seg);
    tailSegs.push(seg);
    tailParent = seg;
  }

  return {
    role,
    root,
    bodyPivot,
    leftWingInner: lw.inner,
    leftWingOuter: lw.outer,
    rightWingInner: rw.inner,
    rightWingOuter: rw.outer,
    neckPivot,
    jawPivot,
    mouthGlow,
    tailSegs,
    flashMats,
    disposableMaterials,
    disposableGeometries,
    barHeight: isElder ? 4.35 : 4.05,
  };
}

/** Anima em 60fps o Lacaio, o Golem Colossal ou o Dragão 3D voador (bater de asas, bafo de fogo e hit flash). */
export function animateMonsterRig(rig: MonsterRig, time: number, phaseOffset: number, p: MonsterAnimParams) {
  const t = time + phaseOffset * 0.37;

  // Hit flash branco ao tomar dano (pula o hydraBodyMat pois a Hidra tem brilho elemental próprio!)
  const flash = p.hitFlash > 0 ? Math.min(1, p.hitFlash * 4.5) : 0;
  for (const m of rig.flashMats) {
    if (m === rig.hydraBodyMat) continue;
    if (flash > 0.01) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = flash * 0.75;
    } else if (m.emissive.getHex() === 0xffffff) {
      m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
    }
  }

  // ==================== HIDRA DE 3 CABEÇAS ELEMENTAIS ====================
  if (rig.role === 'hydra' && rig.hydraHeads && rig.hydraBodyMat) {
    const casting = p.castGlow > 0.02;
    const atkCount = p.attackCount ?? 0;
    // Mapeia ataque atual para a cabeça ativa: 1 -> Fogo [0], 2 -> Gelo [1], 0 -> Raio [2]
    const activeIdx = atkCount === 0 ? Math.floor(t * 0.65) % 3 : atkCount % 3 === 1 ? 0 : atkCount % 3 === 2 ? 1 : 2;
    const elemColors = [0xff4d14, 0x38f2ff, 0xc084fc];

    // Corpo inteiro brilha na cor do elemento que atacou (e cicla prismático Fogo -> Gelo -> Raio na Ultimate!)
    if (casting) {
      const prismIdx = Math.floor(t * 10) % 3;
      rig.hydraBodyMat.emissive.setHex(elemColors[prismIdx]);
      rig.hydraBodyMat.emissiveIntensity = 2.6 + Math.sin(t * 24) * 0.6;
    } else if (flash > 0.05) {
      rig.hydraBodyMat.emissive.setHex(0xffffff);
      rig.hydraBodyMat.emissiveIntensity = 1.9;
    } else {
      rig.hydraBodyMat.emissive.setHex(elemColors[activeIdx]);
      const attackSurge = p.attackProgress > 0 ? Math.sin(p.attackProgress * Math.PI) * 1.45 : 0;
      rig.hydraBodyMat.emissiveIntensity = 1.15 + Math.sin(t * 3.5) * 0.25 + attackSurge;
    }

    // Respiração pesada do corpo
    rig.bodyPivot.position.y = Math.sin(t * 2.4) * 0.06;
    rig.bodyPivot.rotation.z = p.stunned ? Math.sin(t * 16) * 0.1 : Math.sin(t * 1.4) * 0.03;

    // Cristais elementais orbitando (aceleram muito na Ultimate!)
    if (rig.hydraOrbitGroup) {
      rig.hydraOrbitGroup.rotation.y = t * (casting ? 5.6 : 1.35);
      rig.hydraOrbitGroup.position.y = 2.35 + Math.sin(t * 3.1) * 0.16;
    }

    // Animação independente dos 3 pescoços/cabeças + bote da cabeça elemental ativa!
    for (let i = 0; i < rig.hydraHeads.length; i++) {
      const h = rig.hydraHeads[i];
      const phase = t * (2.6 + i * 0.35) + i * 2.1;
      const isStriking = !casting && i === activeIdx && p.attackProgress > 0.05;
      const strikeCurve = isStriking ? Math.sin(p.attackProgress * Math.PI) : 0;
      const castRear = casting ? Math.sin(p.castProgress * Math.PI) : 0;

      h.baseNeck.rotation.x = Math.sin(phase) * 0.14 + strikeCurve * 0.42 - castRear * 0.35;
      h.baseNeck.rotation.z = Math.cos(phase * 0.85) * 0.14;
      h.midNeck.rotation.x = Math.cos(phase * 1.1) * 0.12 + strikeCurve * 0.38 + castRear * 0.48;
      h.midNeck.rotation.y = Math.sin(phase * 0.9) * 0.18;
      h.head.rotation.x = -0.1 + strikeCurve * 0.25 + castRear * 0.2;

      const mouthOpen = Math.max(strikeCurve * 0.82, castRear * 0.95);
      h.jaw.rotation.x = 0.08 + mouthOpen * 0.72;
      h.mouthGlow.visible = mouthOpen > 0.22;
      if (h.mouthGlow.visible) {
        const s = 0.85 + mouthOpen * 0.8 + Math.sin(t * 28 + i) * 0.12;
        h.mouthGlow.scale.set(s, s * 0.8, s * 1.4);
      }
      h.crestMat.emissiveIntensity = casting ? 2.8 : isStriking ? 2.5 : i === activeIdx ? 1.7 : 0.75;
    }

    // Caudas duplas chicoteando atrás
    const animateTail = (segs: THREE.Group[] | undefined, sign: number) => {
      if (!segs) return;
      for (let i = 0; i < segs.length; i++) {
        segs[i].rotation.y = (i === 0 ? sign * 0.35 : 0) + Math.sin(t * 3.4 - i * 0.7 + sign) * (0.22 + i * 0.05);
      }
    };
    animateTail(rig.hydraTailLeft, -1);
    animateTail(rig.hydraTailRight, 1);
    return;
  }

  if (rig.role === 'dragon') {
    const casting = p.castGlow > 0.02;
    const flapSpeed = casting ? 9.5 : 4.3;
    const flapAmp = casting ? 0.68 : 0.48;
    const flap = Math.sin(t * flapSpeed);
    const tipWave = Math.sin(t * flapSpeed - 0.78);

    // Paira no ar subindo/descendo com o bater das asas (sobe mais ao soltar Bafo Infernal!)
    const castLift = casting ? Math.sin(p.castProgress * Math.PI) * 0.62 : 0;
    rig.bodyPivot.position.y = 2.05 - flap * 0.24 + castLift;
    rig.bodyPivot.rotation.x = casting ? -0.14 + Math.sin(p.castProgress * Math.PI) * 0.28 : Math.sin(t * 2.1) * 0.05;
    rig.bodyPivot.rotation.z = p.stunned ? Math.sin(t * 16) * 0.14 : Math.sin(t * 1.9) * 0.06;

    // Asas batendo de forma orgânica (dobra externa acompanha com leve atraso)
    if (rig.leftWingInner && rig.rightWingInner && rig.leftWingOuter && rig.rightWingOuter) {
      rig.leftWingInner.rotation.z = -0.12 - flap * flapAmp;
      rig.rightWingInner.rotation.z = 0.12 + flap * flapAmp;
      rig.leftWingOuter.rotation.z = -0.18 - tipWave * (flapAmp * 0.75);
      rig.rightWingOuter.rotation.z = 0.18 + tipWave * (flapAmp * 0.75);
    }

    // Pescoço e mandíbula: recua para inspirar e abre a boca brilhando fogo ao atacar / soltar Bafo Infernal!
    const atkOpen = p.attackProgress > 0.15 && p.attackProgress < 0.78 ? Math.sin(((p.attackProgress - 0.15) / 0.63) * Math.PI) : 0;
    const castOpen = casting ? (p.castProgress < 0.22 ? p.castProgress / 0.22 : Math.sin(Math.min(1, (p.castProgress - 0.15) / 0.85) * Math.PI)) : 0;
    const fireOpen = Math.max(atkOpen * 0.65, castOpen);

    if (rig.neckPivot) {
      const inhale = casting && p.castProgress < 0.24 ? -0.45 * (p.castProgress / 0.24) : 0;
      rig.neckPivot.rotation.x = inhale + fireOpen * 0.38 + Math.sin(t * 2.6) * 0.06;
    }
    if (rig.jawPivot) {
      rig.jawPivot.rotation.x = 0.08 + fireOpen * 0.72;
    }
    if (rig.mouthGlow) {
      rig.mouthGlow.visible = fireOpen > 0.22;
      if (rig.mouthGlow.visible) {
        const s = 0.85 + fireOpen * 0.75 + Math.sin(t * 28) * 0.12;
        rig.mouthGlow.scale.set(s, s * 0.8, s * 1.35);
      }
    }

    // Cauda serpenteando no ar
    if (rig.tailSegs) {
      for (let i = 0; i < rig.tailSegs.length; i++) {
        rig.tailSegs[i].rotation.y = Math.sin(t * 3.1 - i * 0.65) * (0.18 + i * 0.04);
        rig.tailSegs[i].rotation.x = Math.cos(t * 2.2 - i * 0.5) * 0.07;
      }
    }
    return;
  }

  // Lacaio & Golem
  const walkBob = p.walking ? Math.abs(Math.sin(t * 10)) * 0.16 : Math.sin(t * 3.2) * 0.04;
  rig.bodyPivot.position.y = walkBob;
  rig.bodyPivot.rotation.z = p.stunned ? Math.sin(t * 18) * 0.15 : p.walking ? Math.sin(t * 10) * 0.07 : 0;

  const casting = p.castGlow > 0.02;
  const slam = casting
    ? p.castProgress < 0.35
      ? -(p.castProgress / 0.35) * 1.55
      : -1.55 + Math.min(1, (p.castProgress - 0.35) / 0.25) * 2.35
    : 0;
  const swing = p.attackProgress > 0 ? Math.sin(p.attackProgress * Math.PI) * 1.45 : 0;

  if (rig.leftArm && rig.rightArm) {
    if (casting) {
      rig.leftArm.rotation.x = slam;
      rig.rightArm.rotation.x = slam;
      rig.bodyPivot.rotation.x = p.castProgress > 0.35 && p.castProgress < 0.75 ? 0.24 : -0.12;
    } else if (swing > 0.01) {
      rig.leftArm.rotation.x = -swing * 0.5;
      rig.rightArm.rotation.x = -swing;
      rig.bodyPivot.rotation.x = swing * 0.12;
    } else {
      rig.leftArm.rotation.x = Math.sin(t * (p.walking ? 10 : 2.8)) * (p.walking ? 0.45 : 0.1);
      rig.rightArm.rotation.x = -Math.sin(t * (p.walking ? 10 : 2.8)) * (p.walking ? 0.45 : 0.1);
      rig.bodyPivot.rotation.x = 0;
    }
  }
}

export function disposeMonsterRig(rig: MonsterRig) {
  for (const m of rig.disposableMaterials) m.dispose();
  for (const g of rig.disposableGeometries) g.dispose();
}
