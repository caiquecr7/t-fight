// Skills do Guerreiro: aço, fogo e ouro. Base: pequenas. Super: gigantes. Só visual.

import * as THREE from 'three';
import { fase, rnd, sai } from './heroFx';
import { estouro, naArena, raio, selo, voar } from './heroMago';
import { apagar, contorno, corte, meiaLua, metal, noite, tinta } from './heroAssassino';
import { aura, domo, escudo, espada, estacas, lado, machado, onda, punho, queda, V, type Skill, type Ctx } from './heroComum';

const OURO = 0xffc83d;
const SANGUE = 0xff2d3f;

/** Fenda de lava que corre pelo chão até o alvo, cuspindo pedras. */
function fissura(c: Ctx, de: readonly [number, number], ate: readonly [number, number], larg: number, delay: number) {
  const dx = ate[0] - de[0];
  const dz = ate[1] - de[1];
  const n = 7;
  for (let i = 1; i <= n; i++) {
    const p = naArena(de[0] + (dx * i) / n + rnd(0.25), de[1] + (dz * i) / n + rnd(0.25));
    estacas(c, p, { cor: 0x57352a, r: 0.28 * larg, n: 3, alt: 0.7 * larg, delay: delay + i * 0.05 });
    estouro(c, p, { cor: 0xff6b00, cor2: 0xffd43b, r: 0.45 * larg, n: 5, delay: delay + i * 0.05, fumaca: 0x3b2a22, forca: i === n ? 0.3 : 0 });
  }
}

export const GUERREIRO_BASE: Record<string, Skill> = {
  'hb-gue-golpe': (c) => {
    const { escala } = c.h.lotacao('golpe');
    queda(c, c.ate, { obj: () => espada(), tam: 0.75 * escala, alt: 3.2, fim: 1.3, segura: 0.3, fica: 0.35, gira: 6, cor: OURO, raio: 0.85 * escala, forca: 0.3, chave: 'golpe' });
    corte(c, c.ate, { ang: 1.57, r: 1.0 * escala, cor: OURO, delay: 0.46 });
  },
  'hb-gue-giro': (c) => {
    const { escala } = c.h.lotacao('giro');
    c.h.tornado({ de: c.de, ate: c.de, escala: 0.55 * escala, cor: 0xffe8a3, dur: 0.9 });
    [0, 1, 2].forEach((i) => corte(c, c.de, { ang: i * 2.1, r: 1.3 * escala, cor: OURO, delay: 0.15 + i * 0.14, alt: 0.8 }));
    onda(c, c.de, 1.7 * escala, OURO, 0.4);
  },
  'hb-gue-grito': (c) => {
    [0, 1, 2].forEach((i) => onda(c, c.de, 2.2, i % 2 ? 0xffffff : 0xff922b, i * 0.16));
    aura(c, c.de, 0xff922b, 0.65, 1.3);
    queda(c, c.ate, { obj: () => machado(), tam: 0.55, alt: 2.6, fim: 1.0, segura: 0.3, fica: 0.3, incl: 0.5, cor: 0xff922b, raio: 0.6 });
  },
  'hb-gue-quebra': (c) => {
    const { escala } = c.h.lotacao('quebra');
    c.h.criar(0.62, 0, (root) => {
      const e = escudo(0x93c5fd, 0xdbeafe);
      root.add(e);
      return () => {
        e.position.set(c.ate[0], 1.3, c.ate[1] + 0.8);
        e.scale.setScalar(0.85 * escala);
      };
    });
    queda(c, c.ate, { obj: () => martelo_(), tam: 0.65 * escala, alt: 3.4, fim: 1.0, segura: 0.45, fica: 0.3, incl: 0.3, cor: 0x93c5fd, raio: 1.0 * escala, forca: 0.3 });
  },
  'hb-gue-investida': (c) => {
    voar(c, {
      delay: 0, dur: 0.42, rastro: 0xff922b, n: 16, gira: 0,
      cabeca: () => {
        const g = new THREE.Group();
        const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 4), tinta(0xffd43b, 0.9));
        const capa = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.3, 4, 1, true), tinta(0xff6b00, 0.55));
        g.add(ponta, capa);
        return g;
      },
      caminho: (v, o) => o.set(c.de[0] + (c.ate[0] - c.de[0]) * v * v, 0.9, c.de[1] + (c.ate[1] - c.de[1]) * v * v + 0.3),
    });
    estouro(c, c.ate, { cor: 0xff922b, cor2: 0xffffff, r: 1.0, n: 14, delay: 0.42, forca: 0.4, fumaca: 0x8d6e53 });
    onda(c, c.ate, 1.3, 0xff922b, 0.42);
  },
  'hb-gue-soco': (c) => {
    const { escala } = c.h.lotacao('soco');
    queda(c, c.ate, { obj: () => punho(), tam: 0.85 * escala, alt: 3.3, fim: 1.3, segura: 0.35, fica: 0.3, cor: 0xffa94d, raio: 1.0 * escala, forca: 0.4, chave: 'soco' });
    onda(c, c.ate, 1.6 * escala, 0xffa94d, 0.51);
  },
  'hb-gue-machado': (c) => {
    const { escala } = c.h.lotacao('machado');
    const b = c.pts[1] ?? c.ate;
    const curva = new THREE.CatmullRomCurve3([V(c.de[0], 1.2, c.de[1] + 0.4), V(c.ate[0], 1.3, c.ate[1] + 0.6), V(b[0] + 0.3, 1.6, b[1]), V((c.de[0] + b[0]) / 2, 2.2, b[1] - 1.2)], true);
    voar(c, {
      delay: 0.1, dur: 1.1, rastro: 0xffd43b, n: 12, gira: 0,
      cabeca: () => {
        const roda = new THREE.Group();
        const m = machado();
        m.scale.setScalar(0.85 * escala);
        m.children[0].onBeforeRender = () => (m.rotation.z = -performance.now() / 55);
        roda.add(m);
        return roda;
      },
      caminho: (v, o) => curva.getPoint(v, o),
    });
    estouro(c, c.ate, { cor: OURO, cor2: 0xffffff, r: 0.7, n: 8, delay: 0.4, forca: 0.25 });
    estouro(c, b, { cor: OURO, cor2: 0xffffff, r: 0.5, n: 5, delay: 0.66 });
  },
  'hb-gue-sangria': (c) => {
    const { escala } = c.h.lotacao('sangria');
    [-0.35, 0, 0.35].forEach((d, i) => corte(c, [c.ate[0] + d, c.ate[1]], { ang: 0.75, r: 0.85 * escala, cor: SANGUE, delay: 0.1 + i * 0.09 }));
    [0.4, 0.75, 1.1].forEach((d) => estouro(c, c.ate, { cor: SANGUE, cor2: 0x7f1d1d, r: 0.45 * escala, n: 7, delay: d, fumaca: 0x7f1d1d, forca: d < 0.5 ? 0.2 : 0 }));
  },
  'hb-gue-espada': (c) => {
    const { escala } = c.h.lotacao('celestial');
    selo(c, c.ate, 1.3 * escala, 0xfff3bf, 1.2);
    raio(c, V(c.ate[0], 5.5, c.ate[1] + 0.9), V(c.ate[0], 0.2, c.ate[1] + 0.9), { cor: 0xfff3bf, larg: 0.3, dur: 0.3, delay: 0.1 });
    queda(c, c.ate, { obj: () => espada(0xfff3bf, 0x74c0fc), tam: 0.95 * escala, alt: 4.2, fim: 1.5, segura: 0.45, cai: 0.14, fica: 0.55, gira: 9, cor: 0xfff3bf, cor2: 0x74c0fc, raio: 1.3 * escala, forca: 0.45 });
  },
  'hb-gue-fissura': (c) => {
    fissura(c, c.de, c.ate, c.h.lotacao('fissura').escala, 0.1);
  },
};

const martelo_ = () => {
  const g = new THREE.Group();
  const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.9, 8), metal(0x78350f));
  const cab = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65), metal(0x94a3b8));
  cab.position.y = -0.9;
  g.add(cabo, cab);
  return g;
};

/** Guerreiro espectral gigante (torso, elmo e braços). */
function colosso(cor: number, borda: number) {
  const g = new THREE.Group();
  const peca = (geo: THREE.BufferGeometry, x: number, y: number, z = 0, mat: THREE.Material = tinta(cor, 0.9)) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  peca(new THREE.CylinderGeometry(0.9, 0.55, 1.5, 8), 0, 1.6);
  peca(new THREE.SphereGeometry(0.55, 12, 10), 0, 2.85);
  peca(new THREE.ConeGeometry(0.16, 0.8, 4), 0, 3.55, 0, tinta(borda));
  for (const l of [-1, 1]) {
    peca(new THREE.SphereGeometry(0.45, 10, 8), l * 1.05, 2.2);
    peca(new THREE.CylinderGeometry(0.22, 0.3, 1.3, 8), l * 1.3, 1.5).rotation.z = l * 0.35;
    peca(new THREE.SphereGeometry(0.1, 8, 6), l * 0.2, 2.9, 0.52, tinta(0xffffff));
  }
  contorno(g, borda, 1.07);
  return g;
}

/** Gigante que surge atrás de alguém, pulsa e some. */
function surgir(c: Ctx, p: readonly [number, number], obj: () => THREE.Group, tam: number, dur: number, chave: string) {
  c.h.criar(dur, 0.1, (root) => {
    const g = obj();
    g.position.set(p[0], 0, p[1] - 0.2);
    root.add(g);
    return (t) => {
      const e = Math.max(0.001, tam * sai(fase(t, 0, 0.45)) * (1 + Math.sin(t * 10) * 0.03));
      g.scale.setScalar(e);
      apagar(g, 1 - fase(t, dur - 0.5, 0.5));
    };
  }, chave, true);
}

export const GUERREIRO_SUPER: Record<string, Skill> = {
  // Espada do tamanho da arena
  'gue-devastador': (c) => {
    const { escala, qtd } = c.h.lotacao('devastador', true);
    noite(c, 2.2);
    selo(c, c.ate, 2.6 * escala, OURO, 1.4);
    queda(c, c.ate, { obj: () => espada(), tam: 1.7 * escala, alt: 5.2, fim: 2.4, segura: 0.7, cai: 0.18, fica: 1.0, gira: 7, incl: 0.25, cor: OURO, raio: 2.6 * escala, forca: 1.6, grande: true, chave: 'devastador' });
    onda(c, c.ate, 4.5 * escala, OURO, 0.9, 0.9);
    estacas(c, c.ate, { cor: 0xb45309, r: 1.5 * escala, n: 12 * qtd, alt: 1.3, delay: 0.9 });
  },
  // Furacão de lâminas que atravessa o campo
  'gue-redemoinho': (c) => {
    const { escala, qtd } = c.h.lotacao('redemoinho', true);
    noite(c, 2.4);
    c.h.tornado({ de: c.de, ate: c.ate, escala: 1.5 * escala, cor: 0xffd8a8, dur: 2.4 });
    c.h.criar(2.4, 0, (root) => {
      const fs = Array.from({ length: Math.ceil(7 * qtd) }, () => {
        const e = espada();
        root.add(e);
        return e;
      });
      return (t) => {
        const u = fase(t, 0.3, 1.6);
        const cx = c.de[0] + (c.ate[0] - c.de[0]) * u;
        const cz = c.de[1] + (c.ate[1] - c.de[1]) * u;
        fs.forEach((e, i) => {
          const a = (i / fs.length) * Math.PI * 2 + t * 8;
          const r = (1.2 + (i % 3) * 0.45) * escala;
          e.position.set(cx + Math.cos(a) * r, 0.7 + (i % 3) * 0.8, cz + Math.sin(a) * r * 0.8);
          e.rotation.set(0, -a, 1.57);
          e.scale.setScalar(Math.max(0.001, 0.6 * escala * sai(fase(t, 0, 0.3)) * (1 - fase(t, 2, 0.4))));
        });
      };
    }, 'redemoinho', true);
    estouro(c, c.ate, { cor: OURO, cor2: 0xffffff, r: 2.0 * escala, n: 24 * qtd, delay: 1.9, forca: 1.4 });
  },
  // Berserker: um demônio de sangue em chamas cresce atrás dele
  'gue-furia': (c) => {
    const { escala } = c.h.lotacao('berserk', true);
    noite(c, 2.4);
    surgir(c, c.de, () => colosso(0x7f1d1d, 0xff6b00), 1.5 * escala, 2.4, 'berserk');
    aura(c, c.de, SANGUE, 1.3 * escala, 2.4);
    [0.3, 0.8, 1.3].forEach((d, i) => {
      onda(c, c.de, 3.5 * escala, SANGUE, d);
      estouro(c, c.de, { cor: SANGUE, cor2: 0xffd43b, r: 1.5 * escala, n: 14, delay: d, forca: i ? 0.5 : 1.2, fumaca: 0x450a0a });
    });
  },
  // Machado colossal que parte a armadura de todos
  'gue-quebra': (c) => {
    const { escala, qtd } = c.h.lotacao('quebratudo', true);
    noite(c, 2.1);
    queda(c, c.ate, { obj: () => machado(), tam: 2.0 * escala, alt: 5, fim: 1.6, segura: 0.65, cai: 0.18, fica: 0.8, gira: 8, incl: 0.45, cor: 0x93c5fd, raio: 2.4 * escala, forca: 1.6, grande: true, chave: 'quebratudo' });
    for (let i = 0; i < Math.ceil(6 * qtd); i++) {
      const a = (i / 6) * Math.PI * 2;
      fissura(c, c.ate, naArena(c.ate[0] + Math.cos(a) * 3, c.ate[1] + Math.sin(a) * 2.2), 0.8, 0.85);
    }
  },
  // Onda cortante gigante que atravessa a arena
  'gue-onda': (c) => {
    const { escala, qtd } = c.h.lotacao('ondacorte', true);
    noite(c, 2.0);
    const dx = c.ate[0] - c.de[0];
    const dz = c.ate[1] - c.de[1];
    const len = Math.hypot(dx, dz) || 1;
    c.h.criar(1.4, 0.35, (root) => {
      const pivo = new THREE.Group();
      const g = new THREE.Group();
      const fora = new THREE.Mesh(meiaLua(2.6, 1.3), tinta(OURO, 0.95, true));
      const dentro = new THREE.Mesh(meiaLua(2.55, 0.5), tinta(0xffffff, 1, true));
      g.add(fora, dentro);
      g.rotation.x = -Math.PI / 2 + 0.75;
      pivo.add(g);
      pivo.rotation.y = -Math.atan2(dz, dx);
      root.add(pivo);
      return (t) => {
        const u = fase(t, 0, 1.0) * (len + 3);
        pivo.position.set(c.de[0] + (dx / len) * (u - 2), 1.1, c.de[1] + (dz / len) * (u - 2));
        pivo.scale.setScalar(Math.max(0.001, escala * (0.5 + sai(fase(t, 0, 0.3)) * 0.7)));
        fora.material.opacity = 0.95 * (1 - fase(t, 1.0, 0.4));
        dentro.material.opacity = 1 - fase(t, 1.0, 0.4);
      };
    }, 'ondacorte', true);
    fissura(c, c.de, naArena(c.ate[0] + (dx / len) * 1.5, c.ate[1] + (dz / len) * 1.5), 1.2 * qtd + 0.3, 0.5);
    estouro(c, c.ate, { cor: OURO, cor2: 0xffffff, r: 2.0 * escala, n: 24 * qtd, delay: 0.95, forca: 1.4 });
  },
  // Guilhotina do carrasco: duas lâminas fecham sobre o alvo
  'gue-execucao': (c) => {
    const { escala, qtd } = c.h.lotacao('carrasco', true);
    noite(c, 2.0);
    selo(c, c.ate, 2.0 * escala, SANGUE, 1.3);
    c.h.criar(1.8, 0.05, (root) => {
      const ms = [-1, 1].map((l) => {
        const m = machado(0xfca5a5);
        root.add(m);
        return { m, l };
      });
      return (t) => {
        const bate = fase(t, 0.75, 0.16) ** 2;
        for (const { m, l } of ms) {
          m.position.set(c.ate[0] + l * (2.6 - 1.9 * bate), 2.6 - 1.2 * bate, c.ate[1] + 1);
          m.rotation.z = l * (1.1 - fase(t, 0.3, 0.45) * 2 + 2.3 * bate);
          m.scale.setScalar(Math.max(0.001, 1.5 * escala * sai(fase(t, 0, 0.3))));
          apagar(m, 1 - fase(t, 1.4, 0.4));
        }
      };
    }, 'carrasco', true);
    corte(c, c.ate, { ang: 0.8, r: 2.4 * escala, cor: SANGUE, delay: 0.92, dur: 0.6 });
    corte(c, c.ate, { ang: 2.35, r: 2.4 * escala, cor: SANGUE, delay: 0.98, dur: 0.6 });
    estouro(c, c.ate, { cor: SANGUE, cor2: 0x1c0a0a, r: 2.0 * escala, n: 28 * qtd, delay: 0.92, forca: 1.6, fumaca: 0x450a0a });
  },
  // Imortal: escudos dourados orbitam, domo e coroa de luz
  'gue-imortal': (c) => {
    const { escala, qtd } = c.h.lotacao('imortal', true);
    noite(c, 2.6);
    domo(c, c.de, 2.0 * escala, OURO, 2.6, 0.2, 'imortal', true);
    surgir(c, c.de, () => colosso(0xb45309, 0xfff3bf), 1.25 * escala, 2.4, 'imortal');
    c.h.criar(2.4, 0.2, (root) => {
      const es = Array.from({ length: qtd < 0.6 ? 3 : 5 }, () => {
        const e = escudo(0xfbbf24, 0xfff3bf);
        root.add(e);
        return e;
      });
      return (t) => es.forEach((e, i) => {
        const a = (i / es.length) * Math.PI * 2 + t * 3.5;
        e.position.set(c.de[0] + Math.cos(a) * 2.2 * escala, 1.2, c.de[1] + Math.sin(a) * 1.6 * escala);
        e.scale.setScalar(Math.max(0.001, 0.85 * escala * sai(fase(t, i * 0.08, 0.3))));
        apagar(e, 1 - fase(t, 1.9, 0.5));
      });
    });
    onda(c, c.de, 4 * escala, OURO, 0.6, 0.9);
    estouro(c, c.de, { cor: OURO, cor2: 0xffffff, r: 2.0 * escala, n: 24 * qtd, delay: 0.6, forca: 1.3 });
  },
  // Lança do Trovão: três lanças gigantes com raios
  'gue-lanca-trovao': (c) => {
    const { escala, qtd } = c.h.lotacao('lancas', true);
    noite(c, 2.2);
    const alvos = [c.ate, naArena(c.ate[0] + 1.8 * lado(c.ate[0]), c.ate[1] + 1.4), naArena(c.ate[0] + 0.8, c.ate[1] - 1.8)];
    alvos.slice(0, qtd < 0.6 ? 2 : 3).forEach((p, i) => {
      const d = i * 0.28;
      const lanca = () => {
        const g = new THREE.Group();
        const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 8), metal(0xf59f00));
        const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.1, 4), metal(0xfff3bf));
        ponta.rotation.z = Math.PI;
        ponta.position.y = -2;
        g.add(haste, ponta);
        for (const y of [0.6, 1.2]) {
          const anel = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 20), tinta(0x74c0fc));
          anel.rotation.x = 1.57;
          anel.position.y = y;
          g.add(anel);
        }
        contorno(g, 0xfff9db, 1.15);
        return g;
      };
      queda(c, p, { obj: lanca, tam: 1.15 * escala, delay: d, alt: 6, fim: 2.2, segura: 0.45, cai: 0.14, fica: 0.8, incl: (i - 1) * 0.3, cor: OURO, cor2: 0x74c0fc, raio: 1.5 * escala, forca: i ? 0.6 : 1.4, grande: true });
      raio(c, V(p[0] + rnd(0.5), 6, p[1] + 0.8), V(p[0], 0.2, p[1] + 0.8), { cor: 0x74c0fc, larg: 0.35, dur: 0.45, delay: d + 0.6 });
    });
  },
  // Hemorragia: duas foices de sangue e chuva vermelha
  'gue-sangramento': (c) => {
    const { escala, qtd } = c.h.lotacao('hemorragia', true);
    noite(c, 2.2);
    corte(c, c.ate, { ang: 0.6, r: 3.0 * escala, cor: SANGUE, delay: 0.35, dur: 0.55 });
    corte(c, c.ate, { ang: 2.5, r: 3.0 * escala, cor: SANGUE, delay: 0.75, dur: 0.55 });
    estacas(c, c.ate, { cor: 0x9f1239, brilho: 0x7f1d1d, r: 1.3 * escala, n: 11 * qtd, alt: 1.8, delay: 1.0, chave: 'hemorragia', grande: true });
    [0.45, 0.85, 1.15].forEach((d, i) => estouro(c, c.ate, { cor: SANGUE, cor2: 0x7f1d1d, r: (1.2 + i * 0.5) * escala, n: 18 * qtd, delay: d, forca: i === 2 ? 1.4 : 0.6, fumaca: 0x7f1d1d }));
  },
  // Colosso: o gigante de aço bate os dois punhos no chão
  'gue-colosso': (c) => {
    const { escala, qtd } = c.h.lotacao('colosso', true);
    noite(c, 2.4);
    surgir(c, c.de, () => colosso(0x1d4ed8, 0x93c5fd), 1.65 * escala, 2.4, 'colosso');
    [-1, 1].forEach((l) => queda(c, naArena(c.de[0] + l * 1.9, c.de[1] + 0.3), { obj: () => punho(0x74c0fc), tam: 1.2 * escala, delay: 0.35, alt: 4, fim: 0.8, segura: 0.5, fica: 0.6, cor: 0x74c0fc, raio: 1.4 * escala, forca: l > 0 ? 1.3 : 0 }));
    onda(c, c.de, 4.5 * escala, 0x74c0fc, 1.0, 0.9);
    estacas(c, c.de, { cor: 0x1e40af, r: 2.4 * escala, n: 12 * qtd, alt: 0.9, delay: 1.0 });
  },
  // Contra-ataque: escudo gigante bloqueia e devolve um corte
  'gue-contra': (c) => {
    const { escala, qtd } = c.h.lotacao('contra', true);
    noite(c, 2.2);
    c.h.criar(1.7, 0.05, (root) => {
      const e = escudo(0xef4444, 0xfacc15);
      root.add(e);
      return (t) => {
        const ida = fase(t, 0.8, 0.18) ** 2;
        e.position.set(c.de[0] + (c.ate[0] - c.de[0]) * ida, 1.6, c.de[1] + (c.ate[1] - c.de[1]) * ida + 1);
        e.scale.setScalar(Math.max(0.001, 1.9 * escala * sai(fase(t, 0, 0.3)) * (1 + Math.sin(t * 30) * 0.02)));
        apagar(e, 1 - fase(t, 1.2, 0.4));
      };
    }, 'contra', true);
    [0.3, 0.55].forEach((d) => onda(c, c.de, 2.4 * escala, OURO, d));
    corte(c, c.ate, { ang: 1.2, r: 2.6 * escala, cor: OURO, delay: 1.05, dur: 0.55 });
    estouro(c, c.ate, { cor: OURO, cor2: 0xef4444, r: 2.0 * escala, n: 26 * qtd, delay: 1.03, forca: 1.5 });
  },
};
