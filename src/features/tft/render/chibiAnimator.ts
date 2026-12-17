// Máquina de animação 3D dos bonequinhos Chibi (idle, corrida, ataques por classe, ults e reações).

import type { SkillAnim } from '../battle/baseSkills';
import type { ChibiRig } from './chibi';

export interface ChibiAnimState {
  walking: boolean;
  /** Progresso normalizado do ataque básico (0 = parado, 0..1 durante o golpe). */
  attackProgress: number;
  /** Contador de ataques para alternar combos (ex.: esquerda/direita no Assassino). */
  attackCount?: number;
  /** Tempo restante de castGlow (> 0 durante Ultimate / Super Poder). */
  castGlow: number;
  /** Progresso normalizado da Ultimate / Super Poder (0..1). */
  castProgress?: number;
  /** True quando o herói está disparando um Super Poder ★★★! */
  isStar3Cast?: boolean;
  /** Pose de corpo da Habilidade Base em andamento (soco, mortal, arremesso...). Sem valor = pose padrão da classe. */
  skillAnim?: SkillAnim;
  hitFlash: number;
  stunned?: boolean;
  hasted?: boolean;
  /** Ângulo Y atual do corpo encarando o alvo (a cabeça contra-rotaciona para o meme ficar sempre visível pra câmera!). */
  facingY?: number;
}

/** Curva suave em 3 tempos: preparação (wind-up) → impacto explosivo → retorno. */
function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

/** Anima pernas, tronco, braços, armas, squash-and-stretch, ults por classe e reações do boneco 3D! */
export function animateChibiRig(rig: ChibiRig, time: number, phaseOffset: number, state: ChibiAnimState) {
  const {
    walking,
    attackProgress,
    attackCount = 0,
    castGlow,
    castProgress = 0,
    isStar3Cast = false,
    skillAnim,
    hitFlash,
    stunned = false,
    hasted = false,
    facingY = 0,
  } = state;

  // Reset base limpo de todas as 8 articulações antes de compor a pose do frame
  let bodyY = 0;
  let bodyRotX = 0;
  let bodyRotY = 0;
  let bodyRotZ = 0;
  let scaleX = 1;
  let scaleY = 1;
  let scaleZ = 1;

  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  // Atenção ao sinal de Z: braço aponta em -Y, então leftArm.z < 0 abre pra FORA e rightArm.z > 0 abre pra FORA!
  rig.leftArm.rotation.set(0, 0, -0.28);
  rig.rightArm.rotation.set(0, 0, 0.28);
  rig.leftElbow.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0);

  // 1. Base: Stun / Caminhada por classe / Idle com postura exclusiva por classe!
  if (stunned) {
    const dizzy = time * 11 + phaseOffset;
    bodyY = -0.02;
    bodyRotZ = Math.sin(dizzy) * 0.22;
    bodyRotX = Math.cos(dizzy) * 0.14;
    rig.leftLeg.rotation.set(-0.2, 0, -0.08);
    rig.rightLeg.rotation.set(-0.2, 0, 0.08);
    rig.leftKnee.rotation.x = 0.35;
    rig.rightKnee.rotation.x = 0.35;
    rig.leftArm.rotation.set(-0.3, 0, -0.72 - Math.sin(dizzy) * 0.25);
    rig.rightArm.rotation.set(-0.3, 0, 0.72 + Math.sin(dizzy) * 0.25);
    rig.leftElbow.rotation.x = -0.7;
    rig.rightElbow.rotation.x = -0.7;
  } else if (walking) {
    const stride = Math.sin(time * 16 + phaseOffset);
    const liftL = Math.max(0, -stride);
    const liftR = Math.max(0, stride);

    if (rig.classe === 'assassino') {
      // Corrida NARUTO: tronco bem inclinado pra frente + braços esticados pra TRÁS e ABERTOS pros lados!
      bodyY = -0.09 + Math.abs(stride) * 0.13;
      bodyRotX = 0.44;
      bodyRotZ = stride * 0.08;
      rig.leftLeg.rotation.set(stride * 0.85 - 0.35, 0, -0.10);
      rig.rightLeg.rotation.set(-stride * 0.85 - 0.35, 0, 0.10);
      rig.leftKnee.rotation.x = 0.55 + liftL * 0.95;
      rig.rightKnee.rotation.x = 0.55 + liftR * 0.95;
      rig.leftArm.rotation.set(1.18 + stride * 0.10, 0, -0.44);
      rig.rightArm.rotation.set(1.18 - stride * 0.10, 0, 0.44);
      rig.leftElbow.rotation.x = 0.06;
      rig.rightElbow.rotation.x = 0.06;
    } else if (rig.classe === 'mago') {
      // Mago desliza misticamente flutuando acima do chão, cajado à frente!
      const glide = Math.sin(time * 6 + phaseOffset);
      bodyY = 0.16 + glide * 0.06;
      bodyRotX = 0.18;
      bodyRotZ = glide * 0.06;
      rig.leftLeg.rotation.set(0.28 + glide * 0.1, 0, -0.06);
      rig.rightLeg.rotation.set(0.42 - glide * 0.1, 0, 0.06);
      rig.leftKnee.rotation.x = 0.45;
      rig.rightKnee.rotation.x = 0.55;
      rig.rightArm.rotation.set(-0.55, 0, 0.34);
      rig.rightElbow.rotation.x = -0.72;
      rig.leftArm.rotation.set(-0.25, 0, -0.48);
      rig.leftElbow.rotation.x = -0.55;
    } else if (rig.classe === 'tanque') {
      // Marcha pesada com escudo firme à frente e martelo no ombro!
      const stomp = Math.sin(time * 12 + phaseOffset);
      bodyY = Math.abs(stomp) * 0.10;
      bodyRotX = 0.12;
      bodyRotZ = stomp * 0.09;
      rig.leftLeg.rotation.set(stomp * 0.65, 0, -0.08);
      rig.rightLeg.rotation.set(-stomp * 0.65, 0, 0.08);
      rig.leftKnee.rotation.x = Math.max(0, -stomp) * 0.75 + 0.15;
      rig.rightKnee.rotation.x = Math.max(0, stomp) * 0.75 + 0.15;
      rig.leftArm.rotation.set(-0.48, 0.35, -0.22);
      rig.leftElbow.rotation.x = -0.85;
      rig.rightArm.rotation.set(-0.5 + stomp * 0.35, 0, 0.38);
      rig.rightElbow.rotation.x = -0.75;
    } else if (rig.classe === 'guerreiro') {
      // Corrida decidida segurando o espadão pronto ao lado!
      bodyY = Math.abs(stride) * 0.15;
      bodyRotX = 0.20;
      bodyRotZ = stride * 0.10;
      rig.leftLeg.rotation.set(stride * 0.78, 0, -0.06);
      rig.rightLeg.rotation.set(-stride * 0.78, 0, 0.06);
      rig.leftKnee.rotation.x = 0.2 + liftL * 0.85;
      rig.rightKnee.rotation.x = 0.2 + liftR * 0.85;
      rig.leftArm.rotation.set(-stride * 0.55, 0, -0.38);
      rig.leftElbow.rotation.x = -0.55;
      rig.rightArm.rotation.set(-0.45 + stride * 0.25, 0, 0.45);
      rig.rightElbow.rotation.x = -0.85;
    } else {
      // Curandeiro: corrida leve segurando o báculo alto!
      bodyY = Math.abs(stride) * 0.14;
      bodyRotX = 0.12;
      bodyRotZ = stride * 0.08;
      rig.leftLeg.rotation.set(stride * 0.7, 0, -0.05);
      rig.rightLeg.rotation.set(-stride * 0.7, 0, 0.05);
      rig.leftKnee.rotation.x = 0.15 + liftL * 0.75;
      rig.rightKnee.rotation.x = 0.15 + liftR * 0.75;
      rig.leftArm.rotation.set(-stride * 0.45, 0, -0.36);
      rig.leftElbow.rotation.x = -0.5;
      rig.rightArm.rotation.set(-0.65, 0, 0.34);
      rig.rightElbow.rotation.x = -0.7;
    }
  } else {
    // POSTURAS IDLE EXCLUSIVAS POR CLASSE!
    const speed = hasted ? 6.2 : 3.0;
    const breath = Math.sin(time * speed + phaseOffset);

    if (rig.classe === 'assassino') {
      // ASSASSINO PARADO: tronco ereto equilibrado, leve flexão de joelhos e braços/lâminas bem abertos pra fora!
      bodyY = -0.04 + breath * 0.022;
      bodyRotX = 0.05 + breath * 0.015;
      bodyRotY = -0.08;
      rig.leftLeg.rotation.set(-0.30, 0, -0.12);
      rig.rightLeg.rotation.set(-0.18, 0, 0.12);
      rig.leftKnee.rotation.x = 0.54;
      rig.rightKnee.rotation.x = 0.36;
      rig.leftArm.rotation.set(0.24 + breath * 0.07, 0, -0.58);
      rig.rightArm.rotation.set(0.24 - breath * 0.07, 0, 0.58);
      rig.leftElbow.rotation.x = -0.28;
      rig.rightElbow.rotation.x = -0.28;
    } else if (rig.classe === 'guerreiro') {
      // GUERREIRO: base firme semi-agachada de espadachim + espadão erguido ao lado!
      bodyY = -0.03 + breath * 0.025;
      bodyRotX = 0.08;
      bodyRotY = -0.16;
      rig.leftLeg.rotation.set(-0.22, 0, -0.12);
      rig.rightLeg.rotation.set(0.10, 0, 0.12);
      rig.leftKnee.rotation.x = 0.38;
      rig.rightKnee.rotation.x = 0.20;
      rig.leftArm.rotation.set(-0.24 + breath * 0.08, 0, -0.40);
      rig.leftElbow.rotation.x = -0.62;
      rig.rightArm.rotation.set(-0.58 - breath * 0.08, 0, 0.48);
      rig.rightElbow.rotation.set(-0.88, 0, 0);
    } else if (rig.classe === 'tanque') {
      // TANQUE: postura pesada de muralha com escudão firme na frente e martelo pronto!
      bodyY = -0.04 + breath * 0.02;
      bodyRotX = 0.06;
      bodyRotY = 0.12;
      rig.leftLeg.rotation.set(-0.20, 0, -0.12);
      rig.rightLeg.rotation.set(-0.14, 0, 0.12);
      rig.leftKnee.rotation.x = 0.34;
      rig.rightKnee.rotation.x = 0.26;
      rig.leftArm.rotation.set(-0.55 + breath * 0.05, 0.45, -0.25);
      rig.leftElbow.rotation.x = -0.88;
      rig.rightArm.rotation.set(-0.48 - breath * 0.07, 0, 0.44);
      rig.rightElbow.rotation.x = -0.82;
    } else if (rig.classe === 'mago') {
      // MAGO: postura mística levitando suave, cajado erguido à frente e mão esquerda canalizando!
      bodyY = 0.10 + breath * 0.055;
      bodyRotX = 0.04;
      bodyRotZ = Math.sin(time * 1.8 + phaseOffset) * 0.035;
      rig.leftLeg.rotation.set(0.14 + breath * 0.06, 0, -0.06);
      rig.rightLeg.rotation.set(0.24 - breath * 0.06, 0, 0.06);
      rig.leftKnee.rotation.x = 0.32;
      rig.rightKnee.rotation.x = 0.42;
      rig.leftArm.rotation.set(-0.48 + breath * 0.12, 0, -0.48);
      rig.leftElbow.rotation.x = -0.85;
      rig.rightArm.rotation.set(-0.62 - breath * 0.08, 0, 0.36);
      rig.rightElbow.rotation.x = -0.78;
    } else {
      // CURANDEIRO: postura ereta e graciosa, báculo sagrado erguido ao lado!
      bodyY = breath * 0.032;
      bodyRotZ = Math.sin(time * 1.7 + phaseOffset) * 0.028;
      rig.leftLeg.rotation.set(-0.06, 0, -0.05);
      rig.rightLeg.rotation.set(0.06, 0, 0.05);
      rig.leftKnee.rotation.x = 0.12;
      rig.rightKnee.rotation.x = 0.08;
      rig.leftArm.rotation.set(-0.38 + breath * 0.08, 0, -0.36);
      rig.leftElbow.rotation.x = -0.82;
      rig.rightArm.rotation.set(-0.70 - breath * 0.08, 0, 0.36);
      rig.rightElbow.rotation.x = -0.72;
    }
  }

  // 2. SUPER ATAQUE / ULTIMATE (Coreografia exclusiva por classe + modo épico ★★★!)
  if (!stunned && castGlow > 0.02) {
    const p = Math.max(0, Math.min(1, castProgress > 0 ? castProgress : 1 - Math.min(1, castGlow)));
    const arc = Math.sin(p * Math.PI);
    const boost = isStar3Cast ? 1.38 : 1.0;

    const ninjaBase = rig.classe === 'assassino' && (skillAnim === 'arremesso' || skillAnim === 'giro');
    if (rig.classe === 'assassino' && isStar3Cast) {
      // Super do assassino em 3 tempos: agacha cruzando as lâminas, salta girando e crava no chão
      if (p < 0.28) {
        const a = easeOutCubic(p / 0.28);
        bodyY = -0.22 * a;
        bodyRotX = 0.5 * a;
        scaleX = 1 + 0.12 * a;
        scaleY = 1 - 0.2 * a;
        rig.leftLeg.rotation.x = -1.0 * a;
        rig.rightLeg.rotation.x = 0.5 * a;
        rig.leftKnee.rotation.x = 1.6 * a;
        rig.rightKnee.rotation.x = 1.4 * a;
        rig.rightArm.rotation.set(-1.3 * a, 0.7 * a, -0.5 * a);
        rig.leftArm.rotation.set(-1.3 * a, -0.7 * a, 0.5 * a);
        rig.rightElbow.rotation.x = -1.5 * a;
        rig.leftElbow.rotation.x = -1.5 * a;
      } else if (p < 0.72) {
        const a = (p - 0.28) / 0.44;
        bodyY = Math.sin(a * Math.PI * 0.85) * 1.25;
        bodyRotY = easeOutCubic(a) * Math.PI * 6;
        scaleY = 1.08;
        rig.rightArm.rotation.set(-0.3, 0, 1.6);
        rig.leftArm.rotation.set(-0.3, 0, -1.6);
        rig.leftLeg.rotation.x = -1.1;
        rig.leftKnee.rotation.x = 1.8;
        rig.rightLeg.rotation.x = 0.35;
      } else {
        const a = Math.min(1, (p - 0.72) / 0.12);
        const volta = Math.max(0, (p - 0.88) / 0.12);
        const f = 1 - volta;
        bodyY = (0.55 * (1 - a) - 0.2 * a) * f;
        bodyRotX = 0.75 * a * f;
        scaleX = 1 + 0.22 * a * f;
        scaleY = 1 - 0.22 * a * f;
        rig.rightArm.rotation.set((-2.8 + 3.4 * a) * f, 0, 0.5 * f);
        rig.leftArm.rotation.set((-2.8 + 3.4 * a) * f, 0, -0.5 * f);
        rig.leftLeg.rotation.x = -1.2 * a * f;
        rig.rightLeg.rotation.x = 0.7 * a * f;
        rig.leftKnee.rotation.x = 1.7 * a * f;
        rig.rightKnee.rotation.x = 1.2 * a * f;
      }
    } else if (ninjaBase) {
      // Arremesso ninja: pulinho com giro e braço chicoteando
      bodyY = arc * 0.55;
      bodyRotY = easeOutCubic(Math.min(1, p / 0.65)) * Math.PI * 2;
      const k = Math.max(0, Math.min(1, (p - 0.5) / 0.15));
      rig.rightArm.rotation.set(-2.6 * (1 - k) - 1.2 * k, 0, -0.3 + 0.9 * k);
      rig.leftArm.rotation.set(-0.8, 0, -1.0 * arc);
      rig.rightElbow.rotation.x = -1.2 * (1 - k);
      rig.leftLeg.rotation.x = -1.0 * arc;
      rig.leftKnee.rotation.x = 1.6 * arc;
      rig.rightKnee.rotation.x = 0.7 * arc;
    } else if (skillAnim && !isStar3Cast) {
      // Poses exclusivas das Habilidades Base: soco, mortal, arremesso, giro, investida e invocação
      const w = easeOutCubic(Math.min(1, p / 0.4));
      const strike = p > 0.4 ? Math.sin(Math.min(1, (p - 0.4) / 0.3) * Math.PI) : 0;
      if (skillAnim === 'soco') {
        if (p < 0.4) {
          bodyRotY = -0.55 * w;
          bodyRotX = -0.1 * w;
          rig.rightArm.rotation.set(0.9 * w, 0, 0.25);
          rig.rightElbow.rotation.x = -1.1 * w;
          rig.leftArm.rotation.set(-0.9 * w, 0.3, 0.4);
          rig.leftElbow.rotation.x = -0.8 * w;
          rig.leftLeg.rotation.x = -0.25 * w;
          rig.leftKnee.rotation.x = 0.55 * w;
          rig.rightKnee.rotation.x = 0.35 * w;
          bodyY = -0.06 * w;
        } else {
          const k = Math.min(1, (p - 0.4) / 0.2);
          bodyRotY = -0.55 + k * 0.95;
          bodyRotX = 0.42 * k * (1 - Math.max(0, p - 0.7) / 0.3);
          rig.rightArm.rotation.set(0.9 - 2.45 * k, 0, 0.1);
          rig.rightElbow.rotation.x = -0.05;
          rig.leftArm.rotation.set(-0.5, 0.3, 0.5);
          rig.leftElbow.rotation.x = -0.9;
          rig.leftLeg.rotation.x = -0.45 * k;
          rig.rightLeg.rotation.x = 0.3 * k;
          rig.leftKnee.rotation.x = 0.6;
          bodyY = 0.1 * strike;
          scaleX = 1 + strike * 0.18;
          scaleY = 1 - strike * 0.12;
        }
      } else if (skillAnim === 'mortal') {
        bodyY = arc * 0.25;
        bodyRotX = easeOutCubic(p) * Math.PI * 2;
        rig.leftLeg.rotation.x = -0.9 * arc;
        rig.rightLeg.rotation.x = -0.6 * arc;
        rig.leftKnee.rotation.x = 1.5 * arc;
        rig.rightKnee.rotation.x = 1.3 * arc;
        if (p > 0.78) {
          rig.rightArm.rotation.set(-1.75, 0, 0.1);
          rig.rightElbow.rotation.x = -0.05;
          rig.leftArm.rotation.set(-0.6, 0, -0.5);
        } else {
          rig.rightArm.rotation.set(-1.0, 0, 0.5);
          rig.leftArm.rotation.set(-1.0, 0, -0.5);
          rig.rightElbow.rotation.x = -1.2;
          rig.leftElbow.rotation.x = -1.2;
        }
      } else if (skillAnim === 'arremesso') {
        if (p < 0.4) {
          bodyRotX = -0.18 * w;
          bodyRotY = -0.3 * w;
          rig.rightArm.rotation.set(-2.7 * w, 0, -0.25);
          rig.rightElbow.rotation.x = -0.9 * w;
          rig.leftArm.rotation.set(-1.0 * w, 0.2, 0.5);
        } else {
          const k = Math.min(1, (p - 0.4) / 0.25);
          bodyRotX = -0.18 + 0.45 * k;
          bodyRotY = -0.3 + 0.55 * k;
          rig.rightArm.rotation.set(-2.7 + 1.35 * k, 0, -0.25);
          rig.rightElbow.rotation.x = -0.9 * (1 - k);
          rig.leftArm.rotation.set(-1.0 + 0.5 * k, 0.2, 0.5);
          bodyY = 0.06 * strike;
        }
      } else if (skillAnim === 'giro') {
        bodyY = arc * 0.14;
        bodyRotY = easeOutCubic(p) * Math.PI * 4;
        rig.rightArm.rotation.set(-0.2, 0, 1.45);
        rig.leftArm.rotation.set(-0.2, 0, -1.45);
        rig.leftLeg.rotation.x = -0.3 * arc;
        rig.rightKnee.rotation.x = 0.5 * arc;
      } else if (skillAnim === 'investida') {
        bodyRotX = 0.55;
        bodyY = arc * 0.1;
        rig.rightArm.rotation.set(0.9, 0, 0.2);
        rig.leftArm.rotation.set(0.9, 0, -0.2);
        rig.leftLeg.rotation.x = Math.sin(time * 26) * 0.9;
        rig.rightLeg.rotation.x = -Math.sin(time * 26) * 0.9;
        rig.leftKnee.rotation.x = 0.6;
        rig.rightKnee.rotation.x = 0.6;
      } else if (skillAnim === 'arco') {
        // Arco: braço da frente esticado, mão de trás puxa a corda até o rosto e solta na metade da animação
        const pull = Math.min(1, p / 0.5);
        const release = p > 0.5 ? Math.min(1, (p - 0.5) / 0.15) : 0;
        bodyRotY = 0.45;
        rig.leftArm.rotation.set(-1.55, 0, -0.1);
        rig.leftElbow.rotation.x = -0.05;
        rig.rightArm.rotation.set(-1.45 + release * 0.2, 0.2, 0.1 + release * 0.6);
        rig.rightElbow.rotation.x = -1.7 * pull * (1 - release);
        rig.leftLeg.rotation.x = -0.25;
        rig.rightLeg.rotation.x = 0.2;
        bodyY = -0.02;
        scaleX = 1 + release * (1 - Math.min(1, (p - 0.65) / 0.2)) * 0.08;
      } else if (skillAnim === 'feixe') {
        // Feixe / Kamehameha: recua carregando as duas mãos juntas → dispara ambos os braços à frente!
        if (p < 0.36) {
          const c = easeOutCubic(p / 0.36);
          bodyRotY = -0.42 * c;
          bodyRotX = -0.16 * c;
          bodyY = -0.04 * c;
          rig.rightArm.rotation.set(-0.55 * c, 0.4 * c, -0.15);
          rig.leftArm.rotation.set(-0.55 * c, -0.4 * c, 0.15);
          rig.rightElbow.rotation.x = -1.35 * c;
          rig.leftElbow.rotation.x = -1.35 * c;
          rig.leftLeg.rotation.x = -0.3 * c;
          rig.leftKnee.rotation.x = 0.55 * c;
        } else {
          const thrust = Math.min(1, (p - 0.36) / 0.18);
          const shakeB = Math.sin(time * 55) * 0.04;
          bodyRotY = -0.42 + thrust * 0.42;
          bodyRotX = -0.16 + thrust * 0.38;
          rig.rightArm.rotation.set(-1.55 + shakeB, 0.18, -0.12);
          rig.leftArm.rotation.set(-1.55 - shakeB, -0.18, 0.12);
          rig.rightElbow.rotation.x = -0.08;
          rig.leftElbow.rotation.x = -0.08;
          rig.leftLeg.rotation.x = -0.42;
          rig.rightLeg.rotation.x = 0.32;
          rig.leftKnee.rotation.x = 0.62;
          scaleZ = 1 + strike * 0.15;
          scaleY = 1 - strike * 0.08;
        }
      } else if (skillAnim === 'corte-x') {
        // Corte em X: cruza os dois braços no peito e abre violentamente em tesoura com salto curto!
        if (p < 0.36) {
          const c = easeOutCubic(p / 0.36);
          bodyY = 0.16 * c;
          bodyRotX = -0.14 * c;
          rig.rightArm.rotation.set(-1.15 * c, 0.65 * c, -0.45 * c);
          rig.leftArm.rotation.set(-1.15 * c, -0.65 * c, 0.45 * c);
          rig.rightElbow.rotation.x = -1.2 * c;
          rig.leftElbow.rotation.x = -1.2 * c;
        } else {
          const k = easeOutCubic(Math.min(1, (p - 0.36) / 0.28));
          bodyY = 0.16 * (1 - k) + strike * 0.12;
          bodyRotX = -0.14 + k * 0.52;
          rig.rightArm.rotation.set(-1.15 + k * 1.45, 0.65 - k * 1.1, -0.45 + k * 1.85);
          rig.leftArm.rotation.set(-1.15 + k * 1.45, -0.65 + k * 1.1, 0.45 - k * 1.85);
          rig.rightElbow.rotation.x = -1.2 * (1 - k * 0.85);
          rig.leftElbow.rotation.x = -1.2 * (1 - k * 0.85);
          scaleX = 1 + strike * 0.2;
          scaleY = 1 - strike * 0.14;
        }
      } else if (skillAnim === 'grito') {
        // Grito de Guerra / Provocação: agacha enchendo o peito → estufa o corpo jogando os braços abertos pro alto!
        if (p < 0.3) {
          const c = easeOutCubic(p / 0.3);
          bodyY = -0.09 * c;
          bodyRotX = 0.22 * c;
          rig.rightArm.rotation.set(-0.6 * c, 0.3, 0.15);
          rig.leftArm.rotation.set(-0.6 * c, -0.3, -0.15);
          rig.rightElbow.rotation.x = -1.1 * c;
          rig.leftElbow.rotation.x = -1.1 * c;
          scaleY = 1 - 0.1 * c;
          scaleX = 1 + 0.08 * c;
        } else {
          const roar = Math.sin(Math.min(1, (p - 0.3) / 0.55) * Math.PI);
          bodyY = 0.14 * roar;
          bodyRotX = -0.26 * roar;
          rig.rightArm.rotation.set(-2.1 * roar, -0.25, 1.05 * roar);
          rig.leftArm.rotation.set(-2.1 * roar, 0.25, -1.05 * roar);
          rig.rightElbow.rotation.x = -0.45 * roar;
          rig.leftElbow.rotation.x = -0.45 * roar;
          rig.leftLeg.rotation.x = -0.25 * roar;
          rig.rightLeg.rotation.x = 0.2 * roar;
          scaleX = 1 + roar * 0.16;
          scaleY = 1 + roar * 0.14;
          scaleZ = 1 + roar * 0.16;
        }
      } else if (skillAnim === 'barreira') {
        // Postura de Muralha / Bastião: firma a base, crava os braços e o escudo à frente!
        const hold = Math.sin(Math.min(1, p / 0.85) * Math.PI);
        bodyY = -0.08 * hold;
        bodyRotX = 0.14 * hold;
        rig.leftArm.rotation.set(-1.35 * hold, 0.65 * hold, -0.15);
        rig.leftElbow.rotation.x = -0.95 * hold;
        rig.rightArm.rotation.set(-1.15 * hold, -0.45 * hold, 0.2);
        rig.rightElbow.rotation.x = -0.85 * hold;
        rig.leftLeg.rotation.set(-0.35 * hold, 0, -0.18 * hold);
        rig.rightLeg.rotation.set(-0.25 * hold, 0, 0.18 * hold);
        rig.leftKnee.rotation.x = 0.65 * hold;
        rig.rightKnee.rotation.x = 0.55 * hold;
        scaleX = 1 + hold * 0.12;
        scaleZ = 1 + hold * 0.12;
      } else if (skillAnim === 'bencao') {
        // Invocação Celeste / Bênção: flutua erguendo os dois braços abertos para o céu!
        bodyY = 0.08 + arc * 0.45;
        bodyRotX = -0.2 * arc;
        bodyRotZ = Math.sin(p * Math.PI * 2) * 0.08;
        rig.rightArm.rotation.set(-2.65 * arc, 0, 0.65 * arc);
        rig.leftArm.rotation.set(-2.65 * arc, 0, -0.65 * arc);
        rig.rightElbow.rotation.x = -0.2;
        rig.leftElbow.rotation.x = -0.2;
        rig.leftLeg.rotation.x = 0.25 * arc;
        rig.rightLeg.rotation.x = 0.15 * arc;
        rig.leftKnee.rotation.x = 0.42 * arc;
        rig.rightKnee.rotation.x = 0.32 * arc;
      } else if (skillAnim === 'puxao') {
        // Lançar Corrente / Vórtice e Puxar: joga o braço direito à frente e dá um tranco forte para trás!
        if (p < 0.45) {
          const throwF = easeOutCubic(p / 0.45);
          bodyRotX = 0.32 * throwF;
          bodyRotY = 0.35 * throwF;
          rig.rightArm.rotation.set(-1.65 * throwF, 0, 0.1);
          rig.rightElbow.rotation.x = -0.1;
          rig.leftArm.rotation.set(0.4 * throwF, 0, -0.4);
        } else {
          const yank = easeOutCubic(Math.min(1, (p - 0.45) / 0.32));
          bodyRotX = 0.32 - yank * 0.65;
          bodyRotY = 0.35 - yank * 0.85;
          bodyY = 0.08 * strike;
          rig.rightArm.rotation.set(-1.65 + yank * 2.1, -0.35 * yank, 0.25);
          rig.rightElbow.rotation.x = -1.25 * yank;
          rig.leftArm.rotation.set(-1.1 * yank, 0.3, -0.2);
          rig.leftElbow.rotation.x = -1.1 * yank;
          rig.leftLeg.rotation.x = -0.35 * yank;
          rig.rightLeg.rotation.x = 0.4 * yank;
        }
      } else {
        // invocar: agacha com as mãos no chão e se ergue quando a magia brota
        bodyRotX = 0.5 * (1 - strike * 0.6);
        bodyY = -0.1 + strike * 0.2;
        rig.rightArm.rotation.set(-0.5, 0, 0.35);
        rig.leftArm.rotation.set(-0.5, 0, -0.35);
        rig.rightElbow.rotation.x = -0.4;
        rig.leftElbow.rotation.x = -0.4;
        rig.leftLeg.rotation.x = -0.4;
        rig.rightLeg.rotation.x = -0.4;
        rig.leftKnee.rotation.x = 0.8;
        rig.rightKnee.rotation.x = 0.8;
      }
    } else if (rig.classe === 'guerreiro') {
      // Salto alto + ciclone 360° (720° no ★★★!) com o espadão estendido cortando em volta!
      bodyY = arc * 1.15 * boost;
      const spins = isStar3Cast ? Math.PI * 4 : Math.PI * 2;
      bodyRotY = easeOutCubic(p) * spins;
      bodyRotX = p < 0.72 ? 0.22 : 0.38 * (1 - (p - 0.72) / 0.28);
      rig.rightArm.rotation.set(-1.35 + p * 0.9, -0.3, -1.35);
      rig.rightElbow.rotation.set(-0.25, 0, 0);
      rig.leftArm.rotation.set(-0.85, 0.2, 0.95);
      rig.leftElbow.rotation.x = -0.6;
      rig.leftLeg.rotation.set(-0.65 * arc, 0, 0.18);
      rig.rightLeg.rotation.set(0.45 * arc, 0, -0.18);
      rig.leftKnee.rotation.x = 1.1 * arc;
      rig.rightKnee.rotation.x = 0.7 * arc;
      if (p > 0.78) {
        const land = Math.sin(((p - 0.78) / 0.22) * Math.PI);
        scaleX = 1 + land * 0.22;
        scaleY = 1 - land * 0.22;
        scaleZ = 1 + land * 0.22;
      }
    } else if (rig.classe === 'tanque') {
      // Ground Slam! Pula erguendo martelo lá no alto com cotovelo aberto → desce esmagando o chão!
      if (p < 0.55) {
        const up = Math.sin((p / 0.55) * Math.PI * 0.5);
        bodyY = up * 0.95 * boost;
        bodyRotX = -0.24 * up;
        rig.rightArm.rotation.set(-2.75 * up, 0, -0.35);
        rig.rightElbow.rotation.x = -0.35 * up;
        rig.leftArm.rotation.set(-1.45 * up, 0.55 * up, 0.35);
        rig.leftElbow.rotation.x = -0.85;
        rig.leftLeg.rotation.x = -0.55 * up;
        rig.rightLeg.rotation.x = -0.35 * up;
        rig.leftKnee.rotation.x = 1.0 * up;
        rig.rightKnee.rotation.x = 0.85 * up;
        scaleY = 1 + up * 0.14;
        scaleX = 1 - up * 0.08;
        scaleZ = 1 - up * 0.08;
      } else {
        const slamT = (p - 0.55) / 0.45;
        const drop = Math.max(0, 1 - slamT * 4.0);
        bodyY = -0.08 * (1 - drop) + drop * 0.95 * boost;
        const impact = slamT < 0.4 ? Math.sin((slamT / 0.4) * Math.PI) : 0;
        bodyRotX = 0.42 * (1 - slamT);
        rig.rightArm.rotation.set(0.35 * (1 - slamT * 0.5), 0, -0.25);
        rig.rightElbow.rotation.x = -0.25;
        rig.leftArm.rotation.set(-0.6, 0.65, 0.25);
        rig.leftElbow.rotation.x = -0.85;
        rig.leftLeg.rotation.x = -0.45 * (1 - slamT * 0.5);
        rig.rightLeg.rotation.x = -0.45 * (1 - slamT * 0.5);
        rig.leftKnee.rotation.x = 0.85 * (1 - slamT * 0.5);
        rig.rightKnee.rotation.x = 0.85 * (1 - slamT * 0.5);
        scaleX = 1 + impact * 0.28;
        scaleY = 1 - impact * 0.28;
        scaleZ = 1 + impact * 0.28;
      }
    } else if (rig.classe === 'assassino') {
      // Mortal / Furacão Ninja com adagas abertas pra FORA em X e joelhos recolhidos no ar!
      bodyY = arc * 1.0 * boost;
      const spins = isStar3Cast ? Math.PI * 4 : Math.PI * 2;
      bodyRotY = p * spins;
      bodyRotX = arc * 0.6;
      rig.rightArm.rotation.set(-0.8, 0, 1.35);
      rig.leftArm.rotation.set(-0.8, 0, -1.35);
      rig.rightElbow.rotation.x = -0.25;
      rig.leftElbow.rotation.x = -0.25;
      rig.leftLeg.rotation.x = -0.85 * arc;
      rig.rightLeg.rotation.x = -0.35 * arc;
      rig.leftKnee.rotation.x = 1.45 * arc;
      rig.rightKnee.rotation.x = 1.1 * arc;
      scaleY = 1 + arc * 0.14;
      scaleX = 1 - arc * 0.08;
    } else if (rig.classe === 'mago') {
      // Levitação Arcana: sobe flutuando erguendo o cajado → dispara apontando a ponta do cristal!
      bodyY = 0.12 + arc * 0.9 * boost;
      if (p < 0.58) {
        const ch = easeOutCubic(p / 0.58);
        bodyRotX = -0.2 * ch;
        rig.rightArm.rotation.set(-2.3 * ch, 0, -0.55 * ch);
        rig.rightElbow.rotation.x = -0.35;
        rig.leftArm.rotation.set(-1.95 * ch, 0.2, 0.65 * ch);
        rig.leftElbow.rotation.x = -0.55;
        rig.leftLeg.rotation.x = 0.3 * ch;
        rig.rightLeg.rotation.x = -0.15 * ch;
        rig.leftKnee.rotation.x = 0.55 * ch;
        rig.rightKnee.rotation.x = 0.4 * ch;
      } else {
        const rel = (p - 0.58) / 0.42;
        const thrust = Math.sin(rel * Math.PI);
        bodyRotX = 0.28 * thrust;
        rig.rightArm.rotation.set(-1.25, 0, -0.22);
        rig.rightElbow.rotation.x = -0.15;
        rig.leftArm.rotation.set(-1.15, 0.25, 0.35);
        rig.leftElbow.rotation.x = -0.2;
        scaleX = 1 + thrust * 0.12;
        scaleY = 1 - thrust * 0.1;
      }
    } else {
      // Curandeiro: Ascensão Angelical erguendo o báculo sagrado lá no alto!
      bodyY = arc * 0.92 * boost;
      bodyRotY = Math.sin(p * Math.PI * 2) * 0.22;
      bodyRotX = -0.16 * arc;
      rig.rightArm.rotation.set(-2.5 * arc, 0, -0.45 * arc);
      rig.rightElbow.rotation.x = -0.25;
      rig.leftArm.rotation.set(-1.85 * arc, 0, 0.78 * arc);
      rig.leftElbow.rotation.x = -0.35;
      rig.leftLeg.rotation.x = 0.22 * arc;
      rig.rightLeg.rotation.x = 0.15 * arc;
      rig.leftKnee.rotation.x = 0.4 * arc;
      rig.rightKnee.rotation.x = 0.3 * arc;
    }
    // ★★★: o boneco "incha" com a energia do Super Poder e pulsa no ápice
    if (isStar3Cast) {
      const pop = 1 + Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.2;
      scaleX *= pop;
      scaleY *= pop;
      scaleZ *= pop;
    }
  } else if (!stunned && attackProgress > 0) {
    // 3. ATAQUE NORMAL EM 3 TEMPOS FOCADO NAS ARMAS (Wind-up 0..0.28 → Golpe c/ Arma 0.28..0.60 → Retorno 0.60..1.0)
    const p = Math.max(0, Math.min(1, attackProgress));
    const windup = p < 0.28 ? easeOutCubic(p / 0.28) : 0;
    const strike = p >= 0.28 && p < 0.6 ? easeOutCubic((p - 0.28) / 0.32) : p >= 0.6 ? 1 - (p - 0.6) / 0.4 : 0;
    const impactPeak = p >= 0.34 && p <= 0.62 ? Math.sin(((p - 0.34) / 0.28) * Math.PI) : 0;

    if (rig.classe === 'guerreiro') {
      // Puxa espadão lá atrás do ombro (cotovelo dobrado) → corte amplo diagonal varrendo com a lâmina!
      if (p < 0.28) {
        bodyRotY = -0.78 * windup;
        bodyRotX = -0.16 * windup;
        rig.rightArm.rotation.set(-2.15 * windup, -0.35 * windup, -0.85 * windup);
        rig.rightElbow.rotation.set(-1.15 * windup, 0, 0);
        rig.leftArm.rotation.set(-0.35 * windup, 0.3, 0.55);
        rig.leftElbow.rotation.x = -0.7;
      } else {
        bodyRotY = -0.78 + strike * 1.65;
        bodyRotX = -0.16 + strike * 0.44;
        bodyY += impactPeak * 0.10;
        // Estica o cotovelo no corte para a lâmina inteira varrer à frente!
        rig.rightArm.rotation.set(-2.15 + strike * 2.55, -0.35 + strike * 1.15, -0.85 + strike * 1.15);
        rig.rightElbow.rotation.set(-1.15 + strike * 0.95, 0, 0);
        rig.leftArm.rotation.set(-0.2 + strike * 0.4, 0.2, 0.55);
        rig.leftElbow.rotation.x = -0.5;
        scaleX = 1 + impactPeak * 0.12;
        scaleY = 1 - impactPeak * 0.1;
      }
    } else if (rig.classe === 'tanque') {
      // Firma escudão à frente + ergue o martelo lá no alto → martelada vertical esmagando!
      if (p < 0.3) {
        const w = easeOutCubic(p / 0.3);
        bodyRotX = -0.20 * w;
        bodyRotY = -0.22 * w;
        rig.rightArm.rotation.set(-2.55 * w, 0, -0.35);
        rig.rightElbow.rotation.x = -0.85 * w;
        rig.leftArm.rotation.set(-0.68, 0.65, 0.25);
        rig.leftElbow.rotation.x = -0.92;
      } else {
        bodyRotX = -0.20 + strike * 0.52;
        bodyRotY = -0.22 + strike * 0.45;
        rig.rightArm.rotation.set(-2.55 + strike * 2.95, 0.15 * strike, -0.35 + strike * 0.2);
        rig.rightElbow.rotation.x = -0.85 + strike * 0.68;
        rig.leftArm.rotation.set(-0.62, 0.72, 0.22);
        rig.leftElbow.rotation.x = -0.92;
        scaleX = 1 + impactPeak * 0.16;
        scaleY = 1 - impactPeak * 0.16;
        scaleZ = 1 + impactPeak * 0.16;
      }
    } else if (rig.classe === 'assassino') {
      // Combo ninja equilibrado de 3 tempos: corte direito → corte esquerdo → corte duplo em X!
      const combo = attackCount % 3;
      bodyY = -0.04 + impactPeak * 0.07;
      bodyRotX = 0.08 + strike * 0.14;
      rig.leftLeg.rotation.set(-0.34, 0, -0.14);
      rig.rightLeg.rotation.set(-0.20, 0, 0.14);
      rig.leftKnee.rotation.x = 0.60;
      rig.rightKnee.rotation.x = 0.40;

      if (combo === 2) {
        // Corte duplo em X!
        bodyRotY = 0;
        rig.rightArm.rotation.set(-1.35 * strike + 0.4 * windup, 0, 0.95 - strike * 0.6);
        rig.leftArm.rotation.set(-1.35 * strike + 0.4 * windup, 0, -0.95 + strike * 0.6);
        rig.rightElbow.rotation.x = -0.85 + strike * 0.7;
        rig.leftElbow.rotation.x = -0.85 + strike * 0.7;
      } else {
        const alt = combo === 0 ? 1 : -1;
        bodyRotY = alt * (-0.52 * windup + 0.95 * strike);
        if (alt > 0) {
          rig.rightArm.rotation.set(-1.45 * strike + 0.4 * windup, 0, 0.85 - strike * 0.55);
          rig.rightElbow.rotation.x = -0.9 + strike * 0.75;
          rig.leftArm.rotation.set(0.65, 0, -0.65);
          rig.leftElbow.rotation.x = -0.15;
        } else {
          rig.leftArm.rotation.set(-1.45 * strike + 0.4 * windup, 0, -0.85 + strike * 0.55);
          rig.leftElbow.rotation.x = -0.9 + strike * 0.75;
          rig.rightArm.rotation.set(0.65, 0, 0.65);
          rig.rightElbow.rotation.x = -0.15;
        }
      }
      scaleZ = 1 + impactPeak * 0.14;
      scaleY = 1 - impactPeak * 0.1;
    } else if (rig.classe === 'mago') {
      // Recua o cajado carregando energia → aponta a ponta do cristal pra frente disparando o feitiço!
      if (p < 0.32) {
        const w = easeOutCubic(p / 0.32);
        bodyRotX = -0.18 * w;
        bodyRotY = -0.22 * w;
        rig.rightArm.rotation.set(-1.85 * w, -0.2 * w, -0.52);
        rig.rightElbow.rotation.x = -1.05 * w;
        rig.leftArm.rotation.set(-0.9 * w, 0.35, 0.52);
        rig.leftElbow.rotation.x = -0.85;
      } else {
        bodyRotX = -0.18 + strike * 0.34;
        bodyRotY = -0.22 + strike * 0.32;
        rig.rightArm.rotation.set(-1.85 + strike * 0.68, -0.2 + strike * 0.25, -0.52 + strike * 0.28);
        rig.rightElbow.rotation.x = -1.05 + strike * 0.88;
        rig.leftArm.rotation.set(-0.9 + strike * 0.35, 0.35, 0.45);
        rig.leftElbow.rotation.x = -0.85 + strike * 0.5;
        scaleY = 1 + impactPeak * 0.1;
        scaleX = 1 - impactPeak * 0.06;
      }
    } else {
      // Curandeiro: ergue o báculo sagrado e faz um arco suave de cima pra baixo liberando luz!
      const arc = Math.sin(p * Math.PI);
      bodyY += arc * 0.09;
      bodyRotX = -0.10 * windup + 0.18 * strike;
      rig.rightArm.rotation.set(-2.15 * arc - 0.3, 0.28 * arc, -0.42);
      rig.rightElbow.rotation.x = -0.85 + strike * 0.65;
      rig.leftArm.rotation.set(-0.85 * arc - 0.3, 0.35, 0.45);
      rig.leftElbow.rotation.x = -0.8;
    }
  }

  // 4. Reação elástica de dano (Hit Reaction: empurrão pra trás + squash + flash branco)
  if (hitFlash > 0) {
    const h = Math.min(1, hitFlash * 4.2);
    bodyRotX -= h * 0.28;
    scaleX *= 1 + h * 0.16;
    scaleY *= 1 - h * 0.14;
    scaleZ *= 1 + h * 0.16;
    rig.headGroup.rotation.z = Math.sin(time * 75) * 0.22;
    rig.headFaceMat.emissive.setHex(0xffffff);
    rig.headFaceMat.emissiveIntensity = 0.55 + hitFlash * 2.8;
  } else if (castGlow > 0.02) {
    rig.headGroup.rotation.z = 0;
    rig.headFaceMat.emissive.setHex(isStar3Cast ? 0xffd43b : 0xfff3b0);
    rig.headFaceMat.emissiveIntensity = 0.6 + Math.min(1, castGlow) * (isStar3Cast ? 1.55 : 0.95);
  } else if (stunned) {
    rig.headGroup.rotation.z = Math.sin(time * 14 + phaseOffset) * 0.34;
    rig.headFaceMat.emissive.setHex(0xffe45e);
    rig.headFaceMat.emissiveIntensity = 0.65;
  } else {
    rig.headGroup.rotation.z = Math.sin(time * 2.2 + phaseOffset) * 0.035;
    rig.headFaceMat.emissive.setHex(0xffffff);
    rig.headFaceMat.emissiveIntensity = 0.52;
  }

  // 5. Aplica transformações finais ao corpo + contra-rotaciona cabeça pra foto do meme sempre olhar pra câmera!
  rig.bodyGroup.position.y = bodyY;
  rig.bodyGroup.rotation.set(bodyRotX, bodyRotY, bodyRotZ);
  rig.bodyGroup.scale.set(scaleX, scaleY, scaleZ);
  rig.headGroup.rotation.y = -facingY;

  if (rig.themeAuraUniforms) {
    rig.themeAuraUniforms.uTime.value = time;
  }

  if (rig.capeMesh) {
    const windSpeed = castGlow > 0.02 ? 12 : walking ? 9 : 3.2;
    const windAmp = castGlow > 0.02 ? 0.22 : walking ? 0.14 : 0.055;
    const baseLift = castGlow > 0.02 ? 0.34 : walking ? 0.28 : 0.16;
    rig.capeMesh.rotation.x = baseLift + Math.sin(time * windSpeed + phaseOffset) * windAmp;
  }

  if (rig.accentMesh) {
    const spinning = castGlow > 0.02 ? 12 : attackProgress > 0 ? 7 : 2.2;
    rig.accentMesh.rotation.y = time * spinning + phaseOffset;
    const pulse = castGlow > 0.02 ? (isStar3Cast ? 1.75 : 1.45) : attackProgress > 0 ? 1.25 : 1.0 + Math.sin(time * 4 + phaseOffset) * 0.07;
    rig.accentMesh.scale.setScalar(pulse);
  }
}
