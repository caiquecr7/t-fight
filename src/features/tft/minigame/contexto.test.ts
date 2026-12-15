import { describe, expect, it } from 'vitest';
import {
  CONTEXTO_INTRO_MS,
  CONTEXTO_PLAY_MS,
  contextoWordPoolSize,
  createContextoState,
  normalizeContextoWord,
  scoreContextoGuess,
  startContextoPlaying,
  stepContextoState,
  submitContextoGuess,
  toPublicContextoView,
} from './contexto';

describe('Minigame Contexto PT-BR', () => {
  it('tem mais de 500 palavras secretas aleatórias no dicionário semântico', () => {
    expect(contextoWordPoolSize()).toBeGreaterThan(500);
  });

  it('normaliza acentos, maiúsculas e espaços corretamente', () => {
    expect(normalizeContextoWord('  Café! ')).toBe('cafe');
    expect(normalizeContextoWord('AVIÃO')).toBe('aviao');
    expect(normalizeContextoWord('Guarda-Chuva')).toBe('guarda-chuva');
  });

  it('ranqueia exata (#1), muito próxima (#2..#36), próxima (#36..#180) e distante (>1000) em puzzles e micro-clusters', () => {
    const exact = scoreContextoGuess('cafe', 'Café');
    expect('rank' in exact && exact.rank).toBe(1);

    const superClose = scoreContextoGuess('cafe', 'expresso');
    expect('rank' in superClose && superClose.rank).toBeLessThanOrEqual(10);
    expect('rank' in superClose && superClose.rank).toBeGreaterThanOrEqual(2);

    const stemMatch = scoreContextoGuess('cafe', 'cafezinho');
    expect('rank' in stemMatch && stemMatch.rank).toBeLessThanOrEqual(30);

    const near = scoreContextoGuess('cafe', 'bolo');
    expect('rank' in near && near.rank).toBeGreaterThanOrEqual(30);
    expect('rank' in near && near.rank).toBeLessThanOrEqual(180);

    // Palavra sorteada de micro-cluster (ex.: tubarão -> baleia perto, martelo longe!)
    const sharkExact = scoreContextoGuess('tubarao', 'Tubarão');
    const sharkClose = scoreContextoGuess('tubarao', 'baleia');
    const sharkFar = scoreContextoGuess('tubarao', 'martelo');
    expect('rank' in sharkExact && sharkExact.rank).toBe(1);
    expect('rank' in sharkClose && sharkClose.rank).toBeLessThanOrEqual(40);
    expect('rank' in sharkFar && sharkFar.rank).toBeGreaterThan(1000);
  });

  it('inicia na intro com contagem de 5s, bloqueia chutes antes de abrir e não vaza palavra secreta', () => {
    const state = createContextoState({
      stage: 2,
      players: [
        { id: 'p1', nome: 'Edu', bot: false },
        { id: 'p2', nome: 'Caio', bot: false },
      ],
      seed: 42,
      now: 10_000,
    });

    expect(state.status).toBe('intro');
    expect(toPublicContextoView(state, 'p2').secretWord).toBeNull();
    // Antes do fim da contagem de 5s não aceita chute
    expect(submitContextoGuess(state, 'p1', 'agua', 12_000).ok).toBe(false);

    // Após o tempo de intro + 5s -> abre fase 'playing'
    const opened = stepContextoState(state, 10_000 + CONTEXTO_INTRO_MS);
    expect(opened.justStarted).toBe(true);
    expect(state.status).toBe('playing');

    const g1 = submitContextoGuess(state, 'p1', 'agua', 17_000);
    expect(g1.ok).toBe(true);

    const viewP2 = toPublicContextoView(state, 'p2');
    expect(viewP2.secretWord).toBeNull();
    expect(viewP2.meGuesses).toHaveLength(0);
    expect(viewP2.standings.find((s) => s.id === 'p1')?.guessCount).toBe(1);
  });

  it('premia SOMENTE o 1º lugar (vencedor único) e revela a palavra secreta ao final', () => {
    const state = createContextoState({
      stage: 2,
      players: [
        { id: 'p1', nome: 'Edu', bot: false },
        { id: 'p2', nome: 'Caio', bot: false },
      ],
      seed: 123,
      now: 10_000,
    });
    startContextoPlaying(state, 16_600);

    // p2 chuta uma palavra qualquer e p1 acerta a palavra exata
    submitContextoGuess(state, 'p2', 'agua', 17_000);
    const hit = submitContextoGuess(state, 'p1', state.secretWord, 18_000);
    expect(hit.ok).toBe(true);
    expect(hit.ok && hit.entry.rank).toBe(1);

    // Avança -> entra em reveal
    const rev = stepContextoState(state, 16_600 + CONTEXTO_PLAY_MS);
    expect(rev.justRevealed).toBe(true);
    expect(state.status).toBe('reveal');

    const view = toPublicContextoView(state, 'p1');
    expect(view.secretWord).toBe(state.secretWord);
    // Somente o 1º lugar ganha prêmio; o 2º fica com null!
    expect(view.standings[0].id).toBe('p1');
    expect(view.standings[0].reward?.items).toContain('duplicador_duplo');
    expect(view.standings[1].id).toBe('p2');
    expect(view.standings[1].reward).toBeNull();

    // Avança até o fim do reveal
    const done = stepContextoState(state, state.deadline);
    expect(done.finished).toBe(true);
  });
});
