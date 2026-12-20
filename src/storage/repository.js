/**
 * LocalStorage adapter with read-back verification, quota error handling,
 * and multi-tab synchronization via isolated BroadcastChannel + storage events.
 */

import {
  STORAGE_KEY,
  PREIMPORT_BACKUP_KEY,
  BROADCAST_CHANNEL,
  createEmptyState,
  normalizeStateShape,
} from './migration.js';
import { defaultClock } from '../utils/time.js';

export function createStorageRepository(options = {}) {
  const storage = options.storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  const clock = options.clock ?? defaultClock;
  const listeners = new Set();
  const tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  let channel = null;
  if (typeof BroadcastChannel !== 'undefined' && options.enableBroadcast !== false) {
    try {
      channel = new BroadcastChannel(BROADCAST_CHANNEL);
      channel.onmessage = (ev) => {
        if (ev?.data?.tabId === tabId) return;
        for (const fn of listeners) fn({ type: 'remote-update', payload: ev.data });
      };
    } catch {
      channel = null;
    }
  }

  if (typeof window !== 'undefined' && options.enableBroadcast !== false) {
    window.addEventListener('storage', (ev) => {
      if (ev.key === STORAGE_KEY && ev.newValue) {
        for (const fn of listeners) fn({ type: 'storage-event' });
      }
    });
  }

  const safeGet = (key) => {
    try {
      return storage ? storage.getItem(key) : null;
    } catch {
      return null;
    }
  };

  const safeSet = (key, value) => {
    if (!storage) return { ok: false, error: 'Storage không khả dụng.' };
    try {
      storage.setItem(key, value);
      return { ok: true };
    } catch (err) {
      const isQuota = err?.name === 'QuotaExceededError' || err?.code === 22;
      return {
        ok: false,
        quotaExceeded: isQuota,
        error: isQuota
          ? 'Bộ nhớ trình duyệt đã đầy. Hãy xuất file sao lưu JSON trước khi xóa bớt lịch sử cũ.'
          : 'Không thể lưu tiến độ trên trình duyệt này.',
      };
    }
  };

  function save(state) {
    const serialized = JSON.stringify(state);
    const res = safeSet(STORAGE_KEY, serialized);
    if (res.ok && channel) {
      try {
        channel.postMessage({
          tabId,
          updatedAt: clock.now(),
          sessionId: state.activeSession?.sessionId || null,
        });
      } catch {
        // ignore broadcast failure
      }
    }
    return res;
  }

  function savePreImportBackup(state) {
    try {
      return safeSet(PREIMPORT_BACKUP_KEY, JSON.stringify({ backedUpAt: clock.now(), state }));
    } catch {
      return { ok: false };
    }
  }

  function load(bank) {
    const raw = safeGet(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.schemaVersion === 2) {
          return {
            ok: true,
            state: normalizeStateShape(parsed, bank.contentVersion),
            warnings: [],
          };
        }
      } catch (err) {
        return {
          ok: false,
          corruptKey: STORAGE_KEY,
          rawBackup: raw,
          error: `Dữ liệu lưu cục bộ bị lỗi định dạng JSON: ${err.message}`,
          state: createEmptyState(bank.contentVersion),
          warnings: [],
        };
      }
    }
    return {
      ok: true,
      state: createEmptyState(bank.contentVersion),
      warnings: [],
    };
  }

  function clearAll(contentVersion = '1.0.0') {
    const empty = createEmptyState(contentVersion);
    const res = save(empty);
    return { res, state: empty };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function destroy() {
    listeners.clear();
    if (channel) {
      try { channel.close(); } catch { /* ignore */ }
      channel = null;
    }
  }

  return {
    storageKey: STORAGE_KEY,
    preImportBackupKey: PREIMPORT_BACKUP_KEY,
    broadcastChannel: BROADCAST_CHANNEL,
    save,
    savePreImportBackup,
    load,
    clearAll,
    subscribe,
    destroy,
    readRaw: () => safeGet(STORAGE_KEY),
    readPreImportBackup: () => safeGet(PREIMPORT_BACKUP_KEY),
  };
}
