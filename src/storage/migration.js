/**
 * Isolated storage namespace & schema factory for Lịch sử & Địa lí 6 (HK I · KNTT).
 * Strictly isolated from other subjects on shared GitHub Pages origin.
 */

export const STORAGE_KEY = 'chip_lsdl_g6_t1_v1';
export const PREIMPORT_BACKUP_KEY = 'chip_lsdl_g6_t1_v1_preimport';
export const BROADCAST_CHANNEL = 'chip-lsdl-g6-t1-sync';
export const BACKUP_APP_ID = 'chip-lsdl-g6-t1';
export const CURRICULUM_ID = 'lsdl6-kntt-term1';

export function createEmptyState(contentVersion = '1.0.0') {
  return {
    schemaVersion: 2,
    app: BACKUP_APP_ID,
    contentVersion,
    settings: {
      displayName: 'Ngọc Diệp',
    },
    activeSession: null,
    history: [],
    questionStats: {},
    flashcardStats: {},
    submittedSessionIds: [],
  };
}

export function normalizeStateShape(raw, contentVersion = '1.0.0') {
  const base = createEmptyState(contentVersion);
  return {
    ...base,
    ...raw,
    schemaVersion: 2,
    app: BACKUP_APP_ID,
    settings: { ...base.settings, ...(raw?.settings || {}) },
    history: Array.isArray(raw?.history) ? raw.history : [],
    questionStats: raw?.questionStats && typeof raw.questionStats === 'object' ? raw.questionStats : {},
    flashcardStats: raw?.flashcardStats && typeof raw.flashcardStats === 'object' ? raw.flashcardStats : {},
    submittedSessionIds: Array.isArray(raw?.submittedSessionIds) ? raw.submittedSessionIds : [],
  };
}
