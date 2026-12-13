// Chamadas HTTP das sugestões e do painel do administrador (o cookie da sessão vai sozinho).

import type { Character } from '../../core/characters';
import { API_PERSONAGENS as API, type EnviarSugestao, type FichaBody, type Painel } from '../../shared/sugestoes';

export type Falha = { erro: string; status: number };

async function pedir<T>(rota: string, method = 'GET', body?: unknown): Promise<T | Falha> {
  try {
    const r = await fetch(rota, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await r.json().catch(() => null)) as (T & { erro?: string }) | null;
    if (r.ok && data) return data;
    return { erro: data?.erro ?? 'O servidor não respondeu direito. Confira se ele está rodando.', status: r.status };
  } catch {
    return { erro: 'Sem conexão com o servidor. Confira a internet e tente de novo.', status: 0 };
  }
}

export const ehFalha = (r: unknown): r is Falha => typeof r === 'object' && r !== null && 'erro' in r;

export const enviarSugestao = (s: EnviarSugestao) => pedir<{ ok: true }>(API.sugestoes, 'POST', s);

export const entrar = (usuario: string, senha: string) => pedir<{ ok: true }>(API.login, 'POST', { usuario, senha });
export const sair = () => pedir<{ ok: true }>(API.sair, 'POST', {});
export const buscarPainel = () => pedir<Painel>(API.painel);
export const aprovar = (id: string, ficha: FichaBody) => pedir<{ personagem: Character }>(API.aprovar(id), 'POST', ficha);
export const rejeitar = (id: string) => pedir<{ ok: true }>(API.sugestao(id), 'DELETE');
export const editar = (id: string, ficha: FichaBody) => pedir<{ personagem: Character }>(API.personagem(id), 'PUT', ficha);
export const remover = (id: string) => pedir<{ ok: true }>(API.personagem(id), 'DELETE');
