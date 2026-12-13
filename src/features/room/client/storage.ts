// O que o navegador guarda para voltar à partida depois de fechar a aba: o perfil (nome e ícone),
// as credenciais de cada sala e qual foi a última sala aberta.

import type { Credenciais, Perfil } from '../../../shared/protocol';

const K = { perfil: 'tfight:perfil', salas: 'tfight:salas', ultima: 'tfight:ultima' };

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Navegador sem espaço ou em modo privado: segue sem guardar.
  }
}

export const loadPerfil = () => read<Perfil>(K.perfil);
export const savePerfil = (p: Perfil) => write(K.perfil, p);

const salas = () => read<Record<string, Credenciais>>(K.salas) ?? {};

export const loadCred = (code: string): Credenciais | null => salas()[code] ?? null;

/** Guarda as credenciais da sala e marca como a partida atual. */
export function saveCred(code: string, cred: Credenciais) {
  write(K.salas, { ...salas(), [code]: cred });
  write(K.ultima, code);
}

/** Esquece a sala (saiu, foi tirado ou ela acabou). */
export function forgetRoom(code: string) {
  const all = salas();
  delete all[code];
  write(K.salas, all);
  if (read<string>(K.ultima) === code) write(K.ultima, null);
}

/** A última sala em que a pessoa entrou, se ainda tiver as credenciais dela. */
export function lastRoom(): { code: string; cred: Credenciais } | null {
  const code = read<string>(K.ultima);
  const cred = code ? loadCred(code) : null;
  return code && cred ? { code, cred } : null;
}
