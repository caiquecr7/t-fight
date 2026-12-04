# T-Fight: jogo de leilão + batalha RPG

Criado em 04/12/2026. Última revisão: 04/12/2026.

## Objetivo
Jogo para brincar com amigos: leilão de personagens > montar time > simular campeonato. Sem tema de futebol.
Status: protótipo no navegador pronto, contra bots: escolha de formação no mapa, leilão com passar e efeitos, montagem do time, campeonato e arena animada das lutas. Ainda sem salas online (os mapas dos outros jogadores "ao vivo" hoje são os dos bots).

## Decisões tomadas

| Tema | Decisão |
|---|---|
| Gênero | Batalha RPG em equipe, automática, por turnos |
| Jogadores por sala | 4 a 8 (configurável na criação da sala) |
| Bots | Preenchem a sala: o dono da sala pode adicionar bots até 8, e a sala precisa de pelo menos 4 participantes (pessoas + bots) |
| Dispositivo | Cada um no próprio computador, pelo navegador, entrando por link ou código da sala (desktop primeiro) |
| Tamanho do time | 3 ou 5 lutadores (configurável na criação da sala) |
| Quantidade de lotes | Time de 5: 8 x nº de jogadores. Time de 3: 5 x nº de jogadores |
| Pool de personagens | Cerca de 100 personagens; os lotes de cada leilão são sorteados desse pool |
| Moeda | R$ |
| Tema | Piadas internas do time (lista parcial na seção Lista de personagens) |
| Força do personagem | Overall (OVR) de 0 a 100, comprimido: fracos entre 70 e 79, bons entre 88 e 95 |
| Design do frontend | Feito com a skill `hallmark` |
| Formação | Antes do leilão cada um escolhe uma formação pronta no mapa (ex.: 1 Guerreiro na frente, 2 Magos atrás). Só dá lance em lote da classe que tem vaga livre na formação |
| Passar | Botão Passar em cada lote. Se todos os outros passarem (ou não puderem comprar), o lote fecha na hora para quem está levando |
| Cor por classe | Cada classe tem uma cor de card, usada no card, no mapa e nas vagas: Tanque azul, Guerreiro vermelho, Assassino roxo, Mago amarelo, Curandeiro verde |
| Imagem do personagem | Uma imagem por personagem, em destaque no lote, no mapa e na arena. Sem imagem, aparecem as iniciais na cor da classe |

### Lotes e duração estimada do leilão
Cada lote dura 10 s e todo lance garante pelo menos 3 s restantes. Estimativa média de 12 s por lote:

| Jogadores | Time de 3 (5 x N) | Time de 5 (8 x N) |
|---|---|---|
| 4 | 20 lotes, ~4 min | 32 lotes, ~6 min |
| 6 | 30 lotes, ~6 min | 48 lotes, ~10 min |
| 8 | 40 lotes, ~8 min | 64 lotes, ~13 min |

Vagas a preencher = N x tamanho do time; os lotes a mais criam disputa e sobra.
Com formações e Passar, o leilão anda mais rápido: lote que ninguém pode comprar é pulado, e lote em que todos passam fecha na hora. Na simulação com bots (npm run simulate:auction): 4 jogadores com time de 3, ~2 min; 8 jogadores com time de 5, ~9 min.

## Leilão
- R$100 por jogador
- Reserva de R$1 por vaga vazia: lance máximo = saldo - (vagasLivres - 1)
- Lotes sorteados do pool de ~100 personagens, sem repetir; cada lote mostra nome, classe, OVR, nível e atributos
- Botões +1, +5, +10, tudo, Passar e valor livre; lote que passou não volta
- Só dá lance quem tem vaga livre da classe do lote na própria formação; o lutador comprado entra nessa vaga
- Passar: quem está levando não pode passar. Quando nenhum outro jogador pode mais dar lance (passou, não tem vaga ou não tem saldo), o lote fecha na hora
- Lote que ninguém pode comprar é pulado sem abrir; o leilão acaba quando os lotes acabam ou todos os times estão completos
- Intervalo de 2,2 s entre lotes, com o carimbo do resultado (É seu!, Vendido, Sem dono) e o nome do próximo lote
- Lote sem lance fica sem dono e sai do jogo
- Ao fim, quem tiver vaga vazia recebe de graça personagens de nível **Reserva** (abaixo de comum), sorteados entre os personagens do pool que não foram vendidos, de preferência da classe da vaga
- Durante o leilão dá para trocar de formação, desde que os lutadores já comprados caibam nas vagas da própria classe

Validação do lance (no servidor):
- rejeitar se lote errado ou encerrado, sem vaga, valor não inteiro ou <= lance atual, ou acima do máximo
- ao aceitar: fim = max(fim, agora + 3000); versao++

## Formações (mapa)
O mapa tem duas linhas: Frente (apanha primeiro) e Trás. Cada formação diz a classe de cada vaga e em que linha ela fica.
A escolha é feita antes do leilão e todos veem o mapa dos outros jogadores, com as vagas preenchidas em tempo real.
Depois do leilão, o jogador pode trocar para qualquer formação do mesmo tamanho; quem ficar numa vaga de outra classe luta **fora de posição**, com 90% do OVR.

Time de 3:

| Formação | Frente | Trás |
|---|---|---|
| Muralha | 2 Tanques, 1 Guerreiro | |
| Lâminas | 2 Guerreiros | 1 Mago |
| Duelo | 2 Guerreiros | 1 Curandeiro |
| Faísca | 1 Guerreiro | 2 Magos |
| Emboscada | 1 Tanque | 1 Assassino, 1 Curandeiro |

Time de 5:

| Formação | Frente | Trás |
|---|---|---|
| Muralha de ferro | 3 Tanques, 2 Guerreiros | |
| Vanguarda | 2 Tanques, 2 Guerreiros | 1 Assassino |
| Artilharia | 2 Guerreiros | 3 Magos |
| Caçadores | 1 Guerreiro | 2 Assassinos, 2 Curandeiros |
| Santuário | 1 Guerreiro | 1 Assassino, 1 Mago, 2 Curandeiros |

- As formações foram escolhidas por busca automática (scripts/search-formations.ts) para que cada uma vença entre 47% e 53% na média, com pedra-papel-tesoura entre elas
- O exemplo "1 Tanque, 2 Magos, 1 Curandeiro" tem 4 lutadores e não cabe em times de 3 ou 5. As mais parecidas são Faísca (3) e Artilharia (5); combinações de Tanque com 2 Magos ficaram fortes demais nos testes
- Bots escolhem uma formação aleatória e lutam com postura equilibrada

## Batalha

### Atributos e classes
4 atributos. A tabela é a base da classe (soma 20) e vale para um personagem de OVR 80. PV = Vida x 15.

| Classe | Vida | Ataque | Defesa | Velocidade | Habilidade |
|---|---|---|---|---|---|
| Tanque | 8 | 4 | 6 | 2 | Guarda |
| Guerreiro | 6 | 6 | 5 | 3 | Golpe forte |
| Assassino | 4 | 7 | 2 | 7 | Furtivo |
| Mago | 4 | 8 | 2 | 6 | Explosão |
| Curandeiro | 6 | 3 | 5 | 6 | Cura |

### Overall (OVR)
Cada personagem tem uma nota geral de 0 a 100, mas a escala é comprimida: ninguém é muito fraco.

| Nível | OVR | Onde aparece |
|---|---|---|
| Reserva | 60 a 69 | Só para preencher vagas vazias no fim do leilão |
| Comum | 70 a 79 | Leilão |
| Raro | 80 a 87 | Leilão |
| Lendário | 88 a 95 | Leilão |

- Atributo efetivo = base da classe x (OVR / 80), sem arredondar na conta
- Na tela, cada atributo aparece de 0 a 100: base x 10 x (OVR / 80), arredondado. Ex.: Mago OVR 90 mostra Ataque 90; Tanque OVR 70 mostra Vida 70
- Assim, um OVR 95 tem atributos cerca de 36% maiores que um OVR 70; o preço no leilão compensa a diferença
- Reserva: o personagem não vendido mantém nome e classe, mas recebe OVR sorteado entre 60 e 69
- Distribuição do pool de ~100 (proposta inicial): 20 por classe; em cada classe, cerca de 12 comuns, 6 raros e 2 lendários
- O equilíbrio (meta de 45% a 55% de vitória) é medido por classe com o mesmo OVR

### Números das habilidades (ajustados na simulação de 04/12/2026)
| Habilidade | Efeito |
|---|---|
| Guarda (Tanque) | Enquanto o Tanque estiver vivo, o aliado com menor % de PV (fora o Tanque) recebe 40% menos dano |
| Golpe forte (Guerreiro) | A cada 3ª ação do Guerreiro, o dano é x1,8 |
| Furtivo (Assassino) | Pode atacar a linha de trás; sempre mira o inimigo com menos PV, em qualquer linha; causa 85% do dano |
| Explosão (Mago) | Atinge todos os inimigos vivos; o dano total (140%) se divide entre eles, no máximo 60% por alvo (3 alvos: ~47% cada; 5 alvos: 28% cada) |
| Cura (Curandeiro) | Se algum aliado estiver abaixo de 70% do PV, cura o mais ferido em Ataque x 6 + 1d6; senão, ataca |

### Regras da rodada
- Rodada: cada personagem vivo age uma vez, em ordem de velocidade decrescente
- Empate de velocidade: sorteio a cada rodada
- Toda aleatoriedade usa uma semente por partida, para reproduzir o replay e simular em lote
- Dano = max(1, Ataque x 3 - Defesa x 1,5 + 1d6), depois os multiplicadores (vantagem, habilidade, Guarda, posturas)
- Vantagem (+25% dano): Tanque > Assassino > Mago > Tanque. Guerreiro e Curandeiro são neutros
- Posições: dadas pela formação (frente ou trás); toda formação tem pelo menos 1 na frente
- Alvo: inimigo aleatório da linha da frente; quando a frente cai toda, a linha de trás vira alvo (exceções: Furtivo e Explosão)
- Fadiga: a partir da rodada 8, todo dano aumenta 35% por rodada (rodada 8: +35%, rodada 10: +105%) e as curas caem pela metade. Acaba com lutas travadas por Curandeiros
- Limite de 20 rodadas; se ninguém vencer, é empate (com a fadiga, quase não acontece)

### Posturas
Escolhidas para o time inteiro, antes de cada partida (não antes de cada turno: a batalha é automática e são muitas partidas por campeonato). Quem não escolher mantém a última; bots usam equilibrada.

| Postura | Dano causado | Dano recebido |
|---|---|---|
| Agressiva | +20% | +20% |
| Equilibrada | 0 | 0 |
| Defensiva | -20% | -20% |

### Resultado da simulação (npm run simulate, 04/12/2026)
Times aleatórios, todos com OVR 80, 20 mil batalhas por tamanho de time. Vitória por classe:

| Classe | Time de 5 | Time de 3 |
|---|---|---|
| Tanque | 49,4% | 52,6% |
| Guerreiro | 48,6% | 51,0% |
| Assassino | 52,0% | 47,4% |
| Mago | 51,9% | 51,6% |
| Curandeiro | 48,2% | 47,4% |

Formações (OVR de 70 a 90 sorteado por lutador, média contra todas):

| Time de 3 | Vitória | Time de 5 | Vitória |
|---|---|---|---|
| Muralha | 50,7% | Muralha de ferro | 49,7% |
| Lâminas | 50,9% | Vanguarda | 53,3% |
| Duelo | 50,8% | Artilharia | 49,5% |
| Faísca | 48,9% | Caçadores | 49,2% |
| Emboscada | 48,3% | Santuário | 47,9% |

- Todas as classes e formações dentro da meta de 45% a 55%
- Lutas duram em média 9 rodadas; empates caíram para 0,1% a 0,2% (antes da fadiga eram 11% a 15%)
- Nenhuma postura vence a outra sozinha (48% a 52%); a diferença aparece na combinação com o time
- OVR pesa muito: 5 pontos de média a mais vencem cerca de 83% das vezes; 10 pontos, cerca de 93%
- O que mudou em relação à proposta: PV de Vida x 10 para x 15, Defesa x 1,5 na fórmula, Explosão dividida entre os alvos (140%), Furtivo 85% do dano, Guarda 40%, Cura Ataque x 6, Defensiva recebe -20% (era -25%), fadiga a partir da rodada 8

## Lista de personagens
77 de ~100. Já basta para a maior sala (8 jogadores, time de 5 = 64 lotes).
Classe, OVR e piada da habilidade a definir. Enquanto estiverem em branco, o protótipo sorteia classe e OVR com semente fixa.

Imagens: coloque o arquivo em src/assets/personagens/ com o Id da tabela no nome (ex.: juan-sem-acucar.png). Formatos png, jpg, webp, gif ou avif; quadradas ficam melhor. `npm run imagens` lista quem ainda está sem imagem.

| # | Nome | Id (nome da imagem) | Classe | OVR |
|---|---|---|---|---|
| 1 | Badcalloto | badcalloto | | |
| 2 | Juan sem açúcar | juan-sem-acucar | | |
| 3 | Destruidor de Carolinas | destruidor-de-carolinas | | |
| 4 | Judeu Ditador | judeu-ditador | | |
| 5 | Moto | moto | | |
| 6 | Levanto | levanto | | |
| 7 | Caio | caio | | |
| 8 | Henrique | henrique | | |
| 9 | Wendel | wendel | | |
| 10 | Juan | juan | | |
| 11 | Lucas | lucas | | |
| 12 | Caique | caique | | |
| 13 | Germano | germano | | |
| 14 | Adilson | adilson | | |
| 15 | Adilson Z | adilson-z | | |
| 16 | João | joao | | |
| 17 | João Corintiano | joao-corintiano | | |
| 18 | João Red Dead | joao-red-dead | | |
| 19 | Batman | batman | | |
| 20 | Edu | edu | | |
| 21 | Fabio | fabio | | |
| 22 | Caique Roacutan | caique-roacutan | | |
| 23 | Destruidor de Develop | destruidor-de-develop | | |
| 24 | Caio Neymarzete | caio-neymarzete | | |
| 25 | Caique Palmeirense | caique-palmeirense | | |
| 26 | Germano Tarado | germano-tarado | | |
| 27 | Lucas Racista | lucas-racista | | |
| 28 | Malavazi | malavazi | | |
| 29 | Malavazi mutado discord | malavazi-mutado-discord | | |
| 30 | Dark Fabio | dark-fabio | | |
| 31 | Adilson Mestre Pokemon | adilson-mestre-pokemon | | |
| 32 | Juan Tiriça | juan-tirica | | |
| 33 | Queijadinha do Pirolla | queijadinha-do-pirolla | | |
| 34 | Ai que susto | ai-que-susto | | |
| 35 | Engenheira | engenheira | | |
| 36 | Magro Front ou Back? | magro-front-ou-back | | |
| 37 | Henrique Rebaixado | henrique-rebaixado | | |
| 38 | Magro Costela Quebrada | magro-costela-quebrada | | |
| 39 | Fabio Debaixo do Ônibus | fabio-debaixo-do-onibus | | |
| 40 | IBM | ibm | | |
| 41 | Negão | negao | | |
| 42 | Dark Adilson | dark-adilson | | |
| 43 | Adilson Tomando Cerveja | adilson-tomando-cerveja | | |
| 44 | Guerreiro VR | guerreiro-vr | | |
| 45 | Joao Obeso | joao-obeso | | |
| 46 | Adilson Na Globo | adilson-na-globo | | |
| 47 | Apple João | apple-joao | | |
| 48 | Teams Barbearia | teams-barbearia | | |
| 49 | Dal Bello Gorosei | dal-bello-gorosei | | |
| 50 | Japonês do pau grande | japones-do-pau-grande | | |
| 51 | PH Legendários | ph-legendarios | | |
| 52 | Fresh Woman 3 | fresh-woman-3 | | |
| 53 | Yuiti no Fresh Woman | yuiti-no-fresh-woman | | |
| 54 | Germana Gostosa | germana-gostosa | | |
| 55 | VAR pinto | var-pinto | | |
| 56 | Enfermeira Joyce | enfermeira-joyce | | |
| 57 | Caio Traficante | caio-traficante | | |
| 58 | Jojo João | jojo-joao | | |
| 59 | GerQuico | gerquico | | |
| 60 | Germagro | germagro | | |
| 61 | Caique Cracudo | caique-cracudo | | |
| 62 | Fabio Banguela | fabio-banguela | | |
| 63 | Lucas Obeso | lucas-obeso | | |
| 64 | Juan ??? | juan-2 | | |
| 65 | Fabio Moisés | fabio-moises | | |
| 66 | Lucas morto | lucas-morto | | |
| 67 | Eu comi sua mãe | eu-comi-sua-mae | | |
| 68 | Germano Cafetão | germano-cafetao | | |
| 69 | Germano Orebas | germano-orebas | | |
| 70 | Fabio Sleep | fabio-sleep | | |
| 71 | Edu banguela | edu-banguela | | |
| 72 | Ventilador de Mesa do Edu | ventilador-de-mesa-do-edu | | |
| 73 | Fapeixe | fapeixe | | |
| 74 | Carlos HAHAHA | carlos-hahaha | | |
| 75 | Caique Curintia | caique-curintia | | |
| 76 | Juan Petista | juan-petista | | |
| 77 | Pedrão Absolute Cinema | pedrao-absolute-cinema | | |

## Campeonato
- Todos contra todos (8 jogadores = 28 partidas, 7 por jogador)
- Vitória 3, empate 1, derrota 0
- Desempate: personagens vivos, depois vida restante somada
- Final entre os 2 primeiros em melhor de 3

## Stack
React (Vite) + Cloudflare Workers + 1 Durable Object por sala. Alternativa: Node + Socket.IO.
Servidor manda em relógio, saldo, lances e batalha; o cliente só pede e exibe.
Frontend: direção visual e telas feitas com a skill `hallmark`, com arte e identidade próprias (nada copiado da referência).

## Referência: https://100pracada.thefenomeno.com/
Usada só como referência de mecânica. Usar código, nome e arte próprios.
- Sala de 2-16, link/código de 6 caracteres, sem conta (ID aleatório no navegador), bots, salas públicas
- Saldo fixo por jogador; reserva por vaga vazia; sobras preenchem times de graça
- Lote de 10 s; todo lance garante >= 3 s
- WebSocket com HTTP de reserva, estado versionado

## Em aberto
- Faltam ~28 nomes para chegar a 100
- Classe e OVR de cada personagem (até lá, sorteio com semente fixa)
- OVR decide muito (5 pontos de média = ~80% de vitória). Manter, ou reduzir o peso para ter mais zebras?
- Imagens dos personagens (nenhuma ainda)
- Mais formações? Hoje são 5 por tamanho de time; toda nova precisa passar pela simulação

## Próximos passos
1. ~~Protótipo no navegador: leilão contra bots + batalha~~ (feito)
2. ~~Simular milhares de batalhas; meta de vitória por classe entre 45% e 55%~~ (feito; repetir quando classe e OVR dos personagens forem definidos)
3. Salas online com link e reconexão
4. Campeonato, formação e postura ao vivo (já existe no protótipo, falta o modo online)

## Como rodar
- Instalar: npm install
- Jogar: npm run dev e abrir http://localhost:5173 (com ?rapido no fim do endereço, cada lote dura 1,5 s, para testes)
- Testes: npm test
- Equilíbrio das batalhas: npm run simulate
- Duração e preços do leilão com bots: npm run simulate:auction
- Só o confronto entre formações: npm run simulate -- 6000 formacoes
- Buscar formações equilibradas: npx tsx scripts/search-formations.ts <tamanho> <jogos> <jogosPorPar> <mínimoPorClasse> <quantas>
- Imagens que faltam: npm run imagens
- Números da batalha ficam em RULES (src/engine/battle.ts); formações em FORMATIONS (src/engine/formations.ts); classe e OVR fixos de cada personagem, em OVERRIDES (src/engine/characters.ts)
