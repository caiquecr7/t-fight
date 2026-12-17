// Peças compartilhadas pelas skills de guerreiro, tanque, curandeiro e chefes.

import * as THREE from 'three';
import { fase, rnd, sai, texVento, type Ponto } from './heroFx';
import { estouro, type MagoCtx } from './heroMago';
import { apagar, chapa, contorno, metal, tinta } from './heroAssassino';

export type Ctx = MagoCtx;
export type Skill = (c: Ctx) => void;
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Ponto à frente (lado da câmera), pra não sumir dentro do boneco. */
export const lado = (x: number) => (x > 0 ? -1 : 1);

const peca = (g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
};

/** Espada com a ponta para baixo (origem no meio da lâmina). */
export function espada(cor = 0xffe08a, guardaCor = 0xf59f00) {
  const g = new THREE.Group();
  peca(g, chapa([[0, -1.6], [0.36, -1], [0.3, 1], [-0.3, 1], [-0.36, -1]], 0.14), metal(cor));
  peca(g, chapa([[0, -1.1], [0.06, -0.8], [0.06, 0.9], [-0.06, 0.9], [-0.06, -0.8]], 0.17), tinta(0xffffff));
  peca(g, new THREE.BoxGeometry(1.3, 0.2, 0.3), metal(guardaCor), 0, 1.05);
  peca(g, new THREE.CylinderGeometry(0.1, 0.1, 0.7, 8), metal(0x7c2d12), 0, 1.5);
  peca(g, new THREE.OctahedronGeometry(0.18), metal(guardaCor), 0, 1.92);
  return g;
}

/** Machado de duas lâminas (cabo no eixo Y). */
export function machado(cor = 0xcbd5e1) {
  const g = new THREE.Group();
  peca(g, new THREE.CylinderGeometry(0.09, 0.09, 1.9, 7), metal(0x92400e));
  for (const l of [-1, 1]) {
    const lam = peca(g, chapa([[0.05, 0.25], [0.75, 0.65], [0.95, 0], [0.75, -0.65], [0.05, -0.25]], 0.12), metal(cor), 0, 0.7);
    lam.scale.x = l;
  }
  return g;
}

/** Martelo de guerra (cabeça em cima). */
export function martelo(cor = 0x94a3b8, brilho = 0x38bdf8) {
  const g = new THREE.Group();
  peca(g, new THREE.CylinderGeometry(0.11, 0.11, 1.8, 8), metal(0x92400e));
  peca(g, new THREE.BoxGeometry(1.5, 0.8, 0.8), metal(cor), 0, 1.1);
  for (const x of [-0.55, 0.55]) peca(g, new THREE.BoxGeometry(0.14, 0.88, 0.88), tinta(brilho), x, 1.1);
  return g;
}

/** Escudo heráldico de frente para a câmera. */
export function escudo(cor = 0x60a5fa, borda = 0xfacc15) {
  const g = new THREE.Group();
  const pts: [number, number][] = [[-0.7, 0.75], [0, 0.95], [0.7, 0.75], [0.62, -0.15], [0, -0.95], [-0.62, -0.15]];
  peca(g, chapa(pts, 0.12), metal(borda));
  peca(g, chapa(pts.map(([x, y]) => [x * 0.8, y * 0.8] as const), 0.17), metal(cor));
  peca(g, new THREE.OctahedronGeometry(0.22), metal(borda), 0, 0, 0.12);
  return g;
}

/** Punho fechado gigante. */
export function punho(cor = 0xffa94d) {
  const g = new THREE.Group();
  peca(g, new THREE.BoxGeometry(1.1, 0.9, 0.9), metal(cor));
  for (let i = 0; i < 4; i++) peca(g, new THREE.SphereGeometry(0.19, 8, 6), metal(cor), -0.4 + i * 0.27, -0.45, 0.2);
  peca(g, new THREE.BoxGeometry(0.3, 0.6, 0.4), metal(cor), 0.66, -0.1, 0.2);
  peca(g, new THREE.CylinderGeometry(0.42, 0.34, 0.9, 10), metal(0x7c2d12), 0, 0.85);
  contorno(g, 0xfff3bf, 1.08);
  return g;
}

/** Objeto que surge no alto, segura um instante e despenca no ponto. */
export function queda(c: Ctx, p: Ponto, o: {
  obj: () => THREE.Object3D; tam: number; delay?: number; alt?: number; fim?: number; segura?: number; cai?: number; fica?: number;
  gira?: number; incl?: number; cor: number; cor2?: number; raio?: number; forca?: number; grande?: boolean; chave?: string;
}) {
  const delay = o.delay ?? 0;
  const segura = o.segura ?? 0.35;
  const cai = o.cai ?? 0.16;
  const fica = o.fica ?? 0.5;
  const dur = segura + cai + fica;
  c.h.criar(dur, delay, (root) => {
    const obj = o.obj();
    root.add(obj);
    return (t) => {
      const u = fase(t, segura, cai) ** 2;
      const alt = o.alt ?? 4.2;
      obj.position.set(p[0], alt + ((o.fim ?? 1.2) - alt) * u, p[1] + 1);
      obj.rotation.set(0, (1 - fase(t, 0, segura)) * (o.gira ?? 0), o.incl ?? 0);
      obj.scale.setScalar(Math.max(0.001, o.tam * sai(fase(t, 0, Math.min(0.3, segura)))));
      apagar(obj, 1 - fase(t, dur - 0.25, 0.25));
    };
  }, o.chave, o.grande);
  estouro(c, p, { cor: o.cor, cor2: o.cor2 ?? 0xffffff, r: o.raio ?? 1, n: Math.round(8 + (o.raio ?? 1) * 8), delay: delay + segura + cai, forca: o.forca });
}

/** Domo hexagonal que protege um ponto. */
export function domo(c: Ctx, p: Ponto, r: number, cor: number, dur: number, delay = 0, chave = '', grande = false) {
  c.h.criar(dur, delay, (root) => {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const casca = new THREE.Mesh(geo, tinta(cor, 0.22));
    const malha = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: cor, transparent: true }));
    const g = new THREE.Group();
    g.add(casca, malha);
    g.position.set(p[0], 0.5, p[1]);
    root.add(g);
    return (t) => {
      g.scale.setScalar(Math.max(0.001, r * sai(fase(t, 0, 0.3)) * (1 + Math.sin(t * 9) * 0.02)));
      g.rotation.y = t * 0.8;
      const some = 1 - fase(t, dur - 0.35, 0.35);
      casca.material.opacity = 0.22 * some;
      malha.material.opacity = some;
    };
  }, chave, grande);
}

/** Onda circular no chão que se abre. */
export function onda(c: Ctx, p: Ponto, r: number, cor: number, delay = 0, dur = 0.7) {
  c.h.criar(dur, delay, (root) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), tinta(cor));
    const n = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 48).rotateX(-Math.PI / 2), tinta(0xffffff));
    m.position.set(p[0], 0.14, p[1]);
    n.position.set(p[0], 0.16, p[1]);
    root.add(m, n);
    return (t) => {
      const u = sai(t / dur);
      m.scale.setScalar(0.2 + u * r);
      n.scale.setScalar(0.2 + u * r * 1.15);
      m.material.opacity = n.material.opacity = 1 - fase(t, dur * 0.5, dur * 0.5);
    };
  });
}

/** Aura: fitas girando e faíscas subindo em volta de alguém. */
export function aura(c: Ctx, p: Ponto, cor: number, r: number, dur: number, delay = 0, chave = 'aura') {
  const { qtd } = c.h.lotacao(chave);
  c.h.criar(dur, delay, (root) => {
    const faixas = [0, 1].map((i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, 0.55, 24, 1, true), new THREE.MeshBasicMaterial({ map: texVento(), color: cor, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(p[0], 0.5 + i * 0.7, p[1]);
      root.add(m);
      return m;
    });
    const fagulhas = Array.from({ length: Math.ceil(12 * qtd) }, (_, i) => {
      const m = new THREE.Mesh(c.h.cristal, tinta(i % 2 ? cor : 0xffffff));
      root.add(m);
      return { m, a: Math.random() * 6.3, f: Math.random() };
    });
    return (t) => {
      const op = fase(t, 0, 0.15) * (1 - fase(t, dur - 0.35, 0.35));
      faixas.forEach((m, i) => {
        m.rotation.y = t * (i ? -7 : 9);
        m.material.opacity = op;
      });
      for (const k of fagulhas) {
        const h = (k.f + t * 1.3) % 1;
        k.m.position.set(p[0] + Math.cos(k.a + t * 3) * r, h * 2.4, p[1] + Math.sin(k.a + t * 3) * r);
        k.m.scale.set(0.06, 0.18, 0.06);
        k.m.material.opacity = op * (1 - h);
      }
    };
  }, chave);
}

/** Pedras/estacas que brotam do chão (rocha, gelo, espinho). */
export function estacas(c: Ctx, p: Ponto, o: { cor: number; r: number; n: number; alt: number; delay?: number; dur?: number; brilho?: number; chave?: string; grande?: boolean }) {
  const dur = o.dur ?? 1.1;
  c.h.criar(dur, o.delay ?? 0, (root) => {
    const itens = Array.from({ length: Math.ceil(o.n) }, (_, i) => {
      const a = (i / o.n) * Math.PI * 2 + rnd(0.3);
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1, 5), metal(o.cor, o.brilho));
      m.rotation.set(Math.sin(a) * 0.35, rnd(3), -Math.cos(a) * 0.35);
      root.add(m);
      return { m, a, h: o.alt * (0.65 + Math.random() * 0.6), d: Math.random() * 0.12 };
    });
    return (t) => {
      for (const k of itens) {
        const u = sai(fase(t, k.d, 0.18)) * (1 - fase(t, dur - 0.3, 0.3));
        k.m.position.set(p[0] + Math.cos(k.a) * o.r, k.h * u * 0.5, p[1] + Math.sin(k.a) * o.r);
        k.m.scale.set(1.2, Math.max(0.001, k.h * u), 1.2);
      }
    };
  }, o.chave, o.grande);
}

/** Corrente de elos esticando entre dois pontos. */
export function corrente(c: Ctx, de: Ponto, ate: Ponto, cor: number, delay: number, dur: number, tam = 1) {
  c.h.criar(dur, delay, (root) => {
    const elos = Array.from({ length: 18 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.15 * tam, 0.05 * tam, 5, 10), metal(cor));
      m.rotation.set(i % 2 ? 1.57 : 0, i % 2 ? 0 : 1.57, 0);
      root.add(m);
      return m;
    });
    return (t) => {
      const u = sai(fase(t, 0, 0.25));
      elos.forEach((m, i) => {
        const v = (i / 17) * u;
        m.position.set(de[0] + (ate[0] - de[0]) * v, 1.1 + Math.sin(v * Math.PI) * 0.5 + Math.sin(t * 20 + i) * 0.04, de[1] + (ate[1] - de[1]) * v + 0.4);
        m.material.opacity = 1 - fase(t, dur - 0.25, 0.25);
      });
    };
  });
}
