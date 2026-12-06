// /balance: matriz de equilíbrio entre formações e posturas, calculada aqui no navegador com o mesmo motor do jogo.
// Em desenvolvimento, ao salvar qualquer arquivo do motor (battle.ts, formations.ts...) a página recarrega e recalcula.

import { useEffect, useState, type CSSProperties } from 'react';
import {
  AMPLITUDE_MAX,
  META,
  OVR_RANGE,
  amplitudes,
  createMatrixSimulation,
  mostLopsided,
  outOfMeta,
  type BalanceResult,
} from '../engine/balance';
import { RULES, type Stance } from '../engine/battle';
import { compositionText, formationsFor, type TeamSize } from '../engine/formations';
import { navigate } from '../online/route';

const GAMES_OPTIONS = [200, 500, 1000, 2000];
const SIZES: TeamSize[] = [3, 5];
/** Distância de 50% em que a cor chega ao máximo (25% e 75% = cor cheia). */
const HEAT_RANGE = 0.25;
const STANCE_LETTER: Record<Stance, string> = { agressiva: 'A', equilibrada: 'E', defensiva: 'D' };

/**
 * Em desenvolvimento, mudar o motor (battle.ts, formations.ts...) recarrega a página inteira. A troca "a quente" de módulos deixaria
 * a simulação rodando com uma cópia antiga do motor e mostraria números que não são os das regras novas.
 * O Vite só informa quais módulos aceitam a troca, não qual arquivo mudou: se esta tela está na lista, algo que ela usa mudou.
 */
if (import.meta.hot) {
  import.meta.hot.on('vite:beforeUpdate', ({ updates }) => {
    if (updates.some((u) => u.path.endsWith('/ui/BalancePage.tsx'))) location.reload();
  });
}

const STORAGE_KEY = 't-fight:balance';

/** Tamanho e número de lutas escolhidos ficam na sessão, para sobreviver ao recarregamento. */
function loadSettings(): { size: TeamSize; games: number } {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
    return { size: s.size === 3 ? 3 : 5, games: GAMES_OPTIONS.includes(s.games) ? s.games : 500 };
  } catch {
    return { size: 5, games: 500 };
  }
}

const META_TEXT = `${Math.round(META.min * 100)}–${Math.round(META.max * 100)}%`;
const AMPLITUDE_TEXT = Math.round(AMPLITUDE_MAX * 100);

const fmt = (x: number) => (x * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const seconds = (ms: number) => (ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Cor da célula: quanto mais longe de 50%, mais forte (verde ganha, vermelho perde). */
function heat(wr: number): CSSProperties | undefined {
  if (Number.isNaN(wr)) return undefined;
  const d = Math.max(-1, Math.min(1, (wr - 0.5) / HEAT_RANGE));
  const alpha = (Math.abs(d) * 0.85).toFixed(3);
  return { background: d >= 0 ? `oklch(50% 0.14 150 / ${alpha})` : `oklch(50% 0.18 27 / ${alpha})` };
}

export function BalancePage() {
  const [size, setSize] = useState<TeamSize>(() => loadSettings().size);
  const [games, setGames] = useState(() => loadSettings().games);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<BalanceResult | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sim = createMatrixSimulation(size, games);
    const t0 = performance.now();
    setResult(sim.result());
    setElapsed(null);
    (async () => {
      while (!sim.done) {
        // Joga pares por ~40 ms e devolve o controle ao navegador, para a página não travar.
        const until = performance.now() + 40;
        while (!sim.done && performance.now() < until) sim.step();
        if (cancelled) return;
        setResult(sim.result());
        await new Promise((r) => setTimeout(r, 0));
        if (cancelled) return;
      }
      setElapsed(performance.now() - t0);
    })();
    return () => {
      cancelled = true;
    };
  }, [size, games, run]);

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ size, games }));
  }, [size, games]);

  return (
    <>
      <header className="topbar">
        <div className="topbar__inner">
          <button type="button" className="wordmark" onClick={() => navigate('/')} aria-label="T-Fight, voltar para o início">
            T-Fight
          </button>
          <span className="balance__tag">Painel de equilíbrio</span>
        </div>
      </header>

      <main className="screen balance">
        <h1 className="display">Equilíbrio</h1>
        <p className="lead">
          Cada formação com cada postura contra todas as outras. Cada célula é a chance de vitória da <strong>linha</strong> contra a{' '}
          <strong>coluna</strong>. Um confronto desigual é normal; o problema é uma combinação que vence a maioria das outras.
        </p>

        <div className="balance__controls">
          <fieldset className="segmented segmented--small" aria-label="Tamanho do time">
            {SIZES.map((s) => (
              <label key={s} className="segmented__option">
                <input type="radio" name="tamanho" checked={size === s} onChange={() => setSize(s)} />
                <span>{s} jogadores</span>
              </label>
            ))}
          </fieldset>
          <label className="balance__field">
            <span>Lutas por par</span>
            <select className="input input--small" value={games} onChange={(e) => setGames(Number(e.target.value))}>
              {GAMES_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn--secondary" onClick={() => setRun((n) => n + 1)}>
            Recalcular
          </button>
          <Status result={result} elapsed={elapsed} />
        </div>

        {result && <Matrix result={result} />}

        <Legend />

        {result?.complete && <Summary result={result} />}

        <Rules size={size} />
        {import.meta.env.DEV && (
          <p className="muted balance__dev">Modo desenvolvimento: ao salvar um arquivo do motor, esta página recarrega e recalcula sozinha.</p>
        )}
      </main>
    </>
  );
}

function Status({ result, elapsed }: { result: BalanceResult | null; elapsed: number | null }) {
  if (!result) return null;
  if (!result.complete) {
    return (
      <div className="balance__status" role="status">
        <progress value={result.playedPairs} max={result.totalPairs} aria-label="Progresso da simulação" />
        <span>
          Calculando… {result.playedPairs}/{result.totalPairs} pares
        </span>
      </div>
    );
  }
  return (
    <p className="balance__status" role="status">
      Pronto{elapsed !== null && ` em ${seconds(elapsed)} s`} · {result.games} lutas por par · OVR {OVR_RANGE.min} a {OVR_RANGE.max}
    </p>
  );
}

function Matrix({ result }: { result: BalanceResult }) {
  const { variants, win, avg } = result;
  const formations = [...new Set(variants.map((v) => v.formation))];
  return (
    <div className="balance__scroll" tabIndex={0} role="region" aria-label="Matriz de equilíbrio, role para os lados se precisar">
      <table className="balance__table">
        <caption className="visually-hidden">Chance de vitória (%) da combinação da linha contra a da coluna</caption>
        <thead>
          <tr>
            <th rowSpan={2} colSpan={2} scope="col" className="balance__corner">
              Linha vence coluna (%)
            </th>
            {formations.map((f) => (
              <th key={f.id} colSpan={3} scope="colgroup" className="balance__group">
                {f.nome}
              </th>
            ))}
            <th rowSpan={2} scope="col" className="balance__avg-head">
              Média
            </th>
          </tr>
          <tr>
            {variants.map((v) => (
              <th key={v.label} scope="col" className="balance__stance-head" title={v.label} data-first={v.stance === 'agressiva' || undefined}>
                <span aria-hidden="true">{STANCE_LETTER[v.stance]}</span>
                <span className="visually-hidden">{v.label}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {variants.map((row, i) => (
            <tr key={row.label}>
              {row.stance === 'agressiva' && (
                <th rowSpan={3} scope="rowgroup" className="balance__rowgroup">
                  {row.formation.nome}
                </th>
              )}
              <th scope="row" className="balance__rowhead" data-first={row.stance === 'agressiva' || undefined}>
                {row.stance}
              </th>
              {variants.map((col, j) => {
                const wr = win[i][j];
                const first = col.stance === 'agressiva' || undefined;
                if (i === j) {
                  return (
                    <td key={col.label} className="balance__cell balance__cell--self" data-first={first}>
                      <span aria-hidden="true">–</span>
                      <span className="visually-hidden">mesma combinação</span>
                    </td>
                  );
                }
                return (
                  <td
                    key={col.label}
                    className="balance__cell num"
                    data-first={first}
                    style={heat(wr)}
                    title={Number.isNaN(wr) ? undefined : `${row.label} contra ${col.label}: ${fmt(wr)}%`}
                  >
                    {Number.isNaN(wr) ? <span className="muted">·</span> : fmt(wr)}
                  </td>
                );
              })}
              <td className="balance__cell balance__avg num" style={heat(avg[i])} data-flag={result.complete && outOfMeta(avg[i]) ? 'fora' : undefined}>
                {Number.isNaN(avg[i]) ? '' : fmt(avg[i])}
                {result.complete && outOfMeta(avg[i]) && <span className="visually-hidden"> (fora da meta)</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Legend() {
  return (
    <div className="balance__legend" aria-label="Legenda das cores">
      <span>Perde (≤ 25%)</span>
      <span className="balance__legend-bar" aria-hidden="true" />
      <span>Ganha (≥ 75%)</span>
      <span className="muted">Quanto mais forte a cor, mais longe de 50%. A média marcada com borda está fora de {META_TEXT}.</span>
    </div>
  );
}

function Summary({ result }: { result: BalanceResult }) {
  const { variants, avg } = result;
  const foraDaMeta = variants.map((v, i) => ({ v, wr: avg[i] })).filter((x) => outOfMeta(x.wr)).sort((a, b) => b.wr - a.wr);
  const amps = amplitudes(result);
  const pares = mostLopsided(result);
  return (
    <div className="balance__panels">
      <section className="balance__panel" aria-labelledby="bal-meta">
        <h2 id="bal-meta">Fora da meta</h2>
        <p className="muted">Média fora de {META_TEXT} contra todas as outras.</p>
        {foraDaMeta.length === 0 ? (
          <p>Nenhuma combinação.</p>
        ) : (
          <ul className="balance__list">
            {foraDaMeta.map(({ v, wr }) => (
              <li key={v.label}>
                <span>{v.label}</span>
                <strong className="num">{fmt(wr)}%</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="balance__panel" aria-labelledby="bal-amp">
        <h2 id="bal-amp">A postura decide?</h2>
        <p className="muted">Diferença entre a melhor e a pior postura de cada formação. Acima de {AMPLITUDE_TEXT} pontos é um alerta.</p>
        <ul className="balance__list">
          {amps.map((a) => (
            <li key={a.formation.id} data-flag={a.spread > AMPLITUDE_MAX ? 'fora' : undefined}>
              <span>{a.formation.nome}</span>
              <strong className="num">{fmt(a.spread)} pts</strong>
            </li>
          ))}
        </ul>
      </section>

      <section className="balance__panel" aria-labelledby="bal-pares">
        <h2 id="bal-pares">Confrontos mais desiguais</h2>
        <p className="muted">Normal existir. Só preocupa se a mesma combinação aparecer vencendo quase todas.</p>
        <ul className="balance__list">
          {pares.map((p) => {
            const winner = p.wr >= 0.5 ? p.i : p.j;
            const loser = p.wr >= 0.5 ? p.j : p.i;
            return (
              <li key={`${p.i}-${p.j}`}>
                <span>
                  {variants[winner].label} <span className="muted">vence</span> {variants[loser].label}
                </span>
                <strong className="num">{fmt(Math.max(p.wr, 1 - p.wr))}%</strong>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Rules({ size }: { size: TeamSize }) {
  const stances = Object.entries(RULES.stance) as [Stance, { dealt: number; taken: number }][];
  return (
    <section className="balance__rules" aria-labelledby="bal-regras">
      <h2 id="bal-regras">O que está sendo testado</h2>
      <div className="balance__rules-grid">
        <div>
          <h3>Formações de {size}</h3>
          <ul className="balance__list">
            {formationsFor(size).map((f) => (
              <li key={f.id}>
                <span>{f.nome}</span>
                <span className="muted">{compositionText(f)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Posturas (dano causado / recebido)</h3>
          <ul className="balance__list">
            {stances.map(([nome, r]) => (
              <li key={nome}>
                <span>{nome}</span>
                <span className="num muted">
                  ×{r.dealt.toLocaleString('pt-BR')} / ×{r.taken.toLocaleString('pt-BR')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
