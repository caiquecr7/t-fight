// Skills do Mago. Base: pequenas e curtas. Super: gigantes. Só visual.

import * as THREE from 'three';
import { clamp01, fase, pintar, rnd, sai, suave, texVento, type HeroFx, type Ponto } from './heroFx';

export interface MagoCtx {
  h: HeroFx;
  de: Ponto;
  ate: Ponto;
  /** Todos os alvos (skills base). */
  pts: ReadonlyArray<Ponto>;
  /** 0–3: estrelas ou tier. */
  nivel: number;
  impacto: (forca: number, cor: number) => void;
}

type Skill = (c: MagoCtx) => void;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
export const naArena = (x: number, z: number): Ponto => [Math.max(-5.2, Math.min(5.2, x)), Math.max(-3.6, Math.min(3.6, z))];

const liso = (cor: number, opacidade = 1) => new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: opacidade, depthWrite: opacidade >= 1 });
const solido = (cor: number, brilho = 0x000000) => new THREE.MeshStandardMaterial({ color: cor, emissive: brilho, roughness: 0.6, flatShading: true, transparent: true });

/** Marca no chão com o desenho de um círculo mágico (anéis, runas e raios). */
const texSelo = () =>
  pintar('selo-mago', 256, 256, (g) => {
    g.translate(128, 128);
    g.strokeStyle = '#ffffff';
    for (const [r, w] of [[120, 7], [104, 2], [64, 4]]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      g.rotate(Math.PI / 6);
      g.beginPath();
      g.moveTo(-8, -112);
      g.lineTo(0, -96);
      g.lineTo(8, -112);
      g.moveTo(0, -64);
      g.lineTo(32, -20);
      g.stroke();
    }
  });

/** Listras coloridas para o feixe prismático. */
const texPrisma = () =>
  pintar('prisma', 256, 64, (g) => {
    const cores = ['#ff5d8f', '#ffd43b', '#5cf08a', '#38f2ff', '#7c7cff', '#d86bff'];
    cores.forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      const x = (i * 256) / cores.length;
      for (const dx of [-256, 0, 256]) {
        g.moveTo(x + dx, 0);
        g.lineTo(x + dx + 46, 0);
        g.lineTo(x + dx + 90, 64);
        g.lineTo(x + dx + 44, 64);
      }
      g.fill();
    });
  });

// ---------------------------------------------------------------------------------------------
// Peças reutilizadas
// ---------------------------------------------------------------------------------------------

/** Círculo mágico girando no chão. */
export function selo(c: MagoCtx, p: Ponto, r: number, cor: number, dur: number, delay = 0) {
  c.h.criar(dur, delay, (root) => {
    const m = new THREE.Mesh(c.h.plano, new THREE.MeshBasicMaterial({ map: texSelo(), color: cor, transparent: true, depthWrite: false }));
    m.position.set(p[0], 0.09, p[1]);
    root.add(m);
    return (t) => {
      m.scale.setScalar(r * 2 * sai(fase(t, 0, 0.25)));
      m.rotation.y = t * 2.5;
      m.material.opacity = 1 - fase(t, dur - 0.4, 0.4);
    };
  });
}

/** Estouro: pedaços voando com gravidade, anel no chão e nuvem. */
export function estouro(c: MagoCtx, p: Ponto, o: { cor: number; cor2: number; r: number; n: number; delay: number; forca?: number; fumaca?: number; chave?: string }) {
  c.h.criar(1.2, o.delay, (root) => {
    const pos = V(p[0], 0.9, p[1] + 0.35);
    const cacos = Array.from({ length: Math.ceil(o.n) }, (_, i) => {
      const m = new THREE.Mesh(c.h.cristal, liso(i % 2 ? o.cor : o.cor2));
      root.add(m);
      const a = Math.random() * Math.PI * 2;
      const f = (1 + Math.random() * 2.5) * o.r;
      return { m, v: V(Math.cos(a) * f, 1 + Math.random() * 3.5, Math.sin(a) * f), tam: (0.05 + Math.random() * 0.08) * Math.sqrt(o.r) };
    });
    const anel = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 36).rotateX(-Math.PI / 2), liso(o.cor, 0.9));
    anel.position.set(p[0], 0.12, p[1]);
    const miolo = new THREE.Mesh(c.h.esfera, liso(o.cor2, 0.95));
    miolo.position.copy(pos);
    root.add(anel, miolo);
    const nuvem = Array.from({ length: 4 }, () => {
      const sp = c.h.fumaca(o.fumaca ?? o.cor);
      root.add(sp);
      return { sp, d: V(rnd(o.r), rnd(0.4) + 0.3, rnd(o.r)) };
    });
    let bateu = false;
    return (t) => {
      if (!bateu) {
        bateu = true;
        if (o.forca) c.impacto(o.forca, o.cor);
      }
      for (const k of cacos) {
        const y = pos.y + k.v.y * t - 6 * t * t;
        k.m.visible = y > 0.05;
        k.m.position.set(pos.x + k.v.x * t, y, pos.z + k.v.z * t);
        k.m.scale.set(k.tam, k.tam * 2.4, k.tam);
        k.m.rotation.set(t * 10, t * 7, k.tam * 40);
      }
      const e = sai(fase(t, 0, 0.45));
      anel.scale.setScalar(0.2 + e * o.r * 1.5);
      anel.material.opacity = 0.9 * (1 - e);
      miolo.visible = t < 0.18;
      miolo.scale.setScalar(o.r * (0.2 + fase(t, 0, 0.18) * 0.6));
      miolo.material.opacity = 1 - fase(t, 0, 0.18);
      const f = fase(t, 0.05, 1.1);
      for (const n of nuvem) {
        n.sp.position.copy(pos).addScaledVector(n.d, sai(f));
        n.sp.scale.setScalar(o.r * (0.6 + f * 0.9));
        n.sp.material.opacity = 0.7 * (1 - f);
      }
    };
  }, o.chave);
}

/** Raio em zigue-zague grosso entre dois pontos, redesenhado várias vezes (treme). */
export function raio(c: MagoCtx, a: THREE.Vector3, b: THREE.Vector3, o: { cor: number; larg: number; dur: number; delay: number; chave?: string }) {
  c.h.criar(o.dur, o.delay, (root) => {
    const SEG = 9;
    const partes = [
      { m: liso(o.cor, 0.85), w: o.larg },
      { m: liso(0xffffff), w: o.larg * 0.38 },
    ].map((p) => ({ ...p, elos: Array.from({ length: SEG }, () => {
      const e = new THREE.Mesh(c.h.cristal, p.m);
      root.add(e);
      return e;
    }) }));
    let proximo = 0;
    const pts = Array.from({ length: SEG + 1 }, () => new THREE.Vector3());
    const d = new THREE.Vector3();
    return (t) => {
      if (t >= proximo) {
        proximo = t + 0.05;
        const amp = Math.min(0.5, a.distanceTo(b) * 0.09);
        pts.forEach((p, i) => {
          p.lerpVectors(a, b, i / SEG);
          if (i > 0 && i < SEG) p.add(V(rnd(amp), rnd(amp), rnd(amp)));
        });
      }
      const some = 1 - fase(t, o.dur * 0.55, o.dur * 0.45);
      for (const p of partes) {
        p.elos.forEach((e, i) => {
          d.subVectors(pts[i + 1], pts[i]);
          e.position.copy(pts[i]).addScaledVector(d, 0.5);
          e.scale.set(p.w * some, d.length() * 0.62, p.w * some);
          e.quaternion.setFromUnitVectors(UP, d.normalize());
        });
      }
    };
  }, o.chave);
}

/** Projétil com trajetória própria, cabeça desenhada e rastro de pedacinhos. */
export function voar(c: MagoCtx, o: { dur: number; delay: number; caminho: (v: number, out: THREE.Vector3) => void; cabeca: () => THREE.Object3D; rastro: number; n?: number; gira?: number; chave?: string; fim?: Ponto; raio?: number; forca?: number; cor2?: number }) {
  c.h.criar(o.dur + 0.25, o.delay, (root) => {
    const corpo = new THREE.Group();
    const miolo = o.cabeca();
    corpo.add(miolo);
    root.add(corpo);
    const cauda = Array.from({ length: o.n ?? 8 }, () => {
      const m = new THREE.Mesh(c.h.cristal, liso(o.rastro, 0.8));
      root.add(m);
      return m;
    });
    const ante = new THREE.Vector3();
    return (t) => {
      const v = clamp01(t / o.dur);
      o.caminho(v, corpo.position);
      o.caminho(Math.max(0, v - 0.03), ante);
      ante.subVectors(corpo.position, ante);
      if (ante.lengthSq() > 1e-6) corpo.quaternion.setFromUnitVectors(UP, ante.normalize());
      miolo.rotation.y = t * (o.gira ?? 12);
      corpo.visible = t < o.dur;
      cauda.forEach((m, i) => {
        const u = v - (i + 1) * 0.035;
        m.visible = u > 0 && t < o.dur + 0.2;
        o.caminho(Math.max(0, u), m.position);
        const s = 0.13 * (1 - i / cauda.length) * (1 - fase(t, o.dur, 0.2));
        m.scale.set(s, s * 1.6, s);
        m.rotation.set(t * 9 + i, i, 0);
      });
    };
  }, o.chave);
  if (o.fim) estouro(c, o.fim, { cor: o.rastro, cor2: o.cor2 ?? 0xffffff, r: o.raio ?? 0.7, n: 8, delay: o.delay + o.dur, forca: o.forca });
}

/** Esfera de energia: núcleo, casca de vento girando e anéis inclinados. */
function orbe(c: MagoCtx, r: number, nucleo: number, casca: number) {
  const g = new THREE.Group();
  const a = new THREE.Mesh(c.h.esfera, liso(nucleo));
  a.scale.setScalar(r * 0.55);
  const map = texVento().clone();
  map.repeat.set(2, 2);
  const b = new THREE.Mesh(c.h.esfera, new THREE.MeshBasicMaterial({ map, color: casca, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  b.scale.setScalar(r);
  g.add(a, b);
  for (let i = 0; i < 3; i++) {
    const anel = new THREE.Mesh(new THREE.TorusGeometry(r * (1.15 + i * 0.12), r * 0.06, 6, 32), liso(i % 2 ? 0xffffff : casca));
    anel.rotation.set(1.2 * i, 0.9 * i, 0);
    g.add(anel);
  }
  return g;
}

/** Buraco negro com disco de acreção, pedras sugadas e estouro no fim. */
function buracoNegro(c: MagoCtx, p: Ponto, r: number, dur: number, qtd: number, chave: string) {
  const grande = r > 1;
  c.h.criar(dur, 0.1, (root) => {
    const centro = V(p[0], grande ? 1.9 : 1.1, p[1]);
    const nucleo = new THREE.Mesh(c.h.esfera, liso(0x08030f));
    const borda = new THREE.Mesh(c.h.esfera, new THREE.MeshBasicMaterial({ color: 0xc084fc, side: THREE.BackSide, transparent: true }));
    nucleo.position.copy(centro);
    borda.position.copy(centro);
    root.add(nucleo, borda);
    const discos = [0xa855f7, 0x38f2ff, 0xffffff].map((cor, i) => {
      const map = texVento().clone();
      map.repeat.set(3, 1);
      const m = new THREE.Mesh(new THREE.RingGeometry(1.1 + i * 0.35, 1.9 + i * 0.45, 48), new THREE.MeshBasicMaterial({ map, color: cor, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      m.position.copy(centro);
      root.add(m);
      return m;
    });
    const lixo = Array.from({ length: Math.ceil((grande ? 40 : 14) * qtd) }, (_, i) => {
      const m = new THREE.Mesh(c.h.pedra, solido(i % 3 ? 0x6b5a7a : 0x8b8178, 0x2a0a45));
      root.add(m);
      return { m, a: Math.random() * 6.3, d: (1.5 + Math.random() * 2.5) * r, em: Math.random(), tam: (0.05 + Math.random() * 0.1) * Math.sqrt(r) };
    });
    return (t) => {
      const u = t / dur;
      const cresce = sai(fase(t, 0, dur * 0.3));
      const some = 1 - fase(u, 0.85, 0.15);
      const s = r * 0.6 * cresce * some * (1 + 0.07 * Math.sin(t * 25));
      nucleo.scale.setScalar(Math.max(0.001, s));
      borda.scale.setScalar(Math.max(0.001, s * 1.16));
      discos.forEach((m, i) => {
        m.rotation.set(-Math.PI / 2 + 0.35, 0.15 * Math.sin(t * 3 + i), t * (7 - i * 2));
        m.scale.setScalar(Math.max(0.001, r * 0.55 * cresce * some));
        m.material.opacity = 0.9 * some;
      });
      for (const l of lixo) {
        const k = (l.em + t * 0.9) % 1;
        const d = l.d * (1 - k * k);
        const a = l.a + t * 3 + k * 5;
        l.m.position.set(centro.x + Math.cos(a) * d, centro.y * k + 0.1, centro.z + Math.sin(a) * d * 0.8);
        l.m.scale.setScalar(l.tam * (1 - k * 0.7) * some);
        l.m.rotation.set(t * 5 + l.a, t * 4, 0);
      }
    };
  }, chave, grande);
  estouro(c, p, { cor: 0xc084fc, cor2: 0xffffff, r: r * 1.1, n: 26 * qtd, delay: 0.1 + dur * 0.92, forca: grande ? 1 : 0.3, fumaca: 0x3b1466 });
}

// ---------------------------------------------------------------------------------------------
// Skills base
// ---------------------------------------------------------------------------------------------

export const MAGO_BASE: Record<string, Skill> = {
  // Esfera Arcana: dá uma volta em torno do mago e mergulha no alvo
  'hb-mago-esfera': (c) => {
    const { escala } = c.h.lotacao('esfera');
    const [ax, az] = c.ate;
    voar(c, {
      chave: 'esfera', delay: 0, dur: 0.9, rastro: 0x38f2ff, cor2: 0xc084fc, gira: 9, fim: c.ate, raio: 1.1 * escala, forca: 0.3,
      cabeca: () => orbe(c, 0.34 * escala, 0xffffff, 0x7c9cff),
      caminho: (v, o) => {
        if (v < 0.5) {
          const a = (v / 0.5) * Math.PI * 2;
          o.set(c.de[0] + Math.sin(a) * 0.9, 1.4 + v * 1.6, c.de[1] + Math.cos(a) * 0.9);
        } else {
          const k = ((v - 0.5) / 0.5) ** 2;
          o.set(c.de[0] + (ax - c.de[0]) * k, 2.2 - 1.3 * k, c.de[1] + 0.9 + (az - c.de[1] - 0.9) * k);
        }
      },
    });
  },

  // Raio Encadeado: salta de um inimigo pro outro
  'hb-mago-raio': (c) => {
    let ant = V(c.de[0], 1.6, c.de[1]);
    c.pts.slice(0, 3).forEach((p, i) => {
      const prox = V(p[0], 1.1, p[1]);
      raio(c, ant, prox, { cor: 0xffd91a, larg: 0.1, dur: 0.4, delay: 0.12 + i * 0.13, chave: 'raio' });
      estouro(c, p, { cor: 0xffe45e, cor2: 0x7dd3fc, r: 0.5, n: 6, delay: 0.14 + i * 0.13, forca: i ? 0 : 0.2 });
      ant = prox;
    });
  },

  // Relâmpago Rubro: nuvem negra se forma em cima de cada alvo e despeja um raio vermelho
  'hb-mago-rubro': (c) => {
    c.pts.slice(0, 3).forEach((p, i) => {
      const d = i * 0.14;
      c.h.criar(1.0, d, (root) => {
        const nuvem = Array.from({ length: 14 }, (_, k) => {
          const sp = c.h.fumaca(k % 2 ? 0x2a0b12 : 0x511220);
          sp.position.set(p[0] + rnd(0.8), 3.9 + rnd(0.2), p[1] + 0.5 + rnd(0.3));
          root.add(sp);
          return sp;
        });
        return (t) => nuvem.forEach((sp, k) => {
          sp.scale.setScalar(0.7 + sai(fase(t, 0, 0.3)) * 0.7);
          sp.material.rotation = t * (k % 2 ? 1 : -1);
          sp.material.opacity = 0.95 * fase(t, 0, 0.2) * (1 - fase(t, 0.65, 0.35));
        });
      });
      // um pouco à frente do boneco, senão o próprio corpo esconde o raio
      raio(c, V(p[0] - 0.3, 3.9, p[1] + 0.6), V(p[0], 0.1, p[1] + 0.45), { cor: 0xff1f3d, larg: 0.2, dur: 0.45, delay: d + 0.35 });
      estouro(c, p, { cor: 0xff2d3d, cor2: 0x2a0b12, r: 0.65, n: 8, delay: d + 0.36, forca: i ? 0 : 0.3 });
    });
  },

  // Planta Venenosa: brota do chão, abre a boca, morde e solta esporos
  'hb-mago-veneno': (c) => {
    const [x, z] = c.ate;
    const { escala, qtd } = c.h.lotacao('planta');
    c.h.criar(1.7, 0.1, (root) => {
      const planta = new THREE.Group();
      planta.position.set(x, 0, z + 0.35);
      root.add(planta);
      const vinhas = Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + rnd(0.4);
        const curva = new THREE.CatmullRomCurve3([V(0, 0, 0), V(Math.cos(a) * 0.35, 0.5, Math.sin(a) * 0.35), V(Math.cos(a) * 0.75, 0.45, Math.sin(a) * 0.6), V(Math.cos(a) * 0.55, 0.95, Math.sin(a) * 0.45)]);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curva, 18, 0.07, 6), solido(i % 2 ? 0x2f7d32 : 0x1f5c24));
        planta.add(m);
        return m;
      });
      const caule = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1, 7).translate(0, 0.5, 0), solido(0x2f7d32));
      const cabeca = new THREE.Group();
      const mandibulas = [1, -1].map((lado) => {
        const m = new THREE.Group();
        const casca = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), solido(0x9333ea, 0x2e0a4f));
        casca.material.side = THREE.DoubleSide;
        if (lado < 0) casca.rotation.x = Math.PI;
        m.add(casca);
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2;
          const dente = new THREE.Mesh(c.h.cristal, liso(0xf4ffd9));
          dente.scale.set(0.04, 0.12, 0.04);
          dente.position.set(Math.cos(a) * 0.37, -lado * 0.06, Math.sin(a) * 0.37);
          m.add(dente);
        }
        cabeca.add(m);
        return m;
      });
      planta.add(caule, cabeca);
      return (t) => {
        const sobe = sai(fase(t, 0, 0.35));
        const morde = fase(t, 0.6, 0.1);
        const some = 1 - fase(t, 1.35, 0.35);
        planta.scale.setScalar(Math.max(0.001, escala * some));
        vinhas.forEach((m, i) => m.scale.set(sobe, sai(fase(t, i * 0.05, 0.3)), sobe));
        const alt = 1.25 * sobe - morde * 0.35;
        caule.scale.y = Math.max(0.01, alt);
        cabeca.position.set(Math.sin(t * 6) * 0.08, alt, -morde * 0.35);
        const boca = 0.85 * sai(fase(t, 0.2, 0.3)) * (1 - morde) + 0.5 * fase(t, 0.95, 0.25);
        mandibulas[0].rotation.x = -boca;
        mandibulas[1].rotation.x = boca;
      };
    }, 'planta');
    estouro(c, c.ate, { cor: 0x84cc16, cor2: 0x9333ea, r: 0.8 * escala, n: 10 * qtd, delay: 0.75, forca: 0.25, fumaca: 0x4d7c0f });
  },

  // Mísseis Arcanos: sobem em leque e cada um curva até um alvo
  'hb-mago-misseis': (c) => {
    const { escala, qtd } = c.h.lotacao('misseis');
    const n = qtd < 0.5 ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const p = c.pts[i % Math.max(1, c.pts.length)] ?? c.ate;
      const lado = (i - (n - 1) / 2) * 1.5;
      const curva = new THREE.QuadraticBezierCurve3(V(c.de[0], 1.5, c.de[1]), V(c.de[0] + lado, 3.6 + (i % 2) * 0.6, c.de[1] + lado * 0.4), V(p[0], 0.9, p[1]));
      voar(c, {
        chave: 'misseis', delay: 0.05 + i * 0.09, dur: 0.62, rastro: i % 2 ? 0x38f2ff : 0xd86bff, fim: p, raio: 0.4, forca: i ? 0 : 0.15, n: 6,
        cabeca: () => {
          const g = new THREE.Group();
          const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.11 * escala, 0.45 * escala, 6), liso(0xffffff));
          g.add(ponta);
          for (let k = 0; k < 3; k++) {
            const aleta = new THREE.Mesh(c.h.cristal, liso(0x7c3aed));
            aleta.scale.set(0.03, 0.17, 0.11);
            aleta.position.set(Math.cos(k * 2.1) * 0.11, -0.18, Math.sin(k * 2.1) * 0.11);
            aleta.rotation.y = -k * 2.1;
            g.add(aleta);
          }
          return g;
        },
        caminho: (v, o) => curva.getPoint(v ** 1.6, o),
      });
    }
  },

  // Passo Etéreo: some num portal, reaparece e arremessa um estilhaço dobrando no ar
  'hb-mago-passo': (c) => {
    selo(c, c.de, 0.8, 0x7dd3fc, 0.8);
    estouro(c, c.de, { cor: 0x38f2ff, cor2: 0xffffff, r: 0.55, n: 8, delay: 0 });
    voar(c, {
      chave: 'passo', delay: 0.22, dur: 0.5, rastro: 0x7dd3fc, fim: c.ate, raio: 0.65, forca: 0.2, gira: 22,
      cabeca: () => {
        const m = new THREE.Mesh(c.h.cristal, liso(0xd9fbff));
        m.scale.set(0.14, 0.45, 0.14);
        return m;
      },
      caminho: (v, o) => {
        const zig = Math.abs(((v * 2) % 1) - 0.5) - 0.25;
        o.set(c.de[0] + (c.ate[0] - c.de[0]) * v, 1.3, c.de[1] + (c.ate[1] - c.de[1]) * v + (v < 1 ? zig * 4 * (1 - v) : 0));
      },
    });
  },

  // Feixe Prismático: carrega um cristal e solta um laser colorido que atravessa a fila
  'hb-mago-feixe': (c) => {
    const { escala } = c.h.lotacao('feixe');
    const ult = c.pts.reduce((a, p) => (Math.hypot(p[0] - c.de[0], p[1] - c.de[1]) > Math.hypot(a[0] - c.de[0], a[1] - c.de[1]) ? p : a), c.ate);
    const a = V(c.de[0], 1.25, c.de[1]);
    const dir = V(ult[0] - c.de[0], 0, ult[1] - c.de[1]).normalize();
    const b = V(ult[0], 1.0, ult[1]).addScaledVector(dir, 0.8);
    c.h.criar(1.0, 0, (root) => {
      const prisma = new THREE.Mesh(c.h.cristal, solido(0xffffff, 0x7c7cff));
      prisma.position.copy(a);
      const map = texPrisma().clone();
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      const len = a.distanceTo(b);
      map.repeat.set(1, 1);
      const feixe = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, len, 14, 1, true).translate(0, len / 2, 0), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      const miolo = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, len, 8).translate(0, len / 2, 0), liso(0xffffff));
      for (const m of [feixe, miolo]) {
        m.position.copy(a);
        m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
      }
      root.add(prisma, feixe, miolo);
      return (t) => {
        const carga = sai(fase(t, 0, 0.3));
        const tiro = fase(t, 0.3, 0.08) * (1 - fase(t, 0.7, 0.3));
        prisma.scale.setScalar(0.3 * escala * carga * (1 - fase(t, 0.75, 0.25)) + 0.001);
        prisma.rotation.set(t * 6, t * 9, 0);
        feixe.visible = miolo.visible = tiro > 0;
        const w = 0.27 * escala * tiro;
        feixe.scale.set(w, 1, w);
        miolo.scale.set(w * 0.4, 1, w * 0.4);
        map.offset.y = -t * 5;
        map.offset.x = t * 2;
      };
    }, 'feixe');
    c.pts.slice(0, 3).forEach((p, i) => estouro(c, p, { cor: [0xff5d8f, 0x5cf08a, 0x38f2ff][i], cor2: 0xffffff, r: 0.45, n: 6, delay: 0.34 + i * 0.05, forca: i ? 0 : 0.25 }));
  },

  // Vórtice Gravitacional: buraco negro pequeno no alvo
  'hb-mago-vortice': (c) => {
    const { escala, qtd } = c.h.lotacao('vortice');
    buracoNegro(c, c.ate, 0.75 * escala, 1.1, qtd, 'vortice');
  },
};

// ---------------------------------------------------------------------------------------------
// Super skills
// ---------------------------------------------------------------------------------------------

export const MAGO_SUPER: Record<string, Skill> = {
  // Mega Rasengan: esfera cresce gigante sobre o mago, é arremessada e perfura o chão
  'mago-rasengan': (c) => {
    const { escala, qtd } = c.h.lotacao('rasengan', true);
    const r = 1.35 * escala;
    selo(c, c.de, 1.6 * escala, 0x38f2ff, 1.2);
    c.h.criar(2.1, 0, (root) => {
      const bola = orbe(c, r, 0xffffff, 0x6fd8ff);
      root.add(bola);
      const ventos = bola.children.slice(1);
      return (t) => {
        const cresce = sai(fase(t, 0, 0.7));
        const vai = fase(t, 0.8, 0.45) ** 2;
        bola.position.set(c.de[0] + (c.ate[0] - c.de[0]) * vai, 2.9 - 1.9 * vai, c.de[1] + (c.ate[1] - c.de[1]) * vai);
        const fura = fase(t, 1.25, 0.6);
        bola.scale.setScalar(Math.max(0.001, cresce * (1 + fura * 0.35) * (1 - fase(t, 1.85, 0.25))));
        ventos.forEach((m, i) => m.rotation.set(i * 1.1 + t * 3, t * (14 + i * 4), i));
      };
    }, 'rasengan', true);
    for (let i = 0; i < 3; i++) estouro(c, c.ate, { cor: 0x38f2ff, cor2: 0xffffff, r: (1.2 + i * 0.6) * escala, n: 18 * qtd, delay: 1.25 + i * 0.22, forca: i === 0 ? 1 : 0.4 });
  },

  // Fúria dos Céus: nuvens cobrem a arena e raios caem por toda parte
  'mago-raios': (c) => {
    const { qtd } = c.h.lotacao('furia', true);
    c.h.criar(2.0, 0, (root) => {
      const nuvens = Array.from({ length: Math.ceil(26 * qtd) }, (_, i) => {
        const sp = c.h.fumaca(i % 2 ? 0x1b2136 : 0x333d5e);
        sp.position.set(rnd(6), 4.0 + rnd(0.4), -1 + rnd(2.4));
        root.add(sp);
        return { sp, x: sp.position.x, v: rnd(0.5) };
      });
      return (t) => {
        for (const n of nuvens) {
          n.sp.position.x = n.x + n.v * t;
          n.sp.scale.setScalar(1 + sai(fase(t, 0, 0.5)) * 1.3);
          n.sp.material.opacity = 0.85 * fase(t, 0, 0.35) * (1 - fase(t, 1.5, 0.5));
        }
      };
    }, 'furia', true);
    const n = Math.ceil(11 * qtd);
    for (let i = 0; i < n; i++) {
      const p = i === 0 ? c.ate : naArena(rnd(5), rnd(3.4));
      const d = 0.45 + i * 0.09;
      raio(c, V(p[0] + rnd(0.8), 4.4, p[1]), V(p[0], 0.1, p[1]), { cor: i % 3 ? 0x7dd3fc : 0xffd91a, larg: i === 0 ? 0.42 : 0.2, dur: 0.4, delay: d });
      estouro(c, p, { cor: 0xffe45e, cor2: 0xffffff, r: i === 0 ? 1.4 : 0.7, n: 7, delay: d + 0.02, forca: i % 3 === 0 ? 0.7 : 0 });
    }
  },

  // Chuva de Meteoros: um meteoro COLOSSAL esmaga o alvo, racha o chão e lança pedregulhos
  'mago-meteoro': (c) => {
    const { escala, qtd } = c.h.lotacao('meteoro', true);
    const R = 2.3 * escala;
    const [x, z] = c.ate;
    const QUEDA = 1.15;
    selo(c, c.ate, R * 1.3, 0xff5a1f, QUEDA + 0.1);
    c.h.criar(QUEDA + 2.4, 0, (root) => {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = V(p.getX(i), p.getY(i), p.getZ(i));
        v.multiplyScalar(1 + 0.22 * Math.sin(v.x * 5) * Math.sin(v.y * 4 + 1) * Math.sin(v.z * 6 + 2));
        p.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      const rocha = new THREE.Mesh(geo, solido(0x5a4037, 0x3a1204));
      const chama = new THREE.Mesh(c.h.esfera, c.h.fogoBase.clone());
      const u = chama.material.uniforms;
      chama.material.side = THREE.BackSide;
      u.uDeforma.value = 0.35;
      root.add(rocha, chama);
      const chao = c.h.chao('queimado');
      chao.position.set(x, 0.1, z);
      root.add(chao);
      const blocos = Array.from({ length: Math.ceil(34 * qtd) }, (_, i) => {
        const m = new THREE.Mesh(c.h.pedra, solido(i % 3 ? 0x5a4037 : 0x7a6a60, i % 4 === 0 ? 0x8a2b06 : 0x000000));
        m.visible = false;
        root.add(m);
        const a = Math.random() * Math.PI * 2;
        const f = 1 + Math.random() * 4;
        return { m, v: V(Math.cos(a) * f, 2.5 + Math.random() * 5, Math.sin(a) * f * 0.8), tam: i < 6 ? 0.35 + Math.random() * 0.2 : 0.08 + Math.random() * 0.14 };
      });
      const poeira = Array.from({ length: Math.ceil(22 * qtd) }, (_, i) => {
        const sp = c.h.fumaca(i % 2 ? 0x8a7260 : 0x3b302b);
        root.add(sp);
        const a = (i / 22) * Math.PI * 2;
        return { sp, d: V(Math.cos(a) * (2.5 + rnd(1)), 0.3 + Math.random() * 1.4, Math.sin(a) * (1.8 + rnd(0.6))) };
      });
      const ini = V(x - 6, 9.5, z - 3);
      const fim = V(x, R * 0.45, z);
      return (t) => {
        const q = clamp01(t / QUEDA);
        const d = t - QUEDA;
        rocha.position.lerpVectors(ini, fim, q * q);
        chama.position.copy(rocha.position);
        // depois do choque a rocha afunda rachando e desaparece
        const afunda = fase(d, 0.35, 0.7);
        rocha.position.y -= afunda * R * 1.3;
        rocha.rotation.set(t * 1.6 * (d < 0 ? 1 : 0.1), t * 1.1 * (d < 0 ? 1 : 0.1), 0);
        rocha.scale.setScalar(Math.max(0.001, R * (1 - afunda * 0.5)));
        rocha.visible = afunda < 1;
        chama.visible = d < 0;
        chama.scale.setScalar(R * 1.18);
        u.uT.value = t;
        u.uCauda.value.copy(ini).sub(fim).normalize().multiplyScalar(1.1);
        chao.scale.setScalar(sai(fase(d, 0, 0.2)) * R * 3.2);
        chao.material.opacity = d < 0 ? 0 : 1 - fase(d, 1.5, 0.9);
        for (const b of blocos) {
          const y = 0.4 + b.v.y * d - 5 * d * d;
          b.m.visible = d > 0 && y > 0.05 && d < 1.6;
          b.m.position.set(x + b.v.x * d, y, z + b.v.z * d);
          b.m.scale.setScalar(b.tam * escala);
          b.m.rotation.set(d * 7 + b.tam * 20, d * 5, 0);
        }
        const f = fase(d, 0, 1.8);
        for (const n of poeira) {
          n.sp.visible = d > 0;
          n.sp.position.set(x, 0.4, z).addScaledVector(n.d, sai(f) * escala);
          n.sp.scale.setScalar(1 + f * 2);
          n.sp.material.opacity = 0.85 * (1 - f);
        }
      };
    }, 'meteoro', true);
    estouro(c, c.ate, { cor: 0xff7a1a, cor2: 0xffd43b, r: R * 1.2, n: 30 * qtd, delay: QUEDA, forca: 1.6, fumaca: 0x4a342a });
    // meteoros menores completam a chuva
    for (let i = 0; i < Math.ceil(5 * qtd); i++) {
      const p = naArena(rnd(4.8), rnd(3.2));
      voar(c, {
        delay: 0.2 + i * 0.2, dur: 0.6, rastro: 0xff7a1a, cor2: 0xffd43b, fim: p, raio: 0.9, forca: 0.3, gira: 6,
        cabeca: () => {
          const m = new THREE.Mesh(c.h.pedra, solido(0x5a4037, 0xc2410c));
          m.scale.setScalar(0.38);
          return m;
        },
        caminho: (v, o) => o.set(p[0] - 4 * (1 - v * v), 0.3 + 7 * (1 - v * v), p[1]),
      });
    }
  },

  // Eclipse Vampírico: eclipse vermelho no céu e a vida escorre dos inimigos até o mago
  'mago-dreno': (c) => {
    const { escala, qtd } = c.h.lotacao('eclipse', true);
    c.h.criar(2.2, 0, (root) => {
      const lua = new THREE.Group();
      const disco = new THREE.Mesh(new THREE.CircleGeometry(1, 40), liso(0x0d0208));
      const coroa = new THREE.Mesh(new THREE.RingGeometry(1, 1.45, 48), new THREE.MeshBasicMaterial({ map: texVento(), color: 0xff1f4b, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      lua.add(disco, coroa);
      lua.position.set((c.de[0] + c.ate[0]) / 2, 3.6, (c.de[1] + c.ate[1]) / 2);
      lua.rotation.x = -0.6;
      root.add(lua);
      return (t) => {
        lua.scale.setScalar(Math.max(0.001, 1.3 * escala * sai(fase(t, 0, 0.5)) * (1 - fase(t, 1.8, 0.4))));
        coroa.rotation.z = -t * 3;
      };
    }, 'eclipse', true);
    const vitimas = [c.ate, naArena(c.ate[0] + 1.3, c.ate[1] + 1.4), naArena(c.ate[0] + 0.8, c.ate[1] - 1.5)];
    vitimas.forEach((p, i) => {
      selo(c, p, 0.9, 0xff1f4b, 1.6, 0.2 + i * 0.1);
      for (let k = 0; k < Math.ceil(6 * qtd); k++) {
        const curva = new THREE.CubicBezierCurve3(V(p[0], 1, p[1]), V(p[0] + rnd(1.5), 3.6, p[1] + rnd(1.5)), V(c.de[0] + rnd(1.5), 2.8, c.de[1] + rnd(1.5)), V(c.de[0], 1.2, c.de[1]));
        voar(c, {
          delay: 0.45 + i * 0.1 + k * 0.1, dur: 0.8, rastro: k % 2 ? 0xff1f4b : 0x7a0a2e, n: 10,
          cabeca: () => {
            const m = new THREE.Mesh(c.h.esfera, liso(0xff5c7a));
            m.scale.setScalar(0.14 * escala);
            return m;
          },
          caminho: (v, o) => curva.getPoint(suave(v), o),
        });
      }
      estouro(c, p, { cor: 0xff1f4b, cor2: 0x2a0012, r: 0.9, n: 10 * qtd, delay: 0.4 + i * 0.1, forca: i ? 0 : 0.8, fumaca: 0x4a0a1c });
    });
  },

  // Zero Absoluto: ondas de cristais gigantes brotam para fora e a neve cai
  'mago-nova': (c) => {
    const { escala, qtd } = c.h.lotacao('zero', true);
    const [x, z] = c.de;
    selo(c, c.de, 3.4 * escala, 0x9be8ff, 2.2);
    c.h.criar(2.6, 0.2, (root) => {
      const pontas = [0, 1, 2].flatMap((onda) => {
        const n = Math.ceil((7 + onda * 5) * Math.max(0.6, qtd));
        return Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2 + onda * 0.4;
          const r = (0.9 + onda * 1.15) * escala;
          const m = new THREE.Mesh(c.h.cristal, solido(i % 2 ? 0x8fd8ff : 0xe4f8ff, 0x1b5f8a));
          m.position.set(x + Math.cos(a) * r, 0, z + Math.sin(a) * r * 0.85);
          m.rotation.set(Math.sin(a) * 0.55, rnd(2), -Math.cos(a) * 0.55);
          root.add(m);
          return { m, atraso: onda * 0.18 + Math.random() * 0.06, alt: (0.8 + onda * 0.35 + rnd(0.2)) * escala };
        });
      });
      const neve = Array.from({ length: Math.ceil(60 * qtd) }, () => {
        const m = new THREE.Mesh(c.h.cristal, liso(0xffffff, 0.9));
        root.add(m);
        return { m, x: rnd(5.5), z: rnd(3.6), y: 2 + Math.random() * 3 };
      });
      return (t) => {
        const some = fase(t, 1.8, 0.6);
        for (const p of pontas) {
          const k = fase(t, p.atraso, 0.2);
          p.m.visible = k > 0;
          const mola = k * (1 + 0.5 * Math.sin(k * Math.PI));
          const w = 0.3 * escala * (1 - some);
          p.m.scale.set(w, Math.max(0.001, p.alt * mola * (1 - some)), w);
        }
        for (const n of neve) {
          n.m.position.set(n.x + Math.sin(t * 3 + n.y) * 0.3, Math.max(0.1, n.y - t * 1.8), n.z);
          n.m.scale.setScalar(0.05 * (1 - some) + 0.001);
        }
      };
    }, 'zero', true);
    for (let i = 0; i < 3; i++) estouro(c, c.de, { cor: 0xbfefff, cor2: 0xffffff, r: (1.4 + i * 0.9) * escala, n: 14 * qtd, delay: 0.22 + i * 0.18, forca: i === 0 ? 1 : 0, fumaca: 0xd8f4ff });
  },

  // Bombardeio Arcano: 7 torpedos sobem, param no ar e despencam um atrás do outro
  'mago-barrage': (c) => {
    const { escala, qtd } = c.h.lotacao('bombardeio', true);
    selo(c, c.de, 1.8 * escala, 0xc084fc, 1.4);
    const n = qtd < 0.6 ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const alto = V(c.de[0] + Math.cos(a) * 1.9, 3.3, c.de[1] + Math.sin(a) * 1.2);
      const p = i === 0 ? c.ate : naArena(c.ate[0] + rnd(1.7), c.ate[1] + rnd(1.5));
      voar(c, {
        delay: 0.05 + i * 0.05, dur: 1.0 + i * 0.07, rastro: i % 2 ? 0x38f2ff : 0xd86bff, cor2: 0xffffff, fim: p, raio: 1.2 * escala, forca: 0.5, n: 10, gira: 10,
        cabeca: () => {
          const g = new THREE.Group();
          g.add(new THREE.Mesh(new THREE.ConeGeometry(0.22 * escala, 0.9 * escala, 7), solido(0xf3e8ff, 0x7c3aed)));
          const anel = new THREE.Mesh(new THREE.TorusGeometry(0.24 * escala, 0.05, 6, 18), liso(0x38f2ff));
          anel.rotation.x = Math.PI / 2;
          anel.position.y = -0.2;
          g.add(anel);
          return g;
        },
        caminho: (v, o) => {
          if (v < 0.45) o.set(c.de[0], 1.2, c.de[1]).lerp(alto, sai(v / 0.45));
          else o.lerpVectors(alto, V(p[0], 0.8, p[1]), ((v - 0.45) / 0.55) ** 2.4);
        },
      });
    }
  },

  // Buraco Negro: singularidade enorme puxando pedaços da arena
  'mago-buraco-negro': (c) => {
    const { escala, qtd } = c.h.lotacao('singularidade', true);
    selo(c, c.ate, 3.0 * escala, 0xa855f7, 2.2);
    buracoNegro(c, c.ate, 2.0 * escala, 2.1, qtd, 'singularidade');
  },

  // Sobrecarga Infinita: 4 cometas giram em volta do mago acelerando e mergulham no alvo
  'mago-sobrecarga': (c) => {
    const { escala, qtd } = c.h.lotacao('sobrecarga', true);
    selo(c, c.de, 1.7 * escala, 0xffd43b, 1.5);
    const n = qtd < 0.6 ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const solta = 0.9 + i * 0.16;
      const dur = solta + 0.35;
      voar(c, {
        delay: 0, dur, rastro: i % 2 ? 0xffd43b : 0x38f2ff, cor2: 0xffffff, fim: c.ate, raio: 1.3 * escala, forca: 0.6, n: 14,
        cabeca: () => orbe(c, 0.36 * escala, 0xffffff, i % 2 ? 0xffc94d : 0x6fd8ff),
        caminho: (v, o) => {
          const t = v * dur;
          const gira = (s: number) => o.set(c.de[0] + Math.cos(a0 + s * s * 6) * 1.5, 1.3 + s * 1.2, c.de[1] + Math.sin(a0 + s * s * 6) * 1.1);
          gira(Math.min(t, solta));
          if (t > solta) o.lerp(V(c.ate[0], 0.9, c.ate[1]), ((t - solta) / 0.35) ** 2);
        },
      });
    }
  },

  // Inferno Arcano: colunas de fogo roxo e laranja irrompem sob os inimigos
  'mago-chamas': (c) => {
    const { escala, qtd } = c.h.lotacao('inferno', true);
    const alvos = [c.ate, ...Array.from({ length: qtd < 0.6 ? 2 : 4 }, (_, i) => naArena(c.ate[0] + rnd(2.8), c.ate[1] + (i % 2 ? 1.4 : -1.4) + rnd(0.5)))];
    alvos.forEach((p, i) => {
      const d = i * 0.16;
      selo(c, p, 1.1 * escala, 0xff5a1f, 1.3, d);
      c.h.criar(1.4, d + 0.35, (root) => {
        const colunas = [0, 1].map((k) => {
          const m = new THREE.Mesh(c.h.esfera, c.h.fogoBase.clone());
          m.material.uniforms.uDeforma.value = 0.45;
          m.material.uniforms.uCauda.value.set(0, 0.8, 0);
          m.material.depthWrite = false;
          root.add(m);
          return { m, k };
        });
        const chao = c.h.chao('queimado');
        chao.position.set(p[0], 0.08 + i * 0.004, p[1]);
        root.add(chao);
        return (t) => {
          const sobe = sai(fase(t, 0, 0.25));
          const some = fase(t, 0.8, 0.6);
          for (const { m, k } of colunas) {
            const h = (k ? 1.0 : 1.7) * escala * sobe;
            const w = (k ? 0.75 : 0.5) * escala * (1 - some * 0.6);
            m.position.set(p[0], h * 0.8, p[1]);
            m.scale.set(w, Math.max(0.001, h), w);
            m.material.uniforms.uT.value = t * (1.6 + k) + i;
            m.material.uniforms.uCorte.value = some * 0.9;
          }
          chao.scale.setScalar(2.4 * escala * sobe);
          chao.material.opacity = 1 - some;
        };
      });
      estouro(c, p, { cor: 0xff7a1a, cor2: 0xc084fc, r: 1.1 * escala, n: 12 * qtd, delay: d + 0.36, forca: i ? 0.3 : 1, fumaca: 0x3a1c3f });
    });
  },

  // Corrente Elétrica: um raio grosso salta por 5 pontos deixando esferas que ligam a corrente
  'mago-corrente': (c) => {
    const { escala, qtd } = c.h.lotacao('corrente', true);
    const elos: Ponto[] = [c.de, c.ate];
    for (let i = 0; i < 4; i++) elos.push(naArena(c.ate[0] + rnd(2.6), c.ate[1] + rnd(2.4)));
    elos.slice(1).forEach((p, i) => {
      const a = V(elos[i][0], 1.3, elos[i][1]);
      const b = V(p[0], 1.3, p[1]);
      const d = 0.2 + i * 0.15;
      raio(c, a, b, { cor: 0x38c8ff, larg: (i ? 0.22 : 0.34) * escala, dur: 1.2 - i * 0.12, delay: d });
      c.h.criar(1.2 - i * 0.12, d, (root) => {
        const bola = orbe(c, 0.42 * escala, 0xffffff, 0x7dd3fc);
        bola.position.copy(b);
        root.add(bola);
        return (t) => {
          bola.rotation.set(t * 9, t * 13, 0);
          bola.scale.setScalar(Math.max(0.001, sai(fase(t, 0, 0.12)) * (1 - fase(t, 0.7 - i * 0.1, 0.4))));
        };
      });
      estouro(c, p, { cor: 0x7dd3fc, cor2: 0xffffff, r: (i ? 0.8 : 1.5) * escala, n: 9 * qtd, delay: d + 0.02, forca: i ? 0.2 : 1 });
    });
  },

  // Barreira Arcana: placas hexagonais fecham uma redoma no mago e disparam no inimigo
  'mago-escudo-arcano': (c) => {
    const { escala } = c.h.lotacao('barreira', true);
    const [x, z] = c.de;
    selo(c, c.de, 2.0 * escala, 0x7dd3fc, 1.8);
    c.h.criar(2.0, 0, (root) => {
      const redoma = new THREE.Group();
      redoma.position.set(x, 0.9, z);
      root.add(redoma);
      const dirs = new THREE.IcosahedronGeometry(1, 1).attributes.position;
      const vistos = new Set<string>();
      const placas: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; d: THREE.Vector3 }[] = [];
      for (let i = 0; i < dirs.count; i++) {
        const d = V(dirs.getX(i), dirs.getY(i), dirs.getZ(i));
        const k = `${d.x.toFixed(2)},${d.y.toFixed(2)},${d.z.toFixed(2)}`;
        if (vistos.has(k) || d.y < -0.35) continue;
        vistos.add(k);
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 6), liso(placas.length % 2 ? 0x7dd3fc : 0xc9b6ff, 0.5));
        m.material.side = THREE.DoubleSide;
        m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true })));
        redoma.add(m);
        placas.push({ m, d });
      }
      return (t) => {
        const some = fase(t, 1.5, 0.5);
        redoma.rotation.y = t * 1.8;
        placas.forEach(({ m, d }, i) => {
          const k = sai(fase(t, i * 0.012, 0.35));
          m.position.copy(d).multiplyScalar((1.5 + (1 - k) * 2.5 + some) * escala);
          m.lookAt(redoma.getWorldPosition(new THREE.Vector3()));
          m.scale.setScalar(Math.max(0.001, k * escala));
          m.material.opacity = 0.5 * k * (1 - some);
        });
      };
    }, 'barreira', true);
    const a = V(x, 3.0, z);
    raio(c, a, V(c.ate[0], 0.8, c.ate[1]), { cor: 0xa78bfa, larg: 0.4 * escala, dur: 0.5, delay: 0.75 });
    estouro(c, c.ate, { cor: 0xa78bfa, cor2: 0xffffff, r: 1.4 * escala, n: 16, delay: 0.77, forca: 1 });
  },
};
