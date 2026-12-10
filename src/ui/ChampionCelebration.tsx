// Celebração épica do campeão ao fim da Final: clarão dourado, raios, faíscas, confetes e desfile das cartas campeãs.

import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { TeamInput } from '../engine/battle';
import { CLASSES, tierOf, type Tier } from '../engine/classes';
import { Avatar } from './avatar';
import { ClassIcon } from './battleFx';
import { initials } from './field';
import { imageFor } from './images';
import '../styles/champion.css';

const rnd = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const PIPS: Record<Tier, string> = { tirica: '', comum: '◆', raro: '◆◆', lendario: '◆◆◆' };

const SPARKS = Array.from({ length: 34 }, (_, i) => ({
  left: `${(rnd(i * 3 + 1) * 96 + 2).toFixed(1)}%`,
  size: `${(4 + rnd(i * 7 + 2) * 7).toFixed(1)}px`,
  dur: `${(2.6 + rnd(i * 11 + 3) * 3.2).toFixed(2)}s`,
  delay: `${(-rnd(i * 13 + 4) * 4).toFixed(2)}s`,
  drift: `${Math.round((rnd(i * 17 + 5) - 0.5) * 90)}px`,
  star: i % 3 === 0,
}));

const CONFETTI_COLORS = ['#ffd43b', '#fff3a1', '#ff9d00', '#38f2ff', '#ff4fd8', '#5ef278'];
const CONFETTI = Array.from({ length: 48 }, (_, i) => ({
  left: `${((i * 37) % 100).toFixed(1)}%`,
  delay: `${(i % 12) * 85}ms`,
  dur: `${2200 + ((i * 53) % 1400)}ms`,
  spin: `${(i % 2 ? 1 : -1) * (240 + ((i * 29) % 360))}deg`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

export interface ChampionCelebrationProps {
  championId: string;
  championName: string;
  isMe: boolean;
  lineup: TeamInput;
  onClose: () => void;
  onReplayFinal?: () => void;
  primaryAction?: { label: string; run: () => void } | null;
}

export function ChampionCelebration({ championId, championName, isMe, lineup, onClose, onReplayFinal, primaryAction }: ChampionCelebrationProps) {
  const content = (
    <div className="champ-modal keep-motion" role="dialog" aria-modal="true" aria-label={`Campeão: ${championName}`}>
      {/* Clarão dourado inicial */}
      <span className="champ-fx__flash keep-motion" aria-hidden="true" />
      {/* Raios solares girando atrás */}
      <span className="champ-fx__rays keep-motion" aria-hidden="true" />
      {/* Faíscas e estrelas douradas subindo */}
      <div className="champ-fx__sparks" aria-hidden="true">
        {SPARKS.map((s, i) => (
          <span
            key={i}
            className="champ-fx__spark keep-motion"
            data-star={s.star || undefined}
            style={
              {
                left: s.left,
                width: s.size,
                height: s.size,
                animationDuration: s.dur,
                animationDelay: s.delay,
                '--drift': s.drift,
              } as CSSProperties
            }
          />
        ))}
      </div>
      {/* Chuva de confetes dourados e coloridos */}
      <div className="champ-fx__confetti" aria-hidden="true">
        {CONFETTI.map((c, i) => (
          <span
            key={i}
            className="champ-fx__piece keep-motion"
            style={
              {
                left: c.left,
                background: c.color,
                animationDelay: c.delay,
                animationDuration: c.dur,
                '--spin': c.spin,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="champ-stage keep-motion">
        <div className="champ-hero">
          <span className="champ-crown keep-motion" aria-hidden="true">
            <svg viewBox="0 0 36 28" width="44" height="34">
              <path
                d="M3 23L1 7l9 6 8-11 8 11 9-6-2 16H3zm1 3h28v2H4z"
                fill="url(#champ-gold-grad)"
                stroke="#fff7c2"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <defs>
                <linearGradient id="champ-gold-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#fff7b2" />
                  <stop offset="50%" stopColor="#ffd43b" />
                  <stop offset="100%" stopColor="#ff9500" />
                </linearGradient>
              </defs>
            </svg>
          </span>
          <h1 className="champ-title keep-motion">{isMe ? 'VITÓRIA!' : 'CAMPEÃO!'}</h1>
          <div className="champ-winner">
            <Avatar id={championId} nome={championName} size="md" />
            <div className="champ-winner__text">
              <strong>{championName}</strong>
              <span>{isMe ? 'Você conquistou o campeonato!' : 'Levou o título do campeonato!'}</span>
            </div>
          </div>
        </div>

        <div className="champ-cards" aria-label={`Time campeão de ${championName}`}>
          {lineup.membros.map((m, i) => {
            const c = m.char;
            const tier = tierOf(c.ovr);
            const src = imageFor(c.id);
            return (
              <div
                key={`${c.id}-${i}`}
                className="champ-card-wrap keep-motion"
                style={{ '--i': i } as CSSProperties}
              >
                <article
                  className="champ-card keep-motion"
                  data-classe={c.classe}
                  data-tier={tier}
                  style={{ '--sway-delay': `${(-i * 0.45).toFixed(2)}s` } as CSSProperties}
                >
                  <span className="champ-card__aura keep-motion" aria-hidden="true" />
                  <div className="champ-card__body">
                    <div className="champ-card__art">
                      {src ? <img src={src} alt={c.nome} /> : <span aria-hidden="true">{initials(c.nome)}</span>}
                      {PIPS[tier] && <span className="champ-card__pips">{PIPS[tier]}</span>}
                      <span className="champ-card__badge" title={CLASSES[c.classe].nome}>
                        <ClassIcon classe={c.classe} />
                      </span>
                      <span className="champ-card__ovr num">{c.ovr}</span>
                    </div>
                    <strong className="champ-card__name">{c.nome}</strong>
                    <span className="champ-card__cls">{CLASSES[c.classe].nome}</span>
                    <span className="champ-card__foil" aria-hidden="true" />
                    <span className="champ-card__shine keep-motion" aria-hidden="true" />
                  </div>
                </article>
              </div>
            );
          })}
        </div>

        <div className="champ-actions">
          {primaryAction && (
            <button type="button" className="btn" onClick={primaryAction.run}>
              {primaryAction.label}
            </button>
          )}
          {onReplayFinal && (
            <button type="button" className="btn btn--secondary champ-actions__replay" onClick={onReplayFinal}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path
                  d="M3.2 8a4.8 4.8 0 1 1 1.4 3.4l-1.1 1.1A6.3 6.3 0 1 0 1.7 8H0l2.4 2.8L4.9 8H3.2z"
                  fill="currentColor"
                />
              </svg>
              <span>Rever golpe final</span>
            </button>
          )}
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Ver classificação e replays
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : null;
}
