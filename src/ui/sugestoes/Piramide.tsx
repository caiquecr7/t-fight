// A pirâmide: o que falta (para quem sugere) e, no painel, como o pool está hoje e como ficaria
// aprovando um personagem. Quanto mais longe da meta, mais forte a cor; é só aviso.

import type { CSSProperties } from 'react';
import { CLASS_IDS, CLASSES, PIRAMIDE, TIER_NAME, TIERS, tierOf, type ClassId, type Tier } from '../../engine/classes';
import type { Character } from '../../engine/characters';
import { fatias, prioridades } from '../../shared/sugestoes';

/** Com uma casa, como na planilha: 10,4% passa da meta de 10% e dá para ver. */
const pct = (x: number) => `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/** A partir desta distância da meta, em pontos percentuais, a cor fica cheia. */
const LONGE = 10;

/** O que a célula precisa para se pintar: de que lado da meta está e com quanta força. */
function desvio(nivel: Tier, valor: number) {
  const pontos = Math.round((valor - PIRAMIDE[nivel]) * 1000) / 10;
  if (!pontos) return {};
  return {
    'data-meta': pontos > 0 ? 'acima' : 'abaixo',
    style: { '--forca': `${Math.min(Math.abs(pontos) / LONGE, 1) * 100}%` } as CSSProperties,
  };
}

function Colunas({ primeira, nivelNovo }: { primeira: string; nivelNovo?: Tier }) {
  return (
    <tr>
      <th scope="col">{primeira}</th>
      {TIERS.map((t) => (
        <th key={t} scope="col" data-novo={t === nivelNovo || undefined}>
          {TIER_NAME[t]} <small>meta {pct(PIRAMIDE[t])}</small>
        </th>
      ))}
      <th scope="col">Total</th>
    </tr>
  );
}

/** O pool inteiro e cada classe: quantidade e porcentagem de cada nível. */
export function PiramideAtual({ pool }: { pool: readonly Character[] }) {
  const linhas: (ClassId | undefined)[] = [undefined, ...CLASS_IDS];
  return (
    <>
      <div className="piramide">
        <table>
          <caption className="visually-hidden">Níveis no pool inteiro e em cada classe</caption>
          <thead>
            <Colunas primeira="Classe" />
          </thead>
          <tbody>
            {linhas.map((classe) => {
              const { total, niveis } = fatias(pool, classe);
              return (
                <tr key={classe ?? 'todas'} data-geral={!classe || undefined}>
                  <th scope="row">{classe ? CLASSES[classe].nome : 'Pool inteiro'}</th>
                  {niveis.map((n) => (
                    <td key={n.nivel} {...desvio(n.nivel, n.pct)}>
                      <strong className="num">{pct(n.pct)}</strong> <span className="num">{n.qtd}</span>
                    </td>
                  ))}
                  <td>
                    <strong className="num">{pct(pool.length ? total / pool.length : 0)}</strong> <span className="num">{total}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="piramide__legenda muted">▲ acima da meta, ▼ abaixo. Quanto mais forte a cor, mais longe.</p>
    </>
  );
}

/** Para quem sugere: o que o jogo mais precisa agora, em ordem. */
export function Prioridades({ pool }: { pool: readonly Character[] }) {
  const { niveis, classes } = prioridades(pool);
  return (
    <section className="prioridades well" aria-labelledby="prioridades-titulo">
      <h2 id="prioridades-titulo">O que mais está faltando</h2>
      <div>
        <h3>Níveis</h3>
        <ol>
          {niveis.map((n) => (
            <li key={n.nivel} data-sobra={n.pct >= PIRAMIDE[n.nivel] || undefined}>
              <strong>{TIER_NAME[n.nivel]}</strong>
              <span className="num">
                {pct(n.pct)} (meta {pct(PIRAMIDE[n.nivel])})
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h3>Classes</h3>
        <ol>
          {classes.map((c) => (
            <li key={c.classe}>
              <strong>{CLASSES[c.classe].nome}</strong>
              <span>
                tem {c.qtd}, falta mais {TIER_NAME[c.nivel]}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Antes → depois no pool inteiro e na classe do personagem, se ele for aprovado assim. */
export function PiramideImpacto({ pool, novo }: { pool: readonly Character[]; novo: Character }) {
  const depois = [...pool, novo];
  const nivelNovo = tierOf(novo.ovr);
  const linhas = [
    { nome: 'Pool inteiro', classe: undefined },
    { nome: CLASSES[novo.classe].nome, classe: novo.classe },
  ];
  return (
    <div className="piramide piramide--impacto">
      <table>
        <caption>Se aprovar assim (antes → depois)</caption>
        <thead>
          <Colunas primeira="Onde" nivelNovo={nivelNovo} />
        </thead>
        <tbody>
          {linhas.map(({ nome, classe }) => {
            const a = fatias(pool, classe);
            const d = fatias(depois, classe);
            return (
              <tr key={nome}>
                <th scope="row">{nome}</th>
                {d.niveis.map((n, i) => (
                  <td key={n.nivel} {...desvio(n.nivel, n.pct)} data-novo={n.nivel === nivelNovo || undefined}>
                    <span className="num">
                      {pct(a.niveis[i].pct)} → <strong>{pct(n.pct)}</strong>
                    </span>{' '}
                    <span className="num">
                      ({a.niveis[i].qtd} → {n.qtd})
                    </span>
                  </td>
                ))}
                <td>
                  <span className="num">
                    {a.total} → <strong>{d.total}</strong>
                  </span>
                </td>
              </tr>
            );
          })}
          <tr>
            <th scope="row">Fatia da classe no pool</th>
            <td colSpan={5}>
              <span className="num">
                {pct(fatias(pool, novo.classe).total / pool.length)} → <strong>{pct(fatias(depois, novo.classe).total / depois.length)}</strong>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
