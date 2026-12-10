// Tela das cartas de poder: pegar uma das 5 viradas em segredo, esperar os outros e as rodadas em que
// cada um joga a sua, com a animação e o som na tela de todo mundo.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { AuctionState, Owned } from '../engine/auction';
import {
  CARTAS,
  CARTAS_NA_MAO,
  CARTAS_TEMPOS,
  cartasAcabaram,
  cartasView,
  createCartas,
  escolherCarta,
  guardarCarta,
  jogarCarta,
  passarVez,
  segurarCarta,
  tickCartas,
  type CartasResult,
  type CartasState,
  type CartaId,
  type CartasView,
  type Jogada,
  type Opcao,
} from '../engine/cartas';
import { CLASSES, TIER_NAME, tierOf } from '../engine/classes';
import type { Character } from '../engine/characters';
import { formationName } from '../engine/formations';
import { ME } from '../game';
import { Avatar } from './avatar';
import { CartaFace, cenaDe, Palco, RITMO } from './cartas/arte';
import { SONS } from './cartas/sons';
import { FormationMap, mapSlots, Portrait } from './field';
import { useMe } from './me';
import { play, playNotas } from './sound';
import '../styles/cartas.css';

/** Cada ação devolve a mensagem de erro (ou null): no treino o motor roda aqui; no online, na sala. */
export interface CartasActions {
  escolher: (indice: number) => Promise<string | null>;
  guardar: () => Promise<string | null>;
  jogar: (jogada: Opcao) => Promise<string | null>;
  segurar: () => Promise<string | null>;
  passar: () => Promise<string | null>;
}

/** Treino contra bots: a etapa roda no navegador. */
export function CartasScreen({ auction, onDone }: { auction: AuctionState; onDone: (players: AuctionState['players']) => void }) {
  const [state, setState] = useState<CartasState>(() => createCartas(auction, Date.now(), CARTAS_TEMPOS));
  const [now, setNow] = useState(() => Date.now());
  const ref = useRef(state);

  function commit(next: CartasState) {
    ref.current = next;
    setState(next);
  }

  useEffect(() => {
    const bots = ref.current.players.filter((p) => p.bot).map((p) => p.id);
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      const next = tickCartas(ref.current, t, bots);
      if (next !== ref.current) commit(next);
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  const apply = (r: CartasResult) => {
    if (!r.ok) return Promise.resolve(r.erro);
    commit(r.state);
    return Promise.resolve(null);
  };
  const actions: CartasActions = {
    escolher: (i) => apply(escolherCarta(ref.current, ME, i)),
    guardar: () => apply(guardarCarta(ref.current, ME, Date.now())),
    jogar: (op) => apply(jogarCarta(ref.current, ME, op, Date.now())),
    segurar: () => apply(segurarCarta(ref.current, ME, Date.now())),
    passar: () => apply(passarVez(ref.current, ME, Date.now())),
  };

  const fim = cartasAcabaram(state, now) ? (
    <button type="button" className="btn" onClick={() => onDone(ref.current.players)}>
      Ir para o campeonato
    </button>
  ) : null;

  return <CartasBoard view={cartasView(state, ME)} now={now} actions={actions} footer={fim} />;
}

interface BoardProps {
  view: CartasView;
  now: number;
  actions: CartasActions;
  /** No online, o "adiantar" do host. */
  note?: ReactNode;
  /** No treino, o botão de ir ao campeonato quando acaba. */
  footer?: ReactNode;
}

export function CartasBoard({ view, now, actions, note, footer }: BoardProps) {
  const meId = useMe();
  const [erro, setErro] = useState('');
  const nomeDe = (id: string) => view.players.find((p) => p.id === id)?.nome ?? '?';
  const run = async (acao: () => Promise<string | null>) => setErro((await acao()) ?? '');
  const eu = view.eu;
  const ultima = view.jogadas.at(-1);
  // Depois de "segurou a carta" o aviso fica um instante; carta jogada fica até passarem a vez.
  const pausa = !!ultima && !ultima.carta && now < view.abreEm;
  const efeitoAcabou = view.mostrando && now >= view.abreEm;
  const daVez = view.etapa === 'rodadas' ? view.ordem[view.vez] : null;
  const minhaVez = !!eu && daVez === meId && !view.mostrando && now >= view.abreEm;
  const segundos = Math.max(0, Math.ceil((view.prazo - now) / 1000));

  // O som de cada jogada toca uma vez (quem entra no meio não ouve as antigas).
  const ouvidas = useRef(view.jogadas.length);
  useEffect(() => {
    if (view.jogadas.length <= ouvidas.current) return;
    ouvidas.current = view.jogadas.length;
    const j = view.jogadas.at(-1)!;
    if (j.carta) playNotas(SONS[j.defesa ?? j.carta], RITMO);
    else play('carta');
  }, [view.jogadas]);

  useEffect(() => {
    if (minhaVez) play('apito');
  }, [minhaVez]);

  // Quem rolou até o fim da página não deve cair no meio do campeonato.
  useEffect(() => () => window.scrollTo(0, 0), []);

  const titulo = (
    <header className="cartas__topo">
      <h1 className="display">Cartas de poder</h1>
      {view.etapa === 'escolha' ? (
        <span className="cartas__relogio num">Começa em até {segundos} s</span>
      ) : daVez && !pausa ? (
        <span className="cartas__relogio num">
          Vez {view.vez + 1} de {view.ordem.length}
          {!view.mostrando && ` · ${segundos} s`}
        </span>
      ) : null}
    </header>
  );

  if (view.etapa === 'escolha') {
    const pronto = !!meId && view.prontos.includes(meId);
    return (
      <div className="cartas">
        {titulo}
        <div className="cartas__centro">
          {eu && !eu.carta ? (
            <>
              <h2 className="cartas__titulo">Escolha uma carta</h2>
              <p>Ninguém mais vê a sua. Cada jogador recebe as próprias {CARTAS_NA_MAO}.</p>
              <div className="mao">
                {Array.from({ length: CARTAS_NA_MAO }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    className="mao__carta"
                    style={{ '--giro': `${(i - 2) * 3}deg`, '--queda': `${Math.abs(i - 2) * 12}px` } as CSSProperties}
                    aria-label={`Carta ${i + 1} de ${CARTAS_NA_MAO}, virada para baixo`}
                    onClick={() => {
                      play('carta-rara');
                      void run(() => actions.escolher(i));
                    }}
                  >
                    <span className="mao__verso">?</span>
                  </button>
                ))}
              </div>
            </>
          ) : eu?.carta && !pronto ? (
            <>
              <span className="cartas__segredo">SÓ VOCÊ ESTÁ VENDO</span>
              <div className="pcarta--vira keep-motion">
                <CartaFace carta={eu.carta} />
              </div>
              <button type="button" className="btn" onClick={() => run(actions.guardar)}>
                Guardar na manga
              </button>
            </>
          ) : (
            <>
              <h2 className="cartas__titulo">
                {view.prontos.length} de {view.players.length} já viram a carta
              </h2>
              <p>As rodadas começam quando todos estiverem prontos.</p>
              <ul className="prontos">
                {view.players.map((p) => (
                  <li key={p.id} data-pronto={view.prontos.includes(p.id) || undefined}>
                    <Avatar id={p.id} nome={p.nome} />
                    <strong>{p.id === meId ? 'Você' : p.nome}</strong>
                    <small>{view.prontos.includes(p.id) ? 'PRONTO' : 'VENDO...'}</small>
                  </li>
                ))}
              </ul>
              {eu?.carta && <CartaFace carta={eu.carta} size="sm" />}
            </>
          )}
          {erro && <p className="field__help field__help--error">{erro}</p>}
          {note}
        </div>
      </div>
    );
  }

  const tipoAtivo = ultima && (view.mostrando || pausa) ? CARTAS[ultima.defesa ?? ultima.carta ?? 'peter'].tipo : undefined;

  return (
    <div className="cartas">
      {titulo}
      <div className="rodadas">
        <aside className="rodadas__lado" aria-label="Sua carta e ordem das jogadas">
          {eu?.carta && !eu.gasta && (
            <section className="panel panel--compact rodadas__card-panel">
              <h2 className="panel__title">Sua carta</h2>
              <CartaFace carta={eu.carta} size="sm" />
            </section>
          )}
          <section className="panel panel--compact rodadas__ordem-panel">
            <h2 className="panel__title">Ordem</h2>
            <ol className="ordem">
              {view.ordem.map((id, i) => {
                const estado = daVez === id && !pausa ? 'agora' : i < view.vez || view.etapa === 'fim' ? 'jogou' : 'espera';
                return (
                  <li key={id} data-estado={estado} aria-current={estado === 'agora' ? 'step' : undefined}>
                    <span className="with-avatar">
                      <Avatar id={id} nome={nomeDe(id)} />
                      <span className="ordem__nome">{id === meId ? 'Você' : nomeDe(id)}</span>
                    </span>
                    <small>{estado === 'agora' ? 'AGORA' : estado === 'jogou' ? 'JOGOU' : 'ESPERA'}</small>
                  </li>
                );
              })}
            </ol>
            <p className="panel__note">Mais forte joga primeiro; mais fraco tem a última palavra.</p>
          </section>
        </aside>

        <section
          className={view.mostrando || pausa ? 'cartas__centro cartas__centro--jogada cartas__mesa' : 'cartas__centro cartas__mesa'}
          data-tipo={tipoAtivo}
          aria-live="polite"
        >
          {ultima && (view.mostrando || pausa) ? (
            <>
              <Resultado key={view.jogadas.length} jogada={ultima} nomeDe={nomeDe} acabou={!view.mostrando || efeitoAcabou} />
              {efeitoAcabou &&
                (daVez === meId ? (
                  <div className="passar">
                    <button type="button" className="btn" onClick={() => run(actions.passar)}>
                      Passar a vez
                    </button>
                    <p className="field__help">Passa sozinha em {segundos} s.</p>
                  </div>
                ) : (
                  <p className="cartas__espera">Esperando {nomeDe(daVez!)} passar a vez…</p>
                ))}
            </>
          ) : view.etapa === 'fim' ? (
            <>
              <h2 className="cartas__titulo">Cartas jogadas. Estes são os times.</h2>
              <ul className="teams-grid">
                {view.players.map((p) => (
                  <li key={p.id} className="room-list__item">
                    <div className="room-list__head">
                      <Avatar id={p.id} nome={p.nome} />
                      <span className="room-list__name">{p.id === meId ? `${p.nome} (você)` : p.nome}</span>
                      <span className="muted">{formationName(p.formacao)}</span>
                    </div>
                    <FormationMap slots={mapSlots(p.formacao, p.time, p.time.length)} size="mini" label={`Time de ${p.nome}`} />
                  </li>
                ))}
              </ul>
              {footer}
            </>
          ) : minhaVez && eu.carta ? (
            <MinhaVez key={view.vez} view={view} meId={meId!} segundos={segundos} jogar={(op) => run(() => actions.jogar(op))} segurar={() => run(actions.segurar)} />
          ) : daVez ? (
            <>
              <h2 className="cartas__titulo">Vez de {nomeDe(daVez)}</h2>
              <p>{daVez === meId ? 'Preparando a sua jogada…' : 'Escolhendo o que fazer com a carta…'}</p>
              {ultima && <p className="muted">{frase(ultima, nomeDe)}</p>}
            </>
          ) : null}
          {erro && <p className="field__help field__help--error">{erro}</p>}
        </section>

        <aside className="rodadas__historico" aria-label="Histórico das jogadas">
          <HistoricoJogadas jogadas={view.jogadas} nomeDe={nomeDe} meId={meId} />
        </aside>
      </div>
    </div>
  );
}

function frase(j: Jogada, nomeDe: (id: string) => string): string {
  const autor = nomeDe(j.autor);
  if (!j.carta) return `${autor} segurou a carta.`;
  const carta = CARTAS[j.carta].nome;
  if (!j.alvo) return `${autor} jogou ${carta}.`;
  return `${autor} jogou ${carta} em ${nomeDe(j.alvo)}.`;
}

function CartaJogada({ carta, nome }: { carta: CartaId; nome: string }) {
  return (
    <figure className="jogada__carta">
      <figcaption>Carta de {nome}</figcaption>
      <CartaFace carta={carta} />
    </figure>
  );
}

/** A jogada que acabou de acontecer: a animação e, quando ela termina, a carta ao lado e quem mudou. */
function Resultado({ jogada, nomeDe, acabou }: { jogada: Jogada; nomeDe: (id: string) => string; acabou: boolean }) {
  const cena = cenaDe(jogada, nomeDe);
  // Quem estava rolado para baixo, escolhendo, volta para ver o efeito.
  // Com chaves: em navegadores novos scrollTo devolve uma Promise, que o React tentaria chamar na limpeza.
  useEffect(() => {
    void window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  return (
    <>
      <h2 className="cartas__titulo">{frase(jogada, nomeDe)}</h2>
      {jogada.defesa && (
        <p>
          {nomeDe(jogada.alvo!)} tinha <strong>{CARTAS[jogada.defesa].nome}</strong> na manga.
          {jogada.defesa === 'habeas' ? ' O ataque não pegou.' : jogada.mudancas.length ? ' O ataque voltou!' : ' O ataque foi devolvido, mas não achou em quem pegar.'}
        </p>
      )}
      {cena && (
        <div className="jogada">
          <Palco cena={cena} />
          <div className="jogada__cartas depois-do-efeito keep-motion" data-visivel={acabou || undefined}>
            <CartaJogada carta={jogada.carta!} nome={nomeDe(jogada.autor)} />
            {jogada.defesa && <CartaJogada carta={jogada.defesa} nome={nomeDe(jogada.alvo!)} />}
          </div>
        </div>
      )}
      {jogada.mudancas.length > 0 && (
        <ul className="mudancas depois-do-efeito keep-motion" data-visivel={acabou || undefined}>
          {jogada.mudancas.map((m) => {
            const diff = m.entrou.ovr - m.saiu.ovr;
            return (
              <li key={`${m.dono}:${m.slot}`} className="mudanca">
                <strong className="mudanca__dono">{nomeDe(m.dono)}</strong>
                <span className="mudanca__troca">
                  <span className="mudanca__saiu">
                    {m.saiu.nome} <small className="num">({m.saiu.ovr})</small>
                  </span>
                  <span className="mudanca__seta" aria-hidden="true">→</span>
                  <span className="mudanca__entrou">
                    {m.entrou.nome} <small className="num">({m.entrou.ovr})</small>
                  </span>
                </span>
                {diff !== 0 && (
                  <span className="mudanca__diff num" data-dir={diff > 0 ? 'up' : 'down'}>
                    {diff > 0 ? `+${diff}` : diff}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Histórico compacto na coluna direita com tudo que já foi jogado nesta etapa. */
function HistoricoJogadas({ jogadas, nomeDe, meId }: { jogadas: Jogada[]; nomeDe: (id: string) => string; meId: string | null }) {
  const nome = (id: string) => (id === meId ? 'Você' : nomeDe(id));
  const recentes = [...jogadas].reverse();
  return (
    <section className="panel panel--compact cartas-hist">
      <h2 className="panel__title">Histórico</h2>
      {recentes.length === 0 ? (
        <p className="panel__note">Nenhuma jogada ainda.</p>
      ) : (
        <ol className="cartas-hist__list">
          {recentes.map((j, i) => {
            const c = j.carta ? CARTAS[j.carta] : null;
            return (
              <li key={jogadas.length - i} className="cartas-hist__item" data-latest={i === 0 || undefined}>
                <div className="cartas-hist__top">
                  <strong className="cartas-hist__who">{nome(j.autor)}</strong>
                  {c ? (
                    <span className="cartas-hist__tag" data-tipo={c.tipo}>
                      {c.nome}
                    </span>
                  ) : (
                    <span className="cartas-hist__tag cartas-hist__tag--hold">Segurou</span>
                  )}
                </div>
                {j.alvo && (
                  <p className="cartas-hist__sub">
                    Alvo: <strong>{nome(j.alvo)}</strong>
                    {j.defesa && (
                      <span className="cartas-hist__def" data-tipo="defesa">
                        {CARTAS[j.defesa].nome}
                      </span>
                    )}
                  </p>
                )}
                {j.mudancas.length > 0 && (
                  <ul className="cartas-hist__swaps">
                    {j.mudancas.map((m) => {
                      const diff = m.entrou.ovr - m.saiu.ovr;
                      return (
                        <li key={`${m.dono}:${m.slot}`}>
                          <span className="cartas-hist__swap-text" title={`${nome(m.dono)}: ${m.saiu.nome} (${m.saiu.ovr}) → ${m.entrou.nome} (${m.entrou.ovr})`}>
                            {m.saiu.nome} → <b>{m.entrou.nome}</b>
                          </span>
                          {diff !== 0 && (
                            <span className="mudanca__diff num" data-dir={diff > 0 ? 'up' : 'down'}>
                              {diff > 0 ? `+${diff}` : diff}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function Ficha({ char, ativa, onClick, dono }: { char: Character; ativa: boolean; onClick: () => void; dono?: string }) {
  return (
    <button type="button" className="opcao-carta" aria-pressed={ativa} onClick={onClick}>
      <Portrait char={char} size="sm" />
      <strong>{char.nome}</strong>
      <small>
        {CLASSES[char.classe].nome} · {TIER_NAME[tierOf(char.ovr)]} {char.ovr}
      </small>
      {dono && <small>{dono}</small>}
    </button>
  );
}

const semRepetir = <T,>(xs: T[]) => [...new Set(xs)];

/** Escolher o alvo (se a carta ataca), quem entra (Olheiro, Segunda chance) e quem do seu time participa. */
function MinhaVez({ view, meId, segundos, jogar, segurar }: { view: CartasView; meId: string; segundos: number; jogar: (op: Opcao) => void; segurar: () => void }) {
  const eu = view.eu!;
  const carta = CARTAS[eu.carta!];
  const [alvo, setAlvo] = useState<string>();
  const [slot, setSlot] = useState<number>();
  const [oferta, setOferta] = useState<string>();
  const [meu, setMeu] = useState<number>();
  const ops = eu.opcoes;
  const timeDe = (id: string) => view.players.find((p) => p.id === id)!.time;
  const doSlot = (time: Owned[], s: number) => time.find((o) => o.slot === s)!.char;
  const nomeDe = (id: string) => view.players.find((p) => p.id === id)!.nome;

  const alvos = semRepetir(ops.flatMap((o) => (o.alvo ? [o.alvo] : [])));
  const ofertas = semRepetir(ops.flatMap((o) => (o.oferta ? [o.oferta] : [])));
  const doAlvo = ops.filter((o) => o.alvo === alvo);
  // Só os seus lutadores que combinam com o que já foi escolhido.
  const restantes = ops.filter((o) => o.alvo === alvo && o.slot === slot && o.oferta === oferta);
  const meus = semRepetir(restantes.flatMap((o) => (o.meu === undefined ? [] : [o.meu])));
  const escolhida = restantes.find((o) => o.meu === (meus.length ? meu : undefined));
  const precisaDeMeu = ops.some((o) => o.meu !== undefined);
  const mostrarMeus = precisaDeMeu && meus.length > 0 && (!alvos.length || slot !== undefined) && (!ofertas.length || !!oferta);

  const semJogada =
    carta.tipo === 'defesa'
      ? 'Carta de defesa fica na manga: ela dispara sozinha se alguém atacar você. Passe a vez sem entregar o jogo.'
      : 'Não há jogada possível para esta carta agora.';

  return (
    <>
      <h2 className="cartas__titulo">Sua vez!</h2>
      <p>
        <strong>{carta.nome}.</strong> {carta.efeito}
      </p>
      <div className="escolhas">
        {!ops.length && <p>{semJogada}</p>}

        {alvos.length > 0 && (
          <>
            <h3>Quem leva?</h3>
            <div className="opcoes-carta">
              {alvos.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="opcao-carta"
                  aria-pressed={alvo === id}
                  onClick={() => {
                    setAlvo(id);
                    setSlot(undefined);
                    setMeu(undefined);
                  }}
                >
                  <Avatar id={id} nome={nomeDe(id)} />
                  <strong>{nomeDe(id)}</strong>
                </button>
              ))}
            </div>
            {view.atacados.length > 0 && <p className="field__help">Quem já foi atacado não aparece.</p>}
          </>
        )}

        {alvo && (
          <>
            <h3>Qual lutador de {nomeDe(alvo)}?</h3>
            <div className="opcoes-carta">
              {semRepetir(doAlvo.map((o) => o.slot!)).map((s) => (
                <Ficha
                  key={s}
                  char={doSlot(timeDe(alvo), s)}
                  ativa={slot === s}
                  onClick={() => {
                    setSlot(s);
                    setMeu(undefined);
                  }}
                />
              ))}
            </div>
          </>
        )}

        {ofertas.length > 0 && (
          <>
            <h3>Quem entra?</h3>
            <div className="opcoes-carta">
              {ofertas.map((id) => (
                <Ficha
                  key={id}
                  char={eu.ofertas.find((x) => x.id === id)!}
                  ativa={oferta === id}
                  onClick={() => {
                    setOferta(id);
                    setMeu(undefined);
                  }}
                />
              ))}
            </div>
          </>
        )}

        {mostrarMeus && (
          <>
            <h3>{ofertas.length || carta.id === 'marmita' ? 'Quem sai do seu time?' : 'Qual lutador seu?'}</h3>
            <div className="opcoes-carta">
              {meus.map((s) => (
                <Ficha key={s} char={doSlot(timeDe(meId), s)} ativa={meu === s} onClick={() => setMeu(s)} />
              ))}
            </div>
          </>
        )}
      </div>

      <div className="cartas__botoes">
        {ops.length > 0 && (
          <button type="button" className="btn" disabled={!escolhida} onClick={() => escolhida && jogar(escolhida)}>
            Jogar {carta.nome}
          </button>
        )}
        <button type="button" className="btn btn--secondary" onClick={segurar}>
          Segurar a carta
        </button>
      </div>
      <p className="field__help">Em {segundos} s a vez passa e a carta fica na manga.</p>
    </>
  );
}
