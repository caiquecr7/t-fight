// /sugerir: qualquer um manda um personagem para o jogo. Ele só entra no pool depois de aprovado.

import { useEffect, useState, type CSSProperties, type DragEvent, type FormEvent } from 'react';
import florestaUrl from '../../assets/tft-arenas/floresta.webp';
import { CLASS_IDS, CLASSES, TIER_NAME, TIER_RANGE, TIERS, type ClassId, type Tier } from '../../core/classes';
import { POOL } from '../../core/characters';
import { navigate } from '../../app/route';
import { API_PERSONAGENS, limparNome, prioridades, SUGESTAO } from '../../shared/sugestoes';
import { imageFor } from '../../ui/images';
import { LotCard } from '../../ui/LotCard';
import { usePool } from '../characters/pool';
import { ehFalha, enviarSugestao } from './admin';
import { reduzirFoto } from './foto';
import '../tft/styles/tft.css';
import './sugerir.css';

const NO_CODIGO = new Set(POOL.map((c) => c.id));

/** false quando o servidor das sugestões não responde (ex.: só o `npm run dev` rodando). */
function useServidor() {
  const [ok, setOk] = useState(true);
  useEffect(() => {
    let vivo = true;
    fetch(API_PERSONAGENS.personagens)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => vivo && setOk(Array.isArray(d?.personagens)))
      .catch(() => vivo && setOk(false));
    return () => void (vivo = false);
  }, []);
  return ok;
}

export function SugerirPage() {
  const [nome, setNome] = useState('');
  const [classe, setClasse] = useState<ClassId>('guerreiro');
  const [nivel, setNivel] = useState<Tier>('comum');
  const [autor, setAutor] = useState('');
  const [foto, setFoto] = useState('');
  const [erroFoto, setErroFoto] = useState('');
  const [arrastando, setArrastando] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState('');
  const pool = usePool();
  const servidor = useServidor();
  const { niveis, classes } = prioridades(pool);
  const aprovados = pool.filter((c) => !NO_CODIGO.has(c.id));

  async function escolherFoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErroFoto('Escolha um arquivo de imagem.');
    try {
      setFoto(await reduzirFoto(file));
      setErroFoto('');
      setErro('');
    } catch (e) {
      setErroFoto(e instanceof Error ? e.message : 'Não deu para abrir essa imagem.');
    }
  }

  function soltar(e: DragEvent) {
    e.preventDefault();
    setArrastando(false);
    void escolherFoto(e.dataTransfer.files[0]);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const limpo = limparNome(nome);
    if (!limpo) {
      setErro('Escreva o nome do personagem.');
      document.getElementById('sugestao-nome')?.focus();
      return;
    }
    if (!foto) return setErro('Escolha uma foto.');
    setEnviando(true);
    setErro('');
    const r = await enviarSugestao({ nome: limpo, classe, nivel, autor, foto });
    setEnviando(false);
    if (ehFalha(r)) return setErro(r.erro);
    setEnviado(limpo);
  }

  function outro() {
    setNome('');
    setFoto('');
    setEnviado('');
  }

  const inicio = () => navigate('/', { state: { ficar: true } });

  return (
    <div className="tft-lobby-page sg" style={{ '--lobby-bg': `url(${florestaUrl})` } as CSSProperties}>
      <div className="tft-lobby-backdrop" aria-hidden="true" />

      <header className="tft-lobby-topbar">
        <div className="tft-brand">
          <span className="tft-brand__logo">T-FIGHT</span>
          <span className="tft-brand__tag">TFT 3D</span>
        </div>
        <button type="button" className="tft-chip-btn" onClick={inicio}>
          ← Voltar para o início
        </button>
      </header>

      <main className="sg__main">
        <div className="sg__hero">
          <h1>Sugerir personagem</h1>
          <p>Coloque alguém da firma no jogo: foto, nome, classe e nível.</p>
          <ol className="sg__passos" aria-label="Como funciona">
            <li>
              <b>1</b> Você envia
            </li>
            <li>
              <b>2</b> O administrador aprova
            </li>
            <li>
              <b>3</b> Entra no sorteio das próximas partidas
            </li>
          </ol>
        </div>

        {!servidor && (
          <p className="sg__aviso" role="alert">
            O servidor de sugestões não respondeu. Agora não dá para enviar, e os personagens aprovados não aparecem no jogo.
          </p>
        )}

        {enviado ? (
          <div className="tft-lobby-card sg__enviado" role="status">
            {foto && <img src={foto} alt="" />}
            <h2>Sugestão enviada!</h2>
            <p>
              <strong>{enviado}</strong> está na fila. Só aparece no jogo depois que o administrador aprovar.
            </p>
            <div className="sg__botoes">
              <button type="button" className="tft-hex-btn tft-hex-btn--primary tft-hex-btn--lg" onClick={outro}>
                Sugerir outro
              </button>
              <button type="button" className="tft-hex-btn tft-hex-btn--secondary tft-hex-btn--lg" onClick={inicio}>
                Voltar para o início
              </button>
            </div>
          </div>
        ) : (
          <div className="sg__grid">
            <form className="tft-lobby-card sg__form" noValidate onSubmit={enviar}>
              <div>
                <span className="sg__rotulo">Foto</span>
                <label
                  className="sg__drop"
                  data-arrastando={arrastando || undefined}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setArrastando(true);
                  }}
                  onDragLeave={() => setArrastando(false)}
                  onDrop={soltar}
                >
                  <input type="file" accept="image/*" className="visually-hidden" onChange={(e) => void escolherFoto(e.target.files?.[0])} />
                  {foto ? <img src={foto} alt="Foto escolhida" /> : <span className="sg__drop-icone" aria-hidden="true">📷</span>}
                  <span>
                    <strong>{foto ? 'Trocar foto' : 'Escolher foto'}</strong>
                    <small>Clique ou arraste a imagem para cá. GIF fica parado.</small>
                  </span>
                </label>
                {erroFoto && <p className="sg__erro" role="alert">{erroFoto}</p>}
              </div>

              <div className="sg__dupla">
                <label>
                  <span className="sg__rotulo">Nome do personagem</span>
                  <input
                    id="sugestao-nome"
                    className="sg__input"
                    autoComplete="off"
                    placeholder="Ex.: Caio do café"
                    maxLength={SUGESTAO.nome}
                    value={nome}
                    onChange={(e) => {
                      setNome(e.target.value);
                      setErro('');
                    }}
                  />
                </label>
                <label>
                  <span className="sg__rotulo">Quem sugeriu (opcional)</span>
                  <input className="sg__input" autoComplete="nickname" placeholder="Seu nome" maxLength={SUGESTAO.autor} value={autor} onChange={(e) => setAutor(e.target.value)} />
                </label>
              </div>

              <fieldset>
                <legend className="sg__rotulo">Classe</legend>
                <div className="sg__opcoes">
                  {CLASS_IDS.map((c) => (
                    <label key={c} className="sg__opcao" data-classe={c}>
                      <input type="radio" name="classe" className="visually-hidden" checked={classe === c} onChange={() => setClasse(c)} />
                      <strong>{CLASSES[c].nome}</strong>
                      <small>{classes.find((x) => x.classe === c)?.qtd} no jogo</small>
                      {classes[0].classe === c && <em>falta mais</em>}
                    </label>
                  ))}
                </div>
                <p className="sg__ajuda">{CLASSES[classe].resumo}</p>
              </fieldset>

              <fieldset>
                <legend className="sg__rotulo">Nível</legend>
                <div className="sg__opcoes">
                  {TIERS.map((t) => (
                    <label key={t} className="sg__opcao" data-tier={t}>
                      <input type="radio" name="nivel" className="visually-hidden" checked={nivel === t} onChange={() => setNivel(t)} />
                      <strong>{TIER_NAME[t]}</strong>
                      <small>
                        OVR {TIER_RANGE[t][0]} a {TIER_RANGE[t][1]}
                      </small>
                      {niveis[0].nivel === t && <em>falta mais</em>}
                    </label>
                  ))}
                </div>
                <p className="sg__ajuda">O OVR exato é sorteado na aprovação, dentro da faixa do nível.</p>
              </fieldset>

              {erro && (
                <p className="sg__erro" role="alert">
                  {erro}
                </p>
              )}
              <button type="submit" className="tft-hex-btn tft-hex-btn--primary tft-hex-btn--lg" disabled={enviando || !servidor}>
                {enviando ? 'Enviando…' : 'Enviar sugestão'}
              </button>
            </form>

            <aside className="sg__previa" aria-label="Prévia da carta">
              <span className="tft-lobby-badge tft-lobby-badge--gold">Prévia da carta</span>
              <LotCard char={{ id: 'previa', nome: nome.trim() || 'Nome do personagem', classe, ovr: TIER_RANGE[nivel][0] }} foto={foto} still semOvr />
            </aside>
          </div>
        )}

        {aprovados.length > 0 && (
          <section className="tft-lobby-card sg__aprovados" aria-labelledby="sg-aprovados">
            <h2 id="sg-aprovados">Já aprovados ({aprovados.length})</h2>
            <ul>
              {aprovados.map((c) => (
                <li key={c.id}>
                  <img src={imageFor(c.id)} alt="" loading="lazy" />
                  <span>{c.nome}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
