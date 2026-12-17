// Skills do Curandeiro: luz, asas, flores e água. Base: pequenas. Super: gigantes. Só visual.

import * as THREE from 'three';
import { fase, rnd, sai } from './heroFx';
import { estouro, naArena, raio, selo, voar } from './heroMago';
import { apagar, chapa, contorno, metal, noite, tinta } from './heroAssassino';
import { aura, corrente, domo, escudo, estacas, lado, onda, queda, V, type Skill, type Ctx } from './heroComum';

type P = readonly [number, number];
const OURO = 0xffe066;
const VERDE = 0x69f0ae;
const CEU = 0x74c0fc;

/** Cruzes de cura subindo. */
function cruzes(c: Ctx, p: P, cor: number, n: number, r: number, delay = 0, tam = 1) {
  c.h.criar(1.3, delay, (root) => {
    const its = Array.from({ length: Math.ceil(n) }, (_, i) => {
      const g = new THREE.Group();
      const mat = tinta(i % 3 ? cor : 0xffffff, 1, true);
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.11), mat), new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.34), mat));
      root.add(g);
      return { g, mat, x: rnd(r), z: rnd(r * 0.6), d: Math.random() * 0.4 };
    });
    return (t) => {
      for (const k of its) {
        const u = fase(t, k.d, 0.85);
        k.g.visible = u > 0 && u < 1;
        k.g.position.set(p[0] + k.x, 0.5 + u * 2.2, p[1] + k.z + 0.4);
        k.g.scale.setScalar(tam * sai(Math.min(1, u * 4)));
        k.mat.opacity = 1 - fase(u, 0.6, 0.4);
      }
    };
  });
}

/** Coluna de luz do céu. */
function pilar(c: Ctx, p: P, cor: number, r: number, dur: number, delay = 0, chave = '', grande = false) {
  c.h.criar(dur, delay, (root) => {
    const mk = (k: number, op: number, co: number) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r * k, r * k, 9, 20, 1, true), tinta(co, op));
      m.position.set(p[0], 4.5, p[1]);
      root.add(m);
      return { m, op };
    };
    const camadas = [mk(1, 0.35, cor), mk(0.6, 0.55, cor), mk(0.25, 0.95, 0xffffff)];
    return (t) => {
      const abre = sai(fase(t, 0, 0.18));
      const some = 1 - fase(t, dur - 0.35, 0.35);
      for (const k of camadas) {
        k.m.scale.set(abre * (1 + Math.sin(t * 25) * 0.04), 1, abre);
        k.m.material.opacity = k.op * some;
      }
    };
  }, chave, grande);
}

/** Par de asas de penas batendo. */
function asas(c: Ctx, p: P, tam: number, cor: number, dur: number, delay = 0, chave = '', grande = false) {
  c.h.criar(dur, delay, (root) => {
    const lados = [-1, 1].map((l) => {
      const g = new THREE.Group();
      for (let i = 0; i < 7; i++) {
        const pena = new THREE.Mesh(chapa([[0, 0], [0.35, 0.16], [1.5 - i * 0.1, 0], [0.35, -0.16]], 0.03), tinta(i % 2 ? cor : 0xffffff, 0.96));
        pena.rotation.z = 0.95 - i * 0.28;
        pena.position.z = -i * 0.02;
        g.add(pena);
      }
      const eixo = new THREE.Group();
      eixo.scale.x = l;
      eixo.add(g);
      root.add(eixo);
      return { g, eixo, l };
    });
    return (t) => {
      const e = Math.max(0.001, tam * sai(fase(t, 0, 0.35)));
      for (const k of lados) {
        k.eixo.position.set(p[0] + k.l * 0.25 * e, 1.7 + Math.sin(t * 5) * 0.1, p[1] - 0.3);
        k.eixo.scale.set(k.l * e, e, e);
        k.g.rotation.z = Math.sin(t * 7) * 0.22;
        apagar(k.g, 0.96 * (1 - fase(t, dur - 0.4, 0.4)));
      }
    };
  }, chave, grande);
}

/** Flor que desabrocha no chão. */
function flor(c: Ctx, p: P, tam: number, cor: number, dur: number, delay = 0) {
  c.h.criar(dur, delay, (root) => {
    const g = new THREE.Group();
    const petalas = Array.from({ length: 8 }, (_, i) => {
      const eixo = new THREE.Group();
      eixo.rotation.y = (i / 8) * Math.PI * 2;
      const m = new THREE.Mesh(chapa([[0, 0], [0.35, 0.3], [0.5, 1], [0, 1.4], [-0.5, 1], [-0.35, 0.3]], 0.04), metal(i % 2 ? cor : 0xffc9de));
      eixo.add(m);
      g.add(eixo);
      return m;
    });
    const miolo = new THREE.Mesh(c.h.esfera, tinta(OURO));
    miolo.scale.setScalar(0.3);
    miolo.position.y = 0.25;
    g.add(miolo);
    g.position.set(p[0], 0.12, p[1]);
    root.add(g);
    return (t) => {
      const abre = sai(fase(t, 0.05, 0.6));
      for (const m of petalas) m.rotation.x = 0.15 + abre * 1.05;
      g.scale.setScalar(Math.max(0.001, tam * sai(fase(t, 0, 0.3))));
      g.rotation.y = t * 0.7;
      apagar(g, 1 - fase(t, dur - 0.4, 0.4));
    };
  });
}

/** Chuva de gotas de luz sobre uma área. */
function chuva(c: Ctx, p: P, r: number, n: number, cor: number, dur: number, delay = 0, chave = '', grande = false) {
  c.h.criar(dur, delay, (root) => {
    const gotas = Array.from({ length: Math.ceil(n) }, (_, i) => {
      const m = new THREE.Mesh(c.h.cristal, tinta(i % 4 ? cor : 0xffffff));
      m.scale.set(0.07, 0.3, 0.07);
      root.add(m);
      return { m, x: rnd(r), z: rnd(r * 0.7), f: Math.random() };
    });
    const nuvens = Array.from({ length: 6 }, (_, i) => {
      const s = c.h.fumaca(0xe7f5ff);
      s.position.set(p[0] + (i - 2.5) * r * 0.3, 3.6 + (i % 2) * 0.25, p[1]);
      s.scale.setScalar(r * 0.7);
      root.add(s);
      return s;
    });
    return (t) => {
      const some = fase(t, 0, 0.2) * (1 - fase(t, dur - 0.35, 0.35));
      for (const g of gotas) {
        const h = (g.f + t * 1.5) % 1;
        g.m.position.set(p[0] + g.x, 3.4 * (1 - h) + 0.2, p[1] + g.z);
        g.m.material.opacity = some;
      }
      for (const s of nuvens) s.material.opacity = 0.8 * some;
    };
  }, chave, grande);
}

/** Cometa de luz/água de um ponto a outro em arco. */
function cometa(c: Ctx, de: P, ate: P, cor: number, delay: number, alt = 2, tam = 0.22) {
  voar(c, {
    delay, dur: 0.5, rastro: cor, n: 12, gira: 6,
    cabeca: () => {
      const m = new THREE.Mesh(c.h.esfera, tinta(cor));
      m.scale.setScalar(tam);
      return m;
    },
    caminho: (v, o) => o.set(de[0] + (ate[0] - de[0]) * v, 1.2 + Math.sin(v * Math.PI) * alt, de[1] + (ate[1] - de[1]) * v + 0.4),
  });
}

/** Cristal/orbe que gira em cima de um ponto. */
function joia(c: Ctx, p: P, cor: number, tam: number, dur: number, delay = 0, alt = 2.4) {
  c.h.criar(dur, delay, (root) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.6), metal(cor)));
    g.children[0].scale.y = 1.5;
    const anel = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.07, 6, 32), tinta(0xffffff));
    anel.rotation.x = 1.3;
    g.add(anel);
    contorno(g.children[0], 0xffffff, 1.12);
    root.add(g);
    return (t) => {
      g.position.set(p[0], alt + Math.sin(t * 5) * 0.12, p[1] + 0.7);
      g.rotation.y = t * 4;
      g.scale.setScalar(Math.max(0.001, tam * sai(fase(t, 0, 0.3))));
      apagar(g, 1 - fase(t, dur - 0.3, 0.3));
    };
  });
}

const aliado = (c: Ctx) => c.pts[0] ?? c.de;
const perto = (p: P, dx: number, dz: number) => naArena(p[0] + dx, p[1] + dz);

export const CURANDEIRO_BASE: Record<string, Skill> = {
  'hb-cur-luz': (c) => {
    const p = aliado(c);
    pilar(c, p, OURO, 0.55, 1.0, 0.25);
    cometa(c, c.de, p, OURO, 0, 1.6);
    cruzes(c, p, OURO, 7, 0.6, 0.45);
    domo(c, p, 0.8, OURO, 0.9, 0.5);
  },
  'hb-cur-onda': (c) => {
    [0, 0.18, 0.36].forEach((d) => onda(c, c.de, 2.4, VERDE, d));
    cruzes(c, c.de, VERDE, 6, 1.4, 0.1);
    c.pts.slice(0, 3).forEach((p) => cruzes(c, p, VERDE, 3, 0.4, 0.4));
  },
  'hb-cur-veu': (c) => {
    const alvos = c.pts.length ? c.pts.slice(0, 2) : [c.de];
    alvos.forEach((p, i) => {
      cometa(c, c.de, p, 0xc5f6fa, i * 0.1, 1.8, 0.18);
      domo(c, p, 0.95, 0x99e9f2, 1.2, 0.45 + i * 0.1);
      cruzes(c, p, 0x99e9f2, 4, 0.4, 0.55);
    });
  },
  'hb-cur-raio': (c) => {
    selo(c, c.ate, 0.9, OURO, 0.8);
    raio(c, V(c.de[0], 2.2, c.de[1] + 0.4), V(c.ate[0], 1.0, c.ate[1] + 0.5), { cor: OURO, larg: 0.24, dur: 0.45, delay: 0.15 });
    estouro(c, c.ate, { cor: OURO, cor2: 0xffffff, r: 0.85, n: 12, delay: 0.22, forca: 0.3 });
    const p = c.pts[1] ?? c.de;
    cometa(c, c.ate, p, VERDE, 0.4, 1.5, 0.15);
    cruzes(c, p, VERDE, 4, 0.4, 0.85);
  },
  'hb-cur-grilhao': (c) => {
    selo(c, c.ate, 1.2, OURO, 1.2);
    [[-1.3, 0.8], [1.3, 0.8], [0, -1.3]].forEach(([dx, dz]) => corrente(c, perto(c.ate, dx, dz), c.ate, OURO, 0.1, 1.0, 0.8));
    c.h.criar(1.0, 0.3, (root) => {
      const as = [0, 1].map((i) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 28), tinta(i ? 0xffffff : OURO));
        root.add(m);
        return m;
      });
      return (t) => as.forEach((m, i) => {
        m.position.set(c.ate[0], 0.6 + i * 0.55, c.ate[1]);
        m.rotation.set(Math.PI / 2 + Math.sin(t * 7 + i) * 0.2, 0, 0);
        m.scale.setScalar(2.4 - sai(fase(t, 0, 0.25)) * 1.4);
      });
    });
    estouro(c, c.ate, { cor: OURO, cor2: 0xffffff, r: 0.7, n: 8, delay: 0.4, forca: 0.2 });
  },
  'hb-cur-chuva': (c) => {
    const { qtd } = c.h.lotacao('chuva');
    chuva(c, c.de, 1.6, 26 * qtd, CEU, 1.8, 0, 'chuva');
    cruzes(c, c.de, CEU, 6, 1.3, 0.5);
    onda(c, c.de, 2.0, CEU, 0.3);
  },
  'hb-cur-prece': (c) => {
    selo(c, c.de, 1.8, 0xffffff, 1.3);
    const { escala } = c.h.lotacao('prece');
    asas(c, c.de, 0.7 * escala, OURO, 1.3, 0.05, 'prece');
    onda(c, c.de, 2.6, 0xffffff, 0.35);
    (c.pts.length ? c.pts.slice(0, 3) : [c.de]).forEach((p) => estouro(c, p, { cor: 0xffffff, cor2: OURO, r: 0.5, n: 7, delay: 0.5 }));
  },
  'hb-cur-passo': (c) => {
    pilar(c, c.de, 0xfff3bf, 0.4, 0.5);
    cometa(c, c.de, c.ate, 0xfff3bf, 0.1, 2.4, 0.3);
    pilar(c, c.ate, 0xfff3bf, 0.45, 0.6, 0.55);
    const p = aliado(c);
    cometa(c, c.ate, p, VERDE, 0.65, 1.4, 0.14);
    cruzes(c, p, VERDE, 5, 0.4, 1.05);
  },
  'hb-cur-santuario': (c) => {
    const p = aliado(c);
    selo(c, p, 1.7, OURO, 1.8);
    flor(c, p, 0.8 * c.h.lotacao('santuario').escala, 0xffd43b, 1.7, 0.1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.7;
      pilar(c, perto(p, Math.cos(a) * 1.4, Math.sin(a) * 1.1), OURO, 0.13, 1.1, 0.3 + i * 0.08);
    }
    cruzes(c, p, OURO, 7, 1.0, 0.5);
  },
  'hb-cur-pilar': (c) => {
    const { escala } = c.h.lotacao('pilar');
    selo(c, c.ate, 1.4 * escala, 0xff922b, 1.0);
    joia(c, c.ate, 0xffa94d, 0.5 * escala, 0.75, 0, 3.4);
    pilar(c, c.ate, 0xffa94d, 0.75 * escala, 0.8, 0.45, 'pilar');
    estouro(c, c.ate, { cor: 0xff922b, cor2: OURO, r: 1.1 * escala, n: 14, delay: 0.55, forca: 0.45, fumaca: 0xffc078 });
    const p = c.pts[1] ?? c.de;
    cometa(c, c.ate, p, VERDE, 0.7, 1.4, 0.14);
  },
};

export const CURANDEIRO_SUPER: Record<string, Skill> = {
  // Luz: dois pilares colossais e asas
  'cur-luz': (c) => {
    const { escala, qtd } = c.h.lotacao('luzmaior', true);
    noite(c, 2.4);
    const alvos = [c.de, perto(c.de, 2.6 * lado(c.de[0]), 0.6)];
    asas(c, c.de, 1.7 * escala, OURO, 2.4, 0.1, 'luzmaior', true);
    alvos.forEach((p, i) => {
      selo(c, p, 1.9 * escala, OURO, 2.0, i * 0.2);
      pilar(c, p, OURO, 1.1 * escala, 1.7, 0.45 + i * 0.2, 'luzmaior', true);
      domo(c, p, 1.4 * escala, OURO, 1.2, 0.9 + i * 0.2);
      cruzes(c, p, OURO, 12 * qtd, 1.2, 0.7 + i * 0.2, 1.6);
      estouro(c, p, { cor: OURO, cor2: 0xffffff, r: 1.6 * escala, n: 18 * qtd, delay: 0.55 + i * 0.2, forca: i ? 0.6 : 1.2 });
    });
  },
  // Onda Curativa: um tsunami circular de luz cobre a arena
  'cur-onda': (c) => {
    const { escala, qtd } = c.h.lotacao('tsunami', true);
    noite(c, 2.4);
    c.h.criar(2.0, 0.3, (root) => {
      const muros = [0, 1, 2].map((i) => {
        const g = new THREE.Group();
        for (let k = 0; k < Math.ceil(22 * Math.max(0.5, qtd)); k++) {
          const a = (k / Math.ceil(22 * Math.max(0.5, qtd))) * Math.PI * 2;
          const crista = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.17, 6, 12, 4.2), tinta(i % 2 ? VERDE : CEU, 0.9));
          crista.position.set(Math.cos(a), 0, Math.sin(a));
          crista.userData.a = a;
          g.add(crista);
        }
        g.position.set(c.de[0], 0.4, c.de[1]);
        root.add(g);
        return g;
      });
      return (t) => muros.forEach((g, i) => {
        const u = fase(t, i * 0.25, 1.2);
        const r = 0.3 + sai(u) * 5.5 * escala;
        g.visible = u > 0 && u < 1;
        for (const m of g.children as THREE.Mesh[]) {
          const a = m.userData.a as number;
          m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r * 0.7);
          m.rotation.set(0, -a, t * 6);
          m.scale.setScalar(Math.sin(u * Math.PI) * 1.5 * escala + 0.001);
        }
      });
    }, 'tsunami', true);
    pilar(c, c.de, VERDE, 0.9 * escala, 1.0, 0.1);
    estouro(c, c.de, { cor: VERDE, cor2: CEU, r: 2.2 * escala, n: 24 * qtd, delay: 0.35, forca: 1.2 });
    cruzes(c, c.de, VERDE, 24 * qtd, 3.6, 0.7, 1.4);
  },
  // Bênção: três coroas douradas descem
  'cur-bencao': (c) => {
    const { escala, qtd } = c.h.lotacao('coroas', true);
    noite(c, 2.4);
    const coroa = () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.7, 0.45, 20, 1, true), metal(0xffc83d)));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bico = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.6, 4), metal(0xffc83d));
        bico.position.set(Math.cos(a) * 0.75, 0.5, Math.sin(a) * 0.75);
        const gema = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), tinta(i % 2 ? 0xef4444 : 0x38bdf8));
        gema.position.set(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8);
        g.add(bico, gema);
      }
      return g;
    };
    [c.de, perto(c.de, -2.4, 0.5), perto(c.de, 2.4, 0.5)].forEach((p, i) => {
      queda(c, p, { obj: coroa, tam: 1.15 * escala, delay: i * 0.18, alt: 5, fim: 2.4, segura: 0.3, cai: 0.5, fica: 1.0, gira: 8, cor: 0xffc83d, raio: 1.0 * escala, forca: i ? 0 : 1.1, grande: true, chave: 'coroas' });
      pilar(c, p, OURO, 0.55 * escala, 1.3, 0.8 + i * 0.18);
      aura(c, p, 0xffc83d, 0.9, 1.3, 0.85 + i * 0.18);
    });
    onda(c, c.de, 5 * escala, OURO, 0.9, 1.0);
    cruzes(c, c.de, OURO, 14 * qtd, 3, 1.0, 1.3);
  },
  // Mana: cristal azul gigante que descarrega energia em dois aliados
  'cur-mana': (c) => {
    const { escala, qtd } = c.h.lotacao('cristalmana', true);
    noite(c, 2.4);
    selo(c, c.de, 2.4 * escala, 0x339af0, 2.2);
    joia(c, c.de, 0x339af0, 1.8 * escala, 2.2, 0, 3.0);
    const alvos = [perto(c.de, -2.4, 0.8), perto(c.de, 2.4, 0.8)];
    alvos.forEach((p, i) => {
      [0.6, 1.0, 1.4].forEach((d) => raio(c, V(c.de[0], 3.0, c.de[1] + 0.7), V(p[0], 0.8, p[1] + 0.4), { cor: 0x4dabf7, larg: 0.3 * escala, dur: 0.28, delay: d + i * 0.1 }));
      estouro(c, p, { cor: 0x4dabf7, cor2: 0xffffff, r: 1.3 * escala, n: 14 * qtd, delay: 0.65 + i * 0.1, forca: 0.8 });
      aura(c, p, 0x4dabf7, 1.0, 1.3, 0.7);
      domo(c, p, 1.1, 0x4dabf7, 1.0, 0.8);
    });
    onda(c, c.de, 4 * escala, 0x4dabf7, 0.6);
  },
  // Purificação: três lanças de luz nos inimigos
  'cur-purificar': (c) => {
    const { escala, qtd } = c.h.lotacao('julgaluz', true);
    noite(c, 2.2);
    [c.ate, perto(c.ate, 2.0 * lado(c.ate[0]), 1.3), perto(c.ate, 0.6, -1.8)].forEach((p, i) => {
      const d = 0.3 + i * 0.3;
      selo(c, p, 1.4 * escala, 0xffffff, 1.2, d - 0.25);
      queda(c, p, { obj: () => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), tinta(0xffffff)); m.scale.set(0.7, 3.2, 0.7); g.add(m); contorno(g, OURO, 1.2); return g; }, tam: 1.0 * escala, delay: d - 0.3, alt: 6, fim: 1.4, segura: 0.2, cai: 0.14, fica: 0.5, cor: 0xffffff, cor2: OURO, raio: 1.4 * escala, forca: i ? 0.7 : 1.3, grande: true, chave: 'julgaluz' });
      pilar(c, p, 0xfff9db, 0.6 * escala, 0.7, d);
    });
    cruzes(c, c.de, VERDE, 14 * qtd, 2.2, 0.6, 1.4);
  },
  // Revitalizar: flores gigantes desabrocham pelo campo
  'cur-revitalizar': (c) => {
    const { escala, qtd } = c.h.lotacao('primavera', true);
    noite(c, 2.6);
    flor(c, c.de, 2.1 * escala, 0xff6fa5, 2.6, 0.1);
    for (let i = 0; i < Math.ceil(6 * qtd); i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = perto(c.de, Math.cos(a) * 3, Math.sin(a) * 2);
      flor(c, p, 0.8 * escala, i % 2 ? 0x69f0ae : 0xc084fc, 1.9, 0.45 + i * 0.08);
      cruzes(c, p, VERDE, 3, 0.5, 0.9 + i * 0.08, 1.2);
    }
    [0.4, 0.8].forEach((d) => onda(c, c.de, 5.5 * escala, VERDE, d, 1.0));
    estouro(c, c.de, { cor: 0xff6fa5, cor2: VERDE, r: 2.2 * escala, n: 26 * qtd, delay: 0.5, forca: 1.2 });
  },
  // Anjo da Guarda: um anjo gigante desce e envolve o aliado
  'cur-anjo-guarda': (c) => {
    const { escala, qtd } = c.h.lotacao('anjo', true);
    noite(c, 2.8);
    pilar(c, c.de, 0xfff3bf, 1.5 * escala, 2.2, 0.1);
    c.h.criar(2.7, 0.15, (root) => {
      const g = new THREE.Group();
      const veste = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.2, 12), tinta(0xfff9db, 0.95));
      const cabeca = new THREE.Mesh(c.h.esfera, tinta(0xffe8cc));
      cabeca.scale.setScalar(0.38);
      cabeca.position.y = 1.4;
      const aureola = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 6, 28), tinta(OURO));
      aureola.rotation.x = 1.25;
      aureola.position.y = 2.0;
      g.add(veste, cabeca, aureola);
      contorno(veste, OURO, 1.08);
      root.add(g);
      return (t) => {
        const desce = sai(fase(t, 0, 0.7));
        g.position.set(c.de[0], 5 - 2.6 * desce + Math.sin(t * 4) * 0.1, c.de[1] - 0.5);
        g.scale.setScalar(Math.max(0.001, 1.25 * escala * desce));
        apagar(g, 1 - fase(t, 2.1, 0.6));
      };
    }, 'anjo', true);
    asas(c, c.de, 2.2 * escala, 0xfff3bf, 2.4, 0.4, 'anjo', true);
    domo(c, c.de, 1.7 * escala, OURO, 1.6, 0.9);
    cruzes(c, c.de, OURO, 16 * qtd, 1.6, 0.9, 1.6);
    estouro(c, c.de, { cor: OURO, cor2: 0xffffff, r: 2.2 * escala, n: 24 * qtd, delay: 0.85, forca: 1.3 });
  },
  // Fúria Celestial: um sol gigante dispara raios nos inimigos
  'cur-furia-celestial': (c) => {
    const { escala, qtd } = c.h.lotacao('sol', true);
    noite(c, 2.8);
    const centro = V((c.de[0] + c.ate[0]) / 2, 3.1, (c.de[1] + c.ate[1]) / 2);
    c.h.criar(2.5, 0, (root) => {
      const g = new THREE.Group();
      const miolo = new THREE.Mesh(c.h.esfera, tinta(0xfff3bf));
      const casca = new THREE.Mesh(c.h.esfera, tinta(0xff922b, 0.45));
      casca.scale.setScalar(1.35);
      g.add(miolo, casca);
      for (let i = 0; i < 12; i++) {
        const eixo = new THREE.Group();
        eixo.rotation.z = (i / 12) * Math.PI * 2;
        const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.2, i % 2 ? 0.7 : 1.1, 4), tinta(0xffd43b));
        ponta.position.y = 1.85;
        eixo.add(ponta);
        g.add(eixo);
      }
      g.position.copy(centro);
      root.add(g);
      return (t) => {
        g.scale.setScalar(Math.max(0.001, 1.6 * escala * sai(fase(t, 0, 0.6)) * (1 - fase(t, 2.1, 0.4)) * (1 + Math.sin(t * 14) * 0.04)));
        g.rotation.z = t * 1.2;
      };
    }, 'sol', true);
    for (let i = 0; i < Math.ceil(4 * qtd) + 1; i++) {
      const p = i ? perto(c.ate, rnd(2.6), rnd(2)) : c.ate;
      const d = 0.8 + i * 0.22;
      raio(c, centro, V(p[0], 0.4, p[1] + 0.5), { cor: 0xffd43b, larg: 0.45 * escala, dur: 0.4, delay: d });
      estouro(c, p, { cor: 0xff922b, cor2: OURO, r: 1.3 * escala, n: 14 * qtd, delay: d + 0.05, forca: i ? 0.6 : 1.4 });
    }
    cruzes(c, c.de, VERDE, 12 * qtd, 2.4, 1.6, 1.3);
  },
  // Bateria de Mana: torre de anéis azuis que pulsa para o time todo
  'cur-bateria-mana': (c) => {
    const { escala, qtd } = c.h.lotacao('bateria', true);
    noite(c, 2.6);
    c.h.criar(2.4, 0.1, (root) => {
      const aneis = Array.from({ length: 6 }, (_, i) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(1.3 - i * 0.14, 0.14, 8, 36), tinta(i % 2 ? 0x22b8cf : 0x4c6ef5));
        m.rotation.x = Math.PI / 2;
        root.add(m);
        return m;
      });
      return (t) => aneis.forEach((m, i) => {
        const u = sai(fase(t, i * 0.09, 0.3));
        m.position.set(c.de[0], 0.3 + i * 0.6 * u, c.de[1]);
        m.scale.setScalar(Math.max(0.001, escala * u * (1 + Math.sin(t * 10 - i) * 0.12) * (1 - fase(t, 2.0, 0.4))));
        m.rotation.z = t * (i % 2 ? 3 : -3);
      });
    }, 'bateria', true);
    joia(c, c.de, 0x15aabf, 1.0 * escala, 1.9, 0.5, 4.0);
    [0.9, 1.3, 1.7].forEach((d) => onda(c, c.de, 6 * escala, 0x22b8cf, d, 0.9));
    for (let i = 0; i < Math.ceil(6 * qtd); i++) {
      const a = (i / 6) * Math.PI * 2;
      cometa(c, c.de, perto(c.de, Math.cos(a) * 3.2, Math.sin(a) * 2.2), 0x66d9e8, 1.0 + i * 0.06, 3, 0.3);
    }
    estouro(c, c.de, { cor: 0x22b8cf, cor2: 0xffffff, r: 1.8 * escala, n: 20 * qtd, delay: 0.6, forca: 1.2 });
  },
  // Jardim de Espinhos: cipós e rosas gigantes
  'cur-jardim-espinhos': (c) => {
    const { escala, qtd } = c.h.lotacao('jardim', true);
    noite(c, 2.6);
    selo(c, c.de, 3.2 * escala, 0x2f9e44, 2.4);
    estacas(c, c.de, { cor: 0x2b8a3e, brilho: 0x14532d, r: 2.6 * escala, n: 22 * qtd, alt: 1.7, delay: 0.3, dur: 2.0, chave: 'jardim', grande: true });
    [c.de, perto(c.de, -2.2, 0.6), perto(c.de, 2.2, 0.6)].forEach((p, i) => {
      flor(c, p, 1.35 * escala, 0xe03131, 2.0, 0.45 + i * 0.15);
      guardaRosa(c, p, 0.6 + i * 0.15);
    });
    estouro(c, c.de, { cor: 0x40c057, cor2: 0xe03131, r: 2.0 * escala, n: 22 * qtd, delay: 0.5, forca: 1.1 });
  },
  // Juízo Divino: balança dourada e dois martelos de luz
  'cur-juizo-divino': (c) => {
    const { escala, qtd } = c.h.lotacao('juizo', true);
    noite(c, 2.6);
    c.h.criar(2.3, 0.05, (root) => {
      const g = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, x: number, y: number) => {
        const m = new THREE.Mesh(geo, metal(0xffc83d));
        m.position.set(x, y, 0);
        g.add(m);
        return m;
      };
      add(new THREE.CylinderGeometry(0.09, 0.09, 2, 8), 0, 0);
      add(new THREE.OctahedronGeometry(0.28), 0, 1.15);
      const braco = new THREE.Group();
      braco.position.y = 0.95;
      braco.add(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.12), metal(0xffc83d)));
      for (const x of [-1.3, 1.3]) {
        const prato = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.16, 16), metal(0xfff3bf));
        prato.position.set(x, -0.8, 0);
        const fio = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.8, 4, 1, true), tinta(0xffe066, 0.7));
        fio.position.set(x, -0.4, 0);
        braco.add(prato, fio);
      }
      g.add(braco);
      root.add(g);
      return (t) => {
        g.position.set(c.de[0], 2.5, c.de[1] - 0.3);
        g.scale.setScalar(Math.max(0.001, 1.15 * escala * sai(fase(t, 0, 0.4))));
        braco.rotation.z = Math.sin(t * 5) * 0.28 * (1 - fase(t, 0.9, 0.2)) + 0.3 * fase(t, 0.9, 0.2);
        apagar(g, 1 - fase(t, 1.8, 0.5));
      };
    }, 'juizo', true);
    [c.ate, perto(c.ate, 2.2 * lado(c.ate[0]), 1.0)].forEach((p, i) => {
      queda(c, p, { obj: () => { const g = new THREE.Group(); const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2, 8), metal(0xffc83d)); const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.5, 12), metal(0xfff3bf)); cab.rotation.z = 1.57; cab.position.y = -1; g.add(cabo, cab); contorno(g, OURO, 1.12); return g; }, tam: 1.25 * escala, delay: 0.4 + i * 0.25, alt: 5.5, fim: 1.9, segura: 0.45, cai: 0.16, fica: 0.7, incl: 0.25, cor: OURO, raio: 1.8 * escala, forca: i ? 0.8 : 1.5, grande: true, chave: 'juizo' });
      corrente(c, perto(p, -1.2, 0.6), p, OURO, 1.1 + i * 0.25, 1.0);
      corrente(c, perto(p, 1.2, 0.6), p, OURO, 1.1 + i * 0.25, 1.0);
    });
    cruzes(c, c.de, VERDE, 12 * qtd, 2, 1.3, 1.3);
  },
};

function guardaRosa(c: Ctx, p: P, delay: number) {
  c.h.criar(1.6, delay, (root) => {
    const e = escudo(0x2f9e44, 0xff8787);
    root.add(e);
    return (t) => {
      e.position.set(p[0], 1.9 + Math.sin(t * 5) * 0.08, p[1] + 0.9);
      e.scale.setScalar(Math.max(0.001, 0.7 * sai(fase(t, 0, 0.25))));
      apagar(e, 1 - fase(t, 1.2, 0.4));
    };
  });
}
