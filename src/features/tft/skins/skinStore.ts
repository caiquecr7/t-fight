// Estado, paletas padrão determinísticas, cache localStorage e sincronização SQLite das skins 3D.

import type { ClassId } from '../../../core/classes';
import { hashSeed } from '../../../core/rng';
import {
  CAPE_COUNT,
  HEAD_ACCESSORY_COUNT,
  PAULDRON_COUNT,
  SCULPTED_ARMS,
  SCULPTED_BODIES,
  SCULPTED_BOOTS,
  SCULPTED_LEGS,
  SKIN_PATTERN_COUNT,
} from './skinPresets';
import { WEAPON_COUNT_PER_CLASS, WEAPON_FINISH_COUNT, WEAPON_LABELS } from './weaponPresets';

export interface SkinCustomization {
  body: number;
  legs: number;
  arms: number;
  boots: number;
  weapon: number;
  weaponFinish?: number;
  pattern: number;
  head: number;
  pauldron?: number;
  cape?: number;
  primary: string;
  secondary: string;
}

export const CLASS_DEFAULT_COLORS: Record<ClassId, { primary: string; secondary: string; pattern: number; head: number }> = {
  tanque: { primary: '#2563eb', secondary: '#38bdf8', pattern: 1, head: 0 },
  guerreiro: { primary: '#dc2626', secondary: '#fbbf24', pattern: 1, head: 0 },
  assassino: { primary: '#6d28d9', secondary: '#f0abfc', pattern: 2, head: 0 },
  mago: { primary: '#0891b2', secondary: '#38f2ff', pattern: 2, head: 6 },
  curandeiro: { primary: '#e2f7eb', secondary: '#10b981', pattern: 0, head: 7 },
};

/** 12 paletas harmônicas curadas — garante skins lindas E máximo reaproveitamento de materiais na GPU! */
export const HARMONIC_PALETTES: ReadonlyArray<{ primary: string; secondary: string }> = [
  { primary: '#2563eb', secondary: '#38bdf8' }, // Cobalto & Ciano
  { primary: '#dc2626', secondary: '#fbbf24' }, // Rubro & Ouro
  { primary: '#6d28d9', secondary: '#f0abfc' }, // Roxo & Neon
  { primary: '#0891b2', secondary: '#67e8f9' }, // Oceano & Cristal
  { primary: '#059669', secondary: '#a3e635' }, // Esmeralda & Limão
  { primary: '#1e293b', secondary: '#f97316' }, // Obsidiana & Fogo
  { primary: '#be185d', secondary: '#fde047' }, // Carmesim & Solar
  { primary: '#4338ca', secondary: '#2dd4bf' }, // Índigo & Hextech
  { primary: '#b45309', secondary: '#fef08a' }, // Bronze & Dourado
  { primary: '#0f766e', secondary: '#fb7185' }, // Jade & Coral
  { primary: '#334155', secondary: '#38bdf8' }, // Aço & Gelo
  { primary: '#7c2d12', secondary: '#fb923c' }, // Magma & Brasa
];

export const DEFAULT_SKIN_CUSTOMIZATION: SkinCustomization = {
  body: 0,
  legs: 0,
  arms: 0,
  boots: 0,
  weapon: 0,
  pattern: 0,
  head: 0,
  primary: '#6d28d9',
  secondary: '#f0abfc',
};

/**
 * Gera uma skin aleatória DETERMINÍSTICA baseada apenas em `charId` + `classe`!
 * - Toda carta existente e qualquer carta nova ganha automaticamente sua própria skin fixa.
 * - 100% sincronizada entre todos os jogadores no online sem precisar salvar nada no servidor.
 */
export function defaultSkinForCharacter(charId: string, classe: ClassId): SkinCustomization {
  const h1 = hashSeed(`t-fight-skin-v3:a:${charId}`);
  const h2 = hashSeed(`t-fight-skin-v3:b:${charId}`);
  const h3 = hashSeed(`t-fight-skin-v3:c:${charId}`);
  const pal = HARMONIC_PALETTES[h1 % HARMONIC_PALETTES.length];

  // ~68% das cartas ganham acessório de cabeça estiloso; Magos/Curandeiros priorizam chapéu/auréola!
  let head = 0;
  const headRoll = h3 % 100;
  if (classe === 'mago' && headRoll < 45) head = 6;
  else if (classe === 'curandeiro' && headRoll < 45) head = 7;
  else if (headRoll < 68) head = 1 + ((h3 >>> 4) % (HEAD_ACCESSORY_COUNT - 1));

  return {
    body: (h1 >>> 4) % SCULPTED_BODIES.length,
    legs: (h1 >>> 9) % SCULPTED_LEGS.length,
    arms: (h2 >>> 2) % SCULPTED_ARMS.length,
    boots: (h2 >>> 7) % SCULPTED_BOOTS.length,
    weapon: (h2 >>> 12) % WEAPON_LABELS[classe].length,
    weaponFinish: (h3 >>> 13) % WEAPON_FINISH_COUNT,
    pattern: (h3 >>> 8) % SKIN_PATTERN_COUNT,
    head,
    pauldron: (h1 >>> 14) % PAULDRON_COUNT,
    cape: (h2 >>> 16) % (CAPE_COUNT - 1),
    primary: pal.primary,
    secondary: pal.secondary,
  };
}

export function defaultSkinForClass(classe: ClassId): SkinCustomization {
  const c = CLASS_DEFAULT_COLORS[classe];
  return {
    body: 0,
    legs: 0,
    arms: 0,
    boots: 0,
    weapon: 0,
    pattern: c.pattern,
    head: c.head,
    primary: c.primary,
    secondary: c.secondary,
  };
}

export const SKIN_SLOT_COUNTS = {
  body: SCULPTED_BODIES.length,
  legs: SCULPTED_LEGS.length,
  arms: SCULPTED_ARMS.length,
  boots: SCULPTED_BOOTS.length,
  weapon: WEAPON_COUNT_PER_CLASS,
  pattern: SKIN_PATTERN_COUNT,
  head: HEAD_ACCESSORY_COUNT,
  pauldron: PAULDRON_COUNT,
  cape: CAPE_COUNT,
} as const;

export const SKIN_VARIANT_LABELS = {
  body: ['Clássico', 'Esguio', 'Armadura V', 'Colosso', 'Manto Real', 'Samurai', 'Cyber', 'Arcano', 'Gladiador', 'Bastião'],
  legs: ['Clássico', 'Blindado', 'Robusto', 'Ágil', 'Reforçado', 'Atlético', 'Pesado', 'Cyber', 'Tático', 'Mecha'],
  arms: ['Clássico', 'Blindado', 'Manopla', 'Ágil', 'Manga Mago', 'Colosso', 'Guerreiro', 'Cyber', 'Pesado', 'Mecha'],
  boots: ['Clássico', 'Bota Alta', 'Cano Curto', 'Armadura', 'Ponta Fina', 'Pesada', 'Tratorada', 'Cyber', 'Cano Longo', 'Mecha'],
  weapon: WEAPON_LABELS,
} as const;


const SKIN_STORAGE_KEY = 't-fight:skin-customizations:v1';
let skinStorageCache: Record<string, SkinCustomization> | null = null;

export function readSkinCustomizations(): Record<string, SkinCustomization> {
  if (skinStorageCache) return skinStorageCache;
  if (typeof localStorage === 'undefined') return {};
  try {
    skinStorageCache = JSON.parse(localStorage.getItem(SKIN_STORAGE_KEY) ?? '{}') as Record<string, SkinCustomization>;
    return skinStorageCache;
  } catch {
    skinStorageCache = {};
    return skinStorageCache;
  }
}

export function hasCustomSkin(charId: string): boolean {
  return Boolean(readSkinCustomizations()[charId]);
}

export function getSavedSkinIds(): Set<string> {
  return new Set(Object.keys(readSkinCustomizations()));
}

export function getSkinCustomization(charId: string, classe?: ClassId): SkinCustomization {
  const saved = readSkinCustomizations()[charId];
  const base = classe ? defaultSkinForCharacter(charId, classe) : DEFAULT_SKIN_CUSTOMIZATION;
  return { ...base, ...(saved ?? {}) };
}

export function saveSkinCustomization(charId: string, value: SkinCustomization) {
  const all = { ...readSkinCustomizations(), [charId]: { ...value } };
  skinStorageCache = all;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(all));
  }
}

export function resetSkinCustomization(charId: string) {
  const all = { ...readSkinCustomizations() };
  delete all[charId];
  skinStorageCache = all;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(all));
  }
}

export interface SkinSyncResult {
  synced: boolean;
  locked: boolean;
}

export interface SkinMutationResult {
  ok: boolean;
  synced?: boolean;
  offline?: boolean;
  locked?: boolean;
  erro?: string;
}

/** Busca todas as skins customizadas salvas no banco SQLite do servidor (mantém cópia no localStorage para modo offline). */
export async function hydrateSkinsFromServer(): Promise<SkinSyncResult> {
  if (typeof fetch === 'undefined') return { synced: false, locked: false };
  try {
    const res = await fetch('/api/skins', { cache: 'no-store' });
    if (!res.ok) return { synced: false, locked: false };
    const data = (await res.json()) as { skins?: Record<string, SkinCustomization>; bloqueado?: boolean };
    if (data.skins && typeof data.skins === 'object' && !Array.isArray(data.skins)) {
      skinStorageCache = { ...data.skins };
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SKIN_STORAGE_KEY, JSON.stringify(skinStorageCache));
      }
    }
    return { synced: true, locked: Boolean(data.bloqueado) };
  } catch {
    return { synced: false, locked: false };
  }
}

/** Salva a skin no banco SQLite do servidor (global para todos) ou no localStorage se estiver offline. */
export async function saveSkinToServer(charId: string, value: SkinCustomization): Promise<SkinMutationResult> {
  if (typeof fetch === 'undefined') {
    saveSkinCustomization(charId, value);
    return { ok: true, offline: true };
  }
  try {
    const res = await fetch(`/api/skins/${encodeURIComponent(charId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(value),
    });
    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as { erro?: string };
      return { ok: false, locked: true, erro: body.erro ?? 'Há uma partida em andamento. Aguarde terminar para alterar as skins!' };
    }
    if (res.ok) {
      saveSkinCustomization(charId, value);
      return { ok: true, synced: true };
    }
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      saveSkinCustomization(charId, value);
      return { ok: true, offline: true };
    }
    const body = (await res.json().catch(() => ({}))) as { erro?: string };
    return { ok: false, erro: body.erro ?? 'Não foi possível salvar a skin.' };
  } catch {
    saveSkinCustomization(charId, value);
    return { ok: true, offline: true };
  }
}

/** Remove a skin customizada do banco SQLite do servidor (restaura padrão) ou do localStorage se estiver offline. */
export async function resetSkinOnServer(charId: string): Promise<SkinMutationResult> {
  if (typeof fetch === 'undefined') {
    resetSkinCustomization(charId);
    return { ok: true, offline: true };
  }
  try {
    const res = await fetch(`/api/skins/${encodeURIComponent(charId)}`, { method: 'DELETE' });
    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as { erro?: string };
      return { ok: false, locked: true, erro: body.erro ?? 'Há uma partida em andamento. Aguarde terminar para alterar as skins!' };
    }
    if (res.ok) {
      resetSkinCustomization(charId);
      return { ok: true, synced: true };
    }
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      resetSkinCustomization(charId);
      return { ok: true, offline: true };
    }
    const body = (await res.json().catch(() => ({}))) as { erro?: string };
    return { ok: false, erro: body.erro ?? 'Não foi possível restaurar a skin.' };
  } catch {
    resetSkinCustomization(charId);
    return { ok: true, offline: true };
  }
}

