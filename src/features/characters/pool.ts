// O pool que o navegador conhece: os personagens do código (com o que o painel mudou) mais os aprovados.
// Sem servidor (ou na versão Cloudflare, que não tem o banco) fica só o do código.

import { useEffect, useState } from 'react';
import { comAjustes, POOL, withExtras, type Character } from '../../core/characters';
import { API_PERSONAGENS, type Mudancas } from '../../shared/sugestoes';
import { usarFotosTrocadas } from '../../ui/images';

let atual: Character[] = POOL;
const ouvintes = new Set<() => void>();

/** O pool mais recente já carregado (para o treino, que monta o leilão no próprio navegador). */
export const getPool = () => atual;

export async function carregarPool() {
  try {
    const r = await fetch(API_PERSONAGENS.personagens);
    if (!r.ok) return;
    const { personagens, ajustes, fotos } = (await r.json()) as { personagens: Character[] } & Mudancas;
    usarFotosTrocadas(fotos);
    atual = withExtras(personagens, comAjustes(ajustes ?? []));
    ouvintes.forEach((avisar) => avisar());
  } catch {
    // segue com o que já tinha
  }
}

export function usePool(): Character[] {
  const [pool, setPool] = useState(atual);
  useEffect(() => {
    const avisar = () => setPool(atual);
    ouvintes.add(avisar);
    avisar();
    void carregarPool();
    return () => void ouvintes.delete(avisar);
  }, []);
  return pool;
}
