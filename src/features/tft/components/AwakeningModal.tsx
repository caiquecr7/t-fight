// Modal Hextech de Escolha de Super Poder ★★★ (3 opções exclusivas da classe do herói).

import type { Character } from '../../../core/characters';
import { CLASSES } from '../../../core/classes';
import { imageFor } from '../../../ui/images';
import { SUPER_POWERS, type PowerId } from '../battle/powers';

interface Props {
  char: Character;
  options: readonly PowerId[];
  onSelect: (char: Character, powerId: PowerId) => void;
}

export function AwakeningModal({ char, options, onSelect }: Props) {
  return (
    <div className="tft-awaken-backdrop">
      <div className="tft-awaken-modal keep-motion" role="dialog" aria-modal="true" aria-label="Escolha o Super Poder 3 Estrelas">
        <div className="tft-awaken-modal__head">
          <div className="tft-awaken-modal__hero">
            <img src={imageFor(char.id)} alt={char.nome} />
            <span className="tft-awaken-modal__stars">★★★</span>
          </div>
          <div className="tft-awaken-modal__titles">
            <span className="tft-awaken-modal__kicker">⚡ DESPERTAR 3 ESTRELAS</span>
            <h3>Escolha o Super Poder de {char.nome}</h3>
            <p>
              Classe: <strong>{CLASSES[char.classe].nome}</strong> · Escolha 1 entre 3 poderes lendários para substituir a ult deste herói!
            </p>
          </div>
        </div>

        <div className="tft-awaken-grid">
          {options.map((pid) => {
            const pw = SUPER_POWERS[pid];
            return (
              <button
                key={pid}
                type="button"
                className="tft-awaken-card keep-motion"
                data-classe={pw.classe}
                onClick={() => onSelect(char, pid)}
              >
                <span className="tft-awaken-card__tag">{pw.tag}</span>
                <span className="tft-awaken-card__icon" aria-hidden="true">{pw.icon}</span>
                <strong className="tft-awaken-card__name">{pw.nome}</strong>
                <p className="tft-awaken-card__desc">{pw.desc}</p>
                <span className="tft-awaken-card__cta">Escolher Poder →</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
