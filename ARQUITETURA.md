# Arquitetura do T-Fight

Guia visual da arquitetura do projeto. Os diagramas são Mermaid (o GitHub, o VS Code e a maioria dos visualizadores de Markdown desenham sozinhos). As regras do jogo estão em [contexto-jogo-leilao-rpg.md](contexto-jogo-leilao-rpg.md); aqui o foco é **como o código está organizado**.

## Sumário

1. [Resumo em 30 segundos](#1-resumo-em-30-segundos)
2. [Visão geral: quem fala com quem](#2-visão-geral-quem-fala-com-quem)
3. [Estilo arquitetural](#3-estilo-arquitetural)
4. [Camadas e regra de dependência](#4-camadas-e-regra-de-dependência)
5. [O ciclo de vida da partida (fases)](#5-o-ciclo-de-vida-da-partida-fases)
6. [Fluxo online: criar e entrar numa sala](#6-fluxo-online-criar-e-entrar-numa-sala)
7. [Fluxo de um comando (ex.: dar um lance)](#7-fluxo-de-um-comando-ex-dar-um-lance)
8. [O relógio da sala](#8-o-relógio-da-sala)
9. [O motor do jogo (engine)](#9-o-motor-do-jogo-engine)
10. [Frontend: um tabuleiro, dois modos](#10-frontend-um-tabuleiro-dois-modos)
11. [Resiliência: o que acontece quando algo cai](#11-resiliência-o-que-acontece-quando-algo-cai)
12. [Mapa de pastas](#12-mapa-de-pastas)
13. [Decisões e trade-offs](#13-decisões-e-trade-offs)
14. [Como testar e rodar cada parte](#14-como-testar-e-rodar-cada-parte)

---

## 1. Resumo em 30 segundos

- **O que é:** jogo de leilão de personagens + batalha RPG automática, jogado no navegador com amigos.
- **Stack:** React 19 + TypeScript + Vite no cliente; Cloudflare Worker + **Durable Objects** no servidor; WebSocket para tempo real. Sem biblioteca de rotas, sem biblioteca de estado. O único banco é um SQLite com os personagens sugeridos, só no servidor Node (Docker/Coolify).
- **Ideia central:** o **servidor manda em tudo** (relógio, saldo, lances, lutas). O navegador só envia *comandos* e desenha a última *view* que recebeu.
- **Segredo da organização:** toda a regra do jogo vive em **funções puras** (`src/engine`), que não sabem de rede, de React nem de relógio. O mesmo código roda no navegador (treino contra bots), no servidor (salas online), nos testes e nos scripts de simulação.

---

## 2. Visão geral: quem fala com quem

```mermaid
flowchart LR
    subgraph NAV["Navegador (SPA React)"]
        UI["Telas React<br/>src/ui"]
        ONL["Cliente online<br/>src/online"]
        ENG_C["Engine<br/>(só no modo treino)"]
        UI --> ONL
        UI --> ENG_C
    end

    subgraph CF["Cloudflare"]
        W["Worker<br/>worker/index.ts<br/>roteia /api/*"]
        ASSETS[("Assets estáticos<br/>dist/ gerado pelo Vite")]
        subgraph DO["Durable Object SalaDO<br/>1 instância por sala"]
            SALA["worker/sala.ts<br/>rede, relógio, persistência"]
            ROOM["Room<br/>src/server/room.ts<br/>regras da sala"]
            ENG_S["Engine<br/>src/engine"]
            SALA --> ROOM --> ENG_S
        end
        STORE[("Storage do DO<br/>estado da sala em JSON")]
        W -->|"RPC: criar, entrar,<br/>status, luta"| SALA
        W -->|"upgrade WebSocket"| SALA
        SALA <--> STORE
    end

    ONL -->|"HTTP POST/GET"| W
    ONL <-->|"WebSocket: cmd ⇄ estado"| W
    NAV -->|"GET / e /s/CODIGO"| ASSETS
    PROTO{{"src/shared/protocol.ts<br/>contrato único"}}
    ONL -.usa.-> PROTO
    W -.usa.-> PROTO
    SALA -.usa.-> PROTO
```

**Como ler:** o navegador baixa o jogo como arquivos estáticos. Para jogar online, ele conversa com o Worker por HTTP (criar/entrar) e depois mantém um WebSocket aberto com o **Durable Object da sala**. Cada sala é uma instância isolada e com estado próprio, identificada pelo código de 6 letras (`idFromName(code)`: mesmo código, sempre a mesma sala).

---

## 3. Estilo arquitetural

O projeto combina quatro ideias que se reforçam. Nenhuma é um framework: são decisões de organização.

```mermaid
flowchart TB
    A["<b>1. Núcleo funcional, casca imperativa</b><br/>Regras = funções puras sem I/O.<br/>Rede, relógio e disco ficam na borda."]
    B["<b>2. Servidor autoritativo</b><br/>Cliente 'burro': envia comandos,<br/>recebe views. Não calcula nada que valha."]
    C["<b>3. Um ator por sala</b><br/>Durable Object = modelo de atores.<br/>Um único fio de execução por sala:<br/>sem corrida entre lances."]
    D["<b>4. Determinismo por semente</b><br/>Mesma semente + mesmas entradas<br/>= mesma luta. Habilita replay,<br/>testes e simulação em lote."]

    A --> B --> C --> D
    D -.->|"permite testar A sem mocks"| A
```

| Ideia | Onde aparece no código | O que ganhamos |
|---|---|---|
| **Núcleo funcional / casca imperativa** (*functional core, imperative shell*) | `src/engine/*` e `src/server/room.ts` recebem o `now` de fora e não tocam em rede. `worker/sala.ts` é a casca: WebSocket, timers, storage. | Testes rápidos e sem mocks; o mesmo motor em vários lugares. |
| **Servidor autoritativo + cliente fino** | `Command` (cliente → sala) e `RoomView` (sala → cliente) em `src/shared/protocol.ts`. | Impossível trapacear no lance ou no saldo; sem divergência de estado. |
| **Modelo de atores** | `SalaDO`: um objeto por sala, executa um evento por vez. | Concorrência simples: dois lances "ao mesmo tempo" viram uma fila. |
| **Determinismo** | `src/engine/rng.ts` (`mulberry32` + `hashSeed`); a luta é refeita a partir da semente + trocas de postura. | Replay barato, estado pequeno de salvar, simulação de balanceamento. |

Em termos de padrões clássicos, o fluxo cliente ⇄ sala se parece com um **CQRS enxuto**: *comandos* de escrita (`Command` → `CommandResult`) e uma *projeção de leitura* por jogador (`viewFor` → `RoomView`). A projeção também **esconde segredos**: a semente, o sal do campeonato e os lotes futuros nunca saem do servidor.

> **O que o projeto *não* é:** não é microsserviços, não é MVC clássico, não usa Redux/Zustand nem React Router, e o estado das partidas não passa por banco. É um monólito pequeno e tipado, com a fronteira cliente/servidor bem marcada por um arquivo de contrato.

---

## 4. Camadas e regra de dependência

A regra é simples: **as setas só apontam para baixo**. O `engine` não importa nada de fora dele.

```mermaid
flowchart TB
    subgraph TOP["Apresentação"]
        direction LR
        UI["src/ui<br/>telas e componentes React"]
        ROOT["Root.tsx / App.tsx<br/>escolha de rota e modo treino"]
    end

    subgraph ADAPT["Adaptação do cliente"]
        direction LR
        ONL["src/online<br/>api, useRoom, adapt, storage, route"]
    end

    subgraph NET["Borda de rede (servidor)"]
        direction LR
        WK["worker/index.ts<br/>roteador HTTP"]
        SDO["worker/sala.ts<br/>Durable Object"]
    end

    subgraph APP["Aplicação"]
        direction LR
        ROOMC["src/server/room.ts<br/>máquina de fases, comandos, views"]
        HUB["src/server/hub.ts<br/>várias salas num processo<br/>(testes e dev)"]
        GAME["src/game.ts<br/>estado do campeonato"]
    end

    subgraph CORE["Domínio (puro)"]
        direction LR
        ENG["src/engine<br/>auction, cartas, battle, championship,<br/>formations, classes, bots, rng"]
    end

    PROTO{{"src/shared/protocol.ts<br/>tipos e constantes do contrato"}}

    ROOT --> UI
    UI --> ONL
    UI --> ENG
    ONL --> PROTO
    WK --> SDO
    SDO --> ROOMC
    HUB --> ROOMC
    ROOMC --> GAME
    ROOMC --> ENG
    GAME --> ENG
    PROTO -.só tipos.-> ENG
    WK --> PROTO
    SDO --> PROTO
    ROOMC --> PROTO
```

Pontos de atenção:

- `protocol.ts` é a **única ponte** entre cliente e servidor. Mexeu em um comando ou na view? Os dois lados quebram na compilação (`npm run build` roda `tsc` no `src` e no `worker`).
- `src/ui` importa o `engine` diretamente porque as telas reaproveitam tipos e funções de leitura (cores de classe, formações, `applyEvents`). A **lógica que decide resultados** só roda de verdade no servidor online.
- `hub.ts` existe para rodar várias `Room` num processo (testes). Em produção quem faz esse papel é o runtime do Cloudflare, uma sala por Durable Object.

---

## 5. O ciclo de vida da partida (fases)

A sala é uma **máquina de estados** (`Fase` em `protocol.ts`, transições em `room.ts`). Cada fase termina por **prazo** (o relógio da sala) ou por ação do host / todos prontos.

```mermaid
stateDiagram-v2
    [*] --> espera: criar sala
    espera --> formacao: host inicia (mín. 4 participantes, pessoas + bots)
    formacao --> leilao: prazo de 60 s, todos prontos ou host avança
    leilao --> cartas: lotes acabam e o Chorinho termina
    cartas --> campeonato: todos tiveram a sua vez
    campeonato --> campeonato: rodada da liga, depois semifinais (6+) e final melhor de 3
    campeonato --> fim: campeão definido
    fim --> [*]: sala expira sem ninguém conectado (2 h)

    state leilao {
        [*] --> normal
        normal --> tiricas: lotes normais acabam
        tiricas --> chorinho: vagas vazias recebem personagens Tiriça
        chorinho --> [*]: rodadas extras terminam
    }
```

| Fase | O que acontece | Quem decide o avanço |
|---|---|---|
| `espera` | Sala aberta, host configura (tamanho do time, bots, tempo do lote). Quem chega depois da partida começar vira espectador. | Host (`iniciar`) |
| `formacao` | Cada jogador escolhe uma formação no mapa. Bots escolhem sozinhos. | Prazo / todos prontos / host (`avancar`) |
| `leilao` | Lotes abrem um a um; lances, passar, posicionar, trocar (Chorinho). | Relógio do leilão (tick de 200 ms) |
| `cartas` | Cada um pega em segredo uma carta de poder e, na sua vez, joga ou segura. | Prazo da escolha e de cada vez, botão de quem jogou (`passarVez`) / host adianta a escolha |
| `campeonato` | Liga todos contra todos, lutas ao vivo, depois final. | Relógio das lutas |
| `fim` | Campeão e tabela finais. | Expiração da sala |

---

## 6. Fluxo online: criar e entrar numa sala

Duas etapas: **HTTP** para entrar (e receber credenciais) e **WebSocket** para jogar. As credenciais não vão na URL do WebSocket: a primeira mensagem é `auth`, para não vazar em logs.

```mermaid
sequenceDiagram
    autonumber
    actor J as Jogador (navegador)
    participant W as Worker (index.ts)
    participant S as SalaDO (sala.ts)
    participant R as Room (room.ts)
    participant ST as Storage do DO

    Note over J,ST: Criar sala
    J->>W: POST /api/salas {perfil, config}
    W->>W: sorteia código de 6 letras
    W->>S: criar(code, perfil, config) via RPC
    S->>R: Room.create(...)
    S->>ST: salva estado
    S-->>W: {code, cred}
    W-->>J: 201 {code, cred}
    J->>J: guarda cred no localStorage, vai para /s/CODIGO

    Note over J,ST: Entrar (ou voltar à mesma vaga)
    J->>W: POST /api/salas/CODIGO/entrar {perfil, cred?}
    W->>S: entrar(cred, perfil)
    S->>R: join(...)
    R-->>S: jogador, espectador ou voltou
    S-->>J: {cred, papel, voltou}

    Note over J,ST: Jogar em tempo real
    J->>W: GET /api/salas/CODIGO/ws (Upgrade)
    W->>S: repassa o upgrade
    S-->>J: 101 Switching Protocols
    J->>S: {t:'auth', cred}
    S->>R: authenticate + connect
    S-->>J: {t:'estado', view}
    loop a cada mudança
        S-->>J: {t:'estado', view}
    end
```

---

## 7. Fluxo de um comando (ex.: dar um lance)

É o caminho mais importante do sistema. Todo comando segue o mesmo caminho: **validar no servidor → mudar o estado → empurrar a nova view para todos**.

```mermaid
sequenceDiagram
    autonumber
    actor A as Jogador A
    actor B as Jogador B
    participant UI as Tela do leilão
    participant H as useRoom (cliente)
    participant S as SalaDO
    participant R as Room
    participant E as engine/auction

    A->>UI: clica em "+5"
    UI->>H: send({t:'lance', valor, lote})
    H->>S: WS {t:'cmd', id:7, cmd}
    S->>R: command(playerId, cmd, now)
    R->>R: tick(now) — anda o relógio até agora
    R->>E: placeBid(estado, jogador, valor, now)
    alt lance válido
        E-->>R: novo estado (fim do lote estendido, versão+1)
        R-->>S: {ok:true}
    else inválido (sem saldo, lote errado, valor baixo)
        E-->>R: {ok:false, erro}
        R-->>S: {ok:false, erro}
    end
    S-->>H: {t:'resposta', id:7, result}
    H-->>UI: Promise resolve (toast de erro, se houver)
    S->>S: changed(): versão mudou?
    S-->>A: {t:'estado', view} (viewFor A)
    S-->>B: {t:'estado', view} (viewFor B)
    S->>S: salva no storage e reagenda o relógio
```

Detalhes que fazem diferença:

- `id` na mensagem liga a **resposta** ao `Promise` pendente no cliente, então `await send(...)` funciona como uma chamada normal.
- Só se envia `estado` quando `versao` mudou. Cada jogador recebe a **sua** view (`viewFor`), por isso a sala sabe, por exemplo, qual é a sua postura.
- Validação sempre no servidor: lote errado ou encerrado, sem vaga, valor não inteiro, `<=` lance atual ou acima do máximo são rejeitados.

---

## 8. O relógio da sala

Não existe um loop infinito rodando. A sala **calcula o próximo momento em que precisa acordar** e agenda só isso. O resultado independe de quantas vezes o `tick` é chamado.

```mermaid
flowchart TD
    EV["Evento externo<br/>comando, conexão, desconexão,<br/>timer ou alarme"] --> TK["Room.tick(now)"]

    subgraph LOOP["Room.tick: anda o relógio passo a passo"]
        TK --> Q{"relógio ainda<br/>atrás de now?"}
        Q -->|sim| NW["nextWakeAt():<br/>menor entre tick do leilão (200 ms),<br/>próximo passo da luta, prazo da fase,<br/>host ausente"]
        NW --> ST["relogio = min(now, wake)"]
        ST --> STEP["step(t): age conforme a fase<br/>(bots dão lance, lote fecha,<br/>luta avança, fase muda)"]
        STEP --> Q
        Q -->|não| DONE["fim do tick"]
    end

    DONE --> CH["SalaDO.changed()"]
    CH --> V{"versao mudou?"}
    V -->|sim| BC["envia viewFor a cada conexão"]
    V -->|não| SV
    BC --> SV["save(): grava no storage<br/>(no máx. 1x por segundo)"]
    SV --> SC["schedule(): setTimeout para o<br/>próximo wake + alarme de segurança"]
    SC --> EV2["espera o próximo evento"]
    EV2 -.->|"timer ou alarm()"| EV
```

- **`setTimeout`** faz o jogo andar com precisão enquanto o objeto está na memória.
- **Alarme do Durable Object** é a rede de segurança: se o objeto for despejado da memória, o alarme o acorda e o `tick` recupera o tempo perdido.
- Por ser determinístico, "recuperar o tempo perdido" produz exatamente o que teria acontecido se ele nunca tivesse parado.

---

## 9. O motor do jogo (engine)

Tudo em `src/engine` é puro: entra estado + ação + `now`, sai estado novo (ou erro). Nada de `Date.now()` nem `Math.random()` aqui dentro.

```mermaid
flowchart LR
    subgraph DADOS["Dados"]
        CL["classes.ts<br/>5 classes, níveis, atributos por OVR"]
        CH["characters.ts<br/>pool de ~100 personagens"]
        FM["formations.ts<br/>formações e vagas (frente/trás)"]
        RNG["rng.ts<br/>mulberry32 + hashSeed"]
    end

    subgraph REGRAS["Regras"]
        AU["auction.ts<br/>lotes, lances, passar, reserva,<br/>Tiriças e Chorinho"]
        BT["battle.ts<br/>batalha por turnos, até 20 rodadas"]
        CP["championship.ts<br/>liga + semis (6+) + final melhor de 3"]
        BO["bots.ts<br/>avaliação e lances dos bots"]
        CA["cartas.ts<br/>cartas de poder: escolha secreta,<br/>vezes e efeitos nos times"]
        BL["balance.ts<br/>formação x postura<br/>(página /balance)"]
    end

    CL --> CH
    CL --> FM
    CH --> AU
    FM --> AU
    RNG --> AU
    CL --> BT
    FM --> BT
    RNG --> BT
    BT --> CP
    AU --> BO
    AU --> CA
    CA --> CP
    BT --> BL
    FM --> BL
```

### 9.1 Leilão de um lote

```mermaid
flowchart TD
    A["tick(now): lote aberto?"] --> B{"now está entre<br/>início e fim do lote?"}
    B -->|sim| C["Jogadores e bots podem dar lance ou passar"]
    C --> D{"placeBid válido?"}
    D -->|sim| E["Guarda o lance<br/>fim = max(fim, agora + 3 s)<br/>versao++"]
    D -->|não| F["Devolve erro ao jogador"]
    E --> C
    C --> G{"Todos os outros passaram<br/>ou não podem comprar?"}
    G -->|sim| H["Fecha na hora<br/>para quem está levando"]
    B -->|tempo acabou| H
    H --> I{"Houve lance?"}
    I -->|sim| J["Vendido: debita saldo,<br/>lutador vai para a reserva"]
    I -->|não| K["Sem dono: sai do jogo"]
    J --> L["Pausa de 2,2 s (carimbo do resultado)"]
    K --> L
    L --> M{"Acabaram os lotes<br/>ou todos completos?"}
    M -->|não| A
    M -->|sim| N["Tiriças para vagas vazias<br/>e rodadas de Chorinho"]
    N --> O["status = encerrado"]
```

### 9.2 Batalha e campeonato

```mermaid
flowchart TD
    T["Dois times<br/>(lutadores + formação + postura)"] --> BF["buildFighters: PV, ataque, defesa, linha"]
    SEM["Semente da luta<br/>hashSeed(sal + id da luta)"] --> CB["createBattle"]
    BF --> CB
    CB --> R["step(): uma rodada"]
    R --> ACT["Cada lutador age por velocidade:<br/>ataque, golpe forte, furtivo,<br/>explosão ou cura"]
    ACT --> EVT["Emite BattleEvent[]<br/>rodada, ataque, explosão, cura, ko, fim"]
    EVT --> FIM{"Um lado caiu<br/>ou 20 rodadas?"}
    FIM -->|não| R
    FIM -->|sim| RES["BattleResult:<br/>vencedor, vivos, PV restante, eventos"]
    RES --> REC["MatchRecord (guardado no campeonato)"]
    REC --> STD["standings: 3 pts vitória, 1 empate"]
    STD --> FINAL["6+ jogadores: top 4 nas semifinais (1º x 4º, 2º x 3º, melhor de 3); vencedores fazem a final<br/>menos de 6: top 2 jogam a final (melhor de 3)"]
```

**Por que replay é barato?** A luta é função de `(times, semente, trocas de postura)`. O servidor não precisa guardar cada golpe para reconstruir a partida: `Room.battle()` refaz a luta do zero com as mesmas trocas e obtém os mesmos eventos. Já a tela de replay chama `GET /api/salas/:code/lutas/:fixture` e reconstrói a arena com `applyEvents` (`engine/playback.ts`).

---

## 10. Frontend: um tabuleiro, dois modos

As mesmas telas servem ao **treino contra bots** (tudo no navegador) e ao **jogo online** (alimentado pela sala). A diferença é só **quem fornece o estado**.

```mermaid
flowchart TD
    URL["URL do navegador"] --> RT["useRoute (src/online/route.ts)<br/>rotas sem biblioteca, via History API"]
    RT --> ROOT["Root.tsx"]

    ROOT -->|"/"| HOME["Home<br/>criar ou entrar"]
    ROOT -->|"/s/CODIGO"| RP["RoomPage"]
    ROOT -->|"/bots"| APP["App.tsx<br/>treino: estado em useState"]
    ROOT -->|"/balance"| BAL["BalancePage<br/>painel de equilíbrio"]

    RP --> WR["WaitingRoom<br/>(fase espera)"]
    RP --> OG["OnlineGame<br/>(demais fases)"]

    OG --> HK["useRoom: WebSocket, view, send()"]
    HK --> AD["adapt.ts<br/>RoomView para os tipos das telas"]

    APP --> ENGL["engine local<br/>createAuction, bots, createChamp..."]

    AD --> BOARD
    ENGL --> BOARD

    subgraph BOARD["Telas compartilhadas"]
        direction LR
        FS["FormationScreen"]
        AB["AuctionBoard"]
        CT["CartasBoard"]
        CB2["ChampionshipBoard"]
        BV["BattleView"]
    end
```

- **`adapt.ts` é o tradutor:** converte `RoomView` (formato do fio) nos tipos que as telas já entendiam (`AuctionState`, `Champ`, `LiveSession`). Assim o modo online não exigiu reescrever as telas.
- **`MeContext` (`ui/me.ts`):** diz *quem está olhando* (jogador local, id na sala ou `null` para espectador), em vez de um id fixo espalhado pelas telas.
- **Relógio do cliente:** `useRoom` estima o relógio do servidor (`serverNow`) pela diferença entre `view.agora` e `Date.now()`, para desenhar contagens regressivas sem pedir nada ao servidor a cada segundo.
- **Estado local mínimo:** credenciais e perfil ficam no `localStorage` (`online/storage.ts`); todo o resto vem da view.

---

## 11. Resiliência: o que acontece quando algo cai

```mermaid
flowchart TD
    subgraph CLI["Lado do cliente (useRoom)"]
        C1["WebSocket fecha"] --> C2["Reconecta com backoff exponencial<br/>500 ms, 1 s, 2 s ... máx. 8 s"]
        C3["Internet volta ou aba fica visível"] --> C4["Tenta reconectar na hora"]
        C2 --> C5["Reenvia auth com as credenciais guardadas"]
        C4 --> C5
        C5 --> C6["Recebe a view atual e segue"]
    end

    subgraph SRV["Lado da sala (SalaDO + Room)"]
        S1["Jogador desconectado no leilão<br/>por mais de 5 s"] --> S2["Piloto automático:<br/>um bot dá os lances por ele"]
        S2 --> S3["Ao voltar, retoma o controle"]
        S4["Host ausente por mais de 30 s"] --> S5["Posto passa ao próximo jogador conectado"]
        S6["Mesmo jogador abre outra aba"] --> S7["A aba mais nova assume,<br/>a antiga recebe 'outra-aba'"]
        S8["Objeto do DO despejado da memória"] --> S9["Constructor restaura o estado do Storage<br/>e o alarme recupera o tempo perdido"]
        S10["Ninguém conectado por 2 h"] --> S11["Alarme apaga a sala (deleteAll)"]
    end
```

Isso funciona porque a identidade do jogador é **`playerId` + `token`** (guardados no navegador), não a conexão. Fechar a aba e voltar devolve a mesma vaga.

---

## 12. Mapa de pastas

```text
T-Fight/
├─ index.html, vite.config.ts      Entrada do cliente e proxy /api para o servidor local
├─ wrangler.jsonc                  Config do Worker, Durable Object e assets
├─ server/                         Servidor Node (Docker/Coolify), no lugar do Worker
│  ├─ node.ts                      API, WebSocket, relógio das salas e o dist
│  ├─ personagens.ts               Banco SQLite das sugestões e dos aprovados
│  ├─ api-personagens.ts           Rotas das sugestões e do painel, login
│  └─ dev.ts                       npm run dev:server
├─ docs/adr/                       Decisões registradas
├─ worker/
│  ├─ index.ts                     Roteador HTTP: /api/* → sala; resto → assets
│  └─ sala.ts                      SalaDO: WebSocket, relógio, persistência, alarmes
├─ src/
│  ├─ main.tsx, Root.tsx           Bootstrap e escolha de tela por rota
│  ├─ App.tsx, game.ts             Modo treino (estado local) e estado do campeonato
│  ├─ shared/                      Contratos cliente ⇄ servidor: protocol.ts (salas) e sugestoes.ts
│  ├─ engine/                      Domínio puro: leilão, batalha, campeonato, bots, formações, RNG
│  ├─ server/
│  │  ├─ room.ts                   Regras da sala: fases, comandos, viewFor
│  │  └─ hub.ts                    Várias salas num processo (testes/dev)
│  ├─ online/                      Cliente: api HTTP, useRoom (WS), adapt, storage, rotas
│  ├─ ui/                          Telas e componentes React (+ ui/online para salas, ui/sugestoes)
│  └─ styles/                      CSS por área, com tokens de design
├─ scripts/                        simulate, simulate-auction, online-smoke, check-images
└─ dist/                           Build do Vite (ignorado pelo git)
```

**Personagens sugeridos.** O pool de uma partida é o do código (`engine/characters.ts`), com o que o painel mudou nele, mais os aprovados no banco. O servidor Node injeta esse pool na `Room`; o navegador busca os aprovados em `/api/personagens` (`online/pool.ts`). O leilão em andamento guarda o próprio pool, então aprovar alguém não mexe nele. O porquê está em [docs/adr/0001](docs/adr/0001-sugestoes-em-sqlite-no-servidor-node.md).

---

## 13. Decisões e trade-offs

| Decisão | Por quê | Custo |
|---|---|---|
| **Durable Object por sala** | Estado + relógio + WebSocket num lugar só; sem banco para as partidas; escala por sala. | Preso ao modelo da Cloudflare; testes de integração exigem `wrangler dev`. |
| **Servidor autoritativo** | Jogo competitivo com dinheiro fictício: o cliente não pode mentir. | Todo comando custa uma ida e volta de rede. |
| **View completa a cada mudança** (não *diffs*) | Simples e à prova de perda de mensagem: a última view sempre basta. | Mais bytes; mitigado cortando o que pesa (luta lance a lance fora da view, lotes futuros escondidos). |
| **Engine puro com `now` injetado** | Testável, determinístico, reaproveitável no cliente, no servidor e nos scripts. | Quem chama precisa passar o relógio explicitamente. |
| **Luta refeita por semente** | Estado salvo pequeno; replay e anti-trapaça (o sal nunca sai da sala). | `battle()` refaz a luta se o objeto reiniciar no meio dela. |
| **Rotas e estado sem biblioteca** | Poucas telas; menos dependências (só React). | Código de rota e de sincronização escrito à mão. |
| **Estado da sala = JSON simples** (`RoomState`) | Serializa direto para o storage; `Room.restore` volta de qualquer ponto. | Todo campo novo precisa continuar serializável (sem `Map`, sem classes). |
| **Sugestões em SQLite, só no Node** | Aprovar vale na hora, sem deploy; um arquivo no volume basta. | Precisa de volume persistente e de backup; a versão Cloudflare fica sem sugestões. |
| **Modo treino mantido** (`/bots`) | Dá para jogar sozinho sem servidor e serve de laboratório de UI. | Duas "origens de estado" para as telas, resolvidas pelo `adapt.ts`. |

---

## 14. Como testar e rodar cada parte

```mermaid
flowchart LR
    subgraph DEV["Desenvolvimento"]
        D1["npm run dev<br/>cliente Vite :5173"]
        D2["npm run dev:server<br/>servidor Node :8787"]
        D1 -->|"proxy /api e ws"| D2
    end

    subgraph TEST["Verificação"]
        T1["npm test<br/>vitest: engine, room, balance"]
        T2["npm run test:online<br/>ponta a ponta contra o servidor real"]
        T3["npm run simulate<br/>equilíbrio das batalhas"]
        T4["npm run simulate:auction<br/>leilão só com bots"]
    end

    subgraph PROD["Publicação"]
        P1["npm run build<br/>tsc (src + worker) + vite build"]
        P2["npm run deploy<br/>build + wrangler deploy"]
        P1 --> P2
    end
```

| Quero... | Comando | Precisa de servidor? |
|---|---|---|
| Treinar sozinho contra bots | `npm run dev` e abrir `/bots` | Não |
| Jogar online local | `npm run dev` + `npm run dev:server` | Sim (Node; `npm run dev:cloudflare` para o Worker local) |
| Testar regras (engine e sala) | `npm test` | Não |
| Testar o fluxo online completo | `npm run test:online` | Sim (`dev:server` rodando) |
| Conferir equilíbrio de formações | `npm run simulate` ou `/balance` | Não |
| Sugerir e aprovar personagens | `/sugerir` e `/admin`, com `.env` | Sim (só o Node) |
| Publicar | Coolify (ver README) ou `npm run deploy` | Coolify ou conta Cloudflare |

> **Dica para quem vai mexer:** regra de jogo nova → comece em `src/engine` (com teste). Precisa de novo comando do jogador → `protocol.ts` (tipo `Command`) → `Room.run` → botão na tela. O compilador mostra o que falta.
