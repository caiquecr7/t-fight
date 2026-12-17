// Skills do Assassino: lâminas, sombras e clones. Base: pequenas. Super: gigantes. Só visual.

import * as THREE from 'three';
import { clamp01, fase, rnd, sai, suave, texVento, type Ponto } from './heroFx';
import { estouro, naArena, selo, voar, type MagoCtx } from './heroMago';

type Ctx = MagoCtx;
type Skill = (c: Ctx) => void;
type Mat = THREE.MeshBasicMaterial;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Material chapado; `frente` desenha por cima dos bonecos (cortes e marcas não somem dentro do corpo). */
export const tinta = (cor: number, opacidade = 1, frente = false) =>
  new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: opacidade, side: THREE.DoubleSide, depthWrite: false, depthTest: !frente });
export const metal = (cor: number, brilho?: number) => {
  const m = new THREE.MeshStandardMaterial({ color: cor, emissive: brilho ?? cor, metalness: 0.15, roughness: 0.35, flatShading: true, transparent: true });
  m.emissiveIntensity = brilho === undefined ? 0.35 : 1;
  return m;
};

/** Borda luminosa: faz silhuetas escuras aparecerem sobre o chão escurecido. */
export function contorno(g: THREE.Object3D, cor: number, esp = 1.12) {
  const malhas: THREE.Mesh[] = [];
  g.traverse((o) => o instanceof THREE.Mesh && malhas.push(o));
  for (const m of malhas) {
    (m.material as Mat).depthWrite = true; // sem isso a borda pinta por cima da figura
    const b = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: cor, side: THREE.BackSide, transparent: true, depthWrite: false }));
    b.scale.setScalar(esp);
    b.renderOrder = 1;
    m.add(b);
  }
}

/** Some com um grupo inteiro (inclusive os contornos). */
export const apagar = (g: THREE.Object3D, op: number) => g.traverse((o) => o instanceof THREE.Mesh && ((o.material as Mat).opacity = op));

/** Extrusão fina de um contorno 2D (lâminas, shurikens, foices). */
export function chapa(pts: ReadonlyArray<readonly [number, number]>, esp = 0.05) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: esp, bevelEnabled: false }).translate(0, 0, -esp / 2);
}

/** Faca em pé (ponta para +Y), com guarda e cabo. */
function faca(tam: number, cor = 0xe8ecf5) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(chapa([[0, 1], [0.16, 0.55], [0.1, 0], [-0.1, 0], [-0.13, 0.6]]), metal(cor, 0x8b6cc4)));
  const guarda = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.11), metal(0x7c3aed));
  const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 6), metal(0x1b1424));
  cabo.position.y = -0.2;
  g.add(guarda, cabo);
  g.scale.setScalar(tam);
  return g;
}

/** Meia-lua de corte: fina nas pontas, grossa no meio. */
export function meiaLua(r: number, larg: number) {
  const pts: [number, number][] = [];
  const N = 20;
  for (let i = 0; i <= N; i++) {
    const a = -1.35 + (i / N) * 2.7;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = N - 1; i > 0; i--) {
    const u = i / N;
    const a = -1.35 + u * 2.7;
    const rr = r - larg * Math.sin(u * Math.PI);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  return new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
}

/** Corte que varre de um lado ao outro, com borda branca. */
export function corte(c: Ctx, p: Ponto, o: { ang: number; r: number; cor: number; delay: number; alt?: number; dur?: number }) {
  const dur = o.dur ?? 0.36;
  c.h.criar(dur, o.delay, (root) => {
    const g = new THREE.Group();
    g.position.set(p[0], o.alt ?? 1.0, p[1] + 0.45);
    g.rotation.x = -0.55;
    const eixo = new THREE.Group();
    const fora = new THREE.Mesh(meiaLua(o.r, o.r * 0.55), tinta(o.cor, 1, true));
    const dentro = new THREE.Mesh(meiaLua(o.r * 0.97, o.r * 0.22), tinta(0xffffff, 1, true));
    eixo.add(fora, dentro);
    g.add(eixo);
    root.add(g);
    return (t) => {
      const u = sai(fase(t, 0, dur * 0.5));
      eixo.rotation.z = o.ang + 1.6 - u * 2.4;
      eixo.scale.setScalar(0.6 + u * 0.55);
      fora.material.opacity = dentro.material.opacity = 1 - fase(t, dur * 0.45, dur * 0.55);
    };
  });
}

/** Ninja de sombra (capuz, olhos, duas lâminas). Usado por clones e invocações. */
function ninja(cor = 0x1c1230, olhos = 0xff2d55) {
  const g = new THREE.Group();
  const escuro = tinta(cor, 0.93);
  const borda = tinta(0x7c3aed, 0.55);
  const peca = (geo: THREE.BufferGeometry, x: number, y: number, z = 0, mat = escuro) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  peca(new THREE.ConeGeometry(0.34, 0.75, 7), 0, 0.72);
  peca(new THREE.ConeGeometry(0.42, 0.9, 7), 0, 0.72, 0, borda);
  peca(new THREE.SphereGeometry(0.24, 10, 8), 0, 1.3);
  peca(new THREE.ConeGeometry(0.25, 0.34, 8), 0, 1.54);
  for (const x of [-0.09, 0.09]) peca(new THREE.SphereGeometry(0.04, 6, 6), x, 1.32, 0.22, tinta(olhos));
  for (const x of [-0.12, 0.12]) peca(new THREE.CylinderGeometry(0.07, 0.05, 0.5, 6), x, 0.25);
  const bracos = [-1, 1].map((l) => {
    const b = new THREE.Group();
    b.position.set(l * 0.27, 1.05, 0);
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.45, 6), escuro);
    br.position.y = -0.2;
    const f = faca(0.5);
    f.position.set(0, -0.45, 0.08);
    f.rotation.x = 1.7;
    b.add(br, f);
    g.add(b);
    return b;
  });
  contorno(g.children[0], 0xa855f7, 1.1);
  contorno(g.children[2], 0xa855f7, 1.15);
  return { g, bracos };
}

/** Clone que surge numa fumaça, investe no alvo golpeando e se desfaz. */
function clone(c: Ctx, de: Ponto, ate: Ponto, delay: number, tam: number, forca = 0) {
  estouro(c, de, { cor: 0x6d28d9, cor2: 0x1c1230, r: 0.45, n: 5, delay, fumaca: 0x2a1b45 });
  c.h.criar(0.8, delay, (root) => {
    const n = ninja();
    n.g.scale.setScalar(tam);
    root.add(n.g);
    const dx = ate[0] - de[0];
    const dz = ate[1] - de[1];
    n.g.rotation.y = Math.atan2(dx, dz);
    return (t) => {
      const vai = fase(t, 0.2, 0.22) ** 2;
      const passa = fase(t, 0.42, 0.25);
      n.g.position.set(de[0] + dx * (vai + passa * 0.25), Math.sin(vai * Math.PI) * 0.8, de[1] + dz * (vai + passa * 0.25) + 0.4);
      n.g.rotation.x = 0.55 * fase(t, 0.15, 0.1) * (1 - passa);
      n.bracos.forEach((b, i) => (b.rotation.x = -2.6 * fase(t, 0.1 + i * 0.05, 0.15) + 3.6 * fase(t, 0.36 + i * 0.05, 0.1)));
      n.g.visible = t < 0.72;
    };
  });
  corte(c, ate, { ang: rnd(2.5), r: 0.75 * tam, cor: 0xc084fc, delay: delay + 0.4 });
  estouro(c, ate, { cor: 0xff2d55, cor2: 0xffffff, r: 0.55 * tam, n: 6, delay: delay + 0.42, forca });
}

let manchaTex: THREE.CanvasTexture | null = null;
/** Mancha redonda que some nas bordas (nunca mostra contorno no chão). */
function texMancha() {
  if (manchaTex) return manchaTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  manchaTex = new THREE.CanvasTexture(cv);
  return manchaTex;
}

/** Escurece o chão em volta por um instante antes de um golpe gigante. */
export function noite(c: Ctx, dur: number) {
  c.h.criar(dur, 0, (root) => {
    const m = new THREE.Mesh(c.h.plano, tinta(0x05020d, 0));
    m.material.map = texMancha();
    m.scale.set(17, 1, 12);
    m.position.set(c.ate[0] * 0.5, 0.05, c.ate[1] * 0.5);
    root.add(m);
    return (t) => (m.material.opacity = 0.55 * fase(t, 0, 0.25) * (1 - fase(t, dur - 0.4, 0.4)));
  });
}

/** Veneno/bolhas pingando num ponto. */
const gosma = (c: Ctx, p: Ponto, delay: number, r: number, qtd = 1) =>
  estouro(c, p, { cor: 0x84cc16, cor2: 0x3f6212, r, n: 9 * qtd, delay, fumaca: 0x4d7c0f });

const alvo2 = (c: Ctx) => c.pts[1] ?? c.ate;

// ---------------------------------------------------------------------------------------------
// Skills base
// ---------------------------------------------------------------------------------------------

export const ASSASSINO_BASE: Record<string, Skill> = {
  // Execução Sombria: uma guilhotina de sombra despenca no alvo
  'hb-ass-execucao': (c) => {
    const { escala } = c.h.lotacao('guilhotina');
    const [x, z] = c.ate;
    selo(c, c.ate, 0.8 * escala, 0xff2d55, 0.7);
    c.h.criar(1.0, 0.05, (root) => {
      const lam = new THREE.Mesh(chapa([[-0.75, 0.9], [0.75, 0.9], [0.75, 0.45], [-0.75, -0.25]], 0.12), metal(0x9aa4bd, 0x2b0a3d));
      const fio = new THREE.Mesh(chapa([[0.75, 0.55], [-0.75, -0.15], [-0.75, -0.25], [0.75, 0.45]], 0.14), tinta(0xff2d55));
      const g = new THREE.Group();
      g.add(lam, fio);
      g.scale.setScalar(1.6 * escala);
      root.add(g);
      return (t) => {
        const cai = fase(t, 0.3, 0.14) ** 2;
        g.position.set(x, 3.2 - 2.3 * cai + Math.sin(t * 40) * 0.03 * (1 - cai), z + 1.0);
        lam.material.opacity = fio.material.opacity = fase(t, 0, 0.12) * (1 - fase(t, 0.7, 0.3));
      };
    }, 'guilhotina');
    estouro(c, c.ate, { cor: 0xff2d55, cor2: 0x1c1230, r: 0.85 * escala, n: 12, delay: 0.48, forca: 0.3 });
  },

  // Lâmina Dupla: a faca gira e rasga duas vezes
  'hb-ass-lamina': (c) => {
    const { escala } = c.h.lotacao('lamina');
    [0, 1].forEach((i) => {
      corte(c, c.ate, { ang: i ? 2.5 : 0.5, r: 0.85 * escala, cor: i ? 0x38f2ff : 0xc084fc, delay: 0.14 + i * 0.22 });
      c.h.criar(0.3, 0.1 + i * 0.22, (root) => {
        const f = faca(1.2 * escala);
        root.add(f);
        return (t) => {
          const u = sai(t / 0.22);
          const l = i ? -1 : 1;
          f.position.set(c.ate[0] + l * (1.1 - 2.2 * clamp01(u)), 1.8 - 1.4 * clamp01(u), c.ate[1] + 0.55);
          f.rotation.z = l * (2.2 + u * 2);
        };
      });
      estouro(c, c.ate, { cor: 0xffffff, cor2: 0x7c3aed, r: 0.45, n: 5, delay: 0.24 + i * 0.22, forca: i ? 0.2 : 0.12 });
    });
  },

  // Bomba de Fumaça: bomba de pavio aceso quica e solta um anel de fumaça roxa
  'hb-ass-fumaca': (c) => {
    const { escala, qtd } = c.h.lotacao('fumaca');
    const [x, z] = c.de;
    voar(c, {
      delay: 0, dur: 0.4, rastro: 0xffd43b, gira: 14,
      cabeca: () => {
        const m = new THREE.Mesh(c.h.esfera, metal(0x1b1424));
        m.scale.setScalar(0.2 * escala);
        return m;
      },
      caminho: (v, o) => o.set(x + v * 0.3, 1.5 + Math.sin(v * Math.PI) * 1.4 - v * 1.3, z + v * 0.6),
    });
    c.h.criar(1.5, 0.4, (root) => {
      const n = Math.ceil(18 * qtd);
      const bolas = Array.from({ length: n }, (_, i) => {
        const sp = c.h.fumaca(i % 3 === 0 ? 0x6d28d9 : 0x3b3450);
        root.add(sp);
        return { sp, a: (i / n) * Math.PI * 2, r: 0.8 + Math.random() * 0.8 };
      });
      return (t) => {
        const abre = sai(fase(t, 0, 0.4));
        for (const b of bolas) {
          const a = b.a + t * 1.6;
          b.sp.position.set(x + Math.cos(a) * b.r * abre * escala, 0.45 + Math.sin(b.a * 3 + t * 4) * 0.15, z + Math.sin(a) * b.r * abre * 0.8 * escala);
          b.sp.scale.setScalar((0.5 + abre * 0.6) * escala);
          b.sp.material.opacity = 0.9 * (1 - fase(t, 0.9, 0.6));
          b.sp.material.rotation = a;
        }
      };
    }, 'fumaca');
    estouro(c, c.de, { cor: 0xc084fc, cor2: 0xffd43b, r: 0.8 * escala, n: 9, delay: 0.4, forca: 0.15, fumaca: 0x3b3450 });
  },

  // Flecha Envenenada: flecha grande em arco alto, pingando veneno
  'hb-ass-dardo': (c) => {
    const { escala } = c.h.lotacao('flecha');
    const curva = new THREE.QuadraticBezierCurve3(V(c.de[0], 1.4, c.de[1]), V((c.de[0] + c.ate[0]) / 2, 3.4, (c.de[1] + c.ate[1]) / 2), V(c.ate[0], 0.9, c.ate[1] + 0.3));
    voar(c, {
      delay: 0.25, dur: 0.62, rastro: 0x84cc16, gira: 16, n: 10,
      cabeca: () => {
        const g = new THREE.Group();
        const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.1, 6), metal(0xd97706));
        const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), metal(0xb8ff5c, 0x3f6212));
        ponta.position.y = 0.68;
        g.add(haste, ponta);
        for (let k = 0; k < 3; k++) {
          const pena = new THREE.Mesh(chapa([[0, 0], [0.18, -0.1], [0.18, -0.35], [0, -0.22]], 0.02), tinta(0x9333ea));
          pena.position.y = -0.32;
          pena.rotation.y = (k * Math.PI * 2) / 3;
          g.add(pena);
        }
        g.scale.setScalar(1.7 * escala);
        return g;
      },
      caminho: (v, o) => curva.getPoint(v, o),
    });
    gosma(c, c.ate, 0.87, 0.75 * escala);
  },

  // Dança das Lâminas: facas orbitam o assassino e se abrem cortando em volta
  'hb-ass-danca': (c) => {
    const { escala, qtd } = c.h.lotacao('danca');
    const [x, z] = c.de;
    c.h.criar(0.95, 0, (root) => {
      const n = qtd < 0.5 ? 4 : 7;
      const fs = Array.from({ length: n }, () => {
        const f = faca(0.9 * escala);
        root.add(f);
        return f;
      });
      return (t) => {
        const raio = (0.5 + sai(fase(t, 0.2, 0.35)) * 1.1) * escala;
        fs.forEach((f, i) => {
          const a = (i / n) * Math.PI * 2 + t * t * 16;
          f.position.set(x + Math.cos(a) * raio, 0.9 + Math.sin(a * 2) * 0.12, z + Math.sin(a) * raio);
          f.rotation.set(Math.PI / 2, 0, -a - 0.4);
          f.visible = t < 0.82;
        });
      };
    }, 'danca');
    [0, 1, 2].forEach((i) => corte(c, c.de, { ang: i * 2.1, r: 1.35 * escala, cor: 0xc084fc, delay: 0.3 + i * 0.1, alt: 0.8 }));
    c.pts.slice(0, 3).forEach((p, i) => estouro(c, p, { cor: 0xffffff, cor2: 0xc084fc, r: 0.4, n: 4, delay: 0.45 + i * 0.08, forca: i ? 0 : 0.2 }));
  },

  // Mortal Letal: roda de sombra salta em cambalhota e crava a faca de cima
  'hb-ass-mortal': (c) => {
    const { escala } = c.h.lotacao('mortal');
    const [x, z] = c.ate;
    voar(c, {
      delay: 0, dur: 0.45, rastro: 0x7c3aed, n: 12, gira: 0,
      cabeca: () => {
        const g = new THREE.Group();
        const roda = new THREE.Group();
        for (let i = 0; i < 3; i++) {
          const m = new THREE.Mesh(meiaLua(0.55 * escala, 0.2), tinta(i ? 0x6d28d9 : 0xf0e6ff, 0.95, true));
          m.rotation.z = i * 2.1;
          roda.add(m);
        }
        roda.children.forEach((m, i) => (m.onBeforeRender = () => (roda.rotation.z = -performance.now() / 45 + i)));
        g.add(roda);
        return g;
      },
      caminho: (v, o) => o.set(c.de[0] + (x - c.de[0]) * v, 0.9 + Math.sin(v * Math.PI) * 2.6, c.de[1] + (z - c.de[1]) * v + 0.4),
    });
    c.h.criar(0.75, 0.45, (root) => {
      const f = faca(1.3 * escala);
      f.rotation.z = Math.PI;
      root.add(f);
      return (t) => {
        f.position.set(x, 2.4 - 1.7 * fase(t, 0.04, 0.1), z + 0.5);
        f.visible = t < 0.6;
      };
    });
    estouro(c, c.ate, { cor: 0xff2d55, cor2: 0x1c1230, r: 0.9 * escala, n: 12, delay: 0.57, forca: 0.3, fumaca: 0x2a1b45 });
  },

  // Adaga Bumerangue: adaga grande girando numa curva, acerta dois e volta pra mão
  'hb-ass-adaga': (c) => {
    const { escala } = c.h.lotacao('bumerangue');
    const b = alvo2(c);
    const curva = new THREE.CatmullRomCurve3(
      [V(c.de[0], 1.2, c.de[1]), V((c.de[0] + c.ate[0]) / 2, 1.8, c.ate[1] + 1.6), V(c.ate[0], 1.0, c.ate[1] + 0.3), V(b[0] + 0.4, 1.4, b[1] - 0.3), V((c.de[0] + b[0]) / 2, 2.0, b[1] - 1.6)],
      true,
    );
    voar(c, {
      delay: 0.1, dur: 1.1, rastro: 0xe879f9, n: 14, gira: 0,
      cabeca: () => {
        const g = new THREE.Group();
        for (const l of [0, Math.PI]) {
          const f = faca(1.3 * escala);
          f.rotation.z = l;
          f.position.y = Math.cos(l) * 0.3;
          g.add(f);
        }
        const roda = new THREE.Group();
        roda.add(g);
        g.children[0].children[0].onBeforeRender = () => (g.rotation.z = performance.now() / 50);
        return roda;
      },
      caminho: (v, o) => curva.getPoint(v, o),
    });
    estouro(c, c.ate, { cor: 0xe879f9, cor2: 0xffffff, r: 0.55, n: 7, delay: 0.54, forca: 0.2 });
    estouro(c, b, { cor: 0xe879f9, cor2: 0xffffff, r: 0.45, n: 5, delay: 0.78 });
  },

  // Clone de Sombra: um clone brota ao lado do alvo, golpeia e correntes de sombra o prendem
  'hb-ass-passo': (c) => {
    const { escala } = c.h.lotacao('clone');
    const lado = c.de[0] < c.ate[0] ? 1 : -1;
    clone(c, naArena(c.ate[0] + lado * 1.2, c.ate[1] + 0.4), c.ate, 0, 0.95 * escala, 0.25);
    c.h.criar(0.9, 0.45, (root) => {
      const aneis = [0, 1, 2].map(() => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 5, 14), tinta(0x6d28d9, 0.95));
        root.add(m);
        return m;
      });
      return (t) => aneis.forEach((m, i) => {
        m.position.set(c.ate[0], 0.4 + i * 0.4, c.ate[1]);
        m.rotation.set(Math.PI / 2 + Math.sin(t * 6 + i) * 0.25, 0, t * (i % 2 ? 5 : -5));
        m.scale.setScalar(2.2 - sai(fase(t, i * 0.05, 0.2)) * 1.2);
        m.material.opacity = 1 - fase(t, 0.6, 0.3);
      });
    });
  },

  // Chuva de Kunais: as kunais abrem em leque no ar, param mirando e disparam
  'hb-ass-kunais': (c) => {
    const { escala, qtd } = c.h.lotacao('kunais');
    const n = qtd < 0.5 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const p = c.pts[i % Math.max(1, c.pts.length)] ?? c.ate;
      const a = (i / Math.max(1, n - 1) - 0.5) * 2.4;
      const alto = V(c.de[0] + Math.sin(a) * 1.3, 2.4 + Math.cos(a) * 0.9, c.de[1] + 0.3);
      voar(c, {
        delay: i * 0.04, dur: 0.6 + i * 0.05, rastro: i % 2 ? 0xc084fc : 0x38f2ff, fim: p, raio: 0.38, forca: i ? 0 : 0.18, n: 5, gira: 18,
        cabeca: () => faca(1.0 * escala, 0xc4b5fd),
        caminho: (v, o) => {
          if (v < 0.55) o.set(c.de[0], 1.2, c.de[1]).lerp(alto, sai(v / 0.55));
          else o.lerpVectors(alto, V(p[0], 0.8, p[1] + 0.3), ((v - 0.55) / 0.45) ** 2);
        },
      });
    }
  },

  // Corte em X: duas meias-luas enormes e a marca do X que fica queimando
  'hb-ass-corte-x': (c) => {
    const { escala } = c.h.lotacao('cortex');
    corte(c, c.ate, { ang: 0.8, r: 1.1 * escala, cor: 0xff2d55, delay: 0.15 });
    corte(c, c.ate, { ang: 2.35, r: 1.1 * escala, cor: 0xff2d55, delay: 0.3 });
    c.h.criar(0.7, 0.45, (root) => {
      const g = new THREE.Group();
      g.position.set(c.ate[0], 1.0, c.ate[1] + 0.6);
      g.rotation.x = -0.55;
      for (const l of [1, -1]) {
        const risco = new THREE.Mesh(chapa([[-1.1, 0], [0, 0.1], [1.1, 0], [0, -0.1]], 0.02), tinta(0xff2d55, 1, true));
        risco.rotation.z = l * 0.78;
        g.add(risco);
      }
      root.add(g);
      return (t) => {
        g.scale.setScalar(escala * (0.7 + sai(fase(t, 0, 0.1)) * 0.3));
        g.children.forEach((m) => (((m as THREE.Mesh).material as Mat).opacity = 1 - fase(t, 0.3, 0.4)));
      };
    });
    estouro(c, c.ate, { cor: 0xb91c1c, cor2: 0xff2d55, r: 0.85 * escala, n: 12, delay: 0.45, forca: 0.3 });
  },
};

// ---------------------------------------------------------------------------------------------
// Super skills
// ---------------------------------------------------------------------------------------------

export const ASSASSINO_SUPER: Record<string, Skill> = {
  // Tempestade Letal: uma espada colossal despenca do céu e racha o chão em raios
  'ass-execucao': (c) => {
    const { escala, qtd } = c.h.lotacao('espada', true);
    const [x, z] = c.ate;
    noite(c, 2.2);
    selo(c, c.ate, 2.4 * escala, 0xc084fc, 1.2);
    c.h.criar(2.4, 0, (root) => {
      const espada = new THREE.Group();
      const lam = new THREE.Mesh(chapa([[0, -1.6], [0.42, -0.9], [0.36, 1.5], [-0.36, 1.5], [-0.42, -0.9]], 0.16), metal(0xd8deef, 0x4c1d95));
      const veio = new THREE.Mesh(chapa([[0, -1.1], [0.07, -0.7], [0.07, 1.4], [-0.07, 1.4], [-0.07, -0.7]], 0.19), tinta(0xc084fc));
      const guarda = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.34), metal(0x7c3aed, 0x2e1065));
      guarda.position.y = 1.55;
      const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 8), metal(0x1b1424));
      cabo.position.y = 2.1;
      espada.add(lam, veio, guarda, cabo);
      contorno(espada, 0xa855f7, 1.1);
      root.add(espada);
      return (t) => {
        const cai = fase(t, 0.65, 0.2) ** 2;
        const e = Math.max(0.001, 1.3 * escala * sai(fase(t, 0, 0.35)));
        espada.scale.set(1.9 * e, e, 1.9 * e);
        espada.position.set(x, 4.4 - 2.6 * cai, z + 1.3);
        espada.rotation.y = (1 - fase(t, 0, 0.65)) * 6;
        const some = 1 - fase(t, 1.9, 0.5);
        apagar(espada, some);
      };
    }, 'espada', true);
    estouro(c, c.ate, { cor: 0xc084fc, cor2: 0xffffff, r: 2.4 * escala, n: 34 * qtd, delay: 0.85, forca: 1.6, fumaca: 0x2a1b45 });
    for (let i = 0; i < Math.ceil(6 * qtd); i++) {
      const a = (i / 6) * Math.PI * 2;
      corte(c, naArena(x + Math.cos(a) * 1.8, z + Math.sin(a) * 1.4), { ang: a, r: 1.0, cor: 0xc084fc, delay: 0.9 + i * 0.06 });
    }
  },

  // Praga Mortal: três serpentes gigantes de veneno brotam do chão e dão o bote
  'ass-veneno': (c) => {
    const { escala, qtd } = c.h.lotacao('serpentes', true);
    noite(c, 2.0);
    const vitimas = [c.ate, naArena(c.ate[0] - 0.4, c.ate[1] + 2), naArena(c.ate[0] + 0.6, c.ate[1] - 2)];
    vitimas.slice(0, qtd < 0.6 ? 2 : 3).forEach((p, i) => {
      const d = i * 0.18;
      const lado = i % 2 ? 1 : -1;
      selo(c, p, 1.3 * escala, 0x84cc16, 1.5, d);
      c.h.criar(1.7, d + 0.1, (root) => {
        const gomos = Array.from({ length: 16 }, (_, k) => {
          const m = new THREE.Mesh(c.h.esfera, metal(k % 2 ? 0x65a30d : 0x3f6212, 0x1a2e05));
          root.add(m);
          return m;
        });
        const cabeca = new THREE.Group();
        const cranio = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 7), metal(0x65a30d, 0x1a2e05));
        cranio.rotation.x = Math.PI / 2;
        cabeca.add(cranio);
        for (const x of [-0.22, 0.22]) {
          const olho = new THREE.Mesh(c.h.esfera, tinta(0xfff000));
          olho.scale.setScalar(0.11);
          olho.position.set(x, 0.3, 0.05);
          const presa = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.45, 5), tinta(0xffffff));
          presa.position.set(x, -0.35, 0.3);
          presa.rotation.x = Math.PI;
          cabeca.add(olho, presa);
        }
        root.add(cabeca);
        const base = V(p[0] + lado * 1.6, 0, p[1] - 0.2);
        const curva = new THREE.CatmullRomCurve3([base, V(base.x + lado * 0.3, 1.8, base.z), V(p[0] + lado * 0.9, 3.1, p[1] + 0.3), V(p[0], 2.4, p[1] + 0.4)]);
        return (t) => {
          const sobe = sai(fase(t, 0, 0.45));
          const bote = fase(t, 0.65, 0.14) ** 2;
          const some = 1 - fase(t, 1.2, 0.5);
          const ponta = curva.getPoint(sobe);
          ponta.lerp(V(p[0], 0.9, p[1] + 0.4), bote);
          cabeca.position.copy(ponta);
          cabeca.scale.setScalar(Math.max(0.001, 1.6 * escala * some));
          cabeca.lookAt(p[0], bote > 0 ? 0.2 : 0.8, p[1] + 1);
          gomos.forEach((m, k) => {
            const u = k / gomos.length;
            m.position.copy(curva.getPoint(u * sobe)).lerp(ponta, bote * u * u);
            m.position.x += Math.sin(t * 9 - k * 0.6) * 0.1;
            m.scale.setScalar(Math.max(0.001, (0.3 + u * 0.22) * escala * some));
          });
        };
      }, 'serpentes', true);
      gosma(c, p, d + 0.9, 1.4 * escala, qtd);
      estouro(c, p, { cor: 0xbef264, cor2: 0xc084fc, r: 1.0, n: 8, delay: d + 0.9, forca: i ? 0.3 : 1 });
    });
  },

  // Tempestade de Lâminas: chove faca na arena inteira e 6 espadas cravam nos inimigos
  'ass-kunais': (c) => {
    const { escala, qtd } = c.h.lotacao('chuva-laminas', true);
    noite(c, 2.1);
    c.h.criar(2.1, 0.15, (root) => {
      const fs = Array.from({ length: Math.ceil(48 * qtd) }, () => {
        const f = faca(1.05);
        f.rotation.z = Math.PI + 0.25;
        root.add(f);
        return { f, x: rnd(5.4), z: rnd(3.5), d: Math.random() * 0.9 };
      });
      return (t) => {
        for (const k of fs) {
          const u = fase(t, k.d, 0.3);
          k.f.visible = t > k.d && t < k.d + 0.85;
          k.f.position.set(k.x - (1 - u) * 1.4, 0.45 + (1 - u * u) * 5.5, k.z);
        }
      };
    }, 'chuva-laminas', true);
    for (let i = 0; i < Math.ceil(6 * qtd); i++) {
      const p = i === 0 ? c.ate : naArena(c.ate[0] + rnd(2), c.ate[1] + rnd(2.6));
      const d = 0.4 + i * 0.13;
      c.h.criar(1.1, d, (root) => {
        const f = faca(2.8 * escala, 0xe9d5ff);
        f.rotation.z = Math.PI + rnd(0.25);
        root.add(f);
        return (t) => {
          const u = fase(t, 0, 0.18) ** 2;
          f.position.set(p[0], 1.3 + (1 - u) * 5, p[1] + 0.35);
          f.visible = t < 0.95;
        };
      });
      estouro(c, p, { cor: 0xe879f9, cor2: 0xffffff, r: 1.0 * escala, n: 10 * qtd, delay: d + 0.18, forca: i ? 0.3 : 1 });
    }
  },

  // Ceifador Infinito: a Morte surge gigante e passa a foice pelo campo
  'ass-sede': (c) => {
    const { escala, qtd } = c.h.lotacao('ceifador', true);
    const [x, z] = c.ate;
    noite(c, 2.3);
    c.h.criar(2.3, 0.1, (root) => {
      const morte = new THREE.Group();
      const manto = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3, 9, 1, true), tinta(0x2e1250, 0.97));
      manto.position.y = 1.3;
      const capuz = new THREE.Mesh(c.h.esfera, tinta(0x2e1250, 0.97));
      capuz.scale.set(0.75, 0.85, 0.65);
      capuz.position.y = 3.0;
      const caveira = new THREE.Mesh(c.h.esfera, tinta(0xe8e2d0));
      caveira.scale.set(0.42, 0.5, 0.3);
      caveira.position.set(0, 2.92, 0.48);
      morte.add(manto, capuz, caveira);
      for (const l of [-0.16, 0.16]) {
        const olho = new THREE.Mesh(c.h.esfera, tinta(0xff1f3d));
        olho.scale.setScalar(0.1);
        olho.position.set(l, 2.98, 0.77);
        morte.add(olho);
      }
      const foice = new THREE.Group();
      const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 7), metal(0x3b2a1c));
      const lam = new THREE.Mesh(chapa([[0, 0.25], [-0.9, 0.35], [-1.8, 0], [-2.3, -0.7], [-1.6, -0.3], [-0.8, -0.12], [0, -0.15]], 0.08), metal(0xcbd5e1, 0x7f1d1d));
      lam.position.y = 1.75;
      foice.add(haste, lam);
      foice.position.set(0.9, 2.0, 0.5);
      contorno(manto, 0xff1f3d, 1.09);
      contorno(capuz, 0xff1f3d, 1.09);
      morte.add(foice);
      const mx = x > 0 ? x - 1.9 : x + 1.9;
      morte.position.set(mx, 0, z + 0.2);
      root.add(morte);
      return (t) => {
        const surge = sai(fase(t, 0, 0.5));
        const golpe = fase(t, 0.8, 0.22) ** 2;
        const some = fase(t, 1.7, 0.6);
        morte.scale.setScalar(Math.max(0.001, 1.75 * escala * surge * (1 - some * 0.4)));
        morte.position.y = Math.sin(t * 5) * 0.1 - (1 - surge) * 1.5;
        foice.rotation.z = -1.0 * fase(t, 0.3, 0.45) + 3.0 * golpe;
        morte.rotation.y = 0.35 - 0.8 * golpe;
        apagar(morte, 1 - some);
      };
    }, 'ceifador', true);
    corte(c, c.ate, { ang: 1.57, r: 3.2 * escala, cor: 0xff1f3d, delay: 0.98, alt: 1.3, dur: 0.6 });
    estouro(c, c.ate, { cor: 0xff1f3d, cor2: 0x0d0716, r: 1.9 * escala, n: 26 * qtd, delay: 1.05, forca: 1.4, fumaca: 0x1a0b22 });
  },

  // Dança das Sombras: quatro ninjas atravessam o alvo, um de cada lado
  'ass-corte-x': (c) => {
    const { escala, qtd } = c.h.lotacao('quatro-ninjas', true);
    noite(c, 1.9);
    const n = qtd < 0.6 ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.7;
      clone(c, naArena(c.ate[0] + Math.cos(a) * 2.6, c.ate[1] + Math.sin(a) * 2.0), c.ate, 0.1 + i * 0.22, 2.2 * escala, i === n - 1 ? 1.2 : 0.35);
      corte(c, c.ate, { ang: a, r: 2.0 * escala, cor: i % 2 ? 0xff2d55 : 0xc084fc, delay: 0.52 + i * 0.22 });
    }
  },

  // Senhor das Sombras: um demônio enorme brota atrás do assassino e esmaga com as garras
  'ass-sombra': (c) => {
    const { escala, qtd } = c.h.lotacao('demonio', true);
    const [x, z] = c.de;
    noite(c, 2.4);
    selo(c, c.de, 2.2 * escala, 0x7c3aed, 2.0);
    c.h.criar(2.4, 0.1, (root) => {
      const corpo = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.6, 8), tinta(0x3b1673, 0.95));
      torso.rotation.x = Math.PI;
      torso.position.y = 1.7;
      const cabeca = new THREE.Mesh(c.h.esfera, tinta(0x3b1673, 0.97));
      cabeca.scale.setScalar(0.75);
      cabeca.position.y = 3.3;
      contorno(torso, 0xc084fc, 1.08);
      contorno(cabeca, 0xc084fc, 1.08);
      corpo.add(torso, cabeca);
      for (const l of [-1, 1]) {
        const chifre = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.0, 6), tinta(0x2e1065));
        chifre.position.set(l * 0.55, 3.85, 0);
        chifre.rotation.z = -l * 0.6;
        const olho = new THREE.Mesh(c.h.esfera, tinta(0xff1f3d));
        olho.scale.set(0.17, 0.08, 0.06);
        olho.position.set(l * 0.24, 3.38, 0.6);
        olho.rotation.z = l * 0.35;
        corpo.add(chifre, olho);
      }
      const garras = [-1, 1].map((l) => {
        const g = new THREE.Group();
        const palma = new THREE.Mesh(c.h.esfera, tinta(0x4c1d95, 0.97));
        palma.scale.set(0.45, 0.35, 0.45);
        contorno(palma, 0xc084fc, 1.15);
        g.add(palma);
        for (let k = 0; k < 4; k++) {
          const dedo = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.75, 5), tinta(0xc084fc));
          dedo.position.set((k - 1.5) * 0.22, -0.2, 0.55);
          dedo.rotation.x = Math.PI / 2 + 0.35;
          g.add(dedo);
        }
        root.add(g);
        return { g, l };
      });
      corpo.position.set(x, 0, z - 0.2);
      root.add(corpo);
      return (t) => {
        const surge = sai(fase(t, 0, 0.55));
        const ergue = fase(t, 0.5, 0.4);
        const bate = fase(t, 0.95, 0.18) ** 2;
        const some = 1 - fase(t, 1.8, 0.6);
        const e = Math.max(0.001, 1.5 * escala * some);
        corpo.scale.set(e, Math.max(0.001, e * surge), e);
        corpo.rotation.z = Math.sin(t * 4) * 0.05;
        for (const { g, l } of garras) {
          g.position.set(x + l * 1.7, 1.5 + ergue * 2.0, z - 0.6).lerp(V(c.ate[0] + l * 0.7, 0.8, c.ate[1] + 0.2), bate);
          g.scale.setScalar(Math.max(0.001, 1.7 * escala * surge * some));
        }
      };
    }, 'demonio', true);
    estouro(c, c.ate, { cor: 0x7c3aed, cor2: 0xff1f3d, r: 2.0 * escala, n: 28 * qtd, delay: 1.12, forca: 1.4, fumaca: 0x1a0b22 });
  },

  // Fúria dos Clones: cinco clones cercam o alvo e atacam em sequência
  'ass-clones': (c) => {
    const { escala, qtd } = c.h.lotacao('clones', true);
    noite(c, 2.0);
    selo(c, c.ate, 2.6 * escala, 0x7c3aed, 1.9);
    const n = qtd < 0.6 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - 1.57;
      clone(c, naArena(c.ate[0] + Math.cos(a) * 2.3, c.ate[1] + Math.sin(a) * 1.9), c.ate, 0.1 + i * 0.2, 1.9 * escala, i === n - 1 ? 1.3 : 0.3);
    }
    estouro(c, c.ate, { cor: 0xc084fc, cor2: 0xffffff, r: 1.8 * escala, n: 24 * qtd, delay: 0.6 + n * 0.2, forca: 1 });
  },

  // Bomba Tóxica: uma bomba enorme cai e sobe um cogumelo verde que cobre a arena
  'ass-bomba-toxica': (c) => {
    const { escala, qtd } = c.h.lotacao('cogumelo', true);
    const [x, z] = c.ate;
    noite(c, 2.8);
    c.h.criar(0.9, 0, (root) => {
      const bomba = new THREE.Group();
      const bola = new THREE.Mesh(c.h.esfera, metal(0x1f2a14, 0x14210a));
      const bico = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.35, 10), metal(0x475569));
      bico.position.y = 1.05;
      const fogo = new THREE.Mesh(c.h.esfera, tinta(0xffd43b));
      fogo.position.y = 1.45;
      bomba.add(bola, bico, fogo);
      root.add(bomba);
      return (t) => {
        const u = fase(t, 0, 0.85);
        bomba.position.set(x - 3 * (1 - u), 7.5 - 6.6 * u * u, z);
        bomba.rotation.z = -u * 5;
        bomba.scale.setScalar(1.2 * escala);
        fogo.scale.setScalar(0.18 + Math.random() * 0.14);
      };
    }, 'cogumelo', true);
    c.h.criar(2.1, 0.85, (root) => {
      const mk = (n: number, cores: number[]) =>
        Array.from({ length: Math.ceil(n * qtd) }, (_, i) => {
          const sp = c.h.fumaca(cores[i % cores.length]);
          root.add(sp);
          return { sp, a: Math.random() * 6.3, r: Math.random(), h: i / (n * qtd) };
        });
      const onda = mk(30, [0x84cc16, 0x4d7c0f]);
      const tronco = mk(16, [0x65a30d, 0x3f6212]);
      const topo = mk(26, [0xbef264, 0x84cc16, 0x6d28d9]);
      return (t) => {
        const sobe = sai(fase(t, 0, 0.8));
        const some = 1 - fase(t, 1.3, 0.8);
        for (const o of onda) {
          const rr = sai(fase(t, 0, 0.9)) * (3.5 + o.r) * escala;
          o.sp.position.set(x + Math.cos(o.a) * rr, 0.4, z + Math.sin(o.a) * rr * 0.75);
          o.sp.scale.setScalar(1.6 + t * 0.8);
          o.sp.material.opacity = 0.85 * some;
        }
        for (const o of tronco) {
          o.sp.position.set(x + Math.cos(o.a + t * 2) * 0.35, o.h * 3.2 * sobe, z + Math.sin(o.a + t * 2) * 0.3);
          o.sp.scale.setScalar(1.3 * escala);
          o.sp.material.opacity = 0.9 * some;
        }
        for (const o of topo) {
          const rr = (0.4 + o.r * 1.7) * sobe * escala;
          o.sp.position.set(x + Math.cos(o.a + t) * rr, 3.3 * sobe + Math.sin(o.a * 3) * 0.35, z + Math.sin(o.a + t) * rr * 0.6);
          o.sp.scale.setScalar(1.6 * escala * sobe + 0.1);
          o.sp.material.opacity = 0.9 * some;
          o.sp.material.rotation = o.a + t;
        }
      };
    }, 'cogumelo', true);
    estouro(c, c.ate, { cor: 0x84cc16, cor2: 0xffd43b, r: 2.6 * escala, n: 30 * qtd, delay: 0.85, forca: 1.6, fumaca: 0x4d7c0f });
  },

  // Caçador de Gigantes: um arpão colossal atravessa o alvo e a armadura estoura
  'ass-cacador-gigantes': (c) => {
    const { escala, qtd } = c.h.lotacao('arpao', true);
    const [x, z] = c.ate;
    noite(c, 1.9);
    selo(c, c.ate, 1.6 * escala, 0xff2d55, 1.0);
    const ini = V(x > 0 ? x - 4.2 : x + 4.2, 2.6, z + 1.6); // entra pelo lado: de frente ele sumia na perspectiva
    const fim = V(x, 1.0, z + 0.8);
    const dir = fim.clone().sub(ini).normalize();
    c.h.criar(1.8, 0, (root) => {
      const arpao = new THREE.Group();
      const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.4, 8), metal(0xb45309));
      const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 4), metal(0xe2e8f0, 0x7f1d1d));
      ponta.position.y = 2.2;
      arpao.add(haste, ponta);
      for (const l of [-1, 1]) {
        const farpa = new THREE.Mesh(chapa([[0, 0], [0.55, -0.7], [0.08, -0.4]], 0.08), metal(0xe2e8f0));
        farpa.position.set(l * 0.12, 1.8, 0);
        farpa.scale.x = l;
        arpao.add(farpa);
      }
      arpao.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
      const elos = Array.from({ length: 16 }, (_, i) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 5, 10), metal(0x94a3b8));
        m.rotation.set(i % 2 ? 1.57 : 0, i % 2 ? 0 : 1.57, 0);
        root.add(m);
        return m;
      });
      root.add(arpao);
      return (t) => {
        const vai = fase(t, 0.55, 0.16) ** 2;
        const puxa = Math.sin(fase(t, 0.15, 0.4) * Math.PI * 0.5) * (1 - vai);
        arpao.scale.setScalar(Math.max(0.001, 1.75 * escala * sai(fase(t, 0, 0.3)) * (1 - fase(t, 1.4, 0.4))));
        arpao.position.lerpVectors(ini, fim, vai).addScaledVector(dir, -puxa * 1.2 - 1.2);
        elos.forEach((m, i) => {
          m.position.lerpVectors(ini, arpao.position, i / elos.length);
          m.position.y -= Math.sin((i / elos.length) * Math.PI) * 0.4;
          m.visible = vai > 0 && t < 1.4;
        });
      };
    }, 'arpao', true);
    estouro(c, c.ate, { cor: 0x94a3b8, cor2: 0xff2d55, r: 2.1 * escala, n: 36 * qtd, delay: 0.71, forca: 1.5 });
  },

  // Shuriken Colossal (antiga Tempestade Ninja): gira em zigue-zague varrendo todo o campo
  'ass-tempestade-ninja': (c) => {
    const { escala, qtd } = c.h.lotacao('shuriken', true);
    noite(c, 2.2);
    const dir = c.ate[0] >= c.de[0] ? 1 : -1;
    const caminho = new THREE.CatmullRomCurve3(
      [V(c.de[0], 2.6, c.de[1]), V(c.de[0] + dir, 1.0, -2.4), V(c.de[0] + dir * 2.6, 1.0, 2.6), V(c.ate[0], 1.0, -2.2), V(c.ate[0] + dir * 0.6, 1.0, c.ate[1] + 0.3)],
    );
    c.h.criar(2.1, 0, (root) => {
      const pts: [number, number][] = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        pts.push([Math.cos(a) * 1.6, Math.sin(a) * 1.6], [Math.cos(a + 0.45) * 0.55, Math.sin(a + 0.45) * 0.55], [Math.cos(a + 1.05) * 0.5, Math.sin(a + 1.05) * 0.5]);
      }
      const giro = new THREE.Group();
      const estrela = new THREE.Mesh(chapa(pts, 0.18), metal(0xd8def0, 0x6d28d9));
      estrela.rotation.x = -Math.PI / 2;
      const aro = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.09, 8, 24), tinta(0xc084fc));
      aro.rotation.x = Math.PI / 2;
      aro.position.y = 0.12;
      const vento = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texVento(), color: 0xd8b4fe, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      giro.add(estrela, aro, vento);
      root.add(giro);
      return (t) => {
        const u = suave(fase(t, 0.45, 1.2));
        giro.position.copy(caminho.getPoint(u));
        giro.rotation.y = t * t * 22;
        giro.rotation.z = Math.sin(t * 8) * 0.12;
        giro.scale.setScalar(Math.max(0.001, 1.6 * escala * sai(fase(t, 0, 0.4)) * (1 - fase(t, 1.75, 0.35))));
      };
    }, 'shuriken', true);
    for (let i = 1; i <= 4; i++) {
      const p = caminho.getPoint(i / 4);
      estouro(c, naArena(p.x, p.z), { cor: 0xc084fc, cor2: 0xffffff, r: (i === 4 ? 2.0 : 1.0) * escala, n: 10 * qtd, delay: 0.45 + 1.2 * (i / 4) * 0.95, forca: i === 4 ? 1.5 : 0.5 });
    }
  },

  // Lâmina Noturna: a lua aparece e uma meia-lua gigante atravessa o campo
  'ass-lamina-noturna': (c) => {
    const { escala, qtd } = c.h.lotacao('lua', true);
    noite(c, 2.2);
    const [x, z] = c.de;
    c.h.criar(2.2, 0, (root) => {
      const lua = new THREE.Group();
      const crescente = new THREE.Mesh(meiaLua(1.15, 0.9), tinta(0xf5f3ff));
      const halo = new THREE.Mesh(meiaLua(1.3, 1.15), tinta(0xa855f7, 0.45));
      halo.position.z = -0.02;
      lua.add(halo, crescente);
      lua.rotation.z = 2.6;
      lua.position.set(x > 0 ? x - 2.4 : x + 2.4, 2.8, z - 0.4);
      lua.rotation.x = -0.45;
      root.add(lua);
      return (t) => {
        lua.scale.setScalar(Math.max(0.001, sai(fase(t, 0, 0.45)) * (1 - fase(t, 1.7, 0.5)) * escala));
      };
    }, 'lua', true);
    const dx = c.ate[0] - x;
    const dz = c.ate[1] - z;
    c.h.criar(0.75, 0.65, (root) => {
      const g = new THREE.Group();
      const fora = new THREE.Mesh(meiaLua(2.4, 1.2), tinta(0x7c3aed, 0.95, true));
      const dentro = new THREE.Mesh(meiaLua(2.35, 0.45), tinta(0xffffff, 1, true));
      fora.scale.setScalar(1.25);
      dentro.scale.setScalar(1.25);
      g.add(fora, dentro);
      g.rotation.set(-Math.PI / 2 + 0.55, 0, 0);
      const pivo = new THREE.Group();
      pivo.add(g);
      pivo.rotation.y = -Math.atan2(dz, dx);
      root.add(pivo);
      return (t) => {
        const u = fase(t, 0, 0.45) ** 2 * 1.5;
        pivo.position.set(x + dx * u - 1.2, 1.0, z + dz * u);
        pivo.scale.setScalar(escala * (0.5 + sai(fase(t, 0, 0.3)) * 0.6));
        fora.material.opacity = 0.95 * (1 - fase(t, 0.45, 0.3));
        dentro.material.opacity = 1 - fase(t, 0.45, 0.3);
      };
    });
    estouro(c, c.ate, { cor: 0x7c3aed, cor2: 0xf43f5e, r: 2.0 * escala, n: 28 * qtd, delay: 0.95, forca: 1.4 });
  },
};
