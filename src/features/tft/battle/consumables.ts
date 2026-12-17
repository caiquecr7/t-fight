// Lógica compartilhada (Online + Offline) para os 4 itens consumíveis da Forja:
// - duplicador (1 cópia), duplicador_duplo (2 cópias), removedor (devolve itens), reforjador (sorteia itens).

import { hashSeed, mulberry32 } from '../../../core/rng';
import { normalizarSlotsBanco, resolveAutoMerges, TFT_BENCH_SLOTS, type MergeEvent } from '../economy/economy';
import type { BenchPiece, PlacedPiece } from './engine';
import {
  isConsumableItem,
  ITEM_INVENTORY_MAX,
  reforgeEquippedItems,
  type ConsumableItemId,
  type ItemId,
} from './items';

export interface ConsumableSuccess {
  ok: true;
  board: PlacedPiece[];
  bench: BenchPiece[];
  items: ItemId[];
  merged: MergeEvent[];
  message: string;
}

export type ConsumableResult = ConsumableSuccess | { ok: false; erro: string };

export function applyConsumableItem(opts: {
  consumable: ConsumableItemId;
  itemIdx: number;
  targetUid: string;
  board: readonly PlacedPiece[];
  bench: readonly BenchPiece[];
  items: readonly ItemId[];
  inPrep: boolean;
  uidPrefix: string;
  seed: number;
}): ConsumableResult {
  const { consumable, itemIdx, targetUid, inPrep, uidPrefix, seed } = opts;
  if (!isConsumableItem(consumable)) return { ok: false, erro: 'Item não é consumível.' };
  if (consumable === 'arquitetosco') return { ok: false, erro: 'O Arquitetosco é usado em cima de um item da sua bolsa.' };

  const boardCopy = opts.board.map((p) => ({ ...p, items: p.items ? p.items.slice() : undefined }));
  const benchCopy = opts.bench.map((b) => ({ ...b, items: b.items ? b.items.slice() : undefined }));
  const onBoard = boardCopy.find((p) => p.uid === targetUid);
  const onBench = onBoard ? undefined : benchCopy.find((b) => b.uid === targetUid);
  const target = onBoard ?? onBench;
  if (!target) return { ok: false, erro: 'Carta não encontrada.' };

  const nextItems = opts.items.filter((_, i) => i !== itemIdx);

  if (consumable === 'duplicador' || consumable === 'duplicador_duplo') {
    const count = consumable === 'duplicador_duplo' ? 2 : 1;
    const clones: BenchPiece[] = Array.from({ length: count }, (_, k) => ({
      uid: `${uidPrefix}-dup-${target.char.id}-${seed}-${k}`,
      char: target.char,
      stars: 0,
      progress: 0,
    }));

    if (inPrep) {
      const merged = resolveAutoMerges(boardCopy, [...benchCopy, ...clones]);
      if (merged.bench.length > TFT_BENCH_SLOTS) {
        return {
          ok: false,
          erro:
            count === 2
              ? 'Precisa de 2 espaços livres no banco (ou fusão imediata)!'
              : 'Banco lotado! Libere 1 espaço para clonar esta carta.',
        };
      }
      return {
        ok: true,
        board: merged.board,
        bench: normalizarSlotsBanco(merged.bench),
        items: [...nextItems, ...merged.spill],
        merged: merged.merged,
        message:
          count === 2
            ? `🧬 Duplicador Duplo: +2 cópias de ${target.char.nome}!`
            : `🧬 Duplicador: +1 cópia de ${target.char.nome}!`,
      };
    }

    // Durante combate: não altera o tabuleiro em luta; coloca no banco (e funde se a carta não estiver no campo)
    const charOnBoard = boardCopy.some((x) => x.char.id === target.char.id);
    if (charOnBoard) {
      if (benchCopy.length + count > TFT_BENCH_SLOTS) {
        return {
          ok: false,
          erro: count === 2 ? 'Precisa de 2 espaços livres no banco!' : 'Banco lotado!',
        };
      }
      return {
        ok: true,
        board: boardCopy,
        bench: normalizarSlotsBanco([...benchCopy, ...clones]),
        items: nextItems,
        merged: [],
        message:
          count === 2
            ? `🧬 +2 cópias de ${target.char.nome} enviadas ao banco!`
            : `🧬 +1 cópia de ${target.char.nome} enviada ao banco!`,
      };
    }

    const merged = resolveAutoMerges([], [...benchCopy, ...clones]);
    if (merged.bench.length > TFT_BENCH_SLOTS) {
      return {
        ok: false,
        erro: count === 2 ? 'Precisa de 2 espaços livres no banco!' : 'Banco lotado!',
      };
    }
    return {
      ok: true,
      board: boardCopy,
      bench: normalizarSlotsBanco(merged.bench),
      items: [...nextItems, ...merged.spill],
      merged: merged.merged,
      message:
        count === 2
          ? `🧬 Duplicador Duplo: +2 cópias de ${target.char.nome}!`
          : `🧬 Duplicador: +1 cópia de ${target.char.nome}!`,
    };
  }

  if (consumable === 'removedor') {
    const equipped = target.items ?? [];
    if (equipped.length === 0) {
      return { ok: false, erro: `${target.char.nome} não tem itens equipados.` };
    }
    if (nextItems.length + equipped.length > ITEM_INVENTORY_MAX) {
      return { ok: false, erro: 'Forja sem espaço suficiente para receber os itens de volta!' };
    }
    target.items = [];
    nextItems.push(...equipped);
    return {
      ok: true,
      board: boardCopy,
      bench: normalizarSlotsBanco(benchCopy),
      items: nextItems,
      merged: [],
      message: `🧲 ${equipped.length} ${equipped.length === 1 ? 'item devolvido' : 'itens devolvidos'} de ${target.char.nome} para a Forja!`,
    };
  }

  // reforjador
  const equipped = target.items ?? [];
  if (equipped.length === 0) {
    return { ok: false, erro: `${target.char.nome} não tem itens equipados para reforjar.` };
  }
  const rng = mulberry32(hashSeed(`reforge:${seed}:${targetUid}:${equipped.join(',')}`));
  target.items = reforgeEquippedItems(equipped, rng);
  return {
    ok: true,
    board: boardCopy,
    bench: normalizarSlotsBanco(benchCopy),
    items: nextItems,
    merged: [],
    message: `🎲 Itens de ${target.char.nome} reforjados com sucesso!`,
  };
}
