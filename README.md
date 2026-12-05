# T-Fight

Jogo de leilão de personagens + batalha RPG automática, para jogar com os amigos no navegador.

Fluxo: escolher formação no mapa, leilão ao vivo, montar o time, campeonato com lutas animadas.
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
