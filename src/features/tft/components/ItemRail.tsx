// Trilho de itens (canto inferior esquerdo, estilo banco de itens do TFT do LoL): slots quadrados com o ícone do item.
// Arraste um item para um boneco (campo/banco) para equipar ou sobre outro item para combinar.
// Sem texto: o tooltip curto e o popup de receitas vêm do pai (onHover / onPreview).

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { combineItems, willTransform, ITEM_INVENTORY_MAX, ITEMS, type ItemId } from '../battle/items';
import { ItemIcon } from './ItemVisuals';

interface Props {
  items: ReadonlyArray<ItemId>;
  /** Só dá para arrastar na preparação (e fora da espionagem). */
  enabled: boolean;
  /** Devolve o uid da carta (campo ou banco) sob o ponteiro, ou null. */
  resolveUnitAt: (clientX: number, clientY: number) => string | null;
  onEquip: (itemIdx: number, uid: string) => void;
  onCombine: (a: number, b: number) => void;
  /** Mouse sobre um item (tooltip curto); null ao sair. */
  onHover?: (id: ItemId | null, clientX: number, clientY: number) => void;
  /** Arrastando sobre um item que combina: prévia do resultado; null ao sair. */
  onPreview?: (combo: ItemId | null, clientX: number, clientY: number) => void;
  /** Destaque do hexágono sob o ponteiro durante o arraste. */
  onDragPoint?: (clientX: number | null, clientY: number | null) => void;
}

export function ItemRail({ items, enabled, resolveUnitAt, onEquip, onCombine, onHover, onPreview, onDragPoint }: Props) {
  const [dragging, setDragging] = useState<{ idx: number; x: number; y: number } | null>(null);
  const [dragState, setDragState] = useState<'idle' | 'equip' | 'combine'>('idle');
  const [dragComboName, setDragComboName] = useState<string | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState(-1); // slot sob o mouse: destaca os que combinam com ele
  // Callbacks sempre frescos sem reiniciar o arraste a cada render do pai
  const cbRef = useRef({ resolveUnitAt, onEquip, onCombine, onPreview, onDragPoint, items });
  cbRef.current = { resolveUnitAt, onEquip, onCombine, onPreview, onDragPoint, items };

  useEffect(() => {
    if (!dragging) return;
    const idx = dragging.idx;
    const dragId = cbRef.current.items[idx];
    let raf = false;
    let lx = dragging.x;
    let ly = dragging.y;
    let prevX = lx;
    let tilt = 0;
    let previewIdx = -1;
    let curState: 'idle' | 'equip' | 'combine' = 'idle';
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'grabbing';

    const overSlot = (x: number, y: number): number => {
      const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-item-idx]');
      return el ? Number(el.dataset.itemIdx) : -1;
    };
    const flush = () => {
      raf = false;
      const vx = lx - prevX;
      prevX = lx;
      const targetTilt = Math.max(-14, Math.min(14, vx * 0.55));
      tilt = tilt * 0.55 + targetTilt * 0.45;
      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${lx}px, ${ly}px, 0) translate(-50%, -50%) rotate(${tilt.toFixed(1)}deg)`;
      }
      cbRef.current.onDragPoint?.(lx, ly);
      // Prévia do combinado ao passar sobre um item que combina (avisa só quando muda o alvo)
      const o = overSlot(lx, ly);
      const combo = o >= 0 && o !== idx && dragId ? combineItems(dragId, cbRef.current.items[o]) : null;
      const transform = o >= 0 && o !== idx && dragId ? willTransform(dragId, cbRef.current.items[o]) : false;
      const next = combo ? o : -1;
      if (next !== previewIdx) {
        previewIdx = next;
        cbRef.current.onPreview?.(combo, lx, ly);
      }
      let nextState: 'idle' | 'equip' | 'combine' = 'idle';
      if (combo || transform) {
        nextState = 'combine';
      } else if (o < 0 && dragId !== 'arquitetosco' && cbRef.current.resolveUnitAt(lx, ly)) {
        nextState = 'equip';
      }
      if (nextState !== curState) {
        curState = nextState;
        setDragState(nextState);
        setDragComboName(combo ? ITEMS[combo].nome : transform ? '📐 Transformar!' : null);
      }
    };
    const onMove = (e: PointerEvent) => {
      lx = e.clientX;
      ly = e.clientY;
      if (!raf) {
        raf = true;
        window.requestAnimationFrame(flush);
      }
    };
    const finish = (e: PointerEvent | null) => {
      const cb = cbRef.current;
      document.body.style.cursor = prevCursor;
      cb.onDragPoint?.(null, null);
      cb.onPreview?.(null, 0, 0);
      setDragging(null);
      setDragState('idle');
      setDragComboName(null);
      if (!e) return;
      const o = overSlot(e.clientX, e.clientY);
      if (o >= 0) {
        if (o !== idx) cb.onCombine(idx, o);
        return;
      }
      const uid = dragId === 'arquitetosco' ? null : cb.resolveUnitAt(e.clientX, e.clientY);
      if (uid) cb.onEquip(idx, uid);
    };
    const onUp = (e: PointerEvent) => finish(e);
    const onCancel = () => finish(null);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      document.body.style.cursor = prevCursor;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [dragging?.idx]); // eslint-disable-line react-hooks/exhaustive-deps

  const dragId = dragging ? items[dragging.idx] : null;
  // Detecta se já há algum par combinável na mochila para destacar sutilmente o cabeçalho
  let hasComboReady = false;
  for (let i = 0; i < items.length && !hasComboReady; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (combineItems(items[i], items[j])) {
        hasComboReady = true;
        break;
      }
    }
  }
  return (
    <div className="tft-itemrail" aria-label="Itens" data-locked={!enabled || undefined} data-ready={hasComboReady || undefined}>
      <div className="tft-itemrail__head">
        <span className="tft-itemrail__label">FORJA</span>
        <span className="tft-itemrail__count">
          {items.length}/{ITEM_INVENTORY_MAX}
        </span>
      </div>
      {hasComboReady && enabled && <div className="tft-itemrail__hint">✨ Arraste p/ combinar</div>}
      <div className="tft-itemrail__grid">
        {Array.from({ length: ITEM_INVENTORY_MAX }, (_, i) => {
          const id = items[i];
          if (!id) return <div key={`vazio-${i}`} className="tft-itemrail__slot" data-empty />;
          const combina = Boolean(dragging && dragId && i !== dragging.idx && (combineItems(dragId, id) || willTransform(dragId, id)));
          const hoverId = !dragging && hoverIdx >= 0 ? items[hoverIdx] : undefined;
          const dica = hoverId && i !== hoverIdx ? combineItems(hoverId, id) : null;
          return (
            <div
              key={`${id}-${i}`}
              className="tft-itemrail__slot"
              data-item-idx={i}
              data-kind={ITEMS[id].kind}
              data-duplo={ITEMS[id].duplo || undefined}
              data-dragging={dragging?.idx === i || undefined}
              data-combina={combina || undefined}
              data-dica={dica ? true : undefined}
              style={{ '--item-cor': ITEMS[id].cor, ...(dica ? { '--dica-cor': ITEMS[dica].cor } : {}) } as CSSProperties}
              onMouseEnter={(e) => {
                if (!dragging) {
                  setHoverIdx(i);
                  onHover?.(id, e.clientX, e.clientY);
                }
              }}
              onMouseLeave={() => {
                setHoverIdx(-1);
                onHover?.(null, 0, 0);
              }}
              onPointerDown={(e) => {
                if (!enabled || e.button !== 0) return;
                e.preventDefault();
                onHover?.(null, 0, 0);
                setHoverIdx(-1);
                setDragging({ idx: i, x: e.clientX, y: e.clientY });
              }}
            >
              <ItemIcon id={id} size={46} />
            </div>
          );
        })}
      </div>
      {dragging &&
        dragId &&
        createPortal(
          <div
            ref={ghostRef}
            className="tft-item-ghost"
            data-state={dragState}
            style={
              {
                transform: `translate3d(${dragging.x}px, ${dragging.y}px, 0) translate(-50%, -50%)`,
                '--item-cor': ITEMS[dragId].cor,
              } as CSSProperties
            }
          >
            <div className="tft-item-ghost__aura" />
            <ItemIcon id={dragId} size={64} />
            <span className="tft-item-ghost__tag">
              {dragState === 'combine'
                ? `✨ ${dragComboName ?? 'Combinar!'}`
                : dragState === 'equip'
                  ? dragId === 'duplicador_duplo'
                    ? '🧬 Solte p/ clonar x2!'
                    : dragId === 'duplicador'
                      ? '🧬 Solte p/ clonar!'
                      : dragId === 'removedor'
                        ? '🧲 Solte p/ remover itens'
                        : dragId === 'reforjador'
                          ? '🎲 Solte p/ reforjar itens'
                          : '✓ Solte p/ equipar'
                  : ITEMS[dragId].nome}
            </span>
          </div>,
          document.body,
        )}
    </div>
  );
}
