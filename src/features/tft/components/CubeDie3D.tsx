// Dado 3D Real de 6 Faces (CSS Preserve-3D Cube)!
// - Possui as 6 faces físicas no espaço 3D com leve perspectiva chanfrada para ver a profundidade do cubo.
// - Face 1 = ★ CORINGA DOURADO (vale qualquer número!).
// - Faces 2..6 = Bolinhas côncavas estilo cassino / Liar's Bar.
// - Quando `revealed` muda de `false` -> `true`, o cubo gira em múltiplos eixos X/Y/Z no próprio eixo até travar no valor!

import type { CSSProperties } from 'react';

interface Props {
  face: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Se `false`, exibe o dado 3D fechado/escuro em mistério; ao virar `true`, gira em 3D revelando a face! */
  revealed?: boolean;
  /** Giro contínuo em 3 eixos durante o sorteio do copo (`dice_roll`). */
  spinning?: boolean;
  /** Destaque luminoso: 'match' (ciano na revelação), 'joker' (ouro), 'helpful' (verde na sua mão). */
  highlight?: 'match' | 'joker' | 'helpful';
  showCaption?: boolean;
  /** Semente visual opcional (0..4) para variar o ângulo inicial antes de girar. */
  spinVariant?: number;
}

const PIP_COORDS: Record<number, ReadonlyArray<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [27, 27],
    [73, 27],
    [50, 50],
    [27, 73],
    [73, 73],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

// Rotação base que traz cada face física (1..6) exatamente para a frente (+Z):
const FACE_TO_FRONT_TRANSFORM: Record<number, { rx: number; ry: number }> = {
  1: { rx: 0, ry: 0 },
  2: { rx: 0, ry: -90 },
  3: { rx: -90, ry: 0 },
  4: { rx: 90, ry: 0 },
  5: { rx: 0, ry: 90 },
  6: { rx: 0, ry: 180 },
};

const ALL_FACES = [1, 2, 3, 4, 5, 6] as const;

function DieFaceSvg({ f, mystery }: { f: number; mystery?: boolean }) {
  if (mystery) {
    return (
      <svg viewBox="0 0 100 100" className="tft-ld-cubedie__svg" aria-hidden="true">
        <circle cx="50" cy="50" r="30" fill="rgba(148, 163, 184, 0.12)" stroke="rgba(148, 163, 184, 0.35)" strokeWidth="4" />
        <text
          x="50"
          y="63"
          textAnchor="middle"
          fill="#94a3b8"
          fontSize="38"
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
        >
          ?
        </text>
      </svg>
    );
  }

  const isJoker = f === 1;
  const pips = PIP_COORDS[f] ?? PIP_COORDS[1];
  return (
    <svg viewBox="0 0 100 100" className="tft-ld-cubedie__svg" aria-hidden="true">
      {isJoker ? (
        <>
          <circle cx="50" cy="50" r="27" fill="#78350f" opacity="0.24" />
          <circle cx="50" cy="50" r="20" fill="#92400e" />
          <path
            d="M50 33 L54.8 44.2 L66.8 45.2 L57.6 53 L60.4 64.6 L50 58.4 L39.6 64.6 L42.4 53 L33.2 45.2 L45.2 44.2 Z"
            fill="#fef08a"
          />
        </>
      ) : (
        pips.map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy + 2} r="10.4" fill="rgba(255,255,255,0.55)" />
            <circle cx={cx} cy={cy} r="10.4" fill="#0f172a" />
          </g>
        ))
      )}
    </svg>
  );
}

export function CubeDie3D({
  face,
  size = 'md',
  revealed = true,
  spinning = false,
  highlight,
  showCaption,
  spinVariant = 0,
}: Props) {
  const safeFace = Math.max(1, Math.min(6, Math.round(face || 1)));
  const isJoker = revealed && safeFace === 1;
  const target = FACE_TO_FRONT_TRANSFORM[safeFace] ?? FACE_TO_FRONT_TRANSFORM[1];

  // Quando não revelado, fica num ângulo 3D fechado; ao revelar, dá 2 giros completos em X/Y/Z cravando na face!
  const v = spinVariant % 5;
  const mysteryRx = -195 - v * 35;
  const mysteryRy = 215 + v * 40;
  const mysteryRz = -22 + v * 11;

  const cubeTransform = revealed
    ? `rotateX(-13deg) rotateY(15deg) rotateX(${720 + target.rx}deg) rotateY(${360 + target.ry}deg) rotateZ(0deg)`
    : `rotateX(${mysteryRx}deg) rotateY(${mysteryRy}deg) rotateZ(${mysteryRz}deg)`;

  return (
    <div
      className={`tft-ld-cubedie tft-ld-cubedie--${size}`}
      data-hi={revealed ? highlight || undefined : undefined}
      data-joker={isJoker || undefined}
      data-mystery={!revealed || undefined}
      title={
        !revealed
          ? 'Dado secreto no copo…'
          : isJoker
            ? 'Dado 1 ★ CORINGA (vale como qualquer dado!)'
            : `Dado ${safeFace}`
      }
    >
      <div
        className={`tft-ld-cubedie__cube ${spinning ? 'tft-ld-cubedie__cube--spin' : ''}`}
        style={!spinning ? ({ transform: cubeTransform } as CSSProperties) : undefined}
      >
        {ALL_FACES.map((f) => (
          <div
            key={f}
            className={`tft-ld-cubedie__face tft-ld-cubedie__face--${f}`}
            data-joker-face={revealed && f === 1 ? 'true' : undefined}
          >
            <DieFaceSvg f={f} mystery={!revealed} />
          </div>
        ))}
      </div>
      {showCaption && isJoker && <span className="tft-ld-cubedie__tag">CORINGA</span>}
    </div>
  );
}
