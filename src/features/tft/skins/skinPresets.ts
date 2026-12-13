// Presets 3D Esculpidos & Texturas Pintadas Procedurais para os Bonequinhos Chibi:
// - Texturas Canvas2D cacheadas com gradiente estilo TFT + 6 estampas (Armadura, Runas Hextech, Escamas, Faixas, Chamas)
//   + bumpMaps leves para relevo real sob iluminação 3D (60 FPS cravados!).
// - Geometrias multi-polígono com LatheGeometry, ExtrudeGeometry chanfrada e malha curva para a capa esvoaçante.

import * as THREE from 'three';

export type SkinPatternId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export const SKIN_PATTERN_LABELS: readonly string[] = [
  'Degradê Suave',
  'Armadura',
  'Runas Hextech',
  'Escamas',
  'Faixas',
  'Chamas',
  'Rachaduras Lava',
  'Circuitos Cyber',
  'Costelas Espectrais',
  'Filigrana Real',
];

export const SKIN_PATTERN_COUNT = SKIN_PATTERN_LABELS.length;

// ============================================================================
// 1. Utilitários de Cor & Texturas Pintadas Procedurais (Cacheadas!)
// ============================================================================

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeHex(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (amount >= 0) {
    return `rgb(${clamp(r + (255 - r) * amount)}, ${clamp(g + (255 - g) * amount)}, ${clamp(b + (255 - b) * amount)})`;
  }
  const f = 1 + amount;
  return `rgb(${clamp(r * f)}, ${clamp(g * f)}, ${clamp(b * f)})`;
}

function rgbaHex(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const MAX_TEX_CACHE = 96;
const patternTexCache = new Map<string, THREE.CanvasTexture>();
const bumpTexCache = new Map<number, THREE.CanvasTexture>();

/**
 * Gera (e cacheia) uma textura pintada 256x256 com gradiente vertical estilo TFT
 * + estampa selecionada combinando Cor Principal e Cor Detalhe.
 */
export function getSkinPatternTexture(pattern: number, primary: string, secondary: string): THREE.CanvasTexture {
  const pIdx = ((pattern % SKIN_PATTERN_COUNT) + SKIN_PATTERN_COUNT) % SKIN_PATTERN_COUNT;
  const key = `${pIdx}:${primary.toLowerCase()}:${secondary.toLowerCase()}`;
  const cached = patternTexCache.get(key);
  if (cached) return cached;

  // Evita crescimento infinito quando o usuário arrasta o color picker no /skins
  if (patternTexCache.size >= MAX_TEX_CACHE) {
    const oldestKey = patternTexCache.keys().next().value;
    if (oldestKey) {
      patternTexCache.get(oldestKey)?.dispose();
      patternTexCache.delete(oldestKey);
    }
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // 1. Base com gradiente vertical estilizado (mais luminoso nos ombros, rico e sombreado na base)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, shadeHex(primary, 0.24));
  grad.addColorStop(0.45, primary);
  grad.addColorStop(1, shadeHex(primary, -0.34));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Suave iluminação pintada nas laterais para dar volume 3D
  const sideGlow = ctx.createLinearGradient(0, 0, size, 0);
  sideGlow.addColorStop(0, 'rgba(0,0,0,0.22)');
  sideGlow.addColorStop(0.28, 'rgba(255,255,255,0.08)');
  sideGlow.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  sideGlow.addColorStop(0.72, 'rgba(255,255,255,0.06)');
  sideGlow.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sideGlow;
  ctx.fillRect(0, 0, size, size);

  // 2. Desenho da estampa escolhida
  if (pIdx === 0) {
    // Degradê Suave: filete brilhante na gola/topo e barra com cor detalhe sutil
    const topRim = ctx.createLinearGradient(0, 0, 0, 36);
    topRim.addColorStop(0, rgbaHex(secondary, 0.48));
    topRim.addColorStop(1, rgbaHex(secondary, 0));
    ctx.fillStyle = topRim;
    ctx.fillRect(0, 0, size, 36);

    ctx.fillStyle = rgbaHex(secondary, 0.45);
    ctx.fillRect(0, size - 18, size, 7);
  } else if (pIdx === 1) {
    // Armadura: chapas chanfradas, costuras metálicas e rebites
    ctx.strokeStyle = 'rgba(0,0,0,0.38)';
    ctx.lineWidth = 4;
    for (const y of [58, 126, 192]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y + 3);
      ctx.lineTo(size, y + 3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.38)';
      ctx.lineWidth = 4;
    }
    // Faixa peitoral / coluna central na cor detalhe
    ctx.fillStyle = rgbaHex(secondary, 0.55);
    ctx.fillRect(size / 2 - 14, 0, 28, size);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(size / 2 - 14, 0, 28, size);
    // Rebites
    ctx.fillStyle = shadeHex(secondary, 0.35);
    for (const y of [28, 92, 160, 224]) {
      for (const x of [36, 94, 162, 220]) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pIdx === 2) {
    // Runas Hextech: losangos geométricos e circuitos luminosos
    ctx.strokeStyle = rgbaHex(secondary, 0.85);
    ctx.lineWidth = 3.5;
    const step = 64;
    for (let y = 0; y <= size; y += step) {
      for (let x = 0; x <= size; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, y - 22);
        ctx.lineTo(x + 22, y);
        ctx.lineTo(x, y + 22);
        ctx.lineTo(x - 22, y);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = rgbaHex(secondary, 0.38);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Linhas de circuito conectando
    ctx.strokeStyle = rgbaHex(secondary, 0.42);
    ctx.lineWidth = 2;
    for (let y = 32; y < size; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  } else if (pIdx === 3) {
    // Escamas de Dragão
    const r = 24;
    for (let row = -1; row < 12; row++) {
      const y = row * 22;
      const offset = (row % 2) * r;
      for (let col = -1; col < 8; col++) {
        const x = col * (r * 2) + offset;
        const sg = ctx.createRadialGradient(x, y - 4, 2, x, y + 4, r);
        sg.addColorStop(0, shadeHex(primary, 0.25));
        sg.addColorStop(0.75, shadeHex(primary, -0.12));
        sg.addColorStop(1, rgbaHex(secondary, 0.72));
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.34)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }
  } else if (pIdx === 4) {
    // Faixas Esportivas / Táticas diagonais
    ctx.save();
    ctx.fillStyle = rgbaHex(secondary, 0.82);
    for (let i = -size; i < size * 2; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 24, 0);
      ctx.lineTo(i - 52, size);
      ctx.lineTo(i - 76, size);
      ctx.closePath();
      ctx.fill();
    }
    // Filete fino branco/dourado acompanhando
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = -size; i < size * 2; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i + 28, 0);
      ctx.lineTo(i + 34, 0);
      ctx.lineTo(i - 42, size);
      ctx.lineTo(i - 48, size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (pIdx === 5) {
    // Chamas / Energia subindo da base
    const flameGrad = ctx.createLinearGradient(0, size, 0, 50);
    flameGrad.addColorStop(0, secondary);
    flameGrad.addColorStop(0.55, rgbaHex(secondary, 0.65));
    flameGrad.addColorStop(1, rgbaHex(secondary, 0));
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(0, size);
    const peaks = 8;
    for (let i = 0; i <= peaks; i++) {
      const px = (i / peaks) * size;
      const py = i % 2 === 0 ? 135 : 58;
      ctx.quadraticCurveTo(px - 16, py + 24, px, py);
    }
    ctx.lineTo(size, size);
    ctx.closePath();
    ctx.fill();

    // Brilho incandescente na base
    const baseGlow = ctx.createLinearGradient(0, size, 0, size - 55);
    baseGlow.addColorStop(0, shadeHex(secondary, 0.45));
    baseGlow.addColorStop(1, rgbaHex(secondary, 0));
    ctx.fillStyle = baseGlow;
    ctx.fillRect(0, size - 55, size, 55);
  } else if (pIdx === 6) {
    // Rachaduras de Lava / Energia com falso AO escuro nas fendas!
    const cracks: Array<Array<[number, number]>> = [
      [[20, 0], [52, 60], [34, 128], [68, 195], [40, 256]],
      [[128, 0], [112, 70], [148, 136], [118, 200], [134, 256]],
      [[215, 0], [190, 82], [228, 150], [198, 220], [220, 256]],
      [[0, 96], [82, 114], [148, 136], [202, 118], [256, 140]],
      [[0, 198], [68, 195], [130, 212], [256, 188]],
    ];
    for (const path of cracks) {
      ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
      ctx.strokeStyle = secondary; ctx.lineWidth = 6;
      ctx.beginPath(); path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
      ctx.strokeStyle = shadeHex(secondary, 0.55); ctx.lineWidth = 2.4;
      ctx.beginPath(); path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
    }
  } else if (pIdx === 7) {
    // Circuitos Cyber Neon (placas escuras + linhas brilhantes na Cor Detalhe!)
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 6;
    for (const y of [64, 128, 192]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke(); }
    ctx.strokeStyle = secondary; ctx.lineWidth = 3.5;
    for (const [x1, y1, x2, y2] of [[24, 26, 94, 26], [94, 26, 128, 56], [128, 56, 162, 26], [162, 26, 232, 26], [44, 152, 128, 182], [128, 182, 212, 152]]) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.strokeStyle = shadeHex(secondary, 0.45); ctx.lineWidth = 2.5;
    ctx.strokeRect(18, 88, 220, 40);
  } else if (pIdx === 8) {
    // Costelas Espectrais (fendas sombreadas + barras luminosas!)
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    for (const y of [56, 108, 160]) { ctx.fillRect(20, y, 216, 18); }
    ctx.fillStyle = rgbaHex(secondary, 0.85);
    for (const y of [38, 90, 142]) { ctx.fillRect(34, y, 188, 13); }
  } else {
    // Filigrana Real (molduras ornamentais + falso AO + destaque central!)
    ctx.strokeStyle = 'rgba(0,0,0,0.52)'; ctx.lineWidth = 4;
    ctx.strokeRect(16, 20, 224, 98);
    ctx.strokeRect(34, 136, 188, 96);
    ctx.strokeStyle = rgbaHex(secondary, 0.88); ctx.lineWidth = 3;
    ctx.strokeRect(22, 26, 212, 86);
    ctx.fillStyle = rgbaHex(secondary, 0.72);
    ctx.fillRect(size / 2 - 12, 28, 24, 82);
  }

  // Falso Ambient Occlusion suave nas bordas superior e inferior em todas as estampas!
  const topAO = ctx.createLinearGradient(0, 0, 0, 28);
  topAO.addColorStop(0, 'rgba(0,0,0,0.34)');
  topAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, size, 28);

  const botAO = ctx.createLinearGradient(0, size - 36, 0, size);
  botAO.addColorStop(0, 'rgba(0,0,0,0)');
  botAO.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, size - 36, size, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  patternTexCache.set(key, tex);
  return tex;
}

const emissiveTexCache = new Map<string, THREE.CanvasTexture | null>();
/** EmissiveMap PBR cacheado para estampas luminosas (Runas, Lava, Cyber, Espectral). */
export function getSkinEmissiveTexture(pattern: number, secondary: string): THREE.CanvasTexture | null {
  const pIdx = ((pattern % SKIN_PATTERN_COUNT) + SKIN_PATTERN_COUNT) % SKIN_PATTERN_COUNT;
  if (pIdx !== 2 && pIdx !== 6 && pIdx !== 7 && pIdx !== 8) return null;
  const key = `${pIdx}:${secondary.toLowerCase()}`;
  if (emissiveTexCache.has(key)) return emissiveTexCache.get(key) ?? null;

  if (emissiveTexCache.size >= MAX_TEX_CACHE) {
    const oldest = emissiveTexCache.keys().next().value;
    if (oldest) {
      emissiveTexCache.get(oldest)?.dispose();
      emissiveTexCache.delete(oldest);
    }
  }

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  if (pIdx === 2) {
    ctx.strokeStyle = secondary; ctx.lineWidth = 3.5;
    for (let y = 0; y <= size; y += 64) {
      for (let x = 0; x <= size; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x + 22, y); ctx.lineTo(x, y + 22); ctx.lineTo(x - 22, y); ctx.closePath(); ctx.stroke();
      }
    }
  } else if (pIdx === 6) {
    const cracks: Array<Array<[number, number]>> = [
      [[20, 0], [52, 60], [34, 128], [68, 195], [40, 256]],
      [[128, 0], [112, 70], [148, 136], [118, 200], [134, 256]],
      [[215, 0], [190, 82], [228, 150], [198, 220], [220, 256]],
      [[0, 96], [82, 114], [148, 136], [202, 118], [256, 140]],
      [[0, 198], [68, 195], [130, 212], [256, 188]],
    ];
    for (const path of cracks) {
      ctx.strokeStyle = secondary; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
      ctx.strokeStyle = shadeHex(secondary, 0.6); ctx.lineWidth = 2.6;
      ctx.beginPath(); path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))); ctx.stroke();
    }
  } else if (pIdx === 7) {
    ctx.strokeStyle = secondary; ctx.lineWidth = 4;
    for (const [x1, y1, x2, y2] of [[24, 26, 94, 26], [94, 26, 128, 56], [128, 56, 162, 26], [162, 26, 232, 26], [44, 152, 128, 182], [128, 182, 212, 152]]) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.strokeStyle = shadeHex(secondary, 0.45); ctx.lineWidth = 3;
    ctx.strokeRect(18, 88, 220, 40);
  } else if (pIdx === 8) {
    ctx.fillStyle = secondary;
    for (const y of [38, 90, 142]) { ctx.fillRect(34, y, 188, 13); }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  emissiveTexCache.set(key, tex);
  return tex;
}

/** BumpMap leve em tons de cinza (cacheado por padrão) para destacar relevo de placas/escamas/runas. */
export function getPatternBumpTexture(pattern: number): THREE.CanvasTexture {
  const pIdx = ((pattern % SKIN_PATTERN_COUNT) + SKIN_PATTERN_COUNT) % SKIN_PATTERN_COUNT;
  const cached = bumpTexCache.get(pIdx);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  if (pIdx === 1) {
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = 3;
    for (const y of [29, 63, 96]) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
    }
    ctx.fillStyle = '#efefef';
    for (const y of [14, 46, 80, 112]) {
      for (const x of [18, 47, 81, 110]) {
        ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (pIdx === 2) {
    ctx.strokeStyle = '#e6e6e6';
    ctx.lineWidth = 2.5;
    for (let y = 0; y <= size; y += 32) {
      for (let x = 0; x <= size; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y - 11); ctx.lineTo(x + 11, y); ctx.lineTo(x, y + 11); ctx.lineTo(x - 11, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (pIdx === 3) {
    for (let row = -1; row < 10; row++) {
      const y = row * 12;
      const off = (row % 2) * 12;
      for (let col = -1; col < 7; col++) {
        ctx.strokeStyle = '#282828';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(col * 24 + off, y, 12, 0, Math.PI);
        ctx.stroke();
      }
    }
  } else if (pIdx === 4) {
    ctx.fillStyle = '#b8b8b8';
    for (let i = -size; i < size * 2; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i + 12, 0); ctx.lineTo(i - 26, size); ctx.lineTo(i - 38, size);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTexCache.set(pIdx, tex);
  return tex;
}

// ============================================================================
// 2. Geometrias Esculpidas Multi-Polígono (Lathe / Extrude / Malha Curva!)
// ============================================================================

function makeLathe(profile: Array<[number, number]>, segments = 20): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/** Capa heroica curva, mais larga na barra, com dobras suaves e pivô nos ombros (y = 0)! */
export function createFlowingCapeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.58, 0.78, 12, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i); // -0.29 .. +0.29
    const rawY = pos.getY(i); // -0.39 .. +0.39
    const t = (0.39 - rawY) / 0.78; // 0 no ombro → 1 na barra inferior
    const u = rawX / 0.29; // -1 .. +1

    // Abre em trapézio elegante dos ombros até a barra
    const widthScale = 0.72 + t * 0.56;
    const x = rawX * widthScale;

    // Recorte leve em "V" / ondulado na barra inferior
    const hemDip = t * t * (0.04 * Math.cos(u * Math.PI * 1.5) - 0.03 * (1 - Math.abs(u)));
    const y = -t * 0.78 + hemDip;

    // Curvatura abraçando o tronco + dobras naturais de tecido esvoaçando para trás
    const wrapZ = Math.cos(u * Math.PI * 0.5) * (0.06 * (1 - t * 0.4));
    const billowZ = -t * 0.16 - Math.sin(t * Math.PI) * 0.045;
    const foldZ = Math.sin(u * Math.PI * 2.5) * 0.028 * t;
    const z = wrapZ + billowZ + foldZ;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

const accentTexCache = new Map<string, THREE.CanvasTexture>();
let accentBumpCache: THREE.CanvasTexture | null = null;

/** Textura pintada com gradiente + sola/borda escura (AO) + costuras para botas e detalhes secundários! */
export function getAccentTrimTexture(secondary: string): THREE.CanvasTexture {
  const key = secondary.toLowerCase();
  const cached = accentTexCache.get(key);
  if (cached) return cached;
  if (accentTexCache.size >= 64) {
    const oldest = accentTexCache.keys().next().value;
    if (oldest) {
      accentTexCache.get(oldest)?.dispose();
      accentTexCache.delete(oldest);
    }
  }

  const S = 128;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, shadeHex(secondary, 0.35));
  g.addColorStop(0.52, secondary);
  g.addColorStop(0.84, shadeHex(secondary, -0.35));
  g.addColorStop(1, '#141824'); // Sola/base escura com falso AO!
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Linha de costura / placa metálica + filete iluminado
  ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, S * 0.24); ctx.lineTo(S, S * 0.24); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, S * 0.80); ctx.lineTo(S, S * 0.80); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, S * 0.26); ctx.lineTo(S, S * 0.26); ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  accentTexCache.set(key, tex);
  return tex;
}

export function getAccentTrimBump(): THREE.CanvasTexture {
  if (accentBumpCache) return accentBumpCache;
  const S = 128;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, S * 0.23, S, 3);
  ctx.fillRect(0, S * 0.79, S, 4);
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, S * 0.26, S, 2);
  accentBumpCache = new THREE.CanvasTexture(c);
  return accentBumpCache;
}

/** Bota esculpida com sola, bico arredondado pra frente e cano (ExtrudeGeometry chanfrada c/ UVs 0..1)! */
function makeBootGeometry(toeLen: number, height: number, width: number, bevel = 0.025): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Perfil lateral no plano XY (X = frente/trás, Y = altura), depois rotacionamos para Z+ ser frente!
  shape.moveTo(-0.11, -height / 2);
  shape.lineTo(toeLen, -height / 2);
  shape.quadraticCurveTo(toeLen + 0.04, -height / 2 + 0.02, toeLen + 0.02, -height / 2 + 0.075);
  shape.quadraticCurveTo(toeLen * 0.45, 0.01, 0.065, height / 2);
  shape.lineTo(-0.095, height / 2);
  shape.quadraticCurveTo(-0.12, 0, -0.11, -height / 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.center();
  // Gira para que o bico (X+) aponte para frente (Z+)
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const spanY = Math.max(0.001, bb.max.y - bb.min.y);
  const spanZ = Math.max(0.001, bb.max.z - bb.min.z);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getZ(i) - bb.min.z) / spanZ, (pos.getY(i) - bb.min.y) / spanY);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/** Lâmina de espada esculpida e chanfrada (ExtrudeGeometry com fio afiado!). */
function makeSwordBladeGeometry(halfW: number, len: number, tipLen: number, flare = 1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW * flare, len);
  shape.lineTo(0, len + tipLen);
  shape.lineTo(-halfW * flare, len);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.translate(0, -0.02, -0.014);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/** Ombreira curva blindada em formato de casca (não é mais uma bolinha!). */
export function createSculptedPauldronGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  geo.scale(1.08, 0.92, 1.15);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 3. Catálogos de Peças Esculpidas (mesma quantidade de slots, muito mais bonito!)
// ============================================================================

export const SCULPTED_BODIES: THREE.BufferGeometry[] = [
  // 0: Clássico (peitoral anatômico arredondado + cintura marcada)
  makeLathe([[0, -0.28], [0.21, -0.28], [0.20, -0.14], [0.26, 0.08], [0.27, 0.22], [0.16, 0.28], [0, 0.28]], 22),
  // 1: Esguio (atlético ágil com gola)
  makeLathe([[0, -0.30], [0.17, -0.30], [0.16, -0.10], [0.22, 0.14], [0.21, 0.26], [0.14, 0.31], [0, 0.31]], 20),
  // 2: Armadura V (peitoral heroico largo em V)
  makeLathe([[0, -0.28], [0.20, -0.28], [0.19, -0.10], [0.30, 0.14], [0.32, 0.25], [0.18, 0.29], [0, 0.29]], 20),
  // 3: Colosso (tronco pesado de tanque com gola alta)
  makeLathe([[0, -0.30], [0.26, -0.30], [0.25, -0.12], [0.33, 0.08], [0.32, 0.24], [0.22, 0.30], [0, 0.30]], 20),
  // 4: Manto Real (cintura justa + barra aberta + gola)
  makeLathe([[0, -0.32], [0.31, -0.32], [0.25, -0.16], [0.20, -0.02], [0.25, 0.18], [0.23, 0.28], [0.15, 0.31], [0, 0.31]], 22),
  // 5: Samurai (placas em anéis escalonados!)
  makeLathe([[0, -0.29], [0.25, -0.29], [0.22, -0.16], [0.26, -0.10], [0.23, 0.02], [0.28, 0.10], [0.26, 0.23], [0.17, 0.29], [0, 0.29]], 16),
  // 6: Cyber (chanfrado futurista 8 lados)
  makeLathe([[0, -0.29], [0.21, -0.29], [0.19, -0.08], [0.29, 0.10], [0.27, 0.24], [0.17, 0.29], [0, 0.29]], 8),
  // 7: Arcano (túnica elegante afinada)
  makeLathe([[0, -0.31], [0.28, -0.31], [0.21, -0.10], [0.23, 0.14], [0.26, 0.25], [0.16, 0.30], [0, 0.30]], 20),
  // 8: Gladiador (cintura forte + peito largo arredondado)
  makeLathe([[0, -0.28], [0.22, -0.28], [0.20, -0.12], [0.29, 0.05], [0.28, 0.22], [0.17, 0.28], [0, 0.28]], 18),
  // 9: Bastião (torre blindada com anel superior)
  makeLathe([[0, -0.30], [0.27, -0.30], [0.24, -0.06], [0.31, 0.08], [0.33, 0.22], [0.27, 0.29], [0, 0.29]], 12),
];

export const SCULPTED_LEGS: THREE.BufferGeometry[] = [
  // 0: Clássico (coxa arredondada + canela)
  makeLathe([[0, -0.22], [0.072, -0.22], [0.085, -0.04], [0.10, 0.14], [0.085, 0.22], [0, 0.22]], 14),
  // 1: Blindado (greva com joelheira!)
  makeLathe([[0, -0.22], [0.082, -0.22], [0.09, -0.05], [0.115, 0.02], [0.095, 0.10], [0.105, 0.22], [0, 0.22]], 12),
  // 2: Cilíndrico Robusto
  makeLathe([[0, -0.22], [0.085, -0.22], [0.095, 0], [0.105, 0.22], [0, 0.22]], 14),
  // 3: Ágil (perna afinada estilo ninja)
  makeLathe([[0, -0.22], [0.06, -0.22], [0.075, -0.02], [0.095, 0.16], [0.08, 0.22], [0, 0.22]], 14),
  // 4: Reforçado (armadura com anel duplo)
  makeLathe([[0, -0.22], [0.08, -0.22], [0.105, -0.08], [0.085, 0.04], [0.11, 0.16], [0.09, 0.22], [0, 0.22]], 12),
  // 5: Atlético
  makeLathe([[0, -0.22], [0.068, -0.22], [0.092, -0.04], [0.105, 0.15], [0.09, 0.22], [0, 0.22]], 16),
  // 6: Pesado
  makeLathe([[0, -0.22], [0.10, -0.22], [0.105, 0.02], [0.11, 0.22], [0, 0.22]], 10),
  // 7: Sextavado Cyber
  makeLathe([[0, -0.22], [0.075, -0.22], [0.095, 0.02], [0.10, 0.22], [0, 0.22]], 6),
  // 8: Tático (calça larga com punho)
  makeLathe([[0, -0.22], [0.07, -0.22], [0.11, -0.08], [0.105, 0.14], [0.09, 0.22], [0, 0.22]], 14),
  // 9: Mecha (chanfrado octogonal)
  makeLathe([[0, -0.22], [0.09, -0.22], [0.078, -0.02], [0.112, 0.10], [0.095, 0.22], [0, 0.22]], 8),
];

export const SCULPTED_ARMS: THREE.BufferGeometry[] = [
  // 0: Clássico (manga suave + antebraço)
  makeLathe([[0, -0.20], [0.068, -0.20], [0.082, -0.02], [0.092, 0.16], [0.078, 0.20], [0, 0.20]], 14),
  // 1: Blindado (bracelete saliente no antebraço)
  makeLathe([[0, -0.20], [0.085, -0.20], [0.098, -0.08], [0.078, 0.04], [0.095, 0.18], [0, 0.20]], 12),
  // 2: Manopla Larga
  makeLathe([[0, -0.20], [0.105, -0.20], [0.10, -0.04], [0.078, 0.08], [0.088, 0.20], [0, 0.20]], 14),
  // 3: Ágil
  makeLathe([[0, -0.20], [0.058, -0.20], [0.07, 0.02], [0.082, 0.18], [0, 0.20]], 14),
  // 4: Manga Mago (abre na ponta!)
  makeLathe([[0, -0.20], [0.125, -0.20], [0.095, -0.04], [0.076, 0.12], [0.082, 0.20], [0, 0.20]], 16),
  // 5: Colosso
  makeLathe([[0, -0.20], [0.095, -0.20], [0.108, 0.0], [0.105, 0.18], [0, 0.20]], 12),
  // 6: Cônico Guerreiro
  makeLathe([[0, -0.20], [0.072, -0.20], [0.098, 0.06], [0.108, 0.18], [0, 0.20]], 14),
  // 7: Cyber (6 lados)
  makeLathe([[0, -0.20], [0.08, -0.20], [0.09, -0.02], [0.088, 0.18], [0, 0.20]], 6),
  // 8: Pesado com anel
  makeLathe([[0, -0.20], [0.088, -0.20], [0.108, -0.08], [0.085, 0.06], [0.102, 0.18], [0, 0.20]], 10),
  // 9: Mecha (8 lados)
  makeLathe([[0, -0.20], [0.092, -0.20], [0.076, 0.0], [0.106, 0.14], [0, 0.20]], 8),
];

export const SCULPTED_BOOTS: THREE.BufferGeometry[] = [
  makeBootGeometry(0.14, 0.15, 0.14, 0.022), // 0: Clássico
  makeBootGeometry(0.16, 0.20, 0.15, 0.024), // 1: Bota Alta
  makeBootGeometry(0.13, 0.13, 0.15, 0.026), // 2: Cano Curto
  makeBootGeometry(0.17, 0.18, 0.17, 0.020), // 3: Armadura
  makeBootGeometry(0.20, 0.14, 0.12, 0.020), // 4: Ponta Fina
  makeBootGeometry(0.16, 0.19, 0.18, 0.026), // 5: Pesada
  makeBootGeometry(0.18, 0.16, 0.18, 0.028), // 6: Tratorada
  makeBootGeometry(0.19, 0.17, 0.15, 0.015), // 7: Cyber
  makeBootGeometry(0.15, 0.22, 0.14, 0.022), // 8: Cano Longo
  makeBootGeometry(0.18, 0.20, 0.17, 0.016), // 9: Mecha
];

export const SCULPTED_WARRIOR_BLADES: THREE.BufferGeometry[] = [
  makeSwordBladeGeometry(0.075, 0.92, 0.22, 0.92), // 0: Espadão Clássico
  makeSwordBladeGeometry(0.115, 0.84, 0.24, 1.12), // 1: Lâmina Larga
  makeSwordBladeGeometry(0.09, 0.98, 0.28, 0.55),  // 2: Montante Afiada
  makeSwordBladeGeometry(0.055, 1.02, 0.30, 0.72), // 3: Lança Pesada
  makeSwordBladeGeometry(0.068, 1.12, 0.24, 1.0),  // 4: Claymore Longa
];

export const SCULPTED_TANK_HEADS: THREE.BufferGeometry[] = [
  // 0: Martelo Chanfrado
  (() => {
    const g = new THREE.CylinderGeometry(0.14, 0.14, 0.38, 12);
    g.rotateZ(Math.PI / 2);
    return g;
  })(),
  // 1: Marreta Larga Octogonal
  (() => {
    const g = new THREE.CylinderGeometry(0.13, 0.13, 0.48, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  })(),
  // 2: Maça Hexagonal
  new THREE.IcosahedronGeometry(0.22, 0),
  // 3: Martelo de Guerra Pontudo
  new THREE.OctahedronGeometry(0.24, 0),
  // 4: Bloco Titã Esculpido
  new THREE.DodecahedronGeometry(0.22, 0),
];

// ============================================================================
// 4. Catálogo Universal de 14 Acessórios de Cabeça (sempre acima do rosto!)
// ============================================================================

export const HEAD_ACCESSORY_LABELS: readonly string[] = [
  'Nenhum',
  'Coroa Real',
  'Chifres',
  'Elmo Viking',
  'Orelhas',
  'Boné',
  'Chapéu Mago',
  'Auréola',
  'Cartola',
  'Tiara',
  'Capuz',
  'Crista Espartana',
  'Antena Cyber',
  'Cowboy',
  'Asas Paladino',
  'Chifres Vulcânicos',
  'Chapéu Kasa',
  'Chifres Espectrais',
  'Coroa Midas',
];

export const HEAD_ACCESSORY_COUNT = HEAD_ACCESSORY_LABELS.length;

const HAT_GEO = {
  // Coroa
  crownBand: new THREE.CylinderGeometry(0.24, 0.21, 0.13, 14),
  crownSpike: new THREE.ConeGeometry(0.055, 0.16, 4),
  crownGem: new THREE.OctahedronGeometry(0.042, 0),
  // Chifres
  hornBase: new THREE.CylinderGeometry(0.055, 0.075, 0.14, 10),
  hornTip: new THREE.ConeGeometry(0.052, 0.24, 10),
  // Elmo Viking
  dome: new THREE.SphereGeometry(0.32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
  domeRim: (() => {
    const g = new THREE.TorusGeometry(0.32, 0.032, 8, 20);
    g.rotateX(Math.PI / 2);
    return g;
  })(),
  // Orelhas (Gato / Morcego)
  earOuter: new THREE.ConeGeometry(0.11, 0.28, 4),
  earInner: new THREE.ConeGeometry(0.065, 0.19, 4),
  // Boné
  capDome: new THREE.SphereGeometry(0.29, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
  capBrim: (() => {
    const g = new THREE.CylinderGeometry(0.25, 0.27, 0.035, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
    g.scale(1.1, 1, 1.35);
    return g;
  })(),
  capButton: new THREE.SphereGeometry(0.038, 8, 6),
  // Chapéu Mago
  wizBrim: new THREE.CylinderGeometry(0.41, 0.44, 0.045, 18),
  wizBand: new THREE.CylinderGeometry(0.25, 0.27, 0.085, 16),
  wizCone: new THREE.ConeGeometry(0.25, 0.48, 16),
  // Auréola
  halo: (() => {
    const g = new THREE.TorusGeometry(0.28, 0.04, 10, 24);
    g.rotateX(Math.PI / 2);
    return g;
  })(),
  // Cartola
  topBrim: new THREE.CylinderGeometry(0.34, 0.35, 0.035, 18),
  topBody: new THREE.CylinderGeometry(0.23, 0.20, 0.36, 18),
  topBand: new THREE.CylinderGeometry(0.215, 0.21, 0.08, 18),
  // Tiara
  tiaraArc: new THREE.TorusGeometry(0.45, 0.026, 8, 24, Math.PI * 0.72),
  tiaraGem: new THREE.OctahedronGeometry(0.085, 0),
  // Capuz
  hoodShell: new THREE.SphereGeometry(0.505, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
  // Crista Espartana
  crestArch: new THREE.TorusGeometry(0.24, 0.055, 8, 18, Math.PI * 0.85),
  crestBase: new THREE.BoxGeometry(0.09, 0.07, 0.42),
  // Antena Cyber
  antennaRod: new THREE.CylinderGeometry(0.018, 0.024, 0.26, 8),
  antennaOrb: new THREE.SphereGeometry(0.055, 10, 8),
  // Cowboy
  cowboyBrim: (() => {
    const g = new THREE.CylinderGeometry(0.44, 0.46, 0.038, 20);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // Curva as abas laterais para cima igual chapéu de cowboy!
      pos.setY(i, y + Math.abs(x) * Math.abs(x) * 0.65);
    }
    g.computeVertexNormals();
    return g;
  })(),
  cowboyCrown: new THREE.CylinderGeometry(0.20, 0.24, 0.24, 16),
};

const IVORY_MAT = new THREE.MeshStandardMaterial({
  color: 0xf8fafc,
  emissive: 0x94a3b8,
  emissiveIntensity: 0.18,
  roughness: 0.35,
  metalness: 0.15,
});

export interface HeadAccessoryResult {
  group: THREE.Group;
  /** Se o acessório gira/pulsa (ex.: Auréola), retorna o mesh animado. */
  accentMesh?: THREE.Object3D;
}

/** Constrói um dos 14 acessórios de cabeça posicionado no topo do medalhão (nunca tampa o rosto!). */
export function buildHeadAccessory(
  accessoryId: number,
  mats: {
    primary: THREE.Material;
    secondary: THREE.Material;
    gold: THREE.Material;
    steel: THREE.Material;
    haloGold: THREE.Material;
  },
): HeadAccessoryResult | null {
  const id = ((accessoryId % HEAD_ACCESSORY_COUNT) + HEAD_ACCESSORY_COUNT) % HEAD_ACCESSORY_COUNT;
  if (id === 0) return null;

  const g = new THREE.Group();

  if (id === 1) {
    // Coroa Real
    g.position.set(0, 0.47, -0.02);
    const band = new THREE.Mesh(HAT_GEO.crownBand, mats.gold);
    band.position.y = 0.05;
    g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(HAT_GEO.crownSpike, mats.gold);
      spike.position.set(Math.sin(a) * 0.20, 0.16, Math.cos(a) * 0.20);
      g.add(spike);
      if (i % 2 === 0) {
        const gem = new THREE.Mesh(HAT_GEO.crownGem, mats.secondary);
        gem.position.set(Math.sin(a) * 0.23, 0.06, Math.cos(a) * 0.23);
        g.add(gem);
      }
    }
  } else if (id === 2) {
    // Chifres de Demônio
    g.position.set(0, 0.40, -0.02);
    for (const side of [-1, 1]) {
      const horn = new THREE.Group();
      horn.position.set(side * 0.27, 0.04, 0);
      horn.rotation.z = -side * 0.55;
      horn.rotation.x = 0.15;
      const base = new THREE.Mesh(HAT_GEO.hornBase, mats.primary);
      base.position.y = 0.06;
      const tip = new THREE.Mesh(HAT_GEO.hornTip, mats.secondary);
      tip.position.set(-side * 0.04, 0.21, 0);
      tip.rotation.z = side * 0.36;
      horn.add(base, tip);
      g.add(horn);
    }
  } else if (id === 3) {
    // Elmo Viking com Chifres Laterais
    g.position.set(0, 0.34, -0.03);
    const dome = new THREE.Mesh(HAT_GEO.dome, mats.steel);
    const rim = new THREE.Mesh(HAT_GEO.domeRim, mats.gold);
    g.add(dome, rim);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(HAT_GEO.hornTip, IVORY_MAT);
      horn.position.set(side * 0.35, 0.18, 0);
      horn.rotation.z = -side * 0.85;
      horn.scale.set(1.1, 1.15, 1.1);
      g.add(horn);
    }
  } else if (id === 4) {
    // Orelhas de Gato / Morcego
    g.position.set(0, 0.42, -0.01);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.26, 0.06, 0);
      ear.rotation.z = -side * 0.36;
      const outer = new THREE.Mesh(HAT_GEO.earOuter, mats.primary);
      outer.rotation.y = Math.PI / 4;
      const inner = new THREE.Mesh(HAT_GEO.earInner, mats.secondary);
      inner.position.set(0, -0.01, 0.042);
      inner.rotation.y = Math.PI / 4;
      ear.add(outer, inner);
      g.add(ear);
    }
  } else if (id === 5) {
    // Boné Estiloso
    g.position.set(0, 0.38, -0.03);
    g.rotation.x = -0.14;
    const dome = new THREE.Mesh(HAT_GEO.capDome, mats.primary);
    const brim = new THREE.Mesh(HAT_GEO.capBrim, mats.secondary);
    brim.position.set(0, 0.02, 0.08);
    brim.rotation.y = Math.PI / 2;
    const btn = new THREE.Mesh(HAT_GEO.capButton, mats.secondary);
    btn.position.set(0, 0.29, 0);
    g.add(dome, brim, btn);
  } else if (id === 6) {
    // Chapéu de Mago
    g.position.set(0, 0.49, -0.06);
    g.rotation.set(-0.22, 0, -0.14);
    const brim = new THREE.Mesh(HAT_GEO.wizBrim, mats.primary);
    const band = new THREE.Mesh(HAT_GEO.wizBand, mats.secondary);
    band.position.y = 0.06;
    const cone = new THREE.Mesh(HAT_GEO.wizCone, mats.primary);
    cone.position.y = 0.27;
    g.add(brim, band, cone);
  } else if (id === 7) {
    // Auréola Angelical
    const halo = new THREE.Mesh(HAT_GEO.halo, mats.haloGold);
    halo.position.set(0, 0.58, 0);
    g.add(halo);
    return { group: g, accentMesh: halo };
  } else if (id === 8) {
    // Cartola
    g.position.set(0, 0.47, -0.04);
    g.rotation.set(-0.14, 0, 0.08);
    const brim = new THREE.Mesh(HAT_GEO.topBrim, mats.primary);
    const body = new THREE.Mesh(HAT_GEO.topBody, mats.primary);
    body.position.y = 0.19;
    const band = new THREE.Mesh(HAT_GEO.topBand, mats.secondary);
    band.position.y = 0.06;
    g.add(brim, body, band);
  } else if (id === 9) {
    // Tiara com Cristal Central
    g.position.set(0, 0.03, 0.02);
    const arc = new THREE.Mesh(HAT_GEO.tiaraArc, mats.gold);
    arc.rotation.z = Math.PI * 0.14;
    const gem = new THREE.Mesh(HAT_GEO.tiaraGem, mats.secondary);
    gem.position.set(0, 0.48, 0.03);
    g.add(arc, gem);
  } else if (id === 10) {
    // Capuz Curvo (abraça o topo/costas sem cobrir a foto)
    g.position.set(0, 0.02, -0.04);
    const shell = new THREE.Mesh(HAT_GEO.hoodShell, mats.primary);
    shell.rotation.x = -0.25;
    const rim = new THREE.Mesh(HAT_GEO.tiaraArc, mats.secondary);
    rim.position.set(0, 0.04, 0.06);
    rim.rotation.z = Math.PI * 0.14;
    g.add(shell, rim);
  } else if (id === 11) {
    // Crista Espartana
    g.position.set(0, 0.46, -0.02);
    const base = new THREE.Mesh(HAT_GEO.crestBase, mats.gold);
    base.position.y = 0.02;
    const arch = new THREE.Mesh(HAT_GEO.crestArch, mats.secondary);
    arch.rotation.y = Math.PI / 2;
    arch.rotation.z = 0.08;
    arch.position.y = 0.02;
    g.add(base, arch);
  } else if (id === 12) {
    // Antena Cyber
    g.position.set(0, 0.42, -0.01);
    for (const side of [-1, 1]) {
      const ant = new THREE.Group();
      ant.position.set(side * 0.24, 0.04, 0);
      ant.rotation.z = -side * 0.42;
      const rod = new THREE.Mesh(HAT_GEO.antennaRod, mats.steel);
      rod.position.y = 0.13;
      const orb = new THREE.Mesh(HAT_GEO.antennaOrb, mats.secondary);
      orb.position.y = 0.27;
      ant.add(rod, orb);
      g.add(ant);
    }
  } else if (id === 13) {
    // Chapéu Cowboy
    g.position.set(0, 0.47, -0.04);
    g.rotation.x = -0.18;
    const brim = new THREE.Mesh(HAT_GEO.cowboyBrim, mats.primary);
    const crown = new THREE.Mesh(HAT_GEO.cowboyCrown, mats.primary);
    crown.position.y = 0.13;
    const band = new THREE.Mesh(HAT_GEO.topBand, mats.secondary);
    band.position.y = 0.05;
    band.scale.set(1.12, 0.8, 1.12);
    g.add(brim, crown, band);
  } else if (id === 14) {
    // Asas Paladino (asas laterais douradas + lâminas na Cor Detalhe!)
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(MODULAR_GEO.energyWing, mats.secondary);
      wing.position.set(side * 0.42, 0.12, -0.02);
      wing.rotation.z = side * 0.65;
      wing.scale.set(side * 0.85, 0.95, 1);
      const trim = new THREE.Mesh(HAT_GEO.hornTip, mats.gold);
      trim.position.set(side * 0.44, 0.22, 0);
      trim.rotation.z = -side * 0.35;
      trim.scale.setScalar(0.8);
      g.add(wing, trim);
    }
  } else if (id === 15 || id === 17) {
    // Chifres Vulcânicos (15) / Chifres Espectrais (17) — 3 segmentos curvos!
    for (const side of [-1, 1]) {
      const horn = new THREE.Group();
      horn.position.set(side * 0.28, 0.38, -0.02);
      horn.rotation.z = -side * 0.55;
      const s1 = new THREE.Mesh(HAT_GEO.hornBase, mats.primary);
      s1.position.y = 0.08;
      const s2 = new THREE.Mesh(HAT_GEO.hornBase, id === 15 ? mats.secondary : mats.primary);
      s2.position.set(-side * 0.05, 0.20, 0);
      s2.rotation.z = side * 0.42;
      s2.scale.set(0.76, 1.0, 0.76);
      const tip = new THREE.Mesh(HAT_GEO.hornTip, mats.secondary);
      tip.position.set(-side * 0.12, 0.34, 0);
      tip.rotation.z = side * 0.78;
      tip.scale.setScalar(0.85);
      horn.add(s1, s2, tip);
      g.add(horn);
    }
  } else if (id === 16) {
    // Chapéu Kasa de palha trançada + anel brilhante na Cor Detalhe!
    const kasa = new THREE.Mesh(MODULAR_GEO.kasaCone, getKasaStrawMat());
    kasa.position.set(0, 0.44, -0.04);
    kasa.rotation.x = -0.16;
    const rim = new THREE.Mesh(HAT_GEO.domeRim, mats.secondary);
    rim.position.set(0, 0.45, -0.04);
    rim.rotation.x = -0.16;
    rim.scale.setScalar(0.82);
    g.add(kasa, rim);
  } else {
    // Coroa Midas Real (6 pontas + esferas + gemas na Cor Detalhe!)
    g.position.set(0, 0.46, -0.02);
    const band = new THREE.Mesh(MODULAR_GEO.crownBand, mats.gold);
    g.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pt = new THREE.Mesh(HAT_GEO.crownSpike, mats.gold);
      pt.position.set(Math.sin(a) * 0.23, 0.20, Math.cos(a) * 0.23);
      const bead = new THREE.Mesh(HAT_GEO.capButton, mats.gold);
      bead.position.set(Math.sin(a) * 0.23, 0.28, Math.cos(a) * 0.23);
      bead.scale.setScalar(0.75);
      const gem = new THREE.Mesh(HAT_GEO.crownGem, mats.secondary);
      gem.position.set(Math.sin(a) * 0.25, 0.08, Math.cos(a) * 0.25);
      g.add(pt, bead, gem);
    }
  }

  return { group: g };
}

// ============================================================================
// 5. Ombreiras Esculpidas em Camadas (6 estilos multi-peça — chega de bolinha!)
// ============================================================================

export const PAULDRON_LABELS: readonly string[] = [
  'Placas Clássicas',
  'Paladino Alada',
  'Espinhos Vulcânicos',
  'Cyber Neon',
  'Espectral Alada',
  'Real Midas',
];

export const PAULDRON_COUNT = PAULDRON_LABELS.length;

function makeExtrudeBevel3(shape: THREE.Shape, depth = 0.02, bevel = 0.01): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

const MODULAR_GEO = {
  kasaCone: makeLathe([[0.01, 0.26], [0.16, 0.18], [0.38, 0.08], [0.62, 0.0], [0.58, -0.02], [0.28, 0.08], [0.01, 0.22]], 32),
  crownBand: makeLathe([[0.22, 0], [0.26, 0.14], [0.23, 0.15], [0.20, 0.01]], 28),
  // Placa angular chanfrada de ombreira (perfil multi-segmento em vez de esfera simples!)
  pauldronPlateMain: new THREE.SphereGeometry(0.19, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
  pauldronPlateLower: new THREE.CylinderGeometry(0.195, 0.22, 0.09, 20, 1, true, 0, Math.PI * 1.4),
  pauldronRim: (() => {
    const g = new THREE.TorusGeometry(0.19, 0.024, 10, 24);
    g.rotateX(Math.PI / 2);
    return g;
  })(),
  pauldronSpike: new THREE.ConeGeometry(0.042, 0.18, 8),
  pauldronGem: new THREE.OctahedronGeometry(0.052, 0),
  pauldronFin: makeExtrudeBevel3((() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.06); s.lineTo(0.18, 0.02); s.lineTo(0.24, 0.12); s.lineTo(0.04, 0.08); s.closePath();
    return s;
  })(), 0.022, 0.008),
  energyWing: makeExtrudeBevel3((() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.quadraticCurveTo(0.22, 0.14, 0.44, 0.32);
    s.lineTo(0.30, 0.10); s.lineTo(0.40, 0.06); s.lineTo(0.20, -0.04); s.lineTo(0, -0.08); s.closePath();
    return s;
  })(), 0.014, 0.007),
  batWing: makeExtrudeBevel3((() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.02); s.quadraticCurveTo(0.20, 0.22, 0.40, 0.26);
    s.quadraticCurveTo(0.30, 0.08, 0.34, -0.04); s.quadraticCurveTo(0.22, 0.04, 0.18, -0.12); s.lineTo(0, -0.06); s.closePath();
    return s;
  })(), 0.016, 0.007),
  tatteredCape: (() => {
    const g = new THREE.PlaneGeometry(0.62, 0.84, 14, 16);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const rawX = pos.getX(i);
      const rawY = pos.getY(i);
      const t = (0.42 - rawY) / 0.84;
      const u = rawX / 0.31;
      const x = rawX * (0.74 + t * 0.62);
      const jag = t * t * (Math.sin(u * Math.PI * 5.0) * 0.075 - Math.abs(Math.cos(u * Math.PI * 3.0)) * 0.05);
      const y = -t * 0.84 + jag;
      const z = Math.cos(u * Math.PI * 0.5) * 0.055 - t * 0.18 + Math.sin(u * Math.PI * 3) * 0.03 * t;
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  })(),
};

let kasaMatCache: THREE.MeshStandardMaterial | null = null;
function getKasaStrawMat(): THREE.MeshStandardMaterial {
  if (kasaMatCache) return kasaMatCache;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d')!;
  const kg = ctx.createLinearGradient(0, 0, 0, 256);
  kg.addColorStop(0, '#d6b47c'); kg.addColorStop(0.6, '#b08952'); kg.addColorStop(1, '#7c5a2d');
  ctx.fillStyle = kg; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(60, 35, 10, 0.36)'; ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  for (let x = 0; x < 256; x += 14) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  kasaMatCache = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.08, side: THREE.DoubleSide });
  return kasaMatCache;
}

/** Constrói uma ombreira em camadas (placas + borda metálica + aletas/espinhos/asas/gema!). */
export function buildLayeredPauldron(
  style: number,
  side: -1 | 1,
  scale: number,
  mats: { primary: THREE.Material; secondary: THREE.Material; gold: THREE.Material; steel: THREE.Material },
): THREE.Group {
  const id = ((style % PAULDRON_COUNT) + PAULDRON_COUNT) % PAULDRON_COUNT;
  const g = new THREE.Group();
  g.rotation.z = -side * 0.36;
  g.scale.setScalar(scale);

  // Camada 1: placa superior + placa inferior sobreposta + borda metálica (nunca 1 esfera solta!)
  const topPlate = new THREE.Mesh(MODULAR_GEO.pauldronPlateMain, id === 3 ? mats.secondary : mats.primary);
  topPlate.scale.set(1.06, 0.88, 1.12);
  const lowerPlate = new THREE.Mesh(MODULAR_GEO.pauldronPlateLower, mats.secondary);
  lowerPlate.position.y = -0.04;
  lowerPlate.rotation.y = side > 0 ? -0.4 : Math.PI - 0.4;
  const rim = new THREE.Mesh(MODULAR_GEO.pauldronRim, id === 5 ? mats.gold : mats.secondary);
  rim.position.y = -0.01;
  g.add(topPlate, lowerPlate, rim);

  if (id === 0) {
    // Placas Clássicas: aleta lateral chanfrada + rebite central
    const fin = new THREE.Mesh(MODULAR_GEO.pauldronFin, mats.gold);
    fin.position.set(side * 0.08, 0.08, 0);
    if (side < 0) fin.scale.x = -1;
    g.add(fin);
  } else if (id === 1) {
    // Paladino Alada: gema + asa de energia brilhante saindo pra trás!
    const gem = new THREE.Mesh(MODULAR_GEO.pauldronGem, mats.secondary);
    gem.position.set(side * 0.08, 0.12, 0.13);
    const wing = new THREE.Mesh(MODULAR_GEO.energyWing, mats.secondary);
    wing.position.set(side * 0.04, 0.08, -0.14);
    wing.rotation.set(-0.2, -side * 0.45, side * 0.15);
    if (side < 0) wing.scale.x = -1;
    wing.scale.multiplyScalar(0.85);
    g.add(gem, wing);
  } else if (id === 2) {
    // Espinhos Vulcânicos: 3 espinhos curvos agressivos!
    for (const [dx, dy, dz, rz] of [[0.14, 0.12, 0, -0.75], [0.06, 0.20, 0.08, -0.35], [0.06, 0.20, -0.08, -0.35]]) {
      const sp = new THREE.Mesh(MODULAR_GEO.pauldronSpike, mats.secondary);
      sp.position.set(side * dx, dy, dz);
      sp.rotation.z = side * rz;
      sp.scale.setScalar(0.82);
      g.add(sp);
    }
  } else if (id === 3) {
    // Cyber Neon: segundo anel brilhante + aleta futurista
    const ring2 = new THREE.Mesh(MODULAR_GEO.pauldronRim, mats.primary);
    ring2.position.y = 0.07;
    ring2.scale.setScalar(0.82);
    const fin = new THREE.Mesh(MODULAR_GEO.pauldronFin, mats.secondary);
    fin.position.set(side * 0.10, 0.06, 0);
    if (side < 0) fin.scale.x = -1;
    g.add(ring2, fin);
  } else if (id === 4) {
    // Espectral Alada: espinho + asa de morcego rasgada!
    const sp = new THREE.Mesh(MODULAR_GEO.pauldronSpike, mats.secondary);
    sp.position.set(side * 0.13, 0.14, 0);
    sp.rotation.z = -side * 0.72;
    sp.scale.setScalar(0.82);
    const wing = new THREE.Mesh(MODULAR_GEO.batWing, mats.secondary);
    wing.position.set(side * 0.04, 0.06, -0.14);
    wing.rotation.set(-0.15, -side * 0.4, 0);
    if (side < 0) wing.scale.x = -1;
    wing.scale.multiplyScalar(0.85);
    g.add(sp, wing);
  } else {
    // Real Midas: segunda borda dourada + gema real cravada!
    const rim2 = new THREE.Mesh(MODULAR_GEO.pauldronRim, mats.gold);
    rim2.position.y = 0.08;
    rim2.scale.setScalar(0.78);
    const gem = new THREE.Mesh(MODULAR_GEO.pauldronGem, mats.secondary);
    gem.position.set(side * 0.11, 0.10, 0.12);
    g.add(rim2, gem);
  }

  return g;
}

// ============================================================================
// 6. Capas Modulares (6 estilos personalizáveis com as cores da skin!)
// ============================================================================

export const CAPE_LABELS: readonly string[] = [
  'Fluida Clássica',
  'Rasgada em Brasa',
  'Grade Holográfica',
  'Fantasma',
  'Manto Grego',
  'Sem Capa',
];

export const CAPE_COUNT = CAPE_LABELS.length;

const capeMatCache = new Map<string, THREE.MeshStandardMaterial>();

export function buildModularCape(
  style: number,
  primary: string,
  secondary: string,
  defaultCapeMat: THREE.Material,
  defaultCapeGeo: THREE.BufferGeometry,
): THREE.Mesh | null {
  const id = ((style % CAPE_COUNT) + CAPE_COUNT) % CAPE_COUNT;
  if (id === 5) return null; // Sem Capa
  if (id === 0) return new THREE.Mesh(defaultCapeGeo, defaultCapeMat);

  const key = `${id}:${primary.toLowerCase()}:${secondary.toLowerCase()}`;
  let mat = capeMatCache.get(key);
  if (!mat) {
    if (capeMatCache.size >= 64) {
      const oldest = capeMatCache.keys().next().value;
      if (oldest) {
        capeMatCache.get(oldest)?.dispose();
        capeMatCache.delete(oldest);
      }
    }
    const S = 256;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d')!;

    if (id === 1) {
      // Rasgada em Brasa (degradê primary → secondary incandescente na barra!)
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, shadeHex(primary, -0.2));
      g.addColorStop(0.55, primary);
      g.addColorStop(0.85, secondary);
      g.addColorStop(1, shadeHex(secondary, 0.45));
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color(secondary), emissiveIntensity: 0.35, roughness: 0.65, side: THREE.DoubleSide });
    } else if (id === 2) {
      // Grade Holográfica Neon (AdditiveBlending!)
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, rgbaHex(primary, 0.72));
      g.addColorStop(1, rgbaHex(secondary, 0.88));
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = shadeHex(secondary, 0.55); ctx.lineWidth = 3;
      for (let i = 0; i <= S; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9,
        transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
    } else if (id === 3) {
      // Fantasma Translúcida
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, primary); g.addColorStop(1, secondary);
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({
        map: tex, emissive: new THREE.Color(secondary), emissiveIntensity: 0.45,
        transparent: true, opacity: 0.72, roughness: 0.4, side: THREE.DoubleSide,
      });
    } else {
      // Manto Real Grego (com barra grega desenhada na Cor Detalhe!)
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, shadeHex(primary, -0.15)); g.addColorStop(1, primary);
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = secondary;
      ctx.fillRect(0, S - 36, S, 5);
      ctx.fillRect(0, S - 10, S, 6);
      ctx.strokeStyle = shadeHex(secondary, 0.25); ctx.lineWidth = 4;
      for (let x = 8; x < S; x += 28) ctx.strokeRect(x, S - 28, 18, 14);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.16, side: THREE.DoubleSide });
    }
    capeMatCache.set(key, mat);
  }

  const geo = id === 1 || id === 3 ? MODULAR_GEO.tatteredCape : defaultCapeGeo;
  return new THREE.Mesh(geo, mat);
}
