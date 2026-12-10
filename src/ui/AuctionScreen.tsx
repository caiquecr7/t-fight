import { useEffect, useRef, useState } from 'react';
import { play } from './sound';
import {
  canStillBid,
  chooseSwap,
  chorinhoStarting,
  createAuction,
  currentLot,
  freeSlots,
  lotInfo,
  lotOpen,
  maxBid,
  modoLivre,
  passLot,
  placeBid,
  placeReserve,
  reservaDe,
  setFormation,
  tick,
  type ActionResult,
  type AuctionPlayer,
  type AuctionState,
  type Owned,
} from '../engine/auction';
import { botDecide, botValuation } from '../engine/bots';
import type { Character } from '../engine/characters';
import { CLASSES, type ClassId } from '../engine/classes';
import { getPool } from '../online/pool';
import { formationName, formationsFor, LIVRE } from '../engine/formations';
import { hashSeed, mulberry32, shuffle } from '../engine/rng';
import { ME } from '../game';
import { money } from './common';
import { Avatar } from './avatar';
import { ChorinhoDoor, etapaDaPorta } from './ChorinhoDoor';
import { FormationMap, FormationStrip, mapSlots, Portrait } from './field';
import { LotCard } from './LotCard';
import { AuctionStage, teamStrength, type AuctionView } from './AuctionStage';
import type { RoomSetup } from './Lobby';
import { useMe } from './me';

const TICK_MS = 200;

export interface Person {
  id: string;
  nome: string;
  bot: boolean;
  formacao: string;
}

interface Props {
  room: RoomSetup;
  people: Person[];
  onDone: (s: AuctionState) => void;
  onContinue: () => void;
}

/**
 * O que o jogador pode fazer no leilão. Cada ação devolve a mensagem de erro (ou null se deu certo):
 * no treino, o motor roda aqui mesmo; no online, a sala no servidor responde.
 */
export interface AuctionActions {
  bid: (valor: number) => Promise<string | null>;
  pass: () => Promise<string | null>;
  pickOut: (slot: number) => Promise<string | null>;
  /** Põe o lutador ganho (reserva) na vaga escolhida da formação atual. */
  placeSlot: (slot: number) => Promise<string | null>;
  changeFormation: (id: string) => Promise<string | null>;
}

/** Treino contra bots: o leilão roda no navegador (relógio + bots) e o tabuleiro mostra. */
export function AuctionScreen({ room, people, onDone, onContinue }: Props) {
  const [state, setState] = useState<AuctionState>(() =>
    createAuction(room.teamSize, people, getPool(), hashSeed(`${room.nome}:${Date.now()}`), Date.now(), {
      modo: room.modo,
      lotMs: room.lotMs,
      gapMs: room.lotMs < 5000 ? 900 : 2200,
      swapMs: room.lotMs < 5000 ? 8000 : 12_000,
    }),
  );
  const [now, setNow] = useState(() => Date.now());

  const ref = useRef(state);
  const rng = useRef(mulberry32(state.seed ^ 0xb075));
  const limits = useRef<{ lot: number; values: Record<string, number> }>({ lot: -1, values: {} });
  const doneSent = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  function commit(next: AuctionState) {
    ref.current = next;
    setState(next);
  }

  // Relógio + bots.
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      let s = tick(ref.current, t);
      if (s.status === 'encerrado') {
        if (s !== ref.current) commit(s);
        if (!doneSent.current) {
          doneSent.current = true;
          onDoneRef.current(s);
        }
        return;
      }
      if (limits.current.lot !== s.lotIndex) {
        const values: Record<string, number> = {};
        for (const p of s.players) if (p.bot) values[p.id] = botValuation(s, p.id, rng.current);
        limits.current = { lot: s.lotIndex, values };
      }
      for (const p of shuffle(rng.current, s.players.filter((x) => x.bot))) {
        const move = botDecide(s, p.id, limits.current.values[p.id] ?? 0, rng.current, t);
        if (move === null) continue;
        const r = move === 'passar' ? passLot(s, p.id, t) : placeBid(s, p.id, move, t);
        if (r.ok) {
          s = r.state;
          if (move !== 'passar') break;
        }
      }
      if (s !== ref.current) commit(s);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const apply = (r: ActionResult) => {
    if (!r.ok) return Promise.resolve(r.erro);
    commit(r.state);
    return Promise.resolve(null);
  };
  const actions: AuctionActions = {
    bid: (valor) => apply(placeBid(ref.current, ME, valor, Date.now())),
    pass: () => apply(passLot(ref.current, ME, Date.now())),
    pickOut: (slot) => apply(chooseSwap(ref.current, ME, slot, Date.now())),
    placeSlot: (slot) => apply(placeReserve(ref.current, ME, slot, Date.now())),
    changeFormation: (id) => apply(setFormation(ref.current, ME, id)),
  };

  return <AuctionBoard state={state} now={now} actions={actions} onContinue={onContinue} />;
}

interface BoardProps {
  state: AuctionState;
  /** Relógio usado na tela (no online, o do servidor). */
  now: number;
  actions: AuctionActions;
  /** Botão do fim do leilão (no online a sala passa sozinha para a montagem do time). */
  onContinue?: () => void;
}

/** O leilão na tela: o lote, os lances, o seu mapa e a sala ao vivo. Quem só assiste vê sem os controles. */
export function AuctionBoard({ state, now, actions, onContinue }: BoardProps) {
  const meId = useMe();
  const [erro, setErro] = useState('');

  // Sons quando um lote fecha ou alguém cobre seu lance.
  const seenSales = useRef(state.vendas.length);
  const lastLeader = useRef<string | null>(null);
  useEffect(() => {
    const sales = state.vendas.slice(seenSales.current);
    seenSales.current = state.vendas.length;
    for (const v of sales) {
      if (v.playerId) play(v.playerId === meId ? 'compra' : 'vendido');
    }
    const leader = state.bid?.playerId ?? null;
    if (meId && lastLeader.current === meId && leader && leader !== meId) play('cobriram');
    lastLeader.current = leader;
  }, [state, meId]);

  const porta = state.status === 'rodando' && chorinhoStarting(state, now) ? etapaDaPorta(state, now) : null;
  // Fundo de outra cor no Chorinho; a troca acontece com a porta fechada.
  const noChorinho = state.status === 'rodando' && state.fase === 'chorinho' && porta !== 'venda';
  useEffect(() => {
    if (!noChorinho) return;
    document.documentElement.dataset.fase = 'chorinho';
    return () => {
      delete document.documentElement.dataset.fase;
    };
  }, [noChorinho]);

  async function bid(valor: number) {
    const e = await actions.bid(valor);
    if (e) return setErro(e);
    setErro('');
    play('lance');
  }

  async function run(action: () => Promise<string | null>) {
    setErro((await action()) ?? '');
  }

  if (state.status === 'encerrado') return <AuctionOver state={state} onContinue={onContinue} />;
  const aberto = currentLot(state);
  // Os lotes acabaram e falta alguém escolher a vaga do lutador ganho: a tela continua a mesma, só espera.
  const lot = aberto ?? state.lots.at(-1)!;
  const me = meId ? state.players.find((p) => p.id === meId) : undefined;
  const inGap = now < state.lotStartsAt;
  const waiting = !aberto && !inGap;
  const open = !!aberto && lotOpen(state, now);
  const remaining = Math.max(0, waiting ? (state.esperaDesde ?? now) + state.config.reservaMs - now : state.lotEndsAt - now);
  const barra = waiting ? state.config.reservaMs : state.config.lotMs;
  const secondsLeft = Math.ceil(remaining / 1000);
  const urgent = open && remaining <= 3000;
  const esperando = state.players.filter((p) => p.id !== meId && reservaDe(p)).map((p) => p.nome);
  const reserva = me ? reservaDe(me) : undefined;
  // O lote que acabou de fechar (os pulados por falta de interessados vêm depois dele na lista).
  let skipped = 0;
  while (skipped < state.vendas.length && state.vendas.at(-1 - skipped)!.motivo === 'sem-interessados') skipped++;
  const lastSale = skipped < state.vendas.length ? state.vendas.at(-1 - skipped)! : undefined;
  // No intervalo entre lotes, o card continua mostrando quem acabou de ser vendido, embaixo do carimbo.
  const troca = state.troca;
  const myTroca = me && troca?.playerId === me.id ? troca : null;
  // Com a porta fechada o resultado do último lote já passou: o que aparece depois é o Chorinho.
  const showSale = (inGap || waiting) && !!lastSale && (!porta || porta === 'venda');
  const shown = troca ? troca.char : showSale ? lastSale.char : lot;
  const shownIndex = troca ? state.lotIndex - 1 : showSale ? state.lotIndex - skipped - 1 : state.lotIndex;
  const info = lotInfo(state, shownIndex);
  const cardDown = !troca && inGap && !showSale;
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.nome ?? '?';

  const stage = (
      <section className="lot" data-classe={shown.classe} data-urgent={urgent || undefined} aria-labelledby="lote-nome">
        <div className="timebar" aria-hidden="true">
          <span
            className="timebar__fill"
            style={{ transform: `scaleX(${inGap ? 1 : Math.min(1, remaining / barra)})` }}
          />
        </div>
        <div className="lot__table">
          <p className="lot__count">
            {info.chorinho ? (
              <>
                <span className="lot__phase">Chorinho</span> Rodada {info.rodada} de {info.rodadas} · lote {info.lote} de {info.total}
              </>
            ) : (
              <>
                Lote {info.lote} de {info.total}
              </>
            )}
          </p>
          <span className="lot__deck" aria-hidden="true">
            T
          </span>
          {/* Nova key a cada lote: a carta anterior sai para a esquerda e a nova entra da direita virada para baixo. */}
          <div className="lot__scale">
            <LotDeckCard shown={shown} cardDown={cardDown} />
          </div>
        </div>
        {porta && porta !== 'venda' && (
          <div className="stamp stamp--chorinho" role="status">
            <span className="stamp__word">Chorinho</span>
            <span className="stamp__detail">O primeiro lote vai abrir.</span>
          </div>
        )}
        {waiting && !troca && (
          <div className="stamp" role="status">
            <span className="stamp__word">Quase lá</span>
            <span className="stamp__detail">
              {reserva
                ? `${reserva.char.nome} ganhou o último lote. Escolha a vaga dele no seu mapa: em ${secondsLeft} s o jogo escolhe por você.`
                : `Esperando ${esperando.join(' e ')} escolher a vaga do lutador que ganhou (${secondsLeft} s).`}
            </span>
          </div>
        )}
        {me && myTroca && (
          <div className="stamp stamp--swap" role="dialog" aria-labelledby="troca-titulo">
            <span className="stamp__word">É seu!</span>
            <span id="troca-titulo" className="stamp__detail">
              {myTroca.char.nome} por {money(myTroca.valor)}. Quem sai do seu time?
            </span>
            <div className="swap-options" role="group" aria-label="Quem sai do time">
              {myTroca.opcoes.map((slot) => {
                const o = me.time.find((x) => x.slot === slot);
                if (!o) return null;
                return (
                  <button key={slot} type="button" className="btn btn--secondary swap-option" onClick={() => run(() => actions.pickOut(slot))}>
                    <Portrait char={o.char} size="sm" />
                    <span className="swap-option__name">{o.char.nome}</span>
                    <span className="swap-option__meta">
                      OVR {o.char.ovr}
                      {o.tirica ? ' · Tiriça' : ` · pago ${money(o.preco)}`}
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="stamp__note">
              Em {Math.max(0, Math.ceil((myTroca.prazo - now) / 1000))} s, sai quem tem o menor OVR (
              {me.time.find((x) => x.slot === myTroca.padrao)?.char.nome}).
            </span>
          </div>
        )}
        {troca && !myTroca && (
          <div className="stamp" role="status">
            <span className="stamp__word">Vendido</span>
            <span className="stamp__detail">
              {troca.char.nome} para {nameOf(troca.playerId)} por {money(troca.valor)}. Escolhendo quem sai do time…
            </span>
          </div>
        )}
        {!troca && !waiting && inGap && showSale && (
          <div className="stamp" role="status">
            <span className="stamp__word">
              {meId && lastSale.playerId === meId ? 'É seu!' : lastSale.playerId ? 'Vendido' : 'Sem dono'}
            </span>
            <span className="stamp__detail">
              {lastSale.char.nome}
              {lastSale.playerId ? ` para ${nameOf(lastSale.playerId)} por ${money(lastSale.valor)}` : ''}
              {lastSale.substituiu && `, no lugar de ${lastSale.substituiu.nome}`}
              {skipped > 0 && `. ${skipped === 1 ? 'Um lote pulado' : `${skipped} lotes pulados`}: ninguém ${modoLivre(state) ? 'podia comprar' : 'tinha vaga'}.`}
            </span>
          </div>
        )}
        {!troca && !porta && inGap && !lastSale && (
          <div className="stamp" role="status">
            <span className="stamp__word">Prepare-se</span>
            <span className="stamp__detail">O primeiro lote vai abrir.</span>
          </div>
        )}
      </section>
  );

  const canAct = !!me && open && canStillBid(state, me);
  const iLead = !!me && state.bid?.playerId === me.id;
  const myMap = me ? (
    <MyMap
      state={state}
      me={porta === 'venda' ? { ...me, time: me.time.filter((o) => !o.tirica) } : me}
      highlight={reserva ? reserva.char.classe : (myTroca ? myTroca.char.classe : canAct || iLead ? lot.classe : null)}
      onPick={reserva ? (slot) => void run(() => actions.placeSlot(slot)) : undefined}
      onChangeFormation={(id) => run(() => actions.changeFormation(id))}
      reserva={reserva}
    />
  ) : null;

  // Antes da porta fechar os mapas ainda mostram as vagas vazias: os Tiriças são revelados nela.
  const naTela = porta === 'venda' ? { ...state, players: state.players.map((p) => ({ ...p, time: p.time.filter((o) => !o.tirica) })) } : state;
  const view: AuctionView = {
    state: naTela, now, meId, me: naTela.players.find((p) => p.id === meId), lot, open, inGap, waiting, urgent, secondsLeft, myTroca, stage, myMap,
    bid: (valor) => void bid(valor),
    pass: () => void run(actions.pass),
    erro,
  };
  return (
    <>
      <AuctionStage v={view} />
      {porta && <ChorinhoDoor state={state} meId={meId} etapa={porta} />}
    </>
  );
}

interface MyMapProps {
  state: AuctionState;
  me: AuctionPlayer;
  /** Vagas destacadas (onde o lance ou a reserva pode entrar). */
  highlight: ClassId | null;
  /** Com lutador na reserva, clicar numa vaga destacada põe ele ali. */
  onPick?: (slot: number) => void;
  onChangeFormation: (id: string) => void;
  reserva: Owned | undefined;
}

/** Seu mapa de batalha, a troca de formação e o lutador que espera vaga. Formação que não comporta o time fica travada. */
function MyMap({ state, me, highlight, onPick, onChangeFormation, reserva }: MyMapProps) {
  const livre = me.formacao === LIVRE;
  const vagas = freeSlots(state, me);
  const chorinho = state.fase === 'chorinho';
  return (
    <section className="my-map" aria-labelledby="meu-mapa">
      <div className="my-map__head">
        <h2 id="meu-mapa" className="with-avatar">
          <Avatar id={me.id} nome={me.nome} />
          Seu mapa{' '}
          <span className="muted my-map__formation">
            {formationName(me.formacao)}, força {teamStrength(me.time) ?? '–'}
          </span>
        </h2>
        <div className="wallet" aria-label={`Seu saldo: ${money(me.saldo)}`}>
          <span className="wallet__label">Seu saldo</span>
          <span className="wallet__value num">{money(me.saldo)}</span>
          <span className="wallet__detail">
            lance máx. {money(maxBid(state, me.id))} · {livre && vagas === 0 ? 'time cheio, dá para substituir' : `${vagas} ${vagas === 1 ? 'vaga livre' : 'vagas livres'}`}
          </span>
        </div>
      </div>
      <FormationMap slots={mapSlots(me.formacao, me.time, state.config.teamSize)} size="full" highlight={highlight} onPick={onPick} label="Seu mapa de batalha" />
      {reserva && (
        <p className="field__help" role="status">
          {reserva.char.nome} ({CLASSES[reserva.char.classe].nome}) ainda não tem vaga: clique numa vaga de {CLASSES[reserva.char.classe].nome} destacada no mapa
          (em outra classe ele joga fora de posição, com 90% do OVR) ou troque a formação antes.
        </p>
      )}
      {livre ? (
        <p className="field__help">Tanque e Guerreiro lutam na frente; os outros, atrás.</p>
      ) : (
        <FormationStrip
          formations={formationsFor(state.config.teamSize)}
          value={me.formacao}
          onChange={onChangeFormation}
          blocked={() => (chorinho ? 'No Chorinho a formação fica travada' : null)}
        />
      )}
    </section>
  );
}

export function AuctionOver({ state, onContinue }: { state: AuctionState; onContinue?: () => void }) {
  const meId = useMe();
  const me = state.players.find((p) => p.id === meId);
  const tiricas = state.players.reduce((n, p) => n + p.time.filter((o) => o.tirica).length, 0);
  return (
    <div className="over">
      <h1 className="display">Leilão encerrado</h1>
      <p className="over__lead">
        {me && `Você gastou ${money(state.config.budget - me.saldo)}. `}
        {tiricas === 0
          ? 'Nenhum Tiriça sobrou nos times depois do Chorinho.'
          : `${tiricas === 1 ? 'Um Tiriça continua' : `${tiricas} Tiriças continuam`} nos times depois do Chorinho.`}
      </p>
      <ul className="teams-grid">
        {state.players.map((p) => {
          return (
            <li key={p.id} className="room-list__item">
              <div className="room-list__head">
                <Avatar id={p.id} nome={p.nome} />
                <span className="room-list__name">{p.id === meId ? `${p.nome} (você)` : p.nome}</span>
                <span className="muted">
                  {formationName(p.formacao)}, gastou {money(state.config.budget - p.saldo)}
                </span>
              </div>
              <FormationMap slots={mapSlots(p.formacao, p.time, state.config.teamSize)} size="mini" label={`Time de ${p.nome}`} />
            </li>
          );
        })}
      </ul>
      {onContinue && (
        <button type="button" className="btn" onClick={onContinue}>
          Ir para as cartas
        </button>
      )}
    </div>
  );
}

/** Gerencia a transição entre lotes: a carta anterior desliza para a esquerda enquanto a nova entra da direita. */
function LotDeckCard({ shown, cardDown }: { shown: Character; cardDown: boolean }) {
  const prev = useRef<{ char: Character; down: boolean }>({ char: shown, down: cardDown });
  const seq = useRef(1);
  const [exiting, setExiting] = useState<{ char: Character; key: number } | null>(null);

  useEffect(() => {
    const before = prev.current;
    prev.current = { char: shown, down: cardDown };
    if (before.char.id !== shown.id && !before.down && !cardDown) {
      const key = seq.current++;
      setExiting({ char: before.char, key });
      const id = window.setTimeout(() => setExiting((cur) => (cur?.key === key ? null : cur)), 460);
      return () => window.clearTimeout(id);
    }
  }, [shown, cardDown]);

  return (
    <>
      {exiting && <LotCard key={`exit-${exiting.key}`} char={exiting.char} exiting />}
      <LotCard key={`${shown.id}:${cardDown ? 'verso' : 'frente'}`} char={shown} faceDown={cardDown} titleId="lote-nome" />
    </>
  );
}
