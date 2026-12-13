// Editor de um personagem no painel: serve para analisar uma sugestão e para mudar um aprovado.

import { useState, type FormEvent } from 'react';
import { tierOf, type ClassId, type Tier } from '../../core/classes';
import { slug, type Character } from '../../core/characters';
import { limparNome, sortearOvr, SUGESTAO, type FichaBody } from '../../shared/sugestoes';
import { LotCard } from '../../ui/LotCard';
import { CampoClasse, CampoFoto, CampoNivel } from './comum';
import { PiramideImpacto } from './Piramide';

interface Props {
  inicial: { nome: string; classe: ClassId; ovr: number };
  fotoAtual: string;
  /** Nome que ele já tem no pool: mantê-lo não conta como repetido. */
  nomeAtual?: string;
  /** O pool sem este personagem. */
  pool: readonly Character[];
  salvar: string;
  /** Sem ele, não há o que apagar. */
  apagar?: string;
  confirmarApagar?: string;
  /** Devolvem a mensagem de erro, ou null se deu certo. */
  onSalvar: (ficha: FichaBody) => Promise<string | null>;
  onApagar: () => Promise<string | null>;
  onFechar: () => void;
}

export function Ficha({ inicial, fotoAtual, nomeAtual, pool, salvar, apagar, confirmarApagar, onSalvar, onApagar, onFechar }: Props) {
  const [nome, setNome] = useState(inicial.nome);
  const [classe, setClasse] = useState<ClassId>(inicial.classe);
  const [ovr, setOvr] = useState(inicial.ovr);
  const [foto, setFoto] = useState<string>();
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const nivel = tierOf(ovr);
  const limpo = limparNome(nome);
  const repetido = limpo === nomeAtual ? undefined : pool.find((c) => slug(c.nome) === slug(limpo));
  const aviso = !limpo ? 'Escreva o nome.' : repetido ? `Já existe um personagem chamado ${repetido.nome}. Mude o nome.` : '';
  const novo: Character = { id: 'previa', nome: limpo || '?', classe, ovr };

  async function executar(acao: () => Promise<string | null>) {
    setOcupado(true);
    setErro('');
    const r = await acao();
    // Se deu certo, o painel recarrega e esta ficha sai da tela.
    if (r) {
      setErro(r);
      setOcupado(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!aviso) void executar(() => onSalvar({ nome: limpo, classe, ovr, ...(foto ? { foto } : {}) }));
  }

  return (
    <div className="ficha well">
      {/* Em cima, para a conta mudar à vista enquanto se escolhe classe e nível. */}
      <PiramideImpacto pool={pool} novo={novo} />

      <form className="ficha__campos" noValidate onSubmit={submit}>
        <div className="field">
          <label htmlFor="ficha-nome">Nome</label>
          <input id="ficha-nome" className="input" autoComplete="off" maxLength={SUGESTAO.nome} value={nome} onChange={(e) => setNome(e.target.value)} />
          <p className="field__help field__help--error">{aviso}</p>
        </div>
        <CampoClasse id="ficha-classe" value={classe} onChange={setClasse} />
        <CampoNivel id="ficha-nivel" value={nivel} onChange={(t: Tier) => setOvr(sortearOvr(t))} />
        <div className="field">
          <span className="ficha__rotulo">OVR sorteado</span>
          <div className="ficha__ovr">
            <strong className="figure num">{ovr}</strong>
            <button type="button" className="btn btn--secondary" onClick={() => setOvr(sortearOvr(nivel))}>
              Sortear de novo
            </button>
          </div>
        </div>
        <CampoFoto id="ficha-foto" label="Trocar a foto" ajuda="Só se quiser mudar." onChange={setFoto} />
        <div className="ficha__acoes">
          <button type="submit" className="btn" disabled={ocupado || !!aviso}>
            {salvar}
          </button>
          {!apagar ? null : confirmando ? (
            <>
              <button type="button" className="btn btn--pass" disabled={ocupado} onClick={() => void executar(onApagar)}>
                {confirmarApagar}
              </button>
              <button type="button" className="link-btn" onClick={() => setConfirmando(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button type="button" className="link-btn" onClick={() => setConfirmando(true)}>
              {apagar}
            </button>
          )}
          <button type="button" className="link-btn" onClick={onFechar}>
            Fechar
          </button>
        </div>
        {erro && (
          <p className="field__help field__help--error" role="alert">
            {erro}
          </p>
        )}
      </form>

      <div className="ficha__carta">
        <LotCard char={novo} foto={foto ?? fotoAtual} still />
      </div>
    </div>
  );
}
