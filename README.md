# T-Fight

Jogo de leilão de personagens + batalha RPG automática, para jogar com os amigos no navegador.

Fluxo: escolher formação no mapa, leilão ao vivo, campeonato (com a postura do time) com lutas animadas.
O design e as regras estão em [contexto-jogo-leilao-rpg.md](contexto-jogo-leilao-rpg.md).

## Rodar

```sh
npm install
npm run dev
```

Para jogar online, rode também o servidor das salas (Node, porta 8787) em outro terminal:

```sh
npm run dev:server
```

Abra http://localhost:5173, crie uma sala e mande o link. Para treinar sozinho contra bots, sem servidor: http://localhost:5173/bots (com `?rapido` no endereço, cada lote dura 1,5 s).

## Sugerir personagens

Em `/sugerir` (tem link no início) qualquer pessoa manda nome, foto, classe e nível, vendo quais níveis e classes mais faltam. Em `/admin` (sem link no jogo) você muda o que quiser, aprova ou rejeita, vendo a pirâmide de níveis do pool e de cada classe. Quem é aprovado entra no próximo leilão, sem novo deploy.

Para ligar o painel no seu PC, copie o `.env.example` para `.env`, troque a senha e rode o `npm run dev:server` de novo:

```powershell
Copy-Item .env.example .env
```

Na aba **Editar personagens** dá para mudar qualquer um do pool, até os do código (a mudança fica no banco e pode ser desfeita). Os aprovados ficam em `data/personagens.db` (SQLite, com as fotos). Eles não entram no código nem no git: o painel tem **Baixar backup** (o banco inteiro) e **Baixar CSV** (para colar na planilha). Só funciona no servidor Node; a versão Cloudflare (`npm run dev:cloudflare`) não tem sugestões.

- Testes: `npm test`
- Equilíbrio das batalhas: `npm run simulate`
- Leilão com bots: `npm run simulate:auction`

## Hospedar com Docker / Coolify

O mesmo jogo roda fora da Cloudflare: `server/node.ts` faz o papel do Worker + Durable Object (API, WebSocket, relógio das salas) e serve o `dist`. As salas em andamento ficam em `/data` (JSON), junto com o banco dos personagens sugeridos (`/data/personagens.db`).

**Coolify** (a partir do repositório Git):

1. New Resource → o repositório → Build Pack **Dockerfile** (ou **Docker Compose**, usando o `docker-compose.yml`).
2. Em Dockerfile: **Ports Exposes = 3000** e o domínio em *Domains* (https; o Coolify emite o certificado e repassa o WebSocket).
3. **Persistent Storage:** um *Volume* (não bind mount) com destino `/data`, para as salas e os personagens aprovados sobreviverem a redeploys. Em Compose o volume já está declarado.
4. Variáveis `ADMIN_USUARIO` e `ADMIN_SENHA` (o login do `/admin`; sem as duas, o painel fica desligado).
5. Opcional: variável `MAX_SALAS` (500). O healthcheck (`/healthz`) já vem no Dockerfile.

**Local:**

```powershell
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build   # http://localhost:3000
```

Sem Docker: `npm run build && npm run build:server && npm start`.
