import { describe, expect, it } from 'vitest';
import { POOL } from '../../../core/characters';
import {
  autoCompleteLiarsDraft,
  callLiarsBluff,
  CARD_INTRO_DURATION_MS,
  countMatchingDiceWithJokers,
  createLiarsDraft,
  currentTurnPlayerId,
  DICE_ROLL_DURATION_MS,
  isValidLiarsBid,
  markLiarsTutorialReady,
  openLiarsTutorial,
  placeLiarsBid,
  ROULETTE_DURATION_MS,
  setLiarsPlayerExpression,
  SLOTS_DURATION_MS,
  stepLiarsDraft,
  TFT_DRAFT_TEAM_SIZE,
  toPublicLiarsDraftView,
} from './liarsDraft';

const ENTRANTS = [
  { id: 'p1', nome: 'Edu', bot: false },
  { id: 'p2', nome: 'Amigo', bot: false },
  { id: 'b1', nome: 'Bot 1', bot: true },
  { id: 'b2', nome: 'Bot 2', bot: true },
];

describe("Máquina de Prêmios T-Systems + Dados do Mentiroso (Liar's Bar) v2", () => {
  it('conta dado 1 ★ como CORINGA universal somando junto com qualquer face apostada', () => {
    const dice = {
      p1: [1, 1, 4, 2, 5],
      p2: [4, 3, 6, 1, 2],
    };
    const res = countMatchingDiceWithJokers(dice, 4);
    expect(res.faceExactCount).toBe(2);
    expect(res.jokerCount).toBe(3);
    expect(res.totalMatching).toBe(5);
  });

  it('valida subidas de aposta estilo Liars Bar (maior quantidade OU mesma quantidade com face maior)', () => {
    expect(isValidLiarsBid(null, 2, 3, 20)).toBe(true);
    expect(isValidLiarsBid(null, 2, 1, 20)).toBe(false);
    const prev = { playerId: 'p1', quantity: 4, face: 4 as const };
    expect(isValidLiarsBid(prev, 4, 4, 20)).toBe(false);
    expect(isValidLiarsBid(prev, 4, 3, 20)).toBe(false);
    expect(isValidLiarsBid(prev, 4, 5, 20)).toBe(true);
    expect(isValidLiarsBid(prev, 5, 2, 20)).toBe(true);
  });

  it('percorre Roleta -> Card Intro -> Tutorial Pausado c/ Check de todos -> Sorteio de Dados -> Máquina -> Bar c/ A/D & Caretas -> Revelação', () => {
    let now = 10_000;
    let s = createLiarsDraft(ENTRANTS, POOL, 7777, now, 100);
    expect(s.stage).toBe('roulette');

    // Sem spoiler dos dados durante a roleta da carta!
    expect(toPublicLiarsDraftView(s, 'p1').round?.meDice).toEqual([]);

    // 1. Roleta termina -> Card Intro ("ESSA FOI A CARTA SORTEADA!")
    now += ROULETTE_DURATION_MS + 20;
    s = stepLiarsDraft(s, POOL, now).state;
    expect(s.stage).toBe('card_intro');
    expect(toPublicLiarsDraftView(s, 'p1').round?.meDice).toEqual([]);

    // 2. Qualquer humano clica em "Quer saber como funciona o jogo?" -> PAUSA o tempo para toda a sala!
    s = openLiarsTutorial(s, 'p2', now + 1200);
    expect(s.tutorial.open).toBe(true);
    expect(s.tutorial.openedByName).toBe('Amigo');
    expect(s.stageDeadline).toBeNull();

    // Relógio avança 30 segundos, mas como o tutorial está aberto a partida continua pausada em card_intro!
    now += 30_000;
    expect(stepLiarsDraft(s, POOL, now).changed).toBe(false);
    expect(s.stage).toBe('card_intro');

    // p1 dá check ✅ -> ainda falta p2
    s = markLiarsTutorialReady(s, 'p1', now);
    expect(s.tutorial.open).toBe(true);
    // p2 dá check ✅ -> todos prontos! Tutorial fecha e retoma contagem!
    s = markLiarsTutorialReady(s, 'p2', now);
    expect(s.tutorial.open).toBe(false);
    expect(s.stageDeadline).not.toBeNull();

    // Tutorial reaberto: p2 está offline e p1 dá o check -> fecha sem esperar quem caiu.
    s = openLiarsTutorial(s, 'p1', now);
    s = markLiarsTutorialReady(s, 'p1', now, false, new Set(['p1']));
    expect(s.tutorial.open).toBe(false);

    // 3. Avança para Sorteio dos Dados ('dice_roll') -> agora sim meDice aparece pro dono, mas allDice segue oculto!
    now += CARD_INTRO_DURATION_MS + 20;
    s = stepLiarsDraft(s, POOL, now).state;
    expect(s.stage).toBe('dice_roll');
    const pubDice = toPublicLiarsDraftView(s, 'p1');
    expect(pubDice.round?.meDice.length).toBe(5);
    expect(pubDice.round?.allDice).toBeNull();

    // 4. Avança para Máquina T-Systems ('slots') e depois Mesa do Bar ('bidding')
    now += DICE_ROLL_DURATION_MS + 20;
    s = stepLiarsDraft(s, POOL, now).state;
    expect(s.stage).toBe('slots');

    now += SLOTS_DURATION_MS + 20;
    s = stepLiarsDraft(s, POOL, now).state;
    expect(s.stage).toBe('bidding');

    // 5. Jogador move a cabeça com WASD, acompanha o mouse com os olhos e faz careta ao vivo!
    s = setLiarsPlayerExpression(s, 'p1', { look: -1, moveY: -1, eyeX: 0.72, eyeY: -0.45, careta: 'tongue' });
    const p1Exp = s.players.find((p) => p.id === 'p1');
    expect(p1Exp?.look).toBe(-1);
    expect(p1Exp?.moveY).toBe(-1);
    expect(p1Exp?.eyeX).toBe(0.72);
    expect(p1Exp?.eyeY).toBe(-0.45);
    expect(p1Exp?.careta).toBe('tongue');

    // 6. Aposta exagerada -> próximo grita MENTIROSO!
    const firstId = currentTurnPlayerId(s)!;
    s = placeLiarsBid(s, firstId, 19, 6, now);
    const secondId = currentTurnPlayerId(s)!;
    s = callLiarsBluff(s, secondId, now + 300);
    expect(s.stage).toBe('reveal');
    const rev = s.currentRound?.reveal;
    expect(rev).not.toBeNull();
    // Ordem de revelação: começa em quem acusou (secondId) e termina SEMPRE no acusado (firstId)!
    expect(rev?.revealOrder[0]).toBe(secondId);
    expect(rev?.revealOrder[rev.revealOrder.length - 1]).toBe(firstId);
    expect(rev?.revealOrder.length).toBe(ENTRANTS.length);
    expect(toPublicLiarsDraftView(s, 'p1').round?.allDice).not.toBeNull();
  });

  it('autoCompleteLiarsDraft completa as 2 rodadas e entrega 3 heróis variados do matchRoster para cada jogador', () => {
    const done = autoCompleteLiarsDraft(createLiarsDraft(ENTRANTS, POOL, 98765, 1000, 100), POOL);
    expect(done.done).toBe(true);
    expect(done.matchRoster.length).toBe(45);

    const rosterIds = new Set(done.matchRoster.map((c) => c.id));
    for (const p of done.players) {
      expect(p.team.length).toBe(TFT_DRAFT_TEAM_SIZE);
      for (const u of p.team) {
        expect(rosterIds.has(u.char.id)).toBe(true);
      }
    }
  });
});
