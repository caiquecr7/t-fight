// Visuais 2D dos itens: ícone (emoji sobre degradê), mini ícones nas cartas do banco e tooltip com efeito + receita.
// O inventário fica no trilho de itens (ItemRail); os equipados aparecem na barra do boneco (Arena3D.applyUnitItems).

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

/**
 * Tooltip principal: SÓ o que o item dá (nome, efeito, piada pequena). Ao lado abre um popup menor com as receitas
 * ("+ B = C" no componente, "Feito de" no combinado). `preview` = prévia ao arrastar um item sobre outro que combina.
 */
export function ItemTooltip({ id, x, y, preview = false, nota, inventario }: { id: ItemId; x: number; y: number; preview?: boolean; nota?: string; inventario?: ReadonlyArray<ItemId> }) {
  const def = ITEMS[id];
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const w = 280;
  const sideW = 300;
  const flip = x + 18 + w + 8 + sideW > vw - 8;
  const left = flip ? Math.max(8, x - w - 18) : x + 18;
  const top = Math.max(8, Math.min(vh - 300, y - 20));
  const sideLeft = flip ? Math.max(8, left - sideW - 8) : left + w + 8;
  // Componente: uma linha por combinado possível (este + outro = resultado)
  const recipes = def.kind === 'base' ? COMBO_ITEM_IDS.filter((c) => (ITEMS[c].recipe as readonly ItemId[] | undefined)?.includes(id)) : [];
  return (
    <>
      <div className="tft-item-tip" data-kind={def.kind} style={{ left, top, width: w }}>
        {preview && <small className="tft-item-tip__pre">Vai virar</small>}
        <div className="tft-item-tip__head">
          <ItemIcon id={id} size={36} />
          <strong>{def.nome}</strong>
        </div>
        <span className="tft-item-tip__desc">{def.desc}</span>
        <em>“{def.piada}”</em>
        {nota && <small className="tft-item-tip__pre">{nota}</small>}
      </div>
      {!preview && (def.recipe || recipes.length > 0) && (
        <div className="tft-item-tip tft-item-tip--side" data-kind={def.kind} style={{ left: sideLeft, top, width: sideW }}>
          {def.recipe && (
            <div className="tft-item-tip__sec">
              <small>Feito de</small>
              <div className="tft-item-tip__line">
                <ItemIcon id={def.recipe[0]} size={26} />
                <span>{ITEMS[def.recipe[0]].nome}</span>
              </div>
              <div className="tft-item-tip__line">
                <b>+</b>
                <ItemIcon id={def.recipe[1]} size={26} />
                <span>{ITEMS[def.recipe[1]].nome}</span>
              </div>
            </div>
          )}
          {recipes.length > 0 && (
            <div className="tft-item-tip__sec">
              <small>Combina com</small>
              {recipes.map((c) => {
                const other = (ITEMS[c].recipe as readonly ItemId[]).find((r) => r !== id) ?? id;
                // Já dá para fazer? (tem o outro componente no inventário; se for o mesmo item, precisa de 2)
                const tem = (inventario ?? []).filter((x) => x === other).length >= (other === id ? 2 : 1);
                return (
                  <div
                    key={c}
                    className="tft-item-tip__recipe"
                    data-pronto={tem || undefined}
                    data-apagado={inventario && !tem ? true : undefined}
                    style={{ '--dica-cor': ITEMS[c].cor } as CSSProperties}
                  >
                    <div className="tft-item-tip__line">
                      <b>+</b>
                      <ItemIcon id={other} size={24} />
                      <span>{ITEMS[other].nome}</span>
                    </div>
                    <div className="tft-item-tip__line tft-item-tip__line--res">
                      <b>=</b>
                      <ItemIcon id={c} size={24} />
                      <span className="tft-item-tip__res">{ITEMS[c].nome}</span>
                    </div>
                    <span className="tft-item-tip__resumo">{ITEMS[c].resumo ?? ITEMS[c].desc}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}
