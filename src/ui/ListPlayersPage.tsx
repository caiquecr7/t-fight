// /list-players: todas as cartas do pool, da maior para a menor OVR, do jeito que aparecem no leilão.
// Não tem link em lugar nenhum do jogo: serve para conferir se as fotos estão bonitas e se nenhum personagem ficou de fora.

import { useMemo } from 'react';
import { TIER_NAME, tierOf, type Tier } from '../engine/classes';
import { POOL, type Character } from '../engine/characters';
import { usePool } from '../online/pool';
import { navigate } from '../online/route';
import { hasLocalImage, imageIds } from './images';
import { LotCard } from './LotCard';
import '../styles/listplayers.css';

const TIER_ORDER: Tier[] = ['lendario', 'raro', 'comum', 'tirica'];

/** OVR maior primeiro; no empate, ordem alfabética. */
const byOvr = (a: Character, b: Character) => b.ovr - a.ovr || a.nome.localeCompare(b.nome, 'pt-BR');

/** Os aprovados sempre têm foto (no servidor); dos do código, precisa existir o arquivo. */
const NO_CODIGO = new Set(POOL.map((c) => c.id));
const faltaFoto = (c: Character) => NO_CODIGO.has(c.id) && !hasLocalImage(c.id);

export function ListPlayersPage() {
  const pool = usePool();
  const { sorted, groups, semFoto, fotosSoltas } = useMemo(() => {
    const sorted = [...pool].sort(byOvr);
    const groups = TIER_ORDER.map((tier) => ({ tier, list: sorted.filter((c) => tierOf(c.ovr) === tier) })).filter((g) => g.list.length > 0);
    const ids = new Set(pool.map((c) => c.id));
    return {
      sorted,
      groups,
      semFoto: sorted.filter(faltaFoto),
      fotosSoltas: imageIds().filter((id) => !ids.has(id)).sort(),
    };
  }, [pool]);

  const rank = new Map(sorted.map((c, i) => [c.id, i + 1]));

  return (
    <>
      <header className="topbar">
        <div className="topbar__inner">
          <button type="button" className="wordmark" onClick={() => navigate('/')} aria-label="T-Fight, voltar para o início">
            T-Fight
          </button>
          <span className="balance__tag">Conferência das cartas</span>
        </div>
      </header>

      <main className="screen listplayers">
        <h1 className="display">Jogadores</h1>
        <p className="lead">
          As {pool.length} cartas do leilão, da maior para a menor OVR. Passe o mouse para inclinar; dois cliques na foto abrem em tela cheia.
        </p>

        <ul className="listplayers__summary" aria-label="Resumo">
          <li>
            <strong className="num">{pool.length}</strong> no pool
          </li>
          <li data-ok={semFoto.length === 0 || undefined} data-warn={semFoto.length > 0 || undefined}>
            <strong className="num">{pool.length - semFoto.length}</strong> com foto
          </li>
          <li data-warn={semFoto.length > 0 || undefined}>
            <strong className="num">{semFoto.length}</strong> sem foto
          </li>
          <li data-warn={fotosSoltas.length > 0 || undefined}>
            <strong className="num">{fotosSoltas.length}</strong> foto sem personagem
          </li>
          {groups.map((g) => (
            <li key={g.tier}>
              <strong className="num">{g.list.length}</strong> {TIER_NAME[g.tier].toLowerCase()}
            </li>
          ))}
        </ul>

        {semFoto.length > 0 && (
          <section className="listplayers__alert" aria-labelledby="lp-semfoto">
            <h2 id="lp-semfoto">Sem foto</h2>
            <p>{semFoto.map((c) => `${c.nome} (${c.id})`).join(' · ')}</p>
          </section>
        )}

        {fotosSoltas.length > 0 && (
          <section className="listplayers__alert" aria-labelledby="lp-soltas">
            <h2 id="lp-soltas">Foto sem personagem no pool</h2>
            <p>Estes arquivos em src/assets/personagens não batem com nenhum id: {fotosSoltas.join(' · ')}</p>
          </section>
        )}

        {groups.map((g) => (
          <section key={g.tier} className="listplayers__group" aria-labelledby={`lp-${g.tier}`}>
            <h2 id={`lp-${g.tier}`} className="listplayers__tier" data-tier={g.tier}>
              {TIER_NAME[g.tier]} <span className="muted num">{g.list.length}</span>
            </h2>
            <ul className="listplayers__grid">
              {g.list.map((c) => (
                <li key={c.id} className="listplayers__item" data-semfoto={faltaFoto(c) || undefined}>
                  <LotCard char={c} still />
                  <p className="listplayers__caption">
                    <span className="num">#{rank.get(c.id)}</span>
                    <code>{c.id}</code>
                    {faltaFoto(c) && <strong>sem foto</strong>}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
