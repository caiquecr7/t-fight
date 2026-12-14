// Cabeça 3D Expressiva Maior da Mesa do Liar's Bar!
// - Suporta até 12 cores distintas para salas cheias de 12 jogadores!
// - Olhos seguem o ponteiro do mouse em 360° em tempo real (coordenadas canônicas da mesa para todos verem pra quem você olha!)
// - W A S D move a cabeça na direção e inclina em 3D!
// - Inclui animação hilária 'accuse' quando o jogador grita "MENTIROSO!!"

import { useContext, type CSSProperties, type Ref } from 'react';
import { AvatarContext } from '../../../ui/avatar';
import type { CaretaId } from '../economy/liarsDraft';

const HEAD_PALETTES = [
  { skin: '#38bdf8', dark: '#0369a1', rim: '#0c4a6e' },
  { skin: '#f472b6', dark: '#be185d', rim: '#831843' },
  { skin: '#4ade80', dark: '#15803d', rim: '#14532d' },
  { skin: '#fbbf24', dark: '#b45309', rim: '#78350f' },
  { skin: '#c084fc', dark: '#7e22ce', rim: '#581c87' },
  { skin: '#fb7185', dark: '#be123c', rim: '#881337' },
  { skin: '#2dd4bf', dark: '#0f766e', rim: '#134e4a' },
  { skin: '#fb923c', dark: '#c2410c', rim: '#7c2d12' },
  { skin: '#a3e635', dark: '#4d7c0f', rim: '#365314' },
  { skin: '#818cf8', dark: '#4338ca', rim: '#312e81' },
  { skin: '#f87171', dark: '#b91c1c', rim: '#7f1d1d' },
  { skin: '#22d3ee', dark: '#0e7490', rim: '#164e63' },
];

interface Props {
  playerId: string;
  nome: string;
  seatIndex: number;
  /** Movimento horizontal W A S D na perspectiva de quem vê (-1..+1) */
  moveX: number;
  /** Movimento vertical W A S D na perspectiva de quem vê (-1..+1) */
  moveY: number;
  /** Olhar horizontal das pupilas na perspectiva de quem vê (-1..+1) */
  eyeX: number;
  /** Olhar vertical das pupilas na perspectiva de quem vê (-1..+1) */
  eyeY: number;
  careta: CaretaId;
  isTurn?: boolean;
  isMe?: boolean;
  compact?: boolean;
  headRef?: Ref<HTMLDivElement>;
}

export function BarHead3D({
  playerId,
  nome,
  seatIndex,
  moveX,
  moveY,
  eyeX,
  eyeY,
  careta,
  isTurn,
  isMe,
  compact,
  headRef,
}: Props) {
  const avatarMap = useContext(AvatarContext);
  const avatarVal = avatarMap[playerId] ?? '';
  const hasPhoto = avatarVal.startsWith('data:');
  const emojiBadge = !hasPhoto && avatarVal ? avatarVal : '';
  const pal = HEAD_PALETTES[seatIndex % HEAD_PALETTES.length];

  const mx = Math.max(-1.5, Math.min(1.5, moveX || 0));
  const my = Math.max(-1.5, Math.min(1.5, moveY || 0));
  const ex = Math.max(-1, Math.min(1, eyeX || 0));
  const ey = Math.max(-1, Math.min(1, eyeY || 0));

  const walkX = mx * (compact ? 13 : 19);
  const walkY = my * (compact ? 10 : 15);
  const yawDeg = mx * 26 + ex * 6;
  const pitchDeg = -my * 23 - ey * 5;
  const rollDeg = mx * -5 + (careta === 'sus' ? -5 : careta === 'tongue' ? 6 : 0);

  const pupilDx = ex * 6.4;
  const pupilDy = ey * 4.4;

  return (
    <div
      ref={headRef}
      className={`tft-ld-head3d ${compact ? 'tft-ld-head3d--sm' : ''}`}
      data-careta={careta}
      data-turn={isTurn || undefined}
      data-me={isMe || undefined}
      title={nome}
    >
      <div
        className="tft-ld-head3d__pivot"
        style={
          {
            transform: `translate3d(${walkX.toFixed(1)}px, ${walkY.toFixed(1)}px, 0) rotateX(${pitchDeg.toFixed(1)}deg) rotateY(${yawDeg.toFixed(1)}deg) rotateZ(${rollDeg.toFixed(1)}deg)`,
            '--head-skin': pal.skin,
            '--head-dark': pal.dark,
            '--head-rim': pal.rim,
          } as CSSProperties
        }
      >
        <div className="tft-ld-head3d__back" />

        <div className="tft-ld-head3d__face">
          {hasPhoto ? (
            <img src={avatarVal} alt={nome} className="tft-ld-head3d__photo" />
          ) : (
            <div className="tft-ld-head3d__skin" />
          )}

          <svg
            className="tft-ld-head3d__features"
            viewBox="0 0 100 100"
            aria-hidden="true"
            style={{ opacity: hasPhoto && careta === 'normal' && Math.hypot(ex, ey) < 0.12 ? 0.22 : 1 }}
          >
            {/* SOBRANCELHAS */}
            {careta === 'accuse' ? (
              <>
                <path d="M 16 25 L 44 39" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" />
                <path d="M 84 25 L 56 39" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" />
              </>
            ) : careta === 'sus' ? (
              <>
                <path d="M 19 36 L 44 41" stroke="#0f172a" strokeWidth="6.5" strokeLinecap="round" />
                <path d="M 56 31 Q 70 15 83 28" fill="none" stroke="#0f172a" strokeWidth="6.5" strokeLinecap="round" />
              </>
            ) : careta === 'sweat' ? (
              <>
                <path d="M 19 34 Q 32 25 43 37" fill="none" stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" />
                <path d="M 57 37 Q 68 25 81 34" fill="none" stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" />
              </>
            ) : careta === 'smirk' ? (
              <>
                <path d="M 20 34 L 43 37" stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" />
                <path d="M 57 35 Q 70 25 82 33" fill="none" stroke="#0f172a" strokeWidth="5.5" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d="M 21 30 Q 32 25 43 30" fill="none" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
                <path d="M 57 30 Q 68 25 79 30" fill="none" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
              </>
            )}

            {/* OLHOS */}
            {careta === 'laugh' ? (
              <>
                <path d="M 20 44 L 38 50 L 20 56" fill="none" stroke="#0f172a" strokeWidth="6.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M 80 44 L 62 50 L 80 56" fill="none" stroke="#0f172a" strokeWidth="6.2" strokeLinecap="round" strokeLinejoin="round" />
                <ellipse cx="13" cy="56" rx="5" ry="7.5" fill="#38f2ff" transform="rotate(-25 13 56)" />
                <ellipse cx="87" cy="56" rx="5" ry="7.5" fill="#38f2ff" transform="rotate(25 87 56)" />
              </>
            ) : (
              <>
                <ellipse
                  cx="32"
                  cy="48"
                  rx={careta === 'accuse' ? 14.2 : 13}
                  ry={
                    careta === 'accuse'
                      ? 14.2
                      : careta === 'sus'
                        ? 6
                        : careta === 'smirk'
                          ? 8
                          : careta === 'sweat'
                            ? 13.5
                            : 11.5
                  }
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="3.2"
                />
                <ellipse
                  cx="68"
                  cy="48"
                  rx={careta === 'accuse' ? 14.2 : 13}
                  ry={
                    careta === 'accuse'
                      ? 14.2
                      : careta === 'smirk'
                        ? 8
                        : careta === 'tongue'
                          ? 13
                          : careta === 'sweat'
                            ? 13.5
                            : 11.5
                  }
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="3.2"
                />

                {careta === 'accuse' && (
                  <>
                    <circle cx={32 + pupilDx * 0.7} cy={48 + pupilDy * 0.7} r="8" fill="#ef4444" opacity="0.85" />
                    <circle cx={68 + pupilDx * 0.7} cy={48 + pupilDy * 0.7} r="8" fill="#ef4444" opacity="0.85" />
                  </>
                )}

                <circle
                  className="tft-ld-head3d__pupil"
                  cx={32 + (careta === 'tongue' ? 3.5 : pupilDx)}
                  cy={48 + (careta === 'tongue' ? -2 : pupilDy * (careta === 'sus' ? 0.35 : 1))}
                  r={careta === 'sweat' || careta === 'accuse' ? 3.8 : 5.6}
                  fill="#0f172a"
                />
                <circle
                  className="tft-ld-head3d__pupil"
                  cx={68 + (careta === 'tongue' ? -3.5 : pupilDx)}
                  cy={48 + (careta === 'tongue' ? 2 : pupilDy)}
                  r={careta === 'sweat' || careta === 'accuse' ? 3.8 : 5.6}
                  fill="#0f172a"
                />
                <circle
                  cx={30 + (careta === 'tongue' ? 3.5 : pupilDx)}
                  cy={45.5 + (careta === 'tongue' ? -2 : pupilDy * (careta === 'sus' ? 0.35 : 1))}
                  r="2"
                  fill="#ffffff"
                />
                <circle
                  cx={66 + (careta === 'tongue' ? -3.5 : pupilDx)}
                  cy={45.5 + (careta === 'tongue' ? 2 : pupilDy)}
                  r="2"
                  fill="#ffffff"
                />
              </>
            )}

            {/* BOCA */}
            {careta === 'accuse' ? (
              <>
                <path d="M 24 66 Q 50 96 76 66 Z" fill="#450a0a" stroke="#0f172a" strokeWidth="3.8" />
                <path d="M 30 67 L 70 67 L 67 73 L 33 73 Z" fill="#ffffff" />
                <path d="M 38 82 Q 50 91 62 82 Z" fill="#fb7185" />
              </>
            ) : careta === 'tongue' ? (
              <>
                <path d="M 31 70 Q 50 85 69 70 Z" fill="#450a0a" stroke="#0f172a" strokeWidth="3.6" />
                <path
                  className="tft-ld-head3d__tongue"
                  d="M 41 73 Q 50 97 60 73 Z"
                  fill="#fb7185"
                  stroke="#881337"
                  strokeWidth="2.5"
                />
              </>
            ) : careta === 'laugh' ? (
              <path d="M 27 67 Q 50 92 73 67 Z" fill="#7f1d1d" stroke="#0f172a" strokeWidth="3.8" />
            ) : careta === 'smirk' ? (
              <path d="M 33 75 Q 56 77 72 64" fill="none" stroke="#0f172a" strokeWidth="5.2" strokeLinecap="round" />
            ) : careta === 'sus' ? (
              <path d="M 35 74 L 65 71" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
            ) : careta === 'sweat' ? (
              <path
                d="M 30 76 Q 37 69 44 76 T 58 76 T 71 75"
                fill="none"
                stroke="#0f172a"
                strokeWidth="4.6"
                strokeLinecap="round"
              />
            ) : (
              <path d="M 35 71 Q 50 81 65 71" fill="none" stroke="#0f172a" strokeWidth="4.8" strokeLinecap="round" />
            )}

            {careta === 'sweat' && (
              <>
                <path
                  className="tft-ld-head3d__sweat"
                  d="M 86 21 C 92 31 92 38 86 38 C 80 38 80 31 86 21 Z"
                  fill="#38f2ff"
                  stroke="#0369a1"
                  strokeWidth="2"
                />
                <path
                  className="tft-ld-head3d__sweat"
                  d="M 14 27 C 19 35 19 41 14 41 C 9 41 9 35 14 27 Z"
                  fill="#38f2ff"
                  stroke="#0369a1"
                  strokeWidth="2"
                />
              </>
            )}
          </svg>
        </div>

        {careta === 'accuse' ? (
          <span className="tft-ld-head3d__accuse-hand" aria-hidden="true">
            🫵💢
          </span>
        ) : (
          emojiBadge && <span className="tft-ld-head3d__badge">{emojiBadge}</span>
        )}
      </div>
    </div>
  );
}
