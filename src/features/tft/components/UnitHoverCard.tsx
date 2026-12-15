// Card flutuante de inspeção ao passar o mouse em cartas da loja, banco ou arena.

import type { Character } from '../../../core/characters';
import { CLASSES, displayStats, tierOf } from '../../../core/classes';
import { ClassIcon } from '../../../ui/battleFx';
import { imageFor } from '../../../ui/images';
import { unitRangeOf, type BenchPiece, type PlacedPiece, type StarLevel, type TeamSide } from '../battle/engine';
import { BASE_SKILLS, baseSkillFor, SKILL_ROLE_ICON } from '../battle/baseSkills';
import { getHeroPower, type MatchPowerMap } from '../battle/powers';
import { skillPowerMultFor, STAR_ATK_MULT } from '../battle/types';
import { shopProgressFor } from '../economy/economy';
import { ITEMS } from '../battle/items';
import { ItemIcon } from './ItemVisuals';

export interface HoveredUnitInfo {
  char: Character;
  stars: StarLevel;
  x: number;
  y: number;
  uid?: string;
  team?: TeamSide;
  onBoard?: boolean;
}

interface Props {
  hovered: HoveredUnitInfo;
  myBoard: readonly PlacedPiece[];
  myBench: readonly BenchPiece[];
  allyPowers?: MatchPowerMap;
  enemyPowers?: MatchPowerMap;
}

export function UnitHoverCard({ hovered, myBoard, myBench, allyPowers, enemyPowers }: Props) {
  const cardW = 252;
  const cardH = 350;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  let left = hovered.x + 18;
  if (left + cardW > vw - 12) left = Math.max(12, hovered.x - cardW - 18);
  let top = hovered.y - cardH - 14;
  if (top < 12) top = Math.min(vh - cardH - 12, hovered.y + 18);

  const hStats = displayStats(hovered.char.classe, hovered.char.ovr);
  const hProg = shopProgressFor(myBoard, myBench, hovered.char.id);
  const baseSkill = BASE_SKILLS[baseSkillFor(hovered.char)];
  const powerMapForUnit = hovered.team === 1 ? enemyPowers : allyPowers;
  const chosenPower = hovered.stars >= 3 ? getHeroPower(hovered.char.id, powerMapForUnit) : null;
  // Potência real da skill na estrela atual (ataque da estrela × bônus de skill) e preview do próximo nível
  const starNow = hovered.stars;
  const starNext = (Math.min(3, starNow + 1)) as StarLevel;
  const skillPct = (s: StarLevel) => Math.round(STAR_ATK_MULT[s] * skillPowerMultFor(s, hovered.char.ovr) * 100);
  const skillPowerLine =
    starNow >= 3
      ? `Potência ${skillPct(starNow)}% · Super ★★★ (${tierOf(hovered.char.ovr).toUpperCase()})`
      : `Potência ${skillPct(starNow)}% → ${skillPct(starNext)}% na próxima ★`;
  // Itens equipados (só das cartas do próprio jogador: campo ou banco)
  const equipped = (hovered.uid ? [...myBoard, ...myBench].find((p) => p.uid === hovered.uid)?.items : undefined) ?? [];

  return (
    <aside
      className="tft-hover-card keep-motion"
      data-tier={tierOf(hovered.char.ovr)}
      style={{ left, top }}
      aria-hidden="true"
    >
      <div className="tft-hover-card__art">
        <img src={imageFor(hovered.char.id)} alt={hovered.char.nome} />
        <span className="tft-shop-card__cls-pill" data-classe={hovered.char.classe}>
          <ClassIcon classe={hovered.char.classe} />
          <span>{CLASSES[hovered.char.classe].nome}</span>
        </span>
        <span className="tft-hover-card__ovr">{hovered.char.ovr}</span>
        {hovered.stars > 0 && <span className="tft-hover-card__stars">{'★'.repeat(hovered.stars)}</span>}
      </div>
      <div className="tft-hover-card__body">
        <strong>{hovered.char.nome}</strong>
        {hProg.label && (
          <div className="tft-hover-card__prog" data-evolve-star={hProg.targetStar ?? undefined}>
            ✨ {hProg.label}
          </div>
        )}
        <div className="tft-hover-card__stats">
          <span>PV {hStats.vida}</span>
          <span>ATK {hStats.ataque}</span>
          <span>DEF {hStats.defesa}</span>
          <span>VEL {hStats.velocidade}</span>
          <span>Alc {unitRangeOf(hovered.char.classe)}</span>
        </div>
        {equipped.length > 0 && (
          <div className="tft-hover-card__items">
            {equipped.map((id, i) => (
              <span key={`${id}-${i}`}>
                <ItemIcon id={id} size={18} />
                <span>
                  <strong>{ITEMS[id].nome}:</strong> {ITEMS[id].desc}
                </span>
              </span>
            ))}
          </div>
        )}
        <span className="tft-hover-card__ult3">⚡ {skillPowerLine}</span>
        {chosenPower ? (
          <span className="tft-hover-card__ult3">
            ★★★ {chosenPower.icon} <strong>{chosenPower.nome}:</strong> {chosenPower.desc}
          </span>
        ) : (
          <>
            <span className="tft-hover-card__ult">
              {SKILL_ROLE_ICON[baseSkill.papel]} <strong>{baseSkill.nome}:</strong> {baseSkill.desc}
            </span>
            <span className="tft-hover-card__ult3">
              ★★★ <strong>Despertar 3 Estrelas:</strong> Escolha 1 entre 2 Super Poderes exclusivos!
            </span>
          </>
        )}
      </div>
    </aside>
  );
}
