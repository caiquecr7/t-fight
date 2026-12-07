// Passagem do leilão para o Chorinho: uma porta de aço desce sobre a tela, os Tiriças de todo mundo
// viram carta por carta e a porta sobe já no Chorinho. As etapas saem do relógio do leilão, então todos
// na sala (e quem recarrega a página) veem o mesmo momento.

import { useEffect, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { chorinhoPausa, CHORINHO_ODDS, type AuctionState } from '../engine/auction';
import { CLASSES, TIER_NAME } from '../engine/classes';
import { Avatar } from './avatar';
import { Portrait } from './field';
import { play } from './sound';
import '../styles/chorinho.css';

/** 'venda' = porta ainda em cima, mostrando o último resultado; 'fechada' = placar; 'abrindo' = porta subindo. */
export type EtapaPorta = 'venda' | 'fechada' | 'abrindo';

const SUBIDA_MS = 900;

export function etapaDaPorta(s: AuctionState, now: number): EtapaPorta {
  const falta = s.lotStartsAt - now;
  if (chorinhoPausa(s.config) - falta < s.config.gapMs) return 'venda';
  return falta > SUBIDA_MS ? 'fechada' : 'abrindo';
}

const ODDS = CHORINHO_ODDS.map(([t, p]) => `${TIER_NAME[t]} ${Math.round(p * 100)}%`).join(', ');

const resumo = (n: number) => (n === 0 ? 'Completou o time, sem Tiriça' : n === 1 ? 'Ficou com 1 vaga vazia' : `Ficou com ${n} vagas vazias`);

export function ChorinhoDoor({ state, meId, etapa }: { state: AuctionState; meId: string | null; etapa: EtapaPorta }) {
  const linhas = state.players
    .map((p) => ({ p, tiricas: p.time.filter((o) => o.tirica) }))
    .sort((a, b) => Number(b.p.id === meId) - Number(a.p.id === meId) || b.tiricas.length - a.tiricas.length);
  const maisCartas = Math.max(0, ...linhas.map((l) => l.tiricas.length));

  // A porta bate e as cartas viram em sequência (mesmos atrasos do CSS).
  const fechada = etapa === 'fechada';
  useEffect(() => {
    if (!fechada) return;
    play('porta', 0.55);
    for (let i = 0; i < maisCartas; i++) play('carta', 0.9 + i * 0.4);
  }, [fechada, maisCartas]);

  // No body: a porta cobre também o topo da página, que fica fora da camada do conteúdo.
  return createPortal(
    <section className="porta" data-etapa={etapa} data-cheia={state.players.length > 4 || undefined} aria-labelledby="porta-titulo">
      <div className="porta__dentro">
        <header className="porta__aviso" role="status">
          <h2 id="porta-titulo">Leilão fechado</h2>
          <p>Quem não completou o time recebeu um Tiriça de graça em cada vaga vazia.</p>
          <p className="porta__regra">
            No Chorinho todos dão lance, um lutador de cada classe por rodada ({ODDS}). Quem ganha escolhe quem sai do time.
          </p>
        </header>
        <ul className="porta__placar">
          {linhas.map(({ p, tiricas }) => (
            <li key={p.id} className="porta__linha" data-me={p.id === meId || undefined}>
              <div className="porta__quem">
                <Avatar id={p.id} nome={p.nome} />
                <strong>{p.id === meId ? `${p.nome} (você)` : p.nome}</strong>
                <span>{resumo(tiricas.length)}</span>
              </div>
              {tiricas.length > 0 && (
                <ul className="porta__cartas">
                  {tiricas.map((o, i) => (
                    <li key={o.slot} className="porta__carta" style={{ '--i': i } as CSSProperties}>
                      <div className="porta__vira">
                        <div className="porta__frente">
                          <Portrait char={o.char} size="sm" />
                          <b className="num">{o.char.ovr}</b>
                          <span className="porta__nome">{o.char.nome}</span>
                          <small>{CLASSES[o.char.classe].nome}</small>
                        </div>
                        <div className="porta__verso" aria-hidden="true">
                          T
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>,
    document.body,
  );
}
