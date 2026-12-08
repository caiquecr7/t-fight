// Início: criar uma sala, entrar com o código de um convite ou treinar contra bots.
// Se a pessoa tem uma partida em andamento, volta direto para ela.

import { useEffect, useState, type FormEvent } from 'react';
import { criarSala, statusSala } from '../../online/api';
import { navigate } from '../../online/route';
import { forgetRoom, lastRoom, savePerfil, saveCred } from '../../online/storage';
import { normalizeCode, type Fase } from '../../shared/protocol';
import { Topbar } from '../Topbar';
import { perfilError, ProfileFields, usePerfil } from './Profile';

const FASE_NOME: Record<Fase, string> = {
  espera: 'na sala de espera',
  formacao: 'na escolha de formação',
  leilao: 'no leilão',
  cartas: 'nas cartas de poder',
  campeonato: 'no campeonato',
  fim: 'encerrada',
};

export function Home({ ficar, codigoInvalido }: { ficar: boolean; codigoInvalido?: string }) {
  const [perfil, setPerfil] = usePerfil();
  const [erroNome, setErroNome] = useState('');
  const [codigo, setCodigo] = useState(codigoInvalido ?? '');
  const [erroCodigo, setErroCodigo] = useState(codigoInvalido ? 'Esse link não tem um código de sala válido.' : '');
  const [erro, setErro] = useState('');
  const [criando, setCriando] = useState(false);
  const [atual, setAtual] = useState<{ code: string; fase: Fase } | null>(null);

  // Partida em andamento: volta para ela (a não ser que a pessoa tenha clicado para vir ao início).
  useEffect(() => {
    const last = lastRoom();
    if (!last) return;
    let cancelled = false;
    statusSala(last.code).then((s) => {
      if (cancelled) return;
      if ('erro' in s || !s.existe || s.fase === 'fim') {
        if (!('erro' in s)) forgetRoom(last.code);
        return;
      }
      if (ficar) setAtual({ code: last.code, fase: s.fase });
      else navigate(`/s/${last.code}`, { replace: true });
    });
    return () => {
      cancelled = true;
    };
  }, [ficar]);

  async function criar() {
    const e = perfilError(perfil);
    if (e) {
      setErroNome(e);
      document.getElementById('nome')?.focus();
      return;
    }
    setCriando(true);
    setErro('');
    const clean = { ...perfil, nome: perfil.nome.trim() };
    savePerfil(clean);
    const r = await criarSala(clean);
    setCriando(false);
    if ('erro' in r) return setErro(r.erro);
    saveCred(r.code, r.cred);
    navigate(`/s/${r.code}`);
  }

  function entrar(e: FormEvent) {
    e.preventDefault();
    const code = normalizeCode(codigo);
    if (!code) {
      setErroCodigo('O código tem 6 letras e números, como K7M2QX. Também dá para colar o link do convite.');
      document.getElementById('codigo')?.focus();
      return;
    }
    if (perfil.nome.trim()) savePerfil({ ...perfil, nome: perfil.nome.trim() });
    navigate(`/s/${code}`);
  }

  return (
    <>
      <Topbar current={0} onHome={() => navigate('/', { state: { ficar: true } })} homeLabel="T-Fight, início" />
      <main className="screen">
        {atual && (
          <div className="resume" role="status">
            <span>
              Sua partida na sala <strong className="num">{atual.code}</strong> está {FASE_NOME[atual.fase]}.
            </span>
            <button type="button" className="btn" onClick={() => navigate(`/s/${atual.code}`)}>
              Voltar para a partida
            </button>
          </div>
        )}
        <div className="lobby">
          <section className="lobby__form" aria-labelledby="inicio-titulo">
            <h1 id="inicio-titulo" className="display">
              Leilão com os amigos
            </h1>
            <p className="lobby__lead">Crie uma sala, mande o convite e cada um joga no próprio navegador. Bots completam a sala se faltar gente.</p>

            <form
              className="form"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void criar();
              }}
            >
              <ProfileFields perfil={perfil} onChange={setPerfil} erro={erroNome} onClearErro={() => setErroNome('')} />
              <div className="home__actions">
                <button type="submit" className="btn" disabled={criando}>
                  {criando ? 'Criando a sala…' : 'Criar sala'}
                </button>
                <button type="button" className="link-btn" onClick={() => navigate('/bots')}>
                  Treinar sozinho contra bots
                </button>
                <button type="button" className="link-btn" onClick={() => navigate('/sugerir')}>
                  Sugerir personagem
                </button>
              </div>
              {erro && (
                <p className="field__help field__help--error" role="alert">
                  {erro}
                </p>
              )}
            </form>
          </section>

          <aside className="lobby__room well" aria-labelledby="convite-titulo">
            <h2 id="convite-titulo">Recebeu um convite?</h2>
            <form className="join" noValidate onSubmit={entrar}>
              <div className="field">
                <label htmlFor="codigo">Código ou link da sala</label>
                <div className="join__row">
                  <input
                    id="codigo"
                    name="codigo"
                    className="input input--code"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder="K7M2QX"
                    value={codigo}
                    aria-invalid={erroCodigo ? true : undefined}
                    aria-describedby="codigo-ajuda"
                    onChange={(e) => {
                      setCodigo(e.target.value);
                      if (erroCodigo) setErroCodigo('');
                    }}
                  />
                  <button type="submit" className="btn btn--secondary">
                    Entrar
                  </button>
                </div>
                <p id="codigo-ajuda" className={erroCodigo ? 'field__help field__help--error' : 'field__help'}>
                  {erroCodigo || 'Se a partida já tiver começado, você entra para assistir.'}
                </p>
              </div>
            </form>
            <ul className="how">
              <li>De 4 a 8 participantes por sala, contando os bots.</li>
              <li>Fechou a aba? Abra o site ou o link de novo: você volta para a mesma vaga.</li>
              <li>Quem chega depois que a partida começou assiste a tudo, sem jogar.</li>
            </ul>
          </aside>
        </div>
      </main>
    </>
  );
}
