// /sugerir: qualquer um manda um personagem para o jogo. Ele só entra no pool depois de aprovado.

import { useState, type FormEvent } from 'react';
import { TIER_RANGE, type ClassId, type Tier } from '../../engine/classes';
import { ehFalha, enviarSugestao } from '../../online/admin';
import { usePool } from '../../online/pool';
import { navigate } from '../../online/route';
import { limparNome, SUGESTAO } from '../../shared/sugestoes';
import { LotCard } from '../LotCard';
import { Cabecalho, CampoClasse, CampoFoto, CampoNivel } from './comum';
import { Prioridades } from './Piramide';

export function SugerirPage() {
  const [nome, setNome] = useState('');
  const [classe, setClasse] = useState<ClassId>('guerreiro');
  const [nivel, setNivel] = useState<Tier>('comum');
  const [autor, setAutor] = useState('');
  const [foto, setFoto] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState('');
  const pool = usePool();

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

  return (
    <>
      <Cabecalho tag="Sugerir personagem" />
      <main className="screen sugerir">
        <section aria-labelledby="sugerir-titulo">
          <h1 id="sugerir-titulo" className="display">
            Sugerir personagem
          </h1>

          {enviado ? (
            <div className="sugerir__enviado well" role="status">
              <p>
                <strong>{enviado}</strong> foi para a fila. Se for aprovado, entra nos próximos leilões.
              </p>
              <div className="home__actions">
                <button type="button" className="btn" onClick={outro}>
                  Sugerir outro
                </button>
                <button type="button" className="link-btn" onClick={() => navigate('/', { state: { ficar: true } })}>
                  Voltar para o início
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="lobby__lead">Mande um nome e uma foto. O OVR é sorteado na aprovação, dentro da faixa do nível.</p>
              <Prioridades pool={pool} />
              <form className="form" noValidate onSubmit={enviar}>
                <div className="field">
                  <label htmlFor="sugestao-nome">Nome do personagem</label>
                  <input
                    id="sugestao-nome"
                    className="input"
                    autoComplete="off"
                    maxLength={SUGESTAO.nome}
                    value={nome}
                    onChange={(e) => {
                      setNome(e.target.value);
                      setErro('');
                    }}
                  />
                </div>
                <CampoFoto
                  id="sugestao-foto"
                  label="Foto"
                  ajuda="Aparece inteira na carta. GIF fica parado."
                  onChange={(f) => {
                    setFoto(f);
                    setErro('');
                  }}
                />
                <CampoClasse id="sugestao-classe" value={classe} onChange={setClasse} />
                <CampoNivel id="sugestao-nivel" value={nivel} onChange={setNivel} />
                <div className="field">
                  <label htmlFor="sugestao-autor">Quem sugeriu (opcional)</label>
                  <input id="sugestao-autor" className="input" autoComplete="nickname" maxLength={SUGESTAO.autor} value={autor} onChange={(e) => setAutor(e.target.value)} />
                </div>
                <button type="submit" className="btn" disabled={enviando}>
                  {enviando ? 'Enviando…' : 'Enviar sugestão'}
                </button>
                {erro && (
                  <p className="field__help field__help--error" role="alert">
                    {erro}
                  </p>
                )}
              </form>
            </>
          )}
        </section>

        <aside className="sugerir__previa" aria-label="Prévia da carta">
          <LotCard char={{ id: 'previa', nome: nome.trim() || 'Nome do personagem', classe, ovr: TIER_RANGE[nivel][0] }} foto={foto} still semOvr />
          <p className="muted">Prévia da carta</p>
        </aside>
      </main>
    </>
  );
}
