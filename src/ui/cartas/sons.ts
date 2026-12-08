// Um som por carta (as opções A escolhidas no design), sintetizado como o resto do jogo.

import type { CartaId } from '../../engine/cartas';
import type { Nota } from '../sound';

const t = (at: number, f: number, d: number, w: OscillatorType = 'square', v = 0.4, s = 0): Nota => ['t', at, f, d, w, v, s];
const n = (at: number, d: number, v = 0.4, f = 1200, filtro: BiquadFilterType = 'lowpass'): Nota => ['n', at, d, v, f, filtro];

export const SONS: Record<CartaId, Nota[]> = {
  // Fanfarra subindo.
  promocao: [t(0, 523, 0.1, 'square', 0.3), t(0.11, 659, 0.1, 'square', 0.3), t(0.22, 784, 0.1, 'square', 0.3), t(0.33, 1047, 0.45, 'square', 0.35), t(0.33, 262, 0.5, 'triangle', 0.35)],
  // Cliques desacelerando e um plim.
  roleta: [...[0, 0.07, 0.14, 0.21, 0.29, 0.38, 0.48, 0.6, 0.74, 0.9, 1.1].map((a) => t(a, 700, 0.03, 'square', 0.25)), t(1.35, 988, 0.1), t(1.45, 1319, 0.4)],
  // Três viradas de carta.
  olheiro: [0, 0.4, 0.8].flatMap((a) => [n(a, 0.09, 0.4, 2500, 'highpass'), t(a + 0.04, 659, 0.08, 'triangle', 0.2)]),
  // Molinete e splash.
  'segunda-chance': [...Array.from({ length: 10 }, (_, i) => t(i * 0.07, 500 + i * 60, 0.03, 'square', 0.18)), n(0.8, 0.35, 0.5, 1400), t(1.1, 659, 0.1), t(1.2, 880, 0.3)],
  // Bipe de Pix, vai e volta.
  troca: [t(0, 1175, 0.09, 'sine', 0.35), t(0.1, 1568, 0.14, 'sine', 0.35), n(0.4, 0.4, 0.2, 2000, 'highpass'), t(0.95, 1568, 0.09, 'sine', 0.35), t(1.05, 1175, 0.2, 'sine', 0.35)],
  // Zumbido e nota triste.
  praga: [t(0, 190, 0.5, 'sawtooth', 0.18, 240), t(0.12, 233, 0.6, 'sawtooth', 0.15, 180), t(0.45, 210, 0.6, 'sawtooth', 0.18, 260), t(0.8, 250, 0.5, 'sawtooth', 0.12, 150), t(1.35, 196, 0.16, 'triangle', 0.4), t(1.52, 147, 0.4, 'triangle', 0.4)],
  // Elevador descendo e ding.
  rebaixamento: [t(0, 784, 0.18, 'sine', 0.3), t(0.2, 587, 0.18, 'sine', 0.3), t(0.4, 440, 0.18, 'sine', 0.3), t(0.6, 330, 0.18, 'sine', 0.3), t(1, 1319, 0.5, 'sine', 0.35)],
  // Apito de êmbolo.
  marmita: [t(0, 500, 0.45, 'sine', 0.3, 1500), t(0.7, 1500, 0.5, 'sine', 0.3, 400), t(1.35, 196, 0.2, 'triangle', 0.4)],
  // Carimbada e derrota.
  rh: [n(0, 0.3, 0.12, 3000, 'highpass'), n(0.6, 0.1, 0.8, 900), t(0.6, 140, 0.18, 'triangle', 0.6, 60), t(1, 311, 0.2, 'triangle', 0.35), t(1.22, 233, 0.45, 'triangle', 0.35)],
  // Duas marteladas e acorde.
  habeas: [n(0.35, 0.08, 0.8, 1000), t(0.35, 160, 0.12, 'triangle', 0.6, 80), n(0.65, 0.08, 0.8, 1000), t(0.65, 160, 0.12, 'triangle', 0.6, 80), t(0.95, 523, 0.35, 'triangle', 0.3), t(1.05, 659, 0.35, 'triangle', 0.3), t(1.15, 784, 0.35, 'triangle', 0.3)],
  // Sobe, desce e acerta.
  reverso: [t(0, 300, 0.4, 'square', 0.25, 900), t(0.45, 900, 0.4, 'square', 0.25, 300), n(1.1, 0.2, 0.5, 700), t(1.1, 523, 0.1), t(1.2, 392, 0.3)],
  // Musiquinha com chiado de brasa.
  rodizio: [n(0, 1.4, 0.15, 5000, 'highpass'), ...[392, 440, 494, 523, 494, 523, 587, 659].map((f, i) => t(0.1 + i * 0.16, f, 0.15, 'triangle', 0.3))],
  // Marcha com bumbo.
  comunismo: [t(0, 196, 0.25, 'sawtooth', 0.25), t(0.28, 196, 0.12, 'sawtooth', 0.25), t(0.42, 262, 0.45, 'sawtooth', 0.28), t(0.9, 330, 0.25, 'sawtooth', 0.25), t(1.18, 392, 0.6, 'sawtooth', 0.28), n(0, 0.1, 0.5, 400), n(0.42, 0.1, 0.5, 400), n(0.9, 0.1, 0.5, 400)],
  // Cri, cri.
  peter: [0.3, 0.38, 0.46, 1.1, 1.18, 1.26].map((a) => t(a, 4200, 0.045, 'sine', 0.18)),
};
