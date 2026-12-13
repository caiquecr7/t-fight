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
import { hashSeed } from '../engine/rng';
import type { TeamSide } from './engine';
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
} from './skinPresets';
import {
  buildAssassinWeapon,
  buildHealerWeapon,
  buildMageWeapon,
  buildTankShield,
  buildTankWeapon,
  buildWarriorWeapon,
  getSharedWeaponMaterials,
  WEAPON_COUNT_PER_CLASS,
  WEAPON_FINISH_COUNT,
  WEAPON_FINISH_LABELS,
  WEAPON_LABELS,
} from './weaponPresets';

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

export interface SkinCustomization {
  body: number;
  legs: number;
  arms: number;
  boots: number;
  weapon: number;
  weaponFinish?: number;
  pattern: number;
  head: number;
  pauldron?: number;
  cape?: number;
  primary: string;
  secondary: string;
}

export const CLASS_DEFAULT_COLORS: Record<ClassId, { primary: string; secondary: string; pattern: number; head: number }> = {
  tanque: { primary: '#2563eb', secondary: '#38bdf8', pattern: 1, head: 0 },
  guerreiro: { primary: '#dc2626', secondary: '#fbbf24', pattern: 1, head: 0 },
  assassino: { primary: '#6d28d9', secondary: '#f0abfc', pattern: 2, head: 0 },
  mago: { primary: '#0891b2', secondary: '#38f2ff', pattern: 2, head: 6 },
  curandeiro: { primary: '#e2f7eb', secondary: '#10b981', pattern: 0, head: 7 },
};

/** 12 paletas harmônicas curadas — garante skins lindas E máximo reaproveitamento de materiais na GPU! */
export const HARMONIC_PALETTES: ReadonlyArray<{ primary: string; secondary: string }> = [
  { primary: '#2563eb', secondary: '#38bdf8' }, // Cobalto & Ciano
  { primary: '#dc2626', secondary: '#fbbf24' }, // Rubro & Ouro
  { primary: '#6d28d9', secondary: '#f0abfc' }, // Roxo & Neon
  { primary: '#0891b2', secondary: '#67e8f9' }, // Oceano & Cristal
  { primary: '#059669', secondary: '#a3e635' }, // Esmeralda & Limão
  { primary: '#1e293b', secondary: '#f97316' }, // Obsidiana & Fogo
  { primary: '#be185d', secondary: '#fde047' }, // Carmesim & Solar
  { primary: '#4338ca', secondary: '#2dd4bf' }, // Índigo & Hextech
  { primary: '#b45309', secondary: '#fef08a' }, // Bronze & Dourado
  { primary: '#0f766e', secondary: '#fb7185' }, // Jade & Coral
  { primary: '#334155', secondary: '#38bdf8' }, // Aço & Gelo
  { primary: '#7c2d12', secondary: '#fb923c' }, // Magma & Brasa
];

export const DEFAULT_SKIN_CUSTOMIZATION: SkinCustomization = {
  body: 0,
  legs: 0,
  arms: 0,
  boots: 0,
  weapon: 0,
  pattern: 0,
  head: 0,
  primary: '#6d28d9',
  secondary: '#f0abfc',
};

/**
 * Gera uma skin aleatória DETERMINÍSTICA baseada apenas em `charId` + `classe`!
 * - Toda carta existente e qualquer carta nova ganha automaticamente sua própria skin fixa.
 * - 100% sincronizada entre todos os jogadores no online sem precisar salvar nada no servidor.
 */
export function defaultSkinForCharacter(charId: string, classe: ClassId): SkinCustomization {
  const h1 = hashSeed(`t-fight-skin-v3:a:${charId}`);
  const h2 = hashSeed(`t-fight-skin-v3:b:${charId}`);
  const h3 = hashSeed(`t-fight-skin-v3:c:${charId}`);
  const pal = HARMONIC_PALETTES[h1 % HARMONIC_PALETTES.length];

  // ~68% das cartas ganham acessório de cabeça estiloso; Magos/Curandeiros priorizam chapéu/auréola!
  let head = 0;
  const headRoll = h3 % 100;
  if (classe === 'mago' && headRoll < 45) head = 6;
  else if (classe === 'curandeiro' && headRoll < 45) head = 7;
  else if (headRoll < 68) head = 1 + ((h3 >>> 4) % (HEAD_ACCESSORY_COUNT - 1));

  return {
    body: (h1 >>> 4) % BODY_VARIANTS.length,
    legs: (h1 >>> 9) % LEG_VARIANTS.length,
    arms: (h2 >>> 2) % ARM_VARIANTS.length,
    boots: (h2 >>> 7) % BOOT_VARIANTS.length,
    weapon: (h2 >>> 12) % WEAPON_LABELS[classe].length,
    weaponFinish: (h3 >>> 13) % WEAPON_FINISH_COUNT,
    pattern: (h3 >>> 8) % SKIN_PATTERN_COUNT,
    head,
    pauldron: (h1 >>> 14) % PAULDRON_COUNT,
    cape: (h2 >>> 16) % (CAPE_COUNT - 1),
    primary: pal.primary,
    secondary: pal.secondary,
  };
}

export function defaultSkinForClass(classe: ClassId): SkinCustomization {
  const c = CLASS_DEFAULT_COLORS[classe];
  return {
    body: 0,
    legs: 0,
    arms: 0,
    boots: 0,
    weapon: 0,
    pattern: c.pattern,
    head: c.head,
    primary: c.primary,
    secondary: c.secondary,
  };
}

export const SKIN_SLOT_COUNTS = {
  body: BODY_VARIANTS.length,
  legs: LEG_VARIANTS.length,
  arms: ARM_VARIANTS.length,
  boots: BOOT_VARIANTS.length,
  weapon: WEAPON_COUNT_PER_CLASS,
  pattern: SKIN_PATTERN_COUNT,
  head: HEAD_ACCESSORY_COUNT,
  pauldron: PAULDRON_COUNT,
  cape: CAPE_COUNT,
} as const;

export const SKIN_VARIANT_LABELS = {
  body: ['Clássico', 'Esguio', 'Armadura V', 'Colosso', 'Manto Real', 'Samurai', 'Cyber', 'Arcano', 'Gladiador', 'Bastião'],
  legs: ['Clássico', 'Blindado', 'Robusto', 'Ágil', 'Reforçado', 'Atlético', 'Pesado', 'Cyber', 'Tático', 'Mecha'],
  arms: ['Clássico', 'Blindado', 'Manopla', 'Ágil', 'Manga Mago', 'Colosso', 'Guerreiro', 'Cyber', 'Pesado', 'Mecha'],
  boots: ['Clássico', 'Bota Alta', 'Cano Curto', 'Armadura', 'Ponta Fina', 'Pesada', 'Tratorada', 'Cyber', 'Cano Longo', 'Mecha'],
  weapon: WEAPON_LABELS,
} as const;

/** Cache compartilhado de materiais pintados (pattern + primary + secondary) — 0 alocação por luta na GPU! */
const MAX_MAT_CACHE = 96;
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

  if (paintedMatCache.size >= MAX_MAT_CACHE) {
    const oldest = paintedMatCache.keys().next().value;
    if (oldest) {
      const m = paintedMatCache.get(oldest);
      m?.body.dispose();
      m?.cape.dispose();
      m?.accent.dispose();
      paintedMatCache.delete(oldest);
    }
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

const SKIN_STORAGE_KEY = 't-fight:skin-customizations:v1';
let skinStorageCache: Record<string, SkinCustomization> | null = null;

function readSkinCustomizations(): Record<string, SkinCustomization> {
  if (skinStorageCache) return skinStorageCache;
  if (typeof localStorage === 'undefined') return {};
  try {
    skinStorageCache = JSON.parse(localStorage.getItem(SKIN_STORAGE_KEY) ?? '{}') as Record<string, SkinCustomization>;
    return skinStorageCache;
  } catch {
    skinStorageCache = {};
    return skinStorageCache;
  }
}

export function hasCustomSkin(charId: string): boolean {
  return Boolean(readSkinCustomizations()[charId]);
}

export function getSavedSkinIds(): Set<string> {
  return new Set(Object.keys(readSkinCustomizations()));
}

export function getSkinCustomization(charId: string, classe?: ClassId): SkinCustomization {
  const saved = readSkinCustomizations()[charId];
  const base = classe ? defaultSkinForCharacter(charId, classe) : DEFAULT_SKIN_CUSTOMIZATION;
  return { ...base, ...(saved ?? {}) };
}

export function saveSkinCustomization(charId: string, value: SkinCustomization) {
  const all = { ...readSkinCustomizations(), [charId]: { ...value } };
  skinStorageCache = all;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(all));
  }
}

export function resetSkinCustomization(charId: string) {
  const all = { ...readSkinCustomizations() };
  delete all[charId];
  skinStorageCache = all;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(all));
  }
}

export interface SkinSyncResult {
  synced: boolean;
  locked: boolean;
}

export interface SkinMutationResult {
  ok: boolean;
  synced?: boolean;
  offline?: boolean;
  locked?: boolean;
  erro?: string;
}

/** Busca todas as skins customizadas salvas no banco SQLite do servidor (mantém cópia no localStorage para modo offline). */
export async function hydrateSkinsFromServer(): Promise<SkinSyncResult> {
  if (typeof fetch === 'undefined') return { synced: false, locked: false };
  try {
    const res = await fetch('/api/skins', { cache: 'no-store' });
    if (!res.ok) return { synced: false, locked: false };
    const data = (await res.json()) as { skins?: Record<string, SkinCustomization>; bloqueado?: boolean };
    if (data.skins && typeof data.skins === 'object' && !Array.isArray(data.skins)) {
      skinStorageCache = { ...data.skins };
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(skinStorageCache));
      }
    }
    return { synced: true, locked: Boolean(data.bloqueado) };
  } catch {
    return { synced: false, locked: false };
  }
}

/** Salva a skin no banco SQLite do servidor (global para todos) ou no localStorage se estiver offline. */
export async function saveSkinToServer(charId: string, value: SkinCustomization): Promise<SkinMutationResult> {
  if (typeof fetch === 'undefined') {
    saveSkinCustomization(charId, value);
    return { ok: true, offline: true };
  }
  try {
    const res = await fetch(`/api/skins/${encodeURIComponent(charId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(value),
    });
    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as { erro?: string };
      return { ok: false, locked: true, erro: body.erro ?? 'Há uma partida em andamento. Aguarde terminar para alterar as skins!' };
    }
    if (res.ok) {
      saveSkinCustomization(charId, value);
      return { ok: true, synced: true };
    }
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      saveSkinCustomization(charId, value);
      return { ok: true, offline: true };
    }
    const body = (await res.json().catch(() => ({}))) as { erro?: string };
    return { ok: false, erro: body.erro ?? 'Não foi possível salvar a skin.' };
  } catch {
    saveSkinCustomization(charId, value);
    return { ok: true, offline: true };
  }
}

/** Remove a skin customizada do banco SQLite do servidor (restaura padrão) ou do localStorage se estiver offline. */
export async function resetSkinOnServer(charId: string): Promise<SkinMutationResult> {
  if (typeof fetch === 'undefined') {
    resetSkinCustomization(charId);
    return { ok: true, offline: true };
  }
  try {
    const res = await fetch(`/api/skins/${encodeURIComponent(charId)}`, { method: 'DELETE' });
    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as { erro?: string };
      return { ok: false, locked: true, erro: body.erro ?? 'Há uma partida em andamento. Aguarde terminar para alterar as skins!' };
    }
    if (res.ok) {
      resetSkinCustomization(charId);
      return { ok: true, synced: true };
    }
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      resetSkinCustomization(charId);
      return { ok: true, offline: true };
    }
    const body = (await res.json().catch(() => ({}))) as { erro?: string };
    return { ok: false, erro: body.erro ?? 'Não foi possível restaurar a skin.' };
  } catch {
    resetSkinCustomization(charId);
    return { ok: true, offline: true };
  }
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

  // Número OVR estilo brasão na FRENTE e nas COSTAS (quando há capa, vai bordado fora da capa sem nunca atravessar!)
  const ovrMat = getOvrBadgeMat(char.ovr);
  const frontZ = Math.max(0.25, bodyHalfZ + 0.025);
  const frontOvr = new THREE.Mesh(GEO.ovrPlate, ovrMat);
  frontOvr.position.set(0, 0.90, frontZ);
  bodyGroup.add(frontOvr);

  const backOvr = new THREE.Mesh(GEO.ovrPlate, ovrMat);
  backOvr.rotation.y = Math.PI;
  if (capeMesh) {
    // Acompanha o balanço da capa pelo lado externo (costas), nunca corta a malha!
    backOvr.position.set(0, -0.32, -0.145);
    backOvr.rotation.x = 0.16;
    capeMesh.add(backOvr);
  } else {
    backOvr.position.set(0, 0.90, -Math.max(0.25, bodyHalfZ + 0.025));
    bodyGroup.add(backOvr);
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
    leftElbow.add(shieldGroup);

    const built = buildTankWeapon(custom.weapon, weaponMats);
    // Ordem XZY: Y = -Math.PI/2 gira o fio (+X) para +Z (PRA FRENTE, longe do rosto do boneco!)
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.order = 'XZY';
    built.group.rotation.set(1.78, -Math.PI / 2, -0.22);
    rightElbow.add(built.group);
  } else if (cls === 'guerreiro') {
    const built = buildWarriorWeapon(custom.weapon, weaponMats);
    // Ordem XZY: Y = -Math.PI/2 gira o fio (+X) da espada/machado/alabarda para +Z (PRA FRENTE!)
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.order = 'XZY';
    built.group.rotation.set(1.88, -Math.PI / 2, -0.26);
    rightElbow.add(built.group);
  } else if (cls === 'assassino') {
    const leftW = buildAssassinWeapon(custom.weapon, -1, weaponMats);
    leftW.group.position.set(0, -0.21, 0);
    leftW.group.rotation.order = 'XZY';
    leftW.group.rotation.set(1.48, 0, 0.58);
    leftElbow.add(leftW.group);

    const rightW = buildAssassinWeapon(custom.weapon, 1, weaponMats);
    rightW.group.position.set(0, -0.21, 0);
    rightW.group.rotation.order = 'XZY';
    rightW.group.rotation.set(1.48, 0, -0.58);
    rightElbow.add(rightW.group);
  } else if (cls === 'mago') {
    const built = buildMageWeapon(custom.weapon, weaponMats);
    // Mão segurando na base do cajado, cristal apontando pra cima e pra frente!
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.set(1.82, 0, -0.18);
    accentMesh = built.accentMesh;
    rightElbow.add(built.group);
  } else if (cls === 'curandeiro') {
    const built = buildHealerWeapon(custom.weapon, weaponMats);
    // Mão segurando na base do báculo, topo apontando pra cima e pra frente!
    built.group.position.set(0, -0.21, 0);
    built.group.rotation.set(1.82, 0, -0.18);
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

  // Reset base limpo de todas as 8 articulações antes de compor a pose do frame
  let bodyY = 0;
  let bodyRotX = 0;
  let bodyRotY = 0;
  let bodyRotZ = 0;
  let scaleX = 1;
  let scaleY = 1;
  let scaleZ = 1;

  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  // Atenção ao sinal de Z: braço aponta em -Y, então leftArm.z < 0 abre pra FORA e rightArm.z > 0 abre pra FORA!
  rig.leftArm.rotation.set(0, 0, -0.28);
  rig.rightArm.rotation.set(0, 0, 0.28);
  rig.leftElbow.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0);

  // 1. Base: Stun / Caminhada por classe / Idle com postura exclusiva por classe!
  if (stunned) {
    const dizzy = time * 11 + phaseOffset;
    bodyY = -0.02;
    bodyRotZ = Math.sin(dizzy) * 0.22;
    bodyRotX = Math.cos(dizzy) * 0.14;
    rig.leftLeg.rotation.set(-0.2, 0, -0.08);
    rig.rightLeg.rotation.set(-0.2, 0, 0.08);
    rig.leftKnee.rotation.x = 0.35;
    rig.rightKnee.rotation.x = 0.35;
    rig.leftArm.rotation.set(-0.3, 0, -0.72 - Math.sin(dizzy) * 0.25);
    rig.rightArm.rotation.set(-0.3, 0, 0.72 + Math.sin(dizzy) * 0.25);
    rig.leftElbow.rotation.x = -0.7;
    rig.rightElbow.rotation.x = -0.7;
  } else if (walking) {
    const stride = Math.sin(time * 16 + phaseOffset);
    const liftL = Math.max(0, -stride);
    const liftR = Math.max(0, stride);

    if (rig.classe === 'assassino') {
      // Corrida NARUTO: tronco bem inclinado pra frente + braços esticados pra TRÁS e ABERTOS pros lados!
      bodyY = -0.09 + Math.abs(stride) * 0.13;
      bodyRotX = 0.44;
      bodyRotZ = stride * 0.08;
      rig.leftLeg.rotation.set(stride * 0.85 - 0.35, 0, -0.10);
      rig.rightLeg.rotation.set(-stride * 0.85 - 0.35, 0, 0.10);
      rig.leftKnee.rotation.x = 0.55 + liftL * 0.95;
      rig.rightKnee.rotation.x = 0.55 + liftR * 0.95;
      rig.leftArm.rotation.set(1.18 + stride * 0.10, 0, -0.44);
      rig.rightArm.rotation.set(1.18 - stride * 0.10, 0, 0.44);
      rig.leftElbow.rotation.x = 0.06;
      rig.rightElbow.rotation.x = 0.06;
    } else if (rig.classe === 'mago') {
      // Mago desliza misticamente flutuando acima do chão, cajado à frente!
      const glide = Math.sin(time * 6 + phaseOffset);
      bodyY = 0.16 + glide * 0.06;
      bodyRotX = 0.18;
      bodyRotZ = glide * 0.06;
      rig.leftLeg.rotation.set(0.28 + glide * 0.1, 0, -0.06);
      rig.rightLeg.rotation.set(0.42 - glide * 0.1, 0, 0.06);
      rig.leftKnee.rotation.x = 0.45;
      rig.rightKnee.rotation.x = 0.55;
      rig.rightArm.rotation.set(-0.55, 0, 0.34);
      rig.rightElbow.rotation.x = -0.72;
      rig.leftArm.rotation.set(-0.25, 0, -0.48);
      rig.leftElbow.rotation.x = -0.55;
    } else if (rig.classe === 'tanque') {
      // Marcha pesada com escudo firme à frente e martelo no ombro!
      const stomp = Math.sin(time * 12 + phaseOffset);
      bodyY = Math.abs(stomp) * 0.10;
      bodyRotX = 0.12;
      bodyRotZ = stomp * 0.09;
      rig.leftLeg.rotation.set(stomp * 0.65, 0, -0.08);
      rig.rightLeg.rotation.set(-stomp * 0.65, 0, 0.08);
      rig.leftKnee.rotation.x = Math.max(0, -stomp) * 0.75 + 0.15;
      rig.rightKnee.rotation.x = Math.max(0, stomp) * 0.75 + 0.15;
      rig.leftArm.rotation.set(-0.48, 0.35, -0.22);
      rig.leftElbow.rotation.x = -0.85;
      rig.rightArm.rotation.set(-0.5 + stomp * 0.35, 0, 0.38);
      rig.rightElbow.rotation.x = -0.75;
    } else if (rig.classe === 'guerreiro') {
      // Corrida decidida segurando o espadão pronto ao lado!
      bodyY = Math.abs(stride) * 0.15;
      bodyRotX = 0.20;
      bodyRotZ = stride * 0.10;
      rig.leftLeg.rotation.set(stride * 0.78, 0, -0.06);
      rig.rightLeg.rotation.set(-stride * 0.78, 0, 0.06);
      rig.leftKnee.rotation.x = 0.2 + liftL * 0.85;
      rig.rightKnee.rotation.x = 0.2 + liftR * 0.85;
      rig.leftArm.rotation.set(-stride * 0.55, 0, -0.38);
      rig.leftElbow.rotation.x = -0.55;
      rig.rightArm.rotation.set(-0.45 + stride * 0.25, 0, 0.45);
      rig.rightElbow.rotation.x = -0.85;
    } else {
      // Curandeiro: corrida leve segurando o báculo alto!
      bodyY = Math.abs(stride) * 0.14;
      bodyRotX = 0.12;
      bodyRotZ = stride * 0.08;
      rig.leftLeg.rotation.set(stride * 0.7, 0, -0.05);
      rig.rightLeg.rotation.set(-stride * 0.7, 0, 0.05);
      rig.leftKnee.rotation.x = 0.15 + liftL * 0.75;
      rig.rightKnee.rotation.x = 0.15 + liftR * 0.75;
      rig.leftArm.rotation.set(-stride * 0.45, 0, -0.36);
      rig.leftElbow.rotation.x = -0.5;
      rig.rightArm.rotation.set(-0.65, 0, 0.34);
      rig.rightElbow.rotation.x = -0.7;
    }
  } else {
    // POSTURAS IDLE EXCLUSIVAS POR CLASSE!
    const speed = hasted ? 6.2 : 3.0;
    const breath = Math.sin(time * speed + phaseOffset);

    if (rig.classe === 'assassino') {
      // ASSASSINO PARADO: tronco ereto equilibrado, leve flexão de joelhos e braços/lâminas bem abertos pra fora!
      bodyY = -0.04 + breath * 0.022;
      bodyRotX = 0.05 + breath * 0.015;
      bodyRotY = -0.08;
      rig.leftLeg.rotation.set(-0.30, 0, -0.12);
      rig.rightLeg.rotation.set(-0.18, 0, 0.12);
      rig.leftKnee.rotation.x = 0.54;
      rig.rightKnee.rotation.x = 0.36;
      rig.leftArm.rotation.set(0.24 + breath * 0.07, 0, -0.58);
      rig.rightArm.rotation.set(0.24 - breath * 0.07, 0, 0.58);
      rig.leftElbow.rotation.x = -0.28;
      rig.rightElbow.rotation.x = -0.28;
    } else if (rig.classe === 'guerreiro') {
      // GUERREIRO: base firme semi-agachada de espadachim + espadão erguido ao lado!
      bodyY = -0.03 + breath * 0.025;
      bodyRotX = 0.08;
      bodyRotY = -0.16;
      rig.leftLeg.rotation.set(-0.22, 0, -0.12);
      rig.rightLeg.rotation.set(0.10, 0, 0.12);
      rig.leftKnee.rotation.x = 0.38;
      rig.rightKnee.rotation.x = 0.20;
      rig.leftArm.rotation.set(-0.24 + breath * 0.08, 0, -0.40);
      rig.leftElbow.rotation.x = -0.62;
      rig.rightArm.rotation.set(-0.58 - breath * 0.08, 0, 0.48);
      rig.rightElbow.rotation.set(-0.88, 0, 0);
    } else if (rig.classe === 'tanque') {
      // TANQUE: postura pesada de muralha com escudão firme na frente e martelo pronto!
      bodyY = -0.04 + breath * 0.02;
      bodyRotX = 0.06;
      bodyRotY = 0.12;
      rig.leftLeg.rotation.set(-0.20, 0, -0.12);
      rig.rightLeg.rotation.set(-0.14, 0, 0.12);
      rig.leftKnee.rotation.x = 0.34;
      rig.rightKnee.rotation.x = 0.26;
      rig.leftArm.rotation.set(-0.55 + breath * 0.05, 0.45, -0.25);
      rig.leftElbow.rotation.x = -0.88;
      rig.rightArm.rotation.set(-0.48 - breath * 0.07, 0, 0.44);
      rig.rightElbow.rotation.x = -0.82;
    } else if (rig.classe === 'mago') {
      // MAGO: postura mística levitando suave, cajado erguido à frente e mão esquerda canalizando!
      bodyY = 0.10 + breath * 0.055;
      bodyRotX = 0.04;
      bodyRotZ = Math.sin(time * 1.8 + phaseOffset) * 0.035;
      rig.leftLeg.rotation.set(0.14 + breath * 0.06, 0, -0.06);
      rig.rightLeg.rotation.set(0.24 - breath * 0.06, 0, 0.06);
      rig.leftKnee.rotation.x = 0.32;
      rig.rightKnee.rotation.x = 0.42;
      rig.leftArm.rotation.set(-0.48 + breath * 0.12, 0, -0.48);
      rig.leftElbow.rotation.x = -0.85;
      rig.rightArm.rotation.set(-0.62 - breath * 0.08, 0, 0.36);
      rig.rightElbow.rotation.x = -0.78;
    } else {
      // CURANDEIRO: postura ereta e graciosa, báculo sagrado erguido ao lado!
      bodyY = breath * 0.032;
      bodyRotZ = Math.sin(time * 1.7 + phaseOffset) * 0.028;
      rig.leftLeg.rotation.set(-0.06, 0, -0.05);
      rig.rightLeg.rotation.set(0.06, 0, 0.05);
      rig.leftKnee.rotation.x = 0.12;
      rig.rightKnee.rotation.x = 0.08;
      rig.leftArm.rotation.set(-0.38 + breath * 0.08, 0, -0.36);
      rig.leftElbow.rotation.x = -0.82;
      rig.rightArm.rotation.set(-0.70 - breath * 0.08, 0, 0.36);
      rig.rightElbow.rotation.x = -0.72;
    }
  }

  // 2. SUPER ATAQUE / ULTIMATE (Coreografia exclusiva por classe + modo épico ★★★!)
  if (!stunned && castGlow > 0.02) {
    const p = Math.max(0, Math.min(1, castProgress > 0 ? castProgress : 1 - Math.min(1, castGlow)));
    const arc = Math.sin(p * Math.PI);
    const boost = isStar3Cast ? 1.38 : 1.0;

    if (rig.classe === 'guerreiro') {
      // Salto alto + ciclone 360° (720° no ★★★!) com o espadão estendido cortando em volta!
      bodyY = arc * 1.15 * boost;
      const spins = isStar3Cast ? Math.PI * 4 : Math.PI * 2;
      bodyRotY = easeOutCubic(p) * spins;
      bodyRotX = p < 0.72 ? 0.22 : 0.38 * (1 - (p - 0.72) / 0.28);
      rig.rightArm.rotation.set(-1.35 + p * 0.9, -0.3, -1.35);
      rig.rightElbow.rotation.set(-0.25, 0, 0);
      rig.leftArm.rotation.set(-0.85, 0.2, 0.95);
      rig.leftElbow.rotation.x = -0.6;
      rig.leftLeg.rotation.set(-0.65 * arc, 0, 0.18);
      rig.rightLeg.rotation.set(0.45 * arc, 0, -0.18);
      rig.leftKnee.rotation.x = 1.1 * arc;
      rig.rightKnee.rotation.x = 0.7 * arc;
      if (p > 0.78) {
        const land = Math.sin(((p - 0.78) / 0.22) * Math.PI);
        scaleX = 1 + land * 0.22;
        scaleY = 1 - land * 0.22;
        scaleZ = 1 + land * 0.22;
      }
    } else if (rig.classe === 'tanque') {
      // Ground Slam! Pula erguendo martelo lá no alto com cotovelo aberto → desce esmagando o chão!
      if (p < 0.55) {
        const up = Math.sin((p / 0.55) * Math.PI * 0.5);
        bodyY = up * 0.95 * boost;
        bodyRotX = -0.24 * up;
        rig.rightArm.rotation.set(-2.75 * up, 0, -0.35);
        rig.rightElbow.rotation.x = -0.35 * up;
        rig.leftArm.rotation.set(-1.45 * up, 0.55 * up, 0.35);
        rig.leftElbow.rotation.x = -0.85;
        rig.leftLeg.rotation.x = -0.55 * up;
        rig.rightLeg.rotation.x = -0.35 * up;
        rig.leftKnee.rotation.x = 1.0 * up;
        rig.rightKnee.rotation.x = 0.85 * up;
        scaleY = 1 + up * 0.14;
        scaleX = 1 - up * 0.08;
        scaleZ = 1 - up * 0.08;
      } else {
        const slamT = (p - 0.55) / 0.45;
        const drop = Math.max(0, 1 - slamT * 4.0);
        bodyY = -0.08 * (1 - drop) + drop * 0.95 * boost;
        const impact = slamT < 0.4 ? Math.sin((slamT / 0.4) * Math.PI) : 0;
        bodyRotX = 0.42 * (1 - slamT);
        rig.rightArm.rotation.set(0.35 * (1 - slamT * 0.5), 0, -0.25);
        rig.rightElbow.rotation.x = -0.25;
        rig.leftArm.rotation.set(-0.6, 0.65, 0.25);
        rig.leftElbow.rotation.x = -0.85;
        rig.leftLeg.rotation.x = -0.45 * (1 - slamT * 0.5);
        rig.rightLeg.rotation.x = -0.45 * (1 - slamT * 0.5);
        rig.leftKnee.rotation.x = 0.85 * (1 - slamT * 0.5);
        rig.rightKnee.rotation.x = 0.85 * (1 - slamT * 0.5);
        scaleX = 1 + impact * 0.28;
        scaleY = 1 - impact * 0.28;
        scaleZ = 1 + impact * 0.28;
      }
    } else if (rig.classe === 'assassino') {
      // Mortal / Furacão Ninja com adagas abertas pra FORA em X e joelhos recolhidos no ar!
      bodyY = arc * 1.0 * boost;
      const spins = isStar3Cast ? Math.PI * 4 : Math.PI * 2;
      bodyRotY = p * spins;
      bodyRotX = arc * 0.6;
      rig.rightArm.rotation.set(-0.8, 0, 1.35);
      rig.leftArm.rotation.set(-0.8, 0, -1.35);
      rig.rightElbow.rotation.x = -0.25;
      rig.leftElbow.rotation.x = -0.25;
      rig.leftLeg.rotation.x = -0.85 * arc;
      rig.rightLeg.rotation.x = -0.35 * arc;
      rig.leftKnee.rotation.x = 1.45 * arc;
      rig.rightKnee.rotation.x = 1.1 * arc;
      scaleY = 1 + arc * 0.14;
      scaleX = 1 - arc * 0.08;
    } else if (rig.classe === 'mago') {
      // Levitação Arcana: sobe flutuando erguendo o cajado → dispara apontando a ponta do cristal!
      bodyY = 0.12 + arc * 0.9 * boost;
      if (p < 0.58) {
        const ch = easeOutCubic(p / 0.58);
        bodyRotX = -0.2 * ch;
        rig.rightArm.rotation.set(-2.3 * ch, 0, -0.55 * ch);
        rig.rightElbow.rotation.x = -0.35;
        rig.leftArm.rotation.set(-1.95 * ch, 0.2, 0.65 * ch);
        rig.leftElbow.rotation.x = -0.55;
        rig.leftLeg.rotation.x = 0.3 * ch;
        rig.rightLeg.rotation.x = -0.15 * ch;
        rig.leftKnee.rotation.x = 0.55 * ch;
        rig.rightKnee.rotation.x = 0.4 * ch;
      } else {
        const rel = (p - 0.58) / 0.42;
        const thrust = Math.sin(rel * Math.PI);
        bodyRotX = 0.28 * thrust;
        rig.rightArm.rotation.set(-1.25, 0, -0.22);
        rig.rightElbow.rotation.x = -0.15;
        rig.leftArm.rotation.set(-1.15, 0.25, 0.35);
        rig.leftElbow.rotation.x = -0.2;
        scaleX = 1 + thrust * 0.12;
        scaleY = 1 - thrust * 0.1;
      }
    } else {
      // Curandeiro: Ascensão Angelical erguendo o báculo sagrado lá no alto!
      bodyY = arc * 0.92 * boost;
      bodyRotY = Math.sin(p * Math.PI * 2) * 0.22;
      bodyRotX = -0.16 * arc;
      rig.rightArm.rotation.set(-2.5 * arc, 0, -0.45 * arc);
      rig.rightElbow.rotation.x = -0.25;
      rig.leftArm.rotation.set(-1.85 * arc, 0, 0.78 * arc);
      rig.leftElbow.rotation.x = -0.35;
      rig.leftLeg.rotation.x = 0.22 * arc;
      rig.rightLeg.rotation.x = 0.15 * arc;
      rig.leftKnee.rotation.x = 0.4 * arc;
      rig.rightKnee.rotation.x = 0.3 * arc;
    }
  } else if (!stunned && attackProgress > 0) {
    // 3. ATAQUE NORMAL EM 3 TEMPOS FOCADO NAS ARMAS (Wind-up 0..0.28 → Golpe c/ Arma 0.28..0.60 → Retorno 0.60..1.0)
    const p = Math.max(0, Math.min(1, attackProgress));
    const windup = p < 0.28 ? easeOutCubic(p / 0.28) : 0;
    const strike = p >= 0.28 && p < 0.6 ? easeOutCubic((p - 0.28) / 0.32) : p >= 0.6 ? 1 - (p - 0.6) / 0.4 : 0;
    const impactPeak = p >= 0.34 && p <= 0.62 ? Math.sin(((p - 0.34) / 0.28) * Math.PI) : 0;

    if (rig.classe === 'guerreiro') {
      // Puxa espadão lá atrás do ombro (cotovelo dobrado) → corte amplo diagonal varrendo com a lâmina!
      if (p < 0.28) {
        bodyRotY = -0.78 * windup;
        bodyRotX = -0.16 * windup;
        rig.rightArm.rotation.set(-2.15 * windup, -0.35 * windup, -0.85 * windup);
        rig.rightElbow.rotation.set(-1.15 * windup, 0, 0);
        rig.leftArm.rotation.set(-0.35 * windup, 0.3, 0.55);
        rig.leftElbow.rotation.x = -0.7;
      } else {
        bodyRotY = -0.78 + strike * 1.65;
        bodyRotX = -0.16 + strike * 0.44;
        bodyY += impactPeak * 0.10;
        // Estica o cotovelo no corte para a lâmina inteira varrer à frente!
        rig.rightArm.rotation.set(-2.15 + strike * 2.55, -0.35 + strike * 1.15, -0.85 + strike * 1.15);
        rig.rightElbow.rotation.set(-1.15 + strike * 0.95, 0, 0);
        rig.leftArm.rotation.set(-0.2 + strike * 0.4, 0.2, 0.55);
        rig.leftElbow.rotation.x = -0.5;
        scaleX = 1 + impactPeak * 0.12;
        scaleY = 1 - impactPeak * 0.1;
      }
    } else if (rig.classe === 'tanque') {
      // Firma escudão à frente + ergue o martelo lá no alto → martelada vertical esmagando!
      if (p < 0.3) {
        const w = easeOutCubic(p / 0.3);
        bodyRotX = -0.20 * w;
        bodyRotY = -0.22 * w;
        rig.rightArm.rotation.set(-2.55 * w, 0, -0.35);
        rig.rightElbow.rotation.x = -0.85 * w;
        rig.leftArm.rotation.set(-0.68, 0.65, 0.25);
        rig.leftElbow.rotation.x = -0.92;
      } else {
        bodyRotX = -0.20 + strike * 0.52;
        bodyRotY = -0.22 + strike * 0.45;
        rig.rightArm.rotation.set(-2.55 + strike * 2.95, 0.15 * strike, -0.35 + strike * 0.2);
        rig.rightElbow.rotation.x = -0.85 + strike * 0.68;
        rig.leftArm.rotation.set(-0.62, 0.72, 0.22);
        rig.leftElbow.rotation.x = -0.92;
        scaleX = 1 + impactPeak * 0.16;
        scaleY = 1 - impactPeak * 0.16;
        scaleZ = 1 + impactPeak * 0.16;
      }
    } else if (rig.classe === 'assassino') {
      // Combo ninja equilibrado de 3 tempos: corte direito → corte esquerdo → corte duplo em X!
      const combo = attackCount % 3;
      bodyY = -0.04 + impactPeak * 0.07;
      bodyRotX = 0.08 + strike * 0.14;
      rig.leftLeg.rotation.set(-0.34, 0, -0.14);
      rig.rightLeg.rotation.set(-0.20, 0, 0.14);
      rig.leftKnee.rotation.x = 0.60;
      rig.rightKnee.rotation.x = 0.40;

      if (combo === 2) {
        // Corte duplo em X!
        bodyRotY = 0;
        rig.rightArm.rotation.set(-1.35 * strike + 0.4 * windup, 0, 0.95 - strike * 0.6);
        rig.leftArm.rotation.set(-1.35 * strike + 0.4 * windup, 0, -0.95 + strike * 0.6);
        rig.rightElbow.rotation.x = -0.85 + strike * 0.7;
        rig.leftElbow.rotation.x = -0.85 + strike * 0.7;
      } else {
        const alt = combo === 0 ? 1 : -1;
        bodyRotY = alt * (-0.52 * windup + 0.95 * strike);
        if (alt > 0) {
          rig.rightArm.rotation.set(-1.45 * strike + 0.4 * windup, 0, 0.85 - strike * 0.55);
          rig.rightElbow.rotation.x = -0.9 + strike * 0.75;
          rig.leftArm.rotation.set(0.65, 0, -0.65);
          rig.leftElbow.rotation.x = -0.15;
        } else {
          rig.leftArm.rotation.set(-1.45 * strike + 0.4 * windup, 0, -0.85 + strike * 0.55);
          rig.leftElbow.rotation.x = -0.9 + strike * 0.75;
          rig.rightArm.rotation.set(0.65, 0, 0.65);
          rig.rightElbow.rotation.x = -0.15;
        }
      }
      scaleZ = 1 + impactPeak * 0.14;
      scaleY = 1 - impactPeak * 0.1;
    } else if (rig.classe === 'mago') {
      // Recua o cajado carregando energia → aponta a ponta do cristal pra frente disparando o feitiço!
      if (p < 0.32) {
        const w = easeOutCubic(p / 0.32);
        bodyRotX = -0.18 * w;
        bodyRotY = -0.22 * w;
        rig.rightArm.rotation.set(-1.85 * w, -0.2 * w, -0.52);
        rig.rightElbow.rotation.x = -1.05 * w;
        rig.leftArm.rotation.set(-0.9 * w, 0.35, 0.52);
        rig.leftElbow.rotation.x = -0.85;
      } else {
        bodyRotX = -0.18 + strike * 0.34;
        bodyRotY = -0.22 + strike * 0.32;
        rig.rightArm.rotation.set(-1.85 + strike * 0.68, -0.2 + strike * 0.25, -0.52 + strike * 0.28);
        rig.rightElbow.rotation.x = -1.05 + strike * 0.88;
        rig.leftArm.rotation.set(-0.9 + strike * 0.35, 0.35, 0.45);
        rig.leftElbow.rotation.x = -0.85 + strike * 0.5;
        scaleY = 1 + impactPeak * 0.1;
        scaleX = 1 - impactPeak * 0.06;
      }
    } else {
      // Curandeiro: ergue o báculo sagrado e faz um arco suave de cima pra baixo liberando luz!
      const arc = Math.sin(p * Math.PI);
      bodyY += arc * 0.09;
      bodyRotX = -0.10 * windup + 0.18 * strike;
      rig.rightArm.rotation.set(-2.15 * arc - 0.3, 0.28 * arc, -0.42);
      rig.rightElbow.rotation.x = -0.85 + strike * 0.65;
      rig.leftArm.rotation.set(-0.85 * arc - 0.3, 0.35, 0.45);
      rig.leftElbow.rotation.x = -0.8;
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

  if (rig.themeAuraUniforms) {
    rig.themeAuraUniforms.uTime.value = time;
  }

  if (rig.capeMesh) {
    const windSpeed = castGlow > 0.02 ? 12 : walking ? 9 : 3.2;
    const windAmp = castGlow > 0.02 ? 0.22 : walking ? 0.14 : 0.055;
    const baseLift = castGlow > 0.02 ? 0.34 : walking ? 0.28 : 0.16;
    rig.capeMesh.rotation.x = baseLift + Math.sin(time * windSpeed + phaseOffset) * windAmp;
  }

  if (rig.accentMesh) {
    const spinning = castGlow > 0.02 ? 12 : attackProgress > 0 ? 7 : 2.2;
    rig.accentMesh.rotation.y = time * spinning + phaseOffset;
    const pulse = castGlow > 0.02 ? (isStar3Cast ? 1.75 : 1.45) : attackProgress > 0 ? 1.25 : 1.0 + Math.sin(time * 4 + phaseOffset) * 0.07;
    rig.accentMesh.scale.setScalar(pulse);
  }
}
