// Comprar arrastando: segura a carta da loja e solta no banco ou no campo (o clique simples continua comprando).

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { Character } from '../../../core/characters';
import { imageFor } from '../../../ui/images';
import { isPlayerHex } from '../battle/hex';
import type { BuyDestination } from '../economy/economy';
import type { Arena3D } from '../render/Arena3D';

const DRAG_START_PX = 8;

interface Held {
  slotIdx: number;
  char: Character;
  startX: number;
  startY: number;
}

interface Options {
  arenaRef: RefObject<Arena3D | null>;
  shopDockRef: RefObject<HTMLElement | null>;
  /** Na preparação dá para soltar no campo; durante a luta, só no banco. */
  canDeploy: boolean;
  onBuy: (slotIdx: number, dest: BuyDestination) => void;
}

export function useShopDrag(options: Options) {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const [held, setHeld] = useState<Held | null>(null);
  const [dragging, setDragging] = useState(false);
  const ghostRef = useRef<HTMLDivElement>(null);
  const lastPoint = useRef({ x: 0, y: 0 });
  const swallowClick = useRef(false);

  useEffect(() => {
    if (!held) return;
    let moved = false;

    const finish = () => {
      optionsRef.current.arenaRef.current?.setExternalDragHighlight(false);
      optionsRef.current.arenaRef.current?.setHoveredClientPoint(null, null);
      setHeld(null);
      setDragging(false);
      // O clique que o navegador dispara logo após soltar não pode comprar de novo.
      window.setTimeout(() => { swallowClick.current = false; }, 0);
    };

    const move = (e: PointerEvent) => {
      if (e.buttons === 0) { finish(); return; } // soltou fora da janela
      lastPoint.current = { x: e.clientX, y: e.clientY };
      const { arenaRef, canDeploy } = optionsRef.current;
      if (!moved) {
        if (Math.hypot(e.clientX - held.startX, e.clientY - held.startY) < DRAG_START_PX) return;
        moved = true;
        swallowClick.current = true;
        setDragging(true);
        if (canDeploy) arenaRef.current?.setExternalDragHighlight(true);
      }
      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -60%)`;
      }
      arenaRef.current?.setHoveredClientPoint(e.clientX, e.clientY);
    };

    const up = (e: PointerEvent) => {
      const { arenaRef, shopDockRef, canDeploy, onBuy } = optionsRef.current;
      if (moved) {
        const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const benchSlot = under?.closest<HTMLElement>('[data-bench-slot]');
        const overShop = Boolean(under && shopDockRef.current?.contains(under));
        if (benchSlot) {
          onBuy(held.slotIdx, { slot: Number(benchSlot.dataset.benchSlot) });
        } else if (canDeploy && !overShop) {
          const hex = arenaRef.current?.clientPointToHex(e.clientX, e.clientY);
          if (hex && isPlayerHex(hex)) onBuy(held.slotIdx, { hex });
        }
      }
      finish();
    };

    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', finish);
    };
  }, [held]);

  const startDrag = useCallback((e: ReactPointerEvent, slotIdx: number, char: Character) => {
    if (e.button !== 0) return;
    // Toque captura o ponteiro no botão; solta para o soltar valer onde o dedo estiver.
    const target = e.target as Element;
    if (target.hasPointerCapture?.(e.pointerId)) target.releasePointerCapture(e.pointerId);
    lastPoint.current = { x: e.clientX, y: e.clientY };
    setHeld({ slotIdx, char, startX: e.clientX, startY: e.clientY });
  }, []);

  /** true quando o clique veio de um arraste e deve ser ignorado. */
  const wasDrag = useCallback(() => swallowClick.current, []);

  const ghost = dragging && held ? (
    <div
      ref={ghostRef}
      className="tft-drag-ghost"
      style={{ transform: `translate3d(${lastPoint.current.x}px, ${lastPoint.current.y}px, 0) translate(-50%, -60%)` }}
    >
      <img src={imageFor(held.char.id)} alt={held.char.nome} />
      <span>{held.char.nome}</span>
    </div>
  ) : null;

  return { startDrag, wasDrag, ghost };
}
