// Ataques básicos, raio e cura no mesmo estilo das skills. Saem o tempo todo: pequenos, curtos e leves.
// Toda chave começa com 'atk' para não encolher as skills (ver HeroFx.lotacao).

import * as THREE from 'three';
import { clamp01, fase, rnd, sai, type HeroFx, type Ponto } from './heroFx';
import { raio, type MagoCtx } from './heroMago';
import { meiaLua, tinta } from './heroAssassino';

export type ClasseAtaque = 'guerreiro' | 'tanque' | 'assassino' | 'mago' | 'curandeiro';

const UP = new THREE.Vector3(0, 1, 0);

/** Lascas saltando do ponto do golpe. */
function lascas(h: HeroFx, p: Ponto, cor: number, n: number, forca: number, delay = 0) {
  h.criar(0.38, delay, (root) => {
    const its = Array.from({ length: n }, (_, i) => {
      const m = new THREE.Mesh(h.cristal, tinta(i % 2 ? cor : 0xffffff, 1, true));
      root.add(m);
      const a = Math.random() * Math.PI * 2;
      return { m, x: Math.cos(a) * forca, y: 0.6 + Math.random() * forca, z: Math.sin(a) * forca * 0.6 };
    });
    return (t) => {
      for (const k of its) {
        k.m.position.set(p[0] + k.x * t * 2.4, 1 + k.y * t * 2.4 - 7 * t * t, p[1] + 0.45 + k.z * t * 2.4);
        k.m.scale.set(0.05, 0.14, 0.05);
        k.m.rotation.set(t * 12, t * 9, k.x * 3);
        k.m.material.opacity = 1 - fase(t, 0.2, 0.18);
      }
    };
  }, 'atk-lasca');
}

function risco(h: HeroFx, p: Ponto, cor: number, r: number, ang: number, delay = 0) {
  h.criar(0.24, delay, (root) => {
    const g = new THREE.Group();
    g.position.set(p[0], 1, p[1] + 0.5);
    g.rotation.x = -0.55;
    const fora = new THREE.Mesh(meiaLua(r, r * 0.5), tinta(cor, 1, true));
    const dentro = new THREE.Mesh(meiaLua(r * 0.96, r * 0.18), tinta(0xffffff, 1, true));
    const eixo = new THREE.Group();
    eixo.add(fora, dentro);
    g.add(eixo);
    root.add(g);
    return (t) => {
      eixo.rotation.z = ang + 1.3 - sai(fase(t, 0, 0.13)) * 2;
      fora.material.opacity = dentro.material.opacity = 1 - fase(t, 0.12, 0.12);
    };
  }, 'atk-corte');
}

/** Golpe corpo a corpo, com cara própria por classe. */
export function golpe(h: HeroFx, p: Ponto, classe: ClasseAtaque, forte: boolean) {
  const s = forte ? 1.3 : 1;
  if (classe === 'assassino') {
    risco(h, p, 0xc084fc, 0.55 * s, 0.6);
    risco(h, p, 0xff2d55, 0.55 * s, 2.5, 0.08);
    lascas(h, p, 0xe879f9, forte ? 7 : 4, 0.8 * s, 0.08);
  } else if (classe === 'tanque') {
    h.criar(0.3, 0, (root) => {
      const anel = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.9, 6), tinta(0x93c5fd, 1, true));
      anel.position.set(p[0], 1, p[1] + 0.5);
      root.add(anel);
      return (t) => {
        anel.scale.setScalar(0.2 + sai(t / 0.3) * 0.7 * s);
        anel.rotation.z = t * 4;
        anel.material.opacity = 1 - fase(t, 0.12, 0.18);
      };
    }, 'atk-pancada');
    lascas(h, p, 0xa8826a, forte ? 8 : 5, 0.9 * s);
  } else {
    risco(h, p, forte ? 0xffc83d : 0xff922b, 0.62 * s, rnd(0.5) + 1.2);
    lascas(h, p, 0xffd43b, forte ? 8 : 4, 0.85 * s);
  }
}

/** Projétil do ataque à distância: estilhaço arcano (mago), folha de luz (curandeiro) ou brasa (chefes). */
export function disparo(h: HeroFx, de: Ponto, ate: Ponto, cor: number, magico: boolean, forte: boolean) {
  const DUR = 0.26;
  const folha = !magico && cor === 0x5ef278;
  const s = forte ? 1.9 : 1.45;
  h.criar(DUR, 0, (root) => {
    const cabeca = new THREE.Group();
    const giro = new THREE.Group();
    if (folha) {
      for (const l of [0, Math.PI]) {
        const m = new THREE.Mesh(h.cristal, tinta(l ? 0xd9ffd6 : cor));
        m.scale.set(0.17, 0.34, 0.05);
        m.position.set(Math.cos(l) * 0.12, 0, 0);
        m.rotation.z = Math.cos(l) * 0.5;
        giro.add(m);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(h.cristal, tinta(i ? cor : 0xffffff));
        m.scale.set(i ? 0.08 : 0.11, i ? 0.24 : 0.36, i ? 0.08 : 0.11);
        if (i) m.position.set(i === 1 ? 0.17 : -0.17, -0.12, 0);
        giro.add(m);
      }
    }
    cabeca.add(giro);
    root.add(cabeca);
    const cauda = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(h.cristal, tinta(cor, 0.7));
      root.add(m);
      return m;
    });
    const a = new THREE.Vector3(de[0], 1.25, de[1] + 0.3);
    const b = new THREE.Vector3(ate[0], 0.95, ate[1] + 0.35);
    const dir = b.clone().sub(a).normalize();
    const em = (u: number, out: THREE.Vector3) => {
      out.lerpVectors(a, b, u);
      out.y += Math.sin(u * Math.PI) * 0.45;
      return out;
    };
    cabeca.quaternion.setFromUnitVectors(UP, dir);
    cabeca.scale.setScalar(s);
    return (t) => {
      const u = clamp01(t / DUR);
      em(u, cabeca.position);
      giro.rotation.y = t * 30;
      cauda.forEach((m, i) => {
        const v = u - (i + 1) * 0.07;
        m.visible = v > 0;
        em(Math.max(0, v), m.position);
        const k = 0.09 * s * (1 - i / 4);
        m.scale.set(k, k * 1.6, k);
      });
    };
  }, 'atk-tiro');
  lascas(h, ate, cor, forte ? 7 : 4, 0.7 * s, DUR);
}

/** Relâmpago em zigue-zague caindo do céu. */
export function relampago(h: HeroFx, p: Ponto, cor: number) {
  const c: MagoCtx = { h, de: p, ate: p, pts: [], nivel: 0, impacto: () => {} };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  raio(c, v(p[0] + rnd(0.6), 4.6, p[1] + 0.55), v(p[0], 0.2, p[1] + 0.55), { cor, larg: 0.17, dur: 0.3, delay: 0, chave: 'atk-raio' });
  lascas(h, p, cor, 7, 1.1);
}

/** Cura: semente de luz em arco e cruzes subindo no aliado. */
export function curaLuz(h: HeroFx, de: Ponto, ate: Ponto) {
  disparo(h, de, ate, 0x5ef278, false, false);
  h.criar(0.7, 0.24, (root) => {
    const cruzes = [-0.3, 0.05, 0.32].map((x, i) => {
      const mat = tinta(i === 1 ? 0xffffff : 0x69f0ae, 1, true);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.09), mat), new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.28), mat));
      root.add(g);
      return { g, mat, x, d: i * 0.08 };
    });
    return (t) => {
      for (const k of cruzes) {
        const u = fase(t, k.d, 0.5);
        k.g.visible = u > 0;
        k.g.position.set(ate[0] + k.x, 1 + u * 1.2, ate[1] + 0.55);
        k.mat.opacity = 1 - fase(u, 0.55, 0.45);
      }
    };
  }, 'atk-cura');
}
