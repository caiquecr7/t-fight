// Desenho das cartas de poder e o "palco" que anima cada jogada (as opções A do design).
// Cada animação é uma classe `p-*` no palco; os tempos e os movimentos ficam em styles/cartas.css.

import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { CARTAS, type CartaId, type Jogada } from '../../engine/cartas';
import { TIER_NAME, tierOf } from '../../engine/classes';
import type { Character } from '../../engine/characters';
import { Portrait } from '../field';

const ICONES: Record<CartaId, string> = {
  promocao: 'M6 42h9v-9h9v-9h9v-9h9 M30 6h12v12 M42 6L28 20',
  roleta: 'M5 11h32v28H5z M16 11v28 M26 11v28 M37 24h6V10 M43 7v3',
  olheiro: 'M20 7a13 13 0 1 0 .1 0z M29.5 29.5L42 42',
  'segunda-chance': 'M26 4v24a8 8 0 1 1-16 0v-4l5 5 M22 4h8',
  troca: 'M24 5l19 19-19 19L5 24z M15 20h14l-4-4 M33 28H19l4 4',
  praga: 'M24 18a8 11 0 1 0 .1 0z M20 22c-14-14-20 6-4 8 M28 22c14-14 20 6 4 8 M21 18l-5-9 M27 18l5-9',
  rebaixamento: 'M9 6h30v36H9z M24 6v36 M17 20v10 M14 27l3 3 3-3 M31 20v10 M28 27l3 3 3-3',
  marmita: 'M14 28V12a3 3 0 0 1 6 0v10V8a3 3 0 0 1 6 0v14V10a3 3 0 0 1 6 0v14v-8a3 3 0 0 1 6 0v14c0 8-5 13-12 13S14 38 8 30l-3-5c3-3 6-1 9 3',
  rh: 'M6 11h36v26H6z M6 11l18 15 18-15 M14 42h20',
  habeas: 'M20 8l14 14 M26 4l12 12-6 6-12-12z M23 17L7 33l5 5 16-16 M26 42h18',
  reverso: 'M12 28c0-12 10-16 24-14 M30 8l7 6-7 7 M36 20c0 12-10 16-24 14 M18 40l-7-6 7-7',
  rodizio: 'M4 44L44 4 M13 27a6 5 -45 1 0 8 8z M21 19a6 5 -45 1 0 8 8z M29 11a6 5 -45 1 0 8 8z',
  comunismo: 'M24 4a20 20 0 1 0 .1 0z M14 19h20 M14 29h20',
  peter: 'M10 30c6-12 20-12 26 0z M36 30l7-14 M10 30L4 16 M17 22l-9-12 M18 30l-5 11 M28 30l5 11 M30 25h1',
};

const TIPO_NOME = { melhoria: 'Melhoria', ataque: 'Ataque', defesa: 'Defesa', caos: 'Caos' } as const;

export function Icone({ carta, className }: { carta: CartaId; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONES[carta]} />
    </svg>
  );
}

export function CartaFace({ carta, size = 'md' }: { carta: CartaId; size?: 'md' | 'sm' }) {
  const c = CARTAS[carta];
  return (
    <div className={`pcarta pcarta--${size}`} data-tipo={c.tipo}>
      <span className="pcarta__tipo">{TIPO_NOME[c.tipo]}</span>
      <span className="pcarta__arte">
        <Icone carta={carta} />
      </span>
      <strong className="pcarta__nome">{c.nome}</strong>
      <span className="pcarta__efeito">{c.efeito}</span>
    </div>
  );
}

// ---------- Palco ----------

/** Um lutador no palco, uma carta virada ('?') ou o próprio jogador (quando não há lutador a mostrar). */
type Face = Character | '?' | { quem: string };

interface Peca {
  antes: Face;
  depois?: Face;
}

interface Cena {
  anim: string;
  arte: CartaId;
  pecas: Peca[];
  palavra?: string;
  particula?: 'faisca' | 'moeda' | 'mosca' | 'bolha';
  /** Quando a carta vira outra e quando o carimbo bate (segundos). */
  vira: number;
  carimbo: number;
  intervalo?: number;
}

/** Monta a animação de uma jogada, ou null quando só seguraram a carta. */
export function cenaDe(j: Jogada, nomeDe: (id: string) => string): Cena | null {
  if (!j.carta) return null;
  const [m, m2] = j.mudancas;
  const de = (x: typeof m): Peca => ({ antes: x.saiu, depois: x.entrou });
  const base = { vira: 1, carimbo: 1.15 };

  if (j.defesa === 'habeas') return { ...base, anim: 'liminar', arte: 'habeas', pecas: [{ antes: { quem: nomeDe(j.autor) } }, { antes: j.mirado! }], palavra: 'CONCEDIDO', carimbo: 0.65 };
  if (j.defesa === 'reverso')
    return { ...base, anim: 'reflete', arte: 'reverso', pecas: [m ? de(m) : { antes: { quem: nomeDe(j.autor) } }, { antes: j.mirado! }], palavra: 'REVERSO', vira: 1.15 };

  switch (j.carta) {
    case 'promocao':
      return { ...base, anim: 'sobe', arte: j.carta, pecas: [de(m)], palavra: 'PROMOVIDO', particula: 'faisca' };
    case 'roleta':
      return { anim: 'rolo', arte: j.carta, pecas: [de(m)], palavra: m.entrou.ovr > m.saiu.ovr ? 'JACKPOT' : 'AZAR', vira: 1.35, carimbo: 1.5 };
    case 'olheiro':
      return { ...base, anim: 'lupa', arte: j.carta, pecas: (j.ofertas ?? []).map((x) => ({ antes: '?' as const, depois: x })), vira: 0.3, intervalo: 0.4 };
    case 'segunda-chance':
      return { ...base, anim: 'pesca', arte: j.carta, pecas: [{ antes: m.entrou }], palavra: 'FISGOU', particula: 'bolha' };
    case 'troca':
      return { ...base, anim: 'cruza', arte: j.carta, pecas: [{ antes: m.saiu }, { antes: m2.saiu }], palavra: 'TROCADO', particula: 'moeda' };
    case 'praga':
      return { anim: 'enxame', arte: j.carta, pecas: [de(m)], palavra: 'TIRIÇOU', particula: 'mosca', vira: 1.3, carimbo: 1.45 };
    case 'rebaixamento':
      return { ...base, anim: 'desce', arte: j.carta, pecas: [de(m)], palavra: 'SUBSOLO', vira: 0.9 };
    case 'marmita':
      return { anim: 'furta', arte: j.carta, pecas: [de(m2)], palavra: 'PERDEU', vira: 0.7, carimbo: 1.35 };
    case 'rh':
      return { anim: 'selo', arte: j.carta, pecas: [de(m)], palavra: 'DESLIGADO', vira: 1.3, carimbo: 0.6 };
    case 'rodizio':
      return { ...base, anim: 'ciclo', arte: j.carta, pecas: j.mudancas.slice(0, 3).map((x) => ({ antes: x.saiu })), palavra: 'RODOU', carimbo: 1.4 };
    case 'comunismo':
      return { ...base, anim: 'junta', arte: j.carta, pecas: j.mudancas.slice(0, 3).map((x) => ({ antes: x.saiu })), palavra: 'É NOSSO', carimbo: 1.4, particula: 'faisca' };
    default:
      return { ...base, anim: 'nada', arte: 'peter', pecas: [{ antes: { quem: nomeDe(j.autor) } }], palavra: '...', carimbo: 1 };
  }
}

function FaceDoPalco({ face, classe }: { face: Face; classe: string }) {
  if (face === '?')
    return (
      <div className={`face keep-motion ${classe}`} data-nivel="comum">
        <b>?</b>
        <span>sobrou</span>
      </div>
    );
  if ('quem' in face)
    return (
      <div className={`face keep-motion ${classe}`} data-nivel="comum">
        <b>{face.quem.slice(0, 1).toUpperCase()}</b>
        <span>{face.quem}</span>
      </div>
    );
  const nivel = tierOf(face.ovr);
  return (
    <div className={`face keep-motion ${classe}`} data-nivel={nivel}>
      <Portrait char={face} size="xs" />
      <span>{face.nome}</span>
      <small>
        {TIER_NAME[nivel]} {face.ovr}
      </small>
    </div>
  );
}

const NOMES_DO_ROLO = ['Milla', 'Julio', 'Zelda', 'Markin', 'Lucas', 'Batman', 'Juan', 'Fapeixe', 'Julio', 'Zelda', 'Milla', 'Lucas', 'Batman', 'Caio', 'Edu'];

/** Quantas vezes mais devagar que o desenho original a jogada passa, na tela e no som. */
export const RITMO = 2;

/** A animação. Para tocar de novo, monte com outra `key`. */
export function Palco({ cena }: { cena: Cena }) {
  const tempos = { '--vira': `${cena.vira}s`, '--carimbo': `${cena.carimbo}s` } as CSSProperties;
  const defesa = cena.anim === 'liminar' || cena.anim === 'reflete';
  const caixa = useRef<HTMLDivElement>(null);
  // Desacelera de uma vez durações e esperas, sem repetir os tempos no CSS.
  useLayoutEffect(() => {
    for (const a of caixa.current?.getAnimations({ subtree: true }) ?? []) a.playbackRate = 1 / RITMO;
  }, []);
  return (
    <div ref={caixa} className="palco-caixa" data-tipo={CARTAS[cena.arte].tipo} aria-hidden="true">
      <div className={`palco keep-motion n${cena.pecas.length} p-${cena.anim}`} data-tipo={CARTAS[cena.arte].tipo} style={tempos}>
        {cena.pecas.map((peca, i) => (
          <div key={i} className={`peca keep-motion m${i + 1}`} style={cena.intervalo ? ({ '--vira': `${cena.vira + i * cena.intervalo}s` } as CSSProperties) : undefined}>
            <FaceDoPalco face={peca.antes} classe={peca.depois ? 'face--antes face--some' : 'face--antes'} />
            {peca.depois && <FaceDoPalco face={peca.depois} classe="face--depois" />}
          </div>
        ))}
        {cena.anim === 'rolo' && (
          <div className="rolo keep-motion">
            <div className="keep-motion">
              {NOMES_DO_ROLO.map((x, i) => (
                <span key={i}>{x}</span>
              ))}
            </div>
          </div>
        )}
        {defesa && <i className="bola keep-motion" />}
        <Icone carta={cena.arte} className="objeto keep-motion" />
        {cena.particula &&
          Array.from({ length: 10 }, (_, i) => {
            const angulo = (i / 10) * Math.PI * 2;
            const estilo = { '--dx': `${Math.round(Math.cos(angulo) * 100)}px`, '--dy': `${Math.round(Math.sin(angulo) * 90)}px`, '--d': `${(i % 5) * 0.09}s` } as CSSProperties;
            return <i key={i} className={`particula keep-motion ${cena.particula}`} style={estilo} />;
          })}
        {cena.palavra && (
          <div className="palavra keep-motion">
            <span>{cena.palavra}</span>
          </div>
        )}
      </div>
    </div>
  );
}
