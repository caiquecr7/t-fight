// Tela de Mini-Tutorial Sincronizado (Slide para a Esquerda para toda a Sala!)
// Ilustrada com os dados 3D reais de bolinhas (CubeDie3D) e controles WASD + Mouse + 1-6!

import { Avatar } from '../../../ui/avatar';
import type { TftLiarsPlayer } from '../economy/liarsDraft';
import { CubeDie3D } from './CubeDie3D';

interface Props {
  openedByName: string;
  players: ReadonlyArray<TftLiarsPlayer>;
  readyIds: ReadonlyArray<string>;
  myId: string;
  isHost: boolean;
  onMarkReady: () => void;
  onForceContinue?: () => void;
}

export function LiarsTutorialSlide({
  openedByName,
  players,
  readyIds,
  myId,
  isHost,
  onMarkReady,
  onForceContinue,
}: Props) {
  const readySet = new Set(readyIds);
  const amIReady = readySet.has(myId);
  const isPlayer = players.some((p) => p.id === myId && !p.bot);
  const humans = players.filter((p) => !p.bot);
  const readyHumansCount = humans.filter((h) => readySet.has(h.id)).length;

  return (
    <div className="tft-ld-tut-screen">
      <div className="tft-ld-tut-card">
        <header className="tft-ld-tut-head">
          <div>
            <span className="tft-ld-tut-pill">⏸ TEMPO PAUSADO · TUTORIAL RÁPIDO</span>
            <h2>🎰 Como funciona a Máquina T-Systems &amp; Liar&apos;s Judeu Bar?</h2>
            <p>
              <strong>{openedByName || 'Um jogador'}</strong> abriu o guia rápido! Quando todos clicarem em{' '}
              <strong>✅ Entendi</strong>, a partida retoma exatamente de onde parou.
            </p>
          </div>
        </header>

        <div className="tft-ld-tut-grid">
          <div className="tft-ld-tut-step">
            <div className="tft-ld-tut-step__num">PASSO 1 · SEUS 5 DADOS 3D</div>
            <div className="tft-ld-tut-visual">
              <CubeDie3D face={3} size="sm" />
              <CubeDie3D face={5} size="sm" />
              <CubeDie3D face={1} size="sm" />
              <CubeDie3D face={5} size="sm" />
              <CubeDie3D face={2} size="sm" />
            </div>
            <h3>Dado Dourado ★ é CORINGA!</h3>
            <p>
              Cada jogador tem <strong>5 dados 3D secretos</strong>. O dado dourado com{' '}
              <strong style={{ color: '#fde047' }}>★ (face 1)</strong> é <strong>CORINGA</strong> e conta junto com
              qualquer dado de bolinha (2 a 6) apostado!
            </p>
          </div>

          <div className="tft-ld-tut-step">
            <div className="tft-ld-tut-step__num">PASSO 2 · MÁQUINA T-SYSTEMS</div>
            <div className="tft-ld-tut-visual">
              <span className="tft-ld-tut-slot">⭐ +1★</span>
              <span className="tft-ld-tut-slot">⬆️ +OVR</span>
              <span className="tft-ld-tut-slot">👥 +Cópia</span>
            </div>
            <h3>3 Roletas Tunam a Carta</h3>
            <p>
              A máquina gira 3 vezes podendo dar <strong>⭐ +1 estrela</strong>, <strong>👥 +1 cópia</strong>,{' '}
              <strong>⬆️ +1 raridade</strong> ou <strong>⬇️ -1 raridade</strong> na carta antes da disputa!
            </p>
          </div>

          <div className="tft-ld-tut-step">
            <div className="tft-ld-tut-step__num">PASSO 3 · CHUTE NA MESA</div>
            <div className="tft-ld-tut-visual">
              <span className="tft-ld-tut-bubble">4 × ⚂</span>
              <span style={{ fontWeight: 900, color: '#fde047' }}>➔</span>
              <span className="tft-ld-tut-bubble tft-ld-tut-bubble--hi">5 × ⚁</span>
            </div>
            <h3>Suba o Chute ou Duvide!</h3>
            <p>
              A seta laranja mostra o sentido da vez ↻. O próximo jogador escolhe entre <strong>aumentar o chute</strong>{' '}
              de quantos dados daquele valor existem na mesa inteira ou gritar <strong>MENTIROSO!</strong>
            </p>
          </div>

          <div className="tft-ld-tut-step">
            <div className="tft-ld-tut-step__num">PASSO 4 · REVELAÇÃO 1 A 1</div>
            <div className="tft-ld-tut-visual">
              <span className="tft-ld-tut-liar">🚨 MENTIROSO!</span>
              <span className="tft-ld-tut-gun">💥 -10 HP / -3g</span>
            </div>
            <h3>Spotlight + Olhos no Mouse!</h3>
            <p>
              Os dados giram um por um até o acusado! Quem vence leva <strong>A CARTA + 🪙4g</strong>; quem erra perde{' '}
              <strong>-10 HP e -🪙3g</strong>. Use o <strong>Mouse</strong> p/ olhar, <strong>WASD</strong> e <strong>1–6</strong>!
            </p>
          </div>
        </div>

        <footer className="tft-ld-tut-footer">
          <div className="tft-ld-tut-roster">
            {players.map((p) => {
              const ready = p.bot || readySet.has(p.id);
              return (
                <div key={p.id} className="tft-ld-tut-member" data-ready={ready || undefined}>
                  <Avatar id={p.id} nome={p.nome} size="sm" />
                  <span className="tft-ld-tut-member__name">{p.nome}</span>
                  <span className="tft-ld-tut-member__check">{ready ? '✅' : '⏳'}</span>
                </div>
              );
            })}
          </div>

          <div className="tft-ld-tut-actions">
            {isHost && onForceContinue && readyHumansCount < humans.length && (
              <button type="button" className="tft-ld-tut-force-btn" onClick={onForceContinue}>
                ⏭ Continuar mesmo assim
              </button>
            )}
            {isPlayer ? (
              <button
                type="button"
                className="tft-ld-tut-ready-btn"
                data-done={amIReady || undefined}
                disabled={amIReady}
                onClick={onMarkReady}
              >
                {amIReady
                  ? `✅ Pronto! Aguardando galera (${readyHumansCount}/${humans.length})…`
                  : `✅ Entendi! Estou pronto (${readyHumansCount}/${humans.length})`}
              </button>
            ) : (
              <span className="tft-ld-wait-turn">
                👀 Aguardando jogadores confirmarem ({readyHumansCount}/{humans.length})…
              </span>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
