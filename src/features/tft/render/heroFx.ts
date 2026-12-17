// Skills "de destaque": efeitos 3D animados em três atos (preparação, viagem, impacto), sem brilho aditivo.
// Só visual: dano, área e alvos continuam vindo do motor de batalha.

import * as THREE from 'three';

type Ponto = readonly [number, number];

interface Efeito {
  chave: string;
  grande: boolean;
  t: number;
  dur: number;
  root: THREE.Group;
  tick: (t: number, dt: number) => void;
}

export type { Ponto };
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const suave = (v: number) => v * v * (3 - 2 * v);
export const sai = (v: number) => 1 - (1 - v) * (1 - v);
export const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;
export const fase = (t: number, ini: number, dur: number) => clamp01((t - ini) / dur);

// ---------------------------------------------------------------------------------------------
// Texturas pintadas por código (uma vez só)
// ---------------------------------------------------------------------------------------------

const texturas = new Map<string, THREE.CanvasTexture>();

export function pintar(nome: string, w: number, h: number, desenha: (g: CanvasRenderingContext2D) => void) {
  let t = texturas.get(nome);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  desenha(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  texturas.set(nome, t);
  return t;
}

/** Pinceladas de vento em diagonal; repete na horizontal para a textura poder girar sem emenda. */
export const texVento = () =>
  pintar('vento', 512, 256, (g) => {
    g.fillStyle = 'rgba(190,200,215,0.32)';
    g.fillRect(0, 14, 512, 228);
    g.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * 512;
      const y = 10 + Math.random() * 236;
      const len = 60 + Math.random() * 170;
      const sobe = 14 + Math.random() * 30;
      const tom = Math.random();
      g.strokeStyle = tom < 0.25 ? 'rgba(70,80,100,0.75)' : tom < 0.7 ? 'rgba(215,225,238,0.8)' : 'rgba(255,255,255,0.95)';
      g.lineWidth = 2 + Math.random() * 9;
      for (const dx of [-512, 0, 512]) {
        g.beginPath();
        g.moveTo(x + dx, y);
        g.quadraticCurveTo(x + dx + len * 0.5, y - sobe * 0.2, x + dx + len, y - sobe);
        g.stroke();
      }
    }
  });

/** Bola de fumaça com contorno irregular. */
export const texFumaca = () =>
  pintar('fumaca', 128, 128, (g) => {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 30;
      const x = 64 + Math.cos(a) * d;
      const y = 64 + Math.sin(a) * d;
      const r = 14 + Math.random() * 18;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(0.7, 'rgba(235,235,235,0.35)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });

/** Mancha no chão: queimado com brasas, ou gelo com rachaduras. */
function texChao(tipo: 'queimado' | 'gelo') {
  return pintar(`chao-${tipo}`, 256, 256, (g) => {
    const fogo = tipo === 'queimado';
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 122);
    gr.addColorStop(0, fogo ? 'rgba(20,8,4,0.92)' : 'rgba(225,248,255,0.85)');
    gr.addColorStop(0.6, fogo ? 'rgba(35,15,8,0.75)' : 'rgba(130,205,245,0.6)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    for (let i = 0; i < 15; i++) {
      let a = (i / 15) * Math.PI * 2 + rnd(0.2);
      let x = 128;
      let y = 128;
      g.strokeStyle = fogo ? (i % 2 ? '#ff7a1a' : '#ffc23d') : '#ffffff';
      g.lineWidth = fogo ? 4 : 3;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        a += rnd(0.6);
        x += Math.cos(a) * (18 + Math.random() * 10);
        y += Math.sin(a) * (18 + Math.random() * 10);
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Fogo: ruído animado com faixas de cor "de desenho"
// ---------------------------------------------------------------------------------------------

const RUIDO = /* glsl */ `
float h(vec3 p){ return fract(sin(dot(p, vec3(17.1,113.5,41.7))) * 43758.5453); }
float n(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x), f.y), f.z);
}
float fbm(vec3 p){ return 0.55*n(p) + 0.3*n(p*2.1) + 0.15*n(p*4.3); }
`;

function materialFogo() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uCorte: { value: 0 }, uAlfa: { value: 1 }, uDeforma: { value: 0.2 }, uCauda: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      uniform float uT, uDeforma; uniform vec3 uCauda; varying vec3 vP; ${RUIDO}
      void main(){
        vec3 dir = normalize(position);
        float r = fbm(dir*2.6 + vec3(0.0, -uT*3.0, uT));
        vec3 p = position + dir * (r - 0.35) * uDeforma * 2.0;
        // lado de trás estica em línguas de fogo
        float tras = max(0.0, dot(dir, normalize(uCauda + 0.0001)));
        p += uCauda * pow(tras, 2.0) * (0.35 + 1.3 * n(dir*4.0 - vec3(uT*7.0)));
        vP = dir;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT, uCorte, uAlfa; varying vec3 vP; ${RUIDO}
      void main(){
        float v = fbm(vP*3.2 + vec3(uT*0.6, -uT*2.4, 0.0));
        if (v < uCorte) discard;
        vec3 c = vec3(0.42,0.05,0.02);
        if (v > 0.36) c = vec3(0.86,0.19,0.03);
        if (v > 0.47) c = vec3(1.0,0.48,0.04);
        if (v > 0.59) c = vec3(1.0,0.78,0.15);
        if (v > 0.71) c = vec3(1.0,0.97,0.72);
        gl_FragColor = vec4(c, uAlfa);
      }`,
    transparent: true,
  });
}

export class HeroFx {
  private scene: THREE.Scene;
  private efeitos: Efeito[] = [];
  public fogoBase = materialFogo();
  public esfera = new THREE.IcosahedronGeometry(1, 4);
  public pedra = new THREE.DodecahedronGeometry(1, 0);
  public cristal = new THREE.OctahedronGeometry(1, 0);
  public plano = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /**
   * Controle de tumulto: a 1ª skill de um tipo sai completa; repetidas (ou campo cheio) saem menores
   * e com menos pedaços. `escala` multiplica o tamanho e `qtd` a quantidade de partículas.
   */
  public lotacao(chave: string, grande = false) {
    const iguais = this.efeitos.filter((e) => e.chave === chave).length;
    const gigantes = this.efeitos.filter((e) => e.grande).length;
    const total = this.efeitos.filter((e) => !e.chave.startsWith('atk')).length;
    if (grande) return gigantes > 0 || iguais > 0 ? { escala: 0.7, qtd: 0.45 } : { escala: 1, qtd: 1 };
    if (iguais >= 3 || total >= 12) return { escala: 0.6, qtd: 0.3 };
    if (iguais >= 1 || total >= 7) return { escala: 0.8, qtd: 0.6 };
    return { escala: 1, qtd: 1 };
  }

  public criar(dur: number, delay: number, montar: (root: THREE.Group) => Efeito['tick'], chave = '', grande = false) {
    const root = new THREE.Group();
    root.visible = false;
    this.scene.add(root);
    this.efeitos.push({ chave, grande, t: -delay, dur, root, tick: montar(root) });
  }

  public update(dt: number) {
    for (let i = this.efeitos.length - 1; i >= 0; i--) {
      const e = this.efeitos[i];
      e.t += dt;
      if (e.t < 0) continue;
      if (e.t >= e.dur) {
        this.remover(e);
        this.efeitos.splice(i, 1);
        continue;
      }
      e.root.visible = true;
      e.tick(e.t, dt);
    }
  }

  private remover(e: Efeito) {
    this.scene.remove(e.root);
    // Geometrias compartilhadas e texturas ficam; materiais são de cada efeito.
    const fixas: THREE.BufferGeometry[] = [this.esfera, this.pedra, this.cristal, this.plano];
    e.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.material) for (const mat of [m.material].flat()) mat.dispose();
      if ((m.isMesh || (o as THREE.LineSegments).isLineSegments) && !fixas.includes(m.geometry)) m.geometry.dispose();
    });
  }

  public clear() {
    for (const e of this.efeitos) this.remover(e);
    this.efeitos = [];
  }

  public dispose() {
    this.clear();
    this.fogoBase.dispose();
    for (const g of [this.esfera, this.pedra, this.cristal, this.plano]) g.dispose();
    for (const t of texturas.values()) t.dispose();
    texturas.clear();
  }

  public fumaca(cor: number) {
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: texFumaca(), color: cor, transparent: true, depthWrite: false, opacity: 0 }));
  }

  public chao(tipo: 'queimado' | 'gelo') {
    const m = new THREE.Mesh(this.plano, new THREE.MeshBasicMaterial({ map: texChao(tipo), transparent: true, depthWrite: false, opacity: 0 }));
    m.position.y = 0.08;
    return m;
  }

  // -------------------------------------------------------------------------------------------
  // BOLA DE FOGO: cresce acima da mão, faz um arco soltando fumaça, explode e queima o chão
  // -------------------------------------------------------------------------------------------
  public fireball(o: { de: Ponto; ate: Ponto; escala: number; delay?: number; onImpacto?: () => void }) {
    const PREP = 0.42;
    const VOO = 0.48;
    const s = o.escala * 1.3 * this.lotacao('fogo').escala;
    const de = new THREE.Vector3(o.de[0], 2.0, o.de[1]);
    const ate = new THREE.Vector3(o.ate[0], 0.9, o.ate[1]);

    this.criar(PREP + VOO + 1.9, o.delay ?? 0, (root) => {
      const bola = new THREE.Mesh(this.esfera, this.fogoBase.clone());
      const boom = new THREE.Mesh(this.esfera, this.fogoBase.clone());
      const u = bola.material.uniforms;
      const ub = boom.material.uniforms;
      boom.visible = false;
      const chao = this.chao('queimado');
      chao.position.set(ate.x, 0.08, ate.z);
      root.add(bola, boom, chao);

      const gravetos = Array.from({ length: 12 }, () => {
        const m = new THREE.Mesh(this.esfera, new THREE.MeshBasicMaterial({ color: 0xffb020 }));
        root.add(m);
        return { m, a: Math.random() * Math.PI * 2, r: 0.7 + Math.random() * 0.6 };
      });
      const rastro = Array.from({ length: 16 }, (_, i) => {
        const sp = this.fumaca(i % 2 ? 0x3b3330 : 0x574a44);
        root.add(sp);
        return { sp, em: i / 16, pos: new THREE.Vector3(), rot: rnd(3) };
      });
      const brasas = Array.from({ length: 22 }, (_, i) => {
        const m = new THREE.Mesh(this.pedra, new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0x2b1a12 : i % 3 === 1 ? 0xff7a1a : 0xffd43b }));
        m.visible = false;
        root.add(m);
        const a = Math.random() * Math.PI * 2;
        const f = 1.5 + Math.random() * 3.2;
        return { m, v: new THREE.Vector3(Math.cos(a) * f, 2 + Math.random() * 3.5, Math.sin(a) * f), tam: 0.06 + Math.random() * 0.09 };
      });
      const nuvem = Array.from({ length: 9 }, () => {
        const sp = this.fumaca(0x332c2a);
        root.add(sp);
        return { sp, dx: rnd(1.1), dz: rnd(0.9), sobe: 0.7 + Math.random() * 1.1, rot: rnd(3) };
      });

      const ponto = (v: number, out: THREE.Vector3) => out.lerpVectors(de, ate, v).setY(de.y + (ate.y - de.y) * v + Math.sin(v * Math.PI) * 1.5);
      const antes = new THREE.Vector3();
      let bateu = false;

      return (t) => {
        u.uT.value = t;
        const prep = fase(t, 0, PREP);
        const voo = fase(t, PREP, VOO);
        const pos = suave(voo) * 0.35 + voo * voo * 0.65;
        bola.visible = t < PREP + VOO;
        ponto(pos, bola.position);
        const r = 0.5 * s * (sai(prep) + 0.06 * Math.sin(t * 30) * prep);
        bola.scale.setScalar(Math.max(0.001, r));
        ponto(Math.max(0, pos - 0.04), antes);
        u.uCauda.value.copy(antes).sub(bola.position);
        if (voo > 0) u.uCauda.value.normalize().multiplyScalar(1.5);
        else u.uCauda.value.set(0, 0.6 * prep, 0);

        // faíscas sugadas para dentro da bola enquanto ela cresce
        for (const g of gravetos) {
          const k = (prep * 2.2 + g.a) % 1;
          g.m.visible = t < PREP;
          g.m.position.set(de.x + Math.cos(g.a + t * 6) * g.r * (1 - k) * s, de.y + Math.sin(g.a * 3) * 0.5 * (1 - k), de.z + Math.sin(g.a + t * 6) * g.r * (1 - k) * s);
          g.m.scale.setScalar(0.05 * s * k + 0.01);
        }

        for (const f of rastro) {
          const nasce = PREP + f.em * VOO;
          const vida = fase(t, nasce, 0.55);
          f.sp.visible = vida > 0 && vida < 1;
          const v = f.em;
          ponto(suave(v) * 0.35 + v * v * 0.65, f.sp.position);
          f.sp.position.y += vida * 0.45;
          f.sp.scale.setScalar((0.45 + vida * 0.9) * s);
          f.sp.material.opacity = 0.7 * (1 - vida);
          f.sp.material.rotation = f.rot + vida;
        }

        const exp = fase(t, PREP + VOO, 0.55);
        if (exp <= 0) return;
        if (!bateu) {
          bateu = true;
          o.onImpacto?.();
        }
        boom.visible = exp < 1;
        boom.position.copy(ate);
        boom.scale.setScalar((0.5 + sai(exp) * 1.25) * s);
        ub.uT.value = t * 1.4;
        ub.uCorte.value = exp * 0.85;
        ub.uDeforma.value = 0.55;
        ub.uAlfa.value = 1 - exp * exp;

        const dtImp = t - PREP - VOO;
        for (const b of brasas) {
          const y = ate.y + b.v.y * dtImp - 5.5 * dtImp * dtImp;
          b.m.visible = y > 0.05 && dtImp < 1.1;
          b.m.position.set(ate.x + b.v.x * dtImp * s, y, ate.z + b.v.z * dtImp * s);
          b.m.scale.setScalar(b.tam * s);
          b.m.rotation.set(dtImp * 9, dtImp * 7, 0);
        }
        const fum = fase(t, PREP + VOO + 0.12, 1.3);
        for (const n of nuvem) {
          n.sp.visible = fum > 0;
          n.sp.position.set(ate.x + n.dx * s * sai(fum), ate.y + n.sobe * sai(fum), ate.z + n.dz * s * sai(fum));
          n.sp.scale.setScalar((0.7 + fum * 1.1) * s);
          n.sp.material.opacity = 0.75 * (1 - fum);
          n.sp.material.rotation = n.rot + fum * 0.8;
        }
        chao.scale.setScalar(sai(fase(t, PREP + VOO, 0.18)) * 3.0 * s);
        chao.material.opacity = 1 - fase(t, PREP + VOO + 0.9, 1.0);
      };
    }, 'fogo');
  }

  // -------------------------------------------------------------------------------------------
  // LANÇA DE GELO: cristais se juntam, formam a lança, ela gira, dispara e estilhaça
  // -------------------------------------------------------------------------------------------
  public iceLance(o: { de: Ponto; ate: Ponto; escala: number; delay?: number; onImpacto?: () => void }) {
    const PREP = 0.5;
    const VOO = 0.46;
    const s = o.escala * 1.3 * this.lotacao('gelo').escala;
    const de = new THREE.Vector3(o.de[0], 2.1, o.de[1]);
    const ate = new THREE.Vector3(o.ate[0], 1.0, o.ate[1]);
    const dir = ate.clone().sub(de).normalize();

    const gelo = (cor: number, opacidade = 1) =>
      new THREE.MeshStandardMaterial({ color: cor, emissive: 0x1b5f8a, roughness: 0.15, metalness: 0.25, flatShading: true, transparent: true, opacity: opacidade });

    this.criar(PREP + VOO + 1.6, o.delay ?? 0, (root) => {
      const lanca = new THREE.Group();
      const eixo = new THREE.Group(); // gira em torno do comprimento (eixo Y local)
      const corpo = new THREE.Mesh(this.cristal, gelo(0xbfeaff));
      corpo.scale.set(0.26, 1.35, 0.26);
      const miolo = new THREE.Mesh(this.cristal, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      miolo.scale.set(0.07, 1.0, 0.07);
      miolo.position.y = 0.1;
      eixo.add(corpo, miolo);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const lasca = new THREE.Mesh(this.cristal, gelo(i % 2 ? 0x6cc8f5 : 0xdff6ff, 0.92));
        lasca.scale.set(0.08, 0.42, 0.08);
        lasca.position.set(Math.cos(a) * 0.2, -0.45 - (i % 2) * 0.22, Math.sin(a) * 0.2);
        lasca.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        eixo.add(lasca);
      }
      lanca.add(eixo);
      lanca.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      root.add(lanca);

      const juntando = Array.from({ length: 14 }, (_, i) => {
        const m = new THREE.Mesh(this.cristal, gelo(i % 2 ? 0x9edcff : 0xffffff));
        root.add(m);
        const a = Math.random() * Math.PI * 2;
        return { m, ini: new THREE.Vector3(Math.cos(a) * (1 + Math.random()), rnd(0.9), Math.sin(a) * (1 + Math.random())), atraso: Math.random() * 0.45 };
      });
      const nevoa = Array.from({ length: 12 }, (_, i) => {
        const sp = this.fumaca(0xcdeeff);
        root.add(sp);
        return { sp, em: i / 12, dx: rnd(0.18), dy: rnd(0.18) };
      });
      const cacos = Array.from({ length: 24 }, (_, i) => {
        const m = new THREE.Mesh(this.cristal, gelo(i % 3 ? 0xbfeaff : 0xffffff));
        m.visible = false;
        root.add(m);
        const a = Math.random() * Math.PI * 2;
        const f = 1 + Math.random() * 3;
        return { m, v: new THREE.Vector3(Math.cos(a) * f + dir.x * 2, 1 + Math.random() * 3.5, Math.sin(a) * f + dir.z * 2), tam: 0.05 + Math.random() * 0.07 };
      });
      const pontas = Array.from({ length: 9 }, (_, i) => {
        const m = new THREE.Mesh(this.cristal, gelo(i % 2 ? 0x7fd0fa : 0xd8f4ff, 0.93));
        const a = (i / 9) * Math.PI * 2 + rnd(0.25);
        const r = i === 0 ? 0 : (0.45 + Math.random() * 0.35) * s;
        m.position.set(ate.x + Math.cos(a) * r, 0, ate.z + Math.sin(a) * r);
        m.rotation.set(Math.sin(a) * 0.45, rnd(2), -Math.cos(a) * 0.45);
        m.visible = false;
        root.add(m);
        return { m, alt: (i === 0 ? 1.15 : 0.45 + Math.random() * 0.5) * s, atraso: Math.random() * 0.1 };
      });
      const chao = this.chao('gelo');
      chao.position.set(ate.x, 0.08, ate.z);
      root.add(chao);
      let bateu = false;

      return (t) => {
        const prep = fase(t, 0, PREP);
        const voo = fase(t, PREP, VOO);
        const recuo = Math.sin(fase(t, PREP * 0.7, PREP * 0.3) * Math.PI * 0.5) * (1 - voo) * 0.45;
        lanca.visible = prep > 0.3 && t < PREP + VOO;
        lanca.position.lerpVectors(de, ate, voo * voo).addScaledVector(dir, -recuo);
        const forma = sai(fase(t, PREP * 0.3, PREP * 0.5));
        lanca.scale.set(forma * s, forma * s * (1 + voo * 0.35), forma * s);
        eixo.rotation.y = t * 9 + voo * 14;

        for (const c of juntando) {
          const k = suave(fase(t, c.atraso * PREP, PREP * 0.55));
          c.m.visible = k < 1;
          c.m.position.copy(de).addScaledVector(c.ini, (1 - k) * s);
          c.m.scale.set(0.05 * s, 0.16 * s, 0.05 * s);
          c.m.rotation.set(t * 7, t * 5, c.atraso * 9);
        }
        for (const n of nevoa) {
          const vida = fase(t, PREP + n.em * VOO, 0.45);
          n.sp.visible = vida > 0 && vida < 1;
          n.sp.position.lerpVectors(de, ate, n.em * n.em);
          n.sp.position.x += n.dx;
          n.sp.position.y += n.dy - vida * 0.3;
          n.sp.scale.setScalar((0.35 + vida * 0.8) * s);
          n.sp.material.opacity = 0.65 * (1 - vida);
        }

        const dtImp = t - PREP - VOO;
        if (dtImp < 0) return;
        if (!bateu) {
          bateu = true;
          o.onImpacto?.();
        }
        for (const c of cacos) {
          const y = ate.y + c.v.y * dtImp - 6 * dtImp * dtImp;
          c.m.visible = y > 0.05 && dtImp < 1;
          c.m.position.set(ate.x + c.v.x * dtImp * s, y, ate.z + c.v.z * dtImp * s);
          c.m.scale.set(c.tam * s, c.tam * 2.6 * s, c.tam * s);
          c.m.rotation.set(dtImp * 11, dtImp * 6, dtImp * 8);
        }
        const some = fase(dtImp, 1.05, 0.5);
        for (const p of pontas) {
          const k = fase(dtImp, p.atraso, 0.16);
          // brota passando um pouco do tamanho e volta
          const mola = k * (1 + 0.5 * Math.sin(k * Math.PI));
          p.m.visible = k > 0;
          p.m.scale.set(0.18 * s * (1 - some), Math.max(0.001, p.alt * mola * (1 - some)), 0.18 * s * (1 - some));
        }
        chao.scale.setScalar(sai(fase(dtImp, 0, 0.22)) * 2.6 * s);
        chao.material.opacity = 1 - fase(dtImp, 0.8, 0.7);
      };
    }, 'gelo');
  }

  // -------------------------------------------------------------------------------------------
  // TORNADO: funil em camadas girando, anda em zigue-zague puxando poeira e pedras
  // -------------------------------------------------------------------------------------------
  public tornado(o: { de: Ponto; ate: Ponto; escala: number; cor: number; dur?: number; delay?: number; lado?: 1 | -1 }) {
    const dur = o.dur ?? 2.2;
    const s = o.escala * 1.3 * this.lotacao('tornado').escala;
    const lado = o.lado ?? 1;
    const dx = o.ate[0] - o.de[0];
    const dz = o.ate[1] - o.de[1];
    const len = Math.hypot(dx, dz) || 1;
    const px = -dz / len;
    const pz = dx / len;
    const ALT = 2.9;

    this.criar(dur, o.delay ?? 0, (root) => {
      const funil = new THREE.Group();
      root.add(funil);
      const camadas = [
        { base: 0.1, topo: 1.05, giro: 2.2, alfa: 1, cor: new THREE.Color(o.cor) },
        { base: 0.2, topo: 0.78, giro: 3.4, alfa: 0.95, cor: new THREE.Color(o.cor).lerp(new THREE.Color(0xffffff), 0.55) },
        { base: 0.06, topo: 1.35, giro: 1.4, alfa: 0.8, cor: new THREE.Color(o.cor).multiplyScalar(0.5) },
      ].map((c, i) => {
        const geo = new THREE.CylinderGeometry(c.topo, c.base, ALT, 28, 14, true).translate(0, ALT / 2, 0);
        const map = texVento().clone();
        map.repeat.set(2, 1);
        map.offset.set(i * 0.31, 0);
        const mat = new THREE.MeshBasicMaterial({ map, color: c.cor, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
        const mesh = new THREE.Mesh(geo, mat);
        funil.add(mesh);
        const original = Float32Array.from(geo.attributes.position.array);
        return { ...c, geo, mat, map, mesh, original, i };
      });

      const detritos = Array.from({ length: 26 }, (_, i) => {
        const m = new THREE.Mesh(this.pedra, new THREE.MeshStandardMaterial({ color: i % 2 ? 0x6b4f3a : 0x8b8178, roughness: 1, flatShading: true, transparent: true }));
        root.add(m);
        return { m, h: Math.random(), a: Math.random() * Math.PI * 2, v: 0.35 + Math.random() * 0.6, tam: 0.05 + Math.random() * 0.09 };
      });
      const poeira = Array.from({ length: 16 }, (_, i) => {
        const sp = this.fumaca(i % 2 ? 0xc9b59a : 0xa8947c);
        root.add(sp);
        return { sp, a: (i / 16) * Math.PI * 2, em: i / 16 };
      });

      const centro = (u: number) => {
        const zig = Math.sin(u * Math.PI * 5) * 1.15 * Math.sin(Math.min(1, u * 2.2) * Math.PI * 0.5) * lado;
        return [
          Math.max(-5.2, Math.min(5.2, o.de[0] + dx * u + px * zig)),
          Math.max(-3.6, Math.min(3.6, o.de[1] + dz * u + pz * zig)),
        ] as const;
      };

      return (t) => {
        const u = t / dur;
        const nasce = sai(fase(t, 0, 0.35));
        const morre = fase(u, 0.82, 0.18);
        const [x, z] = centro(u);
        const [xa, za] = centro(Math.max(0, u - 0.03));
        funil.position.set(x, 0.02, z);
        // inclina contra o movimento, como um funil sendo arrastado
        funil.rotation.set(-(z - za) * 0.9, 0, (x - xa) * 0.9);
        funil.scale.set(s * nasce * (1 + morre * 0.7), s * nasce * (1 - morre * 0.55), s * nasce * (1 + morre * 0.7));

        for (const c of camadas) {
          c.map.offset.x = c.i * 0.31 + t * c.giro * 0.7;
          c.mesh.rotation.y = t * c.giro * 2.4;
          c.mat.opacity = c.alfa * nasce * (1 - morre);
          // o funil "serpenteia": cada altura balança num tempo diferente
          const p = c.geo.attributes.position as THREE.BufferAttribute;
          for (let k = 0; k < p.count; k++) {
            const y = c.original[k * 3 + 1];
            const f = y / ALT;
            p.setX(k, c.original[k * 3] + Math.sin(t * 9 - f * 6 + c.i) * 0.24 * f);
            p.setZ(k, c.original[k * 3 + 2] + Math.cos(t * 7 - f * 5 + c.i) * 0.2 * f);
          }
          p.needsUpdate = true;
        }

        for (const d of detritos) {
          const h = (d.h + t * d.v) % 1;
          const r = (0.25 + h * 1.15) * s * (1 + morre * 2);
          const a = d.a + t * (11 - h * 5);
          d.m.position.set(x + Math.cos(a) * r, h * ALT * s * 0.9 * (1 - morre * 0.6), z + Math.sin(a) * r);
          d.m.scale.setScalar(d.tam * s * nasce);
          d.m.rotation.set(t * 8 + d.a, t * 6, 0);
          (d.m.material as THREE.MeshStandardMaterial).opacity = (1 - morre) * Math.min(1, (1 - h) * 4);
        }
        for (const q of poeira) {
          const k = (q.em + t * 1.4) % 1;
          const [qx, qz] = centro(Math.max(0, u - k * 0.09));
          const a = q.a + t * 8;
          q.sp.position.set(qx + Math.cos(a) * (0.35 + k * 0.8) * s, 0.2 + k * 0.45, qz + Math.sin(a) * (0.35 + k * 0.8) * s);
          q.sp.scale.setScalar((0.4 + k * 0.9) * s);
          q.sp.material.opacity = 0.75 * (1 - k) * nasce * (1 - morre);
          q.sp.material.rotation = a;
        }
      };
    }, 'tornado');
  }
}
