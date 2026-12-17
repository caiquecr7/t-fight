// Golpes dos chefes (PvE): grandes, são poucos na tela.

import * as THREE from 'three';
import { fase, rnd } from './heroFx';
import { estouro, naArena, selo, voar } from './heroMago';
import { metal, noite, tinta } from './heroAssassino';
import { estacas, onda, punho, queda, type Skill } from './heroComum';

export const CHEFE_BASE: Record<string, Skill> = {
  // Golem: os dois punhos de pedra esmagam o chão
  'hb-pve-golem-slam': (c) => {
    noite(c, 1.8);
    [-0.9, 0.9].forEach((dx, i) => queda(c, naArena(c.ate[0] + dx, c.ate[1]), { obj: () => punho(0x8d6e53), tam: 1.35, delay: i * 0.08, alt: 5, fim: 0.9, segura: 0.5, fica: 0.5, cor: 0x8d6e53, cor2: 0xffd8a8, raio: 1.6, forca: i ? 0 : 1.2 }));
    [1.2, 2.2].forEach((r, i) => estacas(c, c.ate, { cor: 0x6b4f3f, r, n: 8 + i * 5, alt: 1.2 - i * 0.3, delay: 0.66 + i * 0.12 }));
    onda(c, c.ate, 3.5, 0xffa94d, 0.66);
  },
  // Dragão: cabeça de dragão sopra um jato de fogo até o alvo
  'hb-pve-dragon-breath': (c) => {
    noite(c, 1.9);
    const dx = c.ate[0] - c.de[0];
    const dz = c.ate[1] - c.de[1];
    c.h.criar(1.8, 0, (root) => {
      const cabeca = new THREE.Group();
      const cranio = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.7, 7), metal(0xc92a2a));
      cranio.rotation.z = -Math.PI / 2;
      cabeca.add(cranio);
      for (const z of [-0.35, 0.35]) {
        const chifre = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 5), metal(0xffe8cc));
        chifre.position.set(-0.7, 0.55, z);
        chifre.rotation.z = 0.8;
        const olho = new THREE.Mesh(c.h.esfera, tinta(0xffe066));
        olho.scale.setScalar(0.13);
        olho.position.set(-0.15, 0.32, z * 1.3);
        cabeca.add(chifre, olho);
      }
      cabeca.rotation.y = -Math.atan2(dz, dx);
      cabeca.position.set(c.de[0], 2.3, c.de[1] + 0.5);
      const chamas = Array.from({ length: 34 }, (_, i) => {
        const s = c.h.fumaca([0xffd43b, 0xff922b, 0xf03e3e][i % 3]);
        root.add(s);
        return { s, f: i / 34, a: rnd(1), b: rnd(1) };
      });
      root.add(cabeca);
      return (t) => {
        cabeca.scale.setScalar(Math.max(0.001, 1.2 * fase(t, 0, 0.3) * (1 - fase(t, 1.5, 0.3))));
        const ligado = fase(t, 0.3, 0.15) * (1 - fase(t, 1.3, 0.3));
        for (const k of chamas) {
          const u = (k.f + t * 1.8) % 1;
          k.s.position.set(c.de[0] + dx * u + k.a * u, 2.1 - 1.6 * u + k.b * u * 0.6, c.de[1] + dz * u + 0.5 + k.b * u);
          k.s.scale.setScalar(0.35 + u * 1.7);
          k.s.material.opacity = ligado * (1 - u * 0.5);
        }
      };
    });
    estouro(c, c.ate, { cor: 0xff6b00, cor2: 0xffd43b, r: 2.0, n: 26, delay: 0.75, forca: 1.2, fumaca: 0x3b2a22 });
  },
  // Hidra: três esferas (fogo, veneno, gelo) caem em sequência
  'hb-pve-hydra-triad': (c) => {
    [0xff6b00, 0x84cc16, 0x74c0fc].forEach((cor, i) => {
      const p = naArena(c.ate[0] + (i - 1) * 1.3, c.ate[1] + (i % 2) * 1.0);
      selo(c, p, 1.2, cor, 1.3, i * 0.15);
      voar(c, {
        delay: i * 0.15, dur: 0.65, rastro: cor, n: 14, gira: 9,
        cabeca: () => {
          const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), tinta(cor));
          return m;
        },
        caminho: (v, o) => o.set(c.de[0] + (p[0] - c.de[0]) * v, 1.6 + Math.sin(v * Math.PI) * (2 + i * 0.4), c.de[1] + (p[1] - c.de[1]) * v + 0.4),
      });
      estouro(c, p, { cor, cor2: 0xffffff, r: 1.3, n: 16, delay: 0.65 + i * 0.15, forca: 0.6 });
      estacas(c, p, { cor, r: 0.6, n: 6, alt: 0.9, delay: 0.65 + i * 0.15 });
    });
  },
};
