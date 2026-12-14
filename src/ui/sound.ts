// Efeitos sonoros sintetizados na hora (Web Audio), no estilo 8 bits do jogo: nenhum arquivo de áudio.
// O som pode ser desligado no topo da tela; a escolha fica salva no navegador.

import { useSyncExternalStore } from 'react';

export type SoundName =
  | 'lance' // você deu um lance
  | 'cobriram' // cobriram seu lance
  | 'compra' // você arrematou
  | 'vendido' // outro arrematou
  | 'apito' // começa a rodada
  | 'critico-carga' // carregando poder no ataque crítico físico
  | 'critico-impacto' // estouro do impacto crítico físico
  | 'crit-guerreiro' // crítico seco e metálico do Guerreiro
  | 'crit-tanque' // crítico grave e seco do Tanque
  | 'crit-assassino' // crítico cortante curtíssimo do Assassino
  | 'crit-mago' // crítico elétrico seco do Mago
  | 'crit-curandeiro' // crítico cristalino seco do Curandeiro
  | 'magia' // explosão do mago
  | 'magia-critico-carga' // carregando super magia crítica do mago
  | 'magia-critico-impacto' // estouro prismático da magia crítica do mago
  | 'golpe-final-zoom' // zoom dramático do golpe final do campeonato
  | 'golpe-final-zoom-2' // segundo zoom na carta que vai cair
  | 'golpe-final-impacto' // impacto explosivo do golpe final
  | 'cura' // luz de cura do curandeiro
  | 'ko' // lutador caiu
  | 'fim' // acabou uma luta que não é sua
  | 'vitoria'
  | 'empate'
  | 'derrota'
  | 'final' // chegou a final
  | 'campeao'
  | 'porta' // porta de aço fecha antes do Chorinho
  | 'carta' // carta comum vira na mesa
  | 'carta-rara'
  | 'carta-lendaria' // começa no tremor; o estouro vem ~0,9 s depois
  | 'roleta-tick' // clique rápido da roleta de cartas passando no pino
  | 'alavanca' // puxada mecânica da alavanca da Máquina T-Systems
  | 'slot-stop-bom' // 1º cilindro do caça-níquel travou em prêmio bom!
  | 'slot-stop-bom-2' // 2º prêmio bom seguido (tom mais alto de combo!)
  | 'slot-stop-bom-3' // 3º prêmio bom seguido (combo máximo 3/3!)
  | 'slot-stop-ruim' // cilindro travou em corte de verba / downgrade
  | 'slot-stop-neutro' // cilindro travou em nada
  | 'slot-jackpot' // explosão prismática de jackpot na carta!
  | 'dados-copo' // dados chacoalhando no copo
  | 'mentiroso' // batida na mesa + sirene dramática de MENTIROSO!
  | 'roleta-click' // gatilho da roleta russa clicou vazio (escapou!)
  | 'roleta-tiro'; // disparo pesado da roleta russa (-HP!)

const KEY = 't-fight:som';
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'off';
const listeners = new Set<() => void>();

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): { c: AudioContext; out: GainNode } {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { c: ctx, out: master! };
}

// O navegador só libera áudio depois de um clique: aproveita o primeiro.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => !muted && audio(), { passive: true });
}

type Wave = OscillatorType;

function tone(at: number, freq: number, dur: number, opts: { wave?: Wave; vol?: number; slide?: number } = {}) {
  const { c, out } = audio();
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = opts.wave ?? 'square';
  osc.frequency.setValueAtTime(freq, at);
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(opts.slide, at + dur);
  const vol = opts.vol ?? 0.5;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function noise(at: number, dur: number, opts: { vol?: number; freq?: number; type?: BiquadFilterType } = {}) {
  const { c, out } = audio();
  const len = Math.ceil(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = opts.type ?? 'lowpass';
  filter.frequency.value = opts.freq ?? 1200;
  const g = c.createGain();
  g.gain.setValueAtTime(opts.vol ?? 0.5, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter).connect(g).connect(out);
  src.start(at);
}

/** Notas em sequência: [frequência, duração]. */
function melody(at: number, notes: [number, number][], opts: { wave?: Wave; vol?: number } = {}) {
  let t = at;
  for (const [f, d] of notes) {
    if (f > 0) tone(t, f, d * 0.95, opts);
    t += d;
  }
}

const N = { C4: 262, E4: 330, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, B5: 988, C6: 1047, E6: 1319, G3: 196, Eb4: 311, D4: 294, Bb3: 233 };

export function play(name: SoundName, delaySec = 0) {
  if (muted) return;
  let t: number;
  try {
    t = audio().c.currentTime + 0.01 + delaySec;
  } catch {
    return;
  }
  switch (name) {
    case 'lance':
      tone(t, N.A5, 0.07, { vol: 0.3 });
      break;
    case 'cobriram':
      melody(t, [[N.E5, 0.08], [N.C5, 0.12]], { vol: 0.3 });
      break;
    case 'compra':
      // Moeda: duas notas rápidas e um brilho.
      melody(t, [[N.B5, 0.07], [N.E6, 0.22]], { vol: 0.35 });
      tone(t + 0.07, N.E6 * 2, 0.18, { wave: 'triangle', vol: 0.12 });
      break;
    case 'vendido':
      // Martelo do leiloeiro.
      noise(t, 0.08, { vol: 0.6, freq: 900 });
      tone(t, 140, 0.12, { wave: 'triangle', vol: 0.5, slide: 70 });
      break;
    case 'apito':
      for (let i = 0; i < 3; i++) tone(t + i * 0.05, 2100 + (i % 2) * 180, 0.05, { wave: 'sine', vol: 0.18 });
      tone(t + 0.15, 2200, 0.35, { wave: 'sine', vol: 0.2 });
      break;
    case 'critico-carga':
      // Som de energia subindo ("carregando poder") antes da pancada crítica.
      tone(t, 220, 0.28, { wave: 'sawtooth', vol: 0.13, slide: 880 });
      tone(t, 330, 0.28, { wave: 'triangle', vol: 0.17, slide: 1320 });
      noise(t, 0.24, { vol: 0.08, freq: 2400, type: 'bandpass' });
      break;
    case 'critico-impacto':
      // Estouro pesado com brilho agudo no instante exato do impacto crítico.
      noise(t, 0.16, { vol: 0.42, freq: 1200 });
      tone(t, 220, 0.2, { wave: 'triangle', vol: 0.38, slide: 52 });
      melody(t, [[N.G5, 0.045], [N.C6, 0.16]], { wave: 'square', vol: 0.15 });
      break;
    case 'crit-guerreiro':
      // Pancada metálica seca e pesada de espada (CLANG-SNAP curto)
      noise(t, 0.075, { vol: 0.52, freq: 2600, type: 'bandpass' });
      tone(t, 195, 0.11, { wave: 'triangle', vol: 0.48, slide: 54 });
      tone(t, 920, 0.075, { wave: 'sawtooth', vol: 0.22, slide: 380 });
      break;
    case 'crit-tanque':
      // Baque seco, denso e grave de martelo/escudo (THUD-CRACK curto)
      noise(t, 0.085, { vol: 0.58, freq: 620, type: 'lowpass' });
      tone(t, 135, 0.125, { wave: 'sine', vol: 0.56, slide: 36 });
      tone(t, 310, 0.06, { wave: 'square', vol: 0.2, slide: 85 });
      break;
    case 'crit-assassino':
      // Corte rasgado curtíssimo e afiado de lâmina (SHING-SLICE seco)
      noise(t, 0.055, { vol: 0.46, freq: 4800, type: 'highpass' });
      tone(t, 2400, 0.068, { wave: 'sawtooth', vol: 0.22, slide: 760 });
      tone(t + 0.015, 1650, 0.055, { wave: 'triangle', vol: 0.24, slide: 520 });
      break;
    case 'crit-mago':
      // Estalo arcano elétrico seco e curto (ZAP-CRACK)
      noise(t, 0.07, { vol: 0.44, freq: 3400, type: 'bandpass' });
      tone(t, 1480, 0.09, { wave: 'square', vol: 0.24, slide: 210 });
      tone(t + 0.01, 1920, 0.08, { wave: 'sine', vol: 0.2, slide: 880 });
      break;
    case 'crit-curandeiro':
      // Pulso sagrado cristalino seco e marcante (PING-SMITE curto)
      noise(t, 0.05, { vol: 0.3, freq: 2900, type: 'bandpass' });
      tone(t, 1568, 0.095, { wave: 'triangle', vol: 0.34, slide: 784 });
      tone(t, 260, 0.09, { wave: 'sine', vol: 0.32, slide: 110 });
      break;
    case 'magia':
      noise(t, 0.18, { vol: 0.32, freq: 1400 });
      tone(t, 280, 0.22, { wave: 'sawtooth', vol: 0.2, slide: 75 });
      tone(t, 760, 0.16, { wave: 'triangle', vol: 0.14, slide: 380 });
      break;
    case 'magia-critico-carga':
      // Acorde arcano subindo com cintilação mágica enquanto o Super Rasengan cresce.
      tone(t, 260, 0.36, { wave: 'sine', vol: 0.18, slide: 780 });
      tone(t, 390, 0.36, { wave: 'triangle', vol: 0.16, slide: 1170 });
      tone(t + 0.06, 520, 0.3, { wave: 'sine', vol: 0.12, slide: 1560 });
      noise(t, 0.32, { vol: 0.1, freq: 3200, type: 'bandpass' });
      break;
    case 'magia-critico-impacto':
      // Explosão arcana profunda + chuva de brilho prismático.
      noise(t, 0.28, { vol: 0.45, freq: 1500 });
      tone(t, 180, 0.32, { wave: 'sawtooth', vol: 0.28, slide: 42 });
      tone(t, 110, 0.35, { wave: 'sine', vol: 0.42, slide: 36 });
      melody(t + 0.02, [[N.E5, 0.04], [N.A5, 0.04], [N.C6, 0.05], [N.E6, 0.18]], { wave: 'triangle', vol: 0.18 });
      noise(t + 0.04, 0.22, { vol: 0.12, freq: 5200, type: 'highpass' });
      break;
    case 'golpe-final-zoom':
      // Efeito de zoom cinematográfico (whoosh + bass drop + carga de tensão subindo).
      noise(t, 0.42, { vol: 0.34, freq: 950, type: 'bandpass' });
      tone(t, 96, 0.55, { wave: 'sine', vol: 0.48, slide: 38 });
      tone(t + 0.48, 175, 1.65, { wave: 'sawtooth', vol: 0.13, slide: 740 });
      tone(t + 0.48, 262, 1.65, { wave: 'triangle', vol: 0.15, slide: 1110 });
      noise(t + 0.7, 1.35, { vol: 0.09, freq: 2600, type: 'bandpass' });
      break;
    case 'golpe-final-zoom-2':
      // Segundo corte/zoom dramático na carta alvo.
      noise(t, 0.28, { vol: 0.3, freq: 1500, type: 'bandpass' });
      tone(t, 145, 0.34, { wave: 'triangle', vol: 0.38, slide: 52 });
      break;
    case 'golpe-final-impacto':
      // Detonação final pesada + estilhaço cristalino.
      noise(t, 0.48, { vol: 0.58, freq: 1100 });
      tone(t, 155, 0.62, { wave: 'sine', vol: 0.55, slide: 28 });
      tone(t, 275, 0.42, { wave: 'sawtooth', vol: 0.24, slide: 46 });
      melody(t + 0.04, [[N.E6, 0.055], [N.C6, 0.075], [N.G5, 0.24]], { wave: 'square', vol: 0.14 });
      break;
    case 'cura':
      melody(t, [[N.E5, 0.055], [N.G5, 0.055], [N.B5, 0.14]], { wave: 'sine', vol: 0.18 });
      break;
    case 'ko':
      noise(t, 0.18, { vol: 0.45, freq: 700 });
      tone(t, 330, 0.28, { vol: 0.28, slide: 60 });
      break;
    case 'fim':
      tone(t, 2200, 0.18, { wave: 'sine', vol: 0.16 });
      tone(t + 0.22, 2200, 0.4, { wave: 'sine', vol: 0.16 });
      break;
    case 'vitoria':
      melody(t, [[N.C5, 0.1], [N.E5, 0.1], [N.G5, 0.1], [N.C6, 0.32]], { vol: 0.32 });
      melody(t, [[N.C4, 0.3], [N.G4, 0.32]], { wave: 'triangle', vol: 0.3 });
      break;
    case 'empate':
      melody(t, [[N.G4, 0.14], [N.G4, 0.24]], { vol: 0.25 });
      break;
    case 'derrota':
      melody(t, [[N.G4, 0.16], [N.Eb4, 0.16], [N.D4, 0.16], [N.Bb3, 0.42]], { wave: 'triangle', vol: 0.4 });
      break;
    case 'final':
      // Gongo dourado: grave com brilho por cima.
      tone(t, 110, 1.4, { wave: 'sine', vol: 0.5 });
      tone(t, 220 * 1.5, 1.1, { wave: 'triangle', vol: 0.12 });
      noise(t, 0.3, { vol: 0.15, freq: 3000, type: 'highpass' });
      break;
    case 'campeao':
      melody(
        t,
        [[N.G4, 0.12], [N.C5, 0.12], [N.E5, 0.12], [N.G5, 0.24], [N.E5, 0.12], [N.G5, 0.5]],
        { vol: 0.32 },
      );
      melody(t, [[N.C4, 0.36], [N.G3, 0.36], [N.C4, 0.6]], { wave: 'triangle', vol: 0.32 });
      noise(t + 0.72, 0.6, { vol: 0.1, freq: 6000, type: 'highpass' });
      break;
    case 'porta':
      // Porta de aço batendo: estrondo grave com um chiado metálico.
      noise(t, 0.35, { vol: 0.6, freq: 600 });
      tone(t, 95, 0.45, { wave: 'sawtooth', vol: 0.35, slide: 45 });
      noise(t + 0.02, 0.18, { vol: 0.2, freq: 3500, type: 'highpass' });
      break;
    case 'carta':
      // Carta virando: um "fwip" curto.
      noise(t, 0.09, { vol: 0.35, freq: 2500, type: 'highpass' });
      tone(t + 0.04, N.E5, 0.08, { wave: 'triangle', vol: 0.18 });
      break;
    case 'carta-rara':
      noise(t, 0.1, { vol: 0.35, freq: 2500, type: 'highpass' });
      melody(t + 0.04, [[N.E5, 0.08], [N.B5, 0.26]], { wave: 'triangle', vol: 0.28 });
      tone(t + 0.12, N.B5 * 2, 0.2, { wave: 'sine', vol: 0.08 });
      break;
    case 'carta-lendaria':
      // Tremor crescendo, depois estouro com arpejo e brilho.
      tone(t, 55, 0.9, { wave: 'sawtooth', vol: 0.12, slide: 110 });
      noise(t, 0.9, { vol: 0.08, freq: 400 });
      noise(t + 0.9, 0.35, { vol: 0.5, freq: 700 });
      tone(t + 0.9, 90, 0.5, { wave: 'sine', vol: 0.55, slide: 40 });
      melody(t + 0.92, [[N.C5, 0.07], [N.E5, 0.07], [N.G5, 0.07], [N.C6, 0.45]], { vol: 0.28 });
      noise(t + 1.0, 0.8, { vol: 0.1, freq: 6000, type: 'highpass' });
      break;
    case 'roleta-tick':
      // Clique seco e crocante de pino batendo na divisória da roleta.
      noise(t, 0.022, { vol: 0.26, freq: 3600, type: 'bandpass' });
      tone(t, 1320, 0.026, { wave: 'triangle', vol: 0.22, slide: 680 });
      break;
    case 'alavanca':
      // Puxada pesada de alavanca de cassino + mola metálica subindo.
      noise(t, 0.11, { vol: 0.45, freq: 850 });
      tone(t, 240, 0.16, { wave: 'sawtooth', vol: 0.34, slide: 95 });
      tone(t + 0.14, 180, 0.22, { wave: 'triangle', vol: 0.28, slide: 640 });
      break;
    case 'slot-stop-bom':
      // Trava mecânica + acorde brilhante de cassino (1º hit bom - Dó Maior)!
      noise(t, 0.06, { vol: 0.38, freq: 1400 });
      melody(t + 0.02, [[N.E5, 0.065], [N.G5, 0.065], [N.C6, 0.18], [N.E6, 0.26]], { wave: 'triangle', vol: 0.34 });
      tone(t + 0.12, N.E6 * 1.5, 0.24, { wave: 'sine', vol: 0.14 });
      break;
    case 'slot-stop-bom-2':
      // 2º hit bom na mesma carta: sobe o tom (Sol Maior brilhante) aumentando a tensão do combo!
      noise(t, 0.06, { vol: 0.4, freq: 1750 });
      melody(t + 0.02, [[N.G5, 0.06], [N.B5, 0.06], [N.E6, 0.16], [N.G5 * 2, 0.28]], { wave: 'triangle', vol: 0.36 });
      tone(t + 0.11, N.G5 * 3, 0.26, { wave: 'sine', vol: 0.16 });
      break;
    case 'slot-stop-bom-3':
      // 3º hit bom seguido (COMBO 3/3 T-SYSTEMS!): oitava super aguda explosiva!
      noise(t, 0.08, { vol: 0.44, freq: 2200 });
      melody(t + 0.015, [[N.C6, 0.055], [N.E6, 0.055], [N.G5 * 2, 0.07], [N.C6 * 2, 0.34]], { wave: 'triangle', vol: 0.38 });
      tone(t + 0.1, N.E6 * 2, 0.32, { wave: 'sine', vol: 0.2 });
      break;
    case 'slot-stop-ruim':
      // Trava + buzina cômica descendente de "corte do RH" (wah-wah).
      noise(t, 0.07, { vol: 0.36, freq: 900 });
      tone(t + 0.03, 310, 0.18, { wave: 'sawtooth', vol: 0.28, slide: 230 });
      tone(t + 0.21, 225, 0.32, { wave: 'sawtooth', vol: 0.3, slide: 128 });
      break;
    case 'slot-stop-neutro':
      // Trava seca do rolo sem prêmio.
      noise(t, 0.065, { vol: 0.36, freq: 1050 });
      tone(t, 190, 0.09, { wave: 'triangle', vol: 0.32, slide: 110 });
      break;
    case 'slot-jackpot':
      // Fanfarra explosiva de JACKPOT com cascata de moedas!
      noise(t, 0.22, { vol: 0.42, freq: 1600 });
      melody(
        t + 0.02,
        [[N.C5, 0.06], [N.E5, 0.06], [N.G5, 0.06], [N.C6, 0.09], [N.G5, 0.06], [N.C6, 0.08], [N.E6, 0.38]],
        { wave: 'square', vol: 0.26 },
      );
      for (let i = 0; i < 6; i++) {
        tone(t + 0.18 + i * 0.07, 1760 + (i % 2) * 340, 0.08, { wave: 'sine', vol: 0.16 });
      }
      break;
    case 'dados-copo':
      // Dados batendo dentro do copo (4 sacudidas rápidas).
      for (let i = 0; i < 4; i++) {
        const off = i * 0.068;
        noise(t + off, 0.042, { vol: 0.34, freq: 2400 + i * 260, type: 'bandpass' });
        tone(t + off, 420 + (i % 2) * 140, 0.035, { wave: 'triangle', vol: 0.18 });
      }
      break;
    case 'mentiroso':
      // Pancada seca na mesa + acorde dramático de acusação!
      noise(t, 0.16, { vol: 0.62, freq: 780 });
      tone(t, 130, 0.24, { wave: 'sine', vol: 0.55, slide: 48 });
      tone(t + 0.04, 466, 0.14, { wave: 'sawtooth', vol: 0.28 });
      tone(t + 0.19, 622, 0.36, { wave: 'sawtooth', vol: 0.32, slide: 587 });
      break;
    case 'roleta-click':
      // Clique metálico seco do cão do revólver batendo em câmara vazia.
      noise(t, 0.03, { vol: 0.44, freq: 4200, type: 'bandpass' });
      tone(t, 1680, 0.035, { wave: 'square', vol: 0.24, slide: 740 });
      break;
    case 'roleta-tiro':
      // Estouro pesado de revólver com grave profundo e eco metálico!
      noise(t, 0.42, { vol: 0.68, freq: 1350 });
      noise(t + 0.02, 0.26, { vol: 0.32, freq: 4400, type: 'highpass' });
      tone(t, 165, 0.46, { wave: 'sine', vol: 0.62, slide: 30 });
      tone(t, 320, 0.22, { wave: 'sawtooth', vol: 0.35, slide: 55 });
      break;
  }
}

/** Um som montado nota a nota: ['t', início, freq, duração, onda, volume, freqFinal] ou ['n', início, duração, volume, freq, filtro]. */
export type Nota = ['t', number, number, number, Wave, number, number] | ['n', number, number, number, number, BiquadFilterType];

export function playNotas(notas: Nota[], ritmo = 1) {
  if (muted) return;
  try {
    const t = audio().c.currentTime + 0.01;
    for (const n of notas) {
      if (n[0] === 't') tone(t + n[1] * ritmo, n[2], n[3] * ritmo, { wave: n[4], vol: n[5], slide: n[6] || undefined });
      else noise(t + n[1] * ritmo, n[2] * ritmo, { vol: n[3], freq: n[4], type: n[5] });
    }
  } catch {
    // Navegador sem áudio: o jogo segue mudo.
  }
}

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem(KEY, m ? 'off' : 'on');
  if (!m) play('lance');
  listeners.forEach((l) => l());
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => muted,
  );
}
