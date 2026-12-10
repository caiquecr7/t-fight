// Sequência cinematográfica de ~4,7s do Golpe Final que coroa o campeão do torneio:
// Zoom dramático no atacante → Zoom na carta que vai cair + avanço em câmera lenta → Impacto explosivo + K.O. Final → Transição dourada para a Celebração.

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BattleEvent, Fighter } from '../engine/battle';
import { CLASSES, tierOf, type Tier } from '../engine/classes';
import { applyEvents } from '../engine/playback';
import { ClassIcon, CritBurstSvg, MagicCritBurstSvg, RasenganCritSvg } from './battleFx';
import { initials } from './field';
import { imageFor } from './images';
import { play } from './sound';
import '../styles/finalblow.css';

const PIPS: Record<Tier, string> = { tirica: '', comum: '◆', raro: '◆◆', lendario: '◆◆◆' };

export interface FinalBlowData {
  attacker: Fighter;
  victim: Fighter;
  victimHpBefore: number;
  dano: number;
  critico: boolean;
  isMagic: boolean;
}

/** Extrai dos eventos da luta decisiva quem deu o golpe final e qual foi a última carta a cair. */
export function extractFinalBlow(inicial: Fighter[], eventos: BattleEvent[]): FinalBlowData | null {
  let koIdx = -1;
  for (let i = eventos.length - 1; i >= 0; i--) {
    if (eventos[i].tipo === 'ko') {
      koIdx = i;
      break;
    }
  }
  if (koIdx < 0) return null;
  const koEvent = eventos[koIdx];
  if (koEvent.tipo !== 'ko') return null;
  const victimUid = koEvent.alvo;

  let blowIdx = -1;
  for (let i = koIdx - 1; i >= 0; i--) {
    const e = eventos[i];
    if (e.tipo === 'ataque' && e.alvo === victimUid && !e.errou) {
      blowIdx = i;
      break;
    }
    if (e.tipo === 'explosao' && e.alvos.some((a) => a.alvo === victimUid && !a.errou)) {
      blowIdx = i;
      break;
    }
  }
  if (blowIdx < 0) return null;

  const blow = eventos[blowIdx];
  const before = applyEvents(inicial, eventos, blowIdx);
  const attacker = before.find((f) => f.uid === (blow.tipo === 'ataque' || blow.tipo === 'explosao' ? blow.ator : ''));
  const victim = before.find((f) => f.uid === victimUid);
  if (!attacker || !victim) return null;

  if (blow.tipo === 'ataque') {
    return {
      attacker,
      victim,
      victimHpBefore: victim.pv,
      dano: blow.dano,
      critico: blow.critico,
      isMagic: false,
    };
  }
  if (blow.tipo === 'explosao') {
    const hit = blow.alvos.find((a) => a.alvo === victimUid)!;
    return {
      attacker,
      victim,
      victimHpBefore: victim.pv,
      dano: hit.dano,
      critico: hit.critico,
      isMagic: true,
    };
  }
  return null;
}

type Stage = 'zoom-atk' | 'zoom-def' | 'impact' | 'outro';

export function FinalBlowOverlay({ data, onDone }: { data: FinalBlowData; onDone: () => void }) {
  const [stage, setStage] = useState<Stage>('zoom-atk');

  useEffect(() => {
    play('golpe-final-zoom');
    const t1 = window.setTimeout(() => {
      setStage('zoom-def');
      play('golpe-final-zoom-2');
    }, 1350);
    const t2 = window.setTimeout(() => {
      setStage('impact');
      play('golpe-final-impacto');
    }, 2650);
    const t3 = window.setTimeout(() => {
      setStage('outro');
    }, 4050);
    const t4 = window.setTimeout(() => {
      onDone();
    }, 4700);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [onDone]);

  const { attacker, victim, victimHpBefore, dano, critico, isMagic } = data;
  const hitYet = stage === 'impact' || stage === 'outro';
  const hpNow = hitYet ? 0 : victimHpBefore;
  const hpRatio = hpNow / Math.max(1, victim.pvMax);

  const atkSrc = imageFor(attacker.charId);
  const vicSrc = imageFor(victim.charId);
  const atkTier = tierOf(attacker.ovr);
  const vicTier = tierOf(victim.ovr);

  const content = (
    <div className="fb-modal keep-motion" data-stage={stage} data-magic={isMagic || undefined} role="status" aria-live="assertive">
      {/* Barras de cinema (letterbox) */}
      <span className="fb-bar fb-bar--top keep-motion" aria-hidden="true" />
      <span className="fb-bar fb-bar--bot keep-motion" aria-hidden="true" />
      {/* Linhas de velocidade estilo anime */}
      <span className="fb-speedlines keep-motion" aria-hidden="true" />

      <div className="fb-header keep-motion">
        <span className="fb-kicker">GOLPE FINAL! OH SHIIIT SON!</span>
      </div>

      <div className="fb-arena keep-motion">
        {/* Carta Atacante em ZOOM */}
        <article className="fb-card fb-card--atk keep-motion" data-classe={attacker.classe} data-tier={atkTier}>
          <span className="fb-card__aura keep-motion" aria-hidden="true" />
          <div className="fb-card__body">
            <div className="fb-card__art">
              {atkSrc ? <img src={atkSrc} alt={attacker.nome} /> : <span>{initials(attacker.nome)}</span>}
              {PIPS[atkTier] && <span className="fb-card__pips">{PIPS[atkTier]}</span>}
              <span className="fb-card__badge">
                <ClassIcon classe={attacker.classe} />
              </span>
            </div>
            <strong className="fb-card__name">{attacker.nome}</strong>
            <span className="fb-card__cls">{CLASSES[attacker.classe].nome}</span>
          </div>
        </article>

        {/* Super Rasengan atravessando em câmera lenta se o golpe final for do Mago */}
        {isMagic && stage === 'zoom-def' && (
          <span className="fb-orb keep-motion" aria-hidden="true">
            <RasenganCritSvg />
          </span>
        )}

        {/* Carta Alvo (que vai morrer) em ZOOM */}
        <article className="fb-card fb-card--vic keep-motion" data-classe={victim.classe} data-tier={vicTier}>
          <div className="fb-card__body">
            <div className="fb-card__art">
              {vicSrc ? <img src={vicSrc} alt={victim.nome} /> : <span>{initials(victim.nome)}</span>}
              {PIPS[vicTier] && <span className="fb-card__pips">{PIPS[vicTier]}</span>}
              <span className="fb-card__badge">
                <ClassIcon classe={victim.classe} />
              </span>
            </div>
            <strong className="fb-card__name">{victim.nome}</strong>
            <span className="fb-hp">
              <span className="fb-hp__fill keep-motion" style={{ transform: `scaleX(${hpRatio})` }} />
              <span className="fb-hp__text num">
                {hpNow}/{victim.pvMax}
              </span>
            </span>
            {hitYet && <span className="fb-card__ko keep-motion">K.O.</span>}
          </div>

          {hitYet && (
            <>
              <span className="fb-burst keep-motion" aria-hidden="true">
                {isMagic ? <MagicCritBurstSvg /> : <CritBurstSvg />}
              </span>
              <span className="fb-dmg keep-motion">
                {critico && <span className="fb-dmg__tag">CRÍTICO</span>}
                -{dano}!
              </span>
            </>
          )}
        </article>
      </div>

      {/* Clarão branco-dourado no impacto */}
      {hitYet && <span className="fb-flash keep-motion" aria-hidden="true" />}
      {/* Transição dourada para a tela do Campeão */}
      {stage === 'outro' && <span className="fb-outro keep-motion" aria-hidden="true" />}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : null;
}
