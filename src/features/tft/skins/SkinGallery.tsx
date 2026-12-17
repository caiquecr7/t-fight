import { useEffect, useMemo, useRef, useState } from 'react';
import { POOL as CHARACTERS, type Character } from '../../../core/characters';
import { CLASSES, tierOf, type ClassId } from '../../../core/classes';
import { navigate } from '../../../app/route';
import { initials } from '../../../ui/field';
import { imageFor } from '../../../ui/images';
import { Arena3D, type GalleryAnimMode } from '../render/Arena3D';
import {
  CAPE_COUNT,
  CAPE_LABELS,
  defaultSkinForCharacter,
  getSavedSkinIds,
  getSkinCustomization,
  HEAD_ACCESSORY_COUNT,
  HEAD_ACCESSORY_LABELS,
  hydrateSkinsFromServer,
  PAULDRON_COUNT,
  PAULDRON_LABELS,
  resetSkinOnServer,
  saveSkinToServer,
  SKIN_PATTERN_COUNT,
  SKIN_PATTERN_LABELS,
  SKIN_SLOT_COUNTS,
  SKIN_VARIANT_LABELS,
  WEAPON_FINISH_COUNT,
  WEAPON_FINISH_LABELS,
  WEAPON_LABELS,
  type SkinCustomization,
} from '../render/chibi';
import workshopBackgroundUrl from '../../../assets/tft-arenas/skins-workshop.webp?url';

const SWATCHES = [
  '#2563eb', '#06b6d4', '#10b981', '#84cc16',
  '#facc15', '#f97316', '#ef4444', '#ec4899',
  '#8b5cf6', '#a855f7', '#e2e8f0', '#1e293b',
];

const CLASS_ORDER: readonly ClassId[] = ['tanque', 'guerreiro', 'assassino', 'mago', 'curandeiro'];

type SlotKey = 'head' | 'pattern' | 'pauldron' | 'cape' | 'body' | 'legs' | 'arms' | 'boots' | 'weapon' | 'weaponFinish';

function slotsForClass(classe: ClassId): ReadonlyArray<{ key: SlotKey; label: string; count: number }> {
  const list: Array<{ key: SlotKey; label: string; count: number }> = [
    { key: 'head', label: 'Acessório', count: HEAD_ACCESSORY_COUNT },
    { key: 'pattern', label: 'Estampa', count: SKIN_PATTERN_COUNT },
  ];
  if (classe === 'guerreiro' || classe === 'tanque' || classe === 'curandeiro') {
    list.push({ key: 'pauldron', label: 'Ombreiras', count: PAULDRON_COUNT });
  }
  if (classe === 'guerreiro' || classe === 'assassino') {
    list.push({ key: 'cape', label: 'Capa', count: CAPE_COUNT });
  }
  list.push(
    { key: 'body', label: 'Corpo', count: SKIN_SLOT_COUNTS.body },
    { key: 'legs', label: 'Pernas', count: SKIN_SLOT_COUNTS.legs },
    { key: 'arms', label: 'Braços', count: SKIN_SLOT_COUNTS.arms },
    { key: 'boots', label: 'Sapatos', count: SKIN_SLOT_COUNTS.boots },
    { key: 'weapon', label: 'Arma', count: WEAPON_LABELS[classe].length },
    { key: 'weaponFinish', label: 'Textura Arma', count: WEAPON_FINISH_COUNT },
  );
  // O mago flutua sobre o manto: pernas e sapatos não aparecem nele
  return classe === 'mago' ? list.filter((s) => s.key !== 'legs' && s.key !== 'boots') : list;
}

const ANIM_OPTIONS: ReadonlyArray<{ id: GalleryAnimMode; label: string }> = [
  { id: 'idle', label: 'Parado' },
  { id: 'walk', label: 'Andar' },
  { id: 'attack', label: 'Ataque' },
  { id: 'ult', label: 'Ult' },
];

const STAR_OPTIONS: ReadonlyArray<{ value: 0 | 1 | 2 | 3; label: string }> = [
  { value: 0, label: 'Base' },
  { value: 1, label: '★' },
  { value: 2, label: '★★' },
  { value: 3, label: '★★★' },
];

function skinsEqual(a: SkinCustomization, b: SkinCustomization): boolean {
  return (
    a.body === b.body &&
    a.legs === b.legs &&
    a.arms === b.arms &&
    a.boots === b.boots &&
    a.weapon === b.weapon &&
    (a.weaponFinish ?? 0) === (b.weaponFinish ?? 0) &&
    (a.pattern ?? 0) === (b.pattern ?? 0) &&
    (a.head ?? 0) === (b.head ?? 0) &&
    (a.pauldron ?? 0) === (b.pauldron ?? 0) &&
    (a.cape ?? 0) === (b.cape ?? 0) &&
    a.primary.toLowerCase() === b.primary.toLowerCase() &&
    a.secondary.toLowerCase() === b.secondary.toLowerCase()
  );
}

function variantName(slot: SlotKey, index: number, classe: ClassId): string {
  if (slot === 'head') return HEAD_ACCESSORY_LABELS[index % HEAD_ACCESSORY_LABELS.length];
  if (slot === 'pattern') return SKIN_PATTERN_LABELS[index % SKIN_PATTERN_LABELS.length];
  if (slot === 'pauldron') return PAULDRON_LABELS[index % PAULDRON_LABELS.length];
  if (slot === 'cape') return CAPE_LABELS[index % CAPE_LABELS.length];
  if (slot === 'weaponFinish') return WEAPON_FINISH_LABELS[index % WEAPON_FINISH_LABELS.length];
  if (slot === 'weapon') {
    const list = WEAPON_LABELS[classe];
    return list[index % list.length];
  }
  const list = SKIN_VARIANT_LABELS[slot];
  return list[index % list.length];
}

export function SkinGallery() {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const arenaRef = useRef<Arena3D | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; yaw: number }>({ active: false, lastX: 0, yaw: 0 });

  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState<ClassId | 'all'>('all');
  const [onlyEdited, setOnlyEdited] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => getSavedSkinIds());

  const [selectedId, setSelectedId] = useState(CHARACTERS[0]?.id ?? '');
  const selected: Character | undefined = useMemo(
    () => CHARACTERS.find((c) => c.id === selectedId) ?? CHARACTERS[0],
    [selectedId],
  );

  const [draft, setDraft] = useState<SkinCustomization>(() =>
    selected ? getSkinCustomization(selected.id, selected.classe) : defaultSkinForCharacter('default', 'assassino'),
  );
  const [previewStars, setPreviewStars] = useState<0 | 1 | 2 | 3>(0);
  const [animMode, setAnimMode] = useState<GalleryAnimMode>('idle');
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [matchLocked, setMatchLocked] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sincroniza skins do servidor (SQLite) ao abrir a oficina e verifica se há partida em andamento
  useEffect(() => {
    let alive = true;
    void hydrateSkinsFromServer().then(({ synced, locked }) => {
      if (!alive) return;
      setMatchLocked(locked);
      if (synced) {
        setSavedIds(getSavedSkinIds());
        if (selected) {
          setDraft(getSkinCustomization(selected.id, selected.classe));
        }
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHARACTERS.filter((c) => {
      if (classFilter !== 'all' && c.classe !== classFilter) return false;
      if (onlyEdited && !savedIds.has(c.id)) return false;
      if (q && !c.nome.toLowerCase().includes(q) && !CLASSES[c.classe].nome.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, classFilter, onlyEdited, savedIds]);

  // Monta a Arena3D UMA ÚNICA VEZ — zero recriação de WebGLRenderer e 60 FPS lisos!
  useEffect(() => {
    const host = hostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) return;

    const arena = new Arena3D(
      host,
      overlay,
      {
        onSelectUnit: () => {},
        onMoveBoardPiece: () => {},
        onSendToBench: () => {},
        onBattleEnd: () => {},
      },
      { gallery: true, backgroundUrl: workshopBackgroundUrl },
    );
    arenaRef.current = arena;
    return () => {
      arenaRef.current = null;
      arena.dispose();
    };
  }, []);

  // Sincroniza rascunho ao trocar de carta
  useEffect(() => {
    if (!selected) return;
    setDraft(getSkinCustomization(selected.id, selected.classe));
    setToast(null);
  }, [selected?.id]);

  // Atualiza o boneco da vitrine em tempo real no lugar (0ms de lag)
  const isClassDefault = selected ? skinsEqual(draft, defaultSkinForCharacter(selected.id, selected.classe)) : true;
  const isSaved = selected ? savedIds.has(selected.id) : false;
  const baseline = selected ? getSkinCustomization(selected.id, selected.classe) : draft;
  const hasUnsavedChanges = selected ? !skinsEqual(draft, baseline) : false;

  useEffect(() => {
    const arena = arenaRef.current;
    if (!arena || !selected) return;
    arena.setGalleryPreview(selected, draft, previewStars);
  }, [selected, draft, previewStars]);

  useEffect(() => {
    arenaRef.current?.setGalleryAnim(animMode);
  }, [animMode]);

  const setRotation = (yaw: number) => {
    dragRef.current.yaw = yaw;
    arenaRef.current?.setGalleryRotation(yaw);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current.active = true;
    dragRef.current.lastX = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    dragRef.current.yaw += dx * 0.012;
    arenaRef.current?.setGalleryRotation(dragRef.current.yaw);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const cycle = (key: SlotKey, count: number, delta: number) => {
    setDraft((cur) => ({ ...cur, [key]: ((cur[key] ?? 0) + delta + count) % count }));
    setToast(null);
  };

  const randomize = () => {
    if (!selected) return;
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const primary = pick(SWATCHES);
    let secondary = pick(SWATCHES);
    if (secondary === primary) secondary = SWATCHES[(SWATCHES.indexOf(primary) + 3) % SWATCHES.length];
    setDraft({
      body: Math.floor(Math.random() * SKIN_SLOT_COUNTS.body),
      legs: Math.floor(Math.random() * SKIN_SLOT_COUNTS.legs),
      arms: Math.floor(Math.random() * SKIN_SLOT_COUNTS.arms),
      boots: Math.floor(Math.random() * SKIN_SLOT_COUNTS.boots),
      weapon: Math.floor(Math.random() * WEAPON_LABELS[selected.classe].length),
      weaponFinish: Math.floor(Math.random() * WEAPON_FINISH_COUNT),
      pattern: Math.floor(Math.random() * SKIN_PATTERN_COUNT),
      head: Math.floor(Math.random() * HEAD_ACCESSORY_COUNT),
      pauldron: Math.floor(Math.random() * PAULDRON_COUNT),
      cape: Math.floor(Math.random() * CAPE_COUNT),
      primary,
      secondary,
    });
    setToast(null);
  };

  const applySkin = async () => {
    if (!selected || saving) return;
    setSaving(true);
    const res = await saveSkinToServer(selected.id, draft);
    setSaving(false);
    if (!res.ok) {
      if (res.locked) setMatchLocked(true);
      setToast({ text: res.erro ?? 'Não foi possível salvar a skin.', kind: 'error' });
      return;
    }
    setMatchLocked(false);
    setSavedIds(getSavedSkinIds());
    setToast({
      text: res.offline
        ? `Skin de ${selected.nome} salva localmente (offline).`
        : `Skin de ${selected.nome} salva para todos!`,
      kind: 'ok',
    });
  };

  const resetToDefault = async () => {
    if (!selected || saving) return;
    setSaving(true);
    const res = await resetSkinOnServer(selected.id);
    setSaving(false);
    if (!res.ok) {
      if (res.locked) setMatchLocked(true);
      setToast({ text: res.erro ?? 'Não foi possível restaurar a skin.', kind: 'error' });
      return;
    }
    setMatchLocked(false);
    setSavedIds(getSavedSkinIds());
    setDraft(defaultSkinForCharacter(selected.id, selected.classe));
    setToast({
      text: res.offline
        ? 'Skin padrão restaurada localmente (offline).'
        : 'Skin padrão restaurada para todos!',
      kind: 'ok',
    });
  };

  const selectedImg = selected ? imageFor(selected.id) : null;
  const selectedTier = selected ? tierOf(selected.ovr) : 'comum';

  return (
    <div className="tft-skin-workshop">
      <header className="tft-skin-workshop__topbar">
        <div className="tft-skin-workshop__brand">
          <span className="tft-chip">OFICINA 3D</span>
          <h1>Editor de Skins</h1>
          <span className="tft-skin-workshop__counter">
            {savedIds.size} / {CHARACTERS.length} customizadas
          </span>
          {matchLocked && (
            <span className="tft-skin-workshop__lock" title="Aguarde a partida terminar para salvar ou restaurar skins">
              🔒 Partida em andamento — edição bloqueada
            </span>
          )}
        </div>
        <button
          type="button"
          className="tft-btn"
          onClick={() => {
            const returnTo = (history.state as { returnTo?: string } | null)?.returnTo;
            if (returnTo) navigate(returnTo);
            else navigate('/', { state: { ficar: true } });
          }}
        >
          {(history.state as { returnTo?: string } | null)?.returnTo ? '← Voltar à Sala' : '← Voltar ao Jogo'}
        </button>
      </header>

      <div className="tft-skin-workshop__body">
        {/* COLUNA ESQUERDA: LISTA DE CARTAS */}
        <aside className="tft-skin-sidebar">
          <div className="tft-skin-sidebar__search">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar carta por nome..."
              aria-label="Buscar carta"
            />
            {query && (
              <button type="button" className="tft-skin-sidebar__clear" onClick={() => setQuery('')} aria-label="Limpar busca">
                ×
              </button>
            )}
          </div>

          <div className="tft-skin-filters">
            <button
              type="button"
              className={classFilter === 'all' && !onlyEdited ? 'is-active' : ''}
              onClick={() => { setClassFilter('all'); setOnlyEdited(false); }}
            >
              Todas
            </button>
            {CLASS_ORDER.map((cls) => (
              <button
                key={cls}
                type="button"
                data-classe={cls}
                className={classFilter === cls ? 'is-active' : ''}
                onClick={() => setClassFilter(classFilter === cls ? 'all' : cls)}
              >
                {CLASSES[cls].nome}
              </button>
            ))}
            <button
              type="button"
              className={`tft-skin-filter-saved ${onlyEdited ? 'is-active' : ''}`}
              onClick={() => setOnlyEdited((v) => !v)}
              title="Mostrar apenas cartas com skin customizada"
            >
              ✦ Editadas ({savedIds.size})
            </button>
          </div>

          <div className="tft-skin-roster">
            {filtered.length === 0 ? (
              <div className="tft-skin-roster__empty">Nenhuma carta encontrada.</div>
            ) : (
              filtered.map((c) => {
                const img = imageFor(c.id);
                const edited = savedIds.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`tft-skin-card-row ${selected?.id === c.id ? 'is-selected' : ''}`}
                    onClick={() => setSelectedId(c.id)}
                  >
                    <div className="tft-skin-card-row__avatar" data-classe={c.classe}>
                      {img ? <img src={img} alt="" loading="lazy" /> : <span>{initials(c.nome)}</span>}
                    </div>
                    <div className="tft-skin-card-row__info">
                      <span className="tft-skin-card-row__name">{c.nome}</span>
                      <span className="tft-skin-card-row__meta" data-classe={c.classe}>
                        {CLASSES[c.classe].nome} · OVR {c.ovr}
                      </span>
                    </div>
                    {edited && <span className="tft-skin-card-row__badge" title="Skin customizada salva">✦</span>}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* COLUNA CENTRAL: VITRINE 3D INTERATIVA */}
        <main
          className="tft-skin-stage"
          style={{ backgroundImage: `url(${workshopBackgroundUrl})` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <div className="tft-skin-stage__canvas" ref={hostRef} />
          <div className="tft-overlay-layer" ref={overlayRef} />

          <div className="tft-skin-stage__top" onPointerDown={(e) => e.stopPropagation()}>
            <span className="tft-skin-stage__hint">⟲ Arraste para girar 360°</span>
            <div className="tft-skin-stage__angles">
              <button type="button" onClick={() => setRotation(0)}>Frente</button>
              <button type="button" onClick={() => setRotation(Math.PI / 2)}>Lado</button>
              <button type="button" onClick={() => setRotation(Math.PI)}>Costas</button>
            </div>
          </div>

          <div className="tft-skin-stage__controls" onPointerDown={(e) => e.stopPropagation()}>
            <div className="tft-skin-pill-group">
              <span className="tft-skin-pill-group__label">Aura</span>
              {STAR_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={previewStars === opt.value ? 'is-active' : ''}
                  onClick={() => setPreviewStars(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="tft-skin-pill-group">
              <span className="tft-skin-pill-group__label">Animação</span>
              {ANIM_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={animMode === opt.id ? 'is-active' : ''}
                  onClick={() => setAnimMode(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </main>

        {/* COLUNA DIREITA: CUSTOMIZADOR DE PEÇAS & CORES */}
        {selected && (
          <aside className="tft-skin-inspector">
            <div className="tft-skin-inspector__hero">
              <div className="tft-skin-inspector__avatar" data-tier={selectedTier}>
                {selectedImg ? <img src={selectedImg} alt={selected.nome} /> : <span>{initials(selected.nome)}</span>}
              </div>
              <div className="tft-skin-inspector__title">
                <h2>{selected.nome}</h2>
                <div className="tft-skin-inspector__tags">
                  <span className="tft-skin-tag" data-classe={selected.classe}>{CLASSES[selected.classe].nome}</span>
                  <span className="tft-skin-tag tft-skin-tag--ovr">OVR {selected.ovr}</span>
                  {isSaved && <span className="tft-skin-tag tft-skin-tag--saved">✦ Salva</span>}
                </div>
              </div>
            </div>

            <div className="tft-skin-inspector__scroll">
              <section className="tft-skin-section">
                <h3>Peças do Boneco</h3>
                <div className="tft-skin-slots">
                  {slotsForClass(selected.classe).map(({ key, label, count }) => (
                    <div key={key} className="tft-skin-slot">
                      <div className="tft-skin-slot__meta">
                        <span className="tft-skin-slot__label">{label}</span>
                        <strong className="tft-skin-slot__value">
                          {variantName(key, draft[key] ?? 0, selected.classe)}
                          <em>{(draft[key] ?? 0) + 1}/{count}</em>
                        </strong>
                      </div>
                      <div className="tft-skin-slot__arrows">
                        <button type="button" onClick={() => cycle(key, count, -1)} aria-label={`Anterior ${label}`}>‹</button>
                        <button type="button" onClick={() => cycle(key, count, 1)} aria-label={`Próximo ${label}`}>›</button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="tft-skin-section">
                <div className="tft-skin-color-head">
                  <h3>Cor Principal</h3>
                  <label className="tft-skin-color-picker" title="Escolher qualquer cor">
                    <input
                      type="color"
                      value={draft.primary}
                      onChange={(e) => { setDraft((c) => ({ ...c, primary: e.target.value })); setToast(null); }}
                    />
                    <span>{draft.primary.toUpperCase()}</span>
                  </label>
                </div>
                <div className="tft-skin-swatches">
                  {SWATCHES.map((color) => (
                    <button
                      key={`p-${color}`}
                      type="button"
                      className={draft.primary.toLowerCase() === color ? 'is-selected' : ''}
                      style={{ background: color }}
                      onClick={() => { setDraft((c) => ({ ...c, primary: color })); setToast(null); }}
                      aria-label={`Cor principal ${color}`}
                    />
                  ))}
                </div>
              </section>

              <section className="tft-skin-section">
                <div className="tft-skin-color-head">
                  <h3>Cor Detalhe</h3>
                  <label className="tft-skin-color-picker" title="Escolher qualquer cor">
                    <input
                      type="color"
                      value={draft.secondary}
                      onChange={(e) => { setDraft((c) => ({ ...c, secondary: e.target.value })); setToast(null); }}
                    />
                    <span>{draft.secondary.toUpperCase()}</span>
                  </label>
                </div>
                <div className="tft-skin-swatches">
                  {SWATCHES.map((color) => (
                    <button
                      key={`s-${color}`}
                      type="button"
                      className={draft.secondary.toLowerCase() === color ? 'is-selected' : ''}
                      style={{ background: color }}
                      onClick={() => { setDraft((c) => ({ ...c, secondary: color })); setToast(null); }}
                      aria-label={`Cor detalhe ${color}`}
                    />
                  ))}
                </div>
              </section>
            </div>

            <footer className="tft-skin-inspector__footer">
              <div className="tft-skin-inspector__status">
                {toast ? (
                  <span className={toast.kind === 'error' ? 'is-error' : 'is-saved'}>{toast.text}</span>
                ) : matchLocked ? (
                  <span className="is-error">🔒 Partida em andamento — aguarde terminar para salvar</span>
                ) : hasUnsavedChanges ? (
                  <span className="is-dirty">● Alterações não salvas</span>
                ) : (
                  <span>Pronto para editar</span>
                )}
              </div>
              <div className="tft-skin-inspector__actions">
                <button type="button" className="tft-btn" onClick={randomize} title="Sortear peças e cores" disabled={saving}>
                  🎲 Aleatório
                </button>
                <button type="button" className="tft-btn" onClick={resetToDefault} disabled={saving || matchLocked || (isClassDefault && !isSaved)}>
                  ↩ Padrão
                </button>
                <button
                  type="button"
                  className={`tft-btn tft-btn--primary ${hasUnsavedChanges && !matchLocked ? 'is-pulse' : ''}`}
                  onClick={applySkin}
                  disabled={saving || matchLocked}
                >
                  {saving ? 'Salvando...' : '✓ Aplicar Skin'}
                </button>
              </div>
            </footer>
          </aside>
        )}
      </div>
    </div>
  );
}
