// Carta do lote no leilão: sai do baralho virada para baixo e vira na mesa.
// O brilho do verso entrega a raridade antes de virar; quanto mais rara, maior o espetáculo.
// Ao passar o mouse, a carta inclina e acompanha o cursor (o lendário ainda tem brilho de carta holográfica).

import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
import { CLASSES, displayStats, tierOf, TIER_NAME, type Tier } from '../engine/classes';
import type { Character } from '../engine/characters';
import { ClassTag, initials } from './field';
import { imageFor } from './images';
import { Photo } from './photo';
import { play } from './sound';
import '../styles/lotcard.css';

type Fx = 'comum' | 'raro' | 'lendario';
const fxOf = (t: Tier): Fx => (t === 'tirica' ? 'comum' : t);

const STATS = [
  ['vida', 'Vida'],
  ['ataque', 'Ataque'],
  ['defesa', 'Defesa'],
  ['velocidade', 'Velocidade'],
] as const;

// Aleatório fixo (mesma explosão sempre), para não mudar a cada render.
const rnd = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

interface Particle {
  style: CSSProperties;
  dust: boolean;
}

function burst(n: number, d0: number, d1: number, cores: string[], delayMs: number, seed: number, dust = false): Particle[] {
  return Array.from({ length: n }, (_, i) => ({
    dust,
    style: {
      '--a': `${Math.round((i * 360) / n + rnd(seed + i) * 20)}deg`,
      '--d': `${Math.round(d0 + rnd(seed + i * 3) * (d1 - d0))}px`,
      '--s': `${Math.round(4 + rnd(seed + i * 7) * (dust ? 18 : 7))}px`,
      '--c': cores[i % cores.length],
      '--dl': `${Math.round(delayMs + rnd(seed + i * 5) * 90)}ms`,
    } as CSSProperties,
  }));
}

const LIME = 'var(--color-accent-2)';
const ORANGE = 'var(--color-accent)';
const PARTICLES: Record<Fx, Particle[]> = {
  comum: [],
  raro: burst(16, 140, 240, [ORANGE, 'oklch(85% 0.12 60)'], 1000, 2),
  lendario: burst(32, 180, 400, [LIME, 'oklch(80% 0.16 90)', 'oklch(98% 0.02 110)', 'oklch(75% 0.15 200)'], 1650, 3),
};
const RINGS: Record<Fx, { cor: string; dl: number; big?: boolean }[]> = {
  comum: [{ cor: 'color-mix(in oklab, var(--color-muted) 50%, transparent)', dl: 760 }],
  raro: [{ cor: ORANGE, dl: 1000 }],
  lendario: [
    { cor: LIME, dl: 1650, big: true },
    { cor: 'oklch(98% 0.02 110)', dl: 1800 },
  ],
};
/** Rachaduras de luz no verso do lendário, saindo do centro (viewBox 280 x 400). */
const CRACKS = Array.from({ length: 6 }, (_, i) => {
  let x = 140;
  let y = 200;
  let d = 'M140 200';
  const a = (i / 6) * Math.PI * 2 + rnd(i + 20) * 0.5;
  for (let s = 1; s <= 4; s++) {
    x += Math.cos(a + (rnd(i * 5 + s) - 0.5) * 1.2) * 34;
    y += Math.sin(a + (rnd(i * 5 + s) - 0.5) * 1.2) * 44;
    d += ` L${x.toFixed(0)} ${y.toFixed(0)}`;
  }
  return { d, style: { animationDelay: `${900 + i * 110}ms` } };
});
const EMBERS = Array.from({ length: 14 }, (_, i) => ({
  left: `${Math.round(30 + rnd(i + 40) * 40)}%`,
  animationDuration: `${(2.4 + rnd(i + 50) * 2).toFixed(2)}s`,
  animationDelay: `${(-rnd(i + 60) * 3).toFixed(2)}s`,
}));

/** Quando tocar o som da carta (segundos depois de aparecer), por raridade. */
const SOUND: Record<Fx, [Parameters<typeof play>[0], number]> = {
  comum: ['carta', 0.6],
  raro: ['carta-rara', 1.0],
  lendario: ['carta-lendaria', 0.8],
};

interface Props {
  char: Character;
  /** Virada para baixo, parada (antes do primeiro lote abrir). */
  faceDown?: boolean;
  /** id do nome, para o aria-labelledby da seção do lote. */
  titleId?: string;
  /** Carta parada, já virada e sem efeitos de mesa nem som: para mostrar várias de uma vez (/list-players). */
  still?: boolean;
  /** Foto que ainda não é de um personagem do pool (prévia de sugestão). */
  foto?: string;
  /** Prévia de quem ainda não tem OVR: mostra o nível (pelo OVR passado), mas esconde os números. */
  semOvr?: boolean;
}

/** Remonte com `key` diferente a cada lote para a carta entrar de novo. */
export function LotCard({ char, faceDown = false, titleId, still = false, foto, semOvr = false }: Props) {
  const tier = tierOf(char.ovr);
  const fx = fxOf(tier);
  const tilt = useRef<HTMLDivElement>(null);
  const played = useRef(false);
  const stats = displayStats(char.classe, char.ovr);
  const src = foto ?? imageFor(char.id);
  const cls = CLASSES[char.classe];

  useEffect(() => {
    if (faceDown || still || played.current) return;
    played.current = true;
    const [name, at] = SOUND[fx];
    play(name, at);
  }, [faceDown, still, fx]);

  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || !tilt.current) return;
    const b = e.currentTarget.getBoundingClientRect();
    tilt.current.style.setProperty('--px', ((e.clientX - b.left) / b.width).toFixed(3));
    tilt.current.style.setProperty('--py', ((e.clientY - b.top) / b.height).toFixed(3));
    tilt.current.dataset.hover = 'true';
  }
  function onLeave() {
    if (!tilt.current) return;
    tilt.current.style.removeProperty('--px');
    tilt.current.style.removeProperty('--py');
    delete tilt.current.dataset.hover;
  }

  const lendario = fx === 'lendario' && !faceDown && !still;
  const Name = still ? 'h3' : 'h1';
  return (
    <div className="lotcard" data-tier={fx} data-down={faceDown || undefined} data-still={still || undefined}>
      <div className="lotcard__fx" aria-hidden="true">
        {lendario && (
          <>
            <span className="lotcard__dim" />
            <span className="lotcard__rays" />
          </>
        )}
        {!faceDown && !still &&
          RINGS[fx].map((r, i) => (
            <span
              key={i}
              className="lotcard__ring"
              data-big={r.big || undefined}
              style={{ borderColor: r.cor, animationDelay: `${r.dl}ms` }}
            />
          ))}
        {!faceDown && !still &&
          PARTICLES[fx].map((p, i) => <span key={i} className="lotcard__spark" data-dust={p.dust || undefined} style={p.style} />)}
      </div>

      <div className="lotcard__fly">
        <div className="lotcard__lift">
          <div className="lotcard__trem" onPointerMove={onMove} onPointerLeave={onLeave}>
            <div className="lotcard__tilt" ref={tilt}>
              <div className="lotcard__flip">
                <article className="lotcard__face" style={{ '--cls': `var(--class-${char.classe})` } as CSSProperties}>
                  <div className="lotcard__in">
                    <div className="lotcard__top">
                      <span className="lotcard__ovr">
                        {semOvr ? '??' : char.ovr} <small>OVR</small>
                      </span>
                      <span className="lotcard__tier">◆ {TIER_NAME[tier]}</span>
                    </div>
                    <div className="lotcard__art">
                      {src ? <Photo src={src} nome={char.nome} priority={!still} /> : <span aria-hidden="true">{initials(char.nome)}</span>}
                    </div>
                    <Name id={titleId} className="lotcard__name">
                      {char.nome}
                    </Name>
                    <div className="lotcard__class">
                      <ClassTag classe={char.classe} />
                      <span className="lotcard__skill">{cls.habilidade}</span>
                    </div>
                    <p className="lotcard__desc" title={`${cls.descricao}.`}>{cls.descricao}.</p>
                    <dl className="lotcard__stats">
                      {STATS.map(([key, label]) => (
                        <div key={key}>
                          <dt>{label}</dt>
                          <dd>{semOvr ? '?' : stats[key]}</dd>
                          <span className="lotcard__bar" aria-hidden="true">
                            <i style={{ width: semOvr ? 0 : `${Math.min(100, stats[key])}%` }} />
                          </span>
                        </div>
                      ))}
                    </dl>
                  </div>
                  <span className="lotcard__foil" aria-hidden="true" />
                  <span className="lotcard__shine" aria-hidden="true" />
                  <span className="lotcard__glare" aria-hidden="true" />
                </article>
                <div className="lotcard__back" aria-hidden="true">
                  <span className="lotcard__emblem">T</span>
                  <span className="lotcard__brand">T-FIGHT</span>
                  {lendario && (
                    <svg className="lotcard__cracks" viewBox="0 0 280 400" preserveAspectRatio="none">
                      {CRACKS.map((c, i) => (
                        <path key={i} d={c.d} style={c.style} />
                      ))}
                    </svg>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {lendario && (
        <div className="lotcard__fx lotcard__fx--top" aria-hidden="true">
          <div className="lotcard__embers">
            {EMBERS.map((s, i) => (
              <span key={i} style={s} />
            ))}
          </div>
          <span className="lotcard__banner">Lendário!</span>
          <span className="lotcard__flash" />
        </div>
      )}
    </div>
  );
}
