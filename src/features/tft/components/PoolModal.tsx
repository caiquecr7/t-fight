// Modal do elenco da partida (mostra raridades e demanda em tempo real na loja compartilhada).

import type { Character } from '../../../core/characters';
import { CLASSES, tierOf, TIER_NAME, type Tier } from '../../../core/classes';
import { imageFor } from '../../../ui/images';
import { getHeroPower, type MatchPowerMap } from '../battle/powers';
import { demandStatusFor } from '../economy/economy';

interface Props {
  roster: readonly Character[];
  inPlayCounts: Map<string, number>;
  subtitle: string;
  chosenPowers?: MatchPowerMap;
  onClose: () => void;
}

export function PoolModal({ roster, inPlayCounts, subtitle, chosenPowers, onClose }: Props) {
  return (
    <div className="tft-matchover" onClick={onClose}>
      <div className="tft-pool-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tft-pool-modal__head">
          <div>
            <h3>📖 Elenco desta Partida ({roster.length} personagens)</h3>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="tft-chip-btn" onClick={onClose}>
            Fechar
          </button>
        </div>
        <div className="tft-pool-modal__groups">
          {(['lendario', 'raro', 'comum', 'tirica'] as Tier[]).map((t) => {
            const chars = roster.filter((c) => tierOf(c.ovr) === t);
            return (
              <div key={t} className="tft-pool-group">
                <div className="tft-pool-group__title" data-tier={t}>
                  {TIER_NAME[t]} ({chars.length})
                </div>
                <div className="tft-pool-group__grid">
                  {chars.map((c) => {
                    const inPlay = inPlayCounts.get(c.id) ?? 0;
                    const status = demandStatusFor(c, inPlay);
                    const chosen = chosenPowers ? getHeroPower(c.id, chosenPowers) : null;
                    return (
                      <div key={c.id} className="tft-pool-item" data-tier={t}>
                        <img src={imageFor(c.id)} alt={c.nome} />
                        <div className="tft-pool-item__info">
                          <strong>{c.nome}</strong>
                          <span>
                            {CLASSES[c.classe].nome} · OVR {c.ovr}
                            {chosen ? ` · ★★★ ${chosen.icon} ${chosen.nome}` : ''}
                          </span>
                        </div>
                        <span
                          className="tft-pool-demand"
                          data-level={status.label}
                          title={`Cópias com adversários: ${inPlay} · Chance relativa: ${status.pct}%`}
                        >
                          {status.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
