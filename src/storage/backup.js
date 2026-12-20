/**
 * Safe JSON backup export/import (strictly validates payload.app === 'chip-lsdl-g6-t1')
 * and UTF-8 BOM CSV export for parents.
 */

import { stripHtml } from '../utils/sanitize.js';
import { defaultClock, formatLocalDateTime } from '../utils/time.js';
import { BACKUP_APP_ID, CURRICULUM_ID, createEmptyState } from './migration.js';

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

function sanitizePlainText(val, maxLen = 200) {
  return stripHtml(String(val ?? '')).slice(0, maxLen).trim();
}

export function exportBackupJson(state, bank, clock = defaultClock) {
  const payload = {
    app: BACKUP_APP_ID,
    schemaVersion: 2,
    contentVersion: bank?.contentVersion || state.contentVersion || '1.0.0',
    exportedAt: new Date(clock.now()).toISOString(),
    state: {
      ...state,
      app: BACKUP_APP_ID,
      settings: {
        ...(state.settings || {}),
        displayName: sanitizePlainText(state.settings?.displayName || 'Ngọc Diệp', 40) || 'Ngọc Diệp',
      },
    },
  };
  return JSON.stringify(payload, null, 2);
}

function csvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportParentCsv(state) {
  const headers = ['Ngày', 'Bài làm', 'Chế độ', 'Đúng', 'Sai / Một phần', 'Bỏ trống', 'Tự luận', 'Điểm tự động /10', 'Thời gian (giây)'];
  const rows = [headers.map(csvCell).join(',')];
  for (const h of state.history || []) {
    const modeLabel = h.mode === 'exam'
      ? (h.isFullExam === false ? 'Mini test' : 'Thi thử 60 phút')
      : h.mode === 'mini_test' ? 'Mini test' : 'Luyện tập';
    const scoreCell = h.gradedTotal > 0 ? Number(h.score || 0).toFixed(2) : 'Tự đánh giá';
    rows.push([
      formatLocalDateTime(h.date),
      sanitizePlainText(h.title, 120),
      modeLabel,
      h.correct ?? 0,
      h.incorrect ?? 0,
      h.missing ?? 0,
      h.selfAssessed ?? 0,
      scoreCell,
      h.seconds ?? 0,
    ].map(csvCell).join(','));
  }
  return '\uFEFF' + rows.join('\r\n');
}

function sanitizeBucketMap(map) {
  const out = {};
  if (!map || typeof map !== 'object') return out;
  for (const [k, v] of Object.entries(map)) {
    const safeKey = sanitizePlainText(k, 40);
    if (!safeKey || !v || typeof v !== 'object') continue;
    out[safeKey] = {
      correct: Math.max(0, Number(v.correct) || 0),
      incorrect: Math.max(0, Number(v.incorrect) || 0),
      unanswered: Math.max(0, Number(v.unanswered) || 0),
      total: Math.max(0, Number(v.total) || 0),
      pointsEarned: Math.max(0, Number(v.pointsEarned) || 0),
      maxPoints: Math.max(0, Number(v.maxPoints) || 0),
    };
  }
  return out;
}

function sanitizeImportedResponse(q, v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return stripHtml(v).slice(0, 500);
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string').slice(0, 50);
  if (v && typeof v === 'object') {
    if (q.kind === 'tf_group') {
      const clean = {};
      for (const st of q.statements || []) {
        if (typeof v[st.id] === 'boolean') clean[st.id] = v[st.id];
      }
      return clean;
    }
    return {
      text: stripHtml(String(v.text || '')).slice(0, 4000),
      checked: Array.isArray(v.checked) ? v.checked.filter((n) => Number.isInteger(n)) : [],
      revealed: Boolean(v.revealed),
    };
  }
  return null;
}

function sanitizeImportedHistoryEntry(entry, bank) {
  if (!entry || typeof entry !== 'object') return null;
  const items = Array.isArray(entry.items)
    ? entry.items.filter((it) => it && typeof it.questionId === 'string' && bank.byId[it.questionId])
    : [];
  const safeResponses = {};
  if (entry.responses && typeof entry.responses === 'object') {
    for (const [k, v] of Object.entries(entry.responses)) {
      const q = bank.byId[k];
      if (!q) continue;
      const cleaned = sanitizeImportedResponse(q, v);
      if (cleaned !== null) safeResponses[k] = cleaned;
    }
  }
  return {
    sessionId: sanitizePlainText(entry.sessionId || `imp-${Date.now()}-${Math.random()}`, 80),
    mode: ['practice', 'mini_test', 'exam'].includes(entry.mode) ? entry.mode : 'practice',
    isFullExam: Boolean(entry.isFullExam),
    blueprintId: entry.blueprintId ? sanitizePlainText(entry.blueprintId, 60) : null,
    title: sanitizePlainText(entry.title || 'Bài đã nhập', 120),
    curriculumId: CURRICULUM_ID,
    config: entry.config && typeof entry.config === 'object' ? { imported: true } : {},
    seed: entry.seed ? sanitizePlainText(entry.seed, 60) : null,
    items: items.map((it) => ({
      questionId: it.questionId,
      revision: Number(it.revision) || 1,
      optionOrder: Array.isArray(it.optionOrder) ? it.optionOrder.filter((id) => typeof id === 'string') : null,
      sectionSkill: it.sectionSkill ? sanitizePlainText(it.sectionSkill, 30) : null,
    })),
    responses: safeResponses,
    marks: Array.isArray(entry.marks) ? entry.marks.filter((id) => typeof id === 'string' && bank.byId[id]) : [],
    startedAt: Number(entry.startedAt) || Date.now(),
    deadlineAt: entry.deadlineAt ? Number(entry.deadlineAt) : null,
    date: Number(entry.date) || Date.now(),
    seconds: Math.max(0, Number(entry.seconds) || 0),
    autoSubmitted: Boolean(entry.autoSubmitted),
    interrupted: Boolean(entry.interrupted),
    status: ['submitted', 'interrupted'].includes(entry.status) ? entry.status : 'submitted',
    correct: Math.max(0, Number(entry.correct) || 0),
    incorrect: Math.max(0, Number(entry.incorrect) || 0),
    missing: Math.max(0, Number(entry.missing) || 0),
    selfAssessed: Math.max(0, Number(entry.selfAssessed) || 0),
    gradedTotal: Math.max(0, Number(entry.gradedTotal) || 0),
    pointsEarned: Math.max(0, Number(entry.pointsEarned) || 0),
    maxPoints: Math.max(0, Number(entry.maxPoints) || 0),
    score: entry.score == null ? null : Math.min(10, Math.max(0, Number(entry.score) || 0)),
    accuracy: entry.accuracy == null ? null : Math.min(100, Math.max(0, Number(entry.accuracy) || 0)),
    completion: Math.min(100, Math.max(0, Number(entry.completion) || 0)),
    breakdown: entry.breakdown && typeof entry.breakdown === 'object' ? {
      bySkill: sanitizeBucketMap(entry.breakdown.bySkill),
      bySubject: sanitizeBucketMap(entry.breakdown.bySubject),
      byUnit: sanitizeBucketMap(entry.breakdown.byUnit),
    } : { bySkill: {}, bySubject: {}, byUnit: {} },
  };
}

/**
 * Validates backup JSON. STRICTLY rejects payloads from other subjects/apps!
 */
export function inspectBackupPayload(rawText, bank) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Nội dung file sao lưu trống.' };
  }
  const bytes = new TextEncoder().encode(rawText).length;
  if (bytes > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'File sao lưu vượt quá giới hạn 5 MB.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return { ok: false, error: `File JSON không hợp lệ: ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Cấu trúc JSON không phải đối tượng hợp lệ.' };
  }

  // Strict cross-subject isolation check
  const declaredApp = parsed.app || parsed.state?.app;
  if (declaredApp !== BACKUP_APP_ID) {
    return {
      ok: false,
      error: `Từ chối nhập file sao lưu khác môn học (nhận diện app="${declaredApp || 'không xác định'}", yêu cầu "${BACKUP_APP_ID}").`,
    };
  }

  const v2State = parsed.schemaVersion === 2 && parsed.state ? parsed.state : null;
  if (!v2State) {
    return { ok: false, error: 'Không nhận diện được định dạng sao lưu V2 hợp lệ.' };
  }

  const warnings = [];
  const next = createEmptyState(bank.contentVersion);
  next.settings = {
    displayName: sanitizePlainText(v2State.settings?.displayName || 'Ngọc Diệp', 40) || 'Ngọc Diệp',
  };

  if (Array.isArray(v2State.history)) {
    next.history = v2State.history.map((h) => sanitizeImportedHistoryEntry(h, bank)).filter(Boolean);
    if (next.history.length < v2State.history.length) {
      warnings.push(`Đã bỏ qua ${v2State.history.length - next.history.length} mục lịch sử không hợp lệ.`);
    }
  }

  let droppedQStats = 0;
  if (v2State.questionStats && typeof v2State.questionStats === 'object') {
    for (const [qid, st] of Object.entries(v2State.questionStats)) {
      if (!bank.byId[qid] || !st || typeof st !== 'object') { droppedQStats++; continue; }
      next.questionStats[qid] = {
        attempts: Math.max(0, Number(st.attempts) || 0),
        correctCount: Math.max(0, Number(st.correctCount) || 0),
        incorrectCount: Math.max(0, Number(st.incorrectCount) || 0),
        unansweredCount: Math.max(0, Number(st.unansweredCount) || 0),
        consecutiveCorrect: Math.max(0, Number(st.consecutiveCorrect) || 0),
        distinctCorrectSessions: Math.max(0, Number(st.distinctCorrectSessions) || 0),
        lastResult: ['correct', 'incorrect', null].includes(st.lastResult) ? st.lastResult : null,
        lastAttemptAt: st.lastAttemptAt ? Number(st.lastAttemptAt) : null,
        lastSessionId: st.lastSessionId ? sanitizePlainText(st.lastSessionId, 80) : null,
        needsReview: Boolean(st.needsReview),
        nextReviewAt: st.nextReviewAt ? Number(st.nextReviewAt) : null,
        appliedSessionIds: Array.isArray(st.appliedSessionIds) ? st.appliedSessionIds.filter((s) => typeof s === 'string').slice(-30) : [],
      };
    }
  }
  if (droppedQStats > 0) warnings.push(`Đã bỏ qua ${droppedQStats} bản ghi câu hỏi không còn tồn tại.`);

  if (v2State.flashcardStats && typeof v2State.flashcardStats === 'object') {
    for (const [fid, st] of Object.entries(v2State.flashcardStats)) {
      if (!bank.flashcardsById[fid] || !st || typeof st !== 'object') continue;
      next.flashcardStats[fid] = {
        status: ['new', 'learning', 'review', 'mastered'].includes(st.status) ? st.status : 'new',
        attempts: Math.max(0, Number(st.attempts) || 0),
        correctCount: Math.max(0, Number(st.correctCount) || 0),
        goodStreak: Math.max(0, Number(st.goodStreak) || 0),
        intervalMs: Math.max(0, Number(st.intervalMs) || 0),
        lastReviewedAt: st.lastReviewedAt ? Number(st.lastReviewedAt) : null,
        nextReviewAt: st.nextReviewAt ? Number(st.nextReviewAt) : null,
      };
    }
  }

  next.submittedSessionIds = Array.isArray(v2State.submittedSessionIds)
    ? [...new Set(v2State.submittedSessionIds.filter((s) => typeof s === 'string'))].slice(0, 500)
    : next.history.map((h) => h.sessionId);

  return {
    ok: true,
    format: 'v2',
    exportedAt: parsed.exportedAt || null,
    warnings,
    preview: {
      historyCount: next.history.length,
      seenCount: Object.values(next.questionStats).filter((s) => s.attempts > 0).length,
      wrongCount: Object.values(next.questionStats).filter((s) => s.needsReview).length,
      flashcardCount: Object.keys(next.flashcardStats).length,
    },
    normalizedState: next,
  };
}

export function applyBackupImport(currentState, inspected, mode = 'replace') {
  if (!inspected?.ok || !inspected.normalizedState) {
    throw new Error('Không thể áp dụng dữ liệu sao lưu chưa được kiểm tra.');
  }
  const incoming = inspected.normalizedState;
  if (mode === 'replace') {
    return { ...incoming };
  }

  const histMap = new Map();
  for (const h of [...(currentState.history || []), ...(incoming.history || [])]) {
    if (!histMap.has(h.sessionId)) histMap.set(h.sessionId, h);
  }
  const mergedHistory = [...histMap.values()].sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 200);

  const mergedQStats = { ...(currentState.questionStats || {}) };
  for (const [qid, inc] of Object.entries(incoming.questionStats || {})) {
    const cur = mergedQStats[qid];
    if (!cur || (inc.lastAttemptAt || 0) >= (cur.lastAttemptAt || 0)) {
      mergedQStats[qid] = inc;
    }
  }

  const mergedFStats = { ...(currentState.flashcardStats || {}) };
  for (const [fid, inc] of Object.entries(incoming.flashcardStats || {})) {
    const cur = mergedFStats[fid];
    if (!cur || (inc.lastReviewedAt || 0) >= (cur.lastReviewedAt || 0)) {
      mergedFStats[fid] = inc;
    }
  }

  return {
    ...currentState,
    history: mergedHistory,
    questionStats: mergedQStats,
    flashcardStats: mergedFStats,
    submittedSessionIds: [...new Set([...(currentState.submittedSessionIds || []), ...(incoming.submittedSessionIds || [])])].slice(0, 500),
  };
}
