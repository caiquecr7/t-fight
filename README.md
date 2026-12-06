# T-Fight

Jogo de leilão de personagens + batalha RPG automática, para jogar com os amigos no navegador.

Fluxo: escolher formação no mapa, leilão ao vivo, campeonato (com a postura do time) com lutas animadas.
O design e as regras estão em [contexto-jogo-leilao-rpg.md](contexto-jogo-leilao-rpg.md).

## Rodar

```sh
npm install
npm run dev
```

Para jogar online, rode também o servidor das salas em outro terminal:

```sh
npm run dev:server
```

Abra http://localhost:5173, crie uma sala e mande o link. Para treinar sozinho contra bots, sem servidor: http://localhost:5173/bots (com `?rapido` no endereço, cada lote dura 1,5 s).

- Testes: `npm test`
- Equilíbrio das batalhas: `npm run simulate`
- Leilão com bots: `npm run simulate:auction`

## Hospedar com Docker / Coolify

O mesmo jogo roda fora da Cloudflare: `server/node.ts` faz o papel do Worker + Durable Object (API, WebSocket, relógio das salas) e serve o `dist`. As salas em andamento ficam em `/data` (JSON).

**Coolify** (a partir do repositório Git):

1. New Resource → o repositório → Build Pack **Dockerfile** (ou **Docker Compose**, usando o `docker-compose.yml`).
2. Em Dockerfile: **Ports Exposes = 3000** e o domínio em *Domains* (https; o Coolify emite o certificado e repassa o WebSocket).
3. **Persistent Storage:** um *Volume* (não bind mount) com destino `/data`, para as salas sobreviverem a redeploys. Em Compose o volume já está declarado.
4. Opcional: variável `MAX_SALAS` (500). O healthcheck (`/healthz`) já vem no Dockerfile.

**Local:**

```powershell
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build   # http://localhost:3000
```

Sem Docker: `npm run build && npm run build:server && npm start`.
