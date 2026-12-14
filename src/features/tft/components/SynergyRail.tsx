// Trilho de sinergias: emblemas hexagonais compactos (um por classe) na lateral esquerda.
// Ao passar o mouse, desliza um painel translúcido com bônus, degraus, contagem e dicas.

import { useMemo } from 'react';
import type { Character } from '../../../core/characters';
import { CLASSES, CLASS_IDS, type ClassId } from '../../../core/classes';
import { ClassIcon } from '../../../ui/battleFx';
import { imageFor } from '../../../ui/images';
import { SYNERGY_INFO } from '../battle/types';

interface Props {
  /** Peças no tabuleiro (as que contam para a sinergia). */
  board: ReadonlyArray<{ char: Character }>;
  /** Peças no banco (usadas só para a dica "entra e ativa"). */
  bench?: ReadonlyArray<{ char: Character }>;
  /** Cartas da loja ainda não compradas (dica "compre e ative"). */
  shop?: ReadonlyArray<Character>;
}

type Dica = 'banco' | 'loja' | null;

const NOME_TIER = ['Inativa', 'Bronze', 'Prata', 'Ouro'] as const;

export function SynergyRail({ board, bench = [], shop = [] }: Props) {
  const linhas = useMemo(() => {
    // Personagens únicos por classe no tabuleiro (cópias iguais contam uma vez, como computeSynergies).
    const noCampo = new Map<ClassId, Character[]>();
    const idsCampo = new Set<string>();
    for (const p of board) {
      if (idsCampo.has(p.char.id)) continue;
      idsCampo.add(p.char.id);
      const arr = noCampo.get(p.char.classe) ?? [];
      arr.push(p.char);
      noCampo.set(p.char.classe, arr);
    }
    const idsBanco = new Set(bench.map((p) => p.char.id));
    const out = CLASS_IDS.map((classe) => {
      const info = SYNERGY_INFO[classe];
      const chars = noCampo.get(classe) ?? [];
      const count = chars.length;
      const tier: 0 | 1 | 2 | 3 =
        count >= info.thresholds[2] ? 3 : count >= info.thresholds[1] ? 2 : count >= info.thresholds[0] ? 1 : 0;
      const proximo: number | null = tier < 3 ? ((info.thresholds as readonly number[])[tier] ?? null) : null;
      // Quantos personagens novos (que ainda não estão no campo) do banco / loja somariam à classe.
      const novosBanco = new Set(
        bench.filter((p) => p.char.classe === classe && !idsCampo.has(p.char.id)).map((p) => p.char.id),
      ).size;
      const novosLoja = new Set(
        shop.filter((c) => c.classe === classe && !idsCampo.has(c.id) && !idsBanco.has(c.id)).map((c) => c.id),
      ).size;
      let dica: Dica = null;
      if (proximo !== null) {
        if (novosBanco > 0 && count + novosBanco >= proximo) dica = 'banco';
        else if (novosLoja > 0 && count + novosBanco + novosLoja >= proximo) dica = 'loja';
        else if (novosBanco > 0 && count + 1 >= proximo) dica = 'banco';
        else if (novosLoja > 0 && count + 1 >= proximo) dica = 'loja';
      }
      return { classe, info, chars, count, tier, proximo, dica };
    });
    // Ativas primeiro (maior patamar), depois as com peças, depois as vazias.
    return out.sort((a, b) => b.tier - a.tier || b.count - a.count);
  }, [board, bench, shop]);

  return (
    <div className="tft-synrail" aria-label="Sinergias">
      {linhas.map((l) => {
        const def = CLASSES[l.classe];
        const faltam = l.proximo !== null ? l.proximo - l.count : 0;
        const desc = [l.info.desc1, l.info.desc2, l.info.desc3];
        return (
          <div key={l.classe} className="tft-synrail__item" data-tier={l.tier} data-classe={l.classe} data-vazio={l.count === 0 || undefined}>
            <div className="tft-synrail__emblem" tabIndex={0} aria-label={`${def.nome}: ${l.count} (${NOME_TIER[l.tier]})`}>
              <span className="tft-synrail__glyph">
                <ClassIcon classe={l.classe} />
              </span>
              <span className="tft-synrail__count">{l.count}</span>
              {l.dica && (
                <span className="tft-synrail__hint" data-dica={l.dica} title={l.dica === 'banco' ? 'Um boneco do banco ativa o próximo degrau' : 'Uma carta da loja ativa o próximo degrau'}>
                  +
                </span>
              )}
            </div>

            <div className="tft-synrail__pop" role="tooltip">
              <div className="tft-synrail__pop-head">
                <strong>{def.nome}</strong>
                <span className="tft-synrail__tier" data-tier={l.tier}>
                  {NOME_TIER[l.tier]}
                </span>
              </div>
              <div className="tft-synrail__bonus">
                {l.tier > 0 ? desc[l.tier - 1] : 'Nenhum bônus ativo ainda.'}
              </div>
              <ul className="tft-synrail__steps">
                {l.info.thresholds.map((th, i) => (
                  <li key={th} data-on={l.tier === i + 1 || undefined} data-done={l.tier > i + 1 || undefined}>
                    <b>{th}</b>
                    <span>{desc[i]}</span>
                  </li>
                ))}
              </ul>
              <div className="tft-synrail__prog">
                <span>
                  <b>{l.count}</b>/{l.proximo ?? l.info.thresholds[2]} bonecos
                </span>
                <em>{l.proximo === null ? 'Nível máximo!' : `Faltam ${faltam} para ${l.proximo}`}</em>
              </div>
              {l.dica && (
                <div className="tft-synrail__tip" data-dica={l.dica}>
                  {l.dica === 'banco'
                    ? '⬆ Coloque um boneco do banco no campo para subir de degrau.'
                    : '🛒 Uma carta da loja ajuda a subir de degrau.'}
                </div>
              )}
              {l.chars.length > 0 && (
                <div className="tft-synrail__faces">
                  {l.chars.map((c) => (
                    <img key={c.id} src={imageFor(c.id)} alt={c.nome} title={c.nome} />
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
