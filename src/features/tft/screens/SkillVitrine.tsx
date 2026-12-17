// "/vitrine": dispara qualquer skill na arena, para conferir o visual sem jogar uma partida.

import { useEffect, useRef, useState } from 'react';
import { POOL } from '../../../core/characters';
import { BASE_SKILLS } from '../battle/baseSkills';
import { SUPER_POWERS } from '../battle/powers';
import { Arena3D } from '../render/Arena3D';
import '../styles/tft.css';

const SKILLS = [
  ...Object.values(SUPER_POWERS).map((s) => ({ id: s.id as string, nome: s.nome, classe: s.classe, superPoder: true })),
  ...Object.values(BASE_SKILLS).map((s) => ({ id: s.id as string, nome: s.nome, classe: s.classe, superPoder: false })),
];
const CLASSES = ['mago', 'assassino', 'guerreiro', 'tanque', 'curandeiro'] as const;

export function SkillVitrine() {
  const host = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const arena = useRef<Arena3D | null>(null);
  const [classe, setClasse] = useState<(typeof CLASSES)[number]>('mago');
  const [vezes, setVezes] = useState(1);

  useEffect(() => {
    const a = new Arena3D(host.current!, overlay.current!, { onSelectUnit() {}, onMoveBoardPiece() {}, onSendToBench() {}, onBattleEnd() {} });
    arena.current = a;
    return () => a.dispose();
  }, []);

  useEffect(() => {
    const eu = POOL.find((c) => c.classe === classe)!;
    const inimigos = POOL.filter((c) => c.id !== eu.id).slice(0, 3);
    arena.current?.setPrepPieces(
      [{ uid: 'eu', char: eu, stars: 2, hex: { col: 1, row: 2 } }],
      inimigos.map((char, i) => ({ uid: `ini${i}`, char, stars: 1, hex: { col: [5, 4, 5][i], row: [2, 1, 0][i] } })),
    );
  }, [classe]);

  return (
    <div style={{ display: 'flex', height: '100vh', background: '#0b1020', color: '#fff' }}>
      <aside style={{ width: 260, overflowY: 'auto', padding: 12, flexShrink: 0 }}>
        <select value={classe} onChange={(e) => setClasse(e.target.value as typeof classe)} style={{ width: '100%', padding: 6 }}>
          {CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <label style={{ display: 'block', margin: '10px 0' }}>
          <input type="checkbox" checked={vezes > 1} onChange={(e) => setVezes(e.target.checked ? 6 : 1)} /> soltar 6 de uma vez
        </label>
        <h3 style={{ margin: '12px 0 6px' }}>Ataques e efeitos</h3>
        {([[classe, 'Ataque básico'], ['raio', 'Raio'], ['cura', 'Cura']] as const).map(([tipo, nome]) => (
          <button key={nome} type="button" onClick={() => arena.current?.previewAttack(tipo)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', margin: '4px 0', cursor: 'pointer' }}>
            {nome}
          </button>
        ))}
        {[true, false].map((sup) => (
          <div key={String(sup)}>
            <h3 style={{ margin: '12px 0 6px' }}>{sup ? 'Super skills' : 'Skills base'}</h3>
            {SKILLS.filter((s) => s.classe === classe && s.superPoder === sup).map((s) => (
              <button key={s.id} type="button" onClick={() => arena.current?.previewSkill(s.id, s.superPoder, vezes)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', margin: '4px 0', cursor: 'pointer' }}>
                {s.nome}
              </button>
            ))}
          </div>
        ))}
      </aside>
      <main style={{ position: 'relative', flex: 1 }}>
        <div ref={host} style={{ position: 'absolute', inset: 0 }} />
        <div ref={overlay} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
      </main>
    </div>
  );
}
