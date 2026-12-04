import { useEffect, useMemo, useRef, useState } from 'react';
import type { BattleEvent, Fighter } from '../engine/battle';
import { replay, type MatchRecord } from '../engine/championship';
import { CLASSES } from '../engine/classes';
import { getFormation } from '../engine/formations';
import { actorOf, applyEvents, describeEvent } from '../engine/playback';
import { Portrait } from './field';
import { Confetti } from './fx';
import { STANCES } from './TeamSetup';

const SPEEDS = [
  { id: 1, label: '1x', ms: 950 },
  { id: 2, label: '2x', ms: 480 },
  { id: 4, label: '4x', ms: 220 },
];

/** Números que sobem do card no evento atual: dano, cura, golpe forte. */
type Fx = { valor: number; kind: 'dano' | 'cura' | 'forte' };

function effectsOf(e: BattleEvent | undefined): Map<string, Fx> {
  const fx = new Map<string, Fx>();
  if (!e) return fx;
  if (e.tipo === 'ataque') fx.set(e.alvo, { valor: e.dano, kind: e.golpeForte ? 'forte' : 'dano' });
  if (e.tipo === 'explosao') e.alvos.forEach((a) => fx.set(a.alvo, { valor: a.dano, kind: 'dano' }));
  if (e.tipo === 'cura') fx.set(e.alvo, { valor: e.valor, kind: 'cura' });
  return fx;
}

export function BattleView({ record, onClose }: { record: MatchRecord; onClose: () => void }) {
  const result = useMemo(() => replay(record), [record]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const logRef = useRef<HTMLOListElement>(null);
  const total = result.eventos.length;
  const done = step >= total;

  useEffect(() => {
    if (!playing || done) return;
    const ms = SPEEDS.find((s) => s.id === speed)!.ms;
    const id = window.setTimeout(() => setStep((s) => Math.min(total, s + 1)), step === 0 ? 700 : ms);
    return () => window.clearTimeout(id);
  }, [playing, done, step, speed, total]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [step]);

  const fighters = applyEvents(result.inicial, result.eventos, step);
  const names = new Map(result.inicial.map((f) => [f.uid, f.nome]));
  const nameOf = (uid: string) => names.get(uid) ?? uid;
  const teamName = (side: 0 | 1) => record.times[side].nome;
  const current = step > 0 ? result.eventos[step - 1] : undefined;
  const acting = actorOf(current);
  const fx = effectsOf(current);
  const round = [...result.eventos.slice(0, step)].reverse().find((e) => e.tipo === 'rodada') as Extract<BattleEvent, { tipo: 'rodada' }> | undefined;
  const shown = result.eventos.slice(0, step);
  const winner = result.vencedor;

  return (
    <div className="battle">
      {done && winner !== null && <Confetti count={40} />}
      <div className="battle__head">
        <h1 className="display">
          {teamName(0)} x {teamName(1)}
        </h1>
        <div className="battle__controls" role="group" aria-label="Controles da luta">
          <button type="button" className="btn btn--secondary" onClick={() => setPlaying((p) => !p)} disabled={done}>
            {playing && !done ? 'Pausar' : 'Continuar'}
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => setStep(total)} disabled={done}>
            Pular para o fim
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setStep(0);
              setPlaying(true);
            }}
            disabled={step === 0}
          >
            Rever
          </button>
          <fieldset className="segmented segmented--small">
            <legend className="visually-hidden">Velocidade</legend>
            {SPEEDS.map((s) => (
              <label key={s.id} className="segmented__option">
                <input type="radio" name="speed" checked={speed === s.id} onChange={() => setSpeed(s.id)} />
                <span>{s.label}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="btn" onClick={onClose}>
            Voltar ao campeonato
          </button>
        </div>
      </div>

      <div className="arena crt">
        <Side side={0} fighters={fighters} acting={acting} fx={fx} step={step} record={record} />
        <div className="arena__center" aria-live="off">
          <span className="arena__label">Rodada</span>
          <span className="figure figure--acid arena__round" key={round?.n ?? 0}>
            {String(round?.n ?? 0).padStart(2, '0')}
          </span>
          {round && round.fadiga > 1 && <span className="arena__fatigue">Fadiga +{Math.round((round.fadiga - 1) * 100)}%</span>}
        </div>
        <Side side={1} fighters={fighters} acting={acting} fx={fx} step={step} record={record} />
        {done && (
          <div className="stamp stamp--arena" role="status">
            <span className="stamp__word">{winner === null ? 'Empate' : 'Vitória'}</span>
            <span className="stamp__detail">{winner === null ? '20 rodadas sem vencedor' : teamName(winner)}</span>
          </div>
        )}
      </div>

      <section className="log-wrap" aria-labelledby="log-titulo">
        <h2 id="log-titulo">Lance a lance</h2>
        <ol className="log" ref={logRef} aria-live="polite">
          {shown.length === 0 && <li className="log__row muted">A luta vai começar.</li>}
          {shown.map((e, i) => (
            <li key={i} className={e.tipo === 'rodada' ? 'log__round' : e.tipo === 'fim' ? 'log__end' : e.tipo === 'ko' ? 'log__ko' : 'log__row'}>
              {describeEvent(e, nameOf, teamName)}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

interface SideProps {
  side: 0 | 1;
  fighters: Fighter[];
  acting: string | null;
  fx: Map<string, Fx>;
  step: number;
  record: MatchRecord;
}

/** Um time no campo: trás e frente em colunas, com a frente virada para o centro. */
function Side({ side, fighters, acting, fx, step, record }: SideProps) {
  const team = record.times[side];
  const f = team.formacao ? getFormation(team.formacao) : null;
  const mine = fighters.filter((x) => x.team === side);
  const cols = (['tras', 'frente'] as const).map((linha) => ({ linha, items: mine.filter((x) => x.linha === linha) }));
  const ordered = side === 0 ? cols : [...cols].reverse();
  return (
    <section className="arena__side" data-side={side} aria-label={`Time de ${team.nome}`}>
      <div className="arena__team">
        <span className="arena__team-name">{team.nome}</span>
        <span className="muted">
          {f ? `${f.nome}, ` : ''}postura {STANCES.find((s) => s.id === team.postura)!.nome.toLowerCase()}
        </span>
      </div>
      <div className="arena__cols">
        {ordered.map((col) => (
          <div key={col.linha} className="arena__col" data-linha={col.linha}>
            <span className="lane__name">{col.linha === 'frente' ? 'Frente' : 'Trás'}</span>
            {col.items.map((x) => (
              <FighterCard key={x.uid} f={x} acting={acting === x.uid} fx={fx.get(x.uid)} step={step} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function FighterCard({ f, acting, fx, step }: { f: Fighter; acting: boolean; fx?: Fx; step: number }) {
  const ratio = f.pv / f.pvMax;
  const char = { id: f.charId, nome: f.nome, classe: f.classe, ovr: f.ovr };
  return (
    <div
      className="fighter-card card"
      data-classe={f.classe}
      data-side={f.team}
      data-acting={acting || undefined}
      data-hit={(fx && fx.kind !== 'cura') || undefined}
      data-ko={f.pv === 0 || undefined}
      key={fx ? `hit-${step}` : 'idle'}
    >
      <Portrait char={char} size="sm" />
      <div className="fighter-card__body">
        <span className="card__name">{f.nome}</span>
        <span className="card__meta">
          <span>{CLASSES[f.classe].nome}</span>
          <span className="num">OVR {f.ovr}</span>
        </span>
        <span className="hp" role="meter" aria-valuemin={0} aria-valuemax={f.pvMax} aria-valuenow={f.pv} aria-label={`Vida de ${f.nome}`}>
          <span className="hp__fill" style={{ transform: `scaleX(${ratio})` }} />
        </span>
        <span className="num fighter-card__pv">{f.pv === 0 ? 'Caiu' : `${f.pv}/${f.pvMax}`}</span>
      </div>
      {fx && (
        <span className="float-up float-up--battle" data-kind={fx.kind} key={`fx-${step}`} aria-hidden="true">
          {fx.kind === 'cura' ? `+${fx.valor}` : `-${fx.valor}`}
        </span>
      )}
      {f.pv === 0 && <span className="ko-mark">K.O.</span>}
    </div>
  );
}

