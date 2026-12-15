// Modelos 3D articulados dos Monstros PvE e do BOSS DRAGÃO 3D VOADOR (Three.js puro, sem precisar de assets externos):
// - Lacaio Sombrio: fera ágil com chifres, garras e olhos brilhantes
// - Golem Colossal: brutamontes de rocha e magma com punhos gigantes que esmagam o chão
// - Dragão Infernal / Ancião: dragão 3D voando alto, batendo asas articuladas com membrana luminosa, cauda sinuosa e mandíbula abrindo para cuspir fogo!

import * as THREE from 'three';
import type { PveMonsterRole } from '../battle/pve';

export interface MonsterAnimParams {
  walking: boolean;
  attackProgress: number;
  castGlow: number;
  castProgress: number;
  hitFlash: number;
  stunned: boolean;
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
  flashMats: THREE.MeshStandardMaterial[];
  disposableMaterials: THREE.Material[];
  disposableGeometries: THREE.BufferGeometry[];
  /** Altura da barra de HP acima do solo (Dragão voa alto!). */
  barHeight: number;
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

  // Hit flash branco/avermelhado ao tomar dano
  const flash = p.hitFlash > 0 ? Math.min(1, p.hitFlash * 4.5) : 0;
  for (const m of rig.flashMats) {
    if (flash > 0.01) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = flash * 0.75;
    } else if (m.emissive.getHex() === 0xffffff) {
      m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
    }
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
