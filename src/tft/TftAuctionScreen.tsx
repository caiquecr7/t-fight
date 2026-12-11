// Tela do Leilão Inicial do T-Fight TFT:
// 4 jogadores (Você + 3 bots), 50 cartas no baralho, 30 de ouro inicial e 3 cartas por time.
// Reutiliza LotCard (entrada da direita com giro 3D, balanço idle, brilho Raro e aura dourada de Lendário).

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Character } from '../engine/characters';
import { CLASSES, tierOf } from '../engine/classes';
import { ClassIcon } from '../ui/battleFx';
import { imageFor } from '../ui/images';
import { LotCard } from '../ui/LotCard';
import { play as playSound, setMuted, useMuted } from '../ui/sound';
import {
  autoCompleteTftAuction,
  canBid,
  createTftAuction,
  isLotSettled,
  maxBidFor,
  minNextBid,
  passLot,
  placeBid,
  remainingRarityCounts,
  resolveCurrentLot,
  stepBotDecision,
  TFT_AUCTION_TEAM_SIZE,
  type TftAuctionPlayer,
  type TftAuctionState,
} from './auction';
import { computeSynergies, SYNERGY_INFO, ULTIMATE_INFO } from './engine';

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

export function buildTftEntrants(playerName = 'Você', botCount = 3) {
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

const DEFAULT_LOT_DURATION_MS = 6500;
const BID_RESET_MS = 3800;

interface Props {
  pool: readonly Character[];
  seed?: number;
  playerName?: string;
  botCount?: number;
  lotMs?: number;
  onBackHome?: () => void;
  onComplete: (result: { players: TftAuctionPlayer[]; matchRoster: Character[] }) => void;
}

export function TftAuctionScreen({
  pool,
  seed = Date.now(),
  playerName = 'Você',
  botCount = 3,
  lotMs = DEFAULT_LOT_DURATION_MS,
  onBackHome,
  onComplete,
}: Props) {
  const muted = useMuted();
  const [state, setState] = useState<TftAuctionState>(() =>
    createTftAuction(buildTftEntrants(playerName, botCount), pool, seed),
  );
  const [exitingLot, setExitingLot] = useState<{ index: number; char: Character } | null>(null);
  const [timeLeftMs, setTimeLeftMs] = useState(lotMs);
  const [banner, setBanner] = useState<string | null>(null);

  const deadlineRef = useRef(Date.now() + lotMs);
  const finishedRef = useRef(false);
  const prevLotRef = useRef<{ index: number; char: Character } | null>(null);

  const me = state.players.find((p) => p.id === TFT_ME)!;
  const lot = state.lot;
  const meFull = me.team.length >= TFT_AUCTION_TEAM_SIZE;
  const mePassed = Boolean(lot?.passed.includes(TFT_ME));
  const meLeading = Boolean(lot && lot.bidderId === TFT_ME);
  const fastMode = meFull || mePassed;

  // Quando o leilão termina, mostra um breve aviso e entrega os 4 times + elenco fechado da partida (36) para a Arena 3D
  useEffect(() => {
    if (!state.done || finishedRef.current) return;
    finishedRef.current = true;
    playSound('final');
    const id = window.setTimeout(
      () => onComplete({ players: state.players, matchRoster: state.matchRoster }),
      950,
    );
    return () => window.clearTimeout(id);
  }, [state.done, state.players, state.matchRoster, onComplete]);

  // Guarda carta anterior para animação de saída para a esquerda quando muda o lote
  useEffect(() => {
    if (!lot) return;
    if (prevLotRef.current && prevLotRef.current.index !== lot.index) {
      setExitingLot(prevLotRef.current);
      const id = window.setTimeout(() => setExitingLot(null), 550);
      prevLotRef.current = { index: lot.index, char: lot.char };
      return () => window.clearTimeout(id);
    }
    prevLotRef.current = { index: lot.index, char: lot.char };
  }, [lot?.index, lot?.char]);

  // Reseta o relógio sempre que entra um novo lote
  useEffect(() => {
    if (!lot) return;
    const dur = fastMode ? 1200 : lotMs;
    deadlineRef.current = Date.now() + dur;
    setTimeLeftMs(dur);
  }, [lot?.index, fastMode, lotMs]);

  // Timer visual e fechamento automático do lote quando o tempo zera ou todos passaram
  useEffect(() => {
    if (state.done || !lot) return;
    const id = window.setInterval(() => {
      const rem = Math.max(0, deadlineRef.current - Date.now());
      setTimeLeftMs(rem);
      if (rem <= 0) {
        setState((cur) => {
          if (cur.done || !cur.lot) return cur;
          if (cur.lot.bidderId === TFT_ME) {
            playSound('compra');
            setBanner(`Você arrematou ${cur.lot.char.nome} por 🪙 ${cur.lot.bid}!`);
          } else if (cur.lot.bidderId) {
            const w = cur.players.find((p) => p.id === cur.lot!.bidderId);
            playSound('vendido');
            setBanner(`${w?.nome ?? 'Bot'} levou ${cur.lot.char.nome} por 🪙 ${cur.lot.bid}`);
          } else {
            setBanner(`${cur.lot.char.nome} passou sem lance`);
          }
          return resolveCurrentLot(cur, pool);
        });
      }
    }, 60);
    return () => window.clearInterval(id);
  }, [state.done, lot?.index, pool]);

  // Fecha o lote imediatamente se ninguém mais pode/quer dar lance
  useEffect(() => {
    if (state.done || !lot) return;
    if (!isLotSettled(state)) return;
    const delay = lot.bidderId ? 550 : 280;
    const id = window.setTimeout(() => {
      setState((cur) => {
        if (cur.done || !cur.lot || !isLotSettled(cur)) return cur;
        if (cur.lot.bidderId === TFT_ME) {
          playSound('compra');
          setBanner(`Você arrematou ${cur.lot.char.nome} por 🪙 ${cur.lot.bid}!`);
        } else if (cur.lot.bidderId) {
          const w = cur.players.find((p) => p.id === cur.lot!.bidderId);
          playSound('vendido');
          setBanner(`${w?.nome ?? 'Bot'} levou ${cur.lot.char.nome} por 🪙 ${cur.lot.bid}`);
        } else {
          setBanner(`${cur.lot.char.nome} passou sem lance`);
        }
        return resolveCurrentLot(cur, pool);
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [state, lot, pool]);

  // Decisões periódicas dos bots (rápido se você já passou ou fechou 3/3)
  useEffect(() => {
    if (state.done || !lot) return;
    const delay = fastMode ? 190 : 760 + ((lot.index * 97 + lot.bid * 43) % 450);
    const id = window.setTimeout(() => {
      setState((cur) => {
        if (cur.done || !cur.lot) return cur;
        const wasMeLeading = cur.lot.bidderId === TFT_ME;
        const res = stepBotDecision(cur);
        if (res.action === 'bid') {
          playSound(wasMeLeading ? 'cobriram' : 'lance');
          deadlineRef.current = Math.max(deadlineRef.current, Date.now() + (fastMode ? 900 : BID_RESET_MS));
        }
        return res.state;
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [state, lot, fastMode]);

  function handleBid(amount: number) {
    if (!lot || !canBid(state, TFT_ME, amount)) return;
    playSound('lance');
    deadlineRef.current = Date.now() + BID_RESET_MS;
    setTimeLeftMs(BID_RESET_MS);
    setState((cur) => placeBid(cur, TFT_ME, amount));
  }

  function handlePass() {
    if (!lot || meLeading || mePassed || meFull) return;
    setState((cur) => passLot(cur, TFT_ME));
  }

  function handleSkipAuction() {
    const doneState = autoCompleteTftAuction(state, pool);
    setState(doneState);
  }

  // Verifica se a carta atual ativa ou avança alguma sinergia com o seu time
  const synergyHint = useMemo(() => {
    if (!lot || meFull) return null;
    const sameClass = me.team.filter((c) => c.classe === lot.char.classe).length;
    if (sameClass === 0) return null;
    const nextCount = sameClass + 1;
    const info = SYNERGY_INFO[lot.char.classe];
    const clsName = CLASSES[lot.char.classe].nome;
    if (nextCount === info.thresholds[0]) {
      return `⚡ Ativa ${clsName} (${nextCount}/${info.thresholds[2]}): ${info.desc1}`;
    }
    if (nextCount > info.thresholds[0]) {
      return `🔥 Avança ${clsName} (${nextCount}/${info.thresholds[2]}): rumo a ${info.thresholds[1]}/${info.thresholds[2]}!`;
    }
    return null;
  }, [lot, me.team, meFull]);

  const mySynergies = useMemo(() => computeSynergies(me.team.map((char) => ({ char }))), [me.team]);
  const remRarities = useMemo(() => remainingRarityCounts(state), [state]);

  const nextMin = lot ? minNextBid(lot) : 1;
  const myCap = maxBidFor(me);
  const bidButtons = lot?.bidderId
    ? [
        { label: `+1 (🪙 ${nextMin})`, amount: nextMin },
        { label: `+2 (🪙 ${lot.bid + 2})`, amount: lot.bid + 2 },
        { label: `+5 (🪙 ${lot.bid + 5})`, amount: lot.bid + 5 },
      ]
    : [
        { label: `Abrir 🪙 1`, amount: 1 },
        { label: `Dar 🪙 2`, amount: 2 },
        { label: `Dar 🪙 5`, amount: 5 },
      ];

  const timerRatio = Math.max(0, Math.min(1, timeLeftMs / Math.max(1000, lotMs)));
  const leaderName = lot?.bidderId ? state.players.find((p) => p.id === lot.bidderId)?.nome : null;

  return (
    <div className="tfta-root">
      <header className="tfta-topbar">
        <div className="tft-brand">
          <span className="tft-brand__logo">T-FIGHT</span>
          <span className="tft-brand__tag">LEILÃO TFT</span>
          <span className="tft-pill">
            Lote {lot ? lot.index + 1 : state.deck.length} / {state.deck.length}
          </span>
          <span className="tfta-rarity-counts" title="Cartas restantes no baralho do leilão por raridade">
            <span className="tfta-rc tfta-rc--tirica">⚪ {remRarities.tirica}</span>
            <span className="tfta-rc tfta-rc--comum">🟢 {remRarities.comum}</span>
            <span className="tfta-rc tfta-rc--raro">🟠 {remRarities.raro}</span>
            <span className="tfta-rc tfta-rc--lendario">🟡 {remRarities.lendario}</span>
          </span>
        </div>

        <div className="tfta-banner-pill">
          {state.done
            ? '✅ Times fechados! Entrando na Arena 3D...'
            : banner ?? 'Monte 3 cartas com 🪙 30 · O ouro que sobrar vai pro seu bolso no TFT!'}
        </div>

        <div className="tft-controls">
          {onBackHome && (
            <button type="button" className="tft-chip-btn" onClick={onBackHome}>
              🏠 Início
            </button>
          )}
          {!state.done && (
            <button type="button" className="tft-chip-btn" onClick={handleSkipAuction}>
              ⏩ Pular leilão (auto)
            </button>
          )}
          <button type="button" className="tft-chip-btn" onClick={() => setMuted(!muted)} aria-label={muted ? 'Ativar som' : 'Silenciar som'}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      <div className="tfta-layout">
        {/* Coluna Esquerda: Mesa com os jogadores */}
        <aside className="tfta-panel tfta-players">
          <div className="tft-panel-head">Mesa ({state.players.length} jogadores)</div>
          <div className="tfta-player-list">
            {state.players.map((p) => {
              const isLeader = lot?.bidderId === p.id;
              const isPassed = Boolean(lot?.passed.includes(p.id));
              const isFull = p.team.length >= TFT_AUCTION_TEAM_SIZE;
              return (
                <div
                  key={p.id}
                  className="tfta-player"
                  data-me={p.id === TFT_ME || undefined}
                  data-leader={isLeader || undefined}
                  data-passed={isPassed || undefined}
                >
                  <div className="tfta-player__head">
                    <strong>
                      {p.nome}
                      {p.id === TFT_ME && <span className="tfta-me-tag">você</span>}
                    </strong>
                    <span className="tfta-gold">🪙 {p.gold}</span>
                  </div>

                  <div className="tfta-player__status">
                    {isFull ? (
                      <span className="tfta-badge tfta-badge--done">Fechou 3/3</span>
                    ) : isLeader ? (
                      <span className="tfta-badge tfta-badge--lead">Liderando · 🪙 {lot!.bid}</span>
                    ) : isPassed ? (
                      <span className="tfta-badge tfta-badge--pass">Passou</span>
                    ) : (
                      <span className="tfta-badge">Faltam {TFT_AUCTION_TEAM_SIZE - p.team.length}</span>
                    )}
                  </div>

                  <div className="tfta-player__slots">
                    {Array.from({ length: TFT_AUCTION_TEAM_SIZE }, (_, idx) => {
                      const c = p.team[idx];
                      if (!c) return <div key={idx} className="tfta-mini-slot tfta-mini-slot--empty" />;
                      return (
                        <div key={`${c.id}-${idx}`} className="tfta-mini-slot" data-tier={tierOf(c.ovr)} title={`${c.nome} (${CLASSES[c.classe].nome} · OVR ${c.ovr})`}>
                          <img src={imageFor(c.id)} alt={c.nome} />
                          <span className="tfta-mini-slot__cls" data-classe={c.classe}>
                            <ClassIcon classe={c.classe} />
                          </span>
                          <span className="tfta-mini-slot__ovr">{c.ovr}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Centro: Palco da Carta + Controles de Lance */}
        <main className="tfta-stage">
          {synergyHint && <div className="tfta-synergy-alert">{synergyHint}</div>}

          <div className="tfta-card-arena">
            {exitingLot && <LotCard key={`exit-${exitingLot.index}`} char={exitingLot.char} exiting />}
            {lot && <LotCard key={`lot-${lot.index}`} char={lot.char} />}
          </div>

          {lot && !state.done && (
            <div className="tfta-bidbox">
              <div className="tfta-timer">
                <div className="tfta-timer__fill" style={{ width: `${(timerRatio * 100).toFixed(1)}%` }} />
              </div>

              <div className="tfta-bidbox__info">
                <div>
                  <span className="tfta-bidbox__label">{leaderName ? `Lance atual · ${leaderName}` : 'Sem lances ainda'}</span>
                  <strong className="tfta-bidbox__value">{lot.bidderId ? `🪙 ${lot.bid}` : 'Abertura 🪙 1'}</strong>
                </div>
                <div className="tfta-bidbox__cap">
                  <span>Seu ouro: 🪙 {me.gold}</span>
                  <span>Máx. neste lote: 🪙 {myCap}</span>
                </div>
              </div>

              {meFull ? (
                <div className="tfta-wait-msg">✅ Você já fechou suas 3 cartas! Aguardando os bots terminarem...</div>
              ) : meLeading ? (
                <div className="tfta-wait-msg tfta-wait-msg--lead">👑 Você está na frente com 🪙 {lot.bid}! Segurando o martelo...</div>
              ) : mePassed ? (
                <div className="tfta-wait-msg">Você passou este lote. Indo para o próximo...</div>
              ) : (
                <div className="tfta-bidbox__actions">
                  {bidButtons.map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      className="tfta-bid-btn"
                      disabled={!canBid(state, TFT_ME, btn.amount)}
                      onClick={() => handleBid(btn.amount)}
                    >
                      {btn.label}
                    </button>
                  ))}
                  <button type="button" className="tfta-pass-btn" onClick={handlePass}>
                    Passar
                  </button>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Coluna Direita: Seu Time Detalhado + Sinergias + Histórico do Leilão */}
        <aside className="tfta-panel tfta-right">
          <div className="tft-panel-head">
            Seu Time ({me.team.length}/{TFT_AUCTION_TEAM_SIZE})
          </div>
          {me.team.length === 0 ? (
            <p className="tft-muted">Dê lance para arrematar suas 3 cartas iniciais.</p>
          ) : (
            <ul className="tfta-myteam">
              {me.team.map((c, idx) => (
                <li key={`${c.id}-${idx}`} className="tfta-myteam__item" data-tier={tierOf(c.ovr)}>
                  <img src={imageFor(c.id)} alt={c.nome} className="tfta-myteam__img" />
                  <div className="tfta-myteam__info">
                    <div className="tfta-myteam__top">
                      <strong>{c.nome}</strong>
                      <span className="tfta-myteam__ovr">{c.ovr}</span>
                    </div>
                    <div className="tfta-myteam__cls" data-classe={c.classe}>
                      <ClassIcon classe={c.classe} />
                      <span>{CLASSES[c.classe].nome}</span>
                      <small>· {ULTIMATE_INFO[c.classe].nome}</small>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="tft-panel-head" style={{ marginTop: 14 }}>
            Suas Sinergias
          </div>
          {mySynergies.length === 0 ? (
            <p className="tft-muted">Arremate cartas da mesma classe para ativar bônus no TFT.</p>
          ) : (
            <ul className="tft-syn-list">
              {mySynergies.map((s) => (
                <li key={s.classe} className="tft-syn-item" data-tier={s.tier}>
                  <span className="tft-syn-icon" data-classe={s.classe}>
                    <ClassIcon classe={s.classe} />
                  </span>
                  <div className="tft-syn-body">
                    <div className="tft-syn-row">
                      <strong>{s.nome}</strong>
                      <span className="tft-syn-count">
                        {s.count}/{s.tier >= 1 ? s.thresholds[1] : s.thresholds[0]}
                      </span>
                    </div>
                    <span className="tft-syn-desc">{s.desc}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="tft-panel-head" style={{ marginTop: 14 }}>
            Últimos lotes
          </div>
          <ul className="tfta-history">
            {state.history.slice(0, 8).map((h) => {
              const winner = h.winnerId ? state.players.find((p) => p.id === h.winnerId)?.nome : null;
              return (
                <li key={h.lotIndex} className="tfta-history__row">
                  <span className="tfta-history__name">{h.char.nome}</span>
                  {winner ? (
                    <span className="tfta-history__sold">
                      {winner} · 🪙 {h.price}
                    </span>
                  ) : (
                    <span className="tfta-history__pass">Passou</span>
                  )}
                </li>
              );
            })}
            {state.history.length === 0 && <li className="tft-muted">Aguardando primeiro lote...</li>}
          </ul>
        </aside>
      </div>
    </div>
  );
}
