// O pool que o navegador conhece: os personagens do código mais os aprovados no servidor.
// Sem servidor (ou na versão Cloudflare, que não tem o banco) fica só o do código.

import { useEffect, useState } from 'react';
import { POOL, withExtras, type Character } from '../engine/characters';
import { API_PERSONAGENS } from '../shared/sugestoes';

let atual: Character[] = POOL;
const ouvintes = new Set<() => void>();

/** O pool mais recente já carregado (para o treino, que monta o leilão no próprio navegador). */
export const getPool = () => atual;

async function carregar() {
  try {
    const r = await fetch(API_PERSONAGENS.personagens);
    if (!r.ok) return;
    const { personagens } = (await r.json()) as { personagens: Character[] };
    atual = withExtras(personagens);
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
    void carregar();
    return () => void ouvintes.delete(avisar);
  }, []);
  return pool;
}
