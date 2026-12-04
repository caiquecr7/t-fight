// Lista os personagens sem imagem em src/assets/personagens. Uso: npm run imagens
import { readdirSync } from 'node:fs';
import { POOL } from '../src/engine/characters';

const have = new Set(readdirSync('src/assets/personagens').map((f) => f.replace(/\.[^.]+$/, '').toLowerCase()));
const missing = POOL.filter((c) => !have.has(c.id));
console.log(`${POOL.length - missing.length} de ${POOL.length} personagens com imagem.`);
if (missing.length) {
  console.log('\nSem imagem (nome do arquivo esperado, sem a extensão):');
  for (const c of missing) console.log(`  ${c.id}    ${c.nome}`);
}
