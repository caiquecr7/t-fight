// npm run dev:server: o servidor Node na porta 8787, para o Vite repassar /api (o jogo em si vem do Vite).
// Lê o arquivo .env, se houver (copie o .env.example) para ligar o painel /admin.

import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
process.env.PORT ??= '8787';
process.env.HOST ??= '127.0.0.1';
await import('./node');
