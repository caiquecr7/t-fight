// Skills do Tanque: pedra, escudo, gelo e trovão. Base: pequenas. Super: gigantes. Só visual.

import * as THREE from 'three';
import { fase, rnd, sai, suave } from './heroFx';
import { estouro, naArena, raio, selo, voar } from './heroMago';
import { apagar, contorno, metal, noite, tinta } from './heroAssassino';
import { aura, corrente, domo, escudo, estacas, lado, martelo, onda, punho, queda, V, type Skill, type Ctx } from './heroComum';

const AZUL = 0x60a5fa;
const PEDRA = 0x8d6e53;

const pedregulho = (cor = PEDRA) => () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(1), metal(cor)));
  contorno(g, 0xffd8a8, 1.06);
  return g;
};

/** Escudo(s) grande(s) que sobem na frente de alguém. */
function guarda(c: Ctx, p: readonly [number, number], cor: number, borda: number, tam: number, dur: number, delay = 0) {
  c.h.criar(dur, delay, (root) => {
    const e = escudo(cor, borda);
    root.add(e);
    return (t) => {
      e.position.set(p[0], 0.4 + sai(fase(t, 0, 0.25)) * 1.0, p[1] + 0.9);
      e.scale.setScalar(Math.max(0.001, tam * sai(fase(t, 0, 0.2))));
      apagar(e, 1 - fase(t, dur - 0.3, 0.3));
    };
  });
}

/** Muro de blocos que se ergue em arco. */
function muro(c: Ctx, p: readonly [number, number], r: number, n: number, tam: number, dur: number, delay: number, chave: string, grande = false) {
  c.h.criar(dur, delay, (root) => {
    const bs = Array.from({ length: Math.ceil(n) }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.5, 0.35), metal(0x64748b)));
      const runa = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), tinta(0x38f2ff));
      runa.position.z = 0.22;
      g.add(runa);
      g.rotation.y = -a + Math.PI / 2;
      root.add(g);
      return { g, a, d: i * 0.025 };
    });
    return (t) => {
      for (const b of bs) {
        const u = sai(fase(t, b.d, 0.3)) * (1 - fase(t, dur - 0.35, 0.35));
        b.g.position.set(p[0] + Math.cos(b.a) * r, -0.9 * tam + 1.6 * tam * u, p[1] + Math.sin(b.a) * r * 0.8);
        b.g.scale.setScalar(tam);
      }
    };
  }, chave, grande);
}

export const TANQUE_BASE: Record<string, Skill> = {
  'hb-tan-bastiao': (c) => {
    const { escala } = c.h.lotacao('bastiao');
    domo(c, c.de, 0.95 * escala, AZUL, 1.3);
    onda(c, c.de, 1.8 * escala, AZUL, 0.25);
    estacas(c, c.de, { cor: PEDRA, r: 1.0 * escala, n: 7, alt: 0.6, delay: 0.25 });
  },
  'hb-tan-provocar': (c) => {
    aura(c, c.de, 0xff4d4f, 0.7, 1.2);
    [0, 1].forEach((i) => onda(c, c.de, 2.4, 0xff4d4f, i * 0.2));
    c.pts.slice(0, 3).forEach((p) => corrente(c, p, c.de, 0xff8787, 0.25, 0.7, 0.7));
    guarda(c, c.de, 0xef4444, 0xfacc15, 0.55, 1.1, 0.1);
  },
  'hb-tan-abalo': (c) => {
    const { escala } = c.h.lotacao('abalo');
    queda(c, c.de, { obj: () => punho(0xa8826a), tam: 0.75 * escala, alt: 3, fim: 0.7, segura: 0.3, fica: 0.3, cor: PEDRA, cor2: 0xffd8a8, raio: 1.0 * escala, forca: 0.4 });
    estacas(c, c.de, { cor: PEDRA, r: 1.0 * escala, n: 8, alt: 0.9, delay: 0.46 });
    estacas(c, c.de, { cor: 0x6b4f3f, r: 1.8 * escala, n: 11, alt: 0.6, delay: 0.58 });
  },
  'hb-tan-guarda': (c) => {
    const { escala } = c.h.lotacao('guarda');
    guarda(c, c.de, 0x22c55e, 0xfacc15, 0.75 * escala, 1.3);
    c.pts.slice(0, 3).forEach((p, i) => {
      corrente(c, c.de, p, 0x86efac, 0.15, 0.8, 0.6);
      guarda(c, p, 0x22c55e, 0xbbf7d0, 0.45 * escala, 0.9, 0.3 + i * 0.05);
    });
    estacas(c, c.de, { cor: 0x3f6212, r: 0.8, n: 8, alt: 0.6, delay: 0.2 });
  },
  'hb-tan-cabecada': (c) => {
    voar(c, {
      delay: 0, dur: 0.4, rastro: 0xffd8a8, n: 14, gira: 8,
      cabeca: () => {
        const p = pedregulho()();
        p.scale.setScalar(0.42);
        return p;
      },
      caminho: (v, o) => o.set(c.de[0] + (c.ate[0] - c.de[0]) * v * v, 1.0 + Math.sin(v * Math.PI) * 0.6, c.de[1] + (c.ate[1] - c.de[1]) * v * v + 0.4),
    });
    estouro(c, c.ate, { cor: PEDRA, cor2: 0xffd43b, r: 0.95, n: 14, delay: 0.4, forca: 0.4 });
    c.h.criar(0.9, 0.45, (root) => {
      const es = [0, 1, 2].map(() => {
        const m = new THREE.Mesh(c.h.cristal, tinta(0xffe066, 1, true));
        root.add(m);
        return m;
      });
      return (t) => es.forEach((m, i) => {
        const a = (i / 3) * Math.PI * 2 + t * 7;
        m.position.set(c.ate[0] + Math.cos(a) * 0.55, 2.1, c.ate[1] + Math.sin(a) * 0.4 + 0.4);
        m.scale.set(0.16, 0.16, 0.16);
      });
    });
  },
  'hb-tan-escudada': (c) => {
    const b = c.pts[1] ?? c.ate;
    const curva = new THREE.CatmullRomCurve3([V(c.de[0], 1.2, c.de[1] + 0.4), V((c.de[0] + c.ate[0]) / 2, 1.9, (c.de[1] + c.ate[1]) / 2 + 1), V(c.ate[0], 1.1, c.ate[1] + 0.5), V(b[0], 1.1, b[1] + 0.5)]);
    voar(c, {
      delay: 0, dur: 0.75, rastro: AZUL, n: 10, gira: 0,
      cabeca: () => {
        const g = new THREE.Group();
        const e = escudo();
        e.scale.setScalar(0.65);
        e.children[0].onBeforeRender = () => (e.rotation.z = performance.now() / 60);
        g.add(e);
        return g;
      },
      caminho: (v, o) => curva.getPoint(v, o),
    });
    estouro(c, c.ate, { cor: AZUL, cor2: 0xffffff, r: 0.75, n: 9, delay: 0.5, forca: 0.25 });
    estouro(c, b, { cor: AZUL, cor2: 0xffffff, r: 0.55, n: 6, delay: 0.75 });
    domo(c, c.de, 0.8, AZUL, 0.8, 0.5);
  },
  'hb-tan-martelo': (c) => {
    const { escala } = c.h.lotacao('martelo');
    queda(c, c.ate, { obj: () => martelo(), tam: 0.75 * escala, alt: 3.4, fim: 0.7, segura: 0.4, fica: 0.35, incl: Math.PI, cor: 0x38bdf8, raio: 1.0 * escala, forca: 0.4 });
    raio(c, V(c.ate[0], 5, c.ate[1] + 0.8), V(c.ate[0], 0.3, c.ate[1] + 0.8), { cor: 0x38bdf8, larg: 0.22, dur: 0.35, delay: 0.54 });
  },
  'hb-tan-represalia': (c) => {
    estacas(c, c.de, { cor: 0xb91c1c, brilho: 0x450a0a, r: 0.75, n: 10, alt: 1.1, dur: 1.4 });
    aura(c, c.de, 0xff6b6b, 0.75, 1.3);
    queda(c, c.ate, { obj: () => punho(0xfca5a5), tam: 0.6, alt: 2.8, fim: 1.3, segura: 0.3, fica: 0.3, cor: 0xff6b6b, raio: 0.7, forca: 0.25 });
  },
  'hb-tan-corrente': (c) => {
    corrente(c, c.de, c.ate, 0xfbbf24, 0, 0.55, 1.2);
    // gancho puxando o alvo de volta
    voar(c, {
      delay: 0.3, dur: 0.35, rastro: 0xfbbf24, n: 10, gira: 10,
      cabeca: () => new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.09, 6, 16, 4.7), metal(0xfbbf24)),
      caminho: (v, o) => o.set(c.ate[0] + (c.de[0] - c.ate[0]) * 0.65 * v, 1.0, c.ate[1] + (c.de[1] - c.ate[1]) * 0.65 * v + 0.5),
    });
    estouro(c, naArena(c.de[0] + (c.ate[0] - c.de[0]) * 0.35, c.de[1] + (c.ate[1] - c.de[1]) * 0.35), { cor: 0xfbbf24, cor2: 0xffffff, r: 0.85, n: 11, delay: 0.65, forca: 0.35 });
    domo(c, c.de, 0.75, 0xfbbf24, 0.7, 0.65);
  },
  'hb-tan-muralha': (c) => {
    const { escala } = c.h.lotacao('muralha');
    muro(c, c.de, 1.3 * escala, 9, 0.55, 1.5, 0, 'muralha');
    selo(c, c.de, 1.5 * escala, 0x38f2ff, 1.4);
    onda(c, c.de, 2.0 * escala, 0x38f2ff, 0.35);
  },
};

export const TANQUE_SUPER: Record<string, Skill> = {
  // Fortaleza: um escudo colossal crava na frente e um domo cobre
  'tan-bastiao': (c) => {
    const { escala, qtd } = c.h.lotacao('fortaleza', true);
    noite(c, 2.4);
    queda(c, naArena(c.de[0], c.de[1] + 0.2), { obj: () => { const e = escudo(); contorno(e, 0xdbeafe, 1.08); return e; }, tam: 2.4 * escala, alt: 5.5, fim: 2.0, segura: 0.55, cai: 0.18, fica: 1.2, cor: AZUL, raio: 2.4 * escala, forca: 1.6, grande: true, chave: 'fortaleza' });
    domo(c, c.de, 2.6 * escala, AZUL, 1.8, 0.75, 'fortaleza', true);
    onda(c, c.de, 4.5 * escala, AZUL, 0.75, 0.9);
    estacas(c, c.de, { cor: PEDRA, r: 2.2 * escala, n: 14 * qtd, alt: 1.0, delay: 0.75 });
  },
  // Terremoto: o chão inteiro se parte e chovem pedras
  'tan-terremoto': (c) => {
    const { escala, qtd } = c.h.lotacao('terremoto', true);
    noite(c, 2.6);
    [1.0, 2.0, 3.1].forEach((r, i) => {
      estacas(c, c.ate, { cor: i % 2 ? 0x6b4f3f : PEDRA, r: r * escala, n: (6 + i * 5) * qtd, alt: 1.6 - i * 0.3, delay: 0.3 + i * 0.22, dur: 1.5, chave: 'terremoto', grande: true });
      onda(c, c.ate, (r + 0.8) * escala, 0xffa94d, 0.3 + i * 0.22);
    });
    for (let i = 0; i < Math.ceil(7 * qtd); i++) {
      const p = naArena(c.ate[0] + rnd(3.2), c.ate[1] + rnd(2.4));
      queda(c, p, { obj: pedregulho(), tam: (0.45 + Math.random() * 0.35) * escala, delay: 0.3 + i * 0.13, alt: 5.5, fim: 0.3, segura: 0.1, cai: 0.35, fica: 0.3, gira: 6, cor: PEDRA, cor2: 0xffd8a8, raio: 0.9, forca: i % 3 === 0 ? 1.2 : 0 });
    }
  },
  // Espinhos: uma flor de lâminas gigantes brota em volta
  'tan-espinhos': (c) => {
    const { escala, qtd } = c.h.lotacao('espinheiro', true);
    noite(c, 2.6);
    estacas(c, c.de, { cor: 0x4d7c0f, brilho: 0x1a2e05, r: 1.3 * escala, n: 12 * qtd, alt: 2.4, delay: 0.2, dur: 2.2, chave: 'espinheiro', grande: true });
    estacas(c, c.de, { cor: 0xbe123c, brilho: 0x4c0519, r: 2.4 * escala, n: 18 * qtd, alt: 1.5, delay: 0.45, dur: 1.9 });
    domo(c, c.de, 1.9 * escala, 0x84cc16, 2.2, 0.3, 'espinheiro', true);
    estouro(c, c.de, { cor: 0x84cc16, cor2: 0xbe123c, r: 2.2 * escala, n: 24 * qtd, delay: 0.55, forca: 1.4 });
  },
  // Muralha do time: muro enorme de pedra rúnica
  'tan-muralha': (c) => {
    const { escala, qtd } = c.h.lotacao('cidadela', true);
    noite(c, 2.6);
    selo(c, c.de, 3.4 * escala, 0x38f2ff, 2.4);
    muro(c, c.de, 2.7 * escala, 16 * Math.max(0.6, qtd), 1.25 * escala, 2.4, 0.2, 'cidadela', true);
    domo(c, c.de, 3.2 * escala, 0x38f2ff, 1.8, 0.7, 'cidadela', true);
    onda(c, c.de, 6 * escala, 0x38f2ff, 0.7, 1.0);
    estouro(c, c.de, { cor: 0x38f2ff, cor2: 0xffffff, r: 2.0 * escala, n: 20 * qtd, delay: 0.55, forca: 1.3 });
  },
  // Regeneração: uma árvore de vida cresce sobre ele
  'tan-regeneracao': (c) => {
    const { escala, qtd } = c.h.lotacao('arvore', true);
    noite(c, 2.6);
    selo(c, c.de, 2.4 * escala, 0x4ade80, 2.4);
    c.h.criar(2.5, 0.1, (root) => {
      const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 2.6, 9), metal(0x92400e));
      const copa = Array.from({ length: Math.ceil(9 * Math.max(0.5, qtd)) }, (_, i) => {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), metal(i % 2 ? 0x22c55e : 0x86efac));
        root.add(m);
        const a = (i / 9) * Math.PI * 2;
        return { m, x: Math.cos(a) * (i % 3 === 0 ? 0.4 : 1.3), y: 3.0 + Math.sin(a * 2) * 0.5, z: Math.sin(a) * 0.7, d: 0.35 + i * 0.05 };
      });
      root.add(tronco);
      return (t) => {
        const g = sai(fase(t, 0, 0.5));
        const some = 1 - fase(t, 1.9, 0.6);
        tronco.position.set(c.de[0], 1.3 * g * escala, c.de[1] - 0.7);
        tronco.scale.set(escala, Math.max(0.001, g * escala), escala);
        tronco.material.opacity = some;
        for (const f of copa) {
          f.m.position.set(c.de[0] + f.x * escala, f.y * escala, c.de[1] - 0.7 + f.z);
          f.m.scale.setScalar(Math.max(0.001, sai(fase(t, f.d, 0.3)) * escala * (1 + Math.sin(t * 6 + f.d * 9) * 0.05)));
          f.m.material.opacity = some;
        }
      };
    }, 'arvore', true);
    [0.5, 1.0, 1.5].forEach((d) => aura(c, c.de, 0x4ade80, 1.4 * escala, 1.0, d));
    estouro(c, c.de, { cor: 0x4ade80, cor2: 0xecfccb, r: 2.2 * escala, n: 22 * qtd, delay: 0.7, forca: 1.1 });
  },
  // Impacto: um meteoro de ferro (âncora) despenca
  'tan-impacto': (c) => {
    const { escala, qtd } = c.h.lotacao('ancora', true);
    noite(c, 2.4);
    selo(c, c.ate, 2.6 * escala, 0xffa94d, 1.4);
    const ancora = () => {
      const g = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, y: number, rz = 0) => {
        const m = new THREE.Mesh(geo, metal(0x64748b));
        m.position.y = y;
        m.rotation.z = rz;
        g.add(m);
      };
      add(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 9), 0);
      add(new THREE.TorusGeometry(0.4, 0.12, 7, 18), 1.55);
      add(new THREE.BoxGeometry(1.4, 0.22, 0.3), 0.8);
      add(new THREE.TorusGeometry(1.05, 0.2, 7, 24, Math.PI), -0.35, Math.PI);
      contorno(g, 0xffd43b, 1.1);
      return g;
    };
    queda(c, c.ate, { obj: ancora, tam: 1.6 * escala, alt: 6, fim: 1.9, segura: 0.65, cai: 0.2, fica: 0.9, gira: 5, cor: 0xffa94d, raio: 2.8 * escala, forca: 1.8, grande: true, chave: 'ancora' });
    onda(c, c.ate, 5 * escala, 0xffa94d, 0.85, 0.9);
    estacas(c, c.ate, { cor: PEDRA, r: 1.8 * escala, n: 14 * qtd, alt: 1.3, delay: 0.85 });
  },
  // Ira do Colosso: dois punhos de magma se chocam
  'tan-ira-colosso': (c) => {
    const { escala, qtd } = c.h.lotacao('punhos', true);
    noite(c, 2.2);
    c.h.criar(1.8, 0.05, (root) => {
      const ps = [-1, 1].map((l) => {
        const p = punho(0xff6b35);
        p.rotation.z = -l * 1.57;
        root.add(p);
        return { p, l };
      });
      return (t) => {
        const bate = fase(t, 0.75, 0.18) ** 2;
        for (const { p, l } of ps) {
          p.position.set(c.de[0] + l * (3.2 - 2.4 * bate + Math.sin(fase(t, 0.3, 0.45) * Math.PI) * 0.6), 1.5, c.de[1] + 0.9);
          p.scale.setScalar(Math.max(0.001, 1.5 * escala * sai(fase(t, 0, 0.3))));
          apagar(p, 1 - fase(t, 1.3, 0.5));
        }
      };
    }, 'punhos', true);
    estouro(c, c.de, { cor: 0xff6b35, cor2: 0xffd43b, r: 2.6 * escala, n: 34 * qtd, delay: 0.95, forca: 1.7, fumaca: 0x3b2a22 });
    onda(c, c.de, 4 * escala, 0xff6b35, 0.95);
    domo(c, c.de, 1.4 * escala, 0xff922b, 1.0, 1.0);
  },
  // Prisão Glacial: um iceberg fecha sobre os inimigos
  'tan-prisao-glacial': (c) => {
    const { escala, qtd } = c.h.lotacao('iceberg', true);
    noite(c, 2.6);
    c.h.criar(2.6, 0.2, (root) => {
      const chao = c.h.chao('gelo');
      chao.position.set(c.ate[0], 0.08, c.ate[1]);
      root.add(chao);
      return (t) => {
        chao.scale.setScalar(Math.max(0.001, 7 * escala * sai(fase(t, 0, 0.5))));
        chao.material.opacity = 1 - fase(t, 1.9, 0.7);
      };
    }, 'iceberg', true);
    estacas(c, c.ate, { cor: 0xbae6fd, brilho: 0x1c6ea4, r: 2.4 * escala, n: 16 * qtd, alt: 2.2, delay: 0.45, dur: 1.9 });
    c.h.criar(2.0, 0.7, (root) => {
      const bloco = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), tinta(0x93c5fd, 0.55));
      const arestas = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 0)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true }));
      root.add(bloco, arestas);
      return (t) => {
        const g = sai(fase(t, 0, 0.2));
        const quebra = fase(t, 1.4, 0.15);
        for (const m of [bloco, arestas]) {
          m.position.set(c.ate[0], 1.5, c.ate[1] + 0.4);
          m.scale.set(1.8 * escala * g + 0.001, 2.2 * escala * g + 0.001, 1.6 * escala * g + 0.001);
          m.visible = quebra < 1;
        }
      };
    }, 'iceberg', true);
    estouro(c, c.ate, { cor: 0xbae6fd, cor2: 0xffffff, r: 1.6 * escala, n: 16 * qtd, delay: 0.7, forca: 1.2 });
    estouro(c, c.ate, { cor: 0xbae6fd, cor2: 0xffffff, r: 2.6 * escala, n: 30 * qtd, delay: 2.1, forca: 0.9 });
  },
  // Sorvedouro Vampírico: buraco de sangue puxa a vida dos inimigos
  'tan-vampiro': (c) => {
    const { escala, qtd } = c.h.lotacao('vampiro', true);
    noite(c, 2.5);
    selo(c, c.ate, 2.8 * escala, 0xbe123c, 2.2);
    c.h.tornado({ de: c.ate, ate: c.ate, escala: 1.2 * escala, cor: 0xfb7185, dur: 1.7, delay: 0.1 });
    c.h.criar(2.2, 0.4, (root) => {
      const gotas = Array.from({ length: Math.ceil(36 * qtd) }, (_, i) => {
        const m = new THREE.Mesh(c.h.esfera, tinta(i % 3 ? 0xf43f5e : 0x9f1239));
        root.add(m);
        return { m, d: Math.random() * 1.1, dx: rnd(1.4), dz: rnd(1.0), h: 1 + Math.random() * 2 };
      });
      return (t) => {
        for (const g of gotas) {
          const u = suave(fase(t, g.d, 0.8));
          g.m.visible = u > 0 && u < 1;
          g.m.position.set(c.ate[0] + g.dx + (c.de[0] - c.ate[0] - g.dx) * u, 0.8 + Math.sin(u * Math.PI) * g.h, c.ate[1] + g.dz + (c.de[1] - c.ate[1] - g.dz) * u);
          g.m.scale.setScalar(0.17 * escala);
        }
      };
    }, 'vampiro', true);
    estouro(c, c.ate, { cor: 0xf43f5e, cor2: 0x4c0519, r: 2.2 * escala, n: 22 * qtd, delay: 0.5, forca: 1.3, fumaca: 0x4c0519 });
    domo(c, c.de, 1.5 * escala, 0xf43f5e, 1.2, 1.4);
  },
  // Grito de Guerra do time: estandarte gigante crava no chão
  'tan-grito-guerra': (c) => {
    const { escala, qtd } = c.h.lotacao('estandarte', true);
    noite(c, 2.4);
    const estandarte = () => {
      const g = new THREE.Group();
      const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), metal(0x92400e));
      const pano = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.4), tinta(0xdc2626));
      pano.position.set(0.95, 0.9, 0);
      const simbolo = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), tinta(0xfacc15));
      simbolo.position.set(0.95, 0.9, 0.1);
      const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 4), metal(0xfacc15));
      ponta.position.y = 2.05;
      g.add(haste, pano, simbolo, ponta);
      return g;
    };
    queda(c, c.de, { obj: estandarte, tam: 1.35 * escala, alt: 5.5, fim: 2.3, segura: 0.45, cai: 0.16, fica: 1.4, cor: 0xfacc15, cor2: 0xdc2626, raio: 1.8 * escala, forca: 1.4, grande: true, chave: 'estandarte' });
    [0.62, 0.92, 1.22].forEach((d) => onda(c, c.de, 6 * escala, 0xfacc15, d, 0.9));
    aura(c, c.de, 0xfacc15, 1.5 * escala, 1.6, 0.62);
    estacas(c, c.de, { cor: 0xfacc15, brilho: 0x854d0e, r: 1.6 * escala, n: 10 * qtd, alt: 0.8, delay: 0.62 });
  },
  // Martelo do Trovão: o martelo dos deuses e raios em volta
  'tan-martelo-trovao': (c) => {
    const { escala, qtd } = c.h.lotacao('mjolnir', true);
    noite(c, 2.6);
    selo(c, c.ate, 2.4 * escala, 0x38bdf8, 1.6);
    queda(c, c.ate, { obj: () => { const m = martelo(); contorno(m, 0xe0f2fe, 1.1); return m; }, tam: 1.9 * escala, alt: 5.5, fim: 1.6, segura: 0.7, cai: 0.16, fica: 0.9, gira: 9, incl: Math.PI + 0.2 * lado(c.ate[0]), cor: 0x38bdf8, raio: 2.4 * escala, forca: 1.7, grande: true, chave: 'mjolnir' });
    for (let i = 0; i < Math.ceil(4 * qtd) + 1; i++) {
      const p = i ? naArena(c.ate[0] + rnd(3), c.ate[1] + rnd(2.2)) : c.ate;
      raio(c, V(p[0] + rnd(0.8), 6, p[1] + 0.6), V(p[0], 0.2, p[1] + 0.6), { cor: 0x38bdf8, larg: i ? 0.25 : 0.5, dur: 0.45, delay: 0.86 + i * 0.13 });
      if (i) estouro(c, p, { cor: 0x38bdf8, cor2: 0xffffff, r: 0.9, n: 9, delay: 0.86 + i * 0.13 });
    }
    domo(c, c.de, 1.4 * escala, 0x38bdf8, 1.2, 0.9);
    aura(c, c.de, 0x38bdf8, 0.9, 1.2, 0.9);
  },
};
