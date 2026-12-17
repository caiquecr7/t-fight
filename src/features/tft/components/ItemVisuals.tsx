// Visuais 2D dos itens: 16 artes pintadas (src/assets/tft-items), chips de atributos e tooltip inteligente que nunca vaza da tela.
// O inventário fica no trilho de itens (ItemRail); os equipados aparecem na barra do boneco (Arena3D.applyUnitItems).

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { BASE_SKILLS } from '../battle/baseSkills';
import { CRAFTABLE_ITEM_IDS, ITEMS, type ItemId, type ItemMods } from '../battle/items';

import chineloImg from '../../../assets/tft-items/chinelo.webp';
import tijoloImg from '../../../assets/tft-items/tijolo.webp';
import queijoImg from '../../../assets/tft-items/queijo.webp';
import pendriveImg from '../../../assets/tft-items/pendrive.webp';
import chaveImg from '../../../assets/tft-items/chave.webp';
import queijadinhaImg from '../../../assets/tft-items/queijadinha.webp';
import arquiteturaImg from '../../../assets/tft-items/arquitetura.webp';
import engenhariaImg from '../../../assets/tft-items/engenharia.webp';
import linuxImg from '../../../assets/tft-items/linux.webp';
import kipaImg from '../../../assets/tft-items/kipa.webp';
import devoradorImg from '../../../assets/tft-items/devorador.webp';
import chinelaoImg from '../../../assets/tft-items/chinelao.webp';
import muroImg from '../../../assets/tft-items/muro.webp';
import churrasquinhoImg from '../../../assets/tft-items/churrasquinho.webp';
import hdexternoImg from '../../../assets/tft-items/hdexterno.webp';
import kitferramentasImg from '../../../assets/tft-items/kitferramentas.webp';
import duplicadorImg from '../../../assets/tft-items/duplicador.webp';
import duplicadorDuploImg from '../../../assets/tft-items/duplicador_duplo.webp';
import peakImg from '../../../assets/tft-items/peak.webp';
import arquitetoscoImg from '../../../assets/tft-items/arquitetosco.webp';
import firewallImg from '../../../assets/tft-items/firewall.webp';
import atestadoImg from '../../../assets/tft-items/atestado.webp';
import removedorImg from '../../../assets/tft-items/removedor.webp';
import reforjadorImg from '../../../assets/tft-items/reforjador.webp';

export const ITEM_IMAGE: Record<ItemId, string> = {
  chinelo: chineloImg,
  tijolo: tijoloImg,
  queijo: queijoImg,
  pendrive: pendriveImg,
  chave: chaveImg,
  queijadinha: queijadinhaImg,
  arquitetura: arquiteturaImg,
  engenharia: engenhariaImg,
  linux: linuxImg,
  kipa: kipaImg,
  devorador: devoradorImg,
  peak: peakImg,
  arquitetosco: arquitetoscoImg,
  firewall: firewallImg,
  atestado: atestadoImg,
  chinelao: chinelaoImg,
  muro: muroImg,
  churrasquinho: churrasquinhoImg,
  hdexterno: hdexternoImg,
  kitferramentas: kitferramentasImg,
  duplicador: duplicadorImg,
  duplicador_duplo: duplicadorDuploImg,
  removedor: removedorImg,
  reforjador: reforjadorImg,
};

interface StatChip {
  label: string;
  tone: 'atk' | 'def' | 'hp' | 'aspd' | 'mana' | 'crit' | 'magic' | 'heal' | 'special';
}

function buildStatChips(m: ItemMods): StatChip[] {
  const out: StatChip[] = [];
  const pct = (v: number) => `+${Math.round(v * 100)}%`;
  if (m.atkPct) out.push({ label: `${pct(m.atkPct)} ATK`, tone: 'atk' });
  if (m.hpPct) out.push({ label: `${pct(m.hpPct)} PV`, tone: 'hp' });
  if (m.defPct) out.push({ label: `${pct(m.defPct)} DEF`, tone: 'def' });
  if (m.aspdPct) out.push({ label: `${pct(m.aspdPct)} VEL`, tone: 'aspd' });
  if (m.mana) out.push({ label: `+${m.mana} MANA`, tone: 'mana' });
  if (m.spellPct) out.push({ label: `${pct(m.spellPct)} MAGIA`, tone: 'magic' });
  if (m.healPct) out.push({ label: `${pct(m.healPct)} CURA`, tone: 'heal' });
  if (m.critChance) out.push({ label: `${pct(m.critChance)} CRÍT`, tone: 'crit' });
  if (m.critMult) out.push({ label: `${pct(m.critMult)} DANO CRÍT`, tone: 'crit' });
  if (m.shieldPct) out.push({ label: `${pct(m.shieldPct)} ESCUDO`, tone: 'def' });
  if (m.lifesteal) out.push({ label: `${pct(m.lifesteal)} ROUBO VIDA`, tone: 'special' });
  if (m.thorns) out.push({ label: `${pct(m.thorns)} ESPINHOS`, tone: 'special' });
  if (m.regenPct) out.push({ label: `+${(m.regenPct * 100).toFixed(1).replace(/\.0$/, '')}% PV/s`, tone: 'heal' });
  if (m.stunResist) out.push({ label: `-${Math.round(m.stunResist * 100)}% STUN`, tone: 'special' });
  if (m.spellShield) out.push({ label: 'BLOQUEIA 1 SKILL', tone: 'def' });
  if (m.spellResist) out.push({ label: `-${Math.round(m.spellResist * 100)}% DANO SKILL`, tone: 'def' });
  if (m.hitCap) out.push({ label: `GOLPE MÁX ${Math.round(m.hitCap * 100)}% PV`, tone: 'def' });
  if (m.cheatDeath) out.push({ label: 'EVITA 1 MORTE', tone: 'special' });
  if (m.climbPct) out.push({ label: `${pct(m.climbPct)} ATK/DEF a cada 4s`, tone: 'atk' });
  return out;
}

/** Cartinha 2D de um item com arte pintada e moldura estilizada por raridade (componente / combinado / duplo). */
export function ItemIcon({ id, size = 40 }: { id: ItemId; size?: number }) {
  const def = ITEMS[id];
  return (
    <span
      className="tft-item-ico"
      data-kind={def.kind}
      data-duplo={def.duplo || undefined}
      style={{ width: size, height: size, '--item-cor': def.cor } as CSSProperties}
      aria-hidden="true"
    >
      <img src={ITEM_IMAGE[id]} alt="" className="tft-item-ico__img" draggable={false} />
    </span>
  );
}

/** Mini ícones dos itens equipados (cartas do banco). */
export function ItemChips({ items, size = 18 }: { items?: ReadonlyArray<ItemId>; size?: number }) {
  if (!items || items.length === 0) return null;
  return (
    <span className="tft-item-chips">
      {items.map((id, i) => (
        <span key={`${id}-${i}`} className="tft-item-chip">
          <ItemIcon id={id} size={size} />
        </span>
      ))}
    </span>
  );
}

/**
 * Tooltip completo de item: card principal + painel lateral de receitas, medido dinamicamente
 * via useLayoutEffect para NUNCA vazar fora da tela (nem embaixo perto da barra de tarefas!).
 */
export function ItemTooltip({
  id,
  x,
  y,
  preview = false,
  nota,
  inventario,
}: {
  id: ItemId;
  x: number;
  y: number;
  preview?: boolean;
  nota?: string;
  inventario?: ReadonlyArray<ItemId>;
}) {
  const def = ITEMS[id];
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({ left: x + 18, top: Math.max(10, y - 120), ready: false });

  // Componente: lista todas as receitas, colocando as PRONTAS PARA COMBINAR primeiro no topo!
  const recipes =
    def.kind === 'base'
      ? CRAFTABLE_ITEM_IDS.filter((c) => (ITEMS[c].recipe as readonly ItemId[] | undefined)?.includes(id))
          .map((c) => {
            const other = (ITEMS[c].recipe as readonly ItemId[]).find((r) => r !== id) ?? id;
            const ready = (inventario ?? []).filter((it) => it === other).length >= (other === id ? 2 : 1);
            return { comboId: c, other, ready };
          })
          .sort((a, b) => Number(b.ready) - Number(a.ready))
      : [];

  const stats = buildStatChips(def.mods);
  const skillName = def.skill ? BASE_SKILLS[def.skill]?.nome : null;

  useLayoutEffect(() => {
    const el = wrapRef.current;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const rect = el ? el.getBoundingClientRect() : { width: 560, height: 340 };
    const pad = 12;
    let left = x + 18;
    if (left + rect.width > vw - pad) {
      left = Math.max(pad, x - rect.width - 18);
    }
    // Alinha para cima quando perto do rodapé para nunca cortar na barra de tarefas
    let top = y - Math.min(rect.height * 0.45, 160);
    if (top + rect.height > vh - pad) top = vh - rect.height - pad;
    if (top < pad) top = pad;
    setPos({ left, top, ready: true });
  }, [id, x, y, preview, recipes.length]);

  const showSide = !preview && (Boolean(def.recipe) || recipes.length > 0);
  const kindLabel =
    def.kind === 'consumable'
      ? def.duplo
        ? 'CONSUMÍVEL MÍTICO ★'
        : 'CONSUMÍVEL'
      : def.duplo
        ? 'ITEM DUPLO ★'
        : def.kind === 'combo'
          ? 'COMBINADO'
          : 'COMPONENTE';

  return (
    <div
      ref={wrapRef}
      className="tft-item-tip-wrap"
      style={{
        left: pos.left,
        top: pos.top,
        opacity: pos.ready ? 1 : 0,
        '--item-cor': def.cor,
      } as CSSProperties}
    >
      <div className="tft-item-tip" data-kind={def.kind} data-duplo={def.duplo || undefined}>
        {preview && <small className="tft-item-tip__pre">✨ Vai combinar em</small>}
        <div className="tft-item-tip__head">
          <ItemIcon id={id} size={46} />
          <div className="tft-item-tip__title">
            <span className="tft-item-tip__badge" data-kind={def.kind} data-duplo={def.duplo || undefined}>
              {kindLabel}
            </span>
            <strong>{def.nome}</strong>
          </div>
        </div>

        {stats.length > 0 && (
          <div className="tft-item-tip__stats">
            {stats.map((s) => (
              <span key={s.label} className="tft-item-stat" data-tone={s.tone}>
                {s.label}
              </span>
            ))}
          </div>
        )}

        <span className="tft-item-tip__desc">{def.desc}</span>

        {skillName && (
          <div className="tft-item-tip__skill">
            <span>✦ Skill 0★–2★:</span>
            <b>{skillName}</b>
          </div>
        )}

        <em>“{def.piada}”</em>
        {nota && <small className="tft-item-tip__nota">{nota}</small>}
      </div>

      {showSide && (
        <div className="tft-item-tip tft-item-tip--side" data-kind={def.kind}>
          {def.recipe && (
            <div className="tft-item-tip__sec">
              <small>Receita</small>
              <div className="tft-item-tip__madeof">
                <span className="tft-item-tip__part">
                  <ItemIcon id={def.recipe[0]} size={28} />
                  <span>{ITEMS[def.recipe[0]].nome}</span>
                </span>
                <b>+</b>
                <span className="tft-item-tip__part">
                  <ItemIcon id={def.recipe[1]} size={28} />
                  <span>{ITEMS[def.recipe[1]].nome}</span>
                </span>
              </div>
            </div>
          )}

          {recipes.length > 0 && (
            <div className="tft-item-tip__sec">
              <small>Combina com</small>
              <div className="tft-item-tip__recipes">
                {recipes.map(({ comboId, other, ready }) => (
                  <div
                    key={comboId}
                    className="tft-item-tip__recipe"
                    data-pronto={ready || undefined}
                    data-apagado={inventario && !ready ? true : undefined}
                    style={{ '--dica-cor': ITEMS[comboId].cor } as CSSProperties}
                  >
                    <div className="tft-item-tip__rrow">
                      <span className="tft-item-tip__rpair">
                        <b>+</b>
                        <ItemIcon id={other} size={24} />
                        <b>=</b>
                        <ItemIcon id={comboId} size={26} />
                      </span>
                      <div className="tft-item-tip__rinfo">
                        <div className="tft-item-tip__rtop">
                          <span className="tft-item-tip__res">{ITEMS[comboId].nome}</span>
                          {ready && <span className="tft-item-tip__ok">✓ PRONTO</span>}
                        </div>
                        <span className="tft-item-tip__resumo">{ITEMS[comboId].resumo ?? ITEMS[comboId].desc}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
