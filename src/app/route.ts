// Rotas do jogo, sem biblioteca: "/" (início), "/s/CÓDIGO" (sala), "/bots" (treino contra bots)
// "/balance" (painel de equilíbrio entre formações e posturas), "/skins" (galeria temporária de teste), "/list-players" (conferência das cartas, sem link no jogo),
// "/sugerir" (sugestão de personagem) e "/admin" (aprovação das sugestões, sem link no jogo).

import { useEffect, useState } from 'react';
import { normalizeCode } from '../shared/protocol';

export type Route = { name: 'inicio' } | { name: 'sala'; code: string } | { name: 'bots' } | { name: 'balance' } | { name: 'skins' } | { name: 'vitrine' } | { name: 'list-players' } | { name: 'sugerir' } | { name: 'admin' } | { name: 'sala-invalida'; text: string };

export function parseRoute(path: string): Route {
  if (path === '/' || path === '') return { name: 'inicio' };
  if (path.replace(/\/$/, '') === '/bots') return { name: 'bots' };
  if (path.replace(/\/$/, '') === '/balance') return { name: 'balance' };
  if (path.replace(/\/$/, '') === '/skins') return { name: 'skins' };
  if (path.replace(/\/$/, '') === '/vitrine') return { name: 'vitrine' };
  if (path.replace(/\/$/, '') === '/list-players') return { name: 'list-players' };
  if (path.replace(/\/$/, '') === '/sugerir') return { name: 'sugerir' };
  if (path.replace(/\/$/, '') === '/admin') return { name: 'admin' };
  const m = path.match(/^\/s\/([^/]+)\/?$/);
  if (m) {
    const code = normalizeCode(decodeURIComponent(m[1]));
    return code ? { name: 'sala', code } : { name: 'sala-invalida', text: m[1] };
  }
  return { name: 'inicio' };
}

/** Estado opcional da navegação (ex.: `{ ficar: true }` para não voltar sozinho para a partida). */
export interface NavState {
  ficar?: boolean;
  returnTo?: string;
}

export function navigate(path: string, opts: { replace?: boolean; state?: NavState } = {}) {
  const state = opts.state ?? null;
  if (opts.replace) history.replaceState(state, '', path);
  else history.pushState(state, '', path);
  window.dispatchEvent(new PopStateEvent('popstate', { state }));
}

export function useRoute(): { route: Route; state: NavState | null } {
  const read = () => ({ route: parseRoute(location.pathname), state: (history.state as NavState | null) ?? null });
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const on = () => setLoc(read());
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return loc;
}
