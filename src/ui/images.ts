// Imagens dos personagens: arquivos em src/assets/personagens/<id>.<ext>, achados na hora do build.
// Quem não tem arquivo veio de uma sugestão aprovada: a foto está no servidor.
// A foto trocada no painel também está lá e vale mais que o arquivo.

import { API_PERSONAGENS } from '../shared/sugestoes';

const files = import.meta.glob('../assets/personagens/*.{png,jpg,jpeg,webp,gif,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const byId = new Map(
  Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase(), url]),
);

let trocadas = new Map<string, number>();

export function usarFotosTrocadas(fotos: Record<string, number> = {}) {
  trocadas = new Map(Object.entries(fotos));
}

export const imageFor = (id: string): string => {
  const versao = trocadas.get(id);
  if (versao !== undefined) return `${API_PERSONAGENS.foto(id)}?v=${versao}`;
  return byId.get(id) ?? API_PERSONAGENS.foto(id);
};

export const hasLocalImage = (id: string): boolean => byId.has(id);

/** Ids de todos os arquivos de foto, para conferir se alguma foto ficou sem personagem no pool. */
export const imageIds = (): string[] => [...byId.keys()];
