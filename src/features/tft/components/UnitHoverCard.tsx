// Card flutuante de inspeção ao passar o mouse em cartas da loja, banco ou arena.

import type { Character } from '../../../core/characters';
import { CLASSES, displayStats, tierOf } from '../../../core/classes';
import { ClassIcon } from '../../../ui/battleFx';
import { imageFor } from '../../../ui/images';
import { unitRangeOf, type BenchPiece, type PlacedPiece, type StarLevel, type TeamSide } from '../battle/engine';
import { CLASS_BASE_ULT, getHeroPower, type MatchPowerMap } from '../battle/powers';
import { shopProgressFor } from '../economy/economy';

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
  const baseUlt = CLASS_BASE_ULT[hovered.char.classe];
  const powerMapForUnit = hovered.team === 1 ? enemyPowers : allyPowers;
  const chosenPower = hovered.stars >= 3 ? getHeroPower(hovered.char.id, powerMapForUnit) : null;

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
        {chosenPower ? (
          <span className="tft-hover-card__ult3">
            ★★★ {chosenPower.icon} <strong>{chosenPower.nome}:</strong> {chosenPower.desc}
          </span>
        ) : (
          <>
            <span className="tft-hover-card__ult">
              {baseUlt.icon} <strong>{baseUlt.nome}:</strong> {baseUlt.desc}
            </span>
            <span className="tft-hover-card__ult3">
              ★★★ <strong>Despertar 3 Estrelas:</strong> Escolha 1 entre 3 Super Poderes exclusivos!
            </span>
          </>
        )}
      </div>
    </aside>
  );
}
