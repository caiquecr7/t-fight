// Overlay do Minigame 3D "O CHÃO É LAVA" (Fall Guys Hex-a-Gone, 10 camadas) com WASD + ESPAÇO para até 12 jogadores!
// - Fase 1 (1,8s): Banner chamativo anunciando o evento e os prêmios (inclusive Ressurreição!).
// - Fase 2 (5,0s): Arena 3D JÁ ABERTA com a câmera centralizada NO SEU BONECO no 10º andar + feixe dourado + contagem 5..1!
// - Fase 3 (75s): Câmera pessoal seguindo o seu boneco pelas 10 camadas coloridas sobre a lava!

import { useEffect, useRef, useState } from 'react';
import lavaBannerImg from '../../../assets/tft-lava-banner.webp';
import { play as playSound } from '../../../ui/sound';
import { ITEMS } from '../battle/items';
import {
  LAVA_COUNTDOWN_MS,
  LAVA_FLOOR_COLORS,
  LAVA_FLOOR_COUNT,
  LAVA_PLAY_MS,
  LAVA_REVEAL_MS,
  LAVA_RESURRECT_GOLD,
  LAVA_RESURRECT_HP,
  lavaFloorNumberForY,
  type TftLavaPublicView,
} from '../minigame/lava';
import { LavaArena3D, type LavaLocalMovePayload } from '../render/LavaArena3D';
import { ItemIcon } from './ItemVisuals';

interface Props {
  lava: TftLavaPublicView;
  now: number;
  myId: string;
  isHost?: boolean;
  onLocalMove: (payload: LavaLocalMovePayload) => void;
  onSkip?: () => void;
}

export function LavaMinigameModal({ lava, now, myId, isHost, onLocalMove, onSkip }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const arenaRef = useRef<LavaArena3D | null>(null);
  const moveCbRef = useRef(onLocalMove);
  moveCbRef.current = onLocalMove;
  const lastBeepRef = useRef<number | null>(null);
  const prevStatusRef = useRef(lava.status);

  const [localFloor, setLocalFloor] = useState<number>(LAVA_FLOOR_COUNT);
  const [localAlive, setLocalAlive] = useState<boolean>(true);
  const [showGoFlash, setShowGoFlash] = useState<boolean>(false);

  const isIntro = lava.status === 'intro';
  const isReveal = lava.status === 'reveal';
  const msLeft = Math.max(0, lava.deadline - now);
  const secLeft = Math.ceil(msLeft / 1000);
  // Primeiros 1,8s: banner chamativo; últimos 5s: arena 3D AO VIVO centralizada no seu boneco com contagem 5..1!
  const showBannerOnly = isIntro && msLeft > LAVA_COUNTDOWN_MS;
  const inCountdown = isIntro && msLeft <= LAVA_COUNTDOWN_MS;
  const countdownNum = inCountdown ? Math.max(1, Math.min(5, Math.ceil(msLeft / 1000))) : null;

  const mePlayer = lava.players.find((p) => p.id === myId) ?? null;
  const aliveCount = lava.players.filter((p) => p.alive).length;
  const winner = lava.standings.find((s) => s.place === 1 && s.reward) ?? lava.standings[0] ?? null;

  // Sons dramáticos na contagem regressiva e transições
  useEffect(() => {
    if (inCountdown && countdownNum !== null && lastBeepRef.current !== countdownNum) {
      lastBeepRef.current = countdownNum;
      playSound('carta');
    }
    if (!inCountdown) lastBeepRef.current = null;
  }, [inCountdown, countdownNum]);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = lava.status;
    if (prev === 'intro' && lava.status === 'playing') {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      playSound('apito');
      setShowGoFlash(true);
      const id = window.setTimeout(() => setShowGoFlash(false), 900);
      return () => window.clearTimeout(id);
    }
    if (prev !== 'reveal' && lava.status === 'reveal') {
      playSound('carta-lendaria');
    }
  }, [lava.status]);

  // Monta a Arena 3D ASSIM QUE O BANNER TERMINA (já durante os 5s de contagem regressiva, com o seu boneco centralizado!)
  const latestLavaRef = useRef(lava);
  latestLavaRef.current = lava;
  const latestNowRef = useRef(now);
  latestNowRef.current = now;

  useEffect(() => {
    if (showBannerOnly || !hostRef.current || !overlayRef.current) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setLocalFloor(LAVA_FLOOR_COUNT);
    setLocalAlive(true);
    const arena = new LavaArena3D({
      host: hostRef.current,
      overlay: overlayRef.current,
      myId,
      onLocalMove: (p) => moveCbRef.current(p),
      onLocalFloor: (fl, alive) => {
        setLocalFloor(fl);
        setLocalAlive(alive);
      },
      initialView: latestLavaRef.current,
      initialNow: latestNowRef.current,
    });
    arenaRef.current = arena;
    return () => {
      arena.dispose();
      arenaRef.current = null;
    };
  }, [showBannerOnly, myId]);

  useEffect(() => {
    if (!showBannerOnly) arenaRef.current?.syncView(lava, now);
  }, [showBannerOnly, lava, now]);

  // ---- 1. BANNER CHAMATIVO (1,8s) ANUNCIANDO O EVENTO ----
  if (showBannerOnly) {
    return (
      <div className="tft-ctx-backdrop tft-ctx-backdrop--intro tft-lava-backdrop" role="dialog" aria-modal="true" aria-label="Introdução O Chão é Lava">
        <div className="tft-ctx-intro keep-motion">
          <div className="tft-ctx-intro__rays keep-motion" aria-hidden="true" />
          <div className="tft-ctx-intro__stage-pill" style={{ borderColor: 'rgba(255, 115, 36, 0.85)', color: '#fde047' }}>
            🔥 ESTÁGIO {lava.stage}-4 · 10 CAMADAS · TODOS OS {lava.players.length} JOGADORES PARTICIPAM! 🔥
          </div>

          <div className="tft-ctx-intro__banner-wrap keep-motion">
            <img
              src={lavaBannerImg}
              alt="O Chão é Lava — 10 camadas! Último de pé vence! Eliminado que ganhar renasce com 30 HP + 50g!"
              className="tft-ctx-intro__banner"
              draggable={false}
            />
          </div>

          <div className="tft-lava-intro-prizes">
            <div className="tft-ctx-intro__prize-box">
              <span>🏆 SE UM VIVO VENCER</span>
              <strong>{lava.alivePrizeDesc}</strong>
            </div>
            <div className="tft-ctx-intro__prize-box tft-ctx-intro__prize-box--revive">
              <span>💀 SE UM ELIMINADO VENCER</span>
              <strong>🔥 RENASCE COM {LAVA_RESURRECT_HP} HP + 🪙 {LAVA_RESURRECT_GOLD}g!</strong>
            </div>
          </div>

          <div className="tft-ctx-intro__countdown-area">
            <div className="tft-ctx-intro__ready keep-motion">🔥 LOCALIZANDO SEU BONECO NO 10º ANDAR... 🔥</div>
          </div>

          {isHost && onSkip && (
            <button type="button" className="tft-ctx-skip tft-ctx-intro__skip" tabIndex={-1} onClick={onSkip}>
              Pular intro ⏭
            </button>
          )}
        </div>
      </div>
    );
  }

  const totalMs = isReveal ? LAVA_REVEAL_MS : inCountdown ? LAVA_COUNTDOWN_MS : LAVA_PLAY_MS;
  const barPct = Math.max(0, Math.min(100, (msLeft / totalMs) * 100));
  const isMeAliveNow = localAlive && Boolean(mePlayer?.alive ?? true);
  const displayFloor = isMeAliveNow
    ? localFloor
    : mePlayer
      ? lavaFloorNumberForY(mePlayer.y)
      : LAVA_FLOOR_COUNT;

  // ---- 2. ARENA 3D AO VIVO (CONTAGEM DE 5s COM BONECO CENTRALIZADO → CORRIDA NAS 10 CAMADAS → REVEAL) ----
  return (
    <div className="tft-lava-root" role="dialog" aria-modal="true" aria-label="Minigame O Chão é Lava">
      <div ref={hostRef} className="tft-lava-canvas" />
      <div ref={overlayRef} className="tft-lava-overlay" />

      {/* Top HUD compacto sobre o 3D */}
      <div className="tft-lava-hud-top">
        <div className="tft-lava-pill">
          <strong>🔥 O CHÃO É LAVA</strong>
          <span>
            {aliveCount}/{lava.players.length} VIVOS
          </span>
        </div>

        <div className="tft-lava-clock" data-urgent={!isReveal && !inCountdown && secLeft <= 10 ? true : undefined}>
          <strong>{inCountdown ? `⏱ ${countdownNum}s` : `${secLeft}s`}</strong>
          <div className="tft-lava-clock__bar">
            <div style={{ width: `${barPct.toFixed(1)}%` }} />
          </div>
        </div>

        {isHost && onSkip && (
          <button
            type="button"
            className="tft-ctx-skip"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur();
              onSkip();
            }}
          >
            {inCountdown ? 'Começar já ⏭' : isReveal ? 'Continuar →' : 'Encerrar ⏭'}
          </button>
        )}
      </div>

      {/* Medidor vertical das 10 Camadas (lado esquerdo — estilo altímetro do Fall Guys!) */}
      {isMeAliveNow && !isReveal && (
        <aside className="tft-lava-tower" aria-label="Andar atual">
          <div className="tft-lava-tower__head" data-danger={displayFloor === 1 || undefined}>
            {displayFloor === 1 ? '⚠️ ÚLTIMO!' : `ANDAR ${displayFloor}/${LAVA_FLOOR_COUNT}`}
          </div>
          <div className="tft-lava-tower__layers">
            {LAVA_FLOOR_COLORS.map((hex, idx) => {
              const flNum = LAVA_FLOOR_COUNT - idx;
              const isHere = flNum === displayFloor;
              const passed = flNum > displayFloor;
              return (
                <div
                  key={flNum}
                  className="tft-lava-tower__bar"
                  data-here={isHere || undefined}
                  data-passed={passed || undefined}
                  style={{ '--layer-col': `#${hex.toString(16).padStart(6, '0')}` } as React.CSSProperties}
                >
                  <span>{flNum}</span>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Placar lateral compacto dos sobreviventes (até 12 jogadores) */}
      <aside className="tft-lava-board" aria-label="Sobreviventes">
        <div className="tft-ctx-list-head">
          <span>SOBREVIVENTES</span>
          <span>{aliveCount}</span>
        </div>
        <div className="tft-lava-board__list">
          {lava.standings.map((s) => (
            <div
              key={s.id}
              className="tft-lava-st"
              data-me={s.id === myId || undefined}
              data-dead={!s.alive || undefined}
            >
              <span>{s.alive ? '🟢' : '💀'}</span>
              <span className="tft-lava-st__name">
                {s.nome}
                {s.wasEliminated && <em>REVIVE</em>}
              </span>
              <span className="tft-lava-st__time">{s.alive ? 'VIVO' : `${s.survivedSec ?? 0}s`}</span>
            </div>
          ))}
        </div>
      </aside>

      {/* Contagem regressiva 5..4..3..2..1 transparente SOBRE a Arena 3D com seu boneco centralizado! */}
      {inCountdown && countdownNum !== null && (
        <div className="tft-lava-live-cd" aria-live="assertive">
          <div className="tft-lava-live-cd__sub">
            🎯 SEU BONECO ESTÁ CENTRALIZADO NO 10º ANDAR · PREPARE WASD + ESPAÇO!
          </div>
          <div key={countdownNum} className="tft-lava-live-cd__num keep-motion" data-last={countdownNum <= 2 || undefined}>
            {countdownNum}
          </div>
        </div>
      )}

      {/* Flash explosivo "🔥 VAI!! 🔥" no instante que libera os controles */}
      {showGoFlash && (
        <div className="tft-lava-go-flash keep-motion" aria-hidden="true">
          🔥 VAI!! 🔥
        </div>
      )}

      {/* Controles no rodapé */}
      {!isReveal && (
        <div className="tft-lava-controls">
          {isMeAliveNow ? (
            <>
              <span className="tft-lava-key">W A S D</span>
              <span>Correr</span>
              <span className="tft-lava-key">ESPAÇO</span>
              <span>Pular</span>
              <span className="tft-lava-floor-tag" data-danger={displayFloor === 1 || undefined}>
                {displayFloor === 1 ? '⚠️ 1º ANDAR · ÚLTIMO CHÃO!' : `${displayFloor}º ANDAR / ${LAVA_FLOOR_COUNT}`}
              </span>
              {mePlayer?.wasEliminated && <span className="tft-lava-revive-tag">💀 VENÇA PRA RENASCER (30 HP + 50g)!</span>}
            </>
          ) : (
            <span className="tft-lava-dead-msg">🔥 Você caiu na lava! Câmera acompanhando o líder...</span>
          )}
        </div>
      )}

      {/* Banner de Vitória / Ressurreição Épica */}
      {isReveal && winner && (
        <div className="tft-lava-reveal">
          <div className="tft-lava-reveal__card" data-revive={winner.reward?.resurrected || undefined}>
            <span className="tft-lava-reveal__badge">
              {winner.reward?.resurrected ? '🔥 RESSURREIÇÃO ÉPICA!!' : '🏆 CAMPEÃO DA LAVA!'}
            </span>
            <h2>
              {winner.id === myId
                ? winner.reward?.resurrected
                  ? 'VOCÊ RENASCEU NA PARTIDA!!'
                  : 'VOCÊ SOBREVIVEU À LAVA!'
                : `${winner.nome.toUpperCase()} VENCEU!`}
            </h2>
            {winner.reward?.resurrected ? (
              <p>
                Estava eliminado e ganhou o Chão é Lava —{' '}
                <strong>
                  voltou vivo com +{winner.reward.hpRestored} HP e +🪙 {winner.reward.gold}g para montar o time!
                </strong>
              </p>
            ) : (
              <div className="tft-ctx-reveal__loot" style={{ justifyContent: 'center', marginTop: 8 }}>
                {winner.reward && <span className="tft-ctx-gold">+{winner.reward.gold}g</span>}
                {(winner.reward?.items ?? []).map((id, idx) => (
                  <span key={`${id}-${idx}`} className="tft-ctx-loot-item" title={ITEMS[id].nome}>
                    <ItemIcon id={id} size={30} />
                    <span>{ITEMS[id].nome}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
