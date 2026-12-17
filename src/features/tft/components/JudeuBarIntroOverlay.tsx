// Transição Cinematográfica em 2 Atos para o "Liar's Judeu Bar"!
// - Ato 1 (0.0s .. 2.4s): A placa de ferro enferrujado recortada "LIAR'S JUDEU BAR" desce pendurada nas correntes,
//   balança com peso metálico, solta faíscas elétricas e acende os tubos de neon no breu esfumaçado!
// - Ato 2 (2.4s .. 6.2s): As correntes içam a placa pro teto enquanto as lâmpadas do bar acendem revelando a foto
//   de toda a galera reunida na mesa, com zoom Ken Burns, luzes pendentes balançando, neon da parede pulsando,
//   fumaça subindo do cinzeiro e bolhinhas no aquário do Fapeixe!

import type { CSSProperties } from 'react';
import squadBarPhoto from '../../../assets/tft-arenas/judeu-bar-galera.webp';
import neonPlaquePng from '../../../assets/tft-arenas/judeu-bar-placa.webp';
import { CLASSES, TIER_NAME, tierOf } from '../../../core/classes';
import { imageFor } from '../../../ui/images';
import type { TunedCardPrize } from '../economy/liarsDraft';

interface Props {
  photoRevealed: boolean;
  quickCut?: boolean;
  roundIndex: number;
  prize: TunedCardPrize;
}

const ELECTRIC_SPARKS = Array.from({ length: 16 }, (_, i) => ({
  id: i,
  ang: `${-160 + i * 21}deg`,
  dist: `${95 + (i % 4) * 34}px`,
  delay: `${0.38 + (i % 3) * 0.14}s`,
  col: i % 2 === 0 ? '#ff2a55' : '#fde047',
}));

const TAVERN_EMBERS = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  left: `${7 + ((i * 19) % 86)}%`,
  delay: `${(i * 0.27) % 2.4}s`,
  dur: `${2.6 + (i % 3) * 0.7}s`,
  size: `${3 + (i % 3) * 2}px`,
}));

function IronChainSvg({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 28 320" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="jb-chain-metal" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1c1917" />
          <stop offset="38%" stopColor="#78716c" />
          <stop offset="65%" stopColor="#292524" />
          <stop offset="100%" stopColor="#0c0a09" />
        </linearGradient>
      </defs>
      {Array.from({ length: 13 }, (_, idx) => {
        const y = idx * 24;
        const isFront = idx % 2 === 0;
        return isFront ? (
          <rect
            key={idx}
            x="5"
            y={y}
            width="18"
            height="30"
            rx="8"
            fill="none"
            stroke="url(#jb-chain-metal)"
            strokeWidth="5.2"
          />
        ) : (
          <rect
            key={idx}
            x="10.5"
            y={y + 1}
            width="7"
            height="28"
            rx="3.5"
            fill="#57534e"
            stroke="#1c1917"
            strokeWidth="2"
          />
        );
      })}
      {/* Argola pesada presa no topo da placa */}
      <circle cx="14" cy="312" r="8" fill="none" stroke="url(#jb-chain-metal)" strokeWidth="5" />
    </svg>
  );
}

export function JudeuBarIntroOverlay({ photoRevealed, quickCut, roundIndex, prize }: Props) {
  const tier = tierOf(prize.char.ovr);
  const showPhoto = Boolean(photoRevealed || quickCut);

  return (
    <div className="tft-ld-jb-overlay" data-photo={showPhoto || undefined}>
      {/* ================= CAMADA DE TRÁS: FOTO DA GALERA COM ANIMAÇÕES VIVAS ================= */}
      <div className="tft-ld-jb-photo-stage" data-visible={showPhoto || undefined}>
        <div className="tft-ld-jb-photo-pan">
          <img src={squadBarPhoto} alt="Galera reunida no Liar's Judeu Bar" className="tft-ld-jb-photo-img" />

          {/* Pulsação real de neon em cima do letreiro "JUDEU BAR" na parede de tijolos da foto! */}
          <div className="tft-ld-jb-wall-neon" aria-hidden="true" />

          {/* 3 Feixes de luz quente balançando suavemente nos 3 lustres da foto! */}
          <div className="tft-ld-jb-lamp-cone tft-ld-jb-lamp-cone--left" aria-hidden="true" />
          <div className="tft-ld-jb-lamp-cone tft-ld-jb-lamp-cone--center" aria-hidden="true" />
          <div className="tft-ld-jb-lamp-cone tft-ld-jb-lamp-cone--right" aria-hidden="true" />

          {/* Fumaça orgânica subindo do cinzeiro na direita da mesa e sob o lustre central! */}
          <div className="tft-ld-jb-smoke tft-ld-jb-smoke--ashtray1" aria-hidden="true" />
          <div className="tft-ld-jb-smoke tft-ld-jb-smoke--ashtray2" aria-hidden="true" />
          <div className="tft-ld-jb-smoke tft-ld-jb-smoke--ceiling" aria-hidden="true" />

          {/* Brilho d'água e bolhinhas subindo no aquário do Fapeixe à esquerda! */}
          <div className="tft-ld-jb-aquarium" aria-hidden="true">
            <span className="tft-ld-jb-bubble tft-ld-jb-bubble--1" />
            <span className="tft-ld-jb-bubble tft-ld-jb-bubble--2" />
            <span className="tft-ld-jb-bubble tft-ld-jb-bubble--3" />
          </div>
        </div>

        {/* Clarão quente quando a luz do bar acende na transição! */}
        {showPhoto && <div className="tft-ld-jb-light-flash" aria-hidden="true" />}
        <div className="tft-ld-jb-photo-vignette" aria-hidden="true" />
      </div>

      {/* Brasas / partículas flutuando no ar do bar */}
      <div className="tft-ld-jb-embers" aria-hidden="true">
        {TAVERN_EMBERS.map((em) => (
          <span
            key={em.id}
            className="tft-ld-jb-ember"
            style={{
              left: em.left,
              width: em.size,
              height: em.size,
              animationDelay: em.delay,
              animationDuration: em.dur,
            }}
          />
        ))}
      </div>

      {/* Névoa baixa esfumaçada durante a queda da placa */}
      <div className="tft-ld-jb-floor-fog" data-fade={showPhoto || undefined} aria-hidden="true" />

      {/* ================= CAMADA DA FRENTE: PLACA RECORTADA PENDURADA NAS CORRENTES (SÓ NA CARTA 1/2!) ================= */}
      {!quickCut && (
        <div className="tft-ld-jb-plaque-rig" data-hoisted={showPhoto || undefined}>
        <div className="tft-ld-jb-plaque-swing">
          <IronChainSvg className="tft-ld-jb-chain tft-ld-jb-chain--left" />
          <IronChainSvg className="tft-ld-jb-chain tft-ld-jb-chain--right" />

          <div className="tft-ld-jb-plaque-box">
            <div className="tft-ld-jb-neon-backglow" aria-hidden="true" />
            <img
              src={neonPlaquePng}
              alt="Placa Neon Liar's Judeu Bar"
              className="tft-ld-jb-plaque-img"
            />

            {/* Faíscas de ignição do transformador neon quando a placa liga! */}
            <div className="tft-ld-jb-sparks" aria-hidden="true">
              {ELECTRIC_SPARKS.map((sp) => (
                <span
                  key={sp.id}
                  className="tft-ld-jb-spark"
                  style={
                    {
                      '--ang': sp.ang,
                      '--dist': sp.dist,
                      '--col': sp.col,
                      animationDelay: sp.delay,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* Faixa inferior discreta na borda da mesa mostrando a carta em disputa */}
      <div className="tft-ld-jb-prize-ribbon" data-photo={showPhoto || undefined}>
        <span className="tft-ld-jb-prize-ribbon__tag">
          {quickCut ? `⚡ 2ª RODADA · LIAR'S JUDEU BAR` : `🎲 MESA #${roundIndex + 1} · LIAR'S JUDEU BAR`}
        </span>
        <div className="tft-ld-jb-prize-ribbon__card" data-tier={tier}>
          <img src={imageFor(prize.char.id)} alt={prize.char.nome} />
          <div>
            <strong>
              Valendo: {prize.char.nome}
              {prize.stars > 0 ? ` ${'★'.repeat(prize.stars)}` : ''}
            </strong>
            <span>
              {CLASSES[prize.char.classe].nome} · {TIER_NAME[tier]} (OVR {prize.char.ovr})
              {prize.extraCopies > 0 ? ` · +${prize.extraCopies} cópia(s)` : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export { squadBarPhoto };
