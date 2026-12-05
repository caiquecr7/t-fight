import { useEffect, useRef, useState, type FormEvent } from 'react';
import { play } from './sound';
import {
  canStillBid,
  createAuction,
  currentLot,
  freeSlots,
  lotOpen,
  maxBid,
  minBid,
  openSlot,
  passLot,
  placeBid,
  setFormation,
  tick,
  type AuctionState,
} from '../engine/auction';
import { botDecide, botValuation } from '../engine/bots';
import { CLASSES, tierOf, TIER_NAME } from '../engine/classes';
import { POOL } from '../engine/characters';
import { fitsStrictly, formationsFor, getFormation } from '../engine/formations';
import { hashSeed, mulberry32, shuffle } from '../engine/rng';
import { ME } from '../game';
import { money, StatBars } from './common';
import { Avatar } from './avatar';
import { ClassTag, FormationMap, FormationStrip, Portrait, slotsFromOwned } from './field';
import { Toasts, useToasts } from './fx';
import type { RoomSetup } from './Lobby';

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

export function AuctionScreen({ room, people, onDone, onContinue }: Props) {
  const [state, setState] = useState<AuctionState>(() =>
    createAuction(room.teamSize, people, POOL, hashSeed(`${room.nome}:${Date.now()}`), Date.now(), {
      lotMs: room.lotMs,
      gapMs: room.lotMs < 5000 ? 900 : 2200,
    }),
  );
  const [now, setNow] = useState(() => Date.now());
  const [erro, setErro] = useState('');
  const [custom, setCustom] = useState('');
  const [pops, setPops] = useState<{ id: number; text: string }[]>([]);
  const { toasts, push } = useToasts();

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

  // Conquistas e avisos quando um lote fecha ou alguém cobre seu lance.
  const seenSales = useRef(0);
  const lastLeader = useRef<string | null>(null);
  useEffect(() => {
    const sales = state.vendas.slice(seenSales.current);
    seenSales.current = state.vendas.length;
    for (const v of sales) {
      if (v.playerId && v.playerId !== ME) play('vendido');
      if (v.playerId !== ME) continue;
      play('compra');
      push('Arrematou!', `${v.char.nome} entrou no seu time por ${money(v.valor)}.`);
      if (tierOf(v.char.ovr) === 'lendario') push('Lendário no time', `${v.char.nome} tem OVR ${v.char.ovr}.`);
      if (v.valor <= 5 && v.char.ovr >= 80) push('Pechincha', `OVR ${v.char.ovr} por ${money(v.valor)}.`);
      if (v.lanceRestante !== null && v.lanceRestante < 1500) push('No último segundo', 'Lance dado com o relógio quase zerado.');
      const me = state.players.find((p) => p.id === ME)!;
      if (freeSlots(state, me) === 0) push('Time completo', 'Agora é torcer pelos outros lotes.', 'info');
    }
    const leader = state.bid?.playerId ?? null;
    if (lastLeader.current === ME && leader && leader !== ME) {
      const who = state.players.find((p) => p.id === leader)!.nome;
      push('Cobriram seu lance', `${who} ofereceu ${money(state.bid!.valor)}.`, 'alerta');
      play('cobriram');
    }
    lastLeader.current = leader;
  }, [state, push]);

  function flash(text: string) {
    const id = Date.now() + Math.random();
    setPops((p) => [...p, { id, text }]);
    window.setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 900);
  }

  function bid(valor: number) {
    const r = placeBid(ref.current, ME, valor, Date.now());
    if (r.ok) {
      commit(r.state);
      setErro('');
      setCustom('');
      flash(money(valor));
      play('lance');
    } else setErro(r.erro);
  }

  function pass() {
    const r = passLot(ref.current, ME, Date.now());
    if (r.ok) {
      commit(r.state);
      setErro('');
    } else setErro(r.erro);
  }

  function changeFormation(id: string) {
    const r = setFormation(ref.current, ME, id);
    if (r.ok) commit(r.state);
    else setErro(r.erro);
  }

  function submitCustom(e: FormEvent) {
    e.preventDefault();
    const v = Number(custom);
    if (!custom.trim() || Number.isNaN(v)) {
      setErro('Digite um valor.');
      return;
    }
    bid(v);
  }

  if (state.status === 'encerrado') return <AuctionOver state={state} onContinue={onContinue} />;
  const lot = currentLot(state);
  if (!lot) return null;

  const me = state.players.find((p) => p.id === ME)!;
  const myFormation = getFormation(me.formacao);
  const open = lotOpen(state, now);
  const inGap = now < state.lotStartsAt;
  const leader = state.bid ? state.players.find((p) => p.id === state.bid!.playerId) : null;
  const remaining = Math.max(0, state.lotEndsAt - now);
  const secondsLeft = Math.ceil(remaining / 1000);
  const urgent = open && remaining <= 3000;
  const myMax = maxBid(state, ME);
  const myMin = minBid(state);
  const iLead = state.bid?.playerId === ME;
  const iPassed = state.passed.includes(ME);
  const mySlot = openSlot(me, lot.classe);
  const canAct = open && canStillBid(state, me);
  // O lote que acabou de fechar (os pulados por falta de interessados vêm depois dele na lista).
  let skipped = 0;
  while (skipped < state.vendas.length && state.vendas.at(-1 - skipped)!.motivo === 'sem-interessados') skipped++;
  const lastSale = skipped < state.vendas.length ? state.vendas.at(-1 - skipped)! : undefined;
  // No intervalo entre lotes, o card continua mostrando quem acabou de ser vendido, embaixo do carimbo.
  const shown = inGap && lastSale ? lastSale.char : lot;
  const shownIndex = inGap && lastSale ? state.lotIndex - skipped - 1 : state.lotIndex;

  const quick = [
    { label: '+1', valor: myMin },
    { label: '+5', valor: (state.bid?.valor ?? 0) + 5 },
    { label: '+10', valor: (state.bid?.valor ?? 0) + 10 },
    { label: 'Tudo', valor: myMax },
  ];

  let status: string;
  if (freeSlots(state, me) === 0) status = 'Seu time está completo.';
  else if (mySlot < 0) status = `Sua formação não tem vaga livre de ${CLASSES[lot.classe].nome}: este lote não é para você.`;
  else if (iPassed) status = 'Você passou neste lote.';
  else if (iLead) status = 'Você está levando. Segure!';
  else if (myMin > myMax) status = `Sem saldo para cobrir: seu máximo é ${money(myMax)}.`;
  else
    status = `Entra na vaga de ${CLASSES[lot.classe].nome} (${myFormation.slots[mySlot].linha === 'frente' ? 'frente' : 'trás'}). Seu máximo: ${money(myMax)}.`;

  return (
    <div className="auction">
      <Toasts toasts={toasts} />

      <section className="lot" data-classe={shown.classe} data-urgent={urgent || undefined} aria-labelledby="lote-nome">
        <div className="timebar" aria-hidden="true">
          <span
            className="timebar__fill"
            style={{ transform: `scaleX(${inGap ? 1 : Math.min(1, remaining / state.config.lotMs)})` }}
          />
        </div>
        <div className="lot__body">
          <Portrait char={shown} size="xl" />
          <div className="lot__info">
            <p className="lot__count">
              Lote {shownIndex + 1} de {state.lots.length}
            </p>
            <h1 id="lote-nome" className="display lot__name" key={shown.id}>
              {shown.nome}
            </h1>
            <div className="lot__tags">
              <ClassTag classe={shown.classe} />
              <span className="tag" data-tier={tierOf(shown.ovr)}>
                {TIER_NAME[tierOf(shown.ovr)]}
              </span>
              <span className="lot__ovr">
                <span className="figure">{shown.ovr}</span> OVR
              </span>
            </div>
            <p className="lot__skill">
              <strong>{CLASSES[shown.classe].habilidade}.</strong> {CLASSES[shown.classe].descricao}.
            </p>
            <StatBars char={shown} />
          </div>
        </div>
        {inGap && lastSale && (
          <div className="stamp" role="status">
            <span className="stamp__word">
              {lastSale.playerId === ME ? 'É seu!' : lastSale.playerId ? 'Vendido' : 'Sem dono'}
            </span>
            <span className="stamp__detail">
              {lastSale.char.nome}
              {lastSale.playerId
                ? ` para ${state.players.find((p) => p.id === lastSale.playerId)!.nome} por ${money(lastSale.valor)}`
                : ''}
              {skipped > 0 && `. ${skipped === 1 ? 'Um lote pulado' : `${skipped} lotes pulados`}: ninguém tinha vaga.`}
            </span>
          </div>
        )}
        {inGap && !lastSale && (
          <div className="stamp" role="status">
            <span className="stamp__word">Prepare-se</span>
            <span className="stamp__detail">O primeiro lote vai abrir.</span>
          </div>
        )}
      </section>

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
              {pops.map((p) => (
                <span key={p.id} className="float-up" aria-hidden="true">
                  {p.text}
                </span>
              ))}
            </dd>
          </div>
        </dl>
        <p className="bidding__leader" aria-live="polite">
          {inGap ? `A seguir: ${lot.nome} (${CLASSES[lot.classe].nome}).` : leader ? (leader.id === ME ? 'Você está levando.' : `${leader.nome} está levando.`) : 'Sem lances ainda.'}
        </p>

        <div className="bidding__quick" role="group" aria-label="Lances rápidos">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              className="btn btn--secondary btn--square"
              disabled={!canAct || q.valor > myMax || q.valor < myMin}
              onClick={() => bid(q.valor)}
            >
              {q.label}
            </button>
          ))}
        </div>

        <form className="bidding__custom" onSubmit={submitCustom} noValidate>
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
          <button type="button" className="btn btn--pass" disabled={!canAct} onClick={pass}>
            Passar este lote
          </button>
        </div>
      </section>

      <section className="my-map" aria-labelledby="meu-mapa">
        <div className="my-map__head">
          <h2 id="meu-mapa" className="with-avatar">
            <Avatar id={ME} nome={me.nome} />
            Seu mapa{' '}
            <span className="muted my-map__formation">
              {myFormation.nome}, força {teamStrength(me.time) ?? '–'}
            </span>
          </h2>
          <div className="wallet" aria-label={`Seu saldo: ${money(me.saldo)}`}>
            <span className="wallet__label">Seu saldo</span>
            <span className="wallet__value num">{money(me.saldo)}</span>
            <span className="wallet__detail">
              lance máx. {money(myMax)} · {freeSlots(state, me)} {freeSlots(state, me) === 1 ? 'vaga livre' : 'vagas livres'}
            </span>
          </div>
        </div>
        <FormationMap
          slots={slotsFromOwned(myFormation, me.time)}
          size="full"
          highlight={canAct || iLead ? lot.classe : null}
          label="Seu mapa de batalha"
        />
        <FormationStrip
          formations={formationsFor(state.config.teamSize)}
          value={me.formacao}
          onChange={changeFormation}
          blocked={(f) => (fitsStrictly(me.time.map((o) => o.char), f) ? null : 'Seus lutadores comprados não cabem nesta formação')}
        />
      </section>

      <section className="room" aria-labelledby="sala-ao-vivo">
        <h2 id="sala-ao-vivo">Sala ao vivo</h2>
        <ul className="room-list">
          {state.players
            .filter((p) => p.id !== ME)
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

/** Força média do time: OVR médio dos lutadores já comprados (null se ainda não tem nenhum). */
function teamStrength(time: { char: { ovr: number } }[]): number | null {
  return time.length ? Math.round(time.reduce((n, o) => n + o.char.ovr, 0) / time.length) : null;
}

function AuctionOver({ state, onContinue }: { state: AuctionState; onContinue: () => void }) {
  const me = state.players.find((p) => p.id === ME)!;
  return (
    <div className="over">
      <h1 className="display">Leilão encerrado</h1>
      <p className="over__lead">
        Você gastou {money(state.config.budget - me.saldo)}. Vagas vazias foram preenchidas com Reservas da mesma classe.
      </p>
      <ul className="teams-grid">
        {state.players.map((p) => {
          const f = getFormation(p.formacao);
          return (
            <li key={p.id} className="room-list__item">
              <div className="room-list__head">
                <Avatar id={p.id} nome={p.nome} />
                <span className="room-list__name">{p.id === ME ? `${p.nome} (você)` : p.nome}</span>
                <span className="muted">
                  {f.nome}, gastou {money(state.config.budget - p.saldo)}
                </span>
              </div>
              <FormationMap slots={slotsFromOwned(f, p.time)} size="mini" label={`Time de ${p.nome}`} />
            </li>
          );
        })}
      </ul>
      <button type="button" className="btn" onClick={onContinue}>
        Montar meu time
      </button>
    </div>
  );
}
