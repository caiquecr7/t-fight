// Arsenal 3D Esculpido (40 armas multi-peça + 3 escudos estilizados):
// - Todas as geometrias (ExtrudeGeometry com curvas Bézier + bevel, LatheGeometry, anéis e cravos)
//   são criadas 1 única vez no carregamento do módulo e compartilhadas entre todos os bonecos → 60 FPS!

import * as THREE from 'three';
import type { ClassId } from '../engine/classes';

export const WEAPON_COUNT_PER_CLASS = 8;

export const WEAPON_LABELS: Record<ClassId, readonly string[]> = {
  guerreiro: [
    'Espadão Real',
    'Flamberge',
    'Machado Duplo',
    'Alabarda',
    'Claymore',
    'Machado Viking',
    'Lança Torneio',
    'Espada Rúnica',
  ],
  tanque: [
    'Martelo Guerra',
    'Marreta Espinhos',
    'Maça Estrelada',
    'Martelo Colosso',
    'Machado Pesado',
    'Picareta Guerra',
    'Maça Cravejada',
    'Lança Falange',
  ],
  assassino: [
    'Adagas Curvas',
    'Katanas Neon',
    'Foices Gêmeas',
    'Kunais Ninja',
    'Sais Ninja',
    'Garras Triplas',
    'Cimitarras',
    'Machadinhas',
  ],
  mago: [
    'Cajado Garras',
    'Lua Crescente',
    'Cajado Rúnico',
    'Cajado Fênix',
    'Tridente Astral',
    'Orbe Planetário',
    'Cristais Arcanos',
    'Cetro Estelar',
  ],
  curandeiro: [
    'Cruz Sagrada',
    'Báculo Ankh',
    'Flor de Lótus',
    'Asas de Anjo',
    'Lanterna Sagrada',
    'Báculo Solar',
    'Lira Dourada',
    'Cálice de Luz',
  ],
};

export interface WeaponMaterials {
  steel: THREE.Material;
  gold: THREE.Material;
  wood: THREE.Material;
  primary: THREE.Material;
  accent: THREE.Material;
  glow: THREE.Material;
}

export interface BuiltWeapon {
  group: THREE.Group;
  accentMesh?: THREE.Object3D;
}

// ============================================================================
// 1. Helpers de Extrusão Chanfrada & Curvas Bézier
// ============================================================================

function extrudeShape(shape: THREE.Shape, depth = 0.032, bevel = 0.016): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

function makeStraightBlade(halfW: number, len: number, tipLen: number, flare = 0.92): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-halfW, 0);
  s.lineTo(halfW, 0);
  s.lineTo(halfW * flare, len);
  s.lineTo(0, len + tipLen);
  s.lineTo(-halfW * flare, len);
  s.closePath();
  return extrudeShape(s, 0.028, 0.018);
}

/** Lâmina ondulada Flamberge com curvas senoidais dos dois lados! */
function makeFlambergeBlade(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.072, 0);
  s.lineTo(0.072, 0);
  const waves = 5;
  const segH = 0.96 / waves;
  for (let i = 0; i < waves; i++) {
    const y0 = i * segH;
    const yMid = y0 + segH * 0.5;
    const y1 = y0 + segH;
    const bulge = i % 2 === 0 ? 0.11 : 0.048;
    s.quadraticCurveTo(bulge, yMid, 0.068, y1);
  }
  s.lineTo(0, 1.20);
  for (let i = waves - 1; i >= 0; i--) {
    const y0 = i * segH;
    const yMid = y0 + segH * 0.5;
    const bulge = i % 2 === 0 ? -0.048 : -0.11;
    s.quadraticCurveTo(bulge, yMid, -0.068, y0);
  }
  s.closePath();
  return extrudeShape(s, 0.026, 0.016);
}

/** Lâmina de machado em meia-lua curva (para Machado Duplo, Alabarda e Viking). */
function makeAxeBlade(reach: number, height: number, curveBack = 0.06): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -height * 0.24);
  s.quadraticCurveTo(reach * 0.45, -height * 0.22, reach * 0.88, -height * 0.52);
  s.quadraticCurveTo(reach * 1.15, 0, reach * 0.88, height * 0.52);
  s.quadraticCurveTo(reach * 0.45, height * 0.22, 0, height * 0.24);
  s.quadraticCurveTo(curveBack, 0, 0, -height * 0.24);
  return extrudeShape(s, 0.024, 0.014);
}

/** Lâmina curva de espada/cimitarra/katana. */
function makeCurvedBlade(len: number, baseW: number, tipW: number, curve: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-baseW * 0.45, 0);
  s.lineTo(baseW * 0.55, 0);
  s.quadraticCurveTo(baseW * 0.5 + curve * 0.6, len * 0.52, curve + tipW * 0.3, len * 0.84);
  s.quadraticCurveTo(curve * 1.15, len * 0.96, curve * 0.85 - tipW * 0.4, len);
  s.quadraticCurveTo(curve * 0.4 - baseW * 0.45, len * 0.52, -baseW * 0.45, 0);
  return extrudeShape(s, 0.02, 0.012);
}

/** Lâmina de foice em meia-lua afiada. */
function makeScytheBlade(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.32, 0.14, 0.54, -0.14);
  s.quadraticCurveTo(0.28, 0.02, 0.04, -0.10);
  s.closePath();
  return extrudeShape(s, 0.02, 0.01);
}

/** Meia-lua para Cetro Lunar do Mago. */
function makeCrescentGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.28, -Math.PI * 0.72, Math.PI * 0.72, false);
  s.absarc(0.09, 0, 0.22, Math.PI * 0.62, -Math.PI * 0.62, true);
  s.closePath();
  return extrudeShape(s, 0.036, 0.012);
}

/** Asa curva estilizada (para Cajado Fênix e Asas de Anjo). */
function makeWingGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.18, 0.16, 0.34, 0.24);
  s.quadraticCurveTo(0.28, 0.08, 0.22, 0.05);
  s.quadraticCurveTo(0.26, -0.02, 0.16, -0.04);
  s.quadraticCurveTo(0.12, -0.12, 0, -0.08);
  s.closePath();
  return extrudeShape(s, 0.024, 0.01);
}

/** Estrela de 5 pontas chanfrada. */
function makeStarGeo(outerR: number, innerR: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return extrudeShape(s, 0.03, 0.012);
}

/** Escudo Brasão Medieval pontudo chanfrado. */
function makeHeaterShieldGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.28, 0.34);
  s.quadraticCurveTo(0, 0.38, 0.28, 0.34);
  s.lineTo(0.28, 0.02);
  s.quadraticCurveTo(0.26, -0.24, 0, -0.40);
  s.quadraticCurveTo(-0.26, -0.24, -0.28, 0.02);
  s.closePath();
  return extrudeShape(s, 0.06, 0.02);
}

/** Lâmina Rúnica com recortes laterais. */
function makeRunicBlade(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.085, 0);
  s.lineTo(0.085, 0);
  s.lineTo(0.11, 0.34);
  s.lineTo(0.065, 0.42);
  s.lineTo(0.105, 0.82);
  s.lineTo(0, 1.10);
  s.lineTo(-0.105, 0.82);
  s.lineTo(-0.065, 0.42);
  s.lineTo(-0.11, 0.34);
  s.closePath();
  return extrudeShape(s, 0.03, 0.018);
}

/** Ponta de lança em formato de folha. */
function makeSpearTipGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.11, 0.14, 0, 0.44);
  s.quadraticCurveTo(-0.11, 0.14, 0, 0);
  return extrudeShape(s, 0.022, 0.012);
}

/** Cálice esculpido (LatheGeometry). */
function makeChaliceGeo(): THREE.BufferGeometry {
  const pts = [
    [0, 0], [0.09, 0], [0.05, 0.05], [0.04, 0.10],
    [0.14, 0.16], [0.18, 0.28], [0.15, 0.28], [0.11, 0.17], [0, 0.14],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 18);
  g.computeVertexNormals();
  return g;
}

// ============================================================================
// 2. Geometrias Estáticas Compartilhadas
// ============================================================================

const WGEO = {
  // Cabos, anéis e pomos
  gripShort: new THREE.CylinderGeometry(0.032, 0.036, 0.28, 10),
  shaftMed: new THREE.CylinderGeometry(0.034, 0.04, 0.95, 10),
  shaftLong: new THREE.CylinderGeometry(0.034, 0.042, 1.32, 10),
  ring: new THREE.TorusGeometry(0.052, 0.018, 8, 14),
  pommel: new THREE.OctahedronGeometry(0.062, 0),
  guardBar: new THREE.BoxGeometry(0.36, 0.072, 0.095),
  guardCurved: (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.22, 0.04);
    s.quadraticCurveTo(0, -0.05, 0.22, 0.04);
    s.lineTo(0.20, -0.03);
    s.quadraticCurveTo(0, -0.10, -0.20, -0.03);
    s.closePath();
    return extrudeShape(s, 0.06, 0.012);
  })(),
  guardDisc: new THREE.CylinderGeometry(0.11, 0.11, 0.032, 14),
  gem: new THREE.OctahedronGeometry(0.068, 0),
  spike: new THREE.ConeGeometry(0.038, 0.15, 6),
  spikeBig: new THREE.ConeGeometry(0.055, 0.24, 6),

  // Guerreiro
  royalBlade: makeStraightBlade(0.075, 0.88, 0.22, 0.88),
  claymoreBlade: makeStraightBlade(0.068, 1.12, 0.24, 0.94),
  flambergeBlade: makeFlambergeBlade(),
  runicBlade: makeRunicBlade(),
  axeBladeBig: makeAxeBlade(0.34, 0.48),
  axeBladeViking: makeAxeBlade(0.36, 0.56, 0.09),
  halberdHook: makeCurvedBlade(0.26, 0.09, 0.02, -0.10),
  spearTip: makeSpearTipGeo(),
  joustCone: new THREE.ConeGeometry(0.095, 1.32, 12),
  joustGuard: new THREE.ConeGeometry(0.18, 0.16, 14),

  // Tanque
  hammerBlock: new THREE.BoxGeometry(0.42, 0.24, 0.24),
  hammerColossus: (() => {
    const g = new THREE.CylinderGeometry(0.15, 0.15, 0.48, 14);
    g.rotateZ(Math.PI / 2);
    return g;
  })(),
  maceFlange: makeAxeBlade(0.16, 0.28, 0),
  maceSphere: new THREE.IcosahedronGeometry(0.17, 1),
  pickHook: makeCurvedBlade(0.36, 0.095, 0.02, 0.12),

  // Escudos do Tanque
  roundShieldWood: (() => {
    const g = new THREE.CylinderGeometry(0.36, 0.36, 0.06, 22);
    g.rotateX(Math.PI / 2);
    return g;
  })(),
  roundShieldRim: new THREE.TorusGeometry(0.36, 0.034, 8, 24),
  roundShieldBoss: new THREE.SphereGeometry(0.10, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  heaterShield: makeHeaterShieldGeo(),
  towerShield: new THREE.BoxGeometry(0.54, 0.72, 0.075),
  shieldCrossV: new THREE.BoxGeometry(0.11, 0.56, 0.10),
  shieldCrossH: new THREE.BoxGeometry(0.42, 0.11, 0.10),

  // Assassino
  daggerCurved: makeCurvedBlade(0.56, 0.085, 0.025, 0.08),
  katanaBlade: makeCurvedBlade(0.92, 0.055, 0.022, 0.07),
  scytheBlade: makeScytheBlade(),
  kunaiBlade: makeStraightBlade(0.085, 0.22, 0.24, 1.05),
  kunaiRing: new THREE.TorusGeometry(0.055, 0.015, 6, 14),
  saiProng: makeCurvedBlade(0.24, 0.032, 0.012, 0.08),
  saiCenter: makeStraightBlade(0.028, 0.42, 0.16, 0.7),
  clawBlade: makeCurvedBlade(0.48, 0.038, 0.01, 0.09),
  scimitarBlade: makeCurvedBlade(0.76, 0.075, 0.11, 0.18),
  hatchetBlade: makeAxeBlade(0.24, 0.30),

  // Mago & Curandeiro
  orbMain: new THREE.OctahedronGeometry(0.17, 1),
  orbSmall: new THREE.SphereGeometry(0.11, 14, 10),
  crescent: makeCrescentGeo(),
  wing: makeWingGeo(),
  star5: makeStarGeo(0.23, 0.10),
  orbitRing: new THREE.TorusGeometry(0.24, 0.026, 8, 22),
  crystalShard: new THREE.ConeGeometry(0.068, 0.34, 6),
  ankhLoop: new THREE.TorusGeometry(0.13, 0.034, 8, 18),
  crossBar: new THREE.BoxGeometry(0.36, 0.08, 0.08),
  crossVert: new THREE.BoxGeometry(0.08, 0.38, 0.08),
  petal: makeCurvedBlade(0.24, 0.08, 0.03, 0.06),
  chalice: makeChaliceGeo(),
  lanternCage: new THREE.CylinderGeometry(0.14, 0.11, 0.24, 6, 1, true),
};

// ============================================================================
// 3. Construtores de Armas por Classe (40 armas + 3 escudos!)
// ============================================================================

export function buildWarriorWeapon(weaponIdx: number, mats: WeaponMaterials): BuiltWeapon {
  const idx = ((weaponIdx % WEAPON_COUNT_PER_CLASS) + WEAPON_COUNT_PER_CLASS) % WEAPON_COUNT_PER_CLASS;
  const g = new THREE.Group();

  if (idx === 0) {
    // 0: Espadão Real (cabo centralizado em y = 0 para a mão segurar na base!)
    const blade = new THREE.Mesh(WGEO.royalBlade, mats.steel);
    blade.position.y = 0.20;
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.gold);
    guard.position.y = 0.18;
    const gem = new THREE.Mesh(WGEO.gem, mats.accent);
    gem.position.set(0, 0.18, 0.038);
    gem.scale.setScalar(0.75);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.wood);
    grip.position.y = 0.01;
    const pommel = new THREE.Mesh(WGEO.pommel, mats.gold);
    pommel.position.y = -0.14;
    g.add(blade, guard, gem, grip, pommel);
  } else if (idx === 1) {
    // 1: Flamberge (lâmina ondulada!)
    const blade = new THREE.Mesh(WGEO.flambergeBlade, mats.steel);
    blade.position.y = 0.20;
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.gold);
    guard.position.y = 0.18;
    guard.scale.set(1.25, 1.15, 1.1);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.01;
    const pommel = new THREE.Mesh(WGEO.pommel, mats.accent);
    pommel.position.y = -0.14;
    g.add(blade, guard, grip, pommel);
  } else if (idx === 2) {
    // 2: Machado Duplo (segurando na base do cabo em y = 0!)
    const shaft = new THREE.Mesh(WGEO.shaftMed, mats.wood);
    shaft.position.y = 0.44;
    const bR = new THREE.Mesh(WGEO.axeBladeBig, mats.steel);
    bR.position.set(0.02, 0.80, 0);
    const bL = new THREE.Mesh(WGEO.axeBladeBig, mats.steel);
    bL.position.set(-0.02, 0.80, 0);
    bL.rotation.y = Math.PI;
    const topTip = new THREE.Mesh(WGEO.spikeBig, mats.steel);
    topTip.position.y = 1.04;
    const r1 = new THREE.Mesh(WGEO.ring, mats.gold);
    r1.rotation.x = Math.PI / 2; r1.position.y = 0.56;
    const r2 = new THREE.Mesh(WGEO.ring, mats.gold);
    r2.rotation.x = Math.PI / 2; r2.position.y = 0.18;
    const pom = new THREE.Mesh(WGEO.pommel, mats.steel);
    pom.position.y = -0.06;
    g.add(shaft, bR, bL, topTip, r1, r2, pom);
  } else if (idx === 3) {
    // 3: Alabarda (machado + gancho traseiro + lança longa!)
    const shaft = new THREE.Mesh(WGEO.shaftLong, mats.wood);
    shaft.position.y = 0.58;
    const axe = new THREE.Mesh(WGEO.axeBladeBig, mats.steel);
    axe.position.set(0.02, 0.98, 0);
    const hook = new THREE.Mesh(WGEO.halberdHook, mats.steel);
    hook.position.set(-0.02, 0.96, 0);
    hook.rotation.z = Math.PI * 0.55;
    const tip = new THREE.Mesh(WGEO.spearTip, mats.steel);
    tip.position.y = 1.18;
    const ring = new THREE.Mesh(WGEO.ring, mats.gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.78;
    g.add(shaft, axe, hook, tip, ring);
  } else if (idx === 4) {
    // 4: Claymore Gigante
    const blade = new THREE.Mesh(WGEO.claymoreBlade, mats.steel);
    blade.position.y = 0.22;
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.steel);
    guard.position.y = 0.20;
    guard.rotation.z = Math.PI; // V invertido estilo Claymore!
    guard.scale.set(1.3, 1.2, 1);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.wood);
    grip.position.y = 0.02;
    grip.scale.y = 1.25;
    const pom = new THREE.Mesh(WGEO.pommel, mats.gold);
    pom.position.y = -0.16;
    g.add(blade, guard, grip, pom);
  } else if (idx === 5) {
    // 5: Machado Viking (lâmina barbuda curva + contra-peso)
    const shaft = new THREE.Mesh(WGEO.shaftMed, mats.wood);
    shaft.position.y = 0.44;
    const blade = new THREE.Mesh(WGEO.axeBladeViking, mats.steel);
    blade.position.set(0.02, 0.80, 0);
    const backCap = new THREE.Mesh(WGEO.spike, mats.gold);
    backCap.position.set(-0.10, 0.82, 0);
    backCap.rotation.z = Math.PI / 2;
    const ring = new THREE.Mesh(WGEO.ring, mats.gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.60;
    g.add(shaft, blade, backCap, ring);
  } else if (idx === 6) {
    // 6: Lança de Torneio (justa medieval com guarda cônica!)
    const cone = new THREE.Mesh(WGEO.joustCone, mats.primary);
    cone.position.y = 0.82;
    const ring1 = new THREE.Mesh(WGEO.ring, mats.accent);
    ring1.rotation.x = Math.PI / 2; ring1.position.y = 0.63; ring1.scale.setScalar(1.35);
    const ring2 = new THREE.Mesh(WGEO.ring, mats.accent);
    ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.93; ring2.scale.setScalar(1.05);
    const guard = new THREE.Mesh(WGEO.joustGuard, mats.gold);
    guard.position.y = 0.22;
    guard.rotation.x = Math.PI;
    const grip = new THREE.Mesh(WGEO.gripShort, mats.wood);
    grip.position.y = 0.04;
    g.add(cone, ring1, ring2, guard, grip);
  } else {
    // 7: Espada Rúnica (recortada + gema luminosa!)
    const blade = new THREE.Mesh(WGEO.runicBlade, mats.steel);
    blade.position.y = 0.20;
    const guard = new THREE.Mesh(WGEO.guardBar, mats.gold);
    guard.position.y = 0.18;
    const gem = new THREE.Mesh(WGEO.gem, mats.accent);
    gem.position.set(0, 0.18, 0.05);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.01;
    const pom = new THREE.Mesh(WGEO.pommel, mats.accent);
    pom.position.y = -0.14;
    g.add(blade, guard, gem, grip, pom);
  }

  return { group: g };
}

export function buildTankShield(weaponIdx: number, mats: WeaponMaterials): THREE.Group {
  const style = ((weaponIdx % 3) + 3) % 3;
  const g = new THREE.Group();
  if (style === 0) {
    // Escudo Redondo Viking (madeira + aro de aço + cruz + boss central!)
    const wood = new THREE.Mesh(WGEO.roundShieldWood, mats.wood);
    const rim = new THREE.Mesh(WGEO.roundShieldRim, mats.steel);
    const barV = new THREE.Mesh(WGEO.shieldCrossV, mats.steel);
    barV.scale.set(0.65, 1.18, 0.72);
    const barH = new THREE.Mesh(WGEO.shieldCrossH, mats.steel);
    barH.scale.set(1.55, 0.65, 0.72);
    const boss = new THREE.Mesh(WGEO.roundShieldBoss, mats.gold);
    boss.rotation.x = Math.PI / 2;
    boss.position.z = 0.02;
    g.add(wood, rim, barV, barH, boss);
  } else if (style === 1) {
    // Escudo Brasão Medieval pontudo!
    const body = new THREE.Mesh(WGEO.heaterShield, mats.primary);
    const crest = new THREE.Mesh(WGEO.gem, mats.gold);
    crest.position.set(0, 0.06, 0.055);
    crest.scale.set(1.2, 1.6, 0.6);
    g.add(body, crest);
  } else {
    // Escudo Torre Real com cruz dourada
    const shield = new THREE.Mesh(WGEO.towerShield, mats.accent);
    const cv = new THREE.Mesh(WGEO.shieldCrossV, mats.gold);
    const ch = new THREE.Mesh(WGEO.shieldCrossH, mats.gold);
    g.add(shield, cv, ch);
  }
  return g;
}

export function buildTankWeapon(weaponIdx: number, mats: WeaponMaterials): BuiltWeapon {
  const idx = ((weaponIdx % WEAPON_COUNT_PER_CLASS) + WEAPON_COUNT_PER_CLASS) % WEAPON_COUNT_PER_CLASS;
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(WGEO.shaftMed, mats.wood);
  shaft.position.y = 0.34;
  g.add(shaft);

  if (idx === 0) {
    // 0: Martelo de Guerra com faixas douradas e ponta no topo
    const head = new THREE.Mesh(WGEO.hammerBlock, mats.steel);
    head.position.y = 0.76;
    const band = new THREE.Mesh(WGEO.guardBar, mats.gold);
    band.position.y = 0.76;
    band.scale.set(0.28, 3.6, 2.75);
    const topSpike = new THREE.Mesh(WGEO.spike, mats.gold);
    topSpike.position.y = 0.94;
    g.add(head, band, topSpike);
  } else if (idx === 1) {
    // 1: Marreta com Espinhos (igual a referência!)
    const head = new THREE.Mesh(WGEO.hammerBlock, mats.steel);
    head.position.y = 0.76;
    head.scale.set(1.18, 1.08, 1.08);
    g.add(head);
    for (const side of [-1, 1]) {
      for (const dy of [-0.07, 0.07]) {
        for (const dz of [-0.06, 0.06]) {
          const sp = new THREE.Mesh(WGEO.spike, mats.steel);
          sp.position.set(side * 0.29, 0.76 + dy, dz);
          sp.rotation.z = -side * (Math.PI / 2);
          g.add(sp);
        }
      }
    }
    const topSp = new THREE.Mesh(WGEO.spikeBig, mats.gold);
    topSp.position.y = 0.96;
    g.add(topSp);
  } else if (idx === 2) {
    // 2: Maça Estrelada (6 aletas radiais!)
    for (let i = 0; i < 6; i++) {
      const fl = new THREE.Mesh(WGEO.maceFlange, mats.steel);
      fl.position.y = 0.76;
      fl.rotation.y = (i / 6) * Math.PI * 2;
      g.add(fl);
    }
    const top = new THREE.Mesh(WGEO.spikeBig, mats.gold);
    top.position.y = 0.96;
    g.add(top);
  } else if (idx === 3) {
    // 3: Martelo Colosso cilíndrico com anéis dourados
    const head = new THREE.Mesh(WGEO.hammerColossus, mats.steel);
    head.position.y = 0.76;
    for (const dx of [-0.14, 0.14]) {
      const r = new THREE.Mesh(WGEO.ring, mats.gold);
      r.rotation.y = Math.PI / 2;
      r.position.set(dx, 0.76, 0);
      r.scale.setScalar(2.9);
      g.add(r);
    }
    g.add(head);
  } else if (idx === 4) {
    // 4: Machado Pesado de Execução
    const blade = new THREE.Mesh(WGEO.axeBladeViking, mats.steel);
    blade.position.set(0.02, 0.74, 0);
    blade.scale.setScalar(1.12);
    const counter = new THREE.Mesh(WGEO.hammerBlock, mats.gold);
    counter.position.set(-0.10, 0.76, 0);
    counter.scale.set(0.35, 0.72, 0.65);
    g.add(blade, counter);
  } else if (idx === 5) {
    // 5: Picareta de Guerra (bico curvo + martelo atrás)
    const pick = new THREE.Mesh(WGEO.pickHook, mats.steel);
    pick.position.set(0.02, 0.78, 0);
    pick.rotation.z = -Math.PI * 0.45;
    const back = new THREE.Mesh(WGEO.hammerBlock, mats.gold);
    back.position.set(-0.12, 0.78, 0);
    back.scale.set(0.45, 0.65, 0.65);
    const top = new THREE.Mesh(WGEO.spike, mats.steel);
    top.position.y = 0.92;
    g.add(pick, back, top);
  } else if (idx === 6) {
    // 6: Maça Cravejada (esfera com cravos!)
    const ball = new THREE.Mesh(WGEO.maceSphere, mats.steel);
    ball.position.y = 0.78;
    g.add(ball);
    const dirs: Array<[number, number, number]> = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1],
      [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7],
    ];
    for (const [dx, dy, dz] of dirs) {
      const sp = new THREE.Mesh(WGEO.spike, mats.gold);
      sp.position.set(dx * 0.21, 0.78 + dy * 0.21, dz * 0.21);
      sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
      g.add(sp);
    }
  } else {
    // 7: Lança de Falange
    shaft.scale.y = 1.28;
    shaft.position.y = 0.48;
    const tip = new THREE.Mesh(WGEO.spearTip, mats.steel);
    tip.position.y = 1.08;
    tip.scale.setScalar(1.18);
    const ring = new THREE.Mesh(WGEO.ring, mats.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.05;
    ring.scale.setScalar(1.3);
    g.add(tip, ring);
  }

  return { group: g };
}

export function buildAssassinWeapon(weaponIdx: number, side: -1 | 1, mats: WeaponMaterials): BuiltWeapon {
  const idx = ((weaponIdx % WEAPON_COUNT_PER_CLASS) + WEAPON_COUNT_PER_CLASS) % WEAPON_COUNT_PER_CLASS;
  const g = new THREE.Group();

  if (idx === 0) {
    // 0: Adagas Curvas (base do cabo exatamente em y = 0!)
    const blade = new THREE.Mesh(WGEO.daggerCurved, mats.accent);
    blade.position.y = 0.13;
    if (side < 0) blade.scale.x = -1;
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.gold);
    guard.position.y = 0.09;
    guard.scale.setScalar(0.62);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.wood);
    grip.position.y = 0.0; grip.scale.setScalar(0.75);
    g.add(blade, guard, grip);
  } else if (idx === 1) {
    // 1: Katanas Neon
    const blade = new THREE.Mesh(WGEO.katanaBlade, mats.accent);
    blade.position.y = 0.14;
    if (side < 0) blade.scale.x = -1;
    const tsuba = new THREE.Mesh(WGEO.guardDisc, mats.gold);
    tsuba.position.y = 0.13;
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.0;
    g.add(blade, tsuba, grip);
  } else if (idx === 2) {
    // 2: Foices Gêmeas
    const handle = new THREE.Mesh(WGEO.gripShort, mats.wood);
    handle.position.y = 0.22;
    handle.scale.set(0.85, 1.9, 0.85);
    const blade = new THREE.Mesh(WGEO.scytheBlade, mats.accent);
    blade.position.set(0, 0.48, 0);
    if (side < 0) blade.scale.x = -1;
    const ring = new THREE.Mesh(WGEO.ring, mats.gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.46;
    g.add(handle, blade, ring);
  } else if (idx === 3) {
    // 3: Kunais Ninja com Argola
    const blade = new THREE.Mesh(WGEO.kunaiBlade, mats.accent);
    blade.position.y = 0.12;
    const grip = new THREE.Mesh(WGEO.gripShort, mats.wood);
    grip.position.y = 0.0; grip.scale.set(0.7, 0.85, 0.7);
    const ring = new THREE.Mesh(WGEO.kunaiRing, mats.gold);
    ring.position.y = -0.15;
    g.add(blade, grip, ring);
  } else if (idx === 4) {
    // 4: Sais Ninja (tridente de 3 pontas!)
    const center = new THREE.Mesh(WGEO.saiCenter, mats.accent);
    center.position.y = 0.13;
    const pL = new THREE.Mesh(WGEO.saiProng, mats.steel);
    pL.position.set(-0.04, 0.13, 0); pL.rotation.z = 0.52; pL.scale.x = -1;
    const pR = new THREE.Mesh(WGEO.saiProng, mats.steel);
    pR.position.set(0.04, 0.13, 0); pR.rotation.z = -0.52;
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.0; grip.scale.setScalar(0.75);
    g.add(center, pL, pR, grip);
  } else if (idx === 5) {
    // 5: Garras Triplas (estilo Wolverine/Zed!)
    const cuff = new THREE.Mesh(WGEO.guardBar, mats.gold);
    cuff.scale.set(0.55, 1.2, 0.9);
    g.add(cuff);
    for (const dx of [-0.075, 0, 0.075]) {
      const claw = new THREE.Mesh(WGEO.clawBlade, mats.accent);
      claw.position.set(dx, 0.04, 0);
      if (side < 0) claw.scale.x = -1;
      g.add(claw);
    }
  } else if (idx === 6) {
    // 6: Cimitarras
    const blade = new THREE.Mesh(WGEO.scimitarBlade, mats.accent);
    blade.position.y = 0.14;
    if (side < 0) blade.scale.x = -1;
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.gold);
    guard.position.y = 0.09;
    guard.scale.setScalar(0.75);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.wood);
    grip.position.y = 0.0;
    g.add(blade, guard, grip);
  } else {
    // 7: Machadinhas Duplas
    const handle = new THREE.Mesh(WGEO.gripShort, mats.wood);
    handle.position.y = 0.22;
    handle.scale.set(0.9, 1.8, 0.9);
    const blade = new THREE.Mesh(WGEO.hatchetBlade, mats.accent);
    blade.position.set(0, 0.40, 0);
    if (side < 0) blade.scale.x = -1;
    const sp = new THREE.Mesh(WGEO.spike, mats.gold);
    sp.position.set(-side * 0.08, 0.40, 0);
    sp.rotation.z = side * (Math.PI / 2);
    g.add(handle, blade, sp);
  }

  return { group: g };
}

export function buildMageWeapon(weaponIdx: number, mats: WeaponMaterials): BuiltWeapon {
  const idx = ((weaponIdx % WEAPON_COUNT_PER_CLASS) + WEAPON_COUNT_PER_CLASS) % WEAPON_COUNT_PER_CLASS;
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(WGEO.shaftLong, mats.wood);
  shaft.position.y = 0.42;
  g.add(shaft);

  const collar = new THREE.Mesh(WGEO.ring, mats.gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.02;
  collar.scale.setScalar(1.3);
  g.add(collar);

  let accentMesh: THREE.Object3D;

  if (idx === 0) {
    // 0: Cajado Garras + Cristal Flutuante
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const claw = new THREE.Mesh(WGEO.petal, mats.gold);
      claw.position.set(Math.cos(a) * 0.08, 1.04, Math.sin(a) * 0.08);
      claw.rotation.y = -a;
      claw.rotation.z = -0.35;
      g.add(claw);
    }
    accentMesh = new THREE.Mesh(WGEO.orbMain, mats.accent);
    accentMesh.position.y = 1.24;
    g.add(accentMesh);
  } else if (idx === 1) {
    // 1: Cetro Lua Crescente
    const moon = new THREE.Mesh(WGEO.crescent, mats.gold);
    moon.position.y = 1.24;
    g.add(moon);
    accentMesh = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    accentMesh.position.set(0.05, 1.24, 0);
    g.add(accentMesh);
  } else if (idx === 2) {
    // 2: Cajado Rúnico (anéis cruzados girando!)
    const spinGroup = new THREE.Group();
    spinGroup.position.y = 1.24;
    const r1 = new THREE.Mesh(WGEO.orbitRing, mats.gold);
    const r2 = new THREE.Mesh(WGEO.orbitRing, mats.gold);
    r2.rotation.y = Math.PI / 2;
    const core = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    spinGroup.add(r1, r2, core);
    accentMesh = spinGroup;
    g.add(spinGroup);
  } else if (idx === 3) {
    // 3: Cajado Fênix (asas curvas + núcleo!)
    const wR = new THREE.Mesh(WGEO.wing, mats.gold);
    wR.position.set(0.06, 1.16, 0);
    const wL = new THREE.Mesh(WGEO.wing, mats.gold);
    wL.position.set(-0.06, 1.16, 0);
    wL.scale.x = -1;
    accentMesh = new THREE.Mesh(WGEO.orbMain, mats.accent);
    accentMesh.position.y = 1.24;
    g.add(wR, wL, accentMesh);
  } else if (idx === 4) {
    // 4: Tridente Astral
    const cTip = new THREE.Mesh(WGEO.spearTip, mats.gold);
    cTip.position.y = 1.06;
    const lTip = new THREE.Mesh(WGEO.petal, mats.gold);
    lTip.position.set(-0.14, 1.06, 0); lTip.rotation.z = 0.28; lTip.scale.x = -1;
    const rTip = new THREE.Mesh(WGEO.petal, mats.gold);
    rTip.position.set(0.14, 1.06, 0); rTip.rotation.z = -0.28;
    accentMesh = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    accentMesh.position.y = 1.20;
    g.add(cTip, lTip, rTip, accentMesh);
  } else if (idx === 5) {
    // 5: Orbe Planetário (Saturno!)
    const saturn = new THREE.Group();
    saturn.position.y = 1.24;
    const orb = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    orb.scale.setScalar(1.25);
    const ring = new THREE.Mesh(WGEO.orbitRing, mats.gold);
    ring.rotation.set(Math.PI * 0.38, 0, 0.32);
    saturn.add(orb, ring);
    accentMesh = saturn;
    g.add(saturn);
  } else if (idx === 6) {
    // 6: Aglomerado de Cristais
    const cluster = new THREE.Group();
    cluster.position.y = 1.20;
    const c1 = new THREE.Mesh(WGEO.crystalShard, mats.accent);
    c1.position.y = 0.12;
    const c2 = new THREE.Mesh(WGEO.crystalShard, mats.accent);
    c2.position.set(0.10, 0.05, 0); c2.rotation.z = -0.45; c2.scale.setScalar(0.78);
    const c3 = new THREE.Mesh(WGEO.crystalShard, mats.accent);
    c3.position.set(-0.10, 0.05, 0); c3.rotation.z = 0.45; c3.scale.setScalar(0.78);
    cluster.add(c1, c2, c3);
    accentMesh = cluster;
    g.add(cluster);
  } else {
    // 7: Cetro Estelar (estrela de 5 pontas!)
    accentMesh = new THREE.Mesh(WGEO.star5, mats.accent);
    accentMesh.position.y = 1.24;
    g.add(accentMesh);
  }

  return { group: g, accentMesh };
}

export function buildHealerWeapon(weaponIdx: number, mats: WeaponMaterials): BuiltWeapon {
  const idx = ((weaponIdx % WEAPON_COUNT_PER_CLASS) + WEAPON_COUNT_PER_CLASS) % WEAPON_COUNT_PER_CLASS;
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(WGEO.shaftLong, mats.gold);
  shaft.position.y = 0.42;
  g.add(shaft);

  let accentMesh: THREE.Object3D | undefined;

  if (idx === 0) {
    // 0: Cruz Sagrada com gema central
    const h = new THREE.Mesh(WGEO.crossBar, mats.accent);
    h.position.y = 1.20;
    const v = new THREE.Mesh(WGEO.crossVert, mats.accent);
    v.position.y = 1.20;
    const gem = new THREE.Mesh(WGEO.gem, mats.gold);
    gem.position.set(0, 1.20, 0.045);
    g.add(h, v, gem);
  } else if (idx === 1) {
    // 1: Báculo Ankh
    const loop = new THREE.Mesh(WGEO.ankhLoop, mats.gold);
    loop.position.y = 1.32;
    loop.scale.set(0.85, 1.22, 1);
    const bar = new THREE.Mesh(WGEO.crossBar, mats.gold);
    bar.position.y = 1.12;
    accentMesh = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    accentMesh.position.y = 1.32;
    accentMesh.scale.setScalar(0.65);
    g.add(loop, bar, accentMesh);
  } else if (idx === 2) {
    // 2: Flor de Lótus (5 pétalas curvas + cristal!)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const pet = new THREE.Mesh(WGEO.petal, mats.primary);
      pet.position.set(Math.cos(a) * 0.06, 1.06, Math.sin(a) * 0.06);
      pet.rotation.y = -a;
      pet.rotation.z = -0.52;
      g.add(pet);
    }
    accentMesh = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    accentMesh.position.y = 1.24;
    g.add(accentMesh);
  } else if (idx === 3) {
    // 3: Asas de Anjo
    const wR = new THREE.Mesh(WGEO.wing, mats.gold);
    wR.position.set(0.04, 1.14, 0);
    const wL = new THREE.Mesh(WGEO.wing, mats.gold);
    wL.position.set(-0.04, 1.14, 0);
    wL.scale.x = -1;
    accentMesh = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    accentMesh.position.y = 1.26;
    g.add(wR, wL, accentMesh);
  } else if (idx === 4) {
    // 4: Lanterna Sagrada
    const cage = new THREE.Mesh(WGEO.lanternCage, mats.gold);
    cage.position.y = 1.20;
    const cap = new THREE.Mesh(WGEO.spike, mats.gold);
    cap.position.y = 1.36; cap.scale.set(3.2, 0.9, 3.2);
    accentMesh = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    accentMesh.position.y = 1.20;
    accentMesh.scale.setScalar(0.8);
    g.add(cage, cap, accentMesh);
  } else if (idx === 5) {
    // 5: Báculo Solar
    const sun = new THREE.Group();
    sun.position.y = 1.24;
    const disc = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    sun.add(disc);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ray = new THREE.Mesh(WGEO.spike, mats.gold);
      ray.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0);
      ray.rotation.z = a - Math.PI / 2;
      ray.scale.setScalar(0.75);
      sun.add(ray);
    }
    accentMesh = sun;
    g.add(sun);
  } else if (idx === 6) {
    // 6: Lira Dourada
    const lArm = new THREE.Mesh(WGEO.petal, mats.gold);
    lArm.position.set(-0.14, 1.08, 0); lArm.rotation.z = 0.22; lArm.scale.set(-1.1, 1.2, 1);
    const rArm = new THREE.Mesh(WGEO.petal, mats.gold);
    rArm.position.set(0.14, 1.08, 0); rArm.rotation.z = -0.22; rArm.scale.set(1.1, 1.2, 1);
    const topBar = new THREE.Mesh(WGEO.crossBar, mats.gold);
    topBar.position.y = 1.34; topBar.scale.set(0.85, 0.55, 0.55);
    const strings = new THREE.Mesh(WGEO.crossVert, mats.accent);
    strings.position.y = 1.20; strings.scale.set(1.6, 0.65, 0.25);
    g.add(lArm, rArm, topBar, strings);
  } else {
    // 7: Cálice de Luz
    const cup = new THREE.Mesh(WGEO.chalice, mats.gold);
    cup.position.y = 1.02;
    accentMesh = new THREE.Mesh(WGEO.orbSmall, mats.accent);
    accentMesh.position.y = 1.34;
    g.add(cup, accentMesh);
  }

  return { group: g, accentMesh };
}
