// A partida online depois da sala de espera: as mesmas telas do treino (formação, leilão, time e
// campeonato), alimentadas pela sala no servidor. Cada ação vira um comando; o relógio é o do servidor.

import { useEffect, useMemo, useRef, useState } from 'react';
import { toAuctionState, toChamp, toSession, lineupsOf, winnerOf } from '../../online/adapt';
import { buscarLuta } from '../../online/api';
import { useTicker } from '../../online/useRoom';
import type { Command, CommandResult, RoomView } from '../../shared/protocol';
import { AuctionBoard, AuctionOver, type AuctionActions } from '../AuctionScreen';
import { championNotice, ChampionshipBoard, LutaLoader, matchEndNotice } from '../ChampionshipScreen';
import { FormationScreen, FormationsAside } from '../FormationScreen';
import { useToasts } from '../fx';
import type { MatchRecord } from '../../engine/championship';
import type { LiveSession } from '../live';
import { sideOf, useMe } from '../me';
import { play as playSound } from '../sound';
import { TeamSetup } from '../TeamSetup';

interface Props {
  view: RoomView;
  send: (cmd: Command) => Promise<CommandResult>;
  serverNow: () => number;
  onLeave: () => void;
}

export function OnlineGame({ view, send, serverNow, onLeave }: Props) {
  switch (view.fase) {
    case 'formacao':
      return <OnlineFormation view={view} send={send} serverNow={serverNow} />;
    case 'leilao':
      return <OnlineAuction view={view} send={send} serverNow={serverNow} />;
    case 'time':
      return <OnlineTeam view={view} send={send} serverNow={serverNow} />;
    default:
      return <OnlineChampionship view={view} send={send} serverNow={serverNow} onLeave={onLeave} />;
  }
}

type PhaseProps = Omit<Props, 'onLeave'>;

const errOf = (r: CommandResult) => (r.ok ? null : r.erro);

/** Prazo da fase, quem já confirmou e o botão do host para adiantar. */
function ReadyNote({ view, send, serverNow }: PhaseProps) {
  useTicker(500, view.prazo !== null);
  const [erro, setErro] = useState('');
  const humans = view.membros.filter((m) => m.papel === 'jogador' && !m.bot);
  const prontos = humans.filter((m) => m.pronto).length;
  const left = view.prazo !== null ? Math.max(0, Math.ceil((view.prazo - serverNow()) / 1000)) : null;
  return (
    <div className="ready-note" role="status">
      <p className="ready-note__line">
        {left !== null && (
          <>
            Termina em <strong className="num">{left} s</strong>.{' '}
          </>
        )}
        <span className="num">
          {prontos} de {humans.length}
        </span>{' '}
        {humans.length === 1 ? 'pessoa pronta' : 'pessoas prontas'}. A fase avança quando todos os conectados estiverem prontos.
      </p>
      {view.voce?.host && (
        <button type="button" className="link-btn" onClick={async () => setErro(errOf(await send({ t: 'avancar' })) ?? '')}>
          Adiantar para todos
        </button>
      )}
      {erro && <p className="field__help field__help--error">{erro}</p>}
    </div>
  );
}

function OnlineFormation({ view, send, serverNow }: PhaseProps) {
  const me = useMe();
  const players = view.membros.filter((m) => m.papel === 'jogador' && m.formacao);
  const mine = players.find((m) => m.id === me);
  const note = <ReadyNote view={view} send={send} serverNow={serverNow} />;

  if (!mine)
    return (
      <div className="formation formation--watch">
        <section className="formation__pick" aria-labelledby="form-titulo">
          <h1 id="form-titulo" className="display">
            Escolha de formação
          </h1>
          <p className="formation__lead">Cada jogador está escolhendo a formação do time. Você está assistindo.</p>
          {note}
        </section>
        <FormationsAside
          title="Formações da sala"
          players={players.map((m) => ({
            id: m.id,
            nome: m.nome,
            formacao: m.formacao!,
            status: m.bot ? '' : m.pronto ? 'pronto' : 'escolhendo',
          }))}
        />
      </div>
    );

  return (
    <FormationScreen
      nome={mine.nome}
      teamSize={view.config.teamSize}
      value={mine.formacao!}
      onChange={(id) => void send({ t: 'formacao', id })}
      rivals={players.filter((m) => m.id !== me).map((m) => ({ id: m.id, nome: m.nome, formacao: m.formacao! }))}
      onContinue={() => void send({ t: 'pronto', pronto: !mine.pronto })}
      continueLabel={mine.pronto ? 'Não estou pronto' : 'Estou pronto'}
      note={note}
    />
  );
}

function OnlineAuction({ view, send, serverNow }: PhaseProps) {
  useTicker(200);
  const state = useMemo(() => toAuctionState(view.leilao!), [view.leilao]);
  const actions: AuctionActions = {
    bid: async (valor) => errOf(await send({ t: 'lance', valor, lote: state.lotIndex })),
    pass: async () => errOf(await send({ t: 'passar', lote: state.lotIndex })),
    pickOut: async (slot) => errOf(await send({ t: 'trocar', slot })),
    placeSlot: async (slot) => errOf(await send({ t: 'posicionar', slot })),
    changeFormation: async (id) => errOf(await send({ t: 'formacao', id })),
  };
  return <AuctionBoard state={state} now={serverNow()} actions={actions} />;
}

function OnlineTeam({ view, send, serverNow }: PhaseProps) {
  const me = useMe();
  const state = useMemo(() => toAuctionState(view.leilao!), [view.leilao]);
  const mine = view.membros.find((m) => m.id === me);
  const note = <ReadyNote view={view} send={send} serverNow={serverNow} />;
  if (!mine || !view.voce)
    return (
      <>
        <AuctionOver state={state} />
        {note}
      </>
    );
  return (
    <TeamSetup
      auction={state}
      formacao={mine.formacao!}
      postura={view.voce.postura}
      onChange={(f, s) => {
        if (f !== mine.formacao) void send({ t: 'formacao', id: f });
        if (s !== view.voce!.postura) void send({ t: 'postura', postura: s });
      }}
      started={false}
      onContinue={() => void send({ t: 'pronto', pronto: !mine.pronto })}
      continueLabel={mine.pronto ? 'Não estou pronto' : 'Estou pronto'}
      note={note}
    />
  );
}

function OnlineChampionship({ view, send, serverNow, onLeave }: Props) {
  const me = useMe();
  useTicker(500, view.prazo !== null);
  const { toasts, push } = useToasts();
  const [editing, setEditing] = useState(false);
  const champ = useMemo(() => toChamp(view.campeonato!), [view.campeonato]);
  const lineups = useMemo(() => lineupsOf(view), [view]);
  const myStance = me && view.voce ? { id: me, postura: view.voce.postura } : null;
  const name = (id: string | null) => view.membros.find((m) => m.id === id)?.nome ?? 'Ninguém';
  // Replays: a luta vem do servidor quando alguém abre (e fica guardada; ela não muda mais).
  const code = view.code;
  const loadLuta = useMemo(() => {
    const cache = new Map<string, Promise<MatchRecord['luta'] | null>>();
    return (id: string) => {
      let p = cache.get(id);
      if (!p) {
        p = buscarLuta(code, id);
        cache.set(id, p);
        void p.then((l) => !l && cache.delete(id));
      }
      return p;
    };
  }, [code]);

  // A rodada que acabou continua na tela (com o resultado) até a próxima começar.
  const last = useRef<LiveSession | null>(null);
  const session = view.aoVivo ? toSession(view.aoVivo, myStance) : last.current && { ...last.current, committed: true };
  if (view.aoVivo) last.current = session;

  // Sons e avisos: começo de rodada, fim da sua luta, final e campeão.
  const seen = useRef<{
    live: string | null;
    ended: Set<string>;
    final: boolean;
    campeao: string | null;
  } | null>(null);
  const liveKey = view.aoVivo ? `${view.aoVivo.kind}:${view.aoVivo.rodada}:${view.aoVivo.matches[0]?.fixture.id}` : null;
  useEffect(() => {
    const ended = new Set((view.aoVivo?.matches ?? []).filter((m) => m.fim).map((m) => m.fixture.id));
    const prev = seen.current;
    seen.current = {
      live: liveKey,
      ended,
      final: !!champ.final,
      campeao: champ.campeao,
    };
    // Primeira view (entrou ou voltou no meio): nada toca.
    if (!prev) return;
    if (liveKey && liveKey !== prev.live) playSound('apito');
    if (champ.final && !prev.final) playSound('final');
    for (const m of view.aoVivo?.matches ?? []) {
      if (!m.fim || prev.ended.has(m.fixture.id)) continue;
      const side = sideOf(m.fixture, me);
      if (side === undefined) continue;
      const w = winnerOf(m);
      if (w !== undefined) matchEndNotice(w, side, name(side === 0 ? m.fixture.b : m.fixture.a), push, false);
    }
    if (champ.campeao && champ.campeao !== prev.campeao) championNotice(champ.campeao, me, name, push);
    // eslint-disable-next-line
  }, [view.versao]);

  if (editing && me && view.leilao && view.voce)
    return (
      <TeamSetup
        auction={toAuctionState(view.leilao)}
        formacao={view.membros.find((m) => m.id === me)?.formacao ?? ''}
        postura={view.voce.postura}
        onChange={(f, s) => {
          if (f !== view.membros.find((m) => m.id === me)?.formacao)
            void send({ t: 'formacao', id: f }).then((r) => !r.ok && push('Formação', r.erro, 'alerta'));
          if (s !== view.voce!.postura) void send({ t: 'postura', postura: s });
        }}
        started
        onContinue={() => setEditing(false)}
      />
    );

  const left = view.prazo !== null ? Math.max(0, Math.ceil((view.prazo - serverNow()) / 1000)) : null;
  const advance = { run: () => void send({ t: 'avancar' }) };
  let action: { label: string; run: () => void } | null = null;
  if (champ.campeao) action = { label: 'Sair da sala', run: onLeave };
  else if (view.voce?.host && !view.aoVivo)
    action = {
      ...advance,
      label: champ.final ? 'Próximo jogo agora' : champ.rodada > champ.totalRodadas ? 'Ir para a final agora' : 'Começar agora',
    };

  return (
    <LutaLoader.Provider value={loadLuta}>
      <ChampionshipBoard
        champ={champ}
        lineups={lineups}
        session={session}
        running={!!view.aoVivo}
        toasts={toasts}
        postura={view.voce?.postura ?? 'equilibrada'}
        onPostura={me ? (s) => void send({ t: 'postura', postura: s }) : undefined}
        onEditTeam={me ? () => setEditing(true) : undefined}
        action={action}
        note={
          left !== null && !champ.campeao ? (
            <span className="center-bar__note num" role="status">
              {champ.rodada > champ.totalRodadas && !champ.final ? `Final em ${left} s` : `Começa em ${left} s`}
            </span>
          ) : null
        }
        replayMs={view.config.batalhaMs}
      />
    </LutaLoader.Provider>
  );
}
