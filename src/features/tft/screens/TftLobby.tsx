// Tela Inicial Hextech do T-Fight TFT 3D:
// Perfil (Nome + Avatar), Criar Sala Online, Entrar por Código/Link e Pré-Configuração Offline contra Bots.

import { useEffect, useState, type FormEvent } from 'react';
import florestaUrl from '../../../assets/tft-arenas/floresta.jpg';
import { criarSala, encerrarSala, statusSala } from '../../room/client/api';
import { navigate } from '../../../app/route';
import { forgetRoom, lastRoom, saveCred, savePerfil } from '../../room/client/storage';
import { normalizeCode, type Credenciais, type Fase } from '../../../shared/protocol';
import { perfilError, ProfileFields, usePerfil } from '../../room/ui/Profile';
import { setMuted, useMuted } from '../../../ui/sound';
import '../styles/tft.css';

export interface TftMatchConfig {
  playerName: string;
  botCount: number;
  lotMs: number;
  startHp: number;
  prepSec: number;
  skipAuction: boolean;
}

export const DEFAULT_TFT_MATCH_CONFIG: TftMatchConfig = {
  playerName: 'Você',
  botCount: 5,
  lotMs: 8000,
  startHp: 100,
  prepSec: 50,
  skipAuction: false,
};

const FASE_NOME: Record<Fase, string> = {
  espera: 'na sala de espera',
  formacao: 'na preparação',
  leilao: 'no leilão',
  cartas: 'nas cartas',
  campeonato: 'em combate',
  tft: 'na Arena TFT 3D',
  fim: 'encerrada',
};

interface Props {
  ficar?: boolean;
  codigoInvalido?: string;
  onStartOffline: (cfg: TftMatchConfig) => void;
}

export function TftHomeScreen({ ficar = false, codigoInvalido, onStartOffline }: Props) {
  const muted = useMuted();
  const [perfil, setPerfil] = usePerfil();
  const [erroNome, setErroNome] = useState('');
  const [codigo, setCodigo] = useState(codigoInvalido ?? '');
  const [erroCodigo, setErroCodigo] = useState(codigoInvalido ? 'Esse link não tem um código de sala válido.' : '');
  const [erro, setErro] = useState('');
  const [criando, setCriando] = useState(false);
  const [atual, setAtual] = useState<{ code: string; fase: Fase; isHost: boolean; cred: Credenciais } | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [fechando, setFechando] = useState(false);

  // Painel de pré-configuração Offline contra Bots (sempre 6 jogadores: você + 5 bots)
  const [showOffline, setShowOffline] = useState(false);
  const [startHp, setStartHp] = useState<60 | 100>(100);
  const [lotSec, setLotSec] = useState<5 | 8 | 10>(8);
  const [skipAuction, setSkipAuction] = useState(false);

  // Reconecta automaticamente se o jogador já tem uma sala ativa (exceto quando clicou em "Início")
  useEffect(() => {
    const last = lastRoom();
    if (!last) return;
    let cancelled = false;
    statusSala(last.code).then((s) => {
      if (cancelled) return;
      if ('erro' in s || !s.existe || s.fase === 'fim') {
        if (!('erro' in s)) forgetRoom(last.code);
        return;
      }
      if (ficar) {
        setAtual({
          code: last.code,
          fase: s.fase,
          isHost: Boolean(s.hostId && last.cred.playerId === s.hostId),
          cred: last.cred,
        });
      } else navigate(`/s/${last.code}`, { replace: true });
    });
    return () => {
      cancelled = true;
    };
  }, [ficar]);

  async function handleCreateRoom(e: FormEvent) {
    e.preventDefault();
    const err = perfilError(perfil);
    if (err) {
      setErroNome(err);
      document.getElementById('nome')?.focus();
      return;
    }
    setCriando(true);
    setErro('');
    const clean = { ...perfil, nome: perfil.nome.trim() };
    savePerfil(clean);
    const r = await criarSala(clean);
    setCriando(false);
    if ('erro' in r) return setErro(r.erro);
    saveCred(r.code, r.cred);
    navigate(`/s/${r.code}`);
  }

  function handleJoinRoom(e: FormEvent) {
    e.preventDefault();
    const code = normalizeCode(codigo);
    if (!code) {
      setErroCodigo('Digite o código de 6 caracteres (ex.: K7M2QX) ou cole o link do convite.');
      document.getElementById('codigo')?.focus();
      return;
    }
    if (perfil.nome.trim()) savePerfil({ ...perfil, nome: perfil.nome.trim() });
    navigate(`/s/${code}`);
  }

  function handleStartOffline() {
    const cleanName = perfil.nome.trim() || 'Você';
    if (perfil.nome.trim()) savePerfil({ ...perfil, nome: cleanName });
    onStartOffline({
      playerName: cleanName,
      botCount: 5,
      lotMs: lotSec * 1000,
      startHp,
      prepSec: 50,
      skipAuction,
    });
  }

  async function handleConfirmCloseRoom() {
    if (!atual || fechando) return;
    setFechando(true);
    setErro('');
    const r = await encerrarSala(atual.code, atual.cred);
    setFechando(false);
    setConfirmClose(false);
    if ('erro' in r && !r.erro.startsWith('Sala não encontrada')) {
      setErro(r.erro);
      return;
    }
    forgetRoom(atual.code);
    setAtual(null);
  }

  return (
    <div className="tft-lobby-page" style={{ '--lobby-bg': `url(${florestaUrl})` } as React.CSSProperties}>
      <div className="tft-lobby-backdrop" aria-hidden="true" />

      <header className="tft-lobby-topbar">
        <div className="tft-brand">
          <span className="tft-brand__logo">T-FIGHT</span>
          <span className="tft-brand__tag">TFT 3D</span>
          <span className="tft-pill">Auto-Battler Online</span>
        </div>

        <div className="tft-controls">
          <button type="button" className="tft-chip-btn" onClick={() => navigate('/skins')}>
            🎨 Skins
          </button>
          <button type="button" className="tft-chip-btn" onClick={() => navigate('/sugerir')}>
            ✨ Sugerir personagem
          </button>
          <button
            type="button"
            className="tft-chip-btn"
            onClick={() => setMuted(!muted)}
            aria-label={muted ? 'Ativar som' : 'Silenciar som'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      <main className="tft-lobby-main">
        {atual && (
          <div className="tft-resume-bar" role="status">
            <span>
              ⚡ Sua partida na sala <strong>{atual.code}</strong> está {FASE_NOME[atual.fase]}.
            </span>
            <div className="tft-resume-bar__actions">
              {atual.isHost && (
                <button
                  type="button"
                  className="tft-hex-btn tft-hex-btn--danger"
                  onClick={() => setConfirmClose(true)}
                >
                  ✕ Fechar sala
                </button>
              )}
              <button type="button" className="tft-hex-btn tft-hex-btn--primary" onClick={() => navigate(`/s/${atual.code}`)}>
                Voltar para a sala →
              </button>
            </div>
          </div>
        )}

        {confirmClose && atual && (
          <div className="tft-confirm-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-close-title" onClick={() => !fechando && setConfirmClose(false)}>
            <div className="tft-confirm-modal" onClick={(e) => e.stopPropagation()}>
              <h3 id="confirm-close-title">Fechar sala {atual.code}?</h3>
              <p>A partida será encerrada imediatamente para todos os jogadores na sala e não será possível voltar.</p>
              <div className="tft-confirm-modal__actions">
                <button type="button" className="tft-hex-btn tft-hex-btn--secondary" onClick={() => setConfirmClose(false)} disabled={fechando}>
                  Cancelar
                </button>
                <button type="button" className="tft-hex-btn tft-hex-btn--danger" onClick={() => void handleConfirmCloseRoom()} disabled={fechando}>
                  {fechando ? 'Fechando…' : 'Sim, fechar sala'}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="tft-lobby-hero">
          <h1>Monte seu elenco. Domine a Arena 3D.</h1>
          <p>Leilão inicial de memes, loja compartilhada, evoluções ★★★ e combates em tempo real de 4 a 12 jogadores.</p>
        </div>

        <div className="tft-lobby-grid">
          {/* Card Esquerdo: Perfil + Criar Sala Online + Jogar Offline */}
          <section className="tft-lobby-card" aria-labelledby="tft-home-play">
            <div className="tft-lobby-card__head">
              <span className="tft-lobby-badge">SEU PERFIL & SALA</span>
              <h2 id="tft-home-play">Criar partida</h2>
            </div>

            <form className="tft-lobby-form" noValidate onSubmit={handleCreateRoom}>
              <ProfileFields perfil={perfil} onChange={setPerfil} erro={erroNome} onClearErro={() => setErroNome('')} />

              <div className="tft-lobby-actions">
                <button type="submit" className="tft-hex-btn tft-hex-btn--primary tft-hex-btn--lg" disabled={criando}>
                  {criando ? '⏳ Criando sala…' : '🌐 Criar Sala Online'}
                </button>
                <button
                  type="button"
                  className="tft-hex-btn tft-hex-btn--secondary"
                  onClick={() => setShowOffline((v) => !v)}
                  aria-expanded={showOffline}
                >
                  {showOffline ? '▲ Fechar opções offline' : '🤖 Jogar Offline contra Bots'}
                </button>
              </div>

              {erro && (
                <p className="tft-lobby-error" role="alert">
                  {erro}
                </p>
              )}
            </form>

            {showOffline && (
              <div className="tft-offline-drawer">
                <div className="tft-offline-drawer__title">
                  <span>Pré-configuração Offline</span>
                  <span className="tft-readonly-tag">6 jogadores (você + 5 bots)</span>
                </div>

                <div className="tft-cfg-row">
                  <label>Vida inicial</label>
                  <div className="tft-seg-group">
                    <button type="button" className="tft-seg-btn" data-active={startHp === 60 || undefined} onClick={() => setStartHp(60)}>
                      60 HP (Rápida)
                    </button>
                    <button type="button" className="tft-seg-btn" data-active={startHp === 100 || undefined} onClick={() => setStartHp(100)}>
                      100 HP (Padrão)
                    </button>
                  </div>
                </div>

                <div className="tft-cfg-row">
                  <label>Tempo por lote</label>
                  <div className="tft-seg-group">
                    {([5, 8, 10] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="tft-seg-btn"
                        data-active={lotSec === s || undefined}
                        disabled={skipAuction}
                        onClick={() => setLotSec(s)}
                      >
                        {s}s
                      </button>
                    ))}
                  </div>
                </div>

                <label className="tft-check-row">
                  <input type="checkbox" checked={skipAuction} onChange={(e) => setSkipAuction(e.target.checked)} />
                  <span>Pular Leilão Inicial (sorteia 3 cartas iniciais e vai direto para a Arena 3D)</span>
                </label>

                <button type="button" className="tft-hex-btn tft-hex-btn--gold tft-hex-btn--lg" onClick={handleStartOffline}>
                  ⚔️ Começar Partida Offline
                </button>
              </div>
            )}
          </section>

          {/* Card Direito: Entrar com Código / Link */}
          <aside className="tft-lobby-card tft-lobby-card--side" aria-labelledby="tft-home-join">
            <div className="tft-lobby-card__head">
              <span className="tft-lobby-badge tft-lobby-badge--gold">CONVITE</span>
              <h2 id="tft-home-join">Entrar em uma sala</h2>
            </div>

            <form className="tft-join-form" noValidate onSubmit={handleJoinRoom}>
              <label className="tft-field-label" htmlFor="codigo">
                Código ou link da sala
              </label>
              <div className="tft-join-row">
                <input
                  id="codigo"
                  name="codigo"
                  className="tft-code-input"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="K7M2QX"
                  value={codigo}
                  onChange={(e) => {
                    setCodigo(e.target.value);
                    if (erroCodigo) setErroCodigo('');
                  }}
                />
                <button type="submit" className="tft-hex-btn tft-hex-btn--gold">
                  Entrar
                </button>
              </div>
              {erroCodigo && (
                <p className="tft-lobby-error" role="alert">
                  {erroCodigo}
                </p>
              )}
            </form>

            <ul className="tft-lobby-perks">
              <li>
                <strong>4 a 12 jogadores</strong> — Bots completam a mesa se faltar gente; com número ímpar entra o <strong>👻 Fantasma</strong> (ninguém fica de folga!).
              </li>
              <li>
                <strong>Regras do Host</strong> — Na sala de espera, só o host configura tempo de preparo, leilão e HP inicial.
              </li>
              <li>
                <strong>Reconexão & Espectador</strong> — Fechou a aba? Volte pelo mesmo link. Chegou depois? Assista ao vivo.
              </li>
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}
