import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, PREIMPORT_BACKUP_KEY, BROADCAST_CHANNEL, BACKUP_APP_ID, createEmptyState } from '../../src/storage/migration.js';
import { createStorageRepository } from '../../src/storage/repository.js';
import { exportBackupJson, inspectBackupPayload, applyBackupImport, exportParentCsv } from '../../src/storage/backup.js';
import { loadBankFromDisk } from '../fixtures/load-bank.mjs';

const bank = loadBankFromDisk();

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    keys: () => [...map.keys()],
  };
}

describe('Storage isolation & cross-subject backup protection', () => {
  it('uses completely isolated namespace identifiers distinct from chip-english6-v2', () => {
    assert.equal(STORAGE_KEY, 'chip_lsdl_g6_t1_v1');
    assert.equal(PREIMPORT_BACKUP_KEY, 'chip_lsdl_g6_t1_v1_preimport');
    assert.equal(BROADCAST_CHANNEL, 'chip-lsdl-g6-t1-sync');
    assert.equal(BACKUP_APP_ID, 'chip-lsdl-g6-t1');
    assert.notEqual(STORAGE_KEY, 'chip-english6-v2');
    assert.notEqual(BROADCAST_CHANNEL, 'chip-english6-sync');
    assert.notEqual(BACKUP_APP_ID, 'chip-english-6');
  });

  it('rejects backup JSON exported from another subject (e.g. chip-english-6)', () => {
    const englishBackup = JSON.stringify({
      app: 'chip-english-6',
      schemaVersion: 2,
      state: { settings: { displayName: 'Chíp' }, history: [], questionStats: {} },
    });
    const inspected = inspectBackupPayload(englishBackup, bank);
    assert.equal(inspected.ok, false);
    assert.ok(inspected.error.includes('Từ chối'));
  });

  it('exports valid JSON, creates pre-import backup, sanitizes XSS, and exports UTF-8 BOM CSV', () => {
    const mem = createMemoryStorage();
    const repo = createStorageRepository({ storage: mem, enableBroadcast: false });
    const state = createEmptyState('1.0.0');
    state.settings.displayName = 'Ngọc Diệp';
    repo.save(state);

    const exported = exportBackupJson(state, bank);
    const parsed = JSON.parse(exported);
    assert.equal(parsed.app, BACKUP_APP_ID);

    // Inject malicious displayName inside valid app payload
    parsed.state.settings.displayName = '<script>window.__xss=1</script>Ngọc Diệp';
    const inspected = inspectBackupPayload(JSON.stringify(parsed), bank);
    assert.equal(inspected.ok, true);
    assert.equal(inspected.normalizedState.settings.displayName, 'Ngọc Diệp');

    repo.savePreImportBackup(state);
    assert.ok(repo.readPreImportBackup());
    const next = applyBackupImport(state, inspected, 'replace');
    assert.equal(next.settings.displayName, 'Ngọc Diệp');

    const csv = exportParentCsv(state);
    assert.ok(csv.startsWith('\uFEFF'));
  });
});
