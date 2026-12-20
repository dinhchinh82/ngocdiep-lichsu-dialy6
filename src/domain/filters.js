/**
 * Pure multi-dimensional filtering (AND across dimensions, OR within each dimension).
 */

import { stripHtml } from '../utils/sanitize.js';
import { seededShuffle } from '../utils/rng.js';
import { defaultClock } from '../utils/time.js';
import { getQuestionSubject } from './question-bank.js';

function normalizeArray(value) {
  if (!value || value === 'all') return null;
  const arr = Array.isArray(value) ? value.filter((v) => v && v !== 'all') : [value];
  return arr.length ? arr : null;
}

export function isQuestionSeen(qId, state) {
  const st = state?.questionStats?.[qId];
  return Boolean(st && st.attempts > 0);
}

export function isQuestionWrong(qId, state) {
  const st = state?.questionStats?.[qId];
  if (!st) return false;
  return Boolean(st.needsReview || st.lastResult === 'incorrect');
}

export function isQuestionDue(qId, state, clock = defaultClock) {
  const now = clock.now();
  const st = state?.questionStats?.[qId];
  if (!st) return false;
  return Boolean((st.nextReviewAt && st.nextReviewAt <= now) || st.needsReview);
}

export function filterQuestions(questions, criteria = {}, state = null, clock = defaultClock) {
  const subjects = normalizeArray(criteria.subjects ?? criteria.subject);
  const skills = normalizeArray(criteria.skills ?? criteria.skill);
  const unitIds = normalizeArray(criteria.unitIds ?? criteria.unitId);
  const topicIds = normalizeArray(criteria.topicIds ?? criteria.topicId);
  const sourceIds = normalizeArray(criteria.sourceIds ?? criteria.sourceId);
  const kinds = normalizeArray(criteria.kinds ?? criteria.kind);
  const difficulties = normalizeArray(criteria.difficulties ?? criteria.difficulty);
  const status = criteria.status && criteria.status !== 'all' ? criteria.status : null;
  const search = String(criteria.search ?? '').trim().toLowerCase();
  const includeSupplemental = criteria.includeSupplemental !== false;
  const examEligibleOnly = Boolean(criteria.examEligibleOnly);

  return questions.filter((q) => {
    if (q.status !== 'reviewed') return false;
    if (!includeSupplemental && q.sourceId === 'supplemental') return false;
    if (examEligibleOnly && !q.examEligible) return false;
    if (subjects && !subjects.includes(getQuestionSubject(q))) return false;
    if (skills && !skills.includes(q.skill)) return false;
    if (unitIds && !unitIds.some((u) => (q.unitIds || []).includes(u))) return false;
    if (topicIds && !topicIds.some((t) => (q.topicIds || []).includes(t))) return false;
    if (sourceIds) {
      const expanded = new Set(sourceIds);
      if (expanded.has('mock')) {
        ['mock01', 'mock02', 'mock03', 'mock04', 'mock05', 'mock06'].forEach((m) => expanded.add(m));
      }
      if (!expanded.has(q.sourceId)) return false;
    }
    if (kinds && !kinds.includes(q.kind)) return false;
    if (difficulties && !difficulties.includes(q.difficulty)) return false;

    if (status === 'unseen' && isQuestionSeen(q.id, state)) return false;
    if (status === 'wrong' && !isQuestionWrong(q.id, state)) return false;
    if (status === 'due' && !isQuestionDue(q.id, state, clock)) return false;

    if (search) {
      const haystack = [
        q.id,
        stripHtml(q.prompt),
        stripHtml(q.explanationVi),
        ...(q.options || []).map((o) => stripHtml(o.text)),
        ...(q.statements || []).map((st) => stripHtml(st.text)),
      ].join(' ').toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

export function selectPracticeQuestions(pool, options = {}, bank = null, rng = Math.random) {
  const {
    limit = 'all',
    randomize = true,
    preserveGroups = true,
  } = options;

  const uniquePool = [];
  const seen = new Set();
  for (const q of pool) {
    if (!seen.has(q.id)) {
      seen.add(q.id);
      uniquePool.push(q);
    }
  }

  if (uniquePool.length === 0) {
    return {
      questions: [],
      requested: limit === 'all' ? 0 : Number(limit),
      available: 0,
      actual: 0,
      reduced: false,
      groupCount: 0,
      notice: 'Không có câu hỏi phù hợp với bộ lọc hiện tại.',
    };
  }

  const countGroups = (list) => new Set(list.map((q) => q.groupId).filter(Boolean)).size;

  if (limit === 'all' || !Number.isFinite(Number(limit))) {
    const ordered = randomize ? shuffleRespectingGroups(uniquePool, preserveGroups, rng) : uniquePool;
    return {
      questions: ordered,
      requested: uniquePool.length,
      available: uniquePool.length,
      actual: ordered.length,
      reduced: false,
      groupCount: countGroups(ordered),
      notice: null,
    };
  }

  const req = Math.max(1, Math.floor(Number(limit)));
  if (uniquePool.length <= req) {
    const ordered = randomize ? shuffleRespectingGroups(uniquePool, preserveGroups, rng) : uniquePool;
    return {
      questions: ordered,
      requested: req,
      available: uniquePool.length,
      actual: ordered.length,
      reduced: uniquePool.length < req,
      groupCount: countGroups(ordered),
      notice: uniquePool.length < req
        ? `Chỉ có ${uniquePool.length} câu phù hợp (ít hơn mức ${req} câu yêu cầu). Hệ thống dùng toàn bộ ${uniquePool.length} câu, không lặp lại.`
        : null,
    };
  }

  let selected;
  if (preserveGroups && bank) {
    const poolIds = new Set(uniquePool.map((q) => q.id));
    const blocks = [];
    const grouped = new Map();
    for (const q of uniquePool) {
      if (q.groupId) {
        if (!grouped.has(q.groupId)) grouped.set(q.groupId, []);
        grouped.get(q.groupId).push(q);
      } else {
        blocks.push([q]);
      }
    }
    for (const [gid, qs] of grouped) {
      const grp = bank.groupsById[gid];
      if (grp) {
        const orderedGrp = grp.questionIds
          .filter((id) => poolIds.has(id))
          .map((id) => bank.byId[id])
          .filter(Boolean);
        if (orderedGrp.length) blocks.push(orderedGrp);
      } else {
        blocks.push(qs);
      }
    }
    const orderedBlocks = randomize ? seededShuffle(blocks, rng) : blocks;
    selected = [];
    for (const blk of orderedBlocks) {
      if (selected.length + blk.length <= req) {
        selected.push(...blk);
      }
      if (selected.length === req) break;
    }
    if (selected.length === 0) {
      selected = orderedBlocks[0];
    }
  } else {
    const list = randomize ? seededShuffle(uniquePool, rng) : uniquePool;
    selected = list.slice(0, req);
  }

  return {
    questions: selected,
    requested: req,
    available: uniquePool.length,
    actual: selected.length,
    reduced: selected.length < req,
    groupCount: countGroups(selected),
    notice: selected.length < req
      ? `Đã chọn ${selected.length} câu (giữ trọn vẹn ngữ cảnh tư liệu/lược đồ).`
      : null,
  };
}

function shuffleRespectingGroups(pool, preserveGroups, rng) {
  if (!preserveGroups) return seededShuffle(pool, rng);
  const blocks = [];
  const grouped = new Map();
  for (const q of pool) {
    if (q.groupId) {
      if (!grouped.has(q.groupId)) {
        const arr = [];
        grouped.set(q.groupId, arr);
        blocks.push(arr);
      }
      grouped.get(q.groupId).push(q);
    } else {
      blocks.push([q]);
    }
  }
  return seededShuffle(blocks, rng).flat();
}
