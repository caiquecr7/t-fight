// Nome e ícone de quem vai jogar, guardados no navegador para a próxima sala.

import { useState } from 'react';
import { loadPerfil } from '../client/storage';
import { LIMITES, type Perfil } from '../../../shared/protocol';
import { AVATAR_ICONS, AvatarPicker } from '../../../ui/avatar';

export function usePerfil() {
  const [perfil, setPerfil] = useState<Perfil>(() => loadPerfil() ?? { nome: '', avatar: AVATAR_ICONS[0] });
  return [perfil, setPerfil] as const;
}

export function ProfileFields({ perfil, onChange, erro, onClearErro }: { perfil: Perfil; onChange: (p: Perfil) => void; erro: string; onClearErro: () => void }) {
  return (
    <>
      <div className="field">
        <label htmlFor="nome">Seu nome</label>
        <input
          id="nome"
          name="nome"
          className="input"
          autoComplete="nickname"
          maxLength={LIMITES.nome}
          value={perfil.nome}
          aria-invalid={erro ? true : undefined}
          aria-describedby="nome-ajuda"
          onChange={(e) => {
            onChange({ ...perfil, nome: e.target.value });
            if (erro) onClearErro();
          }}
        />
        <p id="nome-ajuda" className={erro ? 'field__help field__help--error' : 'field__help'}>
          {erro || 'Aparece para todo mundo na sala, no placar e na tabela.'}
        </p>
      </div>
      <AvatarPicker value={perfil.avatar} onChange={(avatar) => onChange({ ...perfil, avatar })} nome={perfil.nome} />
    </>
  );
}

/** Confere o nome antes de mandar; devolve a mensagem de erro ou null. */
export function perfilError(p: Perfil): string | null {
  if (!p.nome.trim()) return 'Escolha um nome para aparecer na sala.';
  return null;
}
