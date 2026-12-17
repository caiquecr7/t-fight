// /s/CÓDIGO: entra na sala online, reconecta na vaga salva e exibe a Sala de Espera Hextech do T-Fight TFT.

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import florestaUrl from '../../../assets/tft-arenas/floresta.webp';
import { entrarSala, statusSala } from '../client/api';
import { navigate } from '../../../app/route';
import { forgetRoom, loadCred, loadPerfil, saveCred, savePerfil } from '../client/storage';
import { useRoom } from '../client/useRoom';
import type { Credenciais, Fase, RoomView } from '../../../shared/protocol';
import { TftOnlineMatch } from '../../tft/screens/TftOnlineMatch';
import { AvatarContext, botAvatars, type AvatarMap } from '../../../ui/avatar';
import { setMuted, useMuted } from '../../../ui/sound';
import { perfilError, ProfileFields, usePerfil } from './Profile';
import { WaitingRoom } from './WaitingRoom';
import '../../tft/styles/tft.css';

type Etapa =
  | { t: 'carregando' }
  | { t: 'nao-existe' }
  | { t: 'erro'; erro: string }
  | { t: 'entrar'; fase: Fase }
  | { t: 'na-sala'; cred: Credenciais };

const goHome = () => navigate('/', { state: { ficar: true } });

function RoomHeader({ code, onCloseRoom }: { code: string; onCloseRoom?: () => void }) {
  const muted = useMuted();
  return (
    <header className="tft-lobby-topbar">
      <div className="tft-brand">
        <span className="tft-brand__logo">T-FIGHT</span>
        <span className="tft-brand__tag">TFT 3D</span>
        <span className="tft-pill">Sala {code}</span>
      </div>
      <div className="tft-controls">
        <button
          type="button"
          className="tft-chip-btn"
          onClick={() => navigate('/skins', { state: { returnTo: `/s/${code}` } })}
        >
          🎨 Skins
        </button>
        {onCloseRoom && (
          <button type="button" className="tft-chip-btn tft-chip-btn--danger" onClick={onCloseRoom}>
            ✕ Fechar sala
          </button>
        )}
        <button type="button" className="tft-chip-btn" onClick={goHome}>
          🏠 Início
        </button>
        <button
          type="button"
          className="tft-chip-btn"
          onClick={() => setMuted(!muted)}
          aria-label={muted ? 'Ativar som' : 'Silenciar som'}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
    </header>
  );
}

export function RoomPage({ code }: { code: string }) {
  const [etapa, setEtapa] = useState<Etapa>({ t: 'carregando' });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      const cred = loadCred(code);
      const perfil = loadPerfil();
      if (cred && perfil) {
        const r = await entrarSala(code, perfil, cred);
        if (cancelled) return;
        if (!('erro' in r)) {
          saveCred(code, r.cred);
          return setEtapa({ t: 'na-sala', cred: r.cred });
        }
        if (r.erro.startsWith('Sala não encontrada')) {
          forgetRoom(code);
          return setEtapa({ t: 'nao-existe' });
        }
        return setEtapa({ t: 'erro', erro: r.erro });
      }
      const s = await statusSala(code);
      if (cancelled) return;
      if ('erro' in s) return setEtapa({ t: 'erro', erro: s.erro });
      if (!s.existe) return setEtapa({ t: 'nao-existe' });
      setEtapa({ t: 'entrar', fase: s.fase });
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [code, tentativa]);

  if (etapa.t === 'na-sala') {
    return (
      <Connected
        code={code}
        cred={etapa.cred}
        onCredInvalid={() => {
          forgetRoom(code);
          setEtapa({ t: 'carregando' });
          setTentativa((t) => t + 1);
        }}
      />
    );
  }

  return (
    <div className="tft-lobby-page" style={{ '--lobby-bg': `url(${florestaUrl})` } as React.CSSProperties}>
      <div className="tft-lobby-backdrop" aria-hidden="true" />
      <RoomHeader code={code} />
      <main className="tft-lobby-main">
        {etapa.t === 'carregando' && (
          <div className="tft-lobby-card">
            <p role="status">Abrindo a sala {code}…</p>
          </div>
        )}
        {etapa.t === 'nao-existe' && (
          <Notice titulo="Sala não encontrada" acao="Ir para o início" onAcao={goHome}>
            Não existe sala com o código <strong>{code}</strong>. Ela pode ter acabado ou o código pode estar errado.
          </Notice>
        )}
        {etapa.t === 'erro' && (
          <Notice titulo="Não deu para abrir a sala" acao="Tentar de novo" onAcao={() => setTentativa((t) => t + 1)}>
            {etapa.erro}
          </Notice>
        )}
        {etapa.t === 'entrar' && (
          <JoinForm code={code} fase={etapa.fase} onJoined={(cred) => setEtapa({ t: 'na-sala', cred })} />
        )}
      </main>
    </div>
  );
}

function JoinForm({ code, fase, onJoined }: { code: string; fase: Fase; onJoined: (c: Credenciais) => void }) {
  const [perfil, setPerfil] = usePerfil();
  const [erroNome, setErroNome] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const assistir = fase !== 'espera';

  async function submit(e: FormEvent) {
    e.preventDefault();
    const pe = perfilError(perfil);
    if (pe) {
      setErroNome(pe);
      document.getElementById('nome')?.focus();
      return;
    }
    setEnviando(true);
    const clean = { ...perfil, nome: perfil.nome.trim() };
    savePerfil(clean);
    const r = await entrarSala(code, clean, null);
    setEnviando(false);
    if ('erro' in r) return setErro(r.erro);
    saveCred(code, r.cred);
    onJoined(r.cred);
  }

  return (
    <section className="tft-lobby-card" style={{ maxWidth: 520, margin: '0 auto', width: '100%' }} aria-labelledby="entrar-titulo">
      <div className="tft-lobby-card__head">
        <span className="tft-lobby-badge">CONVITE · SALA {code}</span>
        <h1 id="entrar-titulo">Entrar na sala</h1>
        <p className="tft-lobby-sub">
          {assistir
            ? 'A partida já começou — você entrará como espectador.'
            : 'Escolha seu nome e avatar para aparecer na mesa.'}
        </p>
      </div>
      <form className="tft-lobby-form" noValidate onSubmit={submit}>
        <ProfileFields perfil={perfil} onChange={setPerfil} erro={erroNome} onClearErro={() => setErroNome('')} />
        <button type="submit" className="tft-hex-btn tft-hex-btn--primary tft-hex-btn--lg" disabled={enviando}>
          {enviando ? 'Entrando…' : assistir ? '👀 Entrar para assistir' : '🎮 Entrar na sala'}
        </button>
        {erro && (
          <p className="tft-lobby-error" role="alert">
            {erro}
          </p>
        )}
      </form>
    </section>
  );
}

function Connected({ code, cred, onCredInvalid }: { code: string; cred: Credenciais; onCredInvalid: () => void }) {
  const room = useRoom(code, cred);
  const { view, motivo } = room;
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (motivo === 'credenciais') onCredInvalid();
    if (motivo === 'expulso' || motivo === 'sala-encerrada') forgetRoom(code);
  }, [motivo, code, onCredInvalid]);

  const avatars = useMemo(() => avatarMap(view), [view]);

  async function sair() {
    const r = await room.send({ t: 'sair' });
    if (!r.ok) return r;
    forgetRoom(code);
    goHome();
    return r;
  }

  async function fecharSala() {
    await room.send({ t: 'encerrarSala' });
    forgetRoom(code);
    goHome();
  }

  if (view && !motivo && view.fase === 'tft' && view.tft) {
    return (
      <AvatarContext.Provider value={avatars}>
        <TftOnlineMatch view={view} tft={view.tft} send={room.send} onGoHome={goHome} onCloseRoom={fecharSala} />
      </AvatarContext.Provider>
    );
  }

  let body: ReactNode;
  if (motivo === 'outra-aba') {
    body = (
      <Notice titulo="A sala está aberta em outra aba" acao="Jogar nesta aba" onAcao={room.reconnect}>
        Só uma aba por pessoa fica conectada. Se quiser continuar aqui, a outra aba é desconectada.
      </Notice>
    );
  } else if (motivo === 'expulso') {
    body = (
      <Notice titulo="Você não está mais nesta sala" acao="Ir para o início" onAcao={goHome}>
        O host tirou você da sala. Se foi engano, peça o convite de novo.
      </Notice>
    );
  } else if (motivo === 'sala-encerrada') {
    body = (
      <Notice titulo="A sala foi encerrada" acao="Ir para o início" onAcao={goHome}>
        Ela ficou muito tempo sem ninguém conectado.
      </Notice>
    );
  } else if (!view) {
    body = (
      <div className="tft-lobby-card">
        <p role="status">Conectando na sala {code}…</p>
      </div>
    );
  } else if (view.fase === 'espera') {
    body = <WaitingRoom view={view} send={room.send} onSair={sair} />;
  } else {
    body = (
      <Notice titulo="Partida Online em construção" acao="Jogar Arena 3D Offline" onAcao={() => navigate('/bots')}>
        A Sala de Espera já está pronta! A sincronização da Arena 3D multiplayer será ativada na próxima etapa.
      </Notice>
    );
  }

  return (
    <AvatarContext.Provider value={avatars}>
      <div className="tft-lobby-page" style={{ '--lobby-bg': `url(${florestaUrl})` } as React.CSSProperties}>
        <div className="tft-lobby-backdrop" aria-hidden="true" />
        <RoomHeader code={code} onCloseRoom={view?.voce?.host && !motivo ? () => setConfirmClose(true) : undefined} />
        {room.conexao === 'caiu' && !motivo && (
          <p className="conn-banner" role="status">
            Sem conexão com a sala. Tentando de novo…
          </p>
        )}
        <main className="tft-lobby-main">{body}</main>
        {confirmClose && (
          <div className="tft-confirm-backdrop" role="dialog" aria-modal="true" aria-labelledby="room-close-title" onClick={() => !closing && setConfirmClose(false)}>
            <div className="tft-confirm-modal" onClick={(e) => e.stopPropagation()}>
              <h3 id="room-close-title">Fechar sala {code}?</h3>
              <p>A sala será encerrada imediatamente para todos os jogadores e não será possível voltar.</p>
              <div className="tft-confirm-modal__actions">
                <button type="button" className="tft-hex-btn tft-hex-btn--secondary" onClick={() => setConfirmClose(false)} disabled={closing}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="tft-hex-btn tft-hex-btn--danger"
                  disabled={closing}
                  onClick={async () => {
                    setClosing(true);
                    await fecharSala();
                    setClosing(false);
                    setConfirmClose(false);
                  }}
                >
                  {closing ? 'Fechando…' : 'Sim, fechar sala'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AvatarContext.Provider>
  );
}

function avatarMap(view: RoomView | null): AvatarMap {
  if (!view) return {};
  const bots = view.membros.filter((m) => m.bot);
  const icons = botAvatars(bots.length, '');
  return Object.fromEntries(view.membros.map((m) => [m.id, m.bot ? icons[bots.indexOf(m)] : m.avatar]));
}

export function Notice({ titulo, children, acao, onAcao }: { titulo: string; children: ReactNode; acao: string; onAcao: () => void }) {
  return (
    <section className="tft-lobby-card" style={{ maxWidth: 520, margin: '0 auto', width: '100%' }} aria-labelledby="aviso-titulo">
      <div className="tft-lobby-card__head">
        <h1 id="aviso-titulo">{titulo}</h1>
        <p className="tft-lobby-sub">{children}</p>
      </div>
      <button type="button" className="tft-hex-btn tft-hex-btn--primary" onClick={onAcao}>
        {acao}
      </button>
    </section>
  );
}
