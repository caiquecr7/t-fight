// Arsenal 3D Esculpido (40 armas multi-peça + 3 escudos estilizados):
// - Todas as geometrias (ExtrudeGeometry com curvas Bézier + bevel, LatheGeometry, anéis e cravos)
//   são criadas 1 única vez no carregamento do módulo e compartilhadas entre todos os bonecos → 60 FPS!

import * as THREE from 'three';
import type { ClassId } from '../../../core/classes';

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
    'Espada Hextech',
    'Espada Vulcânica',
    'Katana Cyber',
    'Espada Espectral',
    'Espada Midas',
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

export const WEAPON_FINISH_LABELS: readonly string[] = [
  'Aço Damasco',
  'Energia Rúnica',
  'Magma Forjado',
  'Cristal Glacial',
  'Ouro Imperial',
  'Plasma Cyber',
];

export const WEAPON_FINISH_COUNT = WEAPON_FINISH_LABELS.length;

// ============================================================================
// 0. Gerador PBR de Texturas & BumpMaps para Armas de TODAS as Classes!
// ============================================================================

function hexRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const f = c.length === 3 ? c.split('').map((x) => x + x).join('') : c.padEnd(6, '0').slice(0, 6);
  const n = parseInt(f, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex: string, amt: number): string {
  const [r, g, b] = hexRgb(hex);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (amt >= 0) return `rgb(${cl(r + (255 - r) * amt)}, ${cl(g + (255 - g) * amt)}, ${cl(b + (255 - b) * amt)})`;
  const k = 1 + amt;
  return `rgb(${cl(r * k)}, ${cl(g * k)}, ${cl(b * k)})`;
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

let baseWoodMat: THREE.MeshStandardMaterial | null = null;
let baseGoldMat: THREE.MeshStandardMaterial | null = null;

function getCarvedWoodMat(): THREE.MeshStandardMaterial {
  if (baseWoodMat) return baseWoodMat;
  const S = 128;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const b = document.createElement('canvas'); b.width = S; b.height = S;
  const ctx = c.getContext('2d')!;
  const bCtx = b.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, S, 0);
  g.addColorStop(0, '#451a03'); g.addColorStop(0.45, '#92400e'); g.addColorStop(0.75, '#78350f'); g.addColorStop(1, '#3b1502');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, S, S);

  // Veios de madeira + faixas de couro cruzadas na empunhadura
  for (let x = 4; x < S; x += 9) {
    ctx.strokeStyle = x % 2 === 0 ? 'rgba(30,10,0,0.36)' : 'rgba(255,210,150,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 5, 42, x - 5, 86, x, S); ctx.stroke();
    bCtx.strokeStyle = x % 2 === 0 ? '#484848' : '#b4b4b4';
    bCtx.lineWidth = 2;
    bCtx.beginPath(); bCtx.moveTo(x, 0); bCtx.bezierCurveTo(x + 5, 42, x - 5, 86, x, S); bCtx.stroke();
  }
  for (let y = 16; y < S; y += 26) {
    ctx.strokeStyle = 'rgba(20,8,0,0.55)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + 10); ctx.stroke();
    bCtx.strokeStyle = '#d8d8d8'; bCtx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,220,160,0.18)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, y - 2); ctx.lineTo(S, y + 8); ctx.stroke();
    bCtx.beginPath(); bCtx.moveTo(0, y); bCtx.lineTo(S, y + 10); bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bump = new THREE.CanvasTexture(b); bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  baseWoodMat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.035, roughness: 0.62, metalness: 0.12 });
  return baseWoodMat;
}

function getOrnateGoldMat(): THREE.MeshStandardMaterial {
  if (baseGoldMat) return baseGoldMat;
  const S = 128;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const b = document.createElement('canvas'); b.width = S; b.height = S;
  const ctx = c.getContext('2d')!;
  const bCtx = b.getContext('2d')!;

  const g = ctx.createLinearGradient(0, S, 0, 0);
  g.addColorStop(0, '#92400e'); g.addColorStop(0.5, '#f59e0b'); g.addColorStop(0.85, '#fde047'); g.addColorStop(1, '#fef9c3');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, S, S);

  // Filigranas e entalhes reais no ouro
  ctx.strokeStyle = 'rgba(69,26,3,0.48)'; ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, S - 20, S - 20);
  bCtx.strokeStyle = '#303030'; bCtx.lineWidth = 3;
  bCtx.strokeRect(10, 10, S - 20, S - 20);
  for (let i = 20; i < S - 20; i += 22) {
    ctx.beginPath(); ctx.arc(S / 2, i, 10, 0, Math.PI * 2); ctx.stroke();
    bCtx.strokeStyle = '#dcdcdc';
    bCtx.beginPath(); bCtx.arc(S / 2, i, 10, 0, Math.PI * 2); bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(b);
  baseGoldMat = new THREE.MeshStandardMaterial({
    map, bumpMap: bump, bumpScale: 0.03, emissive: 0x92400e, emissiveIntensity: 0.22, roughness: 0.22, metalness: 0.9,
  });
  return baseGoldMat;
}

interface FinishMatEntry {
  bladeMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  primaryMat: THREE.MeshStandardMaterial;
}

const weaponFinishCache = new Map<string, FinishMatEntry>();

function buildWeaponFinishEntry(finish: number, primary: string, secondary: string): FinishMatEntry {
  const fIdx = ((finish % WEAPON_FINISH_COUNT) + WEAPON_FINISH_COUNT) % WEAPON_FINISH_COUNT;
  const key = `${fIdx}:${primary.toLowerCase()}:${secondary.toLowerCase()}`;
  const cached = weaponFinishCache.get(key);
  if (cached) return cached;

  if (weaponFinishCache.size >= 72) {
    const oldest = weaponFinishCache.keys().next().value;
    if (oldest) {
      const old = weaponFinishCache.get(oldest);
      old?.bladeMat.dispose();
      old?.accentMat.dispose();
      old?.primaryMat.dispose();
      weaponFinishCache.delete(oldest);
    }
  }

  const S = 256;
  const makeBladeMat = (mode: number): THREE.MeshStandardMaterial => {
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    const b = document.createElement('canvas'); b.width = S; b.height = S;
    const em = document.createElement('canvas'); em.width = S; em.height = S;
    const ctx = c.getContext('2d')!;
    const bCtx = b.getContext('2d')!;
    const eCtx = em.getContext('2d')!;
    bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, S, S);
    eCtx.fillStyle = '#000000'; eCtx.fillRect(0, 0, S, S);

    let hasEmissive = false;
    let roughness = 0.22;
    let metalness = 0.85;

    if (mode === 0) {
      // 0: Aço Damasco Forjado (gradiente escuro na base -> prata viva na ponta + ondas damasco + sulco central + fio brilhante!)
      const g = ctx.createLinearGradient(0, S, 0, 0);
      g.addColorStop(0, '#334155');
      g.addColorStop(0.35, '#94a3b8');
      g.addColorStop(0.75, '#e2e8f0');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);

      // Ondas de Aço Damasco + BumpMap de forja!
      for (let y = 0; y < S; y += 11) {
        ctx.strokeStyle = y % 2 === 0 ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let x = 0; x <= S; x += 16) {
          const wy = y + Math.sin(x * 0.09 + y * 0.05) * 4.5;
          if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
        }
        ctx.stroke();

        bCtx.strokeStyle = y % 2 === 0 ? '#5a5a5a' : '#a8a8a8';
        bCtx.lineWidth = 2.2;
        bCtx.beginPath();
        for (let x = 0; x <= S; x += 16) {
          const wy = y + Math.sin(x * 0.09 + y * 0.05) * 4.5;
          if (x === 0) bCtx.moveTo(x, wy); else bCtx.lineTo(x, wy);
        }
        bCtx.stroke();
      }
      // Sulco central (sangrador com falso AO) + Fios laterais brancos afiados
      ctx.fillStyle = 'rgba(15,23,42,0.52)';
      ctx.fillRect(S / 2 - 12, 36, 24, S - 48);
      bCtx.fillStyle = '#262626';
      bCtx.fillRect(S / 2 - 12, 36, 24, S - 48);
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.fillRect(0, 0, 18, S);
      ctx.fillRect(S - 18, 0, 18, S);
      roughness = 0.2;
      metalness = 0.88;
    } else if (mode === 1) {
      // 1: Energia Rúnica (gradiente Principal -> Detalhe -> Ponta incandescente + runas gravadas luminosas!)
      hasEmissive = true;
      const g = ctx.createLinearGradient(0, S, 0, 0);
      g.addColorStop(0, shade(primary, -0.35));
      g.addColorStop(0.38, primary);
      g.addColorStop(0.76, secondary);
      g.addColorStop(1, shade(secondary, 0.72));
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);

      // Fio energético claro nas bordas + sulco rúnico central
      const edge = ctx.createLinearGradient(0, 0, S, 0);
      edge.addColorStop(0, shade(secondary, 0.65));
      edge.addColorStop(0.16, 'rgba(255,255,255,0)');
      edge.addColorStop(0.5, 'rgba(0,0,0,0.34)');
      edge.addColorStop(0.84, 'rgba(255,255,255,0)');
      edge.addColorStop(1, shade(secondary, 0.65));
      ctx.fillStyle = edge; ctx.fillRect(0, 0, S, S);

      // Runas brilhantes ao longo do centro
      ctx.strokeStyle = shade(secondary, 0.7); ctx.lineWidth = 4;
      eCtx.strokeStyle = secondary; eCtx.lineWidth = 5;
      bCtx.strokeStyle = '#f0f0f0'; bCtx.lineWidth = 4;
      for (let y = 30; y < S - 24; y += 44) {
        for (const target of [ctx, eCtx, bCtx]) {
          target.beginPath();
          target.moveTo(S / 2, y - 14);
          target.lineTo(S / 2 + 16, y);
          target.lineTo(S / 2, y + 14);
          target.lineTo(S / 2 - 16, y);
          target.closePath();
          target.stroke();
        }
      }
      const tipGlow = eCtx.createLinearGradient(0, S * 0.5, 0, 0);
      tipGlow.addColorStop(0, 'rgba(0,0,0,0)');
      tipGlow.addColorStop(1, secondary);
      eCtx.fillStyle = tipGlow; eCtx.fillRect(0, 0, S, S * 0.5);
      roughness = 0.22;
      metalness = 0.58;
    } else if (mode === 2) {
      // 2: Magma Forjado (obsidiana áspera + rachaduras incandescentes na Cor Detalhe!)
      hasEmissive = true;
      const g = ctx.createLinearGradient(0, S, 0, 0);
      g.addColorStop(0, '#181316'); g.addColorStop(0.65, '#2b2124'); g.addColorStop(1, shade(secondary, 0.25));
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      bCtx.fillStyle = '#9a9a9a'; bCtx.fillRect(0, 0, S, S);

      const veins: Array<Array<[number, number]>> = [
        [[S / 2, S], [S / 2 - 22, 180], [S / 2 + 18, 110], [S / 2 - 8, 42], [S / 2, 0]],
        [[24, S - 20], [58, 150], [28, 72], [54, 12]],
        [[S - 24, S - 20], [S - 58, 146], [S - 28, 78], [S - 50, 14]],
      ];
      for (const v of veins) {
        ctx.strokeStyle = '#070404'; ctx.lineWidth = 10; ctx.lineCap = 'round';
        ctx.beginPath(); v.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
        ctx.strokeStyle = secondary; ctx.lineWidth = 5;
        ctx.beginPath(); v.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8;
        ctx.beginPath(); v.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();

        eCtx.strokeStyle = secondary; eCtx.lineWidth = 6; eCtx.lineCap = 'round';
        eCtx.beginPath(); v.forEach(([x, y], i) => (i === 0 ? eCtx.moveTo(x, y) : eCtx.lineTo(x, y))); eCtx.stroke();
        bCtx.strokeStyle = '#181818'; bCtx.lineWidth = 7;
        bCtx.beginPath(); v.forEach(([x, y], i) => (i === 0 ? bCtx.moveTo(x, y) : bCtx.lineTo(x, y))); bCtx.stroke();
      }
      // Fios em brasa nas bordas!
      eCtx.fillStyle = rgba(secondary, 0.75);
      eCtx.fillRect(0, 0, 14, S); eCtx.fillRect(S - 14, 0, 14, S);
      ctx.fillStyle = secondary;
      ctx.fillRect(0, 0, 12, S); ctx.fillRect(S - 12, 0, 12, S);
      roughness = 0.52;
      metalness = 0.42;
    } else if (mode === 3) {
      // 3: Cristal Glacial Lapidado (facetas geométricas brilhantes + bump lapidado!)
      hasEmissive = true;
      const g = ctx.createLinearGradient(0, S, 0, 0);
      g.addColorStop(0, shade(primary, -0.15));
      g.addColorStop(0.5, secondary);
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);

      // Triângulos facetados de cristal
      for (let y = 0; y < S; y += 42) {
        for (let x = 0; x < S; x += 42) {
          const bright = ((x + y) / 42) % 2 === 0;
          ctx.fillStyle = bright ? 'rgba(255,255,255,0.26)' : 'rgba(0,15,40,0.22)';
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 42, y + 21); ctx.lineTo(x, y + 42); ctx.closePath(); ctx.fill();
          bCtx.fillStyle = bright ? '#c8c8c8' : '#4a4a4a';
          bCtx.beginPath(); bCtx.moveTo(x, y); bCtx.lineTo(x + 42, y + 21); bCtx.lineTo(x, y + 42); bCtx.closePath(); bCtx.fill();
        }
      }
      const eg = eCtx.createLinearGradient(0, S, 0, 0);
      eg.addColorStop(0, rgba(primary, 0.25)); eg.addColorStop(1, rgba(secondary, 0.75));
      eCtx.fillStyle = eg; eCtx.fillRect(0, 0, S, S);
      roughness = 0.12;
      metalness = 0.35;
    } else if (mode === 4) {
      // 4: Ouro Imperial Gravado (ouro espelhado + entalhes reais + fio reluzente!)
      const g = ctx.createLinearGradient(0, S, 0, 0);
      g.addColorStop(0, '#78350f'); g.addColorStop(0.4, '#d97706'); g.addColorStop(0.8, '#facc15'); g.addColorStop(1, '#fef9c3');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(69,26,3,0.55)'; ctx.lineWidth = 4;
      bCtx.strokeStyle = '#242424'; bCtx.lineWidth = 4;
      ctx.strokeRect(24, 18, S - 48, S - 36);
      bCtx.strokeRect(24, 18, S - 48, S - 36);
      for (let y = 32; y < S - 32; y += 32) {
        ctx.beginPath(); ctx.arc(S / 2, y, 14, 0, Math.PI * 2); ctx.stroke();
        bCtx.beginPath(); bCtx.arc(S / 2, y, 14, 0, Math.PI * 2); bCtx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(0, 0, 14, S); ctx.fillRect(S - 14, 0, 14, S);
      roughness = 0.16;
      metalness = 0.94;
    } else {
      // 5: Plasma Cyber (núcleo metálico escuro + grade tecnológica + borda de laser neon na Cor Detalhe!)
      hasEmissive = true;
      ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = rgba(primary, 0.55); ctx.lineWidth = 2;
      for (let y = 0; y < S; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke(); }

      // Fio de laser neon intenso nas duas bordas e na ponta!
      const neonL = ctx.createLinearGradient(0, 0, 52, 0);
      neonL.addColorStop(0, '#ffffff'); neonL.addColorStop(0.35, secondary); neonL.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neonL; ctx.fillRect(0, 0, 52, S);
      eCtx.fillStyle = neonL; eCtx.fillRect(0, 0, 52, S);

      const neonR = ctx.createLinearGradient(S, 0, S - 52, 0);
      neonR.addColorStop(0, '#ffffff'); neonR.addColorStop(0.35, secondary); neonR.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neonR; ctx.fillRect(S - 52, 0, 52, S);
      eCtx.fillStyle = neonR; eCtx.fillRect(S - 52, 0, 52, S);

      const neonTip = ctx.createLinearGradient(0, 0, 0, 68);
      neonTip.addColorStop(0, '#ffffff'); neonTip.addColorStop(0.45, secondary); neonTip.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neonTip; ctx.fillRect(0, 0, S, 68);
      eCtx.fillStyle = neonTip; eCtx.fillRect(0, 0, S, 68);

      bCtx.strokeStyle = '#d0d0d0'; bCtx.lineWidth = 3;
      bCtx.strokeRect(42, 16, S - 84, S - 32);
      roughness = 0.18;
      metalness = 0.78;
    }

    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const bumpMap = new THREE.CanvasTexture(b);
    const emissiveMap = hasEmissive ? (() => {
      const t = new THREE.CanvasTexture(em); t.colorSpace = THREE.SRGBColorSpace; return t;
    })() : undefined;

    return new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.038,
      emissiveMap,
      emissive: hasEmissive ? new THREE.Color(0xffffff) : new THREE.Color(0x1e293b),
      emissiveIntensity: hasEmissive ? 1.25 : 0.15,
      roughness,
      metalness,
    });
  };

  // No modo 0 (Aço Damasco), lâminas metálicas são Damasco (0) e armas de energia/cristal são Cristal/Rúnico (1)!
  // Nos modos 1..5, TODA a arma assume o acabamento escolhido (Rúnica, Magma, Cristal, Ouro ou Plasma Cyber)!
  const bladeMat = makeBladeMat(fIdx);
  const accentMat = fIdx === 0 ? makeBladeMat(1) : bladeMat;
  const primaryMat = makeBladeMat(3);

  const entry: FinishMatEntry = { bladeMat, accentMat, primaryMat };
  weaponFinishCache.set(key, entry);
  return entry;
}

export function getSharedWeaponMaterials(
  finish: number,
  primary: string,
  secondary: string,
  glowMat: THREE.Material,
): WeaponMaterials {
  const entry = buildWeaponFinishEntry(finish, primary, secondary);
  return {
    steel: entry.bladeMat,
    accent: entry.accentMat,
    primary: entry.primaryMat,
    gold: getOrnateGoldMat(),
    wood: getCarvedWoodMat(),
    glow: glowMat,
  };
}

// ============================================================================
// 1. Helpers de Extrusão Chanfrada & Normalização de UVs (0..1 p/ Gradientes!)
// ============================================================================

/** Normaliza as UVs da geometria para 0..1 em X e Y (para o gradiente e bump cobrirem 100% da lâmina!). */
function normalizePlanarUVs(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const spanX = Math.max(0.001, bb.max.x - bb.min.x);
  const spanY = Math.max(0.001, bb.max.y - bb.min.y);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) - bb.min.x) / spanX;
      const v = (pos.getY(i) - bb.min.y) / spanY;
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }
  return g;
}

function extrudeShape(shape: THREE.Shape, depth = 0.032, bevel = 0.016): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 12,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return normalizePlanarUVs(g);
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
  const count = WEAPON_LABELS.guerreiro.length;
  const idx = ((weaponIdx % count) + count) % count;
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
  } else if (idx === 7) {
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
  } else if (idx === 8) {
    // 8: Espada Hextech (lâmina energética na Cor Detalhe + guarda alada dourada!)
    const blade = new THREE.Mesh(WGEO.runicBlade, mats.accent);
    blade.position.y = 0.20;
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.gold);
    guard.position.y = 0.18; guard.scale.set(1.35, 1.25, 1.1);
    const gem = new THREE.Mesh(WGEO.gem, mats.accent);
    gem.position.set(0, 0.18, 0.048);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.01;
    const pom = new THREE.Mesh(WGEO.pommel, mats.gold);
    pom.position.y = -0.14;
    g.add(blade, guard, gem, grip, pom);
  } else if (idx === 9) {
    // 9: Espada Vulcânica (lâmina ondulada flamejante na Cor Detalhe + espinhos na guarda!)
    const blade = new THREE.Mesh(WGEO.flambergeBlade, mats.accent);
    blade.position.y = 0.20;
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.primary);
    guard.position.y = 0.18; guard.scale.set(1.25, 1.2, 1.1);
    const spL = new THREE.Mesh(WGEO.spike, mats.accent);
    spL.position.set(-0.20, 0.22, 0); spL.rotation.z = 0.7;
    const spR = new THREE.Mesh(WGEO.spike, mats.accent);
    spR.position.set(0.20, 0.22, 0); spR.rotation.z = -0.7;
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.01;
    const pom = new THREE.Mesh(WGEO.pommel, mats.accent);
    pom.position.y = -0.14;
    g.add(blade, guard, spL, spR, grip, pom);
  } else if (idx === 10) {
    // 10: Katana Cyber (lâmina longa curva na Cor Detalhe + tsuba + cabo!)
    const blade = new THREE.Mesh(WGEO.katanaBlade, mats.accent);
    blade.position.y = 0.16; blade.scale.set(1.15, 1.28, 1.1);
    const tsuba = new THREE.Mesh(WGEO.guardDisc, mats.gold);
    tsuba.position.y = 0.15;
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.01;
    const pom = new THREE.Mesh(WGEO.pommel, mats.accent);
    pom.position.y = -0.14;
    g.add(blade, tsuba, grip, pom);
  } else if (idx === 11) {
    // 11: Espada Espectral (lâmina recortada brilhante + guarda com garras!)
    const blade = new THREE.Mesh(WGEO.runicBlade, mats.accent);
    blade.position.y = 0.20; blade.scale.set(1.15, 1.08, 1);
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.primary);
    guard.position.y = 0.18; guard.rotation.z = Math.PI; guard.scale.set(1.3, 1.3, 1);
    const gem = new THREE.Mesh(WGEO.gem, mats.accent);
    gem.position.set(0, 0.18, 0.05);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.01;
    const pom = new THREE.Mesh(WGEO.pommel, mats.accent);
    pom.position.y = -0.14;
    g.add(blade, guard, gem, grip, pom);
  } else {
    // 12: Espada Midas Real (lâmina dourada polida + guarda real + gema na Cor Detalhe!)
    const blade = new THREE.Mesh(WGEO.royalBlade, mats.gold);
    blade.position.y = 0.20; blade.scale.set(1.12, 1.08, 1.1);
    const guard = new THREE.Mesh(WGEO.guardCurved, mats.gold);
    guard.position.y = 0.18; guard.scale.set(1.35, 1.2, 1.15);
    const gem = new THREE.Mesh(WGEO.gem, mats.accent);
    gem.position.set(0, 0.18, 0.052);
    const grip = new THREE.Mesh(WGEO.gripShort, mats.primary);
    grip.position.y = 0.01;
    const pom = new THREE.Mesh(WGEO.pommel, mats.gold);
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
