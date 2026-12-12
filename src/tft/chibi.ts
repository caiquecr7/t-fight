// Construtor de Bonequinhos 3D Chibi / RPG Articulados:
// - Proporções altas e legíveis na câmera 45°: pernas + botas articuladas, cinto dourado, tronco/armadura viva,
//   braços abertos com luvas e armas grandes bem visíveis ao lado do corpo!
// - Cabeça em medalhão redondo 3D acima dos ombros (não tampa o corpinho!) com a foto do meme nítida + borda do time.
// - 100% geometrias estáticas e materiais compartilhados → 60 FPS cravados!

import * as THREE from 'three';
import type { Character } from '../engine/characters';
import { tierOf, type ClassId, type Tier } from '../engine/classes';
import { initials } from '../ui/field';
import { imageFor } from '../ui/images';
import type { TeamSide } from './engine';

const CLASS_HEX_COLOR: Record<ClassId, string> = {
  tanque: '#38bdf8',
  guerreiro: '#ff6b4a',
  assassino: '#c084fc',
  mago: '#22d3ee',
  curandeiro: '#4ade80',
};

const TIER_FRAME_CSS: Record<Tier, string> = {
  tirica: '#94a3b8',
  comum: '#4ade80',
  raro: '#fb923c',
  lendario: '#ffd43b',
};

// ============================================================================
// 1. Textura Circular da Cabeça com a Foto do Meme (cacheada por charId:team)
// ============================================================================

const headTexCache = new Map<string, THREE.CanvasTexture>();

function getMemeHeadTexture(char: Character, team: TeamSide): THREE.CanvasTexture {
  const key = `head:${char.id}:${team}`;
  const existing = headTexCache.get(key);
  if (existing) return existing;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const tier = tierOf(char.ovr);
  const tierColor = TIER_FRAME_CSS[tier];
  const teamBorder = team === 0 ? '#38bdf8' : '#ff3b5c';
  const clsColor = CLASS_HEX_COLOR[char.classe];

  const draw = (img?: HTMLImageElement) => {
    const h = size / 2;
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(h, h, h - 10, 0, Math.PI * 2);
    ctx.clip();

    if (img && img.naturalWidth > 0) {
      const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const ht = img.naturalHeight * scale;
      ctx.drawImage(img, (size - w) / 2, (size - ht) / 2, w, ht);
    } else {
      ctx.fillStyle = '#1e1633';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = clsColor;
      ctx.font = '900 84px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials(char.nome), h, h);
    }
    ctx.restore();

    // Borda externa grossa na cor do TIME (Azul aliado / Vermelho inimigo)
    ctx.strokeStyle = teamBorder;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(h, h, h - 8, 0, Math.PI * 2);
    ctx.stroke();

    // Filete interno na cor da raridade (sem número tampando o rosto do meme!)
    ctx.strokeStyle = tierColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(h, h, h - 17, 0, Math.PI * 2);
    ctx.stroke();
  };

  draw();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  headTexCache.set(key, tex);

  const src = imageFor(char.id);
  if (src) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      draw(img);
      tex.needsUpdate = true;
    };
    img.src = src;
  }

  return tex;
}

/** Material cacheado do número OVR (estilo número de camisa/brasão na frente e costas do corpo!). */
const ovrMatCache = new Map<number, THREE.MeshBasicMaterial>();
function getOvrBadgeMat(ovr: number): THREE.MeshBasicMaterial {
  const existing = ovrMatCache.get(ovr);
  if (existing) return existing;

  const tier = tierOf(ovr);
  const tierColor = TIER_FRAME_CSS[tier];
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 96);
  ctx.fillStyle = 'rgba(8, 13, 26, 0.92)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 112, 80, 18);
  ctx.fill();
  ctx.strokeStyle = tierColor;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = tier === 'lendario' ? '#ffe45e' : '#ffffff';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(ovr), 64, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  ovrMatCache.set(ovr, mat);
  return mat;
}

// ============================================================================
// 2. Geometrias & Materiais Estáticos Compartilhados (cores vivas e legíveis!)
// ============================================================================

const GEO = {
  // Cabeça medalhão 3D (proporcionada para NÃO cobrir o corpo na câmera 45°!)
  headDisc: (() => {
    const g = new THREE.CylinderGeometry(0.47, 0.47, 0.13, 28);
    g.rotateX(Math.PI / 2);
    return g;
  })(),
  headFace: new THREE.CircleGeometry(0.46, 28),
  ovrPlate: new THREE.PlaneGeometry(0.32, 0.24),
  neck: new THREE.CylinderGeometry(0.11, 0.14, 0.18, 10),

  // Pernas articuladas + Botas (estilo bonequinho RPG!)
  leg: new THREE.CapsuleGeometry(0.085, 0.28, 4, 8),
  boot: new THREE.BoxGeometry(0.19, 0.14, 0.28),

  // Tronco + Cinto + Faixa peitoral + Ombreiras
  torso: new THREE.CylinderGeometry(0.25, 0.22, 0.56, 12),
  torsoTank: new THREE.CylinderGeometry(0.32, 0.27, 0.58, 10),
  robeSkirt: new THREE.CylinderGeometry(0.22, 0.36, 0.42, 12),
  belt: new THREE.CylinderGeometry(0.255, 0.255, 0.1, 12),
  beltBuckle: new THREE.BoxGeometry(0.13, 0.12, 0.08),
  chestPlate: new THREE.BoxGeometry(0.36, 0.3, 0.28),
  pauldron: new THREE.SphereGeometry(0.16, 10, 8),
  arm: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
  hand: new THREE.SphereGeometry(0.1, 10, 8),
  cape: new THREE.BoxGeometry(0.56, 0.72, 0.06),

  // Armas GRANDES e bem visíveis ao lado do corpo!
  // Tanque: Escudão torre + Martelo de guerra
  towerShield: new THREE.BoxGeometry(0.56, 0.74, 0.09),
  shieldCrossV: new THREE.BoxGeometry(0.12, 0.56, 0.12),
  shieldCrossH: new THREE.BoxGeometry(0.42, 0.12, 0.12),
  hammerHandle: new THREE.CylinderGeometry(0.038, 0.038, 0.85, 8),
  hammerHead: new THREE.BoxGeometry(0.32, 0.22, 0.22),

  // Guerreiro: Espadão gigante
  swordBlade: new THREE.BoxGeometry(0.14, 1.05, 0.05),
  swordTip: new THREE.ConeGeometry(0.095, 0.22, 4),
  swordGuard: new THREE.BoxGeometry(0.36, 0.08, 0.1),
  swordHandle: new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8),

  // Assassino: Adagas duplas neon alongadas
  daggerBlade: new THREE.ConeGeometry(0.075, 0.62, 4),
  daggerGuard: new THREE.BoxGeometry(0.18, 0.05, 0.07),

  // Mago: Chapéu com faixa dourada + Cajado longo com cristal brilhante
  wizardBrim: new THREE.CylinderGeometry(0.42, 0.45, 0.05, 16),
  wizardBand: new THREE.CylinderGeometry(0.27, 0.29, 0.09, 14),
  wizardCone: new THREE.ConeGeometry(0.27, 0.48, 14),
  staffShaft: new THREE.CylinderGeometry(0.038, 0.044, 1.35, 8),
  staffOrb: new THREE.OctahedronGeometry(0.18, 1),

  // Curandeiro: Auréola + Báculo sagrado
  healerHalo: (() => {
    const g = new THREE.TorusGeometry(0.28, 0.04, 8, 20);
    g.rotateX(Math.PI / 2);
    return g;
  })(),
  crossBar: new THREE.BoxGeometry(0.36, 0.085, 0.085),
  crossVert: new THREE.BoxGeometry(0.085, 0.36, 0.085),
};

const MAT = {
  steel: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x475569, emissiveIntensity: 0.22, roughness: 0.22, metalness: 0.8 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.35, roughness: 0.24, metalness: 0.85 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x92400e, emissive: 0x451a03, emissiveIntensity: 0.2, roughness: 0.65, metalness: 0.1 }),
  boots: new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x0f172a, emissiveIntensity: 0.25, roughness: 0.5, metalness: 0.3 }),
  pants: new THREE.MeshStandardMaterial({ color: 0x475569, emissive: 0x1e293b, emissiveIntensity: 0.2, roughness: 0.6, metalness: 0.15 }),
  glove: new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0x78350f, emissiveIntensity: 0.15, roughness: 0.5, metalness: 0.1 }),

  // Cores bem vivas e iluminadas para o corpinho destacar bastante no fundo verde da floresta!
  tankArmor: new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.6 }),
  tankTrim: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.22, metalness: 0.5 }),

  warriorArmor: new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.38, roughness: 0.32, metalness: 0.45 }),
  warriorTrim: new THREE.MeshStandardMaterial({ color: 0xff7b54, emissive: 0xc2410c, emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.45 }),

  assassinCloak: new THREE.MeshStandardMaterial({ color: 0x6d28d9, emissive: 0x4c1d95, emissiveIntensity: 0.42, roughness: 0.45, metalness: 0.25 }),
  assassinNeon: new THREE.MeshStandardMaterial({ color: 0xf0abfc, emissive: 0xd946ef, emissiveIntensity: 1.0, roughness: 0.15, metalness: 0.3 }),

  mageRobe: new THREE.MeshStandardMaterial({ color: 0x0891b2, emissive: 0x0e7490, emissiveIntensity: 0.42, roughness: 0.4, metalness: 0.2 }),
  mageHat: new THREE.MeshStandardMaterial({ color: 0x312e81, emissive: 0x1e1b4b, emissiveIntensity: 0.35, roughness: 0.45, metalness: 0.2 }),
  mageCrystal: new THREE.MeshBasicMaterial({ color: 0x38f2ff }),

  healerRobe: new THREE.MeshStandardMaterial({ color: 0xe2f7eb, emissive: 0x10b981, emissiveIntensity: 0.22, roughness: 0.4, metalness: 0.1 }),
  healerTrim: new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.38, roughness: 0.35, metalness: 0.2 }),
  healerLight: new THREE.MeshBasicMaterial({ color: 0x86efac }),
  healerGold: new THREE.MeshBasicMaterial({ color: 0xffe45e }),
};

// ============================================================================
// 3. Rig Articulado do Bonequinho 3D RPG/Chibi
// ============================================================================

export interface ChibiRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  /** Cristal do cajado do Mago ou auréola do Curandeiro (gira e pulsa nas magias!). */
  accentMesh?: THREE.Object3D;
  headFaceMat: THREE.MeshStandardMaterial;
  headRimMat: THREE.MeshStandardMaterial;
  classe: ClassId;
}

export function createChibiRig(uid: string, char: Character, team: TeamSide): ChibiRig {
  const root = new THREE.Group();
  root.position.y = 0.2;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const cls = char.classe;
  const teamHex = team === 0 ? 0x38bdf8 : 0xff3b5c;

  // Pernas articuladas com botas (pivô no quadril y = 0.56!)
  const legMat =
    cls === 'tanque'
      ? MAT.steel
      : cls === 'guerreiro'
        ? MAT.warriorTrim
        : cls === 'assassino'
          ? MAT.assassinCloak
          : MAT.pants;

  const makeLeg = (x: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(x, 0.56, 0);
    const shin = new THREE.Mesh(GEO.leg, legMat);
    shin.position.y = -0.22;
    const boot = new THREE.Mesh(GEO.boot, MAT.boots);
    boot.position.set(0, -0.46, 0.05);
    legGroup.add(shin, boot);
    return legGroup;
  };
  const leftLeg = makeLeg(-0.17);
  const rightLeg = makeLeg(0.17);
  bodyGroup.add(leftLeg, rightLeg);

  // Tronco + Armadura/Túnica bem colorida e legível!
  const torsoMat =
    cls === 'tanque'
      ? MAT.tankArmor
      : cls === 'guerreiro'
        ? MAT.warriorArmor
        : cls === 'assassino'
          ? MAT.assassinCloak
          : cls === 'mago'
            ? MAT.mageRobe
            : MAT.healerRobe;

  const torso = new THREE.Mesh(cls === 'tanque' ? GEO.torsoTank : GEO.torso, torsoMat);
  torso.position.y = 0.88;
  torso.userData = { unitUid: uid };
  bodyGroup.add(torso);

  // Saia do manto para Mago e Curandeiro
  if (cls === 'mago' || cls === 'curandeiro') {
    const skirt = new THREE.Mesh(GEO.robeSkirt, cls === 'curandeiro' ? MAT.healerTrim : MAT.mageRobe);
    skirt.position.y = 0.48;
    bodyGroup.add(skirt);
  }

  // Peitoral metálico para Tanque e Guerreiro
  if (cls === 'tanque' || cls === 'guerreiro') {
    const plate = new THREE.Mesh(GEO.chestPlate, cls === 'tanque' ? MAT.tankTrim : MAT.warriorTrim);
    plate.position.set(0, 0.94, 0.08);
    bodyGroup.add(plate);
  }

  // Cinto dourado + fivela (marca bem a cintura do bonequinho!)
  const belt = new THREE.Mesh(GEO.belt, MAT.gold);
  belt.position.y = 0.62;
  const buckle = new THREE.Mesh(GEO.beltBuckle, MAT.steel);
  buckle.position.set(0, 0.62, 0.24);
  bodyGroup.add(belt, buckle);

  // Número OVR estilo camisa/brasão na FRENTE e nas COSTAS do corpo!
  const ovrMat = getOvrBadgeMat(char.ovr);
  const frontZ = cls === 'tanque' ? 0.30 : cls === 'guerreiro' ? 0.26 : 0.25;
  const backZ = cls === 'tanque' ? -0.28 : -0.24;
  const frontOvr = new THREE.Mesh(GEO.ovrPlate, ovrMat);
  frontOvr.position.set(0, 0.92, frontZ);
  const backOvr = new THREE.Mesh(GEO.ovrPlate, ovrMat);
  backOvr.position.set(0, 0.92, backZ);
  backOvr.rotation.y = Math.PI;
  bodyGroup.add(frontOvr, backOvr);

  // Ombreiras
  if (cls === 'tanque' || cls === 'guerreiro' || cls === 'curandeiro') {
    const pMat = cls === 'tanque' ? MAT.tankTrim : cls === 'guerreiro' ? MAT.gold : MAT.healerTrim;
    const lp = new THREE.Mesh(GEO.pauldron, pMat);
    lp.position.set(-0.36, 1.12, 0);
    const rp = new THREE.Mesh(GEO.pauldron, pMat);
    rp.position.set(0.36, 1.12, 0);
    bodyGroup.add(lp, rp);
  }

  // Capa nas costas para Assassino e Guerreiro
  if (cls === 'assassino' || cls === 'guerreiro') {
    const cape = new THREE.Mesh(GEO.cape, cls === 'assassino' ? MAT.assassinCloak : MAT.warriorArmor);
    cape.position.set(0, 0.78, -0.24);
    cape.rotation.x = 0.22;
    bodyGroup.add(cape);
  }

  // Pescoço separando o tronco da cabeça
  const neck = new THREE.Mesh(GEO.neck, MAT.glove);
  neck.position.y = 1.24;
  bodyGroup.add(neck);

  // Braços articulados abertos para fora (super visíveis mesmo de cima!)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.4, 1.1, 0.04);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.4, 1.1, 0.04);

  const lArmMesh = new THREE.Mesh(GEO.arm, torsoMat);
  lArmMesh.position.y = -0.18;
  const lHand = new THREE.Mesh(GEO.hand, MAT.glove);
  lHand.position.y = -0.38;
  leftArm.add(lArmMesh, lHand);

  const rArmMesh = new THREE.Mesh(GEO.arm, torsoMat);
  rArmMesh.position.y = -0.18;
  const rHand = new THREE.Mesh(GEO.hand, MAT.glove);
  rHand.position.y = -0.38;
  rightArm.add(rArmMesh, rHand);

  bodyGroup.add(leftArm, rightArm);

  // Armas GRANDES seguradas bem abertas ao lado do corpo!
  if (cls === 'tanque') {
    // Escudão torre com cruz dourada na mão esquerda
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.18, -0.32, 0.26);
    shieldGroup.rotation.y = 0.25;
    const shield = new THREE.Mesh(GEO.towerShield, MAT.tankTrim);
    const cv = new THREE.Mesh(GEO.shieldCrossV, MAT.gold);
    const ch = new THREE.Mesh(GEO.shieldCrossH, MAT.gold);
    shieldGroup.add(shield, cv, ch);
    leftArm.add(shieldGroup);

    // Martelo de guerra grande na mão direita
    const hammer = new THREE.Group();
    hammer.position.set(0.12, -0.34, 0.14);
    hammer.rotation.set(0.35, 0, -0.25);
    const handle = new THREE.Mesh(GEO.hammerHandle, MAT.wood);
    handle.position.y = 0.32;
    const head = new THREE.Mesh(GEO.hammerHead, MAT.steel);
    head.position.y = 0.72;
    hammer.add(handle, head);
    rightArm.add(hammer);
  } else if (cls === 'guerreiro') {
    // Espadão gigante erguido na mão direita
    const sword = new THREE.Group();
    sword.position.set(0.14, -0.36, 0.12);
    sword.rotation.set(0.28, 0, -0.32);
    const blade = new THREE.Mesh(GEO.swordBlade, MAT.steel);
    blade.position.y = 0.62;
    const tip = new THREE.Mesh(GEO.swordTip, MAT.steel);
    tip.position.y = 1.24;
    tip.rotation.y = Math.PI / 4;
    const guard = new THREE.Mesh(GEO.swordGuard, MAT.gold);
    guard.position.y = 0.08;
    const grip = new THREE.Mesh(GEO.swordHandle, MAT.wood);
    grip.position.y = -0.08;
    sword.add(blade, tip, guard, grip);
    rightArm.add(sword);
  } else if (cls === 'assassino') {
    // Duas adagas neon bem abertas dos dois lados!
    const makeDagger = (side: number) => {
      const dg = new THREE.Group();
      dg.position.set(side * 0.1, -0.36, 0.2);
      dg.rotation.set(Math.PI * 0.42, 0, -side * 0.35);
      const blade = new THREE.Mesh(GEO.daggerBlade, MAT.assassinNeon);
      blade.position.y = 0.3;
      const guard = new THREE.Mesh(GEO.daggerGuard, MAT.gold);
      dg.add(blade, guard);
      return dg;
    };
    leftArm.add(makeDagger(-1));
    rightArm.add(makeDagger(1));
  }
  let accentMesh: THREE.Object3D | undefined;
  if (cls === 'mago') {
    // Cajado longo com cristal brilhante na mão direita
    const staff = new THREE.Group();
    staff.position.set(0.18, -0.34, 0.1);
    staff.rotation.set(0.18, 0, -0.22);
    const shaft = new THREE.Mesh(GEO.staffShaft, MAT.wood);
    shaft.position.y = 0.42;
    const orb = new THREE.Mesh(GEO.staffOrb, MAT.mageCrystal);
    orb.position.y = 1.18;
    accentMesh = orb;
    staff.add(shaft, orb);
    rightArm.add(staff);
  } else if (cls === 'curandeiro') {
    // Báculo sagrado longo com cruz luminosa na mão direita
    const staff = new THREE.Group();
    staff.position.set(0.18, -0.34, 0.1);
    staff.rotation.set(0.18, 0, -0.22);
    const shaft = new THREE.Mesh(GEO.staffShaft, MAT.gold);
    shaft.position.y = 0.42;
    const hBar = new THREE.Mesh(GEO.crossBar, MAT.healerLight);
    hBar.position.y = 1.18;
    const vBar = new THREE.Mesh(GEO.crossVert, MAT.healerLight);
    vBar.position.y = 1.18;
    staff.add(shaft, hBar, vBar);
    rightArm.add(staff);
  }

  // Cabeça em medalhão 3D posicionada ALTA (y = 1.66) com ordem YXZ:
  // Primeiro alinha Y pra câmera (-facingY) e DEPOIS inclina pra cima (-0.28), assim o rosto e o chapéu nunca tampam a foto!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, -0.02);
  headGroup.rotation.order = 'YXZ';
  headGroup.rotation.x = -0.28;
  bodyGroup.add(headGroup);

  const headRimMat = new THREE.MeshStandardMaterial({
    color: teamHex,
    roughness: 0.3,
    metalness: 0.72,
  });
  const headDisc = new THREE.Mesh(GEO.headDisc, headRimMat);
  headDisc.userData = { unitUid: uid };
  headGroup.add(headDisc);

  const headTex = getMemeHeadTexture(char, team);
  const headFaceMat = new THREE.MeshStandardMaterial({
    map: headTex,
    emissiveMap: headTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.52,
    roughness: 0.35,
    metalness: 0.05,
  });
  const frontFace = new THREE.Mesh(GEO.headFace, headFaceMat);
  frontFace.position.z = 0.07;
  frontFace.userData = { unitUid: uid };
  const backFace = new THREE.Mesh(GEO.headFace, headFaceMat);
  backFace.position.z = -0.07;
  backFace.rotation.y = Math.PI;
  backFace.userData = { unitUid: uid };
  headGroup.add(frontFace, backFace);

  // Chapéu de Mago (levemente recuado pra trás para o rosto do meme ficar 100% visível!) e Auréola do Curandeiro
  if (cls === 'mago') {
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.49, -0.06);
    hatGroup.rotation.set(-0.22, 0, -0.14);
    const brim = new THREE.Mesh(GEO.wizardBrim, MAT.mageHat);
    const band = new THREE.Mesh(GEO.wizardBand, MAT.gold);
    band.position.set(0, 0.06, 0);
    const cone = new THREE.Mesh(GEO.wizardCone, MAT.mageHat);
    cone.position.set(0, 0.27, 0);
    hatGroup.add(brim, band, cone);
    headGroup.add(hatGroup);
  } else if (cls === 'curandeiro') {
    const halo = new THREE.Mesh(GEO.healerHalo, MAT.healerGold);
    halo.position.set(0, 0.58, 0);
    accentMesh = halo;
    headGroup.add(halo);
  }

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    accentMesh,
    headFaceMat,
    headRimMat,
    classe: cls,
  };
}

export interface ChibiAnimState {
  walking: boolean;
  /** Progresso normalizado do ataque básico (0 = parado, 0..1 durante o golpe). */
  attackProgress: number;
  /** Contador de ataques para alternar combos (ex.: esquerda/direita no Assassino). */
  attackCount?: number;
  /** Tempo restante de castGlow (> 0 durante Ultimate / Super Poder). */
  castGlow: number;
  /** Progresso normalizado da Ultimate / Super Poder (0..1). */
  castProgress?: number;
  /** True quando o herói está disparando um Super Poder ★★★! */
  isStar3Cast?: boolean;
  hitFlash: number;
  stunned?: boolean;
  hasted?: boolean;
  /** Ângulo Y atual do corpo encarando o alvo (a cabeça contra-rotaciona para o meme ficar sempre visível pra câmera!). */
  facingY?: number;
}

/** Curva suave em 3 tempos: preparação (wind-up) → impacto explosivo → retorno. */
function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

/** Anima pernas, tronco, braços, armas, squash-and-stretch, ults por classe e reações do boneco 3D! */
export function animateChibiRig(rig: ChibiRig, time: number, phaseOffset: number, state: ChibiAnimState) {
  const {
    walking,
    attackProgress,
    attackCount = 0,
    castGlow,
    castProgress = 0,
    isStar3Cast = false,
    hitFlash,
    stunned = false,
    hasted = false,
    facingY = 0,
  } = state;

  // Reset base limpo antes de compor a pose do frame
  let bodyY = 0;
  let bodyRotX = 0;
  let bodyRotY = 0;
  let bodyRotZ = 0;
  let scaleX = 1;
  let scaleY = 1;
  let scaleZ = 1;

  // 1. Base: Stun (tonto) / Caminhada (corrida saltitante) / Idle (respiração viva)
  if (stunned) {
    const dizzy = time * 11 + phaseOffset;
    bodyY = 0.02;
    bodyRotZ = Math.sin(dizzy) * 0.22;
    bodyRotX = Math.cos(dizzy) * 0.14;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.set(0.3, 0, 0.55 + Math.sin(dizzy) * 0.25);
    rig.rightArm.rotation.set(0.3, 0, -0.55 - Math.sin(dizzy) * 0.25);
  } else if (walking) {
    const stride = Math.sin(time * 18 + phaseOffset);
    bodyY = Math.abs(stride) * 0.18;
    bodyRotX = 0.14;
    bodyRotZ = stride * 0.13;
    rig.leftLeg.rotation.x = stride * 0.85;
    rig.rightLeg.rotation.x = -stride * 0.85;
    rig.leftArm.rotation.set(-stride * 0.65, 0, 0.28);
    rig.rightArm.rotation.set(stride * 0.65, 0, -0.28);
  } else {
    const speed = hasted ? 6.5 : 3.2;
    const breath = Math.sin(time * speed + phaseOffset);
    bodyY = breath * (hasted ? 0.05 : 0.032);
    bodyRotX = hasted ? 0.1 : 0;
    bodyRotZ = Math.sin(time * (hasted ? 4.2 : 1.9) + phaseOffset) * (hasted ? 0.06 : 0.03);
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    const sway = breath * (hasted ? 0.22 : 0.14);
    rig.rightArm.rotation.set(sway, 0, -0.26);
    rig.leftArm.rotation.set(-sway, 0, 0.26);
  }

  // 2. SUPER ATAQUE / ULTIMATE (Coreografia exclusiva por classe + modo épico ★★★!)
  if (!stunned && castGlow > 0.02) {
    const p = Math.max(0, Math.min(1, castProgress > 0 ? castProgress : 1 - Math.min(1, castGlow)));
    const arc = Math.sin(p * Math.PI);
    const boost = isStar3Cast ? 1.38 : 1.0;

    if (rig.classe === 'guerreiro') {
      // Salto alto + giro 360° (720° no ★★★!) cortando com o espadão aberto e aterrissando com squash!
      bodyY += arc * 1.15 * boost;
      const spins = isStar3Cast ? Math.PI * 4 : Math.PI * 2;
      bodyRotY = easeOutCubic(p) * spins;
      bodyRotX = p < 0.72 ? 0.18 : 0.36 * (1 - (p - 0.72) / 0.28);
      rig.rightArm.rotation.set(-1.35 + p * 1.6, 0, -1.25);
      rig.leftArm.rotation.set(-0.9, 0, 0.95);
      rig.leftLeg.rotation.x = -0.55 * arc;
      rig.rightLeg.rotation.x = 0.55 * arc;
      if (p > 0.78) {
        const land = Math.sin(((p - 0.78) / 0.22) * Math.PI);
        scaleX = 1 + land * 0.22;
        scaleY = 1 - land * 0.22;
        scaleZ = 1 + land * 0.22;
      }
    } else if (rig.classe === 'tanque') {
      // Ground Slam! Pula erguendo martelo e escudo, depois desce esmagando o chão com squash gigante!
      if (p < 0.55) {
        const up = Math.sin((p / 0.55) * Math.PI * 0.5);
        bodyY += up * 0.95 * boost;
        bodyRotX = -0.22 * up;
        rig.rightArm.rotation.set(-2.65 * up, 0, -0.35);
        rig.leftArm.rotation.set(-1.65 * up, 0.45 * up, 0.35);
        scaleY = 1 + up * 0.14;
        scaleX = 1 - up * 0.08;
        scaleZ = 1 - up * 0.08;
      } else {
        const slamT = (p - 0.55) / 0.45;
        const drop = Math.max(0, 1 - slamT * 4.0);
        bodyY += drop * 0.95 * boost;
        const impact = slamT < 0.4 ? Math.sin((slamT / 0.4) * Math.PI) : 0;
        bodyRotX = 0.35 * (1 - slamT);
        rig.rightArm.rotation.set(0.85 * (1 - slamT * 0.6), 0, -0.25);
        rig.leftArm.rotation.set(-0.6, 0.65, 0.2);
        scaleX = 1 + impact * 0.28;
        scaleY = 1 - impact * 0.28;
        scaleZ = 1 + impact * 0.28;
      }
    } else if (rig.classe === 'assassino') {
      // Mortal / Giro Ninja Relâmpago com adagas duplas abertas em X!
      bodyY += arc * 0.95 * boost;
      const spins = isStar3Cast ? Math.PI * 4 : Math.PI * 2;
      bodyRotY = p * spins;
      bodyRotX = arc * 0.55;
      rig.rightArm.rotation.set(-1.1, -0.5, -1.35);
      rig.leftArm.rotation.set(-1.1, 0.5, 1.35);
      rig.leftLeg.rotation.x = -0.6 * arc;
      rig.rightLeg.rotation.x = 0.6 * arc;
      scaleY = 1 + arc * 0.14;
      scaleX = 1 - arc * 0.08;
    } else if (rig.classe === 'mago') {
      // Levitação Arcana: sobe flutuando canalizando, depois dispara com empurrão e recuo!
      bodyY += arc * 0.85 * boost;
      if (p < 0.58) {
        const ch = easeOutCubic(p / 0.58);
        bodyRotX = -0.18 * ch;
        rig.rightArm.rotation.set(-2.4 * ch, 0, -0.65 * ch);
        rig.leftArm.rotation.set(-2.1 * ch, 0, 0.65 * ch);
        rig.leftLeg.rotation.x = 0.28 * ch;
        rig.rightLeg.rotation.x = -0.22 * ch;
      } else {
        const rel = (p - 0.58) / 0.42;
        const thrust = Math.sin(rel * Math.PI);
        bodyRotX = 0.26 * thrust;
        rig.rightArm.rotation.set(-0.6 + thrust * 0.4, 0, -0.25);
        rig.leftArm.rotation.set(-0.8 + thrust * 0.4, 0, 0.35);
        scaleX = 1 + thrust * 0.12;
        scaleY = 1 - thrust * 0.1;
      }
    } else {
      // Curandeiro: Ascensão Angelical erguendo o báculo sagrado lá no alto!
      bodyY += arc * 0.9 * boost;
      bodyRotY = Math.sin(p * Math.PI * 2) * 0.22;
      bodyRotX = -0.14 * arc;
      rig.rightArm.rotation.set(-2.6 * arc, 0, -0.45 * arc);
      rig.leftArm.rotation.set(-1.9 * arc, 0, 0.75 * arc);
      rig.leftLeg.rotation.x = 0.2 * arc;
      rig.rightLeg.rotation.x = 0.2 * arc;
    }
  } else if (!stunned && attackProgress > 0) {
    // 3. ATAQUE NORMAL EM 3 TEMPOS (Preparação 0..0.28 → Golpe Explosivo 0.28..0.58 → Recuo 0.58..1.0)
    const p = Math.max(0, Math.min(1, attackProgress));
    const windup = p < 0.28 ? easeOutCubic(p / 0.28) : 0;
    const strike = p >= 0.28 && p < 0.6 ? easeOutCubic((p - 0.28) / 0.32) : p >= 0.6 ? 1 - (p - 0.6) / 0.4 : 0;
    const impactPeak = p >= 0.34 && p <= 0.62 ? Math.sin(((p - 0.34) / 0.28) * Math.PI) : 0;

    if (rig.classe === 'guerreiro') {
      // Puxa espadão pra trás girando o tronco → corte diagonal pesado pra frente!
      if (p < 0.28) {
        bodyRotY = -0.62 * windup;
        bodyRotX = -0.14 * windup;
        rig.rightArm.rotation.set(-2.35 * windup, 0, -0.65 * windup);
        rig.leftArm.rotation.set(-0.4 * windup, 0, 0.45 * windup);
      } else {
        bodyRotY = -0.62 + strike * 1.32;
        bodyRotX = -0.14 + strike * 0.42;
        bodyY += impactPeak * 0.14;
        rig.rightArm.rotation.set(-2.35 + strike * 3.25, 0.35 * strike, -0.65 + strike * 0.95);
        rig.leftArm.rotation.set(-0.55 * strike, 0.25 * strike, 0.45);
        scaleX = 1 + impactPeak * 0.12;
        scaleY = 1 - impactPeak * 0.1;
      }
    } else if (rig.classe === 'tanque') {
      // Protege com escudo + ergue martelo alto → martelada vertical com squash no impacto!
      if (p < 0.3) {
        const w = easeOutCubic(p / 0.3);
        bodyRotX = -0.18 * w;
        rig.rightArm.rotation.set(-2.55 * w, 0, -0.25);
        rig.leftArm.rotation.set(-0.9 * w, 0.65 * w, 0.2);
      } else {
        bodyRotX = -0.18 + strike * 0.46;
        rig.rightArm.rotation.set(-2.55 + strike * 3.45, 0, -0.22);
        rig.leftArm.rotation.set(-0.75, 0.75 * strike, 0.15);
        scaleX = 1 + impactPeak * 0.16;
        scaleY = 1 - impactPeak * 0.16;
        scaleZ = 1 + impactPeak * 0.16;
      }
    } else if (rig.classe === 'assassino') {
      // Combo alternado de adagas (direita ↔ esquerda) em postura ágil agachada!
      const alt = attackCount % 2 === 0 ? 1 : -1;
      bodyRotX = 0.26 * (windup + strike);
      bodyRotY = alt * (-0.42 * windup + 0.85 * strike);
      bodyY += impactPeak * 0.12;
      if (alt > 0) {
        rig.rightArm.rotation.set(-1.9 * strike, -0.55 * strike, -0.7 * strike);
        rig.leftArm.rotation.set(0.55 * strike, 0.25, 0.45);
      } else {
        rig.leftArm.rotation.set(-1.9 * strike, 0.55 * strike, 0.7 * strike);
        rig.rightArm.rotation.set(0.55 * strike, -0.25, -0.45);
      }
      scaleZ = 1 + impactPeak * 0.14;
      scaleY = 1 - impactPeak * 0.1;
    } else if (rig.classe === 'mago') {
      // Recua cajado carregando → empurrão seco pra frente + recuo do corpo!
      if (p < 0.32) {
        const w = easeOutCubic(p / 0.32);
        bodyRotX = -0.2 * w;
        rig.rightArm.rotation.set(-1.95 * w, 0, -0.45 * w);
        rig.leftArm.rotation.set(-0.95 * w, 0, 0.45 * w);
      } else {
        bodyRotX = -0.2 + strike * 0.38;
        rig.rightArm.rotation.set(-1.95 + strike * 1.45, 0, -0.45 + strike * 0.25);
        rig.leftArm.rotation.set(-0.95 + strike * 0.65, 0, 0.45);
        scaleY = 1 + impactPeak * 0.1;
        scaleX = 1 - impactPeak * 0.06;
      }
    } else {
      // Curandeiro: arco suave erguendo o báculo e projetando onda luminosa!
      const arc = Math.sin(p * Math.PI);
      bodyY += arc * 0.1;
      bodyRotX = -0.08 * windup + 0.18 * strike;
      rig.rightArm.rotation.set(-2.15 * arc, 0.25 * arc, -0.4 * arc);
      rig.leftArm.rotation.set(-0.85 * arc, 0, 0.45 * arc);
    }
  }

  // 4. Reação elástica de dano (Hit Reaction: empurrão pra trás + squash + flash branco)
  if (hitFlash > 0) {
    const h = Math.min(1, hitFlash * 4.2);
    bodyRotX -= h * 0.28;
    scaleX *= 1 + h * 0.16;
    scaleY *= 1 - h * 0.14;
    scaleZ *= 1 + h * 0.16;
    rig.headGroup.rotation.z = Math.sin(time * 75) * 0.22;
    rig.headFaceMat.emissive.setHex(0xffffff);
    rig.headFaceMat.emissiveIntensity = 0.55 + hitFlash * 2.8;
  } else if (castGlow > 0.02) {
    rig.headGroup.rotation.z = 0;
    rig.headFaceMat.emissive.setHex(isStar3Cast ? 0xffd43b : 0xfff3b0);
    rig.headFaceMat.emissiveIntensity = 0.6 + Math.min(1, castGlow) * (isStar3Cast ? 1.55 : 0.95);
  } else if (stunned) {
    rig.headGroup.rotation.z = Math.sin(time * 14 + phaseOffset) * 0.34;
    rig.headFaceMat.emissive.setHex(0xffe45e);
    rig.headFaceMat.emissiveIntensity = 0.65;
  } else {
    rig.headGroup.rotation.z = Math.sin(time * 2.2 + phaseOffset) * 0.035;
    rig.headFaceMat.emissive.setHex(0xffffff);
    rig.headFaceMat.emissiveIntensity = 0.52;
  }

  // 5. Aplica transformações finais ao corpo + contra-rotaciona cabeça pra foto do meme sempre olhar pra câmera!
  rig.bodyGroup.position.y = bodyY;
  rig.bodyGroup.rotation.set(bodyRotX, bodyRotY, bodyRotZ);
  rig.bodyGroup.scale.set(scaleX, scaleY, scaleZ);
  rig.headGroup.rotation.y = -facingY;

  if (rig.accentMesh) {
    const spinning = castGlow > 0.02 ? 12 : attackProgress > 0 ? 7 : 2.2;
    rig.accentMesh.rotation.y = time * spinning + phaseOffset;
    const pulse = castGlow > 0.02 ? (isStar3Cast ? 1.75 : 1.45) : attackProgress > 0 ? 1.25 : 1.0 + Math.sin(time * 4 + phaseOffset) * 0.07;
    rig.accentMesh.scale.setScalar(pulse);
  }
}
