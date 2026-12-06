// Imagens dos personagens: arquivos em src/assets/personagens/<id>.<ext>, achados na hora do build.

const files = import.meta.glob('../assets/personagens/*.{png,jpg,jpeg,webp,gif,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const byId = new Map(
  Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase(), url]),
);

export const imageFor = (id: string): string | undefined => byId.get(id);

/** Ids de todos os arquivos de foto, para conferir se alguma foto ficou sem personagem no pool. */
export const imageIds = (): string[] => [...byId.keys()];
