// Interface Visual v4: "Máquina de Prêmios T-Systems + Dados do Mentiroso (Liar's Bar)"
// - Máquina T-Systems: 3s rápido + 2s desacelerando + 2.5s pausa + 3 linhas diretas + Banner do Bar!
// - Dados 3D Reais de 6 faces (CubeDie3D) que giram em múltiplos eixos X/Y/Z!
// - Mesa limpa focada 100% no dado + chute, seta SVG proporcional, balões do topo sem corte e suporte p/ 12 jogadores!
// - Perspectiva Online Compartilhada: Mouse e WASD convertidos p/ coordenadas canônicas da mesa!
// - Revelação cinematográfica: 3s foco Acusador (animação engraçada) + Acusado -> Spotlight 1 por 1 virando cada dado 3D até terminar no Acusado!

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CLASSES, TIER_NAME, tierOf } from '../../../core/classes';
import { ClassIcon } from '../../../ui/battleFx';
import { imageFor } from '../../../ui/images';
import { play as playSound, setMuted, useMuted } from '../../../ui/sound';
import {
  ALL_CARETAS,
  ALL_SLOT_SYMBOLS,
  cardIntroDurationForRound,
  isValidLiarsBid,
  LIARS_TURN_MS,
  minNextLiarsBid,
  REVEAL_ACCUSE_FOCUS_MS,
  revealTimingsForPlayers,
  rouletteSpinTimingsForRound,
  ROULETTE_WIN_INDEX,
  SLOT_SYMBOL_META,
  SLOTS_BAR_BANNER_AT_MS,
  SLOTS_BAR_PHOTO_AT_MS,
  SLOTS_REEL_DECEL_START_MS,
  SLOTS_REEL_STOP_MS,
  TFT_DICE_PER_PLAYER,
  TFT_LIARS_WIN_GOLD,
  type CaretaId,
  type LiarsExpressionInput,
  type SlotStepSnapshot,
  type SlotSymbolId,
  type TftLiarsDraftPublicView,
  type TunedCardPrize,
} from '../economy/liarsDraft';
import { BarHead3D } from './BarHead3D';
import { CubeDie3D } from './CubeDie3D';
import { JudeuBarIntroOverlay, squadBarPhoto } from './JudeuBarIntroOverlay';
import { LiarsTutorialSlide } from './LiarsTutorialSlide';
import '../styles/liarsDraft.css';

export const TFT_ME = 'me';

export const TFT_BOT_ROSTER = [
  'Bot Pirolla',
  'Bot Fresh',
  'Bot Discord',
  'Bot Adilson',
  'Bot Germano',
  'Bot Caio',
  'Bot Fabio',
  'Bot Caique',
  'Bot Lucas',
  'Bot Juan',
  'Bot Joao',
];

export function buildTftEntrants(playerName = 'Você', botCount = 5) {
  const safeBots = Math.max(1, Math.min(TFT_BOT_ROSTER.length, botCount));
  return [
    { id: TFT_ME, nome: playerName.trim() || 'Você', bot: false },
    ...Array.from({ length: safeBots }, (_, i) => ({
      id: `bot-${i}`,
      nome: TFT_BOT_ROSTER[i],
      bot: true,
    })),
  ];
}

const SPARK_COLORS = ['#ff007f', '#fde047', '#38f2ff', '#4ade80', '#c084fc', '#fb923c'];
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  ang: `${i * 20}deg`,
  dist: `${125 + (i % 3) * 38}px`,
  col: SPARK_COLORS[i % SPARK_COLORS.length],
}));

const GLITTER_STARS = [
  { top: '-14px', left: '-16px', delay: '0s' },
  { top: '18px', right: '-22px', delay: '0.35s' },
  { bottom: '48px', left: '-22px', delay: '0.7s' },
  { bottom: '-14px', right: '-14px', delay: '1.05s' },
  { top: '45%', left: '-26px', delay: '0.5s' },
  { top: '55%', right: '-26px', delay: '0.9s' },
];

const BULBS = Array.from({ length: 16 }, (_, i) => i);
const REEL_STRIP_LEN = 112;
const REEL_TARGET_IDX = 106;
const REEL_ITEM_STEP_PX = 140;

function buildReelSymbols(finalSymbol: SlotSymbolId, reelIdx: number): SlotSymbolId[] {
  const list: SlotSymbolId[] = [];
  for (let i = 0; i < REEL_STRIP_LEN; i++) {
    if (i === REEL_TARGET_IDX) {
      list.push(finalSymbol);
    } else {
      list.push(ALL_SLOT_SYMBOLS[(i * 3 + reelIdx * 2) % ALL_SLOT_SYMBOLS.length]);
    }
  }
  return list;
}

interface Props {
  draft: TftLiarsDraftPublicView;
  now: number;
  myId: string;
  isHost: boolean;
  roomLabel: string;
  onPlaceBid: (quantity: number, face: 2 | 3 | 4 | 5 | 6) => void;
  onCallLiar: () => void;
  onOpenTutorial: () => void;
  onTutorialReady: () => void;
  onForceCloseTutorial?: () => void;
  onSkipCardIntro?: () => void;
  onSetExpression: (patch: LiarsExpressionInput) => void;
  onSkipDraft?: () => void;
  onCloseRoom?: () => void;
  onGoHome?: () => void;
}

export function TftLiarsDraftView({
  draft,
  now,
  myId,
  isHost,
  roomLabel,
  onPlaceBid,
  onCallLiar,
  onOpenTutorial,
  onTutorialReady,
  onForceCloseTutorial,
  onSkipCardIntro,
  onSetExpression,
  onSkipDraft,
  onCloseRoom,
  onGoHome,
}: Props) {
  const muted = useMuted();
  const round = draft.round;
  const me = draft.players.find((p) => p.id === myId) ?? null;
  const maxDice = Math.max(1, draft.players.length * TFT_DICE_PER_PLAYER);

  // Relógio suave sincronizado com o servidor
  const offsetRef = useRef(now - performance.now());
  useEffect(() => {
    offsetRef.current = now - performance.now();
  }, [now]);

  const [smoothNow, setSmoothNow] = useState(now);
  useEffect(() => {
    let raf = 0;
    let lastStateUpdate = 0;
    const loop = (ts: number) => {
      if (ts - lastStateUpdate >= 33) {
        lastStateUpdate = ts;
        setSmoothNow(ts + offsetRef.current);
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const elapsed = draft.tutorial.open ? 0 : Math.max(0, smoothNow - draft.stageStartedAt);

  // ========================================================================
  // 1. ROLETA HORIZONTAL DE 12s (4s RÁPIDA + 8s DESACELERANDO SUAVE)
  // ========================================================================
  const rouletteTrackRef = useRef<HTMLDivElement | null>(null);
  const reelTrackRefs = useRef<[HTMLDivElement | null, HTMLDivElement | null, HTMLDivElement | null]>([
    null,
    null,
    null,
  ]);
  const [rouletteFinished, setRouletteFinished] = useState(false);

  useEffect(() => {
    setRouletteFinished(false);
  }, [draft.roundIndex, draft.stage]);

  useEffect(() => {
    if (draft.stage !== 'roulette' || !round || draft.tutorial.open) return;
    let raf = 0;
    let lastTick = -1;
    let firedEnd = false;

    const rTimings = rouletteSpinTimingsForRound(draft.roundIndex);
    const FAST_MS = rTimings.fastMs;
    const TOTAL_SPIN_MS = rTimings.totalSpinMs;
    const DECEL_MS = TOTAL_SPIN_MS - FAST_MS;
    const CARD_STEP_PX = 152;

    const startPos = 1.5;
    const fastVelocityPerSec = draft.roundIndex <= 0 ? 13.5 : 17.5;
    const posAtFastEnd = startPos + fastVelocityPerSec * (FAST_MS / 1000);
    const subCardTease = (((round.baseChar.ovr * 37 + round.roundIndex * 19) % 52) - 26) / 100;
    const targetFloat = ROULETTE_WIN_INDEX + subCardTease;
    const remDist = Math.max(10, targetFloat - posAtFastEnd);
    const k = (fastVelocityPerSec * (DECEL_MS / 1000)) / remDist;

    const frame = (ts: number) => {
      const curNow = ts + offsetRef.current;
      const el = Math.max(0, curNow - draft.stageStartedAt);

      let posFloat: number;
      if (el <= FAST_MS) {
        posFloat = startPos + fastVelocityPerSec * (el / 1000);
      } else if (el >= TOTAL_SPIN_MS) {
        posFloat = targetFloat;
      } else {
        const u = (el - FAST_MS) / DECEL_MS;
        posFloat = posAtFastEnd + remDist * (1 - Math.pow(1 - u, k));
      }

      const x = -(posFloat * CARD_STEP_PX + 70);
      if (rouletteTrackRef.current) {
        rouletteTrackRef.current.style.transform = `translate3d(${x.toFixed(2)}px, -50%, 0)`;
      }

      const cardTick = Math.floor(posFloat + 0.5);
      if (cardTick !== lastTick && cardTick <= ROULETTE_WIN_INDEX + 1) {
        lastTick = cardTick;
        playSound('roleta-tick');
      }

      if (el >= TOTAL_SPIN_MS - 30 && !firedEnd) {
        firedEnd = true;
        setRouletteFinished(true);
        const tier = tierOf(round.baseChar.ovr);
        playSound(tier === 'lendario' ? 'carta-lendaria' : tier === 'raro' ? 'carta-rara' : 'carta');
      }

      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [draft.roundIndex, draft.stage, draft.stageStartedAt, draft.tutorial.open, round]);

  // ========================================================================
  // 2. MÁQUINA T-SYSTEMS: OS 3 GIRAM JUNTOS EM ESCADA DE VELOCIDADE (5.0s -> 7.4s -> 9.1s)!
  // ========================================================================
  const reelStrips = useMemo(() => {
    if (!round) return null;
    return [
      buildReelSymbols(round.reels[0], 0),
      buildReelSymbols(round.reels[1], 1),
      buildReelSymbols(round.reels[2], 2),
    ] as const;
  }, [round?.roundIndex, round?.reels]);

  useEffect(() => {
    if (draft.stage !== 'slots' || !round || draft.tutorial.open) return;
    let raf = 0;
    const lastReelTicks = [-1, -1, -1];
    let lastFastSoundMs = -999;

    const fastSpeedPerSec = 11;
    const k = 2.2; // Continuidade C¹ exata entre o giro rápido e cada desaceleração!

    // Pré-calcula startIdx e posAtDecel de cada roleta para cravar exatamente em REEL_TARGET_IDX (106):
    const reelGeom = ([0, 1, 2] as const).map((ri) => {
      const decelAt = SLOTS_REEL_DECEL_START_MS[ri];
      const stopAt = SLOTS_REEL_STOP_MS[ri];
      const fastSec = decelAt / 1000;
      const decelSec = (stopAt - decelAt) / 1000;
      const decelDist = (fastSpeedPerSec * decelSec) / k;
      const fastDist = fastSpeedPerSec * fastSec;
      const startIdx = REEL_TARGET_IDX - decelDist - fastDist;
      const posAtDecel = REEL_TARGET_IDX - decelDist;
      return { decelAt, stopAt, decelDist, startIdx, posAtDecel };
    });

    const frame = (ts: number) => {
      const curNow = ts + offsetRef.current;
      const el = Math.max(0, curNow - draft.stageStartedAt);

      for (let ri = 0; ri < 3; ri++) {
        const node = reelTrackRefs.current[ri];
        if (!node) continue;

        const g = reelGeom[ri];
        let idxFloat: number;

        if (el >= g.stopAt) {
          idxFloat = REEL_TARGET_IDX;
        } else if (el <= g.decelAt) {
          idxFloat = g.startIdx + fastSpeedPerSec * (el / 1000);
          if (el - lastFastSoundMs >= 135) {
            lastFastSoundMs = el;
            playSound('roleta-tick');
          }
        } else {
          const u = Math.min(1, (el - g.decelAt) / (g.stopAt - g.decelAt));
          idxFloat = g.posAtDecel + g.decelDist * (1 - Math.pow(1 - u, k));
          const slowTick = 200 + Math.floor(idxFloat + 0.5);
          if (slowTick !== lastReelTicks[ri]) {
            lastReelTicks[ri] = slowTick;
            playSound('roleta-tick');
          }
        }

        const y = 76 - (idxFloat * REEL_ITEM_STEP_PX + 63);
        node.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      }

      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [draft.stage, draft.stageStartedAt, draft.tutorial.open, round]);

  // ========================================================================
  // 3. ASSENTOS EM PRIMEIRA PESSOA (ATÉ 12 JOGADORES) & OLHAR COMPARTILHADO!
  // ========================================================================
  const barRoomRef = useRef<HTMLDivElement | null>(null);
  const myHeadElRef = useRef<HTMLDivElement | null>(null);

  const nPlayers = draft.players.length;
  const isCrowdedRoom = nPlayers >= 9;
  const myOrigIdx = useMemo(() => Math.max(0, draft.players.findIndex((p) => p.id === myId)), [draft.players, myId]);

  // Rotação da mesa que coloca VOCÊ sempre embaixo (6 horas = +π/2) na sua tela!
  const viewRot = useMemo(() => {
    if (nPlayers <= 0) return 0;
    const myCanonAngle = (myOrigIdx / nPlayers) * Math.PI * 2;
    return Math.PI / 2 - myCanonAngle;
  }, [myOrigIdx, nPlayers]);

  const seatedPlayers = useMemo(() => {
    const n = draft.players.length;
    if (n === 0) return [];
    const rx = n >= 10 ? 43.2 : n >= 7 ? 42.2 : 40.5;
    const ry = n >= 10 ? 36.2 : n >= 7 ? 35.6 : 34.8;
    const centerY = 51.2;

    return draft.players.map((_, rel) => {
      const origIdx = (myOrigIdx + rel) % n;
      const p = draft.players[origIdx];
      const angleRad = Math.PI / 2 + (rel / n) * Math.PI * 2;
      const leftPct = 50 + Math.cos(angleRad) * rx;
      const topPct = centerY + Math.sin(angleRad) * ry;
      const topSeatSide: 'true' | 'left' | undefined =
        topPct < 30 ? (leftPct > 72 ? 'left' : 'true') : undefined;
      return { p, origIdx, rel, leftPct, topPct, topSeatSide };
    });
  }, [draft.players, myOrigIdx]);

  const [localExp, setLocalExp] = useState<{ moveX: number; moveY: number; eyeX: number; eyeY: number }>({
    moveX: 0,
    moveY: 0,
    eyeX: 0,
    eyeY: 0,
  });

  const onSetExpRef = useRef(onSetExpression);
  onSetExpRef.current = onSetExpression;
  const viewRotRef = useRef(viewRot);
  viewRotRef.current = viewRot;

  const lastNetSendRef = useRef(0);
  const pendingPatchRef = useRef<LiarsExpressionInput | null>(null);
  const flushTimerRef = useRef<number | null>(null);

  const sendExpressionThrottled = (patch: LiarsExpressionInput, immediate = false) => {
    pendingPatchRef.current = { ...(pendingPatchRef.current ?? {}), ...patch };
    const nowMs = performance.now();
    if (immediate || nowMs - lastNetSendRef.current >= 90) {
      lastNetSendRef.current = nowMs;
      const toSend = pendingPatchRef.current;
      pendingPatchRef.current = null;
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      if (toSend) onSetExpRef.current(toSend);
    } else if (flushTimerRef.current === null) {
      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null;
        lastNetSendRef.current = performance.now();
        const toSend = pendingPatchRef.current;
        pendingPatchRef.current = null;
        if (toSend) onSetExpRef.current(toSend);
      }, 90);
    }
  };

  useEffect(() => {
    if (!me || (draft.stage !== 'bidding' && draft.stage !== 'reveal')) return;

    const held = { w: false, a: false, s: false, d: false };
    const clamp = (v: number, lim = 1) => Math.max(-lim, Math.min(lim, v));

    const updateWasd = () => {
      const mx = (held.d ? 1 : 0) - (held.a ? 1 : 0);
      const my = (held.s ? 1 : 0) - (held.w ? 1 : 0);
      setLocalExp((prev) => ({ ...prev, moveX: mx, moveY: my }));

      // Converte WASD da sua tela para o espaço canônico da mesa p/ seus amigos verem você inclinando na direção certa!
      const rot = -viewRotRef.current;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const canonX = mx * cosR - my * sinR;
      const canonY = mx * sinR + my * cosR;
      sendExpressionThrottled({ look: canonX, moveY: canonY }, true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
        if (!held[k]) {
          held[k] = true;
          updateWasd();
        }
      } else if (!e.repeat && k >= '1' && k <= '6') {
        const picked = ALL_CARETAS[Number(k) - 1];
        if (picked) sendExpressionThrottled({ careta: picked.id }, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
        if (held[k]) {
          held[k] = false;
          updateWasd();
        }
      }
    };

    const onBlur = () => {
      if (held.w || held.a || held.s || held.d) {
        held.w = held.a = held.s = held.d = false;
        updateWasd();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // 1. Pupilas locais seguem diretamente o ponteiro do mouse
      const headEl = myHeadElRef.current;
      let hx = window.innerWidth * 0.5;
      let hy = window.innerHeight * 0.78;
      if (headEl) {
        const hRect = headEl.getBoundingClientRect();
        hx = hRect.left + hRect.width * 0.5;
        hy = hRect.top + hRect.height * 0.5;
      }
      const dx = e.clientX - hx;
      const dy = e.clientY - hy;
      const dist = Math.hypot(dx, dy);
      const scale = dist > 1 ? Math.min(1, dist / 150) / dist : 0;
      const localEx = clamp(dx * scale);
      const localEy = clamp(dy * scale);
      setLocalExp((prev) => ({ ...prev, eyeX: localEx, eyeY: localEy }));

      // 2. Ponto alvo na mesa convertido p/ coordenadas canônicas p/ toda a sala ver pra quem você está olhando!
      const roomEl = barRoomRef.current;
      const rRect = roomEl
        ? roomEl.getBoundingClientRect()
        : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      const targetScreenX = clamp(((e.clientX - rRect.left) / Math.max(1, rRect.width) - 0.5) * 2);
      const targetScreenY = clamp(((e.clientY - rRect.top) / Math.max(1, rRect.height) - 0.5) * 2);

      const rot = -viewRotRef.current;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const canonTargetX = clamp(targetScreenX * cosR - targetScreenY * sinR);
      const canonTargetY = clamp(targetScreenX * sinR + targetScreenY * cosR);
      sendExpressionThrottled({ eyeX: canonTargetX, eyeY: canonTargetY });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [Boolean(me), draft.stage]);

  // ========================================================================
  // 4. CONTROLES DE APOSTA, SONS E REVELAÇÃO SEQUENCIAL 1 POR 1!
  // ========================================================================
  const [bidQty, setBidQty] = useState(1);
  const [bidFace, setBidFace] = useState<2 | 3 | 4 | 5 | 6>(2);

  useEffect(() => {
    if (draft.stage !== 'bidding' || !round) return;
    const next = minNextLiarsBid(round.currentBid, maxDice);
    if (next) {
      setBidQty(next.quantity);
      setBidFace(next.face);
    }
  }, [draft.stage, round?.roundIndex, round?.currentBid?.quantity, round?.currentBid?.face, maxDice]);

  const lockedCount =
    draft.stage === 'slots'
      ? elapsed >= SLOTS_REEL_STOP_MS[2]
        ? 3
        : elapsed >= SLOTS_REEL_STOP_MS[1]
          ? 2
          : elapsed >= SLOTS_REEL_STOP_MS[0]
            ? 1
            : 0
      : draft.stage === 'bidding' || draft.stage === 'reveal'
        ? 3
        : 0;

  const isSecondCardTurbo = draft.roundIndex >= 1;
  const showPreBarBanner = draft.stage === 'slots' && elapsed >= SLOTS_BAR_BANNER_AT_MS;
  const showPreBarPhoto =
    draft.stage === 'slots' && (isSecondCardTurbo ? showPreBarBanner : elapsed >= SLOTS_BAR_PHOTO_AT_MS);

  const [burstKey, setBurstKey] = useState(0);
  const prevStageRef = useRef('');
  const prevLockedRef = useRef(0);
  const prevBidLenRef = useRef(0);
  const firedBarBannerSfxRef = useRef(false);
  const firedBarPhotoSfxRef = useRef(false);

  useEffect(() => {
    const stageKey = `${draft.roundIndex}:${draft.stage}`;
    if (prevStageRef.current !== stageKey) {
      prevStageRef.current = stageKey;
      prevLockedRef.current = 0;
      firedBarBannerSfxRef.current = false;
      firedBarPhotoSfxRef.current = false;

      if (draft.stage === 'card_intro') {
        playSound('slot-stop-bom');
      } else if (draft.stage === 'dice_roll') {
        playSound('dados-copo');
        playSound('dados-copo', 0.45);
      } else if (draft.stage === 'slots') {
        playSound('alavanca');
      } else if (draft.stage === 'bidding') {
        prevBidLenRef.current = 0;
        playSound('apito');
      } else if (draft.stage === 'reveal' && round?.reveal) {
        playSound('mentiroso');
      }
    }
  }, [draft.stage, draft.roundIndex, round?.reveal]);

  useEffect(() => {
    if (showPreBarBanner && !firedBarBannerSfxRef.current) {
      firedBarBannerSfxRef.current = true;
      if (isSecondCardTurbo) {
        playSound('slot-stop-bom');
      } else {
        playSound('alavanca');
        playSound('roleta-tick', 0.35);
        playSound('slot-stop-bom', 0.65);
      }
    }
  }, [showPreBarBanner, isSecondCardTurbo]);

  useEffect(() => {
    if (!isSecondCardTurbo && showPreBarPhoto && !firedBarPhotoSfxRef.current) {
      firedBarPhotoSfxRef.current = true;
      playSound('slot-jackpot');
    }
  }, [showPreBarPhoto, isSecondCardTurbo]);

  useEffect(() => {
    if (draft.stage !== 'slots' || !round) return;
    if (lockedCount > prevLockedRef.current) {
      for (let idx = prevLockedRef.current; idx < lockedCount; idx++) {
        const step = round.steps[idx];
        const meta = SLOT_SYMBOL_META[step.symbol];
        if (meta.beneficial) {
          // Som de Combo Crescente! (1º hit = Dó, 2º hit = Sol mais alto, 3º hit = Oitava aguda + Jackpot!)
          const goodSoFar = round.steps
            .slice(0, idx + 1)
            .filter((s) => SLOT_SYMBOL_META[s.symbol].beneficial).length;
          if (goodSoFar >= 3) {
            playSound('slot-stop-bom-3');
            playSound('slot-jackpot', 0.22);
          } else if (goodSoFar === 2) {
            playSound('slot-stop-bom-2');
          } else {
            playSound('slot-stop-bom');
          }
          setBurstKey((k) => k + 1);
        } else if (step.symbol === 'tier_down') {
          playSound('slot-stop-ruim');
        } else {
          playSound('slot-stop-neutro');
        }
      }
      prevLockedRef.current = lockedCount;
    }
  }, [draft.stage, lockedCount, round]);

  useEffect(() => {
    if (draft.stage !== 'bidding' || !round) return;
    if (round.bidHistory.length > prevBidLenRef.current) {
      prevBidLenRef.current = round.bidHistory.length;
      playSound('lance');
    }
  }, [draft.stage, round?.bidHistory.length, round]);

  // Cronograma exato da revelação 1 por 1 (Acusador -> Demais -> Acusado por ÚLTIMO!)
  const revealTimings = useMemo(() => revealTimingsForPlayers(nPlayers), [nPlayers]);
  const revealOrder = round?.reveal?.revealOrder ?? [];
  const allDiceRevealedAtMs = REVEAL_ACCUSE_FOCUS_MS + revealOrder.length * revealTimings.perPlayerMs;

  const isAccuseFocus = draft.stage === 'reveal' && elapsed < REVEAL_ACCUSE_FOCUS_MS;
  const isSequentialReveal =
    draft.stage === 'reveal' && elapsed >= REVEAL_ACCUSE_FOCUS_MS && elapsed < allDiceRevealedAtMs;
  const isVerdictPhase = draft.stage === 'reveal' && elapsed >= allDiceRevealedAtMs;

  const activeRevealOrderIdx = isSequentialReveal
    ? Math.min(
        Math.max(0, revealOrder.length - 1),
        Math.floor((elapsed - REVEAL_ACCUSE_FOCUS_MS) / revealTimings.perPlayerMs),
      )
    : -1;
  const activeRevealPlayerId = activeRevealOrderIdx >= 0 ? revealOrder[activeRevealOrderIdx] : null;

  // Lista ordenada de todos os dados que vão virar 1 por 1 na mesa
  const orderedDieFlips = useMemo(() => {
    if (draft.stage !== 'reveal' || !round?.reveal || !round.allDice) return [];
    const targetFace = round.reveal.bid.face;
    const list: Array<{ playerId: string; dieIdx: number; face: number; flipAtMs: number; matches: boolean }> = [];
    round.reveal.revealOrder.forEach((pid, rIdx) => {
      const dice = round.allDice?.[pid] ?? [];
      const pStart = REVEAL_ACCUSE_FOCUS_MS + rIdx * revealTimings.perPlayerMs;
      dice.forEach((f, di) => {
        list.push({
          playerId: pid,
          dieIdx: di,
          face: f,
          flipAtMs: pStart + di * revealTimings.dieStepMs,
          matches: f === 1 || f === targetFace,
        });
      });
    });
    return list;
  }, [draft.stage, round?.reveal, round?.allDice, revealTimings]);

  const flippedDiceCount = useMemo(
    () => orderedDieFlips.filter((item) => elapsed >= item.flipAtMs).length,
    [orderedDieFlips, elapsed],
  );
  const liveFoundCount = useMemo(
    () => orderedDieFlips.filter((item) => elapsed >= item.flipAtMs && item.matches).length,
    [orderedDieFlips, elapsed],
  );

  const prevFlippedRef = useRef(0);
  const firedVerdictSfxRef = useRef(false);
  useEffect(() => {
    if (draft.stage !== 'reveal') {
      prevFlippedRef.current = 0;
      firedVerdictSfxRef.current = false;
      return;
    }
    if (flippedDiceCount > prevFlippedRef.current) {
      const newest = orderedDieFlips[flippedDiceCount - 1];
      prevFlippedRef.current = flippedDiceCount;
      if (newest) {
        playSound(newest.matches ? 'slot-stop-bom' : 'roleta-tick');
      }
    }
  }, [draft.stage, flippedDiceCount, orderedDieFlips]);

  useEffect(() => {
    if (draft.stage === 'reveal' && isVerdictPhase && !firedVerdictSfxRef.current && round?.reveal) {
      firedVerdictSfxRef.current = true;
      playSound(round.reveal.truthful ? 'compra' : 'vendido');
      if (round.reveal.winnerId === myId) {
        playSound('slot-jackpot', 0.28);
      }
    }
  }, [draft.stage, isVerdictPhase, round?.reveal, myId]);

  const verdictImpactShake = isVerdictPhase && elapsed < allDiceRevealedAtMs + 550;

  const livePrize: TunedCardPrize | null = useMemo(() => {
    if (!round) return null;
    if (draft.stage === 'roulette' || draft.stage === 'card_intro' || draft.stage === 'dice_roll') {
      return {
        baseChar: round.baseChar,
        char: round.baseChar,
        stars: 0,
        extraCopies: 0,
        tierShift: 0,
      };
    }
    if (draft.stage === 'slots') {
      if (lockedCount >= 3) return round.steps[2].after;
      if (lockedCount === 2) return round.steps[1].after;
      if (lockedCount === 1) return round.steps[0].after;
      return {
        baseChar: round.baseChar,
        char: round.baseChar,
        stars: 0,
        extraCopies: 0,
        tierShift: 0,
      };
    }
    return round.finalPrize;
  }, [round, draft.stage, lockedCount]);

  const activeStep: SlotStepSnapshot | null =
    draft.stage === 'slots' && round && lockedCount > 0 ? round.steps[lockedCount - 1] : null;

  const hasBeneficialGlow =
    (draft.stage === 'roulette' && rouletteFinished) ||
    draft.stage === 'card_intro' ||
    (draft.stage === 'slots' && Boolean(activeStep && SLOT_SYMBOL_META[activeStep.symbol].beneficial)) ||
    ((draft.stage === 'bidding' || draft.stage === 'reveal') &&
      Boolean(livePrize && (livePrize.stars > 0 || livePrize.extraCopies > 0 || livePrize.tierShift > 0)));

  const isMyTurn = draft.stage === 'bidding' && round?.turnPlayerId === myId;
  const turnPlayer = round?.turnPlayerId ? draft.players.find((p) => p.id === round.turnPlayerId) : null;
  const bidLeader = round?.currentBid ? draft.players.find((p) => p.id === round.currentBid!.playerId) : null;

  const stageRemMs = draft.stageDeadline ? Math.max(0, draft.stageDeadline - smoothNow) : 0;
  const turnRatio = Math.max(0, Math.min(1, stageRemMs / LIARS_TURN_MS));

  const canSubmitBid =
    isMyTurn && Boolean(round && isValidLiarsBid(round.currentBid, bidQty, bidFace, maxDice));
  const canCallLiar =
    isMyTurn && Boolean(round?.currentBid && round.currentBid.playerId !== myId);

  const nextJudgePlayer = useMemo(() => {
    if (!round?.turnPlayerId || draft.players.length < 2) return null;
    const curIdx = draft.players.findIndex((p) => p.id === round.turnPlayerId);
    if (curIdx < 0) return null;
    return draft.players[(curIdx + 1) % draft.players.length];
  }, [draft.players, round?.turnPlayerId]);

  const curSeat = seatedPlayers.find((s) => s.p.id === round?.turnPlayerId);
  const nextSeat = seatedPlayers.find((s) => s.p.id === nextJudgePlayer?.id);

  // Calcula linha da seta com folga ao redor das cabeças em coordenadas proporcionalmente quadradas (1000×600)
  const arrowCoords = useMemo(() => {
    if (!curSeat || !nextSeat) return null;
    const x1 = curSeat.leftPct * 10;
    const y1 = curSeat.topPct * 6;
    const x2 = nextSeat.leftPct * 10;
    const y2 = nextSeat.topPct * 6;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 10) return null;
    const pad = Math.min(58, len * 0.26);
    const ux = dx / len;
    const uy = dy / len;
    return {
      x1: x1 + ux * pad,
      y1: y1 + uy * pad,
      x2: x2 - ux * (pad + 6),
      y2: y2 - uy * (pad + 6),
    };
  }, [curSeat, nextSeat]);

  const showMyDiceInDock =
    draft.stage === 'slots' || draft.stage === 'bidding' || draft.stage === 'reveal';

  const myHelpfulCount = useMemo(() => {
    const dice = round?.meDice ?? [];
    return dice.filter((d) => d === 1 || d === bidFace).length;
  }, [round?.meDice, bidFace]);

  const myCareta: CaretaId = me?.careta ?? 'normal';

  return (
    <div className="tft-ld-viewport">
      <div className="tft-ld-slider" data-tutorial={draft.tutorial.open || undefined}>
        {/* ===================== LADO ESQUERDO: JOGO PRINCIPAL ===================== */}
        <div className="tft-ld-root" data-shake={verdictImpactShake || undefined}>
          <header className="tft-ld-topbar">
            <div className="tft-brand">
              <span className="tft-brand__logo">T-FIGHT</span>
              <span className="tft-brand__tag">{roomLabel}</span>
              <span className="tft-pill">
                🎰 Carta {Math.min(draft.totalRounds, draft.roundIndex + 1)}/{draft.totalRounds}
              </span>
            </div>

            <div className="tft-ld-round-steps">
              <span
                className="tft-ld-step-pill"
                data-active={draft.stage === 'roulette' || draft.stage === 'card_intro' || undefined}
              >
                1. Carta
              </span>
              <span className="tft-ld-step-pill" data-active={draft.stage === 'dice_roll' || undefined}>
                2. Dados
              </span>
              <span className="tft-ld-step-pill" data-active={draft.stage === 'slots' || undefined}>
                3. Máquina T-Systems
              </span>
              <span
                className="tft-ld-step-pill"
                data-active={draft.stage === 'bidding' || draft.stage === 'reveal' || undefined}
              >
                4. Liar&apos;s Judeu Bar
              </span>
            </div>

            <div className="tft-controls">
              {me && (
                <button type="button" className="tft-chip-btn" onClick={onOpenTutorial}>
                  ❓ Como joga?
                </button>
              )}
              {me && (
                <>
                  <span className="tft-gold-pill">❤️ {me.hp}</span>
                  <span className="tft-gold-pill">🪙 {me.gold}</span>
                </>
              )}
              {isHost && onSkipDraft && (
                <button type="button" className="tft-chip-btn" onClick={onSkipDraft}>
                  ⏭ Pular Abertura
                </button>
              )}
              {onCloseRoom && (
                <button type="button" className="tft-chip-btn tft-chip-btn--danger" onClick={onCloseRoom}>
                  ✕ Fechar sala
                </button>
              )}
              {onGoHome && (
                <button type="button" className="tft-chip-btn" onClick={onGoHome}>
                  🏠 Início
                </button>
              )}
              <button type="button" className="tft-chip-btn" onClick={() => setMuted(!muted)}>
                {muted ? '🔇' : '🔊'}
              </button>
            </div>
          </header>

          <main className="tft-ld-main-full">
            <div className="tft-ld-stage-box">
              {/* ================= ETAPA 1: ROLETA HORIZONTAL DE 12 SEGUNDOS ================= */}
              {draft.stage === 'roulette' && round && (
                <div className="tft-ld-roulette-wrap">
                  <div className="tft-ld-headline">
                    <h2>
                      {rouletteFinished
                        ? `🎯 PAROU EM: ${round.baseChar.nome}!`
                        : `🎰 GIRANDO A ROLETA DA CARTA #${draft.roundIndex + 1}…`}
                    </h2>
                    <p>
                      {rouletteFinished
                        ? 'Olha quem veio pro jogo!'
                        : 'Sorteando entre todos os 105+ personagens do universo T-Fight!'}
                    </p>
                  </div>

                  <div className="tft-ld-vfx-anchor" style={{ width: '100%' }}>
                    {rouletteFinished && (
                      <>
                        <div className="tft-ld-rainbow-rays" />
                        <div className="tft-ld-rainbow-rays tft-ld-rainbow-rays--inner" />
                        <div className="tft-ld-shock-ring" />
                      </>
                    )}

                    <div className="tft-ld-roulette-viewport">
                      <div className="tft-ld-roulette-fade-l" />
                      <div className="tft-ld-roulette-fade-r" />
                      <div className="tft-ld-needle" />

                      <div ref={rouletteTrackRef} className="tft-ld-roulette-track">
                        {round.rouletteStrip.map((c, idx) => {
                          const t = tierOf(c.ovr);
                          const isWin = rouletteFinished && idx === ROULETTE_WIN_INDEX;
                          return (
                            <div
                              key={`${c.id}-${idx}`}
                              className="tft-ld-rcard"
                              data-tier={t}
                              data-winner={isWin || undefined}
                            >
                              <img src={imageFor(c.id)} alt={c.nome} />
                              <span className="tft-ld-rcard__ovr">{c.ovr}</span>
                              <div className="tft-ld-rcard__foot">
                                <span className="tft-ld-rcard__name">{c.nome}</span>
                                <span className="tft-ld-rcard__tier">
                                  {TIER_NAME[t]} · {CLASSES[c.classe].nome}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= ETAPA 2: "CARTA SORTEADA!" (10s + BRILHOS ESPECIAIS!) ================= */}
              {draft.stage === 'card_intro' && round && (
                <div className="tft-ld-intro-showcase">
                  <div className="tft-ld-headline">
                    <h2>CARTA SORTEADA!</h2>
                  </div>

                  <div className="tft-ld-vfx-anchor">
                    <div className="tft-ld-rainbow-rays" />
                    <div className="tft-ld-rainbow-rays tft-ld-rainbow-rays--inner" />
                    <div className="tft-ld-shock-ring" />

                    <div className="tft-ld-big-card-wrap">
                      {GLITTER_STARS.map((st, si) => (
                        <span
                          key={si}
                          className="tft-ld-glitter-star"
                          aria-hidden="true"
                          style={{
                            top: st.top,
                            bottom: st.bottom,
                            left: st.left,
                            right: st.right,
                            animationDelay: st.delay,
                          }}
                        >
                          ✦
                        </span>
                      ))}

                      <div className="tft-ld-big-card" data-tier={tierOf(round.baseChar.ovr)}>
                        <div className="tft-ld-foil-sheen" aria-hidden="true" />
                        <div className="tft-ld-big-card__photo">
                          <img src={imageFor(round.baseChar.id)} alt={round.baseChar.nome} />
                          <span className="tft-ld-big-card__ovr">{round.baseChar.ovr}</span>
                        </div>
                        <div className="tft-ld-big-card__body">
                          <div className="tft-ld-big-card__name">{round.baseChar.nome}</div>
                          <div className="tft-ld-big-card__sub">
                            <ClassIcon classe={round.baseChar.classe} />
                            <span>
                              {CLASSES[round.baseChar.classe].nome} · {TIER_NAME[tierOf(round.baseChar.ovr)]}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="tft-ld-next-msg">
                    🎲 VAMOS SORTEAR AGORA OS DADOS… (
                    {Math.max(1, Math.ceil((cardIntroDurationForRound(draft.roundIndex) - elapsed) / 1000))}s)
                  </div>

                  <div className="tft-ld-intro-actions">
                    {me && (
                      <button type="button" className="tft-ld-ask-tutorial-btn" onClick={onOpenTutorial}>
                        ❓ Quer saber como funciona o jogo?
                      </button>
                    )}
                    {isHost && onSkipCardIntro && (
                      <button type="button" className="tft-ld-skip-intro-btn" onClick={onSkipCardIntro}>
                        ⏭ Pular espera · Sortear dados
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* ================= ETAPA 3: SORTEIO FLUIDO DOS 5 DADOS 3D ================= */}
              {draft.stage === 'dice_roll' && round && (
                <div className="tft-ld-diceroll-stage">
                  <div className="tft-ld-headline">
                    <h2>🎲 SORTEANDO OS 5 DADOS 3D DE CADA COPO!</h2>
                    <p>O dado dourado com ★ vale como CORINGA para qualquer número!</p>
                  </div>

                  <div className="tft-ld-shaker-cup" aria-hidden="true">
                    🥤
                  </div>

                  <div className="tft-ld-rolled-dice-tray">
                    {round.meDice.length > 0 ? (
                      round.meDice.map((d, idx) => {
                        const landMs = 450 + idx * 380;
                        return (
                          <div
                            key={idx}
                            className="tft-ld-tumble-slot"
                            style={{ animationDelay: `${0.15 + idx * 0.25}s` }}
                          >
                            <CubeDie3D
                              face={d}
                              size="lg"
                              spinning={elapsed < landMs}
                              spinVariant={idx}
                              showCaption
                            />
                          </div>
                        );
                      })
                    ) : (
                      <span className="tft-ld-wait-turn">👀 Todos os jogadores estão recebendo 5 dados 3D secretos…</span>
                    )}
                  </div>
                </div>
              )}

              {/* ================= ETAPA 4: MÁQUINA T-SYSTEMS + 3 LINHAS DIRETAS + BANNER DO BAR! ================= */}
              {draft.stage === 'slots' && round && livePrize && reelStrips && (
                <>
                  <div className="tft-ld-slots-arena">
                    <div className="tft-ld-slots-row">
                      <div className="tft-ld-vfx-anchor">
                        {hasBeneficialGlow && (
                          <>
                            <div className="tft-ld-rainbow-rays" />
                            <div className="tft-ld-rainbow-rays tft-ld-rainbow-rays--inner" />
                          </>
                        )}
                        {burstKey > 0 && (
                          <div key={`burst-${burstKey}`} className="tft-ld-confetti-burst">
                            <div className="tft-ld-shock-ring" />
                            {SPARKS.map((sp) => (
                              <span
                                key={sp.id}
                                className="tft-ld-spark"
                                style={
                                  {
                                    '--ang': sp.ang,
                                    '--dist': sp.dist,
                                    '--col': sp.col,
                                  } as CSSProperties
                                }
                              />
                            ))}
                          </div>
                        )}
                        <LivePrizeCard prize={livePrize} />
                      </div>

                      <div className="tft-ld-tsystems-machine">
                        <div className="tft-ld-marquee">
                          <div className="tft-ld-marquee__bulbs" aria-hidden="true">
                            {BULBS.map((b) => (
                              <span key={b} className="tft-ld-bulb" />
                            ))}
                          </div>
                          <span className="tft-ld-marquee__sub">MÁQUINA DE PRÊMIOS</span>
                          <span className="tft-ld-marquee__brand">
                            T <span className="tft-ld-marquee__digits">· ·</span> Systems{' '}
                            <span className="tft-ld-marquee__digits">·</span>
                          </span>
                        </div>

                        <div className="tft-ld-cabinet">
                          <div className="tft-ld-reels-frame">
                            {([0, 1, 2] as const).map((ri) => {
                              const isLocked = lockedCount > ri;
                              const finalMeta = SLOT_SYMBOL_META[round.reels[ri]];
                              return (
                                <div
                                  key={ri}
                                  className="tft-ld-reel-window"
                                  data-locked={isLocked || undefined}
                                  data-tone={isLocked ? finalMeta.tone : undefined}
                                >
                                  <div
                                    ref={(node) => {
                                      reelTrackRefs.current[ri] = node;
                                    }}
                                    className="tft-ld-reel-track"
                                  >
                                    {reelStrips[ri].map((symId, si) => {
                                      const m = SLOT_SYMBOL_META[symId];
                                      return (
                                        <div key={si} className="tft-ld-reel-emblem" data-tone={m.tone}>
                                          <div className="tft-ld-reel-emblem__circle">{m.icon}</div>
                                          <span className="tft-ld-reel-emblem__label">{m.shortLabel}</span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="tft-ld-lever" aria-hidden="true">
                          <div className="tft-ld-lever__mount" />
                          <div className="tft-ld-lever__shaft" />
                          <div className="tft-ld-lever__ball" />
                        </div>
                      </div>
                    </div>

                    {/* 3 DIVISÓRIAS LIMPAS E DIRETAS (z-index acima dos confetes + combo badge!) */}
                    {(() => {
                      const lockedGoodCount = round.steps
                        .slice(0, lockedCount)
                        .filter((s) => SLOT_SYMBOL_META[s.symbol].beneficial).length;
                      return (
                        <div className="tft-ld-slot-rows-wrap">
                          {lockedGoodCount >= 2 && (
                            <div
                              className="tft-ld-combo-badge"
                              data-jackpot={lockedGoodCount >= 3 || undefined}
                            >
                              {lockedGoodCount >= 3
                                ? '🔥 JACKPOT T-SYSTEMS · 3 BUFFADAS SEGUIDAS!'
                                : '⚡ COMBO T-SYSTEMS · 2× BUFF!'}
                            </div>
                          )}

                          <div className="tft-ld-slot-rows">
                            {([0, 1, 2] as const).map((ri) => {
                              const isLocked = lockedCount > ri;
                              const step = round.steps[ri];
                              const meta = SLOT_SYMBOL_META[step.symbol];

                              return (
                                <div
                                  key={ri}
                                  className="tft-ld-slot-row"
                                  data-state={isLocked ? 'locked' : 'spinning'}
                                  data-tone={isLocked ? meta.tone : undefined}
                                >
                                  <span className="tft-ld-slot-row__num">{ri + 1}ª</span>
                                  <span className="tft-ld-slot-row__icon">{isLocked ? meta.icon : '🎰'}</span>
                                  <span>{isLocked ? step.note : 'Girando roleta…'}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* TRANSIÇÃO CINEMATOGRÁFICA EM 2 ATOS (OU CORTE TURBO NA CARTA 2/2!) */}
                  {showPreBarBanner && (
                    <JudeuBarIntroOverlay
                      photoRevealed={showPreBarPhoto}
                      quickCut={isSecondCardTurbo}
                      roundIndex={draft.roundIndex}
                      prize={livePrize}
                    />
                  )}
                </>
              )}

              {/* ================= ETAPA 5 & 6: MESA DO LIAR'S JUDEU BAR + DADOS 3D + SPOTLIGHT 1 A 1 ================= */}
              {(draft.stage === 'bidding' || draft.stage === 'reveal') && round && livePrize && (
                <div
                  ref={barRoomRef}
                  className="tft-ld-bar-room"
                  data-crowded={isCrowdedRoom || undefined}
                  data-darkroom={(isAccuseFocus || isSequentialReveal) || undefined}
                >
                  <div
                    className="tft-ld-bar-room__ambient"
                    style={{ backgroundImage: `url(${squadBarPhoto})` }}
                    aria-hidden="true"
                  />
                  {/* Seta proporcional nítida em viewBox 1000×600 com marker userSpaceOnUse! */}
                  <svg
                    className="tft-ld-turn-orbit-svg"
                    viewBox="0 0 1000 600"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="tft-ld-arrow"
                        markerUnits="userSpaceOnUse"
                        markerWidth="15"
                        markerHeight="14"
                        refX="12"
                        refY="7"
                        orient="auto"
                      >
                        <path d="M0,1 L14,7 L0,13 L3.2,7 Z" fill="#fb923c" />
                      </marker>
                    </defs>
                    <ellipse cx="500" cy="307" rx="415" ry="212" className="tft-ld-orbit-ring" />
                    {draft.stage === 'bidding' && arrowCoords && (
                      <line
                        x1={arrowCoords.x1}
                        y1={arrowCoords.y1}
                        x2={arrowCoords.x2}
                        y2={arrowCoords.y2}
                        className="tft-ld-next-arrow-line"
                        markerEnd="url(#tft-ld-arrow)"
                      />
                    )}
                  </svg>

                  {seatedPlayers.map(({ p, origIdx, leftPct, topPct, topSeatSide }) => {
                    const isTurn = draft.stage === 'bidding' && round.turnPlayerId === p.id;
                    const isLocalMe = p.id === myId;
                    const rev = round.reveal;
                    const isChallenger = draft.stage === 'reveal' && rev?.challengerId === p.id;
                    const isAccused = draft.stage === 'reveal' && rev?.bid.playerId === p.id;
                    const isWinner = isVerdictPhase && rev?.winnerId === p.id;
                    const isLoser = isVerdictPhase && rev?.loserId === p.id;

                    // Spotlight & escurecimento dos demais
                    let spotlightRole: 'accuser' | 'accused' | 'revealing' | undefined;
                    let dimmedMode: 'true' | 'revealed' | undefined;

                    if (isAccuseFocus) {
                      if (isChallenger) spotlightRole = 'accuser';
                      else if (isAccused) spotlightRole = 'accused';
                      else dimmedMode = 'true';
                    } else if (isSequentialReveal) {
                      if (activeRevealPlayerId === p.id) {
                        spotlightRole = 'revealing';
                      } else {
                        const myRevIdx = revealOrder.indexOf(p.id);
                        dimmedMode = myRevIdx >= 0 && myRevIdx < activeRevealOrderIdx ? 'revealed' : 'true';
                      }
                    }

                    // Conversão de perspectiva canônica da mesa -> tela do espectador atual!
                    let renderMoveX = p.look;
                    let renderMoveY = p.moveY;
                    let renderEyeX = p.eyeX;
                    let renderEyeY = p.eyeY;

                    if (isLocalMe) {
                      renderMoveX = localExp.moveX;
                      renderMoveY = localExp.moveY;
                      renderEyeX = localExp.eyeX;
                      renderEyeY = localExp.eyeY;
                    } else if (!p.bot) {
                      const cosV = Math.cos(viewRot);
                      const sinV = Math.sin(viewRot);
                      renderMoveX = p.look * cosV - p.moveY * sinV;
                      renderMoveY = p.look * sinV + p.moveY * cosV;

                      if (Math.hypot(p.eyeX, p.eyeY) < 0.02) {
                        renderEyeX = 0;
                        renderEyeY = 0;
                      } else {
                        const targetSx = p.eyeX * cosV - p.eyeY * sinV;
                        const targetSy = p.eyeX * sinV + p.eyeY * cosV;
                        const seatSx = (leftPct - 50) / 50;
                        const seatSy = (topPct - 50) / 50;
                        const edx = targetSx - seatSx;
                        const edy = targetSy - seatSy;
                        const edist = Math.hypot(edx, edy);
                        const escale = edist > 0.01 ? Math.min(1, edist / 0.42) / edist : 0;
                        renderEyeX = edx * escale;
                        renderEyeY = edy * escale;
                      }
                    }

                    // Durante o grito de MENTIROSO!!, o acusador faz a careta hilária 'accuse' olhando direto pro acusado!
                    let displayCareta: CaretaId = p.careta;
                    if (isAccuseFocus && isChallenger) {
                      displayCareta = 'accuse';
                      const accusedSeat = seatedPlayers.find((s) => s.p.id === rev?.bid.playerId);
                      if (accusedSeat) {
                        const adx = accusedSeat.leftPct - leftPct;
                        const ady = accusedSeat.topPct - topPct;
                        const adist = Math.max(1, Math.hypot(adx, ady));
                        renderEyeX = adx / adist;
                        renderEyeY = ady / adist;
                      }
                    } else if (isAccuseFocus && isAccused) {
                      displayCareta = 'sweat';
                    } else if (isWinner) {
                      displayCareta = 'laugh';
                    } else if (isLoser) {
                      displayCareta = 'sweat';
                    }

                    const revealedDice = draft.stage === 'reveal' ? round.allDice?.[p.id] : null;
                    const targetFace = rev?.bid.face;
                    const playerRevOrderIdx = rev ? rev.revealOrder.indexOf(p.id) : -1;
                    const playerFlipStartMs =
                      playerRevOrderIdx >= 0
                        ? REVEAL_ACCUSE_FOCUS_MS + playerRevOrderIdx * revealTimings.perPlayerMs
                        : REVEAL_ACCUSE_FOCUS_MS;

                    return (
                      <div
                        key={p.id}
                        className="tft-ld-seat"
                        style={{ left: `${leftPct.toFixed(1)}%`, top: `${topPct.toFixed(1)}%` }}
                        data-me={isLocalMe || undefined}
                        data-turn={isTurn || undefined}
                        data-winner={isWinner || undefined}
                        data-loser={isLoser || undefined}
                        data-top-seat={topSeatSide}
                        data-spotlight={spotlightRole}
                        data-dimmed={dimmedMode}
                      >
                        {spotlightRole && <div className="tft-ld-seat__beam" aria-hidden="true" />}

                        {draft.stage === 'bidding' && isTurn && p.bot && (
                          <div className="tft-ld-seat__bubble tft-ld-seat__bubble--thinking">
                            🤔 pensando…
                          </div>
                        )}
                        {draft.stage === 'bidding' && p.lastBid && !isTurn && (
                          <div className="tft-ld-seat__bubble">
                            <span>{p.lastBid.quantity} ×</span>
                            <CubeDie3D face={p.lastBid.face} size="xs" />
                          </div>
                        )}
                        {draft.stage === 'reveal' && isChallenger && (isAccuseFocus || spotlightRole === 'revealing') && (
                          <div className="tft-ld-seat__bubble tft-ld-seat__bubble--accuse">
                            🚨 MENTIROSO!!
                          </div>
                        )}

                        <BarHead3D
                          headRef={isLocalMe ? myHeadElRef : undefined}
                          playerId={p.id}
                          nome={p.nome}
                          seatIndex={origIdx}
                          moveX={renderMoveX}
                          moveY={renderMoveY}
                          eyeX={renderEyeX}
                          eyeY={renderEyeY}
                          careta={displayCareta}
                          isTurn={isTurn}
                          isMe={isLocalMe}
                          compact={isCrowdedRoom}
                        />

                        <div className="tft-ld-seat__plate">
                          <span>{p.nome}</span>
                          <span style={{ color: p.hp < 100 ? '#fb7185' : '#4ade80' }}>❤️{p.hp}</span>
                          <span style={{ color: '#fde047' }}>🪙{p.gold}</span>
                        </div>

                        {revealedDice && (
                          <div className="tft-ld-mini-dice">
                            {revealedDice.map((d, di) => {
                              const flipAt = playerFlipStartMs + di * revealTimings.dieStepMs;
                              const isDieRevealed = elapsed >= flipAt;
                              const hi = isDieRevealed
                                ? d === 1
                                  ? 'joker'
                                  : d === targetFace
                                    ? 'match'
                                    : undefined
                                : undefined;
                              return (
                                <CubeDie3D
                                  key={di}
                                  face={d}
                                  size="xs"
                                  revealed={isDieRevealed}
                                  spinVariant={di}
                                  highlight={hi}
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Centro da Mesa Oval (SUPER LIMPO: só a Carta + Chute e Dado 3D!) */}
                  <div className="tft-ld-oval-felt">
                    <LivePrizeCard prize={livePrize} showGoldPot compact />

                    <div className="tft-ld-felt-hud">
                      {draft.stage === 'bidding' && (
                        <div className="tft-ld-felt-bid">
                          <div className="tft-ld-felt-bid__label">
                            {round.currentBid
                              ? `CHUTE DE ${bidLeader?.nome?.toUpperCase() ?? 'JOGADOR'}`
                              : 'MESA ABERTA'}
                          </div>

                          {round.currentBid ? (
                            <div className="tft-ld-felt-bid__hero">
                              <span className="tft-ld-felt-bid__qty">{round.currentBid.quantity} ×</span>
                              <CubeDie3D face={round.currentBid.face} size="lg" />
                            </div>
                          ) : (
                            <div className="tft-ld-felt-bid__empty">
                              {turnPlayer?.nome ?? 'Jogador'} vai abrir o primeiro chute…
                            </div>
                          )}

                          <div className="tft-ld-felt-bid__turn" data-me={isMyTurn || undefined}>
                            {isMyTurn
                              ? `👉 SUA VEZ (${Math.ceil(stageRemMs / 1000)}s)`
                              : `Vez de ${turnPlayer?.nome ?? '…'} (${Math.ceil(stageRemMs / 1000)}s)`}
                          </div>

                          <div className="tft-ld-turn-bar">
                            <div
                              className="tft-ld-turn-bar__fill"
                              style={{ width: `${(turnRatio * 100).toFixed(1)}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {draft.stage === 'reveal' && round.reveal && (
                        <CleanRevealBox
                          draft={draft}
                          reveal={round.reveal}
                          isAccuseFocus={isAccuseFocus}
                          isVerdictPhase={isVerdictPhase}
                          activeRevealPlayerId={activeRevealPlayerId}
                          liveFoundCount={liveFoundCount}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ================= DOCK INFERIOR UNIFICADO (SEUS DADOS 3D + APOSTA JUNTOS!) ================= */}
            <div className="tft-ld-dock">
              <div className="tft-ld-unified-play">
                {showMyDiceInDock && round && round.meDice.length > 0 ? (
                  <div className="tft-ld-mycup-box">
                    <div className="tft-ld-mycup__title">
                      <strong>🥤 Seus Dados</strong>
                      {draft.stage === 'bidding' ? (
                        <span>Você tem {myHelpfulCount} que contam!</span>
                      ) : (
                        <span style={{ color: '#fde047' }}>★ = Coringa</span>
                      )}
                    </div>
                    <div className="tft-ld-dice-row">
                      {round.meDice.map((d, idx) => {
                        const helpsSelected = draft.stage === 'bidding' && (d === 1 || d === bidFace);
                        return (
                          <CubeDie3D
                            key={idx}
                            face={d}
                            size="md"
                            highlight={helpsSelected ? 'helpful' : undefined}
                            showCaption
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="tft-ld-mycup-box">
                    <div className="tft-ld-mycup__title">
                      <strong>🎰 Máquina T-Systems</strong>
                      <span style={{ color: '#94a3b8' }}>Os dados 3D serão sorteados em seguida</span>
                    </div>
                  </div>
                )}

                {draft.stage === 'bidding' && round && me && (
                  isMyTurn ? (
                    <div className="tft-ld-liarsbar-bidpanel">
                      <div className="tft-ld-bid-preview" title="Escolha quantos dados desse valor existem na mesa inteira">
                        <button
                          type="button"
                          className="tft-ld-step-btn"
                          disabled={bidQty <= (round.currentBid?.quantity ?? 1)}
                          onClick={() => setBidQty((q) => Math.max(1, q - 1))}
                        >
                          −
                        </button>
                        <div className="tft-ld-bid-formula">
                          <span>{bidQty} ×</span>
                          <CubeDie3D face={bidFace} size="sm" />
                        </div>
                        <button
                          type="button"
                          className="tft-ld-step-btn"
                          disabled={bidQty >= maxDice}
                          onClick={() => setBidQty((q) => Math.min(maxDice, q + 1))}
                        >
                          +
                        </button>
                      </div>

                      <div className="tft-ld-pip-faces" title="Escolha qual dado chutar (o dado ★ Coringa soma junto!)">
                        {([2, 3, 4, 5, 6] as const).map((f) => {
                          const validAtCurrentQty = isValidLiarsBid(round.currentBid, bidQty, f, maxDice);
                          return (
                            <button
                              key={f}
                              type="button"
                              className="tft-ld-pip-face-btn"
                              data-active={bidFace === f || undefined}
                              onClick={() => {
                                setBidFace(f);
                                if (!validAtCurrentQty && round.currentBid && bidQty <= round.currentBid.quantity) {
                                  setBidQty(Math.min(maxDice, round.currentBid.quantity + 1));
                                }
                              }}
                            >
                              <CubeDie3D face={f} size="sm" />
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        className="tft-ld-bid-submit"
                        disabled={!canSubmitBid}
                        onClick={() => onPlaceBid(bidQty, bidFace)}
                      >
                        🎲 Apostar
                      </button>

                      <button
                        type="button"
                        className="tft-ld-liar-btn"
                        disabled={!canCallLiar}
                        title={bidLeader ? `Duvidar do chute de ${bidLeader.nome}!` : 'Aguardando primeiro chute'}
                        onClick={onCallLiar}
                      >
                        🚨 MENTIROSO!
                      </button>
                    </div>
                  ) : (
                    <div className="tft-ld-wait-turn">
                      ⏳ Aguardando <strong>{turnPlayer?.nome ?? 'oponente'}</strong> jogar…
                    </div>
                  )
                )}
              </div>

              {me && (draft.stage === 'bidding' || draft.stage === 'reveal') ? (
                <div className="tft-ld-emote-bar" title="Mova o mouse p/ mexer os olhos, W A S D p/ mexer a cara e 1..6 p/ caretas!">
                  <span className="tft-ld-wasd-hint">
                    WASD cara
                    <br />
                    Mouse olho
                  </span>
                  {ALL_CARETAS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="tft-ld-careta-btn"
                      data-active={myCareta === c.id || undefined}
                      title={`${c.label} (Tecla ${c.key})`}
                      onClick={() => sendExpressionThrottled({ careta: c.id }, true)}
                    >
                      <span>{c.emoji}</span>
                      <small>{c.key}</small>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="tft-ld-wait-turn">
                  {draft.stage === 'roulette'
                    ? '🎰 Girando a roleta (12s de suspense)…'
                    : draft.stage === 'card_intro'
                      ? '✨ Carta sorteada! Clique em "Quer saber como funciona?" se precisar!'
                      : draft.stage === 'dice_roll'
                        ? '🎲 Rolando seus 5 dados 3D…'
                        : draft.stage === 'slots'
                          ? '⚡ Máquina T-Systems sorteando as 3 roletas…'
                          : '👀 Assistindo à mesa'}
                </div>
              )}
            </div>
          </main>
        </div>

        {/* ===================== LADO DIREITO: SLIDE DO MINI-TUTORIAL ===================== */}
        <LiarsTutorialSlide
          openedByName={draft.tutorial.openedByName}
          players={draft.players}
          readyIds={draft.tutorial.readyIds}
          myId={myId}
          isHost={isHost}
          onMarkReady={onTutorialReady}
          onForceContinue={onForceCloseTutorial}
        />
      </div>
    </div>
  );
}

function LivePrizeCard({
  prize,
  showGoldPot,
  compact,
}: {
  prize: TunedCardPrize;
  showGoldPot?: boolean;
  compact?: boolean;
}) {
  const tier = tierOf(prize.char.ovr);
  return (
    <div className={`tft-ld-prize-card ${compact ? 'tft-ld-prize-card--compact' : ''}`} data-tier={tier}>
      {prize.stars > 0 && (
        <div className="tft-ld-prize-card__stars">
          {'★'.repeat(prize.stars)} {prize.stars === 2 ? '2 ESTRELAS!' : '1 ESTRELA!'}
        </div>
      )}
      <div className="tft-ld-prize-card__photo">
        <img src={imageFor(prize.char.id)} alt={prize.char.nome} />
        <span className="tft-ld-prize-card__ovr">{prize.char.ovr}</span>
      </div>
      <div className="tft-ld-prize-card__body">
        <div className="tft-ld-prize-card__name" title={prize.char.nome}>
          {prize.char.nome}
        </div>
        <div className="tft-ld-prize-card__meta">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <ClassIcon classe={prize.char.classe} />
            {CLASSES[prize.char.classe].nome}
          </span>
          <span
            style={{
              color:
                tier === 'lendario'
                  ? '#fde047'
                  : tier === 'raro'
                    ? '#fb923c'
                    : tier === 'comum'
                      ? '#4ade80'
                      : '#94a3b8',
            }}
          >
            {TIER_NAME[tier]}
          </span>
        </div>

        <div className="tft-ld-prize-card__perks">
          {showGoldPot && <span className="tft-ld-perk-tag tft-ld-perk-tag--gold">+🪙 {TFT_LIARS_WIN_GOLD}g</span>}
          {prize.extraCopies > 0 && (
            <span className="tft-ld-perk-tag">
              👥 +{prize.extraCopies} {prize.extraCopies === 1 ? 'cópia' : 'cópias'}
            </span>
          )}
          {prize.tierShift > 0 && (
            <span className="tft-ld-perk-tag tft-ld-perk-tag--up">
              ⬆️ {prize.baseChar.ovr}→{prize.char.ovr}
            </span>
          )}
          {prize.tierShift < 0 && (
            <span className="tft-ld-perk-tag tft-ld-perk-tag--down">
              ⬇️ {prize.baseChar.ovr}→{prize.char.ovr}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function CleanRevealBox({
  draft,
  reveal,
  isAccuseFocus,
  isVerdictPhase,
  activeRevealPlayerId,
  liveFoundCount,
}: {
  draft: TftLiarsDraftPublicView;
  reveal: NonNullable<NonNullable<TftLiarsDraftPublicView['round']>['reveal']>;
  isAccuseFocus: boolean;
  isVerdictPhase: boolean;
  activeRevealPlayerId: string | null;
  liveFoundCount: number;
}) {
  const byId = new Map(draft.players.map((p) => [p.id, p.nome]));
  const challengerName = byId.get(reveal.challengerId) ?? 'Jogador';
  const bidderName = byId.get(reveal.bid.playerId) ?? 'Jogador';
  const winnerName = byId.get(reveal.winnerId) ?? 'Vencedor';
  const loserName = byId.get(reveal.loserId) ?? 'Perdedor';
  const revealingName = activeRevealPlayerId ? byId.get(activeRevealPlayerId) ?? 'Jogador' : null;

  return (
    <div className="tft-ld-reveal-box">
      <div className="tft-ld-reveal-shout">
        🚨 {challengerName} DUVIDOU DE {bidderName}!
      </div>

      <div className="tft-ld-reveal-tally">
        <span style={{ color: '#cbd5e1' }}>Chute:</span>
        <strong style={{ fontSize: 20, color: '#ffffff' }}>{reveal.bid.quantity} ×</strong>
        <CubeDie3D face={reveal.bid.face} size="sm" />
        <span style={{ color: '#64748b' }}>|</span>
        <span style={{ color: '#cbd5e1' }}>Na mesa:</span>
        <strong
          style={{
            fontSize: 22,
            color: liveFoundCount >= reveal.bid.quantity ? '#4ade80' : '#fde047',
          }}
        >
          {isVerdictPhase ? reveal.totalMatching : liveFoundCount}
        </strong>
      </div>

      {isAccuseFocus && (
        <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fde047' }}>
          🔦 Revelando os dados 1 por 1…
        </div>
      )}

      {!isAccuseFocus && !isVerdictPhase && revealingName && (
        <div style={{ fontSize: 13, fontWeight: 900, color: '#a5f3fc' }}>
          🔦 Virando os dados de <strong style={{ color: '#fde047' }}>{revealingName}</strong>…
        </div>
      )}

      {isVerdictPhase && (
        <>
          <div
            className="tft-ld-reveal-verdict"
            style={{ color: reveal.truthful ? '#4ade80' : '#fb7185' }}
          >
            {reveal.truthful ? '✅ ERA VERDADE!' : '❌ ERA MENTIRA!'}
          </div>

          <div className="tft-ld-reveal-outcomes">
            <div style={{ color: '#4ade80' }}>
              🏆 {winnerName} levou {reveal.prizeAwarded.char.nome}
              {reveal.prizeAwarded.stars > 0 ? ` ${'★'.repeat(reveal.prizeAwarded.stars)}` : ''} (+🪙{reveal.goldWon}g)
            </div>
            <div style={{ color: '#fda4af' }}>
              💥 {loserName} perdeu -{reveal.hpLost} HP e -🪙{reveal.goldLost}g
            </div>
          </div>
        </>
      )}
    </div>
  );
}
