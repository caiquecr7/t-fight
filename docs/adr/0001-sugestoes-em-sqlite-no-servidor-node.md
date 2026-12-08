# Sugestões e personagens aprovados em SQLite, só no servidor Node

Aprovar uma **Sugestão** precisa colocar o personagem no **Pool** sem commit nem deploy, então o jogo passa a ter um banco: um arquivo SQLite em `DATA_DIR`, com as fotos dentro dele. O Pool é a soma dos personagens escritos no código com os aprovados no banco.

## Considered Options

- **Postgres:** mais um serviço para configurar e manter, sem ganho para centenas de linhas e um único contêiner.
- **Cloudflare (D1/R2):** exigiria uma segunda implementação. O Worker continua servindo o jogo, sem o formulário.
- **Aprovar gerando commit:** o personagem só apareceria depois de um novo deploy.
- **Levar os personagens do código para o banco:** deixaria o treino, os testes e as simulações dependentes do banco.

## Consequences

- O que o painel muda num personagem do código fica no banco e vale mais que o código naquela instalação, até alguém usar **Voltar ao original**.
- Sem volume persistente em `DATA_DIR`, um redeploy apaga os aprovados e essas mudanças.
- O backup é por conta do jogo (botão no `/admin`), e cada instalação tem os seus próprios aprovados.
