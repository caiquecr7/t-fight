// A partida no centro da tela do campeonato: placar, arena com os lutadores e lance a lance.

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { BattleEvent, Fighter, Stance, TeamInput } from '../engine/battle';
import { CLASSES, tierOf, TIER_NAME, type Tier } from '../engine/classes';
import { formationName } from '../engine/formations';
import { actorOf, applyEvents, describeEvent } from '../engine/playback';
import { arenaFor } from './arenas';
import { ArenaWeather } from './ArenaWeather';
import { Avatar } from './avatar';
import {
  animateCasterPulse,
  animateMeleeCritLunge,
  animateMeleeLunge,
  animateTargetReaction,
  boxInArena,
  ClassIcon,
  CritBurstSvg,
  effectsOf,
  hitFx,
  MagicBurstSvg,
  MagicCritBurstSvg,
  MELEE_CLASSES,
  RasenganCritSvg,
  RasenganSvg,
  type BurstFx,
  type Fx,
  type OrbFx,
  type PopupFx,
} from './battleFx';
import { CrowdLights } from './crowd';
import { initials } from './field';
import { imageFor } from './images';
import { Photo } from './photo';
import { play } from './sound';
import { STANCES } from './Stance';
import '../styles/fightercard.css';

/** Slot opcional na barra lateral direita para encaixar o histórico compacto de lances. */
export const FeedSlot = createContext<HTMLElement | null>(null);

export const SPEEDS = [
  { id: 1, label: '1x', ms: 920 },
  { id: 2, label: '2x', ms: 520 },
  { id: 4, label: '4x', ms: 240 },
];

/** Sons do que acabou de aparecer na luta que você está vendo: K.O. e o fim (vitória, derrota ou apito). */
function useFightSounds(eventos: BattleEvent[], step: number, mine: 0 | 1 | undefined) {
  const seen = useRef(step); // ao abrir uma luta no meio, não toca o que já passou
  useEffect(() => {
    const fresh = eventos.slice(seen.current, step);
    seen.current = step;
    const fim = fresh.find((e) => e.tipo === 'fim');
    if (fim && fim.tipo === 'fim') {
      if (mine === undefined) play('fim');
      else play(fim.vencedor === null ? 'empate' : fim.vencedor === mine ? 'vitoria' : 'derrota');
    } else if (fresh.some((e) => e.tipo === 'ko')) play('ko');
  }, [eventos, step, mine]);
}

/** Placar de uma luta: quantos adversários cada lado já derrubou (começa 0 x 0, como gols). */
export function knockouts(fighters: Fighter[]): [number, number] {
  const down = (side: 0 | 1) => fighters.filter((f) => f.team === side && f.pv === 0).length;
  return [down(1), down(0)];
}

export interface ViewerProps {
  ids: [string, string];
  teams: [TeamInput, TeamInput];
  inicial: Fighter[];
  /** Eventos já gerados (podem ir além do que já foi mostrado). */
  eventos: BattleEvent[];
  /** Quantos eventos já foram mostrados. */
  step: number;
  done: boolean;
  live: boolean;
  /** Lado do jogador nesta luta, se ele joga. */
  mine?: 0 | 1;
  label: string;
  /** Intervalo entre lances em ms (para sincronizar as animações com a velocidade). */
  stepMs?: number;
  controls?: ReactNode;
}

export function MatchViewer({ ids, teams, inicial, eventos, step, done, live, mine, label, stepMs = 520, controls }: ViewerProps) {
  const feedSlot = useContext(FeedSlot);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef(new Map<string, HTMLDivElement>());
  const runningAnims = useRef<Animation[]>([]);
  const fxTimers = useRef<number[]>([]);
  const nextFxId = useRef(1);
  const initialStep = useRef(step);
  const [impactedStep, setImpactedStep] = useState(step);
  const [popups, setPopups] = useState<PopupFx[]>([]);
  const [orbs, setOrbs] = useState<OrbFx[]>([]);
  const [bursts, setBursts] = useState<BurstFx[]>([]);

  const registerCard = useCallback((uid: string, el: HTMLDivElement | null) => {
    if (el) cardRefs.current.set(uid, el);
    else cardRefs.current.delete(uid);
  }, []);

  const scheduleCleanup = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    fxTimers.current.push(id);
  }, []);

  const spawnPopup = useCallback(
    (uid: string, effect: Fx) => {
      const arenaEl = arenaRef.current;
      const cardEl = cardRefs.current.get(uid);
      if (!arenaEl || !cardEl) return;
      const box = boxInArena(cardEl, arenaEl);
      const id = nextFxId.current++;
      setPopups((prev) => [...prev.slice(-12), { id, x: box.x, y: box.top + 18, ...effect }]);
      scheduleCleanup(() => setPopups((prev) => prev.filter((p) => p.id !== id)), 850);
    },
    [scheduleCleanup],
  );

  const spawnOrb = useCallback(
    (orb: Omit<OrbFx, 'id'>) => {
      const id = nextFxId.current++;
      setOrbs((prev) => [...prev.slice(-4), { id, ...orb }]);
      scheduleCleanup(() => setOrbs((prev) => prev.filter((o) => o.id !== id)), orb.dur + 30);
      return id;
    },
    [scheduleCleanup],
  );

  const spawnBurst = useCallback(
    (burst: Omit<BurstFx, 'id'>) => {
      const id = nextFxId.current++;
      setBursts((prev) => [...prev.slice(-4), { id, ...burst }]);
      scheduleCleanup(() => setBursts((prev) => prev.filter((b) => b.id !== id)), burst.dur + 30);
    },
    [scheduleCleanup],
  );

  useEffect(() => {
    initialStep.current = -1;
    return () => {
      fxTimers.current.forEach((t) => window.clearTimeout(t));
      fxTimers.current = [];
    };
  }, []);

  const current = step > 0 ? eventos[step - 1] : undefined;
  const meleeUids = new Set(inicial.filter((f) => MELEE_CLASSES.has(f.classe)).map((f) => f.uid));
  const isAnimatedAction = Boolean(current && (current.tipo === 'ataque' || current.tipo === 'explosao' || current.tipo === 'cura'));
  const shouldAnimate = isAnimatedAction && !done && step !== initialStep.current;
  const isMeleeAttack = Boolean(shouldAnimate && current?.tipo === 'ataque' && meleeUids.has(current.ator));
  // Segura a mudança de vida e o número flutuante até o instante exato em que o golpe/magia/luz encosta no alvo.
  const pendingImpact = shouldAnimate && impactedStep !== step;

  useLayoutEffect(() => {
    // Cancela animações anteriores antes de medir posições para não distorcer o getBoundingClientRect.
    runningAnims.current.forEach((a) => a.cancel());
    runningAnims.current = [];

    if (step === 0) {
      setPopups([]);
      setOrbs([]);
      setBursts([]);
      return;
    }
    if (!shouldAnimate || !current) return;

    const arenaEl = arenaRef.current;
    const finishNow = () => {
      setImpactedStep(step);
      for (const [uid, effect] of effectsOf(current)) spawnPopup(uid, effect);
    };

    if (!arenaEl) {
      finishNow();
      return;
    }

    let impactTimer: number | undefined;
    let activeOrbId: number | undefined;

    if (current.tipo === 'ataque') {
      const attackerEl = cardRefs.current.get(current.ator);
      const targetEl = cardRefs.current.get(current.alvo);
      if (!attackerEl || !targetEl) {
        finishNow();
        return;
      }

      const aBox = boxInArena(attackerEl, arenaEl);
      const tBox = boxInArena(targetEl, arenaEl);
      const vx = tBox.x - aBox.x;
      const vy = tBox.y - aBox.y;
      const dist = Math.hypot(vx, vy) || 1;
      const ux = vx / dist;
      const uy = vy / dist;
      const heavy = current.critico || current.golpeForte;
      const isMeleeCrit = isMeleeAttack && current.critico && !current.errou;
      const effect = hitFx(current, current.dano, current.golpeForte);
      const dur = isMeleeCrit
        ? Math.round(Math.min(Math.max(stepMs * 1.42, 340), 960))
        : Math.round(Math.min(Math.max(stepMs * 0.9, 200), 680));
      const impactRatio = isMeleeCrit ? 0.48 : isMeleeAttack ? 0.42 : 0.46;
      const impactMs = Math.round(dur * impactRatio);

      if (isMeleeCrit) {
        const stopDist = Math.max(0, dist - aBox.width * 0.56);
        runningAnims.current.push(animateMeleeCritLunge(attackerEl, ux, uy, stopDist, { dur, impactRatio }));
        play('critico-carga');
      } else if (isMeleeAttack) {
        const stopDist = Math.max(0, dist - aBox.width * 0.62);
        runningAnims.current.push(animateMeleeLunge(attackerEl, ux, uy, stopDist, { heavy, dur, impactRatio }));
      } else {
        // Curandeiro atacando (quando ninguém precisa de cura): dispara um feixe de luz até o inimigo.
        runningAnims.current.push(animateCasterPulse(attackerEl, Math.round(dur * 0.55)));
        activeOrbId = spawnOrb({
          kind: 'luz',
          fromX: aBox.x,
          fromY: aBox.y,
          toX: tBox.x,
          toY: tBox.y,
          arcY: 18,
          angleDeg: (Math.atan2(vy, vx) * 180) / Math.PI,
          dur: impactMs,
        });
      }

      impactTimer = window.setTimeout(() => {
        if (activeOrbId !== undefined) setOrbs((prev) => prev.filter((o) => o.id !== activeOrbId));
        if (isMeleeCrit) {
          spawnBurst({
            kind: 'critico',
            x: tBox.x - ux * 16,
            y: tBox.y - uy * 10,
            dur: Math.round(Math.max(dur * 0.72, 480)),
          });
          play('critico-impacto');
        }
        setImpactedStep(step);
        spawnPopup(current.alvo, effect);
        const reactDur = Math.round(Math.max(dur * 0.55, isMeleeCrit ? 260 : 140));
        runningAnims.current.push(
          animateTargetReaction(targetEl, ux, uy, { errou: current.errou, heavy, crit: isMeleeCrit, dur: reactDur }),
        );
      }, impactMs);
    } else if (current.tipo === 'explosao') {
      const casterEl = cardRefs.current.get(current.ator);
      const targets = current.alvos
        .map((a) => ({ hit: a, el: cardRefs.current.get(a.alvo) }))
        .filter((x): x is { hit: (typeof current.alvos)[number]; el: HTMLDivElement } => Boolean(x.el));
      if (!casterEl || targets.length === 0) {
        finishNow();
        return;
      }

      const cBox = boxInArena(casterEl, arenaEl);
      const tBoxes = targets.map((t) => ({ ...t, box: boxInArena(t.el, arenaEl) }));
      const cx = tBoxes.reduce((s, t) => s + t.box.x, 0) / tBoxes.length;
      const cy = tBoxes.reduce((s, t) => s + t.box.y, 0) / tBoxes.length;
      const isMageCrit = current.alvos.some((a) => a.critico && !a.errou);
      const dur = isMageCrit
        ? Math.round(Math.min(Math.max(stepMs * 1.48, 360), 1020))
        : Math.round(Math.min(Math.max(stepMs * 0.94, 240), 740));
      const impactMs = Math.round(dur * (isMageCrit ? 0.58 : 0.56));

      runningAnims.current.push(animateCasterPulse(casterEl, Math.round(dur * 0.65)));
      if (isMageCrit) play('magia-critico-carga');
      activeOrbId = spawnOrb({
        kind: isMageCrit ? 'magia-critico' : 'magia',
        fromX: cBox.x,
        fromY: cBox.y,
        toX: cx,
        toY: cy,
        arcY: isMageCrit ? 38 : 30,
        angleDeg: (Math.atan2(cy - cBox.y, cx - cBox.x) * 180) / Math.PI,
        dur: impactMs,
      });

      impactTimer = window.setTimeout(() => {
        if (activeOrbId !== undefined) setOrbs((prev) => prev.filter((o) => o.id !== activeOrbId));
        spawnBurst({
          kind: isMageCrit ? 'magia-critico' : 'magia',
          x: cx,
          y: cy,
          dur: Math.round(Math.max(dur * (isMageCrit ? 0.72 : 0.58), isMageCrit ? 500 : 260)),
        });
        setImpactedStep(step);
        const reactDur = Math.round(Math.max(dur * 0.5, isMageCrit ? 240 : 150));
        for (const t of tBoxes) {
          spawnPopup(t.hit.alvo, hitFx(t.hit, t.hit.dano, false));
          const vx = t.box.x - cx || (cx >= cBox.x ? 1 : -1);
          const vy = t.box.y - cy;
          const d = Math.hypot(vx, vy) || 1;
          runningAnims.current.push(
            animateTargetReaction(t.el, vx / d, vy / d, {
              errou: t.hit.errou,
              heavy: t.hit.critico,
              crit: t.hit.critico && !t.hit.errou,
              dur: reactDur,
            }),
          );
        }
        play(isMageCrit ? 'magia-critico-impacto' : 'magia');
      }, impactMs);
    } else if (current.tipo === 'cura') {
      const casterEl = cardRefs.current.get(current.ator);
      const targetEl = cardRefs.current.get(current.alvo);
      if (!casterEl || !targetEl) {
        finishNow();
        return;
      }

      const cBox = boxInArena(casterEl, arenaEl);
      const tBox = boxInArena(targetEl, arenaEl);
      const selfHeal = current.ator === current.alvo;
      const dur = Math.round(Math.min(Math.max(stepMs * 0.9, 220), 660));
      const impactMs = Math.round(dur * (selfHeal ? 0.22 : 0.46));

      runningAnims.current.push(animateCasterPulse(casterEl, Math.round(dur * 0.55)));
      if (!selfHeal) {
        activeOrbId = spawnOrb({
          kind: 'cura',
          fromX: cBox.x,
          fromY: cBox.y,
          toX: tBox.x,
          toY: tBox.y,
          arcY: 26,
          angleDeg: (Math.atan2(tBox.y - cBox.y, tBox.x - cBox.x) * 180) / Math.PI,
          dur: impactMs,
        });
      }

      impactTimer = window.setTimeout(() => {
        if (activeOrbId !== undefined) setOrbs((prev) => prev.filter((o) => o.id !== activeOrbId));
        setImpactedStep(step);
        spawnPopup(current.alvo, { valor: current.valor, kind: 'cura' });
        play('cura');
      }, impactMs);
    }

    return () => {
      if (impactTimer !== undefined) window.clearTimeout(impactTimer);
      if (activeOrbId !== undefined) setOrbs((prev) => prev.filter((o) => o.id !== activeOrbId));
      runningAnims.current.forEach((a) => a.cancel());
      runningAnims.current = [];
    };
  }, [step, shouldAnimate, isMeleeAttack, stepMs, spawnPopup, spawnOrb, spawnBurst]);

  const displayedStep = pendingImpact ? step - 1 : step;
  const fighters = applyEvents(inicial, eventos, displayedStep);
  const names = new Map(inicial.map((f) => [f.uid, f.nome]));
  const nameOf = (uid: string) => names.get(uid) ?? uid;
  const teamName = (side: 0 | 1) => teams[side].nome;
  const shown = eventos.slice(0, step);
  const acting = actorOf(current);
  const lungingUid = isMeleeAttack && current?.tipo === 'ataque' ? current.ator : null;
  const critLungingUid = isMeleeAttack && current?.tipo === 'ataque' && current.critico && !current.errou ? current.ator : null;
  const castingUid = shouldAnimate && !isMeleeAttack && acting ? acting : null;
  const critCastingUid =
    shouldAnimate && current?.tipo === 'explosao' && current.alvos.some((a) => a.critico && !a.errou) ? current.ator : null;
  const fx = pendingImpact ? new Map<string, Fx>() : effectsOf(current);
  const round = [...shown].reverse().find((e) => e.tipo === 'rodada') as Extract<BattleEvent, { tipo: 'rodada' }> | undefined;
  const fim = shown.find((e) => e.tipo === 'fim') as Extract<BattleEvent, { tipo: 'fim' }> | undefined;
  const placar = knockouts(fighters);
  const pv = ([0, 1] as const).map((s) => fighters.filter((f) => f.team === s).reduce((t, f) => t + f.pv, 0));
  const pvMax = ([0, 1] as const).map((s) => fighters.filter((f) => f.team === s).reduce((t, f) => t + f.pvMax, 0));
  const vivos = ([0, 1] as const).map((s) => fighters.filter((f) => f.team === s && f.pv > 0).length);
  const pvPct = pv.map((v, i) => Math.round((100 * v) / Math.max(1, pvMax[i])));
  const lances = shown.filter((e) => e.tipo !== 'rodada').slice(-7).reverse();
  const arenaMap = arenaFor(ids, label);
  useFightSounds(eventos, step, mine);

  const feedPanel = <BattleFeed lances={lances} total={shown.length} nameOf={nameOf} teamName={teamName} />;

  return (
    <section className="viewer" aria-label={`${teamName(0)} x ${teamName(1)}`}>
      <CrowdLights eventos={eventos} step={step} sizes={[teams[0].membros.length, teams[1].membros.length]} />
      <ArenaWeather mapId={arenaMap.id} scope="page" />
      <div className="viewer__top">
        <span className="viewer__label">{label}</span>
        <span className="viewer__map" title={`Mapa: ${arenaMap.nome}`}>
          {arenaMap.nome}
        </span>
        <span className="viewer__clock" data-live={(live && !done) || undefined}>
          {done ? 'Encerrada' : step === 0 ? 'Vai começar' : `Turno ${round?.n ?? 1}`}
          {!done && round && round.fadiga > 1 && <span className="viewer__fatigue"> · fadiga +{Math.round((round.fadiga - 1) * 100)}%</span>}
        </span>
        {controls}
      </div>

      <div className="scoreboard">
        {([0, 1] as const).map((s) => (
          <div key={s} className="scoreboard__team" data-side={s}>
            <Avatar id={ids[s]} nome={teams[s].nome} size="sm" />
            <span className="scoreboard__info">
              <span className="scoreboard__name">
                {teams[s].nome}
                {mine === s && <span className="scoreboard__you">você</span>}
              </span>
              <span className="scoreboard__meta">
                {teams[s].formacao ? `${formationName(teams[s].formacao!)} · ` : ''}
                {stanceName(teams[s].postura)}
              </span>
            </span>
          </div>
        ))}
        <p className="scoreboard__score" aria-label={`Placar ${placar[0]} a ${placar[1]}`}>
          <span className="figure" key={`a${placar[0]}`}>
            {placar[0]}
          </span>
          <span className="scoreboard__x">x</span>
          <span className="figure figure--acid" key={`b${placar[1]}`}>
            {placar[1]}
          </span>
        </p>
      </div>

      <div className="arena arena--compact crt" data-map={arenaMap.id} ref={arenaRef}>
        <div className="arena__bg" style={{ backgroundImage: `url(${arenaMap.src})` }} aria-hidden="true" />
        <ArenaWeather mapId={arenaMap.id} scope="arena" />
        <dl className="arena__hud" aria-label="Resumo da luta">
          <StatRow label="De pé" a={vivos[0]} b={vivos[1]} />
          <StatRow label="Vida total" a={pvPct[0]} b={pvPct[1]} unit="%" />
        </dl>
        <Side
          side={0}
          fighters={fighters}
          acting={acting}
          lungingUid={lungingUid}
          critLungingUid={critLungingUid}
          castingUid={castingUid}
          critCastingUid={critCastingUid}
          fx={fx}
          step={step}
          team={teams[0]}
          registerCard={registerCard}
        />
        <div className="arena__center" aria-hidden="true">
          <span className="arena__label">Turno</span>
          <span className="figure figure--acid arena__round" key={round?.n ?? 0}>
            {String(round?.n ?? 0).padStart(2, '0')}
          </span>
        </div>
        <Side
          side={1}
          fighters={fighters}
          acting={acting}
          lungingUid={lungingUid}
          critLungingUid={critLungingUid}
          castingUid={castingUid}
          critCastingUid={critCastingUid}
          fx={fx}
          step={step}
          team={teams[1]}
          registerCard={registerCard}
        />
        <div className="arena__fx" aria-hidden="true">
          {orbs.map((o) => (
            <span
              key={o.id}
              className="arena__orb keep-motion"
              data-kind={o.kind}
              style={
                {
                  '--fx': `${o.fromX}px`,
                  '--fy': `${o.fromY}px`,
                  '--mx': `${(o.fromX + o.toX) / 2}px`,
                  '--my': `${(o.fromY + o.toY) / 2 - o.arcY}px`,
                  '--tx': `${o.toX}px`,
                  '--ty': `${o.toY}px`,
                  '--ang': `${o.angleDeg}deg`,
                  animationDuration: `${o.dur}ms`,
                } as CSSProperties
              }
            >
              <span className="arena__orb-tail keep-motion" />
              {o.kind === 'magia' && <RasenganSvg />}
              {o.kind === 'magia-critico' && <RasenganCritSvg />}
            </span>
          ))}
          {bursts.map((b) => (
            <span
              key={b.id}
              className="arena__burst keep-motion"
              data-kind={b.kind}
              style={{ left: `${b.x}px`, top: `${b.y}px`, animationDuration: `${b.dur}ms` }}
            >
              {b.kind === 'critico' ? <CritBurstSvg /> : b.kind === 'magia-critico' ? <MagicCritBurstSvg /> : <MagicBurstSvg />}
            </span>
          ))}
        </div>
        <div className="arena__popups" aria-hidden="true">
          {popups.map((p) => (
            <span
              key={p.id}
              className="arena__popup keep-motion"
              data-kind={p.kind}
              style={{ left: `${p.x}px`, top: `${p.y}px` }}
            >
              {p.kind === 'critico' && <span className="arena__popup-tag">CRÍTICO</span>}
              {p.kind === 'cura' ? `+${p.valor}` : p.kind === 'erro' ? 'Errou' : p.kind === 'critico' ? `-${p.valor}!` : `-${p.valor}`}
            </span>
          ))}
        </div>
        {fim && (() => {
          const isLoss = fim.vencedor !== null && mine !== undefined && fim.vencedor !== mine;
          const isMyWin = fim.vencedor !== null && mine !== undefined && fim.vencedor === mine;
          const word = fim.vencedor === null ? 'Empate' : isLoss ? 'Derrota' : 'Vitória';
          const detail =
            fim.vencedor === null
              ? 'Ninguém venceu em 20 turnos'
              : isLoss
                ? `${teamName(fim.vencedor)} venceu`
                : teamName(fim.vencedor);
          const outcome = fim.vencedor === null ? 'empate' : isLoss ? 'derrota' : isMyWin ? 'vitoria' : undefined;
          return (
            <div className="stamp stamp--arena" data-outcome={outcome} role="status">
              <span className="stamp__word keep-motion">{word}</span>
              <span className="stamp__detail">{detail}</span>
            </div>
          );
        })()}
      </div>

      {feedSlot ? createPortal(feedPanel, feedSlot) : feedPanel}
    </section>
  );
}

/** Histórico compacto de lances na barra lateral direita: até 7 linhas visuais com ícones. */
function BattleFeed({
  lances,
  total,
  nameOf,
  teamName,
}: {
  lances: BattleEvent[];
  total: number;
  nameOf: (uid: string) => string;
  teamName: (side: 0 | 1) => string;
}) {
  return (
    <section className="panel panel--compact battle-log" aria-label="Lances da luta">
      <h2 className="panel__title">Lances</h2>
      <ol className="log" aria-live="polite">
        {lances.length === 0 && <li className="log__empty">A luta vai começar.</li>}
        {lances.map((e, i) => (
          <li
            key={total - i}
            className="log__row"
            data-tipo={e.tipo}
            data-latest={i === 0 || undefined}
            title={describeEvent(e, nameOf, teamName)}
          >
            <FeedRow e={e} nameOf={nameOf} teamName={teamName} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function FeedRow({ e, nameOf, teamName }: { e: BattleEvent; nameOf: (uid: string) => string; teamName: (side: 0 | 1) => string }) {
  if (e.tipo === 'ataque') {
    const kind = e.errou ? 'erro' : e.critico ? 'critico' : e.golpeForte ? 'forte' : 'dano';
    return (
      <>
        <span className="log__who">{nameOf(e.ator)}</span>
        <span className="log__pill" data-kind={kind}>
          <LogIcon kind={kind} />
          {e.errou ? 'errou' : e.critico ? `${e.dano}!` : e.dano}
        </span>
        <span className="log__who log__who--target">{nameOf(e.alvo)}</span>
      </>
    );
  }
  if (e.tipo === 'explosao') {
    const anyCrit = e.alvos.some((a) => a.critico && !a.errou);
    const resumo = e.alvos.map((a) => (a.errou ? '✕' : `${a.dano}${a.critico ? '!' : ''}`)).join('·');
    return (
      <>
        <span className="log__who">{nameOf(e.ator)}</span>
        <span className="log__pill log__pill--wide" data-kind={anyCrit ? 'critico' : 'magia'}>
          <LogIcon kind={anyCrit ? 'critico' : 'magia'} />
          {resumo}
        </span>
      </>
    );
  }
  if (e.tipo === 'cura') {
    return (
      <>
        <span className="log__who">{nameOf(e.ator)}</span>
        <span className="log__pill" data-kind="cura">
          <LogIcon kind="cura" />
          +{e.valor}
        </span>
        <span className="log__who log__who--target">{nameOf(e.alvo)}</span>
      </>
    );
  }
  if (e.tipo === 'ko') {
    return (
      <span className="log__event" data-kind="ko">
        <LogIcon kind="ko" />
        <span className="log__who">{nameOf(e.alvo)}</span>
      </span>
    );
  }
  if (e.tipo === 'fim') {
    return (
      <span className="log__event" data-kind="fim">
        <LogIcon kind="fim" />
        <span>{e.vencedor === null ? 'Empate' : `Vitória: ${teamName(e.vencedor)}`}</span>
      </span>
    );
  }
  return null;
}

function LogIcon({ kind }: { kind: 'dano' | 'forte' | 'critico' | 'erro' | 'magia' | 'cura' | 'ko' | 'fim' }) {
  switch (kind) {
    case 'dano':
      return (
        <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
          <path d="M9.8 1.2L10.8 2.2 5.4 7.6 6.7 8.9 5.7 9.9 4.4 8.6 2.5 10.5 1.5 9.5 3.4 7.6 2.1 6.3 3.1 5.3 4.4 6.6z" fill="currentColor" />
        </svg>
      );
    case 'forte':
      return (
        <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
          <path d="M6 0.6L7.6 4 11.4 4.3 8.4 6.7 9.4 10.4 6 8.4 2.6 10.4 3.6 6.7 0.6 4.3 4.4 4z" fill="currentColor" />
        </svg>
      );
    case 'critico':
      return (
        <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
          <path d="M7.2 0.8L2.2 6.8H5.6L4.6 11.2L9.8 5.2H6.4Z" fill="currentColor" />
        </svg>
      );
    case 'erro':
      return (
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'magia':
      return (
        <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
          <path d="M6 0.8L7.4 4.6 11.2 6 7.4 7.4 6 11.2 4.6 7.4 0.8 6 4.6 4.6z" fill="currentColor" />
        </svg>
      );
    case 'cura':
      return (
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
          <path d="M4.5 1.5h3v3h3v3h-3v3h-3v-3h-3v-3h3z" fill="currentColor" />
        </svg>
      );
    case 'ko':
      return (
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M6 1.2C3.4 1.2 1.6 3 1.6 5.4c0 1.4.7 2.6 1.8 3.3V10.5h5.2V8.7c1.1-.7 1.8-1.9 1.8-3.3C10.4 3 8.6 1.2 6 1.2zM4.3 6.2a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm3.4 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z" fill="currentColor" />
        </svg>
      );
    case 'fim':
      return (
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M3 1.5h6v3.2c0 1.7-1.3 3-3 3s-3-1.3-3-3V1.5zm-1.5.8H3v2H1.8c-.4 0-.7-.3-.7-.7v-.6c0-.4.3-.7.4-.7zm9 0H9v2h1.2c.4 0 .7-.3.7-.7v-.6c0-.4-.3-.7-.4-.7zM5.2 7.5h1.6v1.8h1.7v1.2h-5V9.3h1.7V7.5z" fill="currentColor" />
        </svg>
      );
  }
}

function stanceName(s: Stance) {
  return STANCES.find((x) => x.id === s)!.nome;
}

function StatRow({ label, a, b, unit = '' }: { label: string; a: number; b: number; unit?: string }) {
  const total = Math.max(1, a + b);
  return (
    <div className="duel-stats__row">
      <dd className="num">
        {a}
        {unit}
      </dd>
      <dt>{label}</dt>
      <dd className="num">
        {b}
        {unit}
      </dd>
      <span className="duel-stats__bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${a / total})` }} />
      </span>
    </div>
  );
}

interface SideProps {
  side: 0 | 1;
  fighters: Fighter[];
  acting: string | null;
  lungingUid: string | null;
  critLungingUid: string | null;
  castingUid: string | null;
  critCastingUid: string | null;
  fx: Map<string, Fx>;
  step: number;
  team: TeamInput;
  registerCard: (uid: string, el: HTMLDivElement | null) => void;
}

/** Um time no campo: trás e frente sempre fixas e alinhadas (frente sempre virada para o centro). */
function Side({ side, fighters, acting, lungingUid, critLungingUid, castingUid, critCastingUid, fx, step, team, registerCard }: SideProps) {
  const mine = fighters.filter((x) => x.team === side);
  const cols = (['tras', 'frente'] as const).map((linha) => ({ linha, items: mine.filter((x) => x.linha === linha) }));
  const ordered = side === 0 ? cols : [...cols].reverse();
  return (
    <section className="arena__side" data-side={side} aria-label={`Time de ${team.nome}`}>
      <div className="arena__cols">
        {ordered.map((col) => (
          <div key={col.linha} className="arena__col" data-linha={col.linha} data-empty={col.items.length === 0 || undefined}>
            <span className="lane__name">{col.linha === 'frente' ? 'Frente' : 'Trás'}</span>
            <div
              className="arena__cards"
              data-many={col.items.length >= 3 || undefined}
              data-odd={(col.items.length === 3 || col.items.length === 5) || undefined}
            >
              {col.items.map((x) => (
                <FighterCard
                  key={x.uid}
                  f={x}
                  acting={acting === x.uid}
                  lunging={lungingUid === x.uid}
                  critLunging={critLungingUid === x.uid}
                  casting={castingUid === x.uid}
                  critCasting={critCastingUid === x.uid}
                  fx={fx.get(x.uid)}
                  step={step}
                  registerCard={registerCard}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Selo de raridade no canto da foto (Tiriça não tem). */
const PIPS: Record<Tier, string> = { tirica: '', comum: '◆', raro: '◆◆', lendario: '◆◆◆' };

/** Carta do lutador: a carta do leilão simplificada (foto e nome); a raridade muda a carta inteira e a vida fica embaixo. */
function FighterCard({
  f,
  acting,
  lunging,
  critLunging,
  casting,
  critCasting,
  fx,
  step,
  registerCard,
}: {
  f: Fighter;
  acting: boolean;
  lunging: boolean;
  critLunging: boolean;
  casting: boolean;
  critCasting: boolean;
  fx?: Fx;
  step: number;
  registerCard: (uid: string, el: HTMLDivElement | null) => void;
}) {
  const ratio = f.pv / f.pvMax;
  const tier = tierOf(f.ovr);
  const src = imageFor(f.charId);
  const isHit = Boolean(fx && fx.kind !== 'cura' && fx.kind !== 'erro');
  const isHeavyHit = Boolean(fx && (fx.kind === 'critico' || fx.kind === 'forte'));
  const isHealed = Boolean(fx && fx.kind === 'cura');
  return (
    <div
      ref={(el) => registerCard(f.uid, el)}
      className="fcard keep-motion"
      data-tier={tier}
      data-classe={f.classe}
      data-side={f.team}
      data-acting={acting || undefined}
      data-lunging={lunging || undefined}
      data-crit-lunge={critLunging || undefined}
      data-casting={casting || undefined}
      data-crit-cast={critCasting || undefined}
      data-ko={f.pv === 0 || undefined}
    >
      <div className="fcard__card">
        <div className="fcard__in">
          <span className="fcard__art">
            {src ? <Photo src={src} nome={f.nome} /> : <span aria-hidden="true">{initials(f.nome)}</span>}
          </span>
          {PIPS[tier] && (
            <span className="fcard__pips" aria-hidden="true">
              {PIPS[tier]}
            </span>
          )}
          <span className="fcard__badge" title={CLASSES[f.classe].nome} aria-hidden="true">
            <ClassIcon classe={f.classe} />
          </span>
          <span className="fcard__name">
            {f.nome}
            <span className="visually-hidden">
              , {CLASSES[f.classe].nome} {TIER_NAME[tier]}
            </span>
          </span>
        </div>
        <span className="fcard__foil" aria-hidden="true" />
        <span className="fcard__shine" aria-hidden="true" />
        {isHit && <span className="fcard__flash keep-motion" data-heavy={isHeavyHit || undefined} key={`flash-${step}`} aria-hidden="true" />}
        {isHealed && <span className="fcard__heal-glow keep-motion" key={`hglow-${step}`} aria-hidden="true" />}
        {isHealed && <span className="fcard__heal-ring keep-motion" key={`hring-${step}`} aria-hidden="true" />}
      </div>
      <span className="hp fcard__hp" role="meter" aria-valuemin={0} aria-valuemax={f.pvMax} aria-valuenow={f.pv} aria-label={`Vida de ${f.nome}`}>
        <span className="hp__fill keep-motion" style={{ transform: `scaleX(${ratio})` }} />
        <span className="fcard__hp-text num" aria-hidden="true">
          {f.pv}/{f.pvMax}
        </span>
      </span>
      {f.pv === 0 && <span className="ko-mark">K.O.</span>}
    </div>
  );
}
