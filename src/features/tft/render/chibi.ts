// Construtor de Bonequinhos 3D Chibi / RPG Articulados:
// - Proporções altas e legíveis na câmera 45°: pernas + botas articuladas, cinto dourado, tronco/armadura viva,
//   braços abertos com luvas e armas grandes bem visíveis ao lado do corpo!
// - Cabeça em medalhão redondo 3D acima dos ombros (não tampa o corpinho!) com a foto do meme nítida + borda do time.
// - 100% geometrias estáticas e materiais compartilhados → 60 FPS cravados!

import * as THREE from 'three';
import type { Character } from '../../../core/characters';
import { tierOf, type ClassId, type Tier } from '../../../core/classes';
import { initials } from '../../../ui/field';
import { imageFor } from '../../../ui/images';
import { hashSeed } from '../../../core/rng';
import type { TeamSide } from '../battle/engine';
import {
  buildHeadAccessory,
  buildLayeredPauldron,
  buildModularCape,
  CAPE_COUNT,
  CAPE_LABELS,
  createFlowingCapeGeometry,
  createSculptedPauldronGeometry,
  getAccentTrimBump,
  getAccentTrimTexture,
  getPatternBumpTexture,
  getSkinEmissiveTexture,
  getSkinPatternTexture,
  HEAD_ACCESSORY_COUNT,
  HEAD_ACCESSORY_LABELS,
  PAULDRON_COUNT,
  PAULDRON_LABELS,
  SCULPTED_ARMS,
  SCULPTED_BODIES,
  SCULPTED_BOOTS,
  SCULPTED_LEGS,
  SKIN_PATTERN_COUNT,
  SKIN_PATTERN_LABELS,
} from '../skins/skinPresets';
import {
  buildAssassinWeapon,
  buildHealerWeapon,
  buildMageWeapon,
  buildTankShield,
  buildTankWeapon,
  buildWarriorWeapon,
  getSharedWeaponMaterials,
  WEAPON_FINISH_COUNT,
  WEAPON_FINISH_LABELS,
  WEAPON_LABELS,
} from '../skins/weaponPresets';

export {
  CAPE_COUNT,
  CAPE_LABELS,
  HEAD_ACCESSORY_COUNT,
  HEAD_ACCESSORY_LABELS,
  PAULDRON_COUNT,
  PAULDRON_LABELS,
  SKIN_PATTERN_COUNT,
  SKIN_PATTERN_LABELS,
  WEAPON_FINISH_COUNT,
  WEAPON_FINISH_LABELS,
  WEAPON_LABELS,
};

export * from '../skins/skinStore';
export * from './chibiAnimator';
import {
  defaultSkinForCharacter,
  readSkinCustomizations,
  type SkinCustomization,
} from '../skins/skinStore';

type AssassinSkin = 'ninja-sombra' | 'cyber-phantom' | 'veneno' | 'ceifador' | 'samurai-neon' | 'carrasco';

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
  neck: new THREE.CylinderGeometry(0.11, 0.14, 0.18, 10),

  // Pernas articuladas + Botas (estilo bonequinho RPG!)
  leg: new THREE.CapsuleGeometry(0.085, 0.28, 4, 8),
  boot: new THREE.BoxGeometry(0.19, 0.14, 0.28),

  // Tronco + Cinto + Faixa peitoral + Ombreiras
  torso: new THREE.CylinderGeometry(0.25, 0.22, 0.56, 12),
  torsoSlim: new THREE.CylinderGeometry(0.21, 0.18, 0.64, 8),
  torsoWide: new THREE.CylinderGeometry(0.31, 0.28, 0.52, 10),
  torsoTank: new THREE.CylinderGeometry(0.32, 0.27, 0.58, 10),
  robeSkirt: new THREE.CylinderGeometry(0.22, 0.36, 0.42, 12),
  belt: new THREE.CylinderGeometry(0.258, 0.258, 0.095, 20),
  beltBuckle: new THREE.OctahedronGeometry(0.085, 0),
  beltBuckleGem: new THREE.OctahedronGeometry(0.048, 0),
  wristCuff: new THREE.CylinderGeometry(0.086, 0.096, 0.065, 14),
  chestPlate: new THREE.BoxGeometry(0.36, 0.3, 0.28),
  pauldron: createSculptedPauldronGeometry(),
  arm: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
  joint: new THREE.SphereGeometry(0.075, 10, 8),
  hand: new THREE.SphereGeometry(0.095, 12, 10),
  cape: createFlowingCapeGeometry(),
  swordPommel: new THREE.SphereGeometry(0.055, 10, 8),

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
  daggerGlow: new THREE.ConeGeometry(0.12, 0.72, 4),
  daggerGuard: new THREE.BoxGeometry(0.18, 0.05, 0.07),
  assassinHood: new THREE.ConeGeometry(0.38, 0.5, 8),
  assassinCowl: new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
  assassinSpine: new THREE.ConeGeometry(0.07, 0.28, 5),
  assassinShoulder: new THREE.BoxGeometry(0.16, 0.08, 0.28),
  assassinOrb: new THREE.OctahedronGeometry(0.13, 0),
  assassinRing: (() => {
    const g = new THREE.TorusGeometry(0.25, 0.035, 6, 16);
    g.rotateX(Math.PI / 2);
    return g;
  })(),
  assassinScytheBlade: new THREE.TorusGeometry(0.23, 0.055, 6, 12, Math.PI * 1.35),
  assassinKatana: new THREE.BoxGeometry(0.06, 1.08, 0.035),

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

// Catálogos de peças 3D esculpidas (LatheGeometry / ExtrudeGeometry chanfrada)
const LEG_VARIANTS: THREE.BufferGeometry[] = SCULPTED_LEGS;
const ARM_VARIANTS: THREE.BufferGeometry[] = SCULPTED_ARMS;
const BOOT_VARIANTS: THREE.BufferGeometry[] = SCULPTED_BOOTS;
const BODY_VARIANTS: THREE.BufferGeometry[] = SCULPTED_BODIES;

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
  assassinShadow: new THREE.MeshStandardMaterial({ color: 0x17122f, emissive: 0x312e81, emissiveIntensity: 0.55, roughness: 0.58, metalness: 0.28 }),
  assassinCyan: new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0891b2, emissiveIntensity: 1.25, roughness: 0.16, metalness: 0.45 }),
  assassinVenom: new THREE.MeshStandardMaterial({ color: 0x84cc16, emissive: 0x3f6212, emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.34 }),
  assassinBlood: new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.68, roughness: 0.32, metalness: 0.48 }),
  assassinGold: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.7, roughness: 0.2, metalness: 0.82 }),
  assassinGlow: new THREE.MeshBasicMaterial({ color: 0xf5d0fe, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }),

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
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  /** Cristal do cajado do Mago ou auréola do Curandeiro (gira e pulsa nas magias!). */
  accentMesh?: THREE.Object3D;
  /** Capa esvoaçante curva (balança suavemente ao vento e nas ações!). */
  capeMesh?: THREE.Object3D;
  /** Uniform de tempo do shader GLSL de aura temática (quando skin temática estiver ativa). */
  themeAuraUniforms?: { uTime: { value: number } };
  headFaceMat: THREE.MeshStandardMaterial;
  headRimMat: THREE.MeshStandardMaterial;
  /** Materiais exclusivos de skins customizadas que devem ser descartados no disposeTotem(). */
  disposableMaterials: THREE.Material[];
  classe: ClassId;
  /** Identidade visual estável da carta, escolhida pelo id e não pela partida. */
  skinId: string;
}


/** Cache compartilhado de materiais pintados (pattern + primary + secondary) — 0 alocação por luta na GPU! */
const MAX_MAT_CACHE = 512;
const paintedMatCache = new Map<string, {
  body: THREE.MeshStandardMaterial;
  cape: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
}>();

function getSharedPaintedMats(pattern: number, primary: string, secondary: string) {
  const pIdx = ((pattern % SKIN_PATTERN_COUNT) + SKIN_PATTERN_COUNT) % SKIN_PATTERN_COUNT;
  const key = `${pIdx}:${primary.toLowerCase()}:${secondary.toLowerCase()}`;
  const existing = paintedMatCache.get(key);
  if (existing) return existing;

  // Nunca chama .dispose() em material compartilhado que pode ainda estar num boneco vivo na arena!
  if (paintedMatCache.size >= MAX_MAT_CACHE) {
    const oldest = paintedMatCache.keys().next().value;
    if (oldest) paintedMatCache.delete(oldest);
  }

  const map = getSkinPatternTexture(pIdx, primary, secondary);
  const emissiveMap = getSkinEmissiveTexture(pIdx, secondary);
  const bumpMap = getPatternBumpTexture(pIdx);
  const body = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: emissiveMap ?? undefined,
    emissive: emissiveMap ? new THREE.Color(0xffffff) : new THREE.Color(primary),
    emissiveIntensity: emissiveMap ? 1.35 : 0.14,
    bumpMap,
    bumpScale: 0.032,
    roughness: pIdx === 9 ? 0.24 : pIdx === 6 ? 0.68 : 0.34,
    metalness: pIdx === 9 ? 0.85 : pIdx === 7 ? 0.72 : 0.36,
  });
  const cape = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.02,
    emissive: new THREE.Color(primary),
    emissiveIntensity: 0.12,
    roughness: 0.46,
    metalness: 0.16,
    side: THREE.DoubleSide,
  });
  const accent = new THREE.MeshStandardMaterial({
    map: getAccentTrimTexture(secondary),
    bumpMap: getAccentTrimBump(),
    bumpScale: 0.026,
    emissive: new THREE.Color(secondary),
    emissiveIntensity: 0.16,
    roughness: 0.28,
    metalness: 0.45,
  });
  const pack = { body, cape, accent };
  paintedMatCache.set(key, pack);
  return pack;
}


const ASSASSIN_SKINS: readonly AssassinSkin[] = [
  'ninja-sombra',
  'cyber-phantom',
  'veneno',
  'ceifador',
  'samurai-neon',
  'carrasco',
];

const CLASS_SKINS: Record<ClassId, readonly string[]> = {
  tanque: ['tanque-guardiao', 'tanque-colosso'],
  guerreiro: ['guerreiro-paladino', 'guerreiro-viking'],
  assassino: ASSASSIN_SKINS,
  mago: ['mago-arcano', 'mago-tecno'],
  curandeiro: ['curandeiro-lumina', 'curandeiro-natureza'],
};

interface Silhouette {
  legLength: number;
  legWidth: number;
  torsoWidth: number;
  torsoHeight: number;
  armSize: number;
  armWidth: number;
}

const SILHOUETTES: Record<ClassId, Silhouette> = {
  tanque: { legLength: 0.68, legWidth: 1.6, torsoWidth: 1.6, torsoHeight: 0.98, armSize: 1.2, armWidth: 1.5 },
  guerreiro: { legLength: 0.95, legWidth: 1.15, torsoWidth: 1.3, torsoHeight: 1.08, armSize: 1.22, armWidth: 1.4 },
  assassino: { legLength: 1.28, legWidth: 0.75, torsoWidth: 0.72, torsoHeight: 0.92, armSize: 1.0, armWidth: 0.76 },
  mago: { legLength: 1.0, legWidth: 0.9, torsoWidth: 0.85, torsoHeight: 1.08, armSize: 0.95, armWidth: 0.85 },
  curandeiro: { legLength: 0.66, legWidth: 1.0, torsoWidth: 1.02, torsoHeight: 0.9, armSize: 0.84, armWidth: 0.9 },
};

/** Cabeça ~20% menor que antes: deixa o campo mais limpo sem perder o rosto. */
const WEAPON_SCALE = 0.78;
const HEAD_SCALE = 0.9;
const HIP_Y = 0.56;

const SIL_GEO = {
  shell: new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
  spike: new THREE.ConeGeometry(0.09, 0.26, 6),
  rock: new THREE.DodecahedronGeometry(0.17, 0),
  sash: new THREE.BoxGeometry(0.2, 0.5, 0.05),
  scarf: new THREE.ConeGeometry(0.1, 0.85, 4),
  wrap: new THREE.TorusGeometry(0.17, 0.075, 8, 18),
  mageRobe: new THREE.CylinderGeometry(0.24, 0.07, 0.56, 14, 1, true),
  mageHem: new THREE.TorusGeometry(0.19, 0.022, 6, 18),
  crystal: new THREE.OctahedronGeometry(0.065, 0),
  bell: new THREE.CylinderGeometry(0.25, 0.5, 0.5, 16, 1, true),
  bellHem: new THREE.TorusGeometry(0.5, 0.032, 6, 24),
  feather: new THREE.ConeGeometry(0.09, 0.5, 4),
};

function applySilhouette(
  cls: ClassId,
  charId: string,
  parts: {
    bodyGroup: THREE.Group;
    headGroup: THREE.Group;
    arms: THREE.Group[];
    legs: THREE.Group[];
    body: THREE.Material;
    accent: THREE.Material;
  },
) {
  const { bodyGroup, headGroup, arms, legs, body, accent } = parts;
  const base = SILHOUETTES[cls];
  // Variação fixa por pessoa: uns mais altos, outros mais largos
  const hash = hashSeed(`t-fight-corpo:${charId}`);
  const tall = 0.9 + ((hash % 100) / 100) * 0.2;
  const wide = 0.9 + (((hash >>> 8) % 100) / 100) * 0.22;
  const legLength = base.legLength * tall;
  const width = base.torsoWidth * wide;
  const height = base.torsoHeight * (0.5 + tall / 2);
  const hip = HIP_Y * legLength;
  const atHeight = (y: number) => hip + (y - HIP_Y) * height;

  // Tronco (e tudo preso nele) vai para um grupo próprio, escalado a partir do quadril
  const upper = new THREE.Group();
  for (const child of [...bodyGroup.children]) {
    if (child === headGroup || arms.includes(child as THREE.Group) || legs.includes(child as THREE.Group)) continue;
    // A saia antiga sai: mago e curandeiro ganham mantos próprios
    if (child instanceof THREE.Mesh && child.geometry === GEO.robeSkirt) {
      bodyGroup.remove(child);
      continue;
    }
    upper.add(child);
  }
  upper.scale.set(width, height, width);
  upper.position.y = hip - HIP_Y * height;
  bodyGroup.add(upper);

  for (const leg of legs) {
    leg.scale.set(base.legWidth * wide, legLength, base.legWidth * wide);
    leg.position.y = hip;
    leg.position.x *= Math.max(0.85, width);
  }
  for (const arm of arms) {
    // Espessura só nos músculos; o tamanho geral (uniforme) leva a arma junto sem distorcer
    arm.traverse((o) => {
      if (o instanceof THREE.Mesh && o.parent && (o.geometry === ARM_VARIANTS[0] || ARM_VARIANTS.includes(o.geometry))) {
        o.scale.x *= base.armWidth;
        o.scale.z *= base.armWidth;
      }
    });
    arm.scale.setScalar(base.armSize);
    arm.position.x *= width;
    arm.position.y = atHeight(arm.position.y);
  }
  headGroup.scale.setScalar(HEAD_SCALE);
  headGroup.position.y = atHeight(1.58);

  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  if (cls === 'tanque') {
    // Casco nas costas com cravos e pedras nos ombros
    const shell = add(upper, SIL_GEO.shell, accent, 0, 0.94, -0.17);
    shell.rotation.x = -Math.PI / 2;
    shell.scale.set(0.85, 0.7, 0.95);
    for (const [x, y] of [[-0.18, 1.06], [0.18, 1.06], [0, 0.84]]) {
      add(upper, SIL_GEO.spike, MAT.steel, x, y, -0.47).rotation.x = -Math.PI / 2;
    }
    for (const s of [-1, 1]) add(upper, SIL_GEO.rock, body, s * 0.37, 1.24, -0.02);
  } else if (cls === 'guerreiro') {
    // Faixa de guerra pendurada na frente e nas costas
    add(upper, SIL_GEO.sash, accent, 0, 0.4, 0.24).rotation.x = -0.12;
    add(upper, SIL_GEO.sash, accent, 0, 0.4, -0.24).rotation.x = 0.12;
  } else if (cls === 'assassino') {
    // Cachecol com duas pontas longas voando para trás
    add(upper, SIL_GEO.wrap, accent, 0, 1.21, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      const tail = add(upper, SIL_GEO.scarf, accent, s * 0.13, 1.14, -0.55);
      tail.rotation.set(-Math.PI / 2 - 0.18, 0, s * 0.3);
      tail.scale.set(1, 1, 0.35);
    }
  } else if (cls === 'mago') {
    // Sem pernas: flutua sobre um manto que afina até quase o chão, com cristais ao redor
    for (const leg of legs) leg.visible = false;
    add(upper, SIL_GEO.mageRobe, body, 0, 0.34, 0);
    add(upper, SIL_GEO.mageHem, accent, 0, 0.14, 0).rotation.x = Math.PI / 2;
    for (const [x, y, z] of [[-0.62, 1.15, -0.15], [0.6, 0.62, -0.25], [-0.45, 0.42, 0.2]]) {
      add(upper, SIL_GEO.crystal, MAT.mageCrystal, x, y, z).scale.y = 1.7;
    }
  } else {
    // Manto em sino e asinhas
    add(upper, SIL_GEO.bell, body, 0, 0.45, 0);
    add(upper, SIL_GEO.bellHem, accent, 0, 0.2, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const feather = add(upper, SIL_GEO.feather, MAT.healerTrim, s * (0.34 + i * 0.1), 1.17 - i * 0.14, -0.26);
        feather.rotation.z = -s * (0.75 + i * 0.35);
        feather.scale.set(1, 1 - i * 0.14, 0.3);
      }
    }
  }
}

/** A mesma carta sempre recebe a mesma skin, inclusive quando aparece em outra partida. */
export function skinForCharacter(char: Character): string {
  const variants = CLASS_SKINS[char.classe];
  return variants[hashSeed(`t-fight-skin-v2:${char.id}`) % variants.length];
}

export function createChibiRig(uid: string, char: Character, team: TeamSide, customization?: SkinCustomization): ChibiRig {
  const root = new THREE.Group();
  root.position.y = 0.2;
  if (char.classe === 'assassino') root.scale.setScalar(1.04);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const cls = char.classe;
  const skinId = skinForCharacter(char);
  const savedCustom = readSkinCustomizations()[char.id];
  const baseSkin = defaultSkinForCharacter(char.id, cls);
  const custom = customization ?? (savedCustom ? { ...baseSkin, ...savedCustom } : baseSkin);
  const teamHex = team === 0 ? 0x38bdf8 : 0xff3b5c;

  // Materiais pintados 100% compartilhados em cache (zero alocação e zero dispose redundante!)
  const disposableMaterials: THREE.Material[] = [];
  const shared = getSharedPaintedMats(custom.pattern ?? 0, custom.primary, custom.secondary);
  const customPrimary = shared.body;
  const customCapeMat = shared.cape;
  const customSecondary = shared.accent;

  // Pernas articuladas em 2 segmentos (Quadril → Coxa → Joelho → Canela + Bota!)
  const legMat = customPrimary;
  const bootMat = customSecondary;

  const makeLeg = (x: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(x, 0.56, 0);
    const legGeo = LEG_VARIANTS[custom.legs % LEG_VARIANTS.length];

    // Coxa (metade superior)
    const thigh = new THREE.Mesh(legGeo, legMat);
    thigh.position.y = -0.11;
    thigh.scale.set(0.95, 0.54, 0.95);

    // Junta do joelho + pivô articulado da canela/bota
    const kneeJoint = new THREE.Mesh(GEO.joint, legMat);
    kneeJoint.position.y = -0.22;

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -0.22, 0);

    const shin = new THREE.Mesh(legGeo, legMat);
    shin.position.y = -0.11;
    shin.scale.set(0.86, 0.54, 0.86);

    const boot = new THREE.Mesh(BOOT_VARIANTS[custom.boots % BOOT_VARIANTS.length], bootMat);
    boot.position.set(0, -0.24, 0.04);
    kneeGroup.add(shin, boot);

    legGroup.add(thigh, kneeJoint, kneeGroup);
    return { legGroup, kneeGroup };
  };
  const leftLegParts = makeLeg(-0.18);
  const rightLegParts = makeLeg(0.18);
  const leftLeg = leftLegParts.legGroup;
  const rightLeg = rightLegParts.legGroup;
  const leftKnee = leftLegParts.kneeGroup;
  const rightKnee = rightLegParts.kneeGroup;
  bodyGroup.add(leftLeg, rightLeg);

  // Tronco esculpido + Textura pintada com gradiente e estampa!
  const torsoMat = customPrimary;
  const trimMat = customSecondary;

  const bodyGeometry = custom.body === 0 && cls === 'tanque'
    ? BODY_VARIANTS[3] // Colosso para Tanque padrão
    : BODY_VARIANTS[custom.body % BODY_VARIANTS.length];
  if (!bodyGeometry.boundingBox) bodyGeometry.computeBoundingBox();
  const torso = new THREE.Mesh(bodyGeometry, torsoMat);
  torso.position.y = 0.88;
  const torsoScaleZ = cls === 'assassino' ? 0.90 : 1;
  if (cls === 'assassino') torso.scale.set(0.88, 1.02, torsoScaleZ);
  torso.userData = { unitUid: uid };
  bodyGroup.add(torso);

  // Saia do manto para Mago e Curandeiro (apenas no corpo padrão)
  if ((cls === 'mago' || cls === 'curandeiro') && custom.body === 0) {
    const skirt = new THREE.Mesh(GEO.robeSkirt, torsoMat);
    skirt.position.y = 0.48;
    bodyGroup.add(skirt);
  }

  // Cinto dourado + fivela losango chanfrada com gema central (acabou o cubinho cinza!)
  const bodyHalfZ = Math.max(0.22, (bodyGeometry.boundingBox?.max.z ?? 0.25) * torsoScaleZ);
  const belt = new THREE.Mesh(GEO.belt, MAT.gold);
  belt.position.y = 0.62;
  const buckleZ = Math.max(0.24, bodyHalfZ * 0.88);
  const buckle = new THREE.Mesh(GEO.beltBuckle, MAT.gold);
  buckle.position.set(0, 0.62, buckleZ);
  buckle.scale.set(1.15, 0.95, 0.55);
  const buckleGem = new THREE.Mesh(GEO.beltBuckleGem, trimMat);
  buckleGem.position.set(0, 0.62, buckleZ + 0.025);
  buckleGem.scale.set(1.0, 0.85, 0.6);
  bodyGroup.add(belt, buckle, buckleGem);

  // Capa modular (6 estilos personalizáveis para Assassino e Guerreiro!)
  const hasCape = cls === 'assassino' || cls === 'guerreiro';
  let capeMesh: THREE.Object3D | undefined;
  if (hasCape) {
    const cape = buildModularCape(custom.cape ?? 0, custom.primary, custom.secondary, customCapeMat, GEO.cape);
    if (cape) {
      cape.position.set(0, 1.10, -Math.max(0.22, bodyHalfZ + 0.01));
      cape.rotation.x = 0.18;
      bodyGroup.add(cape);
      capeMesh = cape;
    }
  }

  // Ombreiras esculpidas em camadas (6 estilos multi-peça — chega de bola cortada!)
  if (cls === 'tanque' || cls === 'guerreiro' || cls === 'curandeiro') {
    const pScale = cls === 'curandeiro' ? 0.72 : 1;
    const pX = cls === 'curandeiro' ? 0.35 : 0.40;
    const pMats = { primary: torsoMat, secondary: trimMat, gold: MAT.gold, steel: MAT.steel };
    const lp = buildLayeredPauldron(custom.pauldron ?? 0, -1, pScale, pMats);
    lp.position.set(-pX, 1.14, 0);
    const rp = buildLayeredPauldron(custom.pauldron ?? 0, 1, pScale, pMats);
    rp.position.set(pX, 1.14, 0);
    bodyGroup.add(lp, rp);
  }

  // Pescoço conectando certinho o tronco ao medalhão da cabeça (sem vão!)
  const neck = new THREE.Mesh(GEO.neck, MAT.glove);
  neck.position.y = 1.24;
  bodyGroup.add(neck);

  // Braços articulados em 2 segmentos (Ombro colado na lateral do tronco → Cotovelo → Mão + Arma!)
  // Ombros mais compactos/elegantes em Curandeiro, Assassino e Mago!
  const isSlimShoulders = cls === 'curandeiro' || cls === 'assassino' || cls === 'mago';
  const armWidthScale = isSlimShoulders ? 0.78 : 0.92;
  const forearmWidthScale = isSlimShoulders ? 0.72 : 0.84;
  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * (isSlimShoulders ? 0.31 : 0.34), 1.08, 0.02);
    const armGeo = ARM_VARIANTS[custom.arms % ARM_VARIANTS.length];

    const shoulderJoint = new THREE.Mesh(GEO.joint, torsoMat);
    shoulderJoint.scale.setScalar(isSlimShoulders ? 0.74 : 1.02);

    const upperArm = new THREE.Mesh(armGeo, torsoMat);
    upperArm.position.y = -0.10;
    upperArm.scale.set(armWidthScale, 0.54, armWidthScale);

    const elbowJoint = new THREE.Mesh(GEO.joint, torsoMat);
    elbowJoint.position.y = -0.20;
    elbowJoint.scale.setScalar(isSlimShoulders ? 0.72 : 0.88);

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(0, -0.20, 0);

    const forearm = new THREE.Mesh(armGeo, torsoMat);
    forearm.position.y = -0.10;
    forearm.scale.set(forearmWidthScale, 0.52, forearmWidthScale);

    const cuff = new THREE.Mesh(GEO.wristCuff, trimMat);
    cuff.position.y = -0.155;
    if (isSlimShoulders) cuff.scale.set(0.84, 1, 0.84);

    const hand = new THREE.Mesh(GEO.hand, MAT.glove);
    hand.position.y = -0.21;
    if (isSlimShoulders) hand.scale.setScalar(0.88);
    elbowGroup.add(forearm, cuff, hand);

    armGroup.add(shoulderJoint, upperArm, elbowJoint, elbowGroup);
    return { armGroup, elbowGroup };
  };
  const leftArmParts = makeArm(-1);
  const rightArmParts = makeArm(1);
  const leftArm = leftArmParts.armGroup;
  const rightArm = rightArmParts.armGroup;
  const leftElbow = leftArmParts.elbowGroup;
  const rightElbow = rightArmParts.elbowGroup;
  bodyGroup.add(leftArm, rightArm);

  // Arsenal 3D Esculpido c/ 6 Texturas PBR & BumpMaps para TODAS as 5 classes!
  const weaponMats = getSharedWeaponMaterials(
    custom.weaponFinish ?? 0,
    custom.primary,
    custom.secondary,
    MAT.assassinGlow,
  );

  let accentMesh: THREE.Object3D | undefined;

  if (cls === 'tanque') {
    const shieldGroup = buildTankShield(custom.weapon, weaponMats);
    // Compensa a dobra do antebraço (-1.43 rad) e abre o escudo bem voltado PRA FRENTE (+Z)!
    shieldGroup.position.set(-0.08, -0.20, 0.12);
    shieldGroup.rotation.order = 'XZY';
    shieldGroup.rotation.set(1.42, -0.58, 0.06);
    shieldGroup.scale.setScalar(WEAPON_SCALE);
    leftElbow.add(shieldGroup);

    const built = buildTankWeapon(custom.weapon, weaponMats);
    // Ordem XZY: Y = -Math.PI/2 gira o fio (+X) para +Z (PRA FRENTE, longe do rosto do boneco!)
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.order = 'XZY';
    built.group.rotation.set(1.78, -Math.PI / 2, -0.22);
    built.group.scale.setScalar(WEAPON_SCALE);
    rightElbow.add(built.group);
  } else if (cls === 'guerreiro') {
    const built = buildWarriorWeapon(custom.weapon, weaponMats);
    // Ordem XZY: Y = -Math.PI/2 gira o fio (+X) da espada/machado/alabarda para +Z (PRA FRENTE!)
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.order = 'XZY';
    built.group.rotation.set(1.88, -Math.PI / 2, -0.26);
    built.group.scale.setScalar(WEAPON_SCALE);
    rightElbow.add(built.group);
  } else if (cls === 'assassino') {
    const leftW = buildAssassinWeapon(custom.weapon, -1, weaponMats);
    leftW.group.position.set(0, -0.21, 0);
    leftW.group.rotation.order = 'XZY';
    leftW.group.rotation.set(1.48, 0, 0.58);
    leftW.group.scale.setScalar(WEAPON_SCALE);
    leftElbow.add(leftW.group);

    const rightW = buildAssassinWeapon(custom.weapon, 1, weaponMats);
    rightW.group.position.set(0, -0.21, 0);
    rightW.group.rotation.order = 'XZY';
    rightW.group.rotation.set(1.48, 0, -0.58);
    rightW.group.scale.setScalar(WEAPON_SCALE);
    rightElbow.add(rightW.group);
  } else if (cls === 'mago') {
    const built = buildMageWeapon(custom.weapon, weaponMats);
    // Mão segurando na base do cajado, cristal apontando pra cima e pra frente!
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.set(1.82, 0, -0.18);
    built.group.scale.setScalar(WEAPON_SCALE);
    accentMesh = built.accentMesh;
    rightElbow.add(built.group);
  } else if (cls === 'curandeiro') {
    const built = buildHealerWeapon(custom.weapon, weaponMats);
    // Mão segurando na base do báculo, topo apontando pra cima e pra frente!
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.set(1.82, 0, -0.18);
    built.group.scale.setScalar(WEAPON_SCALE);
    accentMesh = built.accentMesh;
    rightElbow.add(built.group);
  }

  // Cabeça em medalhão 3D conectada ao pescoço (y = 1.66) com ordem YXZ:
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, -0.02);
  headGroup.rotation.order = 'YXZ';
  headGroup.rotation.x = -0.42;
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

  // Acessório de Cabeça (19 opções universais em camadas — sempre acima do rosto!)
  const headId = custom.head ?? baseSkin.head;
  const headAccessory = buildHeadAccessory(headId, {
    primary: customPrimary,
    secondary: trimMat,
    gold: MAT.gold,
    steel: MAT.steel,
    haloGold: trimMat,
  });
  if (headAccessory) {
    headGroup.add(headAccessory.group);
    if (headAccessory.accentMesh && !accentMesh) accentMesh = headAccessory.accentMesh;
  }

  // Silhueta própria de cada classe (e um pouco diferente em cada pessoa)
  applySilhouette(cls, char.id, {
    bodyGroup,
    headGroup,
    arms: [leftArm, rightArm],
    legs: [leftLeg, rightLeg],
    body: customPrimary,
    accent: customSecondary,
  });

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    accentMesh,
    capeMesh,
    headFaceMat,
    headRimMat,
    disposableMaterials,
    classe: cls,
    skinId,
  };
}

