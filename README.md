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

## Hospedar com Docker (VPS)

O mesmo jogo roda fora da Cloudflare: `server/node.ts` faz o papel do Worker + Durable Object (API, WebSocket, relógio das salas) e serve o `dist`. As salas em andamento ficam em `/data` (volume).

```powershell
docker compose up -d --build   # sobe em http://localhost:3000
docker compose logs -f
```

- **Hostinger:** precisa de uma **VPS** (hospedagem compartilhada não roda Docker nem Node com WebSocket). No Docker Manager da VPS, ou por SSH, clone o repositório e rode o comando acima.
- **HTTPS:** o `docker-compose.yml` traz um serviço Caddy comentado; com um domínio apontando para a VPS ele emite o certificado sozinho.
- **Variáveis:** `PORT` (porta publicada, 3000), `MAX_SALAS` (500). Dentro do container: `DATA_DIR`, `STATIC_DIR`.
- **Sem Docker:** `npm run build && npm run build:server && npm start`.
