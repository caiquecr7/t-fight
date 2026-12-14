// Banner Épico e Alegre de Entrada na Arena TFT (~5s)!
// Renderizado POR CIMA da Arena 3D enquanto o WebGL, bonecos 3D e texturas já estão carregando no fundo!
// Inspirado na composição do OvertimeBanner, mas com paleta radiante alegre (Ouro Solar, Ciano Hextech e Esmeralda!).

import { useEffect, useState } from 'react';
import { CLASSES, tierOf } from '../../../core/classes';
import { imageFor } from '../../../ui/images';
import { play as playSound } from '../../../ui/sound';
import type { PlacedPiece } from '../battle/engine';

const SPARKLES = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${3 + ((i * 41) % 94)}%`,
  delay: `${(i % 7) * 0.22}s`,
  dur: `${1.5 + (i % 5) * 0.28}s`,
  size: `${5 + (i % 4) * 2.5}px`,
  color: i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#38f2ff' : '#4ade80',
}));

interface Props {
  active: boolean;
  myTeam: ReadonlyArray<PlacedPiece>;
  myHp: number;
  myGold: number;
}

export function TftArenaIntroBanner({ active, myTeam, myHp, myGold }: Props) {
  const [visible, setVisible] = useState(active);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    setVisible(true);
    playSound('campeao');
    const id = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(id);
  }, [active]);

  if (!visible) return null;

  return (
    <div className="tft-intro-splash" role="status" aria-live="polite">
      <div className="tft-intro-sparkles" aria-hidden="true">
        {SPARKLES.map((s) => (
          <span
            key={s.id}
            className="tft-intro-sparkle"
            style={{
              left: s.left,
              animationDelay: s.delay,
              animationDuration: s.dur,
              width: s.size,
              height: s.size,
              background: s.color,
              boxShadow: `0 0 14px ${s.color}`,
            }}
          />
        ))}
      </div>

      <div className="tft-intro-card">
        <div className="tft-intro-card__rays" aria-hidden="true" />
        <div className="tft-intro-card__kicker">★ FIM DO LIAR&apos;S JUDEU BAR · PREPARAR ARENA ★</div>
        <div className="tft-intro-card__title">VAI COMEÇAR O T-FIGHT!</div>
        <div className="tft-intro-card__sub">
          RODADA 1 AUTOMÁTICA COM OS TIMES INICIAIS! (❤️ {myHp} HP · 🪙 {myGold} OURO)
        </div>

        <div className="tft-intro-team">
          {myTeam.map((u) => {
            const tier = tierOf(u.char.ovr);
            return (
              <div key={u.uid} className="tft-intro-unit" data-tier={tier}>
                {u.stars > 0 && <span className="tft-intro-unit__stars">{'★'.repeat(u.stars)}</span>}
                <img src={imageFor(u.char.id)} alt={u.char.nome} />
                <div className="tft-intro-unit__info">
                  <strong>{u.char.nome}</strong>
                  <span>
                    {CLASSES[u.char.classe].nome} · OVR {u.char.ovr}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="tft-intro-progress">
          <div className="tft-intro-progress__fill" />
        </div>
        <div className="tft-intro-card__footer">
          ⚔️ NINGUÉM COMPRA NA RODADA 1 — A PORRADARIA COMEÇA EM INSTANTES!
        </div>
      </div>
    </div>
  );
}
