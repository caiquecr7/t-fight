// Banner épico de OVERTIME · MORTE SÚBITA com fogo, brasas e brilho vermelho/dourado!

import { useEffect, useState } from 'react';

export interface OvertimeNotice {
  tier: 1 | 2;
  bonusPct: number;
  atSec: number;
}

const EMBERS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${4 + ((i * 37) % 92)}%`,
  delay: `${(i % 6) * 0.28}s`,
  dur: `${1.4 + (i % 5) * 0.25}s`,
  size: `${4 + (i % 4) * 2}px`,
}));

interface Props {
  /** Fase ativa de Overtime na luta atual (null quando < 25s ou fora de combate). */
  overtime: OvertimeNotice | null;
}

export function OvertimeBanner({ overtime }: Props) {
  const [showSplash, setShowSplash] = useState(false);

  useEffect(() => {
    if (!overtime) {
      setShowSplash(false);
      return;
    }
    setShowSplash(true);
    const id = window.setTimeout(() => setShowSplash(false), 1600);
    return () => window.clearTimeout(id);
  }, [overtime?.tier, overtime?.atSec]);

  if (!overtime) return null;

  const isTier2 = overtime.tier === 2;

  return (
    <>
      {/* Vinheta vermelha/laranja pulsante nas bordas da tela enquanto o Overtime estiver ativo */}
      <div className="tft-overtime-vignette keep-motion" data-tier={overtime.tier} aria-hidden="true" />

      {/* Pílula flamejante discreta no topo durante o resto da luta */}
      <div className="tft-overtime-pill" data-tier={overtime.tier} role="status">
        <span className="tft-overtime-pill__fire" aria-hidden="true">🔥</span>
        <strong>MORTE SÚBITA{isTier2 ? ' II' : ''}</strong>
        <span className="tft-overtime-pill__dmg">+{overtime.bonusPct}% DANO</span>
      </div>

      {/* Banner cinematográfico de entrada com fogo, raios e brasas subindo */}
      {showSplash && (
        <div className="tft-overtime-splash keep-motion" data-tier={overtime.tier} role="alert" aria-live="assertive">
          <div className="tft-overtime-embers" aria-hidden="true">
            {EMBERS.map((e) => (
              <span
                key={e.id}
                className="tft-overtime-ember keep-motion"
                style={{
                  left: e.left,
                  animationDelay: e.delay,
                  animationDuration: e.dur,
                  width: e.size,
                  height: e.size,
                }}
              />
            ))}
          </div>

          <div className="tft-overtime-card">
            <div className="tft-overtime-card__glow" aria-hidden="true" />
            <div className="tft-overtime-card__kicker">★ OVERTIME ★</div>
            <div className="tft-overtime-card__title keep-motion">
              MORTE SÚBITA{isTier2 ? ' II' : ''}
            </div>
            <div className="tft-overtime-card__sub">
              A PARTIR DOS {overtime.atSec}s
            </div>
            <div className="tft-overtime-card__stats">
              <span className="tft-overtime-card__icon" aria-hidden="true">⚔️</span>
              <div className="tft-overtime-card__pct">
                <strong>+{overtime.bonusPct}%</strong>
                <span>DE DANO</span>
              </div>
              <div className="tft-overtime-card__clock">
                <span aria-hidden="true">⏱️</span>
                <em>{overtime.atSec}s</em>
              </div>
            </div>
            <div className="tft-overtime-card__footer">
              +{overtime.bonusPct}% DE DANO PARA TODOS! APÓS 90s: CURA CAI E DANO SOBE SEM PARAR!
            </div>
          </div>
        </div>
      )}
    </>
  );
}
