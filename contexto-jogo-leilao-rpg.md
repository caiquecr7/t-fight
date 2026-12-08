# T-Fight: jogo de leilão + batalha RPG

Criado em 04/12/2026. Última revisão: 05/12/2026.

## Objetivo
Jogo para brincar com amigos: leilão de personagens > cartas de poder > simular campeonato. Sem tema de futebol.
Status: jogo completo no navegador (escolha de formação no mapa, leilão com passar e efeitos, cartas de poder, campeonato e arena animada das lutas), online com salas, convite e espectadores, e também em treino sozinho contra bots. Rodando localmente; falta publicar.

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
| Força do personagem | Overall (OVR) de 0 a 100, comprimido: fracos entre 72 e 77, bons entre 89 e 94 |
| Design do frontend | Feito com a skill `hallmark` |
| Formação | Antes do leilão cada um escolhe uma formação pronta no mapa (ex.: 1 Guerreiro na frente, 2 Magos atrás). Só dá lance em lote da classe que alguma formação comporta (não precisa ser a atual) |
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
- Dá lance quem tem uma formação que comporta o time inteiro mais o lutador do lote, mesmo que a formação atual não tenha vaga da classe. O lutador comprado não entra sozinho: fica na reserva até o jogador escolher uma formação que comporte o time (só essas aparecem disponíveis) e clicar na vaga dele. Enquanto espera, não dá lance; se os lotes acabarem antes, o leilão espera essa escolha. Bots escolhem sozinhos
- Passar: quem está levando não pode passar. Quando nenhum outro jogador pode mais dar lance (passou, não tem vaga ou não tem saldo), o lote fecha na hora
- Lote que ninguém pode comprar é pulado sem abrir; o leilão normal acaba quando os lotes acabam ou todos os times estão completos
- Intervalo de 2,2 s entre lotes, com o carimbo do resultado (É seu!, Vendido, Sem dono) e o nome do próximo lote
- Lote sem lance fica sem dono e sai do jogo
- Quando os lotes normais acabam (ou todos completam o time), quem tiver vaga vazia recebe de graça personagens de nível **Tiriça** (o pior, OVR 62 a 67), sorteados entre os personagens que já são Tiriça no pool, sempre da classe da vaga na formação que o time está usando naquele momento. Saem primeiro os que ninguém tem; quando acabam, o mesmo Tiriça se repete em outro time (nunca de outra classe nem um personagem de nível maior rebaixado). Na passagem para o Chorinho (11 s) uma porta de aço desce sobre a tela e vira, carta por carta, os Tiriças de todos os jogadores, explicando que são das vagas que ficaram vazias; a porta sobe e a tela passa para um fundo azul-petróleo, que vale até o fim do Chorinho. Se os lotes acabam e alguém ainda não escolheu a vaga do último lutador, a espera acontece na própria tela do leilão, e a passagem só começa depois
- **Chorinho**: depois dos Tiriças vêm rodadas extras. Cada rodada leiloa um lutador de cada classe que aparece em alguma formação, sorteado entre os que sobraram, com níveis altos raros de propósito (comum 80%, raro 16%, lendário 4%; no leilão normal é a proporção do pool). Há tantas rodadas quanto o maior número de Tiriças de uma mesma classe num time (no mínimo uma)
- No Chorinho todos podem dar lance, mesmo com o time completo, usando o saldo inteiro. Quem ganha escolhe qual lutador daquela classe sai do próprio time (pode manter um de OVR mais baixo, se gostar dele); o que sai deixa o jogo. O próximo lote espera a escolha; se o tempo acabar (12 s), sai o de menor OVR. Bots e quem só tem uma vaga da classe trocam na hora. Só paga quando a troca fecha. Dá para usar só para atrapalhar quem precisa. A formação fica travada durante o Chorinho. No leilão normal continua impossível comprar além das vagas ou substituir quem já foi comprado
- Durante o leilão dá para trocar de formação, desde que todos os lutadores (inclusive o da reserva) caibam nas vagas da própria classe

Validação do lance (no servidor):
- rejeitar se lote errado ou encerrado, sem vaga, valor não inteiro ou <= lance atual, ou acima do máximo
- ao aceitar: fim = max(fim, agora + 3000); versao++

## Modo sem formação
Escolhido na criação da partida (sala online ou treino). Vale tudo do leilão acima, menos o que depende de formação:
- Não há fase de formação nem vagas por classe: cada um monta o time que quiser, até o limite de 3 ou 5. O lutador comprado entra direto no time
- Com o time cheio dá para continuar dando lance em qualquer lote, usando o saldo inteiro. Quem ganha escolhe qual dos seus sai (qualquer classe); o que sai deixa o jogo, sem reembolso, e só paga quando a troca fecha. Se o tempo acabar (12 s), sai o de menor OVR
- O leilão normal só acaba quando os lotes acabam (time cheio não encerra)
- Posição automática pela classe: Tanque e Guerreiro na frente, os outros atrás, sempre (sem nenhum dos dois, a frente fica vazia). Não existe "fora de posição"
- Vaga vazia no fim recebe um Tiriça do pool, da classe que o time menos tem. Depois vem o Chorinho com uma rodada só (um lutador de cada classe)
- Atenção ao equilíbrio: sem formação algumas composições são bem mais fortes que outras (com OVR igual, as melhores vencem ~80% contra a média de todas as composições)

## Cartas de poder
Etapa entre o Chorinho e o campeonato. Regras em `src/engine/cartas.ts`.
- Cada um vê 5 cartas viradas, escolhe uma e descobre em segredo qual é (40 s). Depois vêm as vezes, uma por jogador (30 s), do time mais forte (soma de OVR) para o mais fraco: quem está pior fica com a última palavra
- Na vez, joga a carta, com animação e som para todos, ou segura na manga (pode ser blefe). Prazo esgotado vale como segurar. Bots e quem saiu jogam sozinhos
- Quando o efeito termina, a carta jogada (e a defesa, se disparou) aparece ao lado, com a descrição e quem mudou. A vez só passa quando quem jogou aperta "Passar a vez" (sozinha depois de 60 s; bots, depois de 7 s)
- Com formação, o lutador que entra é da mesma classe do que sai (menos no Rodízio e no Comunismo, que podem deixar gente fora de posição). Sem formação, vale qualquer classe
- Cada jogador só pode ser atacado uma vez
- Defesa fica escondida e dispara sozinha no primeiro ataque; a vez de quem a gastou é pulada. Não protege das cartas de caos
- Carta rara (menos chance de aparecer): Praga do Tiriça, Entrou na marmita do Renan, Rodízio e Comunismo

| Tipo | Carta | Efeito |
|---|---|---|
| Melhoria | Promoção | Um lutador seu vira outro, um nível acima |
| Melhoria | Roleta | Troca um seu por um sorteado, de qualquer nível |
| Melhoria | Olheiro | Mostra 3 que estão fora dos times; pode ficar com um |
| Melhoria | Segunda chance | Recupera um que ficou sem dono no leilão |
| Ataque | Troca forçada | Troca um lutador seu com um de outro jogador |
| Ataque | Praga do Tiriça | Um lutador de outro vira um Tiriça |
| Ataque | Rebaixamento | Um lutador de outro desce um nível |
| Ataque | Entrou na marmita do Renan | Rouba um lutador: ele entra no lugar de um seu e o dono fica com um Tiriça |
| Ataque | Mandou pro RH | O atacante escolhe quem sai; entra outro do mesmo nível |
| Defesa | Habeas corpus | Bloqueia o ataque |
| Defesa | Uno reverso | Devolve o ataque: no melhor lutador do atacante e, se for troca, entregando o pior do defensor |
| Caos | Rodízio | O melhor de cada um passa para o próximo da ordem |
| Caos | Comunismo | Os melhores de todos os times são embaralhados |
| Caos | Peter | Não faz nada |

## Formações (mapa)
O mapa tem duas linhas: Frente (apanha primeiro) e Trás. Cada formação diz a classe de cada vaga e em que linha ela fica.
A escolha é feita antes do leilão e todos veem o mapa dos outros jogadores, com as vagas preenchidas em tempo real.
Depois do leilão, o jogador pode trocar para qualquer formação do mesmo tamanho; quem ficar numa vaga de outra classe luta **fora de posição**, com 90% do OVR, mas continua na linha da classe dele.

Time de 3:

| Formação | Frente | Trás |
|---|---|---|
| Muralha | 2 Tanques, 1 Guerreiro | |
| Lâminas | 2 Guerreiros | 1 Mago |
| Duelo | 2 Guerreiros | 1 Curandeiro |
| Faísca | 1 Guerreiro | 2 Magos |
| Emboscada | 1 Tanque | 2 Assassinos |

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
| Tiriça | 62 a 67 | Nos lotes do leilão normal (alguns personagens do pool já têm esse OVR) e para preencher vagas vazias no fim do leilão normal (antes do Chorinho) |
| Comum | 72 a 77 | Leilão |
| Raro | 81 a 86 | Leilão |
| Lendário | 89 a 94 | Leilão |

- Atributo efetivo = base da classe x (OVR / 80), sem arredondar na conta
- Na tela, cada atributo aparece de 0 a 100: base x 10 x (OVR / 80), arredondado. Ex.: Mago OVR 90 mostra Ataque 90; Tanque OVR 70 mostra Vida 70
- Assim, um OVR 94 tem atributos cerca de 31% maiores que um OVR 72; o preço no leilão compensa a diferença
- Tiriça: a vaga vazia recebe um personagem que já é Tiriça no pool, com a classe e o OVR dele
- Pirâmide de níveis (meta, no total e dentro de cada classe): Tiriça 35%, Comum 30%, Raro 25%, Lendário 10%. É só orientação na hora de aprovar sugestões
- Entre o melhor de um nível e o pior do seguinte há um vão (5, 4 e 3 pontos). As faixas anteriores eram 60–69, 70–79, 80–87 e 88–95; a média de cada nível quase não mudou, para a zebra continuar igual (07/12/2026)
- O equilíbrio (meta de 45% a 55% de vitória) é medido por classe com o mesmo OVR

### Números das habilidades (ajustados na simulação de 04/12/2026)
| Habilidade | Efeito |
|---|---|
| Guarda (Tanque) | Enquanto o Tanque estiver vivo, o aliado com menor % de PV (fora o Tanque) recebe menos dano: 40% x (OVR do melhor Tanque vivo / 80)² (OVR 70: 31%; 80: 40%; 88: 48%) |
| Golpe forte (Guerreiro) | A cada 3ª ação do Guerreiro, o dano é x1,8 |
| Furtivo (Assassino) | Pode atacar a linha de trás; sempre mira o inimigo com menos PV, em qualquer linha; causa 85% do dano |
| Explosão (Mago) | Atinge todos os inimigos vivos; o dano total (140%) se divide entre eles, no máximo 60% por alvo (3 alvos: ~47% cada; 5 alvos: 28% cada) |
| Cura (Curandeiro) | Se algum aliado estiver abaixo de 70% do PV, cura o mais ferido em 18 x (OVR / 80)⁴ + 1d6 (média no OVR 70: 14; 80: 21,5; 88: 30); senão, ataca |

### Regras da rodada
- Rodada: cada personagem vivo age uma vez, em ordem de velocidade decrescente
- Empate de velocidade: sorteio a cada rodada
- Toda aleatoriedade usa uma semente por partida, para reproduzir o replay e simular em lote
- Dano = max(1, Ataque x 3 - Defesa x 1,5 + 1d6), depois os multiplicadores (vantagem, habilidade, Guarda, posturas)
- Zebra: cada ataque (e cada alvo da Explosão) erra com 20% de chance, sem dano (aparece "Errou"); e 10% das vezes é crítico, com dano x2 (aparece "!")
- Vantagem (+25% dano): Tanque > Assassino > Mago > Tanque. Guerreiro e Curandeiro são neutros
- Posições: dadas pela classe. Tanque e Guerreiro ficam na frente; Assassino, Mago e Curandeiro, atrás. Ninguém muda de linha; se um time não tem ninguém na frente, os de trás viram alvo direto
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
- OVR pesa muito: 5 pontos de média a mais vencem cerca de 83% das vezes; 10 pontos, cerca de 93% (antes do erro e do crítico)

### Zebra: erro e crítico (05/12/2026)
Antes, o favorito quase nunca perdia: um time de Comuns ganhava de um de Lendários só 1 vez em 24 (3 lutadores) e 1 em 70 (5). Por isso cada ataque ganhou 20% de erro e 10% de crítico (x2). Medido com times de classes sorteadas e OVR uniforme dentro do time, 6 mil lutas por cenário:

| Cenário | Time de 3 | Time de 5 |
|---|---|---|
| Mesmo OVR (75 x 75) | 49% x 51% | 49% x 51% |
| 5 pontos de diferença | 27% (fraco) | 22% (fraco) |
| 10 pontos de diferença | 15% (fraco) | 9% (fraco) |
| Comum (70-79) x Lendário (88-95) | 6% (Comum) | 2,5% (Comum) |
| Comum (70-79) x Raro (80-87) | 18% (Comum) | 12% (Comum) |

- Depois da mudança, `npm run simulate`: classes entre 46% e 53% (meta 45% a 55%); formações entre 47% e 53% na média
- Ainda não mexemos no peso do OVR; se a zebra continuar pouca, o próximo passo é reduzir o expoente do OVR nos atributos (testado no protótipo: expoente 0,6 dá 25% de zebra com 10 pontos de diferença no time de 3)
- O que mudou em relação à proposta: PV de Vida x 10 para x 15, Defesa x 1,5 na fórmula, Explosão dividida entre os alvos (140%), Furtivo 85% do dano, Guarda 40%, Cura Ataque x 6, Defensiva recebe -20% (era -25%), fadiga a partir da rodada 8

### OVR nas habilidades (07/12/2026)
Tanques e Curandeiros de OVR alto quase não se destacavam: a Guarda era 40% fixos e a cura usava o menor atributo da classe. Agora as duas crescem com o OVR (fórmulas na tabela de habilidades); no OVR 80 nada mudou. Chance de vitória que uma carta OVR 88 soma em relação a uma 80 da mesma classe (time de 5): Tanque de 8 para 11 pontos, Curandeiro de 5 para 11 (Guerreiro: 10). Do outro lado, Tanques e Curandeiros de OVR baixo ficaram mais fracos.

## Lista de personagens
105 de ~100. Já basta para a maior sala (8 jogadores, time de 5 = 64 lotes).
Classe e nível definidos na planilha "Jogadores RPG"; o OVR de cada um foi sorteado dentro da faixa do nível (faixas antigas) e convertido em 07/12/2026 para as faixas atuais e está fixo em OVERRIDES (src/engine/characters.ts). Piada da habilidade a definir.

Imagens: coloque o arquivo em src/assets/personagens/ com o Id da tabela no nome (ex.: juan-sem-acucar.png). Formatos png, jpg, webp, gif ou avif; quadradas ficam melhor. `npm run imagens` lista quem ainda está sem imagem.

| # | Nome | Id (nome da imagem) | Classe | OVR |
|---|---|---|---|---|
| 1 | Badcalloto | badcalloto | Tanque | 91 |
| 2 | Juan sem açúcar | juan-sem-acucar | Guerreiro | 64 |
| 3 | Destruidor de Carolinas | destruidor-de-carolinas | Assassino | 85 |
| 4 | Judeu Ditador | judeu-ditador | Mago | 82 |
| 5 | Moto | moto | Tanque | 90 |
| 6 | Levanto | levanto | Curandeiro | 82 |
| 7 | Caio | caio | Curandeiro | 75 |
| 8 | Henrique | henrique | Mago | 75 |
| 9 | Wendel | wendel | Guerreiro | 73 |
| 10 | Juan | juan | Assassino | 76 |
| 11 | Lucas | lucas | Tanque | 77 |
| 12 | Caique | caique | Assassino | 76 |
| 13 | Germano | germano | Mago | 76 |
| 14 | Adilson | adilson | Guerreiro | 74 |
| 15 | Adilson Z | adilson-z | Tanque | 89 |
| 16 | João | joao | Curandeiro | 73 |
| 17 | João Corintiano | joao-corintiano | Curandeiro | 84 |
| 18 | João Red Dead | joao-red-dead | Curandeiro | 75 |
| 19 | Batman | batman | Assassino | 74 |
| 20 | Edu | edu | Mago | 76 |
| 21 | Fabio | fabio | Tanque | 77 |
| 22 | Caique Roacutan | caique-roacutan | Guerreiro | 82 |
| 23 | Destruidor de Develop | destruidor-de-develop | Guerreiro | 90 |
| 24 | Caio Neymarzete | caio-neymarzete | Tanque | 84 |
| 25 | Caique Palmeirense | caique-palmeirense | Curandeiro | 63 |
| 26 | Germano Tarado | germano-tarado | Assassino | 81 |
| 27 | Lucas Racista | lucas-racista | Tanque | 82 |
| 28 | Malavazi | malavazi | Mago | 75 |
| 29 | Malavazi mutado discord | malavazi-mutado-discord | Mago | 67 |
| 30 | Dark Fabio | dark-fabio | Assassino | 85 |
| 31 | Adilson Mestre Pokemon | adilson-mestre-pokemon | Guerreiro | 73 |
| 32 | Juan Tiriça | juan-tirica | Guerreiro | 86 |
| 33 | Queijadinha do Pirolla | queijadinha-do-pirolla | Assassino | 90 |
| 34 | Ai que susto | ai-que-susto | Guerreiro | 64 |
| 35 | Engenheira | engenheira | Curandeiro | 73 |
| 36 | Magro Front ou Back? | magro-front-ou-back | Guerreiro | 82 |
| 37 | Henrique Rebaixado | henrique-rebaixado | Mago | 81 |
| 38 | Magro Costela Quebrada | magro-costela-quebrada | Guerreiro | 64 |
| 39 | Fabio Debaixo do Ônibus | fabio-debaixo-do-onibus | Tanque | 66 |
| 40 | IBM | ibm | Assassino | 67 |
| 41 | Negão | negao | Curandeiro | 82 |
| 42 | Dark Adilson | dark-adilson | Curandeiro | 85 |
| 43 | Adilson Tomando Cerveja | adilson-tomando-cerveja | Mago | 86 |
| 44 | Guerreiro VR | guerreiro-vr | Guerreiro | 82 |
| 45 | Joao Obeso | joao-obeso | Curandeiro | 65 |
| 46 | Adilson Na Globo | adilson-na-globo | Tanque | 85 |
| 47 | Apple João | apple-joao | Mago | 81 |
| 48 | Teams Barbearia | teams-barbearia | Mago | 76 |
| 49 | Dal Bello Gorosei | dal-bello-gorosei | Mago | 73 |
| 50 | Japonês do pau grande | japones-do-pau-grande | Assassino | 82 |
| 51 | PH Legendários | ph-legendarios | Curandeiro | 67 |
| 52 | Fresh Woman 3 | fresh-woman-3 | Assassino | 76 |
| 53 | Yuiti no Fresh Woman | yuiti-no-fresh-woman | Tanque | 83 |
| 54 | VAR pinto | var-pinto | Assassino | 89 |
| 55 | Enfermeira Joyce | enfermeira-joyce | Curandeiro | 84 |
| 56 | Caio Traficante | caio-traficante | Curandeiro | 82 |
| 57 | Jojo João | jojo-joao | Curandeiro | 73 |
| 58 | GerQuico | gerquico | Assassino | 74 |
| 59 | Germagro | germagro | Tanque | 62 |
| 60 | Caique Cracudo | caique-cracudo | Mago | 64 |
| 61 | Fabio Banguela | fabio-banguela | Tanque | 65 |
| 62 | Lucas Obeso | lucas-obeso | Tanque | 67 |
| 63 | Juan ??? | juan-2 | Assassino | 75 |
| 64 | Fabio Moisés | fabio-moises | Tanque | 81 |
| 65 | Lucas morto | lucas-morto | Tanque | 66 |
| 66 | Eu comi sua mãe | eu-comi-sua-mae | Mago | 82 |
| 67 | Germano Cafetão | germano-cafetao | Assassino | 67 |
| 68 | Germano Orebas | germano-orebas | Assassino | 76 |
| 69 | Fabio Sleep | fabio-sleep | Tanque | 64 |
| 70 | Edu banguela | edu-banguela | Mago | 66 |
| 71 | Ventilador de Mesa do Edu | ventilador-de-mesa-do-edu | Curandeiro | 73 |
| 72 | Fapeixe | fapeixe | Guerreiro | 82 |
| 73 | Carlos HAHAHA | carlos-hahaha | Guerreiro | 76 |
| 74 | Caique Curintia | caique-curintia | Guerreiro | 81 |
| 75 | Juan Petista | juan-petista | Guerreiro | 73 |
| 76 | Pedrão Absolute Cinema | pedrao-absolute-cinema | Guerreiro | 73 |
| 77 | Fabio Hospitalizado | fabio-hospitalizado | Tanque | 73 |
| 78 | Monitor em Chinês com Tela Verde | monitor-em-chines-com-tela-verde | Tanque | 64 |
| 79 | PETER Parker | peter-parker | Assassino | 64 |
| 80 | Inha da Galera | inha-da-galera | Curandeiro | 64 |
| 81 | Coldeneimes | coldeneimes | Mago | 82 |
| 82 | Julio | julio | Guerreiro | 75 |
| 83 | Peak | peak | Curandeiro | 89 |
| 84 | Carolina Doce de Leite | carolina-doce-de-leite | Assassino | 81 |
| 85 | Corinthians | corinthians | Guerreiro | 93 |
| 86 | Markin | markin | Guerreiro | 66 |
| 87 | Zelda | zelda | Mago | 66 |
| 88 | GTA 6 | gta-6 | Mago | 91 |
| 89 | Germano Superchoque | germano-superchoque | Mago | 84 |
| 90 | Henrique Motoca | henrique-motoca | Assassino | 81 |
| 91 | Henrique Pescas | henrique-pescas | Assassino | 75 |
| 92 | Henrique Roger | henrique-roger | Tanque | 77 |
| 93 | Caio Filé de Frango | caio-file-de-frango | Curandeiro | 81 |
| 94 | Adilson Toninho | adilson-toninho | Tanque | 74 |
| 95 | Germano Kid | germano-kid | Assassino | 74 |
| 96 | Caio Sono | caio-sono | Mago | 74 |
| 97 | Milla | milla | Assassino | 74 |
| 98 | Adilson Xande | adilson-xande | Guerreiro | 73 |
| 99 | Vibrador de Açúcar do Juan | vibrador-de-acucar-do-juan | Curandeiro | 65 |
| 100 | Caio Luigi | caio-luigi | Curandeiro | 66 |
| 101 | Murilo Halloween | murilo-halloween | Assassino | 82 |
| 102 | Linkedisney | linkedisney | Tanque | 63 |
| 103 | ed | ed | Guerreiro | 75 |
| 104 | Murilo Sleep | murilo-sleep | Mago | 63 |
| 105 | Toma Capgemini | toma-capgemini | Guerreiro | 92 |

## Sugestões de personagens
Tela `/sugerir` (link no início) e painel `/admin` (sem link, um usuário e senha nas variáveis `ADMIN_USUARIO` e `ADMIN_SENHA`).
- A pessoa manda nome (até 40), foto (obrigatória, reduzida no navegador; GIF fica parado), classe, nível e, se quiser, o próprio nome. Sem limite de envios nem de sugestões na fila
- A tela mostra o que mais falta, em ordem: os níveis pela distância da meta da pirâmide; as classes por quem tem menos (a meta é todas iguais), com o nível que mais falta em cada uma. Conta só quem já está no pool, não a fila
- O OVR é sorteado só na aprovação, dentro da faixa do nível final; dá para sortear de novo
- No painel dá para mudar nome, classe, nível e foto, e ver antes → depois da pirâmide no pool e na classe. A pirâmide só orienta, não bloqueia. A cor de cada nível cresce com a distância da meta (laranja ▲ acima, azul ▼ abaixo), cheia a partir de 10 pontos
- Nome repetido precisa mudar antes de aprovar. Rejeitada é apagada de vez
- Aprovado entra no próximo leilão (o que está em andamento não muda). Na aba **Editar personagens** qualquer um do pool muda (nome, classe, nível e foto), filtrando por nível e classe e ordenando por OVR. Quem veio de sugestão também pode ser removido; um dos 105 originais não sai, mas pode voltar ao que está no código. A lista de aprovados vai do mais novo ao mais antigo
- Banco SQLite em `DATA_DIR/personagens.db`, com as fotos; botões de backup e de CSV (para a planilha). Só no servidor Node, não na Cloudflare

## Campeonato
- Todos contra todos (8 jogadores = 28 partidas, 7 por jogador)
- Vitória 3, empate 1, derrota 0
- Desempate: personagens vivos, depois vida restante somada
- Final entre os 2 primeiros em melhor de 3

## Stack
React (Vite) + Cloudflare Workers + 1 Durable Object por sala. Alternativa: Node + Socket.IO.
Servidor manda em relógio, saldo, lances e batalha; o cliente só pede e exibe.
Frontend: direção visual e telas feitas com a skill `hallmark`, com arte e identidade próprias (nada copiado da referência).

## Salas online
A sala está em `src/server/room.ts` (sem rede, testada em `room.test.ts`); o contrato com o navegador, em `src/shared/protocol.ts`.
No servidor (`worker/`), cada sala é um Durable Object com o nome igual ao código. API: `POST /api/salas` (criar), `GET /api/salas/:código` (existe? fase?), `POST /api/salas/:código/entrar` (entrar ou voltar com as credenciais), `GET /api/salas/:código/lutas/:jogo` (luta já jogada, para o replay) e `/api/salas/:código/ws` (WebSocket; a primeira mensagem é `auth` com as credenciais, que não vão no endereço). Uma aba nova do mesmo jogador fecha a antiga.
- Criar sala: quem cria é o host. Código de 6 caracteres sem letras ambíguas (sem 0/O, 1/I/L)
- Convite: link `/s/CÓDIGO` (ou só o código); o botão de convite copia ou compartilha o link com uma mensagem pronta
- Sem conta: o navegador guarda `playerId` + `token` no localStorage. Abrir a tela principal ou o link com a sala salva leva de volta à partida em andamento, na mesma vaga
- Na espera: quem chega vira jogador, no lugar de um bot se a sala estiver cheia; com 8 pessoas, o resto assiste
- Depois que a partida começa, quem chega só assiste: vê leilão, mapas, tabela e lutas, mas não joga
- Host: muda as regras, tira alguém (só na espera), passa o posto, começa e adianta as fases. Fora do ar por 30 s, o posto vai para o próximo jogador conectado (e não volta sozinho)
- Formação (60 s): avança quando todos os conectados dão "pronto", no fim do prazo ou quando o host adianta
- Cartas de poder: a escolha acaba quando todos guardam a carta, no fim do prazo ou quando o host adianta; as vezes seguem os próprios prazos
- Leilão: jogador fora do ar há 5 s tem os lances dados por um bot até voltar
- Campeonato: a próxima rodada começa sozinha depois de 12 s (ou quando o host adianta). Velocidade das lutas é a mesma para a sala toda. A rodada só fecha um passo depois do último lance, para todo mundo ver o fim de cada luta
- Telas: as mesmas do treino. Cada uma tem um tabuleiro (só mostra e chama ações) e quem o alimenta: no treino, o relógio e os bots do navegador; no online, a sala (`src/ui/online/OnlineGame.tsx`, com a view convertida em `src/online/adapt.ts`). Quem assiste vê os mesmos tabuleiros sem os controles
- A view não leva as lutas já jogadas lance a lance (pesariam em toda atualização); o replay busca a luta quando alguém abre
- O que nunca sai para o navegador: tokens, sementes, pool, lotes depois do próximo, as cartas dos outros e o sal do campeonato (com ele daria para simular a luta antes e escolher a postura)
- Sala sem ninguém conectado por 2 h é apagada. O estado é JSON: se o servidor reiniciar no meio de uma luta, ela é refeita igual (mesma semente e mesmas trocas de postura)

## Referência: https://100pracada.thefenomeno.com/
Usada só como referência de mecânica. Usar código, nome e arte próprios.
- Sala de 2-16, link/código de 6 caracteres, sem conta (ID aleatório no navegador), bots, salas públicas
- Saldo fixo por jogador; reserva por vaga vazia; sobras preenchem times de graça
- Lote de 10 s; todo lance garante >= 3 s
- WebSocket com HTTP de reserva, estado versionado

## Em aberto
- Lista de 105 nomes completa (acrescentar só se o time quiser mais)
- Rever o OVR de cada personagem (hoje sorteado dentro da faixa do nível; ajustar à mão em OVERRIDES e na planilha)
- OVR decide muito (5 pontos de média = ~75% a 80% de vitória). Erro e crítico já deram zebra; falta decidir se reduz o peso do OVR (afeta o preço no leilão)
- Imagens dos personagens: 105 de 105 (`npm run imagens` lista quem falta)
- Mais formações? Hoje são 5 por tamanho de time; toda nova precisa passar pela simulação

## Próximos passos
1. ~~Protótipo no navegador: leilão contra bots + batalha~~ (feito)
2. ~~Simular milhares de batalhas; meta de vitória por classe entre 45% e 55%~~ (feito; repetir quando classe e OVR dos personagens forem definidos)
3. Salas online com link e reconexão
   - ~~Sala no servidor, sem rede: fases, host, convite, espectador, reconexão, testes~~ (feito)
   - ~~Transporte: Cloudflare Worker + Durable Object por sala, WebSocket, alarme no `nextWakeAt()` da sala~~ (feito: `worker/`, teste de ponta a ponta em `npm run test:online`)
   - ~~Navegador: rotas `/` e `/s/:código`, credenciais no localStorage, hook `useRoom()`, tela de espera com convite~~ (feito: `src/online/` e `src/ui/online/`)
   - ~~Telas no modo online: formação, leilão com o relógio do servidor, time, campeonato ao vivo vindo do servidor, espectador~~ (feito)
   - Publicar (precisa de conta Cloudflare)
4. ~~Campeonato, formação e postura ao vivo no modo online~~ (feito junto com as telas online)

## Como rodar
- Instalar: npm install
- Jogar online: npm run dev:server e npm run dev (dois terminais), e abrir http://localhost:5173
- Treinar contra bots (protótipo sem servidor): http://localhost:5173/bots (com ?rapido no fim do endereço, cada lote dura 1,5 s, para testes)
- Testes: npm test
- Servidor das salas (local): npm run dev:server (servidor Node na porta 8787; o Vite repassa /api para ele). npm run dev:cloudflare roda a versão Worker, sem sugestões
- Painel /admin local: copiar .env.example para .env e trocar a senha
- Teste de ponta a ponta das salas: com o servidor rodando, npm run test:online
- Equilíbrio das batalhas: npm run simulate
- Duração e preços do leilão com bots: npm run simulate:auction
- Só o confronto entre formações: npm run simulate -- 6000 formacoes
- Buscar formações equilibradas: npx tsx scripts/search-formations.ts <tamanho> <jogos> <jogosPorPar> <mínimoPorClasse> <quantas>
- Imagens que faltam: npm run imagens
- Números da batalha ficam em RULES (src/engine/battle.ts); formações em FORMATIONS (src/engine/formations.ts); classe e OVR fixos de cada personagem, em OVERRIDES (src/engine/characters.ts)
