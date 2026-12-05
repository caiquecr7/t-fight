// Ícone de perfil de cada participante da partida: um emoji da lista ou uma foto enviada (fica só no navegador).

import { createContext, useContext, useRef, useState, type ChangeEvent } from 'react';

/** Valor de um avatar: um emoji, ou uma imagem em data URL ("data:image/..."). */
export type AvatarValue = string;
export type AvatarMap = Record<string, AvatarValue>;

export const AVATAR_ICONS: AvatarValue[] = ['🐉', '🦊', '🐺', '🦁', '🐸', '🤖', '👽', '💀', '👑', '🔥', '⚡', '🍕', '🎩', '🧙', '🥷', '🦖', '🛡️', '🦅'];

export const AvatarContext = createContext<AvatarMap>({});

const isPhoto = (v: AvatarValue) => v.startsWith('data:');

export type AvatarSize = 'lg' | 'md' | 'sm';

export function AvatarFace({ value, size, nome }: { value: AvatarValue | undefined; size: AvatarSize; nome: string }) {
  return (
    <span className={`avatar avatar--${size}`} aria-hidden="true" title={nome}>
      {!value ? (
        <span className="avatar__mono">{nome.trim().slice(0, 1).toUpperCase() || '?'}</span>
      ) : isPhoto(value) ? (
        <img src={value} alt="" width="96" height="96" />
      ) : (
        <span className="avatar__emoji">{value}</span>
      )}
    </span>
  );
}

/** Avatar de um participante da sala, lido do contexto da partida. */
export function Avatar({ id, nome, size = 'sm' }: { id: string; nome: string; size?: AvatarSize }) {
  const value = useContext(AvatarContext)[id];
  return <AvatarFace value={value} size={size} nome={nome} />;
}

/** Recorta o centro da foto num quadrado de 128 px, para não guardar a imagem original inteira. */
function toSquare(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      canvas.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 128, 128);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/webp', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('imagem inválida'));
    };
    img.src = url;
  });
}

export function AvatarPicker({ value, onChange, nome }: { value: AvatarValue; onChange: (v: AvatarValue) => void; nome: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');
  const photo = isPhoto(value) ? value : null;

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErro('Escolha um arquivo de imagem.');
    try {
      onChange(await toSquare(file));
      setErro('');
    } catch {
      setErro('Não deu para abrir essa imagem.');
    }
  }

  return (
    <fieldset className="field avatar-picker">
      <legend>Ícone do perfil</legend>
      <div className="avatar-picker__row">
        <AvatarFace value={value} size="lg" nome={nome || 'Você'} />
        <div className="avatar-picker__grid" role="radiogroup" aria-label="Ícones">
          {AVATAR_ICONS.map((icon) => (
            <label key={icon} className="avatar-picker__option">
              <input type="radio" name="avatar" value={icon} aria-label={`Ícone ${icon}`} checked={value === icon} onChange={() => onChange(icon)} />
              <span aria-hidden="true">{icon}</span>
            </label>
          ))}
          <label className="avatar-picker__option avatar-picker__option--photo" title="Usar uma foto sua">
            <input type="radio" name="avatar" value="foto" checked={!!photo} onChange={() => (photo ? onChange(photo) : fileRef.current?.click())} />
            {photo ? <img src={photo} alt="" width="40" height="40" /> : <span aria-hidden="true">+</span>}
            <span className="visually-hidden">Foto</span>
          </label>
        </div>
      </div>
      <button type="button" className="link-btn" onClick={() => fileRef.current?.click()}>
        {photo ? 'Trocar foto' : 'Enviar uma foto'}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
      <p className={erro ? 'field__help field__help--error' : 'field__help'}>{erro || 'Aparece ao lado do seu nome na sala e na tabela.'}</p>
    </fieldset>
  );
}

/** Ícone fixo de cada bot (pela posição na sala), pulando o que o jogador escolheu. */
export function botAvatars(count: number, mine: AvatarValue): AvatarValue[] {
  const free = AVATAR_ICONS.filter((i) => i !== mine);
  return Array.from({ length: count }, (_, i) => free[(i * 7 + 3) % free.length]);
}
