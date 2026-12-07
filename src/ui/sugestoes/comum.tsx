// O que a tela de sugestão e o painel têm em comum: o topo e os campos de classe, nível e foto.

import { useState, type ChangeEvent, type ReactNode } from 'react';
import { CLASS_IDS, CLASSES, TIER_NAME, TIER_RANGE, TIERS, type ClassId, type Tier } from '../../engine/classes';
import { navigate } from '../../online/route';
import { reduzirFoto } from './foto';
import '../../styles/sugestoes.css';

export function Cabecalho({ tag, children }: { tag: string; children?: ReactNode }) {
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <button type="button" className="wordmark" onClick={() => navigate('/', { state: { ficar: true } })} aria-label="T-Fight, voltar para o início">
          T-Fight
        </button>
        <span className="balance__tag">{tag}</span>
        {children}
      </div>
    </header>
  );
}

export function CampoClasse({ id, value, onChange }: { id: string; value: ClassId; onChange: (c: ClassId) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>Classe</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as ClassId)}>
        {CLASS_IDS.map((c) => (
          <option key={c} value={c}>
            {CLASSES[c].nome}
          </option>
        ))}
      </select>
      <p className="field__help">{CLASSES[value].resumo}</p>
    </div>
  );
}

export function CampoNivel({ id, value, onChange }: { id: string; value: Tier; onChange: (t: Tier) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>Nível</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as Tier)}>
        {TIERS.map((t) => (
          <option key={t} value={t}>
            {TIER_NAME[t]}
          </option>
        ))}
      </select>
      <p className="field__help">
        OVR de {TIER_RANGE[value][0]} a {TIER_RANGE[value][1]}.
      </p>
    </div>
  );
}

export function CampoFoto({ id, label, ajuda, onChange }: { id: string; label: string; ajuda: string; onChange: (dataUrl: string) => void }) {
  const [erro, setErro] = useState('');

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErro('Escolha um arquivo de imagem.');
    try {
      onChange(await reduzirFoto(file));
      setErro('');
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não deu para abrir essa imagem.');
    }
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="file" accept="image/*" className="arquivo" onChange={escolher} />
      <p className={erro ? 'field__help field__help--error' : 'field__help'}>{erro || ajuda}</p>
    </div>
  );
}
