// Visuais 2D dos itens: ícone (emoji sobre degradê), mini ícones nas cartas do banco e tooltip com efeito + receita.
// Os itens do inventário flutuam dentro da cena 3D (ver Arena3D.setFloatingItems).

import type { CSSProperties } from 'react';
import { COMBO_ITEM_IDS, ITEMS, type ItemId } from '../battle/items';

/** Cartinha 2D de um item: ícone grande sobre fundo degradê na cor do item. */
export function ItemIcon({ id, size = 40 }: { id: ItemId; size?: number }) {
  const def = ITEMS[id];
  return (
    <span
      className="tft-item-ico"
      data-kind={def.kind}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.58), '--item-cor': def.cor } as CSSProperties}
      aria-hidden="true"
    >
      {def.icone}
    </span>
  );
}

/** Mini ícones dos itens equipados (cartas do banco). */
export function ItemChips({ items, size = 18 }: { items?: ReadonlyArray<ItemId>; size?: number }) {
  if (!items || items.length === 0) return null;
  return (
    <span className="tft-item-chips">
      {items.map((id, i) => (
        <span key={`${id}-${i}`} className="tft-item-chip">
          <ItemIcon id={id} size={size} />
        </span>
      ))}
    </span>
  );
}

/** Tooltip flutuante: nome, efeito, piada e receita (combinado) ou com o que combina (componente). */
export function ItemTooltip({ id, x, y }: { id: ItemId; x: number; y: number }) {
  const def = ITEMS[id];
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const w = 240;
  let left = x + 18;
  if (left + w > vw - 8) left = Math.max(8, x - w - 18);
  const top = Math.max(8, Math.min(vh - 190, y - 20));
  const uses = def.kind === 'base' ? COMBO_ITEM_IDS.filter((c) => ITEMS[c].recipe?.includes(id as never)) : [];
  return (
    <div className="tft-item-tip" data-kind={def.kind} style={{ left, top }}>
      <strong>
        {def.icone} {def.nome}
      </strong>
      {def.recipe && (
        <span className="tft-item-tip__rec">
          {ITEMS[def.recipe[0]].icone} {ITEMS[def.recipe[0]].nome} + {ITEMS[def.recipe[1]].icone} {ITEMS[def.recipe[1]].nome}
        </span>
      )}
      <span>{def.desc}</span>
      {uses.length > 0 && (
        <span className="tft-item-tip__rec">
          Combina: {uses.map((c) => `${ITEMS[ITEMS[c].recipe!.find((r) => r !== id) ?? id].icone} → ${ITEMS[c].icone} ${ITEMS[c].nome}`).join(' · ')}
        </span>
      )}
      <em>“{def.piada}”</em>
    </div>
  );
}
