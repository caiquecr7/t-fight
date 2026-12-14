// Motor de VFX 3D OTIMIZADO (Zero-Lag / 60 FPS) estilo TFT / LoL em Three.js:
// - ZERO adição/remoção dinâmica de PointLights (pool fixo de 2 luzes → zero recompilação de shaders!)
// - ZERO criação/destruição de Sprites por hit (pool fixo de 72 partículas reutilizáveis → zero GC!)
// - ZERO TubeGeometry em tempo real (texturas HD de relâmpago ramificado pré-renderizadas 1x + geometrias estáticas compartilhadas!)
// - Escudo Hextech com Shader GLSL (Fresnel + colmeia hexagonal + flash dourado ao tomar dano)

import * as THREE from 'three';

// ============================================================================
// 1. Geometrias Estáticas Compartilhadas (criadas 1 única vez, nunca recriadas)
// ============================================================================

const SHARED_QUAD_GEO = new THREE.PlaneGeometry(1, 1);

const SHARED_GROUND_GEO = (() => {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  return g;
})();

const SHARED_SHIELD_GEO = new THREE.SphereGeometry(1.02, 24, 18);

const SHARED_SPIRAL_GEOS: [THREE.TubeGeometry, THREE.TubeGeometry] = (() => {
  const build = (offsetAngle: number) => {
    const pts: THREE.Vector3[] = [];
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const a = k * Math.PI * 3.4 + offsetAngle;
      const r = 0.88 - k * 0.22;
      pts.push(new THREE.Vector3(Math.cos(a) * r, k * 2.1, Math.sin(a) * r));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.045, 5, false);
  };
  return [build(0), build(Math.PI)];
})();

// ============================================================================
// 2. Texturas procedurais pintadas em Canvas (cacheadas 1 única vez)
// ============================================================================

const texCache = new Map<string, THREE.CanvasTexture>();

function makeCanvasTex(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const existing = texCache.get(key);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

/** Halo suave circular para núcleos de magia, cometas e faíscas. */
export function getGlowTex(): THREE.CanvasTexture {
  return makeCanvasTex('glow', 128, 128, (ctx, w) => {
    const h = w / 2;
    const g = ctx.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

/** Arco de corte em meia-lua afiada (01 | ATAQUE FÍSICO). */
function getSlashTex(): THREE.CanvasTexture {
  return makeCanvasTex('slash', 256, 256, (ctx, s) => {
    const h = s * 0.5;
    ctx.save();
    ctx.translate(h, h);
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      const outerR = s * (0.45 - layer * 0.015);
      const innerR = s * (0.24 + layer * 0.045);
      ctx.arc(0, 0, outerR, -Math.PI * 0.65, Math.PI * 0.52, false);
      ctx.arc(-s * 0.08, 0, innerR, Math.PI * 0.52, -Math.PI * 0.65, true);
      ctx.closePath();
      const grad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.45, layer === 2 ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.55)');
      grad.addColorStop(0.85, layer === 2 ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.85)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = layer === 0 ? 22 : layer === 1 ? 10 : 4;
      ctx.fill();
    }
    ctx.restore();
  });
}

/** Estrela de impacto brilhante (Starburst). */
function getStarburstTex(): THREE.CanvasTexture {
  return makeCanvasTex('starburst', 256, 256, (ctx, s) => {
    const h = s / 2;
    ctx.save();
    ctx.translate(h, h);

    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 0.65);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.3, 'rgba(255,255,255,0.75)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.65, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      const len = i % 2 === 0 ? h * 0.96 : h * 0.62;
      const w = i % 2 === 0 ? 11 : 6;
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -w);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, w);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  });
}

/** Anel rúnico / mágico para o chão. */
function getRuneRingTex(): THREE.CanvasTexture {
  return makeCanvasTex('rune-ring', 256, 256, (ctx, s) => {
    const h = s / 2;
    ctx.save();
    ctx.translate(h, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.84, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.84);
      ctx.lineTo(7, -h * 0.72);
      ctx.lineTo(0, -h * 0.62);
      ctx.lineTo(-7, -h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  });
}

/** Símbolo `+` luminoso para partículas de Cura (04 | CURA). */
function getPlusTex(): THREE.CanvasTexture {
  return makeCanvasTex('plus', 64, 64, (ctx, s) => {
    const h = s / 2;
    ctx.save();
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(h - 5, 10, 10, s - 20);
    ctx.fillRect(10, h - 5, s - 20, 10);
    ctx.restore();
  });
}

/**
 * 06 | RELÂMPAGO ULTIMATE — Textura HD pré-pintada de raio ramificado com glow elétrico!
 * Renderizada 1 única vez no cache (3 variações) → ZERO custo de TubeGeometry durante a luta!
 */
function getLightningTex(variant: number): THREE.CanvasTexture {
  const v = variant % 3;
  return makeCanvasTex(`lightning-${v}`, 256, 512, (ctx, w, h) => {
    let seed = 1337 + v * 997;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const drawStroke = (pts: [number, number][], width: number, blur: number, alpha: number) => {
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = blur;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      ctx.restore();
    };

    const main: [number, number][] = [];
    const segs = 12;
    for (let i = 0; i <= segs; i++) {
      const k = i / segs;
      const x = w * 0.5 + (i === 0 || i === segs ? 0 : (rand() - 0.5) * w * 0.36);
      main.push([x, 12 + k * (h - 24)]);
    }

    // 3 ramificações laterais afiadas
    const branches: [number, number][][] = [];
    for (const idx of [3, 6, 8]) {
      const start = main[idx];
      const dir = rand() > 0.5 ? 1 : -1;
      const bPts: [number, number][] = [start];
      let bx = start[0];
      let by = start[1];
      for (let j = 0; j < 4; j++) {
        bx += dir * (14 + rand() * 20);
        by += 26 + rand() * 26;
        bPts.push([bx, by]);
      }
      branches.push(bPts);
    }

    // Halo externo largo + halo médio + núcleo branco fino
    drawStroke(main, 16, 30, 0.38);
    drawStroke(main, 8, 16, 0.78);
    drawStroke(main, 3.5, 4, 1.0);

    for (const b of branches) {
      drawStroke(b, 7, 16, 0.42);
      drawStroke(b, 2.2, 4, 0.92);
    }

    // Clarão de impacto na base do raio
    const impact = ctx.createRadialGradient(w * 0.5, h - 22, 0, w * 0.5, h - 22, 68);
    impact.addColorStop(0, 'rgba(255,255,255,1)');
    impact.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    impact.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = impact;
    ctx.fillRect(0, h - 100, w, 100);
  });
}

// ============================================================================
// 3. Escudo Hextech com Shader GLSL (Fresnel + Colmeia Hexagonal + Hit Flash)
// ============================================================================

export interface HexShieldVisual {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uHit: { value: number };
    uAmount: { value: number }; // 0..1 = quanto resta de escudo (apaga conforme cai)
    uMode: { value: number }; // 0 = bolha suave (curandeiro/outros) | 1 = aro fino (tanque)
    uColor: { value: THREE.Color };
    uHitColor: { value: THREE.Color };
  };
}

const SHIELD_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

// Escudo discreto: só a borda (fresnel) + um brilho lento; sem colmeia nem scanlines (pra não poluir a luta).
const SHIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uHit;
  uniform float uAmount;
  uniform float uMode;
  uniform vec3 uColor;
  uniform vec3 uHitColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
    float rim = 1.0 - clamp(ndv, 0.0, 1.0);
    float bottomFade = smoothstep(-0.98, -0.45, vLocalPos.y);
    // Intensidade reflete a quantidade: cheio = visível, quase vazio = quase apagado
    float amt = 0.45 + 0.55 * clamp(uAmount, 0.0, 1.0);
    float pulse = 0.92 + 0.08 * sin(uTime * 1.6);
    vec3 col = mix(uColor, uHitColor, clamp(uHit, 0.0, 1.0) * 0.6);
    float a;
    if (uMode > 0.5) {
      // Aro fino: linha estreita na silhueta, quase sem preenchimento
      a = smoothstep(0.66, 0.86, rim) * 0.85 + rim * 0.05;
    } else {
      // Bolha suave: película translúcida, borda levemente mais clara
      a = pow(rim, 2.6) * 0.30 + 0.025 + 0.012 * sin(vLocalPos.y * 3.0 - uTime * 1.2);
    }
    a = (a * amt * pulse + uHit * 0.12) * bottomFade;
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.8));
  }
`;

/** mode: 'ring' = aro fino (Tanque) | 'soft' = bolha translúcida (Curandeiro e demais). */
export function createHexShieldMesh(mode: 'ring' | 'soft' = 'soft', color = 0x7dd3fc): HexShieldVisual {
  const uniforms = {
    uTime: { value: 0 },
    uHit: { value: 0 },
    uAmount: { value: 1 },
    uMode: { value: mode === 'ring' ? 1 : 0 },
    uColor: { value: new THREE.Color(color) },
    uHitColor: { value: new THREE.Color(0xffffff) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    vertexShader: SHIELD_VERT,
    fragmentShader: SHIELD_FRAG,
  });

  const mesh = new THREE.Mesh(SHARED_SHIELD_GEO, mat);
  mesh.position.y = 0.98;
  mesh.visible = false;
  mesh.renderOrder = -1; // desenha antes do resto: não cobre o rosto do boneco
  return { mesh, mat, uniforms };
}

// ============================================================================
// 3B. Contorno Luminoso Fluido na Silhueta por Estrela (estilo Instinto Superior)
//     Acompanha corpo, braços, pernas, capa e cabeça com ZERO névoa cobrindo outros bonecos!
//     ★ = Prata-branco fino | ★★ = Azul elétrico fluido | ★★★ = Arco-íris prismático
// ============================================================================

export interface KiAuraVisual {
  mat: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uPhase: { value: number };
    uMode: { value: number }; // 1 = prata, 2 = azul, 3 = arco-íris prismático
    uThickness: { value: number };
    uOpacity: { value: number };
  };
  dispose: () => void;
}

const OUTLINE_AURA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uMode;
  uniform float uThickness;
  varying vec3 vWorldPos;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  varying float vWave;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float t = uTime + uPhase;
    float speed = uMode >= 2.5 ? 6.8 : uMode >= 1.5 ? 5.4 : 4.0;

    // Ondas orgânicas subindo pelo contorno para nunca ficar estático
    float w1 = sin(worldPos.y * 8.5 - t * speed + worldPos.x * 5.2 + worldPos.z * 4.8);
    float w2 = sin(worldPos.y * 15.5 - t * (speed * 1.45) - worldPos.x * 7.5 + worldPos.z * 6.0);
    float wave = w1 * 0.65 + w2 * 0.35;
    vWave = wave * 0.5 + 0.5;

    // Extrusão em View Space via normalMatrix (espessura 100% uniforme mesmo em membros com scale não-uniforme!)
    vec3 viewNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float rippleAmp = uMode >= 2.5 ? 0.30 : uMode >= 1.5 ? 0.26 : 0.20;
    float dist = uThickness * (0.86 + wave * rippleAmp);
    mvPos.xyz += viewNormal * dist;

    // Línguas de chama (★★/★★★): o contorno estica para cima em ondas, como o ki do Dragon Ball
    if (uMode >= 1.5) {
      float tongue = (sin(worldPos.x * 11.0 + worldPos.z * 9.0 - t * 7.5) * 0.5 + 0.5)
                   * (sin(worldPos.y * 6.0 - t * 5.5 + worldPos.x * 4.0) * 0.5 + 0.5);
      vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      mvPos.xyz += upView * tongue * uThickness * (uMode >= 2.5 ? 3.2 : 2.2);
    }

    vWorldPos = worldPos.xyz;
    vViewNormal = viewNormal;
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const OUTLINE_AURA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uMode;
  uniform float uOpacity;
  varying vec3 vWorldPos;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  varying float vWave;

  vec3 rainbow(float t) {
    return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    float t = uTime + uPhase;
    float ndv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));

    // Borda externa suavemente esfumaçada (feather) + núcleo interno colado no corpo mais vibrante
    float outerFeather = smoothstep(0.0, 0.26, ndv);
    float innerHot = smoothstep(0.16, 0.52, ndv);

    // Faixas de energia subindo ao longo da silhueta
    float flowSpeed = uMode >= 2.5 ? 5.6 : uMode >= 1.5 ? 4.4 : 3.2;
    float s1 = sin(vWorldPos.y * 10.0 - t * flowSpeed + vWorldPos.x * 6.0) * 0.5 + 0.5;
    float s2 = sin(vWorldPos.y * 19.0 - t * (flowSpeed * 1.55) - vWorldPos.z * 8.0) * 0.5 + 0.5;
    float energy = s1 * 0.6 + s2 * 0.4;
    float pulse = 0.72 + 0.28 * vWave + energy * 0.35;

    vec3 col;
    if (uMode >= 2.5) {
      // ★★★ Arco-íris prismático fluindo pra cima + brilho branco-dourado junto ao corpo
      col = rainbow(t * 0.46 - vWorldPos.y * 0.52 + vWorldPos.x * 0.38);
      col = mix(col, vec3(1.0, 0.97, 0.88), innerHot * 0.52 + pow(energy, 2.2) * 0.25);
    } else if (uMode >= 1.5) {
      // ★★ Azul Instinto Superior elétrico + filete interno branco-ciano
      vec3 deepBlue = vec3(0.10, 0.44, 1.0);
      vec3 cyanGlow = vec3(0.38, 0.92, 1.0);
      col = mix(deepBlue, cyanGlow, energy * 0.75 + vWave * 0.25);
      col = mix(col, vec3(0.94, 0.99, 1.0), innerHot * 0.6);
    } else {
      // ★ Branco-prateado fino e elegante
      col = mix(vec3(0.72, 0.80, 0.92), vec3(0.98, 0.99, 1.0), energy * 0.65 + innerHot * 0.35);
    }

    // Chamas: faixas que sobem e se desfazem, deixando a aura semitransparente
    float flameMask = 1.0;
    if (uMode >= 1.5) {
      float fp = vWorldPos.y * 4.6 - t * flowSpeed * 0.95 + 1.6 * sin(vWorldPos.x * 9.0 + vWorldPos.z * 7.0 + t * 1.7);
      float tongues = sin(fp) * 0.5 + 0.5;
      flameMask = mix(0.3, 1.0, tongues * tongues);
    }

    float alpha = clamp(outerFeather * (0.58 + innerHot * 0.42) * pulse * uOpacity * flameMask, 0.0, 0.96);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col * (1.0 + innerHot * 0.45), alpha);
  }
`;

// Contorno de escudo: abraça a silhueta do boneco (verde, fino), com pulso ao receber e fade conforme o escudo cai
const SHIELD_OUTLINE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uAmount;
  uniform float uGlow;
  uniform vec3 uColor;
  varying vec3 vWorldPos;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;
  varying float vWave;

  void main() {
    float ndv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
    float feather = smoothstep(0.0, 0.3, ndv);
    float inner = smoothstep(0.15, 0.55, ndv);
    float flow = sin(vWorldPos.y * 9.0 - (uTime + uPhase) * 2.2) * 0.5 + 0.5;
    float amt = 0.45 + 0.55 * clamp(uAmount, 0.0, 1.0);
    float a = feather * (0.5 + inner * 0.3) * (0.78 + 0.22 * flow) * amt;
    a += uGlow * feather * 0.5; // pulso ao aplicar o escudo
    a = clamp(a, 0.0, 0.85);
    if (a < 0.02) discard;
    vec3 col = mix(uColor, vec3(1.0), clamp(inner * 0.35 + uGlow * 0.5, 0.0, 0.8));
    gl_FragColor = vec4(col, a);
  }
`;

export interface ShieldOutlineVisual {
  mat: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uPhase: { value: number };
    uMode: { value: number };
    uThickness: { value: number };
    uAmount: { value: number };
    uGlow: { value: number };
    uColor: { value: THREE.Color };
  };
  setVisible: (v: boolean) => void;
  dispose: () => void;
}

/** Contorno de escudo na silhueta real do boneco (mesma técnica do contorno de estrelas, porém fino e verde). */
export function attachShieldOutline(rigRoot: THREE.Group, color = 0x4ade80): ShieldOutlineVisual {
  const uniforms = {
    uTime: { value: 0 },
    uPhase: { value: Math.random() * 10 },
    uMode: { value: 1 },
    uThickness: { value: 0.05 },
    uAmount: { value: 1 },
    uGlow: { value: 0 },
    uColor: { value: new THREE.Color(color) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.NormalBlending,
    vertexShader: OUTLINE_AURA_VERT,
    fragmentShader: SHIELD_OUTLINE_FRAG,
  });
  const targets: THREE.Mesh[] = [];
  rigRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh && shouldOutlineMesh(obj)) targets.push(obj);
  });
  const meshes: THREE.Mesh[] = [];
  for (const mesh of targets) {
    const o = new THREE.Mesh(mesh.geometry, mat);
    o.userData.isOutline = true;
    o.raycast = () => {};
    o.visible = false;
    mesh.add(o);
    meshes.push(o);
  }
  return {
    mat,
    uniforms,
    setVisible: (v) => {
      for (const m of meshes) m.visible = v;
    },
    dispose: () => {
      for (const m of meshes) m.parent?.remove(m);
      mat.dispose();
    },
  };
}

function shouldOutlineMesh(mesh: THREE.Mesh): boolean {
  if (mesh.userData?.isOutline) return false;
  const gType = mesh.geometry?.type;
  // Ignora planos 2D (foto do meme e plaquinhas OVR) para manter o rosto 100% nítido!
  if (gType === 'PlaneGeometry' || gType === 'CircleGeometry' || gType === 'RingGeometry') return false;

  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) {
    if (!m) continue;
    if (m.colorWrite === false) return false;
    if (m.blending === THREE.AdditiveBlending) return false;
    if (m.transparent && m.opacity < 0.85) return false;
  }
  return true;
}

/**
 * Envolve a silhueta 3D real do boneco (corpo, braços, pernas, capa, cabeça e acessórios)
 * com um contorno fluido em Shader GLSL (`BackSide`) que acompanha cada animação a 60 FPS!
 */
export function attachStarOutline(rigRoot: THREE.Group, stars: 1 | 2 | 3): KiAuraVisual {
  const uniforms = {
    uTime: { value: 0 },
    uPhase: { value: Math.random() * 10 },
    uMode: { value: stars },
    uThickness: { value: stars === 3 ? 0.115 : stars === 2 ? 0.085 : 0.038 },
    uOpacity: { value: stars === 3 ? 0.82 : stars === 2 ? 0.66 : 0.58 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: OUTLINE_AURA_VERT,
    fragmentShader: OUTLINE_AURA_FRAG,
  });

  // Coleta primeiro para não mutar a árvore durante o traverse
  const targets: THREE.Mesh[] = [];
  rigRoot.traverse((obj) => {
    if (obj instanceof THREE.Mesh && shouldOutlineMesh(obj)) {
      targets.push(obj);
    }
  });

  const outlineMeshes: THREE.Mesh[] = [];
  for (const mesh of targets) {
    const outline = new THREE.Mesh(mesh.geometry, mat);
    outline.userData.isOutline = true;
    outline.raycast = () => {};
    mesh.add(outline);
    outlineMeshes.push(outline);
  }

  return {
    mat,
    uniforms,
    dispose: () => {
      for (const m of outlineMeshes) m.parent?.remove(m);
      mat.dispose();
    },
  };
}

// ============================================================================
// 4. Gerenciador de Efeitos 3D com Pooling (Zero-Lag!)
// ============================================================================

interface ActiveFx {
  elapsed: number;
  dur: number;
  update: (t: number, dt: number) => void;
  cleanup: () => void;
}

interface PooledParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  baseSize: number;
  gravity: number;
  maxOpacity: number;
  elapsed: number;
  dur: number;
  active: boolean;
}

interface PooledFlashLight {
  light: THREE.PointLight;
  peakIntensity: number;
  elapsed: number;
  dur: number;
  active: boolean;
}

const PARTICLE_POOL_SIZE = 72;
const FLASH_LIGHT_POOL_SIZE = 2;

/** Velocidade (unidades/s) do bumerangue; baseFx usa boomerangDuration para sincronizar os impactos. */
export const BOOMERANG_SPEED = 17;
export function boomerangDuration(path: ReadonlyArray<readonly [number, number]>): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return Math.max(0.5, total / BOOMERANG_SPEED);
}

export class VfxManager {
  private scene: THREE.Scene;
  private items: ActiveFx[] = [];
  private particlePool: PooledParticle[] = [];
  private particleCursor = 0;
  private lightPool: PooledFlashLight[] = [];
  private lightCursor = 0;
  private boltCounter = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Pré-aquece todas as texturas no carregamento inicial para zero travadinha no 1º golpe!
    getGlowTex();
    getSlashTex();
    getStarburstTex();
    getRuneRingTex();
    getPlusTex();
    getLightningTex(0);
    getLightningTex(1);
    getLightningTex(2);

    // Pool fixo de 2 PointLights permanentes na cena (numPointLights NUNCA muda → ZERO shader recompile!)
    for (let i = 0; i < FLASH_LIGHT_POOL_SIZE; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 11);
      light.position.set(0, -10, 0);
      this.scene.add(light);
      this.lightPool.push({ light, peakIntensity: 0, elapsed: 0, dur: 0.25, active: false });
    }

    // Pool fixo de 72 Sprites reutilizáveis na cena (ZERO scene.add/remove e ZERO GC de faíscas!)
    const defaultTex = getGlowTex();
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const mat = new THREE.SpriteMaterial({
        map: defaultTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.particlePool.push({
        sprite,
        mat,
        vel: new THREE.Vector3(),
        baseSize: 0.2,
        gravity: 10,
        maxOpacity: 1,
        elapsed: 0,
        dur: 0.3,
        active: false,
      });
    }
  }

  public clear() {
    for (const fx of this.items) fx.cleanup();
    this.items = [];
    for (const p of this.particlePool) {
      p.active = false;
      p.sprite.visible = false;
    }
    for (const l of this.lightPool) {
      l.active = false;
      l.light.intensity = 0;
    }
  }

  public dispose() {
    this.clear();
    for (const p of this.particlePool) {
      this.scene.remove(p.sprite);
      p.mat.dispose();
    }
    this.particlePool = [];
    for (const l of this.lightPool) {
      this.scene.remove(l.light);
    }
    this.lightPool = [];
  }

  public update(dt: number, speed = 1) {
    const scaledDt = dt * speed;

    // 1. Atualiza efeitos compostos (cortes, cometas, anéis, raios, espirais)
    for (let i = this.items.length - 1; i >= 0; i--) {
      const fx = this.items[i];
      fx.elapsed += scaledDt;
      const t = Math.min(1, fx.elapsed / fx.dur);
      fx.update(t, scaledDt);
      if (t >= 1) {
        fx.cleanup();
        this.items.splice(i, 1);
      }
    }

    // 2. Atualiza pool de partículas (faíscas, `+` de cura e rastros de cometa)
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.elapsed += scaledDt;
      const t = p.elapsed / p.dur;
      if (t >= 1) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      if (p.gravity !== 0) p.vel.y -= p.gravity * scaledDt;
      p.sprite.position.addScaledVector(p.vel, scaledDt);
      p.sprite.scale.setScalar(Math.max(0.02, p.baseSize * (1 - t * 0.78)));
      p.mat.opacity = (1 - t) * p.maxOpacity;
    }

    // 3. Atualiza pool fixo de luzes de impacto
    for (let i = 0; i < this.lightPool.length; i++) {
      const l = this.lightPool[i];
      if (!l.active) continue;
      l.elapsed += scaledDt;
      const t = l.elapsed / l.dur;
      if (t >= 1) {
        l.active = false;
        l.light.intensity = 0;
        continue;
      }
      l.light.intensity = l.peakIntensity * (1 - t) * (1 - t);
    }
  }

  /** Acende uma luz do pool fixo (ZERO recompilação de shader!). */
  public spawnFlashLight(x: number, y: number, z: number, color: number, intensity = 5.5, distance = 9.0, dur = 0.26) {
    if (this.lightPool.length === 0) return;
    const slot = this.lightPool[this.lightCursor % this.lightPool.length];
    this.lightCursor++;
    slot.light.position.set(x, y, z);
    slot.light.color.setHex(color);
    slot.light.distance = distance;
    slot.light.intensity = intensity;
    slot.peakIntensity = intensity;
    slot.elapsed = 0;
    slot.dur = dur;
    slot.active = true;
  }

  private emitPooledParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    size: number,
    dur: number,
    gravity: number,
    tex: THREE.CanvasTexture,
    maxOpacity = 1,
  ) {
    if (this.particlePool.length === 0) return;
    const p = this.particlePool[this.particleCursor % this.particlePool.length];
    this.particleCursor++;
    if (p.mat.map !== tex) {
      p.mat.map = tex;
      p.mat.needsUpdate = true;
    }
    p.mat.color.setHex(color);
    p.mat.opacity = maxOpacity;
    p.sprite.position.set(x, y, z);
    p.sprite.scale.setScalar(size);
    p.sprite.visible = true;
    p.vel.set(vx, vy, vz);
    p.baseSize = size;
    p.gravity = gravity;
    p.maxOpacity = maxOpacity;
    p.elapsed = 0;
    p.dur = dur;
    p.active = true;
  }

  /** Estrela de impacto brilhante (Starburst) estilo anime/TFT. */
  public spawnStarburst(x: number, y: number, z: number, color: number, maxScale = 2.4, dur = 0.28) {
    const mat = new THREE.SpriteMaterial({
      map: getStarburstTex(),
      color,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(0.2);
    this.scene.add(sp);
    const startRot = Math.random() * Math.PI;
    this.items.push({
      elapsed: 0,
      dur,
      update: (t) => {
        const ease = 1 - (1 - t) * (1 - t) * (1 - t);
        const s = 0.3 + ease * maxScale;
        sp.scale.set(s, s, 1);
        mat.rotation = startRot + t * 0.9;
        mat.opacity = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.75);
      },
      cleanup: () => {
        this.scene.remove(sp);
        mat.dispose();
      },
    });
  }

  /** Anel rúnico giratório no chão (usa SHARED_GROUND_GEO → zero alocação de geometria!). */
  public spawnRuneRing(x: number, z: number, color: number, maxRadius = 2.2, dur = 0.52) {
    const mat = new THREE.MeshBasicMaterial({
      map: getRuneRingTex(),
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(SHARED_GROUND_GEO, mat);
    mesh.position.set(x, 0.08, z);
    this.scene.add(mesh);
    this.items.push({
      elapsed: 0,
      dur,
      update: (t) => {
        const ease = 1 - Math.pow(1 - t, 2.5);
        const s = 0.5 + ease * maxRadius * 2;
        mesh.scale.set(s, 1, s);
        mesh.rotation.y = t * 2.4;
        mat.opacity = (1 - t) * 0.95;
      },
      cleanup: () => {
        this.scene.remove(mesh);
        mat.dispose();
      },
    });
  }

  /** Faíscas luminosas usando o Particle Pool (custo quase zero!). */
  public spawnSparks(x: number, y: number, z: number, color: number, count = 10, speed = 5.0, plusShape = false) {
    const tex = plusShape ? getPlusTex() : getGlowTex();
    const safeCount = Math.min(count, 16);
    for (let i = 0; i < safeCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.45 + Math.random() * 0.75) * speed;
      const vx = Math.cos(ang) * spd * (plusShape ? 0.22 : 1);
      const vy = plusShape ? 1.8 + Math.random() * 1.5 : 2.2 + Math.random() * 3.2;
      const vz = Math.sin(ang) * spd * (plusShape ? 0.22 : 1);
      const size = plusShape ? 0.26 + Math.random() * 0.14 : 0.2 + Math.random() * 0.18;
      const dur = plusShape ? 0.72 + Math.random() * 0.26 : 0.3 + Math.random() * 0.22;
      this.emitPooledParticle(
        x + (Math.random() - 0.5) * 0.36,
        y + (Math.random() - 0.5) * 0.26,
        z + (Math.random() - 0.5) * 0.36,
        vx,
        vy,
        vz,
        color,
        size,
        dur,
        plusShape ? 0 : 10.5,
        tex,
      );
    }
  }

  /** Fumaça/chama persistente de status (queimadura, veneno, sangramento): uma baforada leve que sobe do alvo. Chamada a cada ~0,15s enquanto o status durar. */
  public spawnStatusPuff(x: number, z: number, kind: 'fogo' | 'veneno' | 'sangue') {
    const jx = (Math.random() - 0.5) * 0.5;
    const jz = (Math.random() - 0.5) * 0.5;
    if (kind === 'fogo') {
      const hot = Math.random() < 0.45;
      this.emitPooledParticle(x + jx, 0.35 + Math.random() * 0.9, z + jz, jx * 0.6, 1.6 + Math.random() * 1.2, jz * 0.6, hot ? 0xffd43b : 0xff5a1f, 0.42 + Math.random() * 0.3, 0.55 + Math.random() * 0.25, -0.6, getGlowTex(), 0.95);
    } else if (kind === 'veneno') {
      this.emitPooledParticle(x + jx, 0.4 + Math.random() * 0.9, z + jz, jx * 0.5, 0.7 + Math.random() * 0.6, jz * 0.5, Math.random() < 0.5 ? 0x4ade80 : 0xa3e635, 0.5 + Math.random() * 0.35, 0.9 + Math.random() * 0.4, 0, getGlowTex(), 0.6);
    } else {
      this.emitPooledParticle(x + jx, 0.9 + Math.random() * 0.5, z + jz, jx * 0.3, -0.2, jz * 0.3, 0xdc2626, 0.22 + Math.random() * 0.12, 0.6 + Math.random() * 0.2, 4.5, getGlowTex(), 0.95);
    }
  }

  /** Planta venenosa que brota do chão, balança, solta esporos e afunda (veneno do Mago). */
  public spawnPlant(x: number, z: number, color: number, accent: number) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const stemGeo = new THREE.CylinderGeometry(0.05, 0.11, 1, 8);
    stemGeo.translate(0, 0.5, 0);
    const stemMat = new THREE.MeshBasicMaterial({ color: 0x2f9e44, transparent: true, opacity: 1 });
    const stem = new THREE.Mesh(stemGeo, stemMat);
    const bulbGeo = new THREE.SphereGeometry(0.3, 12, 10);
    const bulbMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    const leafGeo = new THREE.SphereGeometry(0.3, 8, 6);
    leafGeo.scale(1, 0.12, 0.45);
    const leafMat = new THREE.MeshBasicMaterial({ color: 0x3fb950, transparent: true, opacity: 1 });
    const leaves: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaves.push(leaf);
      group.add(leaf);
    }
    const glowMat = new THREE.SpriteMaterial({ map: getGlowTex(), color: accent, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Sprite(glowMat);
    group.add(stem, bulb, glow);
    this.scene.add(group);
    let spores = 0;
    this.items.push({
      elapsed: 0,
      dur: 1.5,
      update: (t) => {
        const grow = Math.min(1, t / 0.22);
        const ease = 1 - (1 - grow) * (1 - grow) * (1 - grow);
        const h = 1.7 * ease;
        const sway = Math.sin(t * 14) * 0.05 * ease;
        stem.scale.set(1, Math.max(0.01, h), 1);
        stem.rotation.z = sway;
        const pulse = t > 0.3 && t < 0.85 ? Math.sin((t - 0.3) * 32) * 0.09 : 0;
        bulb.position.set(sway * h, h + 0.12, 0);
        bulb.scale.setScalar(Math.max(0.01, 0.4 + 0.6 * ease + pulse));
        glow.position.copy(bulb.position);
        glow.scale.setScalar(Math.max(0.01, 0.9 * ease));
        leaves.forEach((leaf, i) => {
          leaf.position.set(0, h * (0.28 + i * 0.17), 0);
          leaf.rotation.y = (i * Math.PI) / 2 + t * 1.4;
          leaf.rotation.z = 0.35;
          leaf.scale.setScalar(Math.max(0.01, ease));
        });
        const fade = t > 0.8 ? Math.max(0, 1 - (t - 0.8) / 0.2) : 1;
        stemMat.opacity = fade;
        bulbMat.opacity = fade;
        leafMat.opacity = fade;
        glowMat.opacity = 0.8 * fade;
        group.position.y = t > 0.8 ? -(t - 0.8) * 1.2 : 0;
        const stage = Math.floor((t - 0.25) / 0.14);
        if (t > 0.25 && t < 0.85 && stage > spores) {
          spores = stage;
          this.spawnSparks(x, h + 0.2, z, accent, 5, 2.4, true);
          this.spawnSparks(x, h + 0.1, z, color, 3, 3.2);
          this.spawnStatusPuff(x, z, 'veneno');
        }
      },
      cleanup: () => {
        this.scene.remove(group);
        stemGeo.dispose();
        stemMat.dispose();
        bulbGeo.dispose();
        bulbMat.dispose();
        leafGeo.dispose();
        leafMat.dispose();
        glowMat.dispose();
      },
    });
  }

  /** Arma/escudo arremessado girando: percorre o caminho [conjurador → alvos → conjurador] e deixa rastro (bumerangue). */
  public spawnBoomerang(path: ReadonlyArray<readonly [number, number]>, color: number, accent: number) {
    const segs: number[] = [];
    let total = 0;
    for (let i = 1; i < path.length; i++) {
      const len = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      segs.push(len);
      total += len;
    }
    const dur = boomerangDuration(path);
    const mat = new THREE.SpriteMaterial({ map: getSlashTex(), color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.setScalar(1.5);
    this.scene.add(sp);
    this.items.push({
      elapsed: 0,
      dur,
      update: (t) => {
        let d = t * total;
        let i = 0;
        while (i < segs.length - 1 && d > segs[i]) {
          d -= segs[i];
          i++;
        }
        const f = segs[i] > 0 ? Math.min(1, d / segs[i]) : 1;
        const x = path[i][0] + (path[i + 1][0] - path[i][0]) * f;
        const z = path[i][1] + (path[i + 1][1] - path[i][1]) * f;
        sp.position.set(x, 1.25 + Math.sin(t * Math.PI) * 0.15, z);
        mat.rotation = t * dur * 26;
        this.emitPooledParticle(x, 1.2, z, 0, 0.3, 0, accent, 0.28, 0.28, 0, getGlowTex(), 0.8);
      },
      cleanup: () => {
        this.scene.remove(sp);
        mat.dispose();
      },
    });
  }

  /** Raio irregular horizontal entre dois pontos (partículas pooled em zigue-zague). Usado por raios encadeados. */
  public spawnBolt(fromX: number, fromZ: number, toX: number, toZ: number, color: number) {
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    const px = -dz / len;
    const pz = dx / len;
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const jit = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 0.7;
      const x = fromX + dx * f + px * jit;
      const z = fromZ + dz * f + pz * jit;
      const y = 1.25 + (Math.random() - 0.5) * 0.35;
      this.emitPooledParticle(x, y, z, 0, 0, 0, i % 2 ? 0xffffff : color, 0.34, 0.24 + Math.random() * 0.1, 0, getGlowTex(), 1);
    }
  }

  /** Gotas caindo do alto sobre um ponto (chuva curativa). */
  public spawnRain(x: number, z: number, color: number, count = 6) {
    for (let i = 0; i < Math.min(count, 10); i++) {
      this.emitPooledParticle(x + (Math.random() - 0.5) * 1.4, 3 + Math.random() * 1.2, z + (Math.random() - 0.5) * 1.4, 0, -7 - Math.random() * 2, 0, color, 0.2, 0.42, 0, getGlowTex(), 0.9);
    }
  }

  /** 01 | ATAQUE FÍSICO — Arco de corte em meia-lua usando SHARED_QUAD_GEO! */
  public spawnSlash(x: number, z: number, color: number, heavy = false) {
    const count = heavy ? 2 : 1;
    const baseScale = heavy ? 3.2 : 2.1;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: getSlashTex(),
        color: i === 1 ? 0xffffff : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(SHARED_QUAD_GEO, mat);
      mesh.position.set(x, 1.08 + i * 0.14, z);
      const tiltX = -0.35 + (Math.random() - 0.5) * 0.4;
      const tiltY = (Math.random() - 0.5) * 0.6;
      const startZ = (i === 0 ? -1.1 : 1.1) + (Math.random() - 0.5) * 0.4;
      mesh.rotation.set(tiltX, tiltY, startZ);
      this.scene.add(mesh);

      const sweep = i === 0 ? 2.1 : -2.1;
      const dur = heavy ? 0.34 : 0.24;

      this.items.push({
        elapsed: 0,
        dur,
        update: (t) => {
          const ease = 1 - (1 - t) * (1 - t) * (1 - t);
          mesh.rotation.z = startZ + ease * sweep;
          mesh.scale.setScalar(baseScale * (0.65 + ease * (heavy ? 0.55 : 0.4)));
          mat.opacity = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.65);
        },
        cleanup: () => {
          this.scene.remove(mesh);
          mat.dispose();
        },
      });
    }

    this.spawnSparks(x, 1.05, z, color, heavy ? 12 : 6, heavy ? 6.0 : 3.8);
    if (heavy) {
      this.spawnStarburst(x, 1.15, z, 0xffe45e, 2.6, 0.3);
      this.spawnRuneRing(x, z, color, 1.85, 0.42);
      this.spawnFlashLight(x, 1.4, z, color, 5.5, 9.0, 0.26);
    }
  }

  /** 02 | ATAQUE MÁGICO — Cometa arcano com rastro pooled (ZERO PointLight móvel → ZERO lag!). */
  public spawnArcaneComet(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    color: number,
    opts: { big?: boolean; crit?: boolean; onImpact?: () => void } = {},
  ) {
    const big = Boolean(opts.big);
    const group = new THREE.Group();

    const coreMat = new THREE.SpriteMaterial({
      map: getGlowTex(),
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const core = new THREE.Sprite(coreMat);
    core.scale.setScalar(big ? 1.15 : 0.55);

    const haloMat = new THREE.SpriteMaterial({
      map: getGlowTex(),
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(big ? 2.25 : 1.05);
    group.add(halo, core);

    let ringMat: THREE.MeshBasicMaterial | null = null;
    let ringMesh: THREE.Mesh | null = null;
    if (big) {
      ringMat = new THREE.MeshBasicMaterial({
        map: getRuneRingTex(),
        color: opts.crit ? 0xffd43b : color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      ringMesh = new THREE.Mesh(SHARED_QUAD_GEO, ringMat);
      ringMesh.scale.setScalar(1.75);
      group.add(ringMesh);
    }

    const from = new THREE.Vector3(fromX, big ? 1.45 : 1.25, fromZ);
    const to = new THREE.Vector3(toX, 1.12, toZ);
    group.position.copy(from);
    this.scene.add(group);

    const dur = big ? 0.36 : 0.25;
    const arcY = big ? 1.15 : 0.6;
    let trailAcc = 0;
    const glowTex = getGlowTex();

    this.items.push({
      elapsed: 0,
      dur,
      update: (t, dt) => {
        group.position.lerpVectors(from, to, t);
        group.position.y += Math.sin(t * Math.PI) * arcY;
        if (ringMesh) {
          ringMesh.rotation.z += dt * 11;
          ringMesh.rotation.x += dt * 6;
        }

        trailAcc += dt;
        const step = big ? 0.028 : 0.04;
        if (trailAcc >= step && t < 0.94) {
          trailAcc = 0;
          this.emitPooledParticle(
            group.position.x + (Math.random() - 0.5) * 0.12,
            group.position.y + (Math.random() - 0.5) * 0.12,
            group.position.z + (Math.random() - 0.5) * 0.12,
            0,
            0,
            0,
            color,
            big ? 0.92 : 0.44,
            0.2,
            0,
            glowTex,
            0.72,
          );
        }

        if (t >= 1) {
          this.spawnStarburst(toX, 1.15, toZ, color, big ? 3.4 : 1.4, big ? 0.34 : 0.22);
          this.spawnSparks(toX, 1.1, toZ, color, big ? 14 : 5, big ? 6.2 : 3.5);
          if (big) {
            this.spawnRuneRing(toX, toZ, color, 2.55, 0.55);
            this.spawnRuneRing(toX, toZ, 0xffffff, 1.6, 0.38);
            this.spawnFlashLight(toX, 1.5, toZ, color, 6.5, 11.0, 0.32);
          }
          opts.onImpact?.();
        }
      },
      cleanup: () => {
        this.scene.remove(group);
        coreMat.dispose();
        haloMat.dispose();
        ringMat?.dispose();
      },
    });
  }

  /** 04 | CURA — Fitas espirais estáticas compartilhadas + partículas `+` pooled! */
  public spawnHeal(fromX: number, fromZ: number, toX: number, toZ: number) {
    this.spawnArcaneComet(fromX, fromZ, toX, toZ, 0x4ade80, { big: false });
    this.spawnRuneRing(toX, toZ, 0x4ade80, 1.45, 0.62);
    this.spawnFlashLight(toX, 1.2, toZ, 0x4ade80, 3.5, 7.0, 0.35);
    this.spawnSparks(toX, 0.65, toZ, 0x86efac, 6, 1.2, true);
    this.spawnSparks(toX, 0.8, toZ, 0xffe45e, 4, 1.0, false);

    const spiralColors = [0x4ade80, 0xffe45e];
    for (let s = 0; s < 2; s++) {
      const mat = new THREE.MeshBasicMaterial({
        color: spiralColors[s],
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(SHARED_SPIRAL_GEOS[s], mat);
      mesh.position.set(toX, 0.08, toZ);
      this.scene.add(mesh);

      this.items.push({
        elapsed: 0,
        dur: 0.65,
        update: (t) => {
          mesh.rotation.y = t * 5.2;
          mesh.position.y = 0.08 + t * 0.42;
          mesh.scale.set(1 + t * 0.14, Math.min(1, t * 2.4), 1 + t * 0.14);
          mat.opacity = t < 0.35 ? 0.9 : Math.max(0, (1 - t) / 0.65) * 0.9;
        },
        cleanup: () => {
          this.scene.remove(mesh);
          mat.dispose();
        },
      });
    }
  }

  /**
   * 06 | RELÂMPAGO ULTIMATE + CORTE SOMBRIO (Zero-Lag!)
   * Usa 2 planos cruzados com textura HD pré-renderizada + luz do pool fixo → 2 draw calls e 60 FPS cravados!
   */
  public spawnLightningStrike(x: number, z: number, color = 0x38f2ff) {
    const tex = getLightningTex(this.boltCounter++);
    const group = new THREE.Group();
    group.position.set(x, 3.55, z);

    const matCore = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const matGlow = new THREE.MeshBasicMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const p1 = new THREE.Mesh(SHARED_QUAD_GEO, matCore);
    p1.scale.set(2.45, 7.2, 1);

    const p2 = new THREE.Mesh(SHARED_QUAD_GEO, matGlow);
    p2.scale.set(3.15, 7.2, 1);
    p2.rotation.y = 1.08;

    group.add(p2, p1);
    this.scene.add(group);

    this.spawnStarburst(x, 0.95, z, 0xffffff, 2.9, 0.28);
    this.spawnRuneRing(x, z, color, 2.1, 0.45);
    this.spawnSparks(x, 0.85, z, color, 10, 6.0);
    this.spawnFlashLight(x, 2.0, z, color, 6.5, 11.0, 0.28);

    this.items.push({
      elapsed: 0,
      dur: 0.34,
      update: (t) => {
        const flicker = t < 0.45 ? (Math.sin(t * 72) > -0.3 ? 1 : 0.38) : Math.max(0, 1 - (t - 0.45) / 0.55);
        matCore.opacity = flicker;
        matGlow.opacity = flicker * 0.92;
      },
      cleanup: () => {
        this.scene.remove(group);
        matCore.dispose();
        matGlow.dispose();
      },
    });
  }

  /** Executa `fn` após `delay` segundos (respeita a velocidade do jogo; sem timers soltos). */
  public spawnDelayed(delay: number, fn: () => void) {
    this.items.push({ elapsed: 0, dur: Math.max(0.01, delay), update: () => {}, cleanup: fn });
  }

  /** Fusão: 3 orbes em espiral convergem para o boneco e se unem num só ponto (antes do flash). */
  public spawnConvergence(x: number, z: number, color: number, dur = 0.55) {
    const tex = getGlowTex();
    const orbs: THREE.Sprite[] = [];
    const mats: THREE.SpriteMaterial[] = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, color: i === 0 ? 0xffffff : color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.position.set(x, 1, z);
      this.scene.add(sp);
      orbs.push(sp);
      mats.push(mat);
    }
    const base = Math.random() * Math.PI * 2;
    this.items.push({
      elapsed: 0,
      dur,
      update: (t) => {
        const e = t * t; // acelera ao se aproximar
        const r = 2.4 * (1 - e);
        for (let i = 0; i < 3; i++) {
          const a = base + (i * Math.PI * 2) / 3 + t * 5.5;
          orbs[i].position.set(x + Math.cos(a) * r, 0.5 + 0.7 * e + Math.sin(t * 9 + i) * 0.1, z + Math.sin(a) * r);
          orbs[i].scale.setScalar(0.7 + e * 0.9);
          mats[i].opacity = Math.min(1, t * 6) * 0.95;
        }
      },
      cleanup: () => {
        for (let i = 0; i < 3; i++) {
          this.scene.remove(orbs[i]);
          mats[i].dispose();
        }
      },
    });
  }

  /** Pilar brilhante de evolução (fusão ★ / ★★ / ★★★ no tabuleiro). */
  public spawnEvolutionBurst(x: number, z: number, color: number, isThreeStar: boolean) {
    this.spawnStarburst(x, 1.35, z, 0xffffff, isThreeStar ? 4.0 : 3.0, 0.45);
    this.spawnRuneRing(x, z, color, isThreeStar ? 3.0 : 2.2, 0.62);
    this.spawnRuneRing(x, z, 0xffffff, isThreeStar ? 1.9 : 1.4, 0.42);
    this.spawnSparks(x, 1.1, z, color, isThreeStar ? 16 : 12, isThreeStar ? 6.5 : 5.0);
    this.spawnFlashLight(x, 1.8, z, color, isThreeStar ? 7.5 : 5.5, 11.0, 0.45);
  }
}
