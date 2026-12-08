// /admin: o dono do jogo aprova, muda ou rejeita as sugestões. Não tem link em lugar nenhum do jogo.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CLASSES, TIER_NAME, tierOf } from '../../engine/classes';
import { comAjustes, POOL, withExtras, type Character } from '../../engine/characters';
import { aprovar, buscarPainel, editar, ehFalha, entrar, rejeitar, remover, sair, type Falha } from '../../online/admin';
import { API_PERSONAGENS as API, sortearOvr, type Painel, type SugestaoItem } from '../../shared/sugestoes';
import { imageFor, usarFotosTrocadas } from '../images';
import { Cabecalho } from './comum';
import { Existentes } from './Existentes';
import { Ficha } from './Ficha';
import { PiramideAtual } from './Piramide';

type Tela = { t: 'carregando' } | { t: 'login' } | { t: 'erro'; erro: string } | { t: 'painel'; painel: Painel };

type Aba = 'sugestoes' | 'existentes';

const ABAS: { id: Aba; nome: string }[] = [
  { id: 'sugestoes', nome: 'Sugestões e aprovados' },
  { id: 'existentes', nome: 'Editar personagens' },
];

const NO_CODIGO = new Set(POOL.map((c) => c.id));

const erroDe = (r: unknown) => (ehFalha(r) ? r.erro : null);

export function AdminPage() {
  const [tela, setTela] = useState<Tela>({ t: 'carregando' });
  const [aberto, setAberto] = useState<string | null>(null);
  const [recado, setRecado] = useState('');
  const [aba, setAba] = useState<Aba>('sugestoes');

  const carregar = useCallback(async () => {
    const r = await buscarPainel();
    if (!ehFalha(r)) {
      usarFotosTrocadas(r.fotos);
      setTela({ t: 'painel', painel: r });
    } else setTela(r.status === 401 ? { t: 'login' } : { t: 'erro', erro: r.erro });
  }, []);

  useEffect(() => void carregar(), [carregar]);

  /** Depois de uma ação: se deu certo, avisa e recarrega; se a sessão caiu, volta para o login. */
  async function depois(r: { ok?: true } | object | Falha, mensagem: string) {
    if (ehFalha(r) && r.status !== 401) return r.erro;
    if (!ehFalha(r)) setRecado(mensagem);
    setAberto(null);
    await carregar();
    return erroDe(r);
  }

  if (tela.t !== 'painel') {
    return (
      <>
        <Cabecalho tag="Painel" />
        <main className="screen">
          {tela.t === 'login' && <Login onEntrar={carregar} />}
          {tela.t === 'carregando' && <p className="muted">Carregando…</p>}
          {tela.t === 'erro' && (
            <div className="sugerir__enviado well" role="alert">
              <p>{tela.erro}</p>
              <button type="button" className="btn" onClick={() => void carregar()}>
                Tentar de novo
              </button>
            </div>
          )}
        </main>
      </>
    );
  }

  const { sugestoes, aprovados, ajustes } = tela.painel;
  const pool = withExtras(aprovados, comAjustes(ajustes));
  const alterados = new Set(ajustes.map((c) => c.id));
  const recentes = [...aprovados].reverse();

  function abrir(chave: string) {
    setRecado('');
    setAberto(aberto === chave ? null : chave);
  }

  /** Uma linha de quem já está no pool, com a ficha de edição quando aberta. */
  function personagem(c: Character) {
    const original = NO_CODIGO.has(c.id);
    const alterado = alterados.has(c.id);
    return (
      <li key={c.id}>
        <Linha
          foto={imageFor(c.id)}
          nome={c.nome}
          detalhe={`${CLASSES[c.classe].nome} · ${TIER_NAME[tierOf(c.ovr)]} · OVR ${c.ovr}${alterado ? ' · alterado' : ''}`}
          botao="Editar"
          aberta={aberto === c.id}
          onClick={() => abrir(c.id)}
        />
        {aberto === c.id && (
          <Ficha
            inicial={c}
            nomeAtual={c.nome}
            fotoAtual={imageFor(c.id)}
            pool={pool.filter((x) => x.id !== c.id)}
            salvar="Salvar"
            apagar={!original ? 'Remover do jogo' : alterado ? 'Voltar ao original' : undefined}
            confirmarApagar={original ? 'Desfazer as mudanças' : 'Remover de vez'}
            onSalvar={async (f) => depois(await editar(c.id, f), `${f.nome} atualizado.`)}
            onApagar={async () => depois(await remover(c.id), original ? `${c.nome} voltou ao original.` : `${c.nome} saiu do pool.`)}
            onFechar={() => setAberto(null)}
          />
        )}
      </li>
    );
  }

  return (
    <>
      <Cabecalho tag="Painel">
        <button type="button" className="link-btn" onClick={() => void sair().then(carregar)}>
          Sair
        </button>
      </Cabecalho>
      <main className="screen painel">
        <section aria-labelledby="painel-piramide">
          <div className="painel__topo">
            <h1 id="painel-piramide" className="display">
              Pirâmide
            </h1>
            <div className="home__actions">
              <a className="btn btn--secondary" href={API.csv} download>
                Baixar CSV
              </a>
              <a className="btn btn--secondary" href={API.backup} download>
                Baixar backup
              </a>
            </div>
          </div>
          <PiramideAtual pool={pool} />
        </section>

        <fieldset className="segmented painel__abas" aria-label="O que mostrar">
          {ABAS.map((a) => (
            <label key={a.id} className="segmented__option">
              <input
                type="radio"
                name="painel-aba"
                checked={aba === a.id}
                onChange={() => {
                  setAba(a.id);
                  setAberto(null);
                  setRecado('');
                }}
              />
              <span>{a.nome}</span>
            </label>
          ))}
        </fieldset>

        <p className="painel__recado" role="status">
          {recado}
        </p>

        {aba === 'existentes' ? (
          <Existentes pool={pool} item={personagem} />
        ) : (
          <>
            <section aria-labelledby="painel-sugestoes">
              <h2 id="painel-sugestoes">
                Sugestões <span className="muted num">{sugestoes.length}</span>
              </h2>
              {!sugestoes.length && <p className="muted">Nenhuma sugestão esperando.</p>}
              <ul className="painel__lista">
                {sugestoes.map((s) => (
                  <li key={s.id}>
                    <Linha foto={API.sugestaoFoto(s.id)} nome={s.nome} detalhe={detalheDe(s)} botao="Analisar" aberta={aberto === s.id} onClick={() => abrir(s.id)} />
                    {aberto === s.id && (
                      <Ficha
                        inicial={{ nome: s.nome, classe: s.classe, ovr: sortearOvr(s.nivel) }}
                        fotoAtual={API.sugestaoFoto(s.id)}
                        pool={pool}
                        salvar="Aprovar"
                        apagar="Rejeitar"
                        confirmarApagar="Apagar de vez"
                        onSalvar={async (f) => depois(await aprovar(s.id, f), `${f.nome} entrou no pool.`)}
                        onApagar={async () => depois(await rejeitar(s.id), `Sugestão de ${s.nome} apagada.`)}
                        onFechar={() => setAberto(null)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="painel-aprovados">
              <h2 id="painel-aprovados">
                Aprovados <span className="muted num">{aprovados.length}</span>
              </h2>
              {!aprovados.length && <p className="muted">Quem for aprovado aparece aqui.</p>}
              <ul className="painel__lista">{recentes.map(personagem)}</ul>
            </section>
          </>
        )}
      </main>
    </>
  );
}

function detalheDe(s: SugestaoItem) {
  const quem = s.autor ? ` · por ${s.autor}` : '';
  return `${CLASSES[s.classe].nome} · ${TIER_NAME[s.nivel]}${quem} · ${new Date(s.criadaEm).toLocaleDateString('pt-BR')}`;
}

function Linha({ foto, nome, detalhe, botao, aberta, onClick }: { foto: string; nome: string; detalhe: string; botao: string; aberta: boolean; onClick: () => void }) {
  return (
    <div className="painel__linha">
      <img src={foto} alt="" width="56" height="56" loading="lazy" />
      <div>
        <strong>{nome}</strong>
        <span className="muted">{detalhe}</span>
      </div>
      <button type="button" className="btn btn--secondary" aria-expanded={aberta} onClick={onClick}>
        {botao}
      </button>
    </div>
  );
}

function Login({ onEntrar }: { onEntrar: () => Promise<void> }) {
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setEntrando(true);
    setErro('');
    const r = await entrar(usuario, senha);
    setEntrando(false);
    if (ehFalha(r)) return setErro(r.erro);
    await onEntrar();
  }

  return (
    <>
      <h1 className="display">Entrar no painel</h1>
      <form className="form" noValidate onSubmit={submit}>
        <div className="field">
          <label htmlFor="admin-usuario">Usuário</label>
          <input id="admin-usuario" className="input" autoComplete="username" value={usuario} onChange={(e) => setUsuario(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="admin-senha">Senha</label>
          <input id="admin-senha" type="password" className="input" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        </div>
        <button type="submit" className="btn" disabled={entrando}>
          {entrando ? 'Entrando…' : 'Entrar'}
        </button>
        {erro && (
          <p className="field__help field__help--error" role="alert">
            {erro}
          </p>
        )}
      </form>
    </>
  );
}
