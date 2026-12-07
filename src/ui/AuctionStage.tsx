// Tela do leilão: meu time | carta grande + lances | amigos. Guia curto e trilha de lotes no topo.
import type { ReactNode } from 'react';
import { canStillBid, temVagaNoTime, maxBid, minBid, modoLivre, replacedBy, reservaDe, type AuctionPlayer, type AuctionState, type PendingSwap } from '../engine/auction';
import type { Character } from '../engine/characters';
import { CLASSES } from '../engine/classes';
import { formationName, getFormation, LIVRE } from '../engine/formations';
import { Avatar } from './avatar';
import { money } from './common';
import { Portrait } from './field';
import '../styles/auction-stage.css';

/** Força média do time: OVR médio dos lutadores já comprados (null se ainda não tem nenhum). */
export function teamStrength(time: { char: { ovr: number } }[]): number | null {
  return time.length ? Math.round(time.reduce((n, o) => n + o.char.ovr, 0) / time.length) : null;
}

export interface AuctionView {
  state: AuctionState;
  now: number;
  meId: string | null;
  me: AuctionPlayer | undefined;
  lot: Character;
  open: boolean;
  inGap: boolean;
  /** Sem lote aberto: o leilão espera alguém escolher a vaga do último lutador ganho. */
  waiting: boolean;
  urgent: boolean;
  secondsLeft: number;
  myTroca: PendingSwap | null;
  stage: ReactNode;
  myMap: ReactNode;
  bid: (valor: number) => void;
  pass: () => void;
  erro: string;
}

/** Classes que ainda faltam no time (vagas livres da formação; sem formação não há classe certa). */
const needs = (p: AuctionPlayer) =>
  p.formacao === LIVRE
    ? []
    : getFormation(p.formacao)
        .slots.filter((_, i) => !p.time.some((o) => o.slot === i))
        .map((s) => CLASSES[s.classe].nome);

function coach(v: AuctionView): { tone: 'go' | 'wait' | 'alert' | 'info'; title: string; text: string } {
  const { state, me, lot, open, inGap } = v;
  if (!me) return { tone: 'info', title: 'Você está assistindo', text: 'Acompanhe abaixo como cada time vai se formando.' };
  if (v.myTroca)
    return { tone: 'alert', title: 'Escolha quem sai do seu time', text: `${v.myTroca.char.nome} é seu por ${money(v.myTroca.valor)}. Clique no lutador que sai, em ${Math.max(0, Math.ceil((v.myTroca.prazo - v.now) / 1000))} s sai o mais fraco.` };
  const reserva = reservaDe(me);
  if (reserva) return { tone: 'alert', title: `Escolha a vaga de ${reserva.char.nome} no seu mapa`, text: `Clique numa vaga de ${CLASSES[reserva.char.classe].nome} destacada (em outra classe ele joga fora de posição) ou troque a formação.` };
  if (state.troca) return { tone: 'wait', title: 'Aguarde', text: 'O vencedor está escolhendo quem sai do time dele.' };
  if (v.waiting) return { tone: 'wait', title: 'Os lotes acabaram, aguarde', text: 'Falta escolher a vaga do último lutador ganho.' };
  const chorinho = state.fase === 'chorinho';
  const fits = temVagaNoTime(state, me, lot.classe);
  const falta = needs(me).join(', ');
  if (inGap) return fits
    ? { tone: 'info', title: `Próximo: ${lot.nome} (${CLASSES[lot.classe].nome})`, text: 'Prepare o lance.' }
    : { tone: 'wait', title: `Próximo: ${lot.nome} (${CLASSES[lot.classe].nome})`, text: chorinho ? 'Você não tem esta classe para trocar.' : 'Seu time está completo.' };
  if (state.bid?.playerId === me.id) return { tone: 'go', title: 'Você está levando', text: `Segure até o relógio zerar. Lance atual: ${money(state.bid.valor)}.` };
  if (state.passed.includes(me.id)) return { tone: 'wait', title: 'Você passou este lote', text: 'Espere o próximo.' };
  if (!fits) return { tone: 'wait', title: chorinho ? 'Este lote não é para você' : 'Seu time está completo', text: chorinho ? 'Você não tem esta classe para trocar.' : 'Agora é torcer pelos outros lotes.' };
  if (!canStillBid(state, me) || minBid(state) > maxBid(state, me.id)) return { tone: 'alert', title: 'Sem saldo para cobrir', text: `Seu máximo é ${money(maxBid(state, me.id))}.` };
  const sai = replacedBy(state, me, lot.classe);
  if (sai && open)
    return { tone: 'go', title: modoLivre(state) ? `Dê o lance: se levar ${lot.nome}, você escolhe quem sai` : `Dê o lance: ${lot.nome} entra no lugar de ${sai.char.nome}`, text: '' };
  return { tone: open ? 'go' : 'info', title: `Dê o lance: ${lot.nome} (${CLASSES[lot.classe].nome})`, text: `Mínimo ${money(minBid(state))}, máximo ${money(maxBid(state, me.id))}. ${falta ? `Ainda faltam: ${falta}.` : ''}` };
}

/** Faixa com todos os lotes, para saber quantos faltam. Só os já resolvidos têm nome (ao passar o mouse): os futuros são quadrados anônimos. */
function LotTrail({ v }: { v: AuctionView }) {
  const { state, meId } = v;
  return (
    <div className="pv-trail" aria-label={`Lote ${Math.min(state.lotIndex + 1, state.lots.length)} de ${state.lots.length}`}>
      {state.lots.map((l, i) => {
        if (i > state.lotIndex) return <i key={i} data-state="next" />;
        if (i === state.lotIndex) return <i key={i} data-state="now" />;
        const sale = state.vendas[i];
        const st = sale ? (sale.playerId ? (sale.playerId === meId ? 'mine' : 'sold') : 'skip') : 'sold';
        const who = sale?.playerId ? state.players.find((p) => p.id === sale.playerId)?.nome : null;
        return <i key={i} data-state={st} data-classe={l.classe} title={`${i + 1}. ${l.nome}${who ? ` → ${who} por ${money(sale!.valor)}` : ''}`} />;
      })}
    </div>
  );
}

/** Matriz: uma linha por jogador, uma célula por vaga da formação. */
function TeamsBoard({ v, skipMe = false }: { v: AuctionView; skipMe?: boolean }) {
  const { state, meId } = v;
  const lastSale = [...state.vendas].reverse().find((s) => s.playerId);
  const list = skipMe ? state.players.filter((p) => p.id !== meId) : state.players;
  return (
    <section className="pv-board" aria-label="Times de todos">
      <h2>{skipMe ? 'Amigos' : 'Times'}</h2>
      {list.map((p) => {
        const slots = p.formacao === LIVRE ? Array.from({ length: state.config.teamSize }, () => null) : getFormation(p.formacao).slots;
        const leading = state.bid?.playerId === p.id;
        return (
          <div key={p.id} className="pv-row" data-me={p.id === meId || undefined} data-lead={leading || undefined}>
            <div className="pv-row__who">
              <Avatar id={p.id} nome={p.nome} />
              <span>
                <b>{p.id === meId ? `${p.nome} (você)` : p.nome}</b>
                <small>
                  {formationName(p.formacao)} · força {teamStrength(p.time) ?? '–'}
                </small>
              </span>
              <span className="pv-row__money num">
                {money(p.saldo)}
                {leading && <small>levando {money(state.bid!.valor)}</small>}
              </span>
            </div>
            <div className="pv-cells">
              {slots.map((sl, i) => {
                const o = p.time.find((x) => x.slot === i);
                const fresh = o && lastSale?.playerId === p.id && lastSale.char.id === o.char.id;
                return (
                  <div key={i} className="pv-cell" data-classe={sl ? sl.classe : o?.char.classe} data-filled={!!o || undefined} data-fresh={fresh || undefined} data-want={(!o && v.open && (!sl || v.lot.classe === sl.classe)) || undefined}>
                    {o ? (
                      <>
                        <Portrait char={o.char} size="xs" />
                        <b className="num">{o.char.ovr}</b>
                        <small>{o.tirica ? 'Tiriça' : money(o.preco)}</small>
                      </>
                    ) : (
                      <small>{sl ? CLASSES[sl.classe].nome : 'Livre'}</small>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}

/** Lance mínimo: preço, tempo e quatro botões. Quase sem texto. */
function QuickBid({ v }: { v: AuctionView }) {
  const { state, me, open, inGap, urgent, secondsLeft } = v;
  const leader = state.bid ? state.players.find((p) => p.id === state.bid!.playerId) : null;
  const canAct = !!me && open && canStillBid(state, me);
  const myMax = me ? maxBid(state, me.id) : 0;
  const myMin = minBid(state);
  const cur = state.bid?.valor ?? 0;
  const quick = [
    { l: '+1', x: myMin },
    { l: '+5', x: cur + 5 },
    { l: '+10', x: cur + 10 },
    { l: 'Tudo', x: myMax },
  ];
  return (
    <div className="pv-quick">
      <div className="pv-quick__nums">
        <span className="figure figure--acid" data-urgent={urgent || undefined}>
          {String(inGap ? Math.ceil(state.config.lotMs / 1000) : secondsLeft).padStart(2, '0')}s
        </span>
        <span className="figure figure--price figure--pop" key={cur}>
          {state.bid ? money(cur) : 'R$0'}
        </span>
        <small>{leader ? (leader.id === me?.id ? 'você está levando' : `${leader.nome} leva`) : 'sem lances'}</small>
      </div>
      {me ? (
        <div className="pv-quick__btns" role="group" aria-label="Lances">
          {quick.map((q) => (
            <button key={q.l} type="button" className="btn btn--secondary btn--square" disabled={!canAct || q.x > myMax || q.x < myMin} onClick={() => v.bid(q.x)}>
              {q.l}
            </button>
          ))}
          <button type="button" className="btn btn--pass" disabled={!canAct} onClick={v.pass}>
            Passar
          </button>
        </div>
      ) : (
        <small>Assistindo</small>
      )}
      {v.erro && <small className="field__help field__help--error" role="alert">{v.erro}</small>}
    </div>
  );
}

function CoachLine({ v }: { v: AuctionView }) {
  const c = coach(v);
  return (
    <p className="pv-coachline" data-tone={c.tone} role="status" aria-live="polite">
      {c.title}
    </p>
  );
}

/** Meu time à esquerda, carta grande no centro, amigos à direita; no topo, uma linha de guia e a trilha de lotes. */
export function AuctionStage({ v }: { v: AuctionView }) {
  return (
    <div className="pv pv-g">
      <CoachLine v={v} />
      <LotTrail v={v} />
      <div className="pv-g__grid">
        <div className="pv-g__left">{v.myMap}</div>
        <div className="pv-g__center">
          {v.stage}
          <QuickBid v={v} />
        </div>
        <div className="pv-g__right">
          <TeamsBoard v={v} skipMe />
        </div>
      </div>
    </div>
  );
}
