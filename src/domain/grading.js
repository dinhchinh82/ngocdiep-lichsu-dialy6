/**
 * Pure grading engine supporting all 6 question kinds:
 * mcq, tf, tf_group (GDPT 2018 progressive scoring), fill, reorder, self_assess.
 */

import { normalizeAnswer } from '../utils/normalize.js';
import { stripHtml } from '../utils/sanitize.js';
import { getQuestionSubject } from './question-bank.js';

export const DEFAULT_TF_GROUP_CURVE = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };

export function formatOptionText(question, optId) {
  const opts = question?.options || [];
  const idx = opts.findIndex((o) => o.id === optId);
  if (idx < 0) return 'Bỏ trống';
  const opt = opts[idx];
  if (opts.length === 2) return opt.text;
  return `${String.fromCharCode(65 + idx)}. ${opt.text}`;
}

export function getExpectedSummary(question) {
  if (!question?.answerSpec) return '';
  const spec = question.answerSpec;
  if (spec.type === 'choice') {
    const parts = spec.acceptedOptionIds.map((id) => formatOptionText(question, id));
    return parts.length > 1 ? `${parts[0]} (hoặc ${parts.slice(1).join(' / ')})` : (parts[0] || '');
  }
  if (spec.type === 'tf-group') {
    return (question.statements || [])
      .map((st) => `${st.id}) ${spec.answers[st.id] ? 'Đúng' : 'Sai'}`)
      .join(' · ');
  }
  if (spec.type === 'text') {
    return spec.accepted.join(' / ');
  }
  if (spec.type === 'sequence') {
    const tokMap = new Map((question.tokens || []).map((t) => [t.id, t.text]));
    return spec.acceptedSequences
      .map((seq) => seq.map((id) => tokMap.get(id) || id).join(' → '))
      .join(' / ');
  }
  if (spec.type === 'self-assessment') {
    return 'Tự đánh giá theo rubric & gợi ý đáp án SGK';
  }
  return '';
}

export function isResponseEmpty(question, userResponse) {
  if (userResponse === null || userResponse === undefined) return true;
  const type = question?.answerSpec?.type;
  if (type === 'choice') {
    return typeof userResponse !== 'string' || !userResponse.length;
  }
  if (type === 'tf-group') {
    if (!userResponse || typeof userResponse !== 'object') return true;
    return !(question.statements || []).some((st) => typeof userResponse[st.id] === 'boolean');
  }
  if (type === 'text') {
    return typeof userResponse !== 'string' || !userResponse.trim().length;
  }
  if (type === 'sequence') {
    return !Array.isArray(userResponse) || !userResponse.length;
  }
  if (type === 'self-assessment') {
    return !userResponse || (!String(userResponse.text || '').trim() && !(userResponse.checked || []).length);
  }
  return true;
}

export function isTfGroupComplete(question, userResponse) {
  if (!question || question.kind !== 'tf_group' || !userResponse || typeof userResponse !== 'object') return false;
  return (question.statements || []).every((st) => typeof userResponse[st.id] === 'boolean');
}

export function gradeQuestion(question, userResponse) {
  if (!question || !question.answerSpec) {
    return {
      status: 'invalid',
      pointsEarned: 0,
      maxPoints: 0,
      expectedSummary: '',
      explanationVi: '',
    };
  }

  const spec = question.answerSpec;
  const maxPoints = Number.isFinite(question.maxPoints) ? question.maxPoints : 0.25;

  if (spec.type === 'self-assessment') {
    const checklist = spec.checklist || [];
    const checked = Array.isArray(userResponse?.checked) ? userResponse.checked : [];
    const suggestedMaxPoints = Number(spec.suggestedMaxPoints) || checklist.reduce((s, c) => s + (Number(c.hintPoints) || 0), 0);
    const selfEstimatedPoints = checked.reduce((sum, idx) => {
      const item = checklist[idx];
      return sum + (Number(item?.hintPoints) || 0);
    }, 0);
    return {
      status: 'self_assess',
      pointsEarned: 0,
      maxPoints: 0,
      suggestedMaxPoints: Math.round(suggestedMaxPoints * 100) / 100,
      selfEstimatedPoints: Math.round(selfEstimatedPoints * 100) / 100,
      checkedCount: checked.length,
      checklistTotal: checklist.length,
      hasWrittenText: Boolean(String(userResponse?.text || '').trim()),
      expectedSummary: 'Tự đánh giá theo rubric (không tính vào điểm tự động)',
      explanationVi: question.explanationVi || '',
    };
  }

  if (isResponseEmpty(question, userResponse)) {
    return {
      status: 'unanswered',
      pointsEarned: 0,
      maxPoints,
      expectedSummary: getExpectedSummary(question),
      explanationVi: question.explanationVi || '',
    };
  }

  if (spec.type === 'choice') {
    const validOptionIds = new Set((question.options || []).map((o) => o.id));
    if (typeof userResponse !== 'string' || !validOptionIds.has(userResponse)) {
      return {
        status: 'invalid',
        pointsEarned: 0,
        maxPoints,
        expectedSummary: getExpectedSummary(question),
        explanationVi: question.explanationVi || '',
      };
    }
    const ok = spec.acceptedOptionIds.includes(userResponse);
    return {
      status: ok ? 'correct' : 'incorrect',
      pointsEarned: ok ? maxPoints : 0,
      maxPoints,
      expectedSummary: getExpectedSummary(question),
      explanationVi: question.explanationVi || '',
    };
  }

  if (spec.type === 'tf-group') {
    if (!userResponse || typeof userResponse !== 'object') {
      return {
        status: 'invalid',
        pointsEarned: 0,
        maxPoints,
        expectedSummary: getExpectedSummary(question),
        explanationVi: question.explanationVi || '',
      };
    }
    const statements = question.statements || [];
    const subResults = {};
    let correctSubCount = 0;
    for (const st of statements) {
      const expected = Boolean(spec.answers[st.id]);
      const actual = userResponse[st.id];
      const ok = typeof actual === 'boolean' && actual === expected;
      if (ok) correctSubCount++;
      subResults[st.id] = { expected, actual: typeof actual === 'boolean' ? actual : null, ok };
    }
    const curve = spec.scoringCurve || DEFAULT_TF_GROUP_CURVE;
    const ratio = Number(curve[String(correctSubCount)] ?? curve[correctSubCount] ?? 0);
    const pointsEarned = Math.round(maxPoints * ratio * 1000) / 1000;
    const allCorrect = correctSubCount === statements.length;
    return {
      status: allCorrect ? 'correct' : 'incorrect',
      pointsEarned,
      maxPoints,
      correctSubCount,
      totalSubCount: statements.length,
      subResults,
      expectedSummary: getExpectedSummary(question),
      explanationVi: question.explanationVi || '',
    };
  }

  if (spec.type === 'text') {
    if (typeof userResponse !== 'string') {
      return { status: 'invalid', pointsEarned: 0, maxPoints, expectedSummary: getExpectedSummary(question), explanationVi: question.explanationVi || '' };
    }
    const normUser = normalizeAnswer(userResponse, spec.normalization);
    const ok = spec.accepted.some((acc) => normalizeAnswer(acc, spec.normalization) === normUser);
    return {
      status: ok ? 'correct' : 'incorrect',
      pointsEarned: ok ? maxPoints : 0,
      maxPoints,
      expectedSummary: getExpectedSummary(question),
      explanationVi: question.explanationVi || '',
    };
  }

  if (spec.type === 'sequence') {
    if (!Array.isArray(userResponse)) {
      return { status: 'invalid', pointsEarned: 0, maxPoints, expectedSummary: getExpectedSummary(question), explanationVi: question.explanationVi || '' };
    }
    const validTokenIds = new Set((question.tokens || []).map((t) => t.id));
    if (userResponse.some((id) => !validTokenIds.has(id))) {
      return { status: 'invalid', pointsEarned: 0, maxPoints, expectedSummary: getExpectedSummary(question), explanationVi: question.explanationVi || '' };
    }
    const ok = spec.acceptedSequences.some(
      (seq) => seq.length === userResponse.length && seq.every((id, idx) => id === userResponse[idx])
    );
    return {
      status: ok ? 'correct' : 'incorrect',
      pointsEarned: ok ? maxPoints : 0,
      maxPoints,
      expectedSummary: getExpectedSummary(question),
      explanationVi: question.explanationVi || '',
    };
  }

  return {
    status: 'invalid',
    pointsEarned: 0,
    maxPoints: 0,
    expectedSummary: '',
    explanationVi: '',
  };
}

export function formatUserResponse(question, userResponse) {
  if (isResponseEmpty(question, userResponse)) return 'Bỏ trống';
  const spec = question.answerSpec;
  if (spec.type === 'choice') return formatOptionText(question, userResponse);
  if (spec.type === 'tf-group') {
    return (question.statements || [])
      .map((st) => {
        const val = userResponse?.[st.id];
        const label = val === true ? 'Đúng' : val === false ? 'Sai' : 'Trống';
        return `${st.id}) ${label}`;
      })
      .join(' · ');
  }
  if (spec.type === 'text') return String(userResponse);
  if (spec.type === 'sequence') {
    const tokMap = new Map((question.tokens || []).map((t) => [t.id, t.text]));
    return userResponse.map((id) => tokMap.get(id) || id).join(' → ');
  }
  if (spec.type === 'self-assessment') {
    const checked = (userResponse.checked || []).length;
    const total = (spec.checklist || []).length;
    const text = String(userResponse.text || '').trim();
    return text ? `${text} (Tự đánh giá: ${checked}/${total} tiêu chí)` : `Tự đánh giá: ${checked}/${total} tiêu chí`;
  }
  return stripHtml(String(userResponse));
}

function addBucket(map, key, outcome) {
  if (!map[key]) {
    map[key] = { correct: 0, incorrect: 0, unanswered: 0, total: 0, pointsEarned: 0, maxPoints: 0 };
  }
  map[key].total++;
  map[key].pointsEarned = Math.round((map[key].pointsEarned + outcome.pointsEarned) * 1000) / 1000;
  map[key].maxPoints = Math.round((map[key].maxPoints + outcome.maxPoints) * 1000) / 1000;
  if (outcome.status === 'correct') map[key].correct++;
  else if (outcome.status === 'incorrect' || outcome.status === 'invalid') map[key].incorrect++;
  else if (outcome.status === 'unanswered') map[key].unanswered++;
}

export function gradeSession(session, bank) {
  const items = session?.items || [];
  const responses = session?.responses || {};

  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  let selfAssessed = 0;
  let selfWrittenCount = 0;
  let selfCheckedCriteria = 0;
  let selfTotalCriteria = 0;
  let selfEstimatedPoints = 0;
  let selfSuggestedMaxPoints = 0;
  let invalid = 0;
  let gradedTotal = 0;
  let pointsEarned = 0;
  let maxPoints = 0;

  const bySkill = {};
  const bySubject = {};
  const byUnit = {};
  const itemResults = {};

  for (const item of items) {
    const q = bank.byId[item.questionId];
    if (!q) continue;
    const outcome = gradeQuestion(q, responses[item.questionId]);
    itemResults[item.questionId] = outcome;

    if (outcome.status === 'self_assess') {
      selfAssessed++;
      if (outcome.hasWrittenText) selfWrittenCount++;
      selfCheckedCriteria += outcome.checkedCount || 0;
      selfTotalCriteria += outcome.checklistTotal || 0;
      selfEstimatedPoints += outcome.selfEstimatedPoints || 0;
      selfSuggestedMaxPoints += outcome.suggestedMaxPoints || 0;
      continue;
    }

    gradedTotal++;
    pointsEarned += outcome.pointsEarned;
    maxPoints += outcome.maxPoints;

    if (outcome.status === 'correct') correct++;
    else if (outcome.status === 'incorrect') incorrect++;
    else if (outcome.status === 'invalid') invalid++;
    else if (outcome.status === 'unanswered') unanswered++;

    addBucket(bySkill, q.skill, outcome);
    addBucket(bySubject, getQuestionSubject(q), outcome);
    for (const uid of q.unitIds || []) {
      addBucket(byUnit, uid, outcome);
    }
  }

  const score = maxPoints > 0
    ? Math.min(10, Math.max(0, Math.round(((10 * pointsEarned) / maxPoints) * 100) / 100))
    : null;
  const attempted = correct + incorrect + invalid;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 1000) / 10 : null;
  const completion = gradedTotal > 0 ? Math.round((attempted / gradedTotal) * 1000) / 10 : 0;

  return {
    correct,
    incorrect: incorrect + invalid,
    unanswered,
    selfAssessed,
    selfSummary: {
      total: selfAssessed,
      writtenCount: selfWrittenCount,
      checkedCriteria: selfCheckedCriteria,
      totalCriteria: selfTotalCriteria,
      estimatedPoints: Math.round(selfEstimatedPoints * 100) / 100,
      suggestedMaxPoints: Math.round(selfSuggestedMaxPoints * 100) / 100,
    },
    gradedTotal,
    totalItems: items.length,
    pointsEarned: Math.round(pointsEarned * 1000) / 1000,
    maxPoints: Math.round(maxPoints * 1000) / 1000,
    score,
    accuracy,
    completion,
    breakdown: {
      bySkill,
      bySubject,
      byUnit,
    },
    itemResults,
  };
}
