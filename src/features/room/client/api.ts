// Chamadas HTTP para a API das salas (criar, entrar, ver se existe).

import {
  API,
  type Credenciais,
  type CriarSalaResposta,
  type EntrarResposta,
  type LutaResposta,
  type Perfil,
  type RoomConfig,
  type StatusResposta,
} from '../../../shared/protocol';

async function call<T>(path: string, body?: unknown): Promise<T | { erro: string }> {
  try {
    const r = await fetch(
      path,
      body === undefined
        ? undefined
        : {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          },
    );
    const data = (await r.json().catch(() => null)) as T | { erro: string } | null;
    return data ?? { erro: 'O servidor não respondeu direito. Tente de novo.' };
  } catch {
    return {
      erro: 'Sem conexão com o servidor. Confira a internet e tente de novo.',
    };
  }
}

export const criarSala = (perfil: Perfil, config?: Partial<RoomConfig>) => call<CriarSalaResposta>(API.salas, { perfil, config });

export const entrarSala = (code: string, perfil: Perfil, cred: Credenciais | null) => call<EntrarResposta>(API.entrar(code), { perfil, cred });

export const encerrarSala = (code: string, cred: Credenciais) => call<{ ok: true }>(API.encerrar(code), { cred });

export const statusSala = (code: string) => call<StatusResposta>(API.sala(code));

/** A luta já jogada (para o replay); null se não deu para buscar. */
export async function buscarLuta(code: string, fixtureId: string) {
  const r = await call<LutaResposta>(API.luta(code, fixtureId));
  return 'luta' in r ? r.luta : null;
}
