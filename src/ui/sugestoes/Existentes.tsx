// Aba do painel com todo mundo que está no pool, filtrado por nível e classe e ordenado por OVR.

import { useState, type ReactNode } from 'react';
import { CLASS_IDS, CLASSES, TIER_NAME, TIERS, tierOf, type ClassId, type Tier } from '../../engine/classes';
import type { Character } from '../../engine/characters';

type Ordem = 'maior' | 'menor';

export function Existentes({ pool, item }: { pool: readonly Character[]; item: (c: Character) => ReactNode }) {
  const [nivel, setNivel] = useState<Tier | ''>('');
  const [classe, setClasse] = useState<ClassId | ''>('');
  const [ordem, setOrdem] = useState<Ordem>('maior');

  const sinal = ordem === 'maior' ? -1 : 1;
  const lista = pool
    .filter((c) => (!nivel || tierOf(c.ovr) === nivel) && (!classe || c.classe === classe))
    .sort((a, b) => sinal * (a.ovr - b.ovr) || a.nome.localeCompare(b.nome, 'pt-BR'));

  return (
    <section aria-labelledby="painel-existentes">
      <h2 id="painel-existentes">
        Personagens <span className="muted num">{lista.length}</span>
      </h2>
      <div className="painel__filtros">
        <div className="field">
          <label htmlFor="filtro-nivel">Nível</label>
          <select id="filtro-nivel" className="input" value={nivel} onChange={(e) => setNivel(e.target.value as Tier | '')}>
            <option value="">Todos</option>
            {TIERS.map((t) => (
              <option key={t} value={t}>
                {TIER_NAME[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="filtro-classe">Classe</label>
          <select id="filtro-classe" className="input" value={classe} onChange={(e) => setClasse(e.target.value as ClassId | '')}>
            <option value="">Todas</option>
            {CLASS_IDS.map((c) => (
              <option key={c} value={c}>
                {CLASSES[c].nome}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="filtro-ordem">Ordem</label>
          <select id="filtro-ordem" className="input" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}>
            <option value="maior">Maior OVR primeiro</option>
            <option value="menor">Menor OVR primeiro</option>
          </select>
        </div>
      </div>
      {!lista.length && <p className="muted">Ninguém com esse nível e essa classe.</p>}
      <ul className="painel__lista">{lista.map(item)}</ul>
    </section>
  );
}
