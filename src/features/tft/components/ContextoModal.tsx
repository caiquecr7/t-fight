// Overlay do Minigame CONTEXTO no meio da partida TFT (até 12 jogadores simultâneos + modo Offline).
// - Intro chamativa com banner animado + contagem regressiva de 5 segundos (5 -> 4 -> 3 -> 2 -> 1)!
// - Sem dicas automáticas e sem perder foco da caixa de texto depois do Enter!
// - Prêmio ÚNICO: somente o 1º lugar (quem cravar #1 ou chegar mais perto) leva tudo!

import { useEffect, useRef, useState, type FormEvent } from 'react';
import contextoBannerImg from '../../../assets/tft-contexto-banner.webp';
import { play as playSound } from '../../../ui/sound';
import { ITEMS } from '../battle/items';
import { ItemIcon } from './ItemVisuals';
import {
  CONTEXTO_COUNTDOWN_MS,
  CONTEXTO_PLAY_MS,
  CONTEXTO_REVEAL_MS,
  contextoRankBarPct,
  contextoRankTone,
  type TftContextoPublicView,
} from '../minigame/contexto';

interface Props {
  minigame: TftContextoPublicView;
  now: number;
  myId: string;
  isHost?: boolean;
  onSubmitGuess: (word: string) => Promise<{ ok: true } | { ok: false; erro: string }> | { ok: true } | { ok: false; erro: string };
  onSkip?: () => void;
}

function placeMedal(place: number): string {
  if (place === 1) return '🥇';
  if (place === 2) return '🥈';
  if (place === 3) return '🥉';
  return `${place}º`;
}

export function ContextoModal({ minigame, now, myId, isHost, onSubmitGuess, onSkip }: Props) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const busyRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastBeepRef = useRef<number | null>(null);
  const prevStatusRef = useRef(minigame.status);

  const meStanding = minigame.standings.find((s) => s.id === myId) ?? null;
  const winnerStanding = minigame.standings.find((s) => s.place === 1 && s.reward) ?? null;
  const solved = meStanding?.bestRank === 1;
  const isIntro = minigame.status === 'intro';
  const isReveal = minigame.status === 'reveal';
  const canType = minigame.status === 'playing' && !solved && Boolean(meStanding);

  const msLeft = Math.max(0, minigame.deadline - now);
  const secLeft = Math.ceil(msLeft / 1000);

  // Contagem regressiva 5 -> 4 -> 3 -> 2 -> 1 durante os últimos 5s da intro
  const inCountdown = isIntro && msLeft <= CONTEXTO_COUNTDOWN_MS;
  const countdownNum = inCountdown ? Math.max(1, Math.min(5, Math.ceil(msLeft / 1000))) : null;

  // Sons dramáticos na intro, em cada segundo da contagem e ao liberar os chutes!
  useEffect(() => {
    if (isIntro && countdownNum !== null && lastBeepRef.current !== countdownNum) {
      lastBeepRef.current = countdownNum;
      playSound('carta');
    }
    if (!isIntro) {
      lastBeepRef.current = null;
    }
  }, [isIntro, countdownNum]);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = minigame.status;
    if (prev === 'intro' && minigame.status === 'playing') {
      playSound('apito');
    } else if (prev !== 'reveal' && minigame.status === 'reveal') {
      playSound('carta-lendaria');
    }
  }, [minigame.status]);

  // Foca automaticamente assim que abre para digitar (inclusive logo após a contagem de 5s!)
  useEffect(() => {
    if (!canType) return;
    const el = inputRef.current;
    if (el) el.focus();
    const raf = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(raf);
  }, [canType, minigame.status, minigame.stage]);

  // Limpa aviso de erro depois de 2.2s
  useEffect(() => {
    if (!feedback) return;
    const id = window.setTimeout(() => setFeedback(null), 2200);
    return () => window.clearTimeout(id);
  }, [feedback]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canType || busyRef.current) return;
    const raw = input.trim();
    if (!raw) {
      inputRef.current?.focus();
      return;
    }
    busyRef.current = true;
    // Limpa imediatamente e mantém o foco vivo na caixa (nunca desabilita o input para não perder o cursor!)
    setInput('');
    inputRef.current?.focus();
    try {
      const res = await onSubmitGuess(raw);
      if (res.ok) {
        setFeedback(null);
        playSound('carta');
      } else {
        setFeedback(res.erro);
      }
    } finally {
      busyRef.current = false;
      inputRef.current?.focus();
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  // ---- TELA DE INTRO CHAMATIVA + CONTAGEM REGRESSIVA DE 5 SEGUNDOS ----
  if (isIntro) {
    return (
      <div className="tft-ctx-backdrop tft-ctx-backdrop--intro" role="dialog" aria-modal="true" aria-label="Introdução do Contexto">
        <div className="tft-ctx-intro keep-motion">
          <div className="tft-ctx-intro__rays keep-motion" aria-hidden="true" />
          <div className="tft-ctx-intro__stage-pill">
            ⚡ ESTÁGIO {minigame.stage}-4 · {minigame.totalWordsPool}+ PALAVRAS ALEATÓRIAS ⚡
          </div>

          <div className="tft-ctx-intro__banner-wrap keep-motion">
            <img
              src={contextoBannerImg}
              alt="Minigame Contexto — Quem chegar mais perto do #1 leva tudo!"
              className="tft-ctx-intro__banner"
              draggable={false}
            />
          </div>

          <div className="tft-ctx-intro__prize-box">
            <span>🏆 SOMENTE O 1º LUGAR LEVA</span>
            <strong>{minigame.winnerPrizeDesc}</strong>
          </div>

          <div className="tft-ctx-intro__countdown-area">
            {countdownNum !== null ? (
              <>
                <span className="tft-ctx-intro__cd-label">COMEÇANDO EM</span>
                <div key={countdownNum} className="tft-ctx-intro__cd-num keep-motion" data-last={countdownNum <= 2 || undefined}>
                  {countdownNum}
                </div>
              </>
            ) : (
              <div className="tft-ctx-intro__ready keep-motion">🔥 PREPARE OS DEDOS! 🔥</div>
            )}
          </div>

          {isHost && onSkip && (
            <button type="button" className="tft-ctx-skip tft-ctx-intro__skip" onClick={onSkip}>
              Pular intro ⏭
            </button>
          )}
        </div>
      </div>
    );
  }

  const totalMs = isReveal ? CONTEXTO_REVEAL_MS : CONTEXTO_PLAY_MS;
  const barPct = Math.max(0, Math.min(100, (msLeft / totalMs) * 100));

  return (
    <div className="tft-ctx-backdrop" role="dialog" aria-modal="true" aria-label="Minigame Contexto">
      <div className="tft-ctx-card" data-status={minigame.status}>
        {/* Cabeçalho */}
        <header className="tft-ctx-head">
          <div className="tft-ctx-head__left">
            <span className="tft-ctx-badge">ESTÁGIO {minigame.stage}-4 · VENCEDOR ÚNICO</span>
            <h2>🧠 CONTEXTO</h2>
            <p>
              {isReveal
                ? 'Rodada encerrada! Somente o 1º lugar faturou o prêmio.'
                : 'Adivinhe a palavra secreta! #1 é exata — quem chegar mais perto leva tudo!'}
            </p>
          </div>

          <div className="tft-ctx-head__right">
            <div className="tft-ctx-timer" data-urgent={!isReveal && secLeft <= 8 ? true : undefined}>
              <strong>{secLeft}s</strong>
              <span>{isReveal ? 'PRÓX. ESTÁGIO' : 'RESTANTES'}</span>
            </div>
            {isHost && onSkip && (
              <button
                type="button"
                className="tft-ctx-skip"
                onClick={onSkip}
                title={isReveal ? 'Avançar agora para o próximo estágio' : 'Encerrar chutes agora e premiar o 1º lugar'}
              >
                {isReveal ? 'Continuar →' : 'Encerrar ⏭'}
              </button>
            )}
          </div>
        </header>

        {/* Barra de progresso do tempo */}
        <div className="tft-ctx-progress">
          <div
            className="tft-ctx-progress__fill"
            data-urgent={!isReveal && secLeft <= 8 ? true : undefined}
            style={{ width: `${barPct.toFixed(1)}%` }}
          />
        </div>

        {/* Faixa de Prêmio Único (SOMENTE O 1º LUGAR) */}
        <div className="tft-ctx-winner-bar">
          <span className="tft-ctx-winner-bar__tag">🏆 PRÊMIO EXCLUSIVO DO 1º LUGAR</span>
          <strong>{minigame.winnerPrizeDesc}</strong>
        </div>

        {/* Banner de Revelação da Palavra Secreta & Campeão */}
        {isReveal && minigame.secretWord && (
          <div className="tft-ctx-reveal">
            <div className="tft-ctx-reveal__word">
              <span>A PALAVRA SECRETA ERA</span>
              <strong>{minigame.secretWord.toUpperCase()}</strong>
            </div>

            {winnerStanding?.reward ? (
              <div className="tft-ctx-reveal__mine">
                <span className="tft-ctx-reveal__place">
                  {winnerStanding.id === myId
                    ? '👑 VOCÊ VENCEU E LEVOU TUDO!'
                    : `🏆 VENCEDOR: ${winnerStanding.nome} (${winnerStanding.bestRank === 1 ? '#1 EXATO!' : `#${winnerStanding.bestRank}`})`}
                </span>
                <div className="tft-ctx-reveal__loot">
                  <span className="tft-ctx-gold">+{winnerStanding.reward.gold}g</span>
                  {winnerStanding.reward.items.map((id, idx) => (
                    <span key={`${id}-${idx}`} className="tft-ctx-loot-item" title={ITEMS[id].nome}>
                      <ItemIcon id={id} size={30} />
                      <span>{ITEMS[id].nome}</span>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="tft-ctx-reveal__mine">
                <span className="tft-ctx-reveal__place">😅 Ninguém chutou — ninguém levou o prêmio!</span>
              </div>
            )}
          </div>
        )}

        {/* Corpo em 2 colunas: Seus chutes à esquerda, Placar ao vivo da sala (até 12) à direita */}
        <div className="tft-ctx-body">
          <section className="tft-ctx-play">
            {solved && !isReveal && (
              <div className="tft-ctx-solved-banner">
                <strong>🏆 VOCÊ CRAVOU #1!</strong>
                <span>Prêmio garantido! Preparando revelação...</span>
              </div>
            )}

            {!isReveal && (
              <form className="tft-ctx-form" onSubmit={handleSubmit}>
                <input
                  ref={inputRef}
                  type="text"
                  className="tft-ctx-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    !meStanding
                      ? 'Você está assistindo o Contexto...'
                      : solved
                        ? 'Você já acertou a palavra!'
                        : 'Digite uma palavra e aperte Enter...'
                  }
                  disabled={!canType}
                  maxLength={28}
                  autoComplete="off"
                  autoFocus
                  spellCheck={false}
                />
                <button
                  type="submit"
                  className="tft-ctx-submit"
                  disabled={!canType || !input.trim()}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  CHUTAR
                </button>
              </form>
            )}

            {feedback && <div className="tft-ctx-feedback">{feedback}</div>}

            {/* Destaque do último chute feito */}
            {minigame.lastGuess && (
              <div className="tft-ctx-latest">
                <span className="tft-ctx-latest__lbl">Último chute</span>
                <div
                  className="tft-ctx-row tft-ctx-row--latest"
                  data-tone={contextoRankTone(minigame.lastGuess.rank)}
                >
                  <div
                    className="tft-ctx-row__bar"
                    style={{ width: `${contextoRankBarPct(minigame.lastGuess.rank)}%` }}
                  />
                  <span className="tft-ctx-row__word">{minigame.lastGuess.word}</span>
                  <strong className="tft-ctx-row__rank">#{minigame.lastGuess.rank}</strong>
                </div>
              </div>
            )}

            {/* Lista ordenada de chutes (menor rank no topo!) */}
            <div className="tft-ctx-list-head">
              <span>SEUS CHUTES (MAIS PERTO NO TOPO)</span>
              <span>{minigame.meGuesses.length} tentativas</span>
            </div>

            <div className="tft-ctx-guesses">
              {minigame.meGuesses.length === 0 ? (
                <div className="tft-ctx-empty">
                  Chute qualquer palavra em português! Ex: <em>comida, casa, animal, carro, música, praia...</em>
                </div>
              ) : (
                minigame.meGuesses.map((g) => (
                  <div
                    key={g.normalized}
                    className="tft-ctx-row"
                    data-tone={contextoRankTone(g.rank)}
                    data-latest={minigame.lastGuess?.normalized === g.normalized || undefined}
                  >
                    <div className="tft-ctx-row__bar" style={{ width: `${contextoRankBarPct(g.rank)}%` }} />
                    <span className="tft-ctx-row__word">{g.word}</span>
                    <strong className="tft-ctx-row__rank">#{g.rank}</strong>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Placar ao vivo da sala (até 12 jogadores) */}
          <aside className="tft-ctx-board" aria-label="Placar ao vivo do Contexto">
            <div className="tft-ctx-list-head">
              <span>PLACAR AO VIVO ({minigame.standings.length})</span>
              <span>MELHOR #</span>
            </div>
            <div className="tft-ctx-standings">
              {minigame.standings.map((s) => {
                const isMe = s.id === myId;
                const tone = s.bestRank !== null ? contextoRankTone(s.bestRank) : 'none';
                const isLeader = s.place === 1 && s.bestRank !== null;
                return (
                  <div
                    key={s.id}
                    className="tft-ctx-st-row"
                    data-me={isMe || undefined}
                    data-place={isLeader ? 1 : undefined}
                  >
                    <span className="tft-ctx-st-place">{isLeader ? '👑' : placeMedal(s.place)}</span>
                    <span className="tft-ctx-st-name">
                      {s.nome}
                      {isMe && <em>(você)</em>}
                      {s.bot && <small>BOT</small>}
                    </span>
                    <span className="tft-ctx-st-tries">{s.guessCount}x</span>
                    {isReveal && s.reward ? (
                      <span className="tft-ctx-st-rew">
                        {s.reward.items.map((id, i) => (
                          <ItemIcon key={`${id}-${i}`} id={id} size={20} />
                        ))}
                        <b>+{s.reward.gold}g</b>
                      </span>
                    ) : (
                      <span className="tft-ctx-st-rank" data-tone={tone}>
                        {s.bestRank === 1
                          ? `🏆 #1${s.solvedMs !== null ? ` (${(s.solvedMs / 1000).toFixed(1)}s)` : ''}`
                          : s.bestRank !== null
                            ? `#${s.bestRank}`
                            : '—'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
