import { useEffect, useRef, useState, type FormEvent } from 'react';
import { play } from './sound';
import {
  canStillBid,
  chooseSwap,
  CHORINHO_ODDS,
  chorinhoStarting,
  createAuction,
  currentLot,
  freeSlots,
  lotInfo,
  lotOpen,
  maxBid,
  minBid,
  replacedBy,
  cabeNaEscalacao,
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
import { CLASSES, tierOf, TIER_NAME, type ClassId } from '../engine/classes';
import { POOL } from '../engine/characters';
import { fitsStrictly, formationsFor, getFormation } from '../engine/formations';
import { hashSeed, mulberry32, shuffle } from '../engine/rng';
import { ME } from '../game';
import { money } from './common';
import { Avatar } from './avatar';
import { FormationMap, FormationStrip, Portrait, slotsFromOwned } from './field';
import { LotCard } from './LotCard';
import { Toasts, useToasts } from './fx';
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
    createAuction(room.teamSize, people, POOL, hashSeed(`${room.nome}:${Date.now()}`), Date.now(), {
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
    placeSlot: (slot) => apply(placeReserve(ref.current, ME, slot)),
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
  const [custom, setCustom] = useState('');
  const [pops, setPops] = useState<{ id: number; text: string }[]>([]);
  const { toasts, push } = useToasts();

  // Conquistas e avisos quando um lote fecha ou alguém cobre seu lance.
  const seenSales = useRef(state.vendas.length);
  const lastLeader = useRef<string | null>(null);
  useEffect(() => {
    const sales = state.vendas.slice(seenSales.current);
    seenSales.current = state.vendas.length;
    for (const v of sales) {
      if (v.playerId && v.playerId !== meId) play('vendido');
      if (!meId || v.playerId !== meId) continue;
      play('compra');
      if (v.substituiu) push('Trocou!', `${v.char.nome} entrou no lugar de ${v.substituiu.nome} por ${money(v.valor)}.`);
      else push('Arrematou!', `${v.char.nome} é seu por ${money(v.valor)}. Escolha a vaga dele no mapa.`);
      if (tierOf(v.char.ovr) === 'lendario') push('Lendário no time', `${v.char.nome} tem OVR ${v.char.ovr}.`);
      if (v.valor <= 5 && v.char.ovr >= 80) push('Pechincha', `OVR ${v.char.ovr} por ${money(v.valor)}.`);
      if (v.lanceRestante !== null && v.lanceRestante < 1500) push('No último segundo', 'Lance dado com o relógio quase zerado.');
      const me = state.players.find((p) => p.id === meId)!;
      if (state.fase === 'leilao' && freeSlots(state, me) === 0) push('Time completo', 'Agora é torcer pelos outros lotes.', 'info');
    }
    const leader = state.bid?.playerId ?? null;
    if (meId && lastLeader.current === meId && leader && leader !== meId) {
      const who = state.players.find((p) => p.id === leader)!.nome;
      push('Cobriram seu lance', `${who} ofereceu ${money(state.bid!.valor)}.`, 'alerta');
      play('cobriram');
    }
    lastLeader.current = leader;
  }, [state, push, meId]);

  function flash(text: string) {
    const id = Date.now() + Math.random();
    setPops((p) => [...p, { id, text }]);
    window.setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 900);
  }

  async function bid(valor: number) {
    const e = await actions.bid(valor);
    if (e) return setErro(e);
    setErro('');
    setCustom('');
    flash(money(valor));
    play('lance');
  }

  async function run(action: () => Promise<string | null>) {
    setErro((await action()) ?? '');
  }

  function submitCustom(e: FormEvent) {
    e.preventDefault();
    const v = Number(custom);
    if (!custom.trim() || Number.isNaN(v)) {
      setErro('Digite um valor.');
      return;
    }
    void bid(v);
  }

  if (state.status === 'encerrado') return <AuctionOver state={state} onContinue={onContinue} />;
  const lot = currentLot(state);
  if (!lot) return <AguardaVaga state={state} meId={meId} actions={actions} />;

  const me = meId ? state.players.find((p) => p.id === meId) : undefined;
  const open = lotOpen(state, now);
  const inGap = now < state.lotStartsAt;
  const leader = state.bid ? state.players.find((p) => p.id === state.bid!.playerId) : null;
  const remaining = Math.max(0, state.lotEndsAt - now);
  const secondsLeft = Math.ceil(remaining / 1000);
  const urgent = open && remaining <= 3000;
  // O lote que acabou de fechar (os pulados por falta de interessados vêm depois dele na lista).
  let skipped = 0;
  while (skipped < state.vendas.length && state.vendas.at(-1 - skipped)!.motivo === 'sem-interessados') skipped++;
  const lastSale = skipped < state.vendas.length ? state.vendas.at(-1 - skipped)! : undefined;
  // No intervalo entre lotes, o card continua mostrando quem acabou de ser vendido, embaixo do carimbo.
  const troca = state.troca;
  const myTroca = me && troca?.playerId === me.id ? troca : null;
  const shown = troca ? troca.char : inGap && lastSale ? lastSale.char : lot;
  const shownIndex = troca ? state.lotIndex - 1 : inGap && lastSale ? state.lotIndex - skipped - 1 : state.lotIndex;
  const info = lotInfo(state, shownIndex);
  const cardDown = !troca && inGap && !lastSale;
  const startingChorinho = chorinhoStarting(state, now);
  const odds = CHORINHO_ODDS.map(([t, p]) => `${TIER_NAME[t]} ${Math.round(p * 100)}%`).join(', ');
  const myTiricas = me?.time.filter((o) => o.tirica) ?? [];
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.nome ?? '?';

  return (
    <div className="auction" data-spectator={!me || undefined}>
      <Toasts toasts={toasts} />

      <section className="lot" data-classe={shown.classe} data-urgent={urgent || undefined} aria-labelledby="lote-nome">
        <div className="timebar" aria-hidden="true">
          <span
            className="timebar__fill"
            style={{ transform: `scaleX(${inGap ? 1 : Math.min(1, remaining / state.config.lotMs)})` }}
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
          {/* Nova key a cada lote: a carta sai do baralho e vira de novo. Antes do 1º lote ela espera virada. */}
          <LotCard key={`${shown.id}:${cardDown ? 'verso' : 'frente'}`} char={shown} faceDown={cardDown} titleId="lote-nome" />
        </div>
        {startingChorinho && (
          <div className="stamp stamp--chorinho" role="status">
            <span className="stamp__word">Chorinho</span>
            <span className="stamp__detail">
              {!me
                ? 'As vagas vazias dos times viraram Tiriça.'
                : myTiricas.length
                  ? `Suas vagas vazias viraram Tiriça: ${myTiricas.map((o) => `${o.char.nome} (${CLASSES[o.char.classe].nome}, OVR ${o.char.ovr})`).join(', ')}.`
                  : 'Você completou o time no leilão: nenhum Tiriça para você.'}
            </span>
            <span className="stamp__note">
              Agora todos podem dar lance, um lutador de cada classe por rodada, com níveis altos raros ({odds}). Quem ganha
              escolhe qual lutador daquela classe sai do próprio time.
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
        {!troca && !startingChorinho && inGap && lastSale && (
          <div className="stamp" role="status">
            <span className="stamp__word">
              {meId && lastSale.playerId === meId ? 'É seu!' : lastSale.playerId ? 'Vendido' : 'Sem dono'}
            </span>
            <span className="stamp__detail">
              {lastSale.char.nome}
              {lastSale.playerId ? ` para ${nameOf(lastSale.playerId)} por ${money(lastSale.valor)}` : ''}
              {lastSale.substituiu && `, no lugar de ${lastSale.substituiu.nome}`}
              {skipped > 0 && `. ${skipped === 1 ? 'Um lote pulado' : `${skipped} lotes pulados`}: ninguém tinha vaga.`}
            </span>
          </div>
        )}
        {!troca && !startingChorinho && inGap && !lastSale && (
          <div className="stamp" role="status">
            <span className="stamp__word">Prepare-se</span>
            <span className="stamp__detail">O primeiro lote vai abrir.</span>
          </div>
        )}
      </section>

      {me ? (
        <BiddingPanel
          state={state}
          me={me}
          lot={lot}
          now={now}
          open={open}
          inGap={inGap}
          urgent={urgent}
          secondsLeft={secondsLeft}
          leaderName={leader ? (leader.id === me.id ? 'Você' : leader.nome) : null}
          pops={pops}
          custom={custom}
          setCustom={setCustom}
          erro={erro}
          onBid={bid}
          onSubmitCustom={submitCustom}
          onPass={() => run(actions.pass)}
          myTrocaClasse={myTroca ? myTroca.char.classe : null}
          onChangeFormation={(id) => run(() => actions.changeFormation(id))}
          onPlace={(slot) => run(() => actions.placeSlot(slot))}
        />
      ) : (
        <section className="bidding" aria-label="Lances">
          <dl className="score-line score-line--big">
            <div>
              <dt>Tempo</dt>
              <dd>
                <span className="figure figure--acid" data-urgent={urgent || undefined}>
                  {String(inGap ? Math.ceil(state.config.lotMs / 1000) : secondsLeft).padStart(2, '0')}
                </span>{' '}
                s
              </dd>
            </div>
            <div className="bidding__price">
              <dt>Maior lance</dt>
              <dd>
                <span className="figure figure--price figure--pop" key={state.bid?.valor ?? 0}>
                  {state.bid ? money(state.bid.valor) : 'R$0'}
                </span>
              </dd>
            </div>
          </dl>
          <p className="bidding__leader" aria-live="polite">
            {inGap ? `A seguir: ${lot.nome} (${CLASSES[lot.classe].nome}).` : leader ? `${leader.nome} está levando.` : 'Sem lances ainda.'}
          </p>
          <p className="field__help">Você está assistindo: dá para ver tudo, mas não dar lance.</p>
        </section>
      )}

      <section className="room" aria-labelledby="sala-ao-vivo">
        <h2 id="sala-ao-vivo">Sala ao vivo</h2>
        <ul className="room-list">
          {state.players
            .filter((p) => p.id !== meId)
            .map((p) => {
              const f = getFormation(p.formacao);
              const leading = state.bid?.playerId === p.id;
              const passed = state.passed.includes(p.id);
              const out = !leading && !passed && open && !canStillBid(state, p);
              const forca = teamStrength(p.time);
              return (
                <li key={p.id} className="room-list__item" aria-current={leading ? 'true' : undefined} data-idle={passed || out || undefined}>
                  <div className="room-list__head">
                    <Avatar id={p.id} nome={p.nome} />
                    <span className="room-list__name">{p.nome}</span>
                    <span className="room-list__state">
                      {leading ? `levando, ${money(state.bid!.valor)}` : passed ? 'passou' : out ? 'fora deste lote' : ''}
                    </span>
                    <span className="room-list__stats">
                      <span className="room-stat room-stat--money num" title="Saldo">
                        {money(p.saldo)}
                      </span>
                      <span className="room-stat num" title="Força média: OVR médio dos lutadores já comprados">
                        Força {forca ?? '–'}
                      </span>
                      <span className="room-list__formation">{f.nome}</span>
                    </span>
                  </div>
                  <FormationMap slots={slotsFromOwned(f, p.time)} size="mini" label={`Mapa de ${p.nome}`} />
                </li>
              );
            })}
        </ul>
      </section>
    </div>
  );
}

interface BiddingProps {
  state: AuctionState;
  me: AuctionState['players'][number];
  lot: NonNullable<ReturnType<typeof currentLot>>;
  now: number;
  open: boolean;
  inGap: boolean;
  urgent: boolean;
  secondsLeft: number;
  leaderName: string | null;
  pops: { id: number; text: string }[];
  custom: string;
  setCustom: (v: string) => void;
  erro: string;
  onBid: (valor: number) => void;
  onSubmitCustom: (e: FormEvent) => void;
  onPass: () => void;
  myTrocaClasse: AuctionState['lots'][number]['classe'] | null;
  onChangeFormation: (id: string) => void;
  /** Põe o lutador da reserva na vaga clicada. */
  onPlace: (slot: number) => void;
}

/** Lances e o mapa do jogador (só para quem joga). */
function BiddingPanel(p: BiddingProps) {
  const { state, me, lot, open, inGap, urgent, secondsLeft, pops, custom, setCustom, erro } = p;
  const myFormation = getFormation(me.formacao);
  const myMax = maxBid(state, me.id);
  const myMin = minBid(state);
  const iLead = state.bid?.playerId === me.id;
  const iPassed = state.passed.includes(me.id);
  const chorinho = state.fase === 'chorinho';
  const reserva = reservaDe(me);
  const cabe = cabeNaEscalacao(state, me, lot.classe);
  const wouldLeave = replacedBy(state, me, lot.classe);
  const canAct = open && canStillBid(state, me);

  const quick = [
    { label: '+1', valor: myMin },
    { label: '+5', valor: (state.bid?.valor ?? 0) + 5 },
    { label: '+10', valor: (state.bid?.valor ?? 0) + 10 },
    { label: 'Tudo', valor: myMax },
  ];

  const sameClass = myFormation.slots.filter((sl) => sl.classe === lot.classe).length;
  const swap = !wouldLeave
    ? ''
    : sameClass > 1
      ? ` Se ganhar, você escolhe qual ${CLASSES[lot.classe].nome} sai do seu time.`
      : ` Se ganhar, ${wouldLeave.char.nome} (${wouldLeave.tirica ? 'Tiriça, ' : ''}OVR ${wouldLeave.char.ovr}) sai do seu time.`;
  let status: string;
  if (reserva)
    status = `Escolha a vaga de ${reserva.char.nome} no seu mapa: troque a formação se precisar e clique numa vaga de ${CLASSES[reserva.char.classe].nome} destacada.`;
  else if (!chorinho && freeSlots(state, me) === 0) status = 'Seu time está completo.';
  else if (!cabe)
    status = chorinho
      ? `Sua formação não tem vaga de ${CLASSES[lot.classe].nome}: este lote não é para você.`
      : `Nenhuma das suas formações tem vaga livre de ${CLASSES[lot.classe].nome}: este lote não é para você.`;
  else if (iPassed) status = 'Você passou neste lote.';
  else if (iLead) status = `Você está levando. Segure!${swap}`;
  else if (myMin > myMax) status = `Sem saldo para cobrir: seu máximo é ${money(myMax)}.`;
  else if (chorinho) status = `Seu máximo: ${money(myMax)}.${swap}`;
  else status = `Seu máximo: ${money(myMax)}. Se ganhar, você escolhe a formação e a vaga dele.`;

  return (
    <>
      <section className="bidding" aria-label="Lances">
        <dl className="score-line score-line--big">
          <div>
            <dt>Tempo</dt>
            <dd>
              <span className="figure figure--acid" data-urgent={urgent || undefined} key={urgent ? secondsLeft : 'calmo'}>
                {String(inGap ? Math.ceil(state.config.lotMs / 1000) : secondsLeft).padStart(2, '0')}
              </span>{' '}
              s
            </dd>
          </div>
          <div className="bidding__price">
            <dt>Maior lance</dt>
            <dd>
              <span className="figure figure--price figure--pop" key={state.bid?.valor ?? 0}>
                {state.bid ? money(state.bid.valor) : 'R$0'}
              </span>
              {pops.map((x) => (
                <span key={x.id} className="float-up" aria-hidden="true">
                  {x.text}
                </span>
              ))}
            </dd>
          </div>
        </dl>
        <p className="bidding__leader" aria-live="polite">
          {inGap
            ? `A seguir: ${lot.nome} (${CLASSES[lot.classe].nome}).`
            : p.leaderName
              ? p.leaderName === 'Você'
                ? 'Você está levando.'
                : `${p.leaderName} está levando.`
              : 'Sem lances ainda.'}
        </p>

        <div className="bidding__quick" role="group" aria-label="Lances rápidos">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              className="btn btn--secondary btn--square"
              disabled={!canAct || q.valor > myMax || q.valor < myMin}
              onClick={() => p.onBid(q.valor)}
            >
              {q.label}
            </button>
          ))}
        </div>

        <form className="bidding__custom" onSubmit={p.onSubmitCustom} noValidate>
          <label htmlFor="lance" className="visually-hidden">
            Valor do lance
          </label>
          <input
            id="lance"
            name="lance"
            className="input"
            type="number"
            inputMode="numeric"
            min={myMin}
            max={myMax}
            placeholder={canAct && myMin <= myMax ? `R$${myMin} a R$${myMax}` : 'Indisponível'}
            value={custom}
            disabled={!canAct}
            aria-invalid={erro ? true : undefined}
            aria-describedby="lance-ajuda"
            onChange={(e) => setCustom(e.target.value)}
          />
          <button type="submit" className="btn" disabled={!canAct}>
            Dar lance
          </button>
        </form>
        <p id="lance-ajuda" className={erro ? 'field__help field__help--error' : 'field__help'} role={erro ? 'alert' : undefined}>
          {erro || status}
        </p>

        <div className="bidding__pass">
          <button type="button" className="btn btn--pass" disabled={!canAct} onClick={p.onPass}>
            Passar este lote
          </button>
        </div>
      </section>

      <MyMap
        state={state}
        me={me}
        highlight={reserva ? reserva.char.classe : (p.myTrocaClasse ?? (canAct || iLead ? lot.classe : null))}
        onPick={reserva ? p.onPlace : undefined}
        onChangeFormation={p.onChangeFormation}
        reserva={reserva}
      />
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
  const myFormation = getFormation(me.formacao);
  const chorinho = state.fase === 'chorinho';
  return (
    <section className="my-map" aria-labelledby="meu-mapa">
      <div className="my-map__head">
        <h2 id="meu-mapa" className="with-avatar">
          <Avatar id={me.id} nome={me.nome} />
          Seu mapa{' '}
          <span className="muted my-map__formation">
            {myFormation.nome}, força {teamStrength(me.time) ?? '–'}
          </span>
        </h2>
        <div className="wallet" aria-label={`Seu saldo: ${money(me.saldo)}`}>
          <span className="wallet__label">Seu saldo</span>
          <span className="wallet__value num">{money(me.saldo)}</span>
          <span className="wallet__detail">
            lance máx. {money(maxBid(state, me.id))} · {freeSlots(state, me)} {freeSlots(state, me) === 1 ? 'vaga livre' : 'vagas livres'}
          </span>
        </div>
      </div>
      <FormationMap slots={slotsFromOwned(myFormation, me.time)} size="full" highlight={highlight} onPick={onPick} label="Seu mapa de batalha" />
      {reserva && (
        <p className="field__help" role="status">
          {reserva.char.nome} ({CLASSES[reserva.char.classe].nome}) ainda não tem vaga: clique numa vaga de {CLASSES[reserva.char.classe].nome} destacada
          no mapa, ou troque a formação antes.
        </p>
      )}
      <FormationStrip
        formations={formationsFor(state.config.teamSize)}
        value={me.formacao}
        onChange={onChangeFormation}
        blocked={(f) =>
          chorinho
            ? 'No Chorinho a formação fica travada'
            : fitsStrictly(me.time.map((o) => o.char), f)
              ? null
              : 'Seus lutadores comprados não cabem nesta formação'
        }
      />
    </section>
  );
}

/**
 * Os lotes acabaram, mas quem ganhou um lutador ainda não escolheu a vaga dele: o leilão espera por
 * isso. Quem está só assistindo vê quem falta.
 */
function AguardaVaga({ state, meId, actions }: { state: AuctionState; meId: string | null; actions: AuctionActions }) {
  const [erro, setErro] = useState('');
  const me = meId ? state.players.find((p) => p.id === meId) : undefined;
  const reserva = me ? reservaDe(me) : undefined;
  const esperando = state.players.filter((p) => p.id !== meId && reservaDe(p)).map((p) => p.nome);
  return (
    <div className="auction">
      <section className="lot" aria-labelledby="aguarda-titulo">
        <div className="stamp" role="status">
          <span id="aguarda-titulo" className="stamp__word">
            Quase lá
          </span>
          <span className="stamp__detail">
            {reserva
              ? `${reserva.char.nome} ganhou o último lote. Escolha a vaga dele no seu mapa para o leilão acabar.`
              : `Esperando ${esperando.join(' e ')} escolher a vaga do lutador que ganhou.`}
          </span>
        </div>
      </section>
      {me && (
        <>
          <MyMap
            state={state}
            me={me}
            highlight={reserva ? reserva.char.classe : null}
            onPick={(slot) => void actions.placeSlot(slot).then((e) => setErro(e ?? ''))}
            onChangeFormation={(id) => void actions.changeFormation(id).then((e) => setErro(e ?? ''))}
            reserva={reserva}
          />
          {erro && (
            <p className="field__help field__help--error" role="alert">
              {erro}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Força média do time: OVR médio dos lutadores já comprados (null se ainda não tem nenhum). */
function teamStrength(time: { char: { ovr: number } }[]): number | null {
  return time.length ? Math.round(time.reduce((n, o) => n + o.char.ovr, 0) / time.length) : null;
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
          const f = getFormation(p.formacao);
          return (
            <li key={p.id} className="room-list__item">
              <div className="room-list__head">
                <Avatar id={p.id} nome={p.nome} />
                <span className="room-list__name">{p.id === meId ? `${p.nome} (você)` : p.nome}</span>
                <span className="muted">
                  {f.nome}, gastou {money(state.config.budget - p.saldo)}
                </span>
              </div>
              <FormationMap slots={slotsFromOwned(f, p.time)} size="mini" label={`Time de ${p.nome}`} />
            </li>
          );
        })}
      </ul>
      {onContinue && (
        <button type="button" className="btn" onClick={onContinue}>
          Montar meu time
        </button>
      )}
    </div>
  );
}
