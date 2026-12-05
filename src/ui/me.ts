// Quem está olhando a tela: o jogador local no treino contra bots, o id do jogador na sala online,
// ou null para quem só assiste. As telas leem daqui em vez de usar um id fixo.

import { createContext, useContext } from 'react';
import { ME } from '../game';

export const MeContext = createContext<string | null>(ME);

export const useMe = () => useContext(MeContext);

/** Lado do jogador na luta (0 ou 1), ou undefined se ele não joga nela. */
export const sideOf = (f: { a: string; b: string }, me: string | null): 0 | 1 | undefined =>
  me === null ? undefined : f.a === me ? 0 : f.b === me ? 1 : undefined;
