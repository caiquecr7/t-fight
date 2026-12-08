// /s/CÓDIGO: entra na sala (ou volta para a vaga guardada), conecta e mostra a fase atual.

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { entrarSala, statusSala } from '../../online/api';
import { navigate } from '../../online/route';
import { forgetRoom, loadCred, loadPerfil, savePerfil, saveCred } from '../../online/storage';
import { useRoom } from '../../online/useRoom';
import type { Credenciais, Fase, RoomView } from '../../shared/protocol';
import { AvatarContext, botAvatars, type AvatarMap } from '../avatar';
import { MeContext } from '../me';
import { Topbar } from '../Topbar';
import { OnlineGame } from './OnlineGame';
import { perfilError, ProfileFields, usePerfil } from './Profile';
import { WaitingRoom } from './WaitingRoom';

const STEP: Record<Fase, number> = {
  espera: 0,
  formacao: 1,
  leilao: 2,
  cartas: 3,
  campeonato: 4,
  fim: 4,
};

type Etapa = { t: 'carregando' } | { t: 'nao-existe' } | { t: 'erro'; erro: string } | { t: 'entrar'; fase: Fase } | { t: 'na-sala'; cred: Credenciais };

const goHome = () => navigate('/', { state: { ficar: true } });

export function RoomPage({ code }: { code: string }) {
  const [etapa, setEtapa] = useState<Etapa>({ t: 'carregando' });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      const cred = loadCred(code);
      const perfil = loadPerfil();
      // Já esteve nesta sala: volta para a mesma vaga.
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

  if (etapa.t === 'na-sala')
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

  return (
    <>
      <Topbar current={0} onHome={goHome} homeLabel="T-Fight, voltar para o início" />
      <main className="screen">
        {etapa.t === 'carregando' && (
          <p className="muted" role="status">
            Abrindo a sala {code}…
          </p>
        )}
        {etapa.t === 'nao-existe' && (
          <Notice titulo="Sala não encontrada" acao="Ir para o início" onAcao={goHome}>
            Não existe sala com o código <strong className="num">{code}</strong>. Ela pode ter acabado ou o código pode estar errado.
          </Notice>
        )}
        {etapa.t === 'erro' && (
          <Notice titulo="Não deu para abrir a sala" acao="Tentar de novo" onAcao={() => setTentativa((t) => t + 1)}>
            {etapa.erro}
          </Notice>
        )}
        {etapa.t === 'entrar' && <JoinForm code={code} fase={etapa.fase} onJoined={(cred) => setEtapa({ t: 'na-sala', cred })} />}
      </main>
    </>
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
    <section className="lobby__form" aria-labelledby="entrar-titulo">
      <h1 id="entrar-titulo" className="display">
        Sala <span className="num">{code}</span>
      </h1>
      <p className="lobby__lead">
        {assistir
          ? 'A partida já começou. Você entra para assistir: vê o leilão, os mapas e as lutas, sem jogar.'
          : 'Escolha como você aparece para os outros e entre.'}
      </p>
      <form className="form" noValidate onSubmit={submit}>
        <ProfileFields perfil={perfil} onChange={setPerfil} erro={erroNome} onClearErro={() => setErroNome('')} />
        <button type="submit" className="btn" disabled={enviando}>
          {enviando ? 'Entrando…' : assistir ? 'Entrar para assistir' : 'Entrar na sala'}
        </button>
        {erro && (
          <p className="field__help field__help--error" role="alert">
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

  useEffect(() => {
    if (motivo === 'credenciais') onCredInvalid();
    if (motivo === 'expulso' || motivo === 'sala-encerrada') forgetRoom(code);
  }, [motivo, code, onCredInvalid]);

  const avatars = useMemo(() => avatarMap(view), [view]);

  // Fase nova: a tela troca inteira, então volta para o topo.
  const fase = view?.fase;
  useEffect(() => {
    if (fase) window.scrollTo(0, 0);
  }, [fase]);

  async function sair() {
    const r = await room.send({ t: 'sair' });
    if (!r.ok) return r;
    forgetRoom(code);
    goHome();
    return r;
  }

  let body;
  if (motivo === 'outra-aba')
    body = (
      <Notice titulo="A sala está aberta em outra aba" acao="Jogar nesta aba" onAcao={room.reconnect}>
        Só uma aba por pessoa fica conectada. Se quiser continuar aqui, a outra aba é desconectada.
      </Notice>
    );
  else if (motivo === 'expulso')
    body = (
      <Notice titulo="Você não está mais nesta sala" acao="Ir para o início" onAcao={goHome}>
        O host tirou você da sala. Se foi engano, peça o convite de novo.
      </Notice>
    );
  else if (motivo === 'sala-encerrada')
    body = (
      <Notice titulo="A sala foi encerrada" acao="Ir para o início" onAcao={goHome}>
        Ela ficou muito tempo sem ninguém conectado.
      </Notice>
    );
  else if (!view)
    body = (
      <p className="muted" role="status">
        Conectando na sala {code}…
      </p>
    );
  else if (view.fase === 'espera') body = <WaitingRoom view={view} send={room.send} onSair={sair} />;
  else
    body = (
      <MeContext.Provider value={view.voce?.papel === 'jogador' ? view.voce.id : null}>
        <OnlineGame view={view} send={room.send} serverNow={room.serverNow} onLeave={() => void sair()} />
      </MeContext.Provider>
    );

  return (
    <AvatarContext.Provider value={avatars}>
      <Topbar current={STEP[view?.fase ?? 'espera']} semFormacao={view?.config.modo === 'livre'} onHome={goHome} homeLabel="T-Fight, ir para o início (a partida continua)" />
      {room.conexao === 'caiu' && !motivo && (
        <p className="conn-banner" role="status">
          Sem conexão com a sala. Tentando de novo…
        </p>
      )}
      <main className="screen">{body}</main>
    </AvatarContext.Provider>
  );
}

/** Ícone de cada membro; bots ganham um fixo pela posição. */
function avatarMap(view: RoomView | null): AvatarMap {
  if (!view) return {};
  const bots = view.membros.filter((m) => m.bot);
  const icons = botAvatars(bots.length, '');
  return Object.fromEntries(view.membros.map((m) => [m.id, m.bot ? icons[bots.indexOf(m)] : m.avatar]));
}

export function Notice({ titulo, children, acao, onAcao }: { titulo: string; children: ReactNode; acao: string; onAcao: () => void }) {
  return (
    <section className="notice" aria-labelledby="aviso-titulo">
      <h1 id="aviso-titulo" className="display">
        {titulo}
      </h1>
      <p className="lobby__lead">{children}</p>
      <button type="button" className="btn" onClick={onAcao}>
        {acao}
      </button>
    </section>
  );
}
