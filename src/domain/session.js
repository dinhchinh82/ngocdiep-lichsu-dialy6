/**
 * Session state machine: create, draft save, lockedIds guard for reorder & tf_group,
 * mark, navigate, timer expiry, and strictly idempotent submit.
 */

import { defaultClock } from '../utils/time.js';
import { CURRICULUM_ID } from '../storage/migration.js';
import { gradeQuestion, gradeSession, isResponseEmpty } from './grading.js';
import { applyQuestionOutcome, updateQuestionStatsFromSession } from './mastery.js';

export const MAX_HISTORY_ITEMS = 200;

export function generateSessionId() {
  const rand = Math.floor(Math.random() * 0xffffff).toString(36).padStart(5, '0');
  return `sess-${Date.now().toString(36)}-${rand}`;
}

export function createSession(params, clock = defaultClock) {
  const now = clock.now();
  const {
    sessionId = generateSessionId(),
    mode = 'practice',
    title = 'Phiên ôn tập',
    curriculumId = CURRICULUM_ID,
    isFullExam = mode === 'exam',
    blueprintId = null,
    config = {},
    items = [],
    durationSeconds = null,
    seed = null,
  } = params;

  const deadlineAt = durationSeconds && durationSeconds > 0
    ? now + durationSeconds * 1000
    : null;

  return {
    sessionId,
    mode, // 'practice' | 'mini_test' | 'exam'
    isFullExam,
    blueprintId,
    title,
    curriculumId,
    config: { ...config },
    items: items.map((it) => ({
      questionId: it.questionId,
      revision: it.revision || 1,
      optionOrder: it.optionOrder || null,
      sectionSkill: it.sectionSkill || null,
    })),
    responses: {},
    lockedIds: [],
    marks: [],
    cursor: 0,
    startedAt: now,
    deadlineAt,
    status: 'in_progress',
    seed,
  };
}

export function isSessionExpired(session, clock = defaultClock) {
  if (!session || session.status !== 'in_progress') return false;
  if (!session.deadlineAt) return false;
  return clock.now() >= session.deadlineAt;
}

export function getRemainingSeconds(session, clock = defaultClock) {
  if (!session?.deadlineAt) return null;
  return Math.max(0, Math.ceil((session.deadlineAt - clock.now()) / 1000));
}

/**
 * Practice lock rule (strict V2 invariant):
 * - self_assess: NEVER locked.
 * - reorder & tf_group: ONLY locked when explicitly in session.lockedIds (after pressing "Kiểm tra câu").
 * - mcq / tf / fill: locked once answered.
 */
export function isPracticeQuestionLocked(session, question) {
  if (!session || session.mode !== 'practice' || !question || question.kind === 'self_assess') {
    return false;
  }
  if (Array.isArray(session.lockedIds) && session.lockedIds.includes(question.id)) {
    return true;
  }
  if (question.kind === 'reorder' || question.kind === 'tf_group') {
    return false;
  }
  return !isResponseEmpty(question, session.responses?.[question.id]);
}

export function isItemAnswered(session, question) {
  if (!session || !question) return false;
  if (session.mode === 'practice' && (question.kind === 'reorder' || question.kind === 'tf_group')) {
    return isPracticeQuestionLocked(session, question);
  }
  return !isResponseEmpty(question, session.responses?.[question.id]);
}

export function recordAnswer(state, questionId, response, bank, clock = defaultClock) {
  const session = state.activeSession;
  if (!session || session.status !== 'in_progress') {
    return { state, changed: false, expired: false, locked: false };
  }
  if (isSessionExpired(session, clock)) {
    return { state, changed: false, expired: true, locked: true };
  }
  const q = bank.byId[questionId];
  if (!q) return { state, changed: false, expired: false, locked: false };

  if (isPracticeQuestionLocked(session, q)) {
    return { state, changed: false, expired: false, locked: true };
  }

  const nextSession = {
    ...session,
    responses: {
      ...session.responses,
      [questionId]: response,
    },
    ...(session.mode === 'practice' && q.kind !== 'self_assess'
      ? { lockedIds: [...new Set([...(session.lockedIds || []), questionId])] }
      : {}),
  };

  let nextStats = state.questionStats || {};
  let outcome = null;

  if (session.mode === 'practice' && q.kind !== 'self_assess') {
    outcome = gradeQuestion(q, response);
    nextStats = applyQuestionOutcome(nextStats, questionId, outcome, session.sessionId, 'practice', clock);
  }

  return {
    state: {
      ...state,
      activeSession: nextSession,
      questionStats: nextStats,
    },
    changed: true,
    expired: false,
    locked: false,
    outcome,
  };
}

export function toggleMark(session, questionId) {
  if (!session) return session;
  const marks = new Set(session.marks || []);
  if (marks.has(questionId)) marks.delete(questionId);
  else marks.add(questionId);
  return { ...session, marks: [...marks] };
}

export function setCursor(session, index) {
  if (!session || !session.items.length) return session;
  const bounded = Math.max(0, Math.min(session.items.length - 1, Math.floor(index)));
  return { ...session, cursor: bounded };
}

export function submitSession(state, bank, opts = {}, clock = defaultClock) {
  const { auto = false, interrupted = false } = opts;
  const session = state.activeSession;

  if (!session) {
    return { state, result: null, alreadySubmitted: true };
  }

  const submittedIds = new Set(state.submittedSessionIds || []);
  if (session.status === 'submitted' || submittedIds.has(session.sessionId)) {
    const existing = (state.history || []).find((h) => h.sessionId === session.sessionId) || null;
    return {
      state: { ...state, activeSession: null },
      result: existing,
      alreadySubmitted: true,
    };
  }

  const now = clock.now();
  const submittedAt = session.deadlineAt && auto ? Math.min(now, Math.max(session.startedAt, session.deadlineAt)) : now;
  const seconds = Math.max(0, Math.floor((submittedAt - session.startedAt) / 1000));

  const graded = gradeSession(session, bank);
  const nextStats = interrupted
    ? state.questionStats || {}
    : updateQuestionStatsFromSession(state.questionStats || {}, session, graded, clock);

  const result = {
    sessionId: session.sessionId,
    mode: session.mode,
    isFullExam: session.isFullExam !== false && session.mode === 'exam',
    blueprintId: session.blueprintId || null,
    title: session.title,
    curriculumId: session.curriculumId,
    config: session.config,
    seed: session.seed || null,
    items: session.items,
    responses: { ...session.responses },
    marks: [...(session.marks || [])],
    startedAt: session.startedAt,
    deadlineAt: session.deadlineAt,
    date: now,
    seconds,
    autoSubmitted: Boolean(auto),
    interrupted: Boolean(interrupted),
    status: interrupted ? 'interrupted' : 'submitted',
    correct: graded.correct,
    incorrect: graded.incorrect,
    missing: graded.unanswered,
    selfAssessed: graded.selfAssessed,
    selfSummary: graded.selfSummary,
    gradedTotal: graded.gradedTotal,
    pointsEarned: graded.pointsEarned,
    maxPoints: graded.maxPoints,
    score: graded.score,
    accuracy: graded.accuracy,
    completion: graded.completion,
    breakdown: graded.breakdown,
  };

  const nextHistory = [result, ...(state.history || [])].slice(0, MAX_HISTORY_ITEMS);
  const nextSubmittedIds = [session.sessionId, ...(state.submittedSessionIds || [])].slice(0, 500);

  return {
    state: {
      ...state,
      activeSession: null,
      history: nextHistory,
      questionStats: nextStats,
      submittedSessionIds: nextSubmittedIds,
    },
    result,
    alreadySubmitted: false,
  };
}
