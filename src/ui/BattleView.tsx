// A partida no centro da tela do campeonato: placar, arena com os lutadores e lance a lance.

import { useEffect, useRef, type ReactNode } from 'react';
import type { BattleEvent, Fighter, Stance, TeamInput } from '../engine/battle';
import { CLASSES, tierOf, TIER_NAME, type Tier } from '../engine/classes';
import { getFormation } from '../engine/formations';
import { actorOf, applyEvents, describeEvent } from '../engine/playback';
import { Avatar } from './avatar';
import { CrowdLights } from './crowd';
import { initials } from './field';
import { imageFor } from './images';
import { Photo } from './photo';
import { play } from './sound';
import { STANCES } from './TeamSetup';
import '../styles/fightercard.css';

export const SPEEDS = [
  { id: 1, label: '1x', ms: 760 },
  { id: 2, label: '2x', ms: 380 },
  { id: 4, label: '4x', ms: 160 },
];

/** Números que sobem do card no evento atual: dano, cura, golpe forte, crítico e erro. */
type Fx = { valor: number; kind: 'dano' | 'cura' | 'forte' | 'critico' | 'erro' };

function effectsOf(e: BattleEvent | undefined): Map<string, Fx> {
  const fx = new Map<string, Fx>();
  if (!e) return fx;
  if (e.tipo === 'ataque') fx.set(e.alvo, hitFx(e, e.dano, e.golpeForte));
  if (e.tipo === 'explosao') e.alvos.forEach((a) => fx.set(a.alvo, hitFx(a, a.dano, false)));
  if (e.tipo === 'cura') fx.set(e.alvo, { valor: e.valor, kind: 'cura' });
  return fx;
}

function hitFx(h: { errou: boolean; critico: boolean }, dano: number, forte: boolean): Fx {
  if (h.errou) return { valor: 0, kind: 'erro' };
  if (h.critico) return { valor: dano, kind: 'critico' };
  return { valor: dano, kind: forte ? 'forte' : 'dano' };
}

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
  controls?: ReactNode;
}

export function MatchViewer({ ids, teams, inicial, eventos, step, done, live, mine, label, controls }: ViewerProps) {
  const fighters = applyEvents(inicial, eventos, step);
  const names = new Map(inicial.map((f) => [f.uid, f.nome]));
  const nameOf = (uid: string) => names.get(uid) ?? uid;
  const teamName = (side: 0 | 1) => teams[side].nome;
  const shown = eventos.slice(0, step);
  const current = step > 0 ? eventos[step - 1] : undefined;
  const acting = actorOf(current);
  const fx = effectsOf(current);
  const round = [...shown].reverse().find((e) => e.tipo === 'rodada') as Extract<BattleEvent, { tipo: 'rodada' }> | undefined;
  const fim = shown.find((e) => e.tipo === 'fim') as Extract<BattleEvent, { tipo: 'fim' }> | undefined;
  const placar = knockouts(fighters);
  const pv = ([0, 1] as const).map((s) => fighters.filter((f) => f.team === s).reduce((t, f) => t + f.pv, 0));
  const pvMax = ([0, 1] as const).map((s) => fighters.filter((f) => f.team === s).reduce((t, f) => t + f.pvMax, 0));
  const vivos = ([0, 1] as const).map((s) => fighters.filter((f) => f.team === s && f.pv > 0).length);
  const pvPct = pv.map((v, i) => Math.round((100 * v) / Math.max(1, pvMax[i])));
  const lances = shown.filter((e) => e.tipo !== 'rodada').slice(-9).reverse();
  useFightSounds(eventos, step, mine);

  return (
    <section className="viewer" aria-label={`${teamName(0)} x ${teamName(1)}`}>
      <CrowdLights eventos={eventos} step={step} sizes={[teams[0].membros.length, teams[1].membros.length]} />
      <div className="viewer__top">
        <span className="viewer__label">{label}</span>
        <span className="viewer__clock" data-live={(live && !done) || undefined}>
          {done ? 'Encerrada' : step === 0 ? 'Vai começar' : `Turno ${round?.n ?? 1}`}
          {!done && round && round.fadiga > 1 && <span className="viewer__fatigue"> · fadiga +{Math.round((round.fadiga - 1) * 100)}%</span>}
        </span>
        {controls}
      </div>

      <div className="scoreboard">
        {([0, 1] as const).map((s) => (
          <div key={s} className="scoreboard__team" data-side={s}>
            <Avatar id={ids[s]} nome={teams[s].nome} size="md" />
            <span className="scoreboard__name">
              {teams[s].nome}
              {mine === s && <span className="scoreboard__you">você</span>}
            </span>
            <span className="scoreboard__meta">
              {teams[s].formacao ? `${getFormation(teams[s].formacao!).nome} · ` : ''}
              {stanceName(teams[s].postura)}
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

      <div className="arena arena--compact crt">
        <Side side={0} fighters={fighters} acting={acting} fx={fx} step={step} team={teams[0]} />
        <div className="arena__center" aria-hidden="true">
          <span className="arena__label">Turno</span>
          <span className="figure figure--acid arena__round" key={round?.n ?? 0}>
            {String(round?.n ?? 0).padStart(2, '0')}
          </span>
        </div>
        <Side side={1} fighters={fighters} acting={acting} fx={fx} step={step} team={teams[1]} />
        {fim && (
          <div className="stamp stamp--arena" role="status">
            <span className="stamp__word">{fim.vencedor === null ? 'Empate' : 'Vitória'}</span>
            <span className="stamp__detail">{fim.vencedor === null ? 'Ninguém venceu em 20 turnos' : teamName(fim.vencedor)}</span>
          </div>
        )}
      </div>

      <dl className="duel-stats">
        <StatRow label="De pé" a={vivos[0]} b={vivos[1]} />
        <StatRow label="Vida total" a={pvPct[0]} b={pvPct[1]} unit="%" />
      </dl>

      <ol className="feed" aria-live="polite" aria-label="Lance a lance">
        {lances.length === 0 && <li className="feed__row muted">A luta vai começar.</li>}
        {lances.map((e, i) => (
          <li key={shown.length - i} className="feed__row" data-tipo={e.tipo} data-latest={i === 0 || undefined}>
            {describeEvent(e, nameOf, teamName)}
          </li>
        ))}
      </ol>
    </section>
  );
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
  fx: Map<string, Fx>;
  step: number;
  team: TeamInput;
}

/** Um time no campo: trás e frente em colunas, com a frente virada para o centro.
 *  Linha vazia não aparece; a linha com mais cartas ganha mais largura para quebrá-las em duas colunas. */
function Side({ side, fighters, acting, fx, step, team }: SideProps) {
  const mine = fighters.filter((x) => x.team === side);
  const cols = (['tras', 'frente'] as const)
    .map((linha) => ({ linha, items: mine.filter((x) => x.linha === linha) }))
    .filter((col) => col.items.length > 0);
  const ordered = side === 0 ? cols : [...cols].reverse();
  return (
    <section className="arena__side" data-side={side} aria-label={`Time de ${team.nome}`}>
      <div className="arena__cols">
        {ordered.map((col) => (
          <div key={col.linha} className="arena__col" data-linha={col.linha} style={{ flexGrow: col.items.length }}>
            <span className="lane__name">{col.linha === 'frente' ? 'Frente' : 'Trás'}</span>
            <div className="arena__cards">
              {col.items.map((x) => (
                <FighterCard key={x.uid} f={x} acting={acting === x.uid} fx={fx.get(x.uid)} step={step} />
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

/** Carta do lutador: a carta do leilão simplificada (só foto e nome); a raridade muda a carta inteira e a vida fica embaixo. */
function FighterCard({ f, acting, fx, step }: { f: Fighter; acting: boolean; fx?: Fx; step: number }) {
  const ratio = f.pv / f.pvMax;
  const tier = tierOf(f.ovr);
  const src = imageFor(f.charId);
  return (
    <div
      className="fcard"
      data-tier={tier}
      data-classe={f.classe}
      data-side={f.team}
      data-acting={acting || undefined}
      data-hit={(fx && fx.kind !== 'cura' && fx.kind !== 'erro') || undefined}
      data-ko={f.pv === 0 || undefined}
      key={fx ? `hit-${step}` : 'idle'}
    >
      <div className="fcard__card">
        <div className="fcard__in">
          <span className="fcard__art">
            {src ? <Photo src={src} nome={f.nome} /> :<span aria-hidden="true">{initials(f.nome)}</span>}
          </span>
          {PIPS[tier] && (
            <span className="fcard__pips" aria-hidden="true">
              {PIPS[tier]}
            </span>
          )}
          <span className="fcard__name">
            {f.nome}
            <span className="visually-hidden">
              , {CLASSES[f.classe].nome} {TIER_NAME[tier]}
            </span>
          </span>
        </div>
        <span className="fcard__foil" aria-hidden="true" />
        <span className="fcard__shine" aria-hidden="true" />
      </div>
      <span className="hp fcard__hp" role="meter" aria-valuemin={0} aria-valuemax={f.pvMax} aria-valuenow={f.pv} aria-label={`Vida de ${f.nome}`}>
        <span className="hp__fill" style={{ transform: `scaleX(${ratio})` }} />
      </span>
      {fx && (
        <span className="float-up float-up--battle" data-kind={fx.kind} key={`fx-${step}`} aria-hidden="true">
          {fx.kind === 'cura' ? `+${fx.valor}` : fx.kind === 'erro' ? 'Errou' : fx.kind === 'critico' ? `-${fx.valor}!` : `-${fx.valor}`}
        </span>
      )}
      {f.pv === 0 && <span className="ko-mark">K.O.</span>}
    </div>
  );
}
