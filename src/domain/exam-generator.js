/**
 * Exam builders: Fixed 6-tier Exams (60 min, 10 pts = 5 Sử + 5 Địa),
 * Blueprint Generator (preserving atomic groups), and Subject Mini Tests.
 */

import { createRng, seededShuffle, randomSeedString } from '../utils/rng.js';
import { filterQuestions, isQuestionSeen } from './filters.js';

function makeItems(questions, options = {}) {
  const { shuffleOptions = false, rng = Math.random, sectionSkillById = null } = options;
  return questions.map((q) => {
    let optionOrder = null;
    if (shuffleOptions && q.kind === 'mcq' && Array.isArray(q.options) && q.options.length > 2) {
      optionOrder = seededShuffle(q.options.map((o) => o.id), rng);
    }
    return {
      questionId: q.id,
      revision: q.revision || 1,
      optionOrder,
      sectionSkill: sectionSkillById?.get(q.id) || q.skill,
    };
  });
}

export function buildFixedExam(examId, bank) {
  const def = bank.examsById[examId];
  if (!def) return { ok: false, error: `Không tìm thấy đề thi: ${examId}` };
  const questions = def.orderedQuestionIds.map((id) => bank.byId[id]).filter(Boolean);
  if (questions.length !== def.orderedQuestionIds.length) {
    return { ok: false, error: `Đề thi ${examId} bị thiếu câu hỏi trong ngân hàng.` };
  }
  const bp = bank.blueprintsById[def.blueprintId];
  return {
    ok: true,
    title: def.title,
    mode: 'exam',
    isFullExam: true,
    blueprintId: def.blueprintId,
    examId: def.id,
    durationSeconds: bp?.durationSeconds || 3600,
    totalScore: bp?.totalScore || 10,
    items: makeItems(questions, { shuffleOptions: false }),
    seed: null,
  };
}

function buildAtomicBlocks(pool, bank) {
  const poolSet = new Set(pool.map((q) => q.id));
  const seenGroups = new Set();
  const blocks = [];

  for (const q of pool) {
    if (q.groupId) {
      if (seenGroups.has(q.groupId)) continue;
      seenGroups.add(q.groupId);
      const grp = bank.groupsById[q.groupId];
      if (!grp) continue;
      const allPresent = grp.questionIds.every((qid) => poolSet.has(qid));
      if (!allPresent) continue;
      const members = grp.questionIds.map((qid) => bank.byId[qid]).filter(Boolean);
      const mediaOk = members.every((m) => !m.imageRef || Boolean(bank.assetsById[m.imageRef]));
      if (!mediaOk) continue;
      const skills = new Set(members.map((m) => m.skill));
      if (skills.size > 1) continue;
      blocks.push({
        id: grp.id,
        groupId: grp.id,
        questions: members,
        size: members.length,
        isGroup: true,
      });
    } else {
      const mediaOk = !q.imageRef || Boolean(bank.assetsById[q.imageRef]);
      if (!mediaOk) continue;
      blocks.push({
        id: q.id,
        groupId: null,
        questions: [q],
        size: 1,
        isGroup: false,
      });
    }
  }
  return blocks;
}

function pickExactBlocks(blocks, targetCount, rng, state = null, prioritizeUnseen = false) {
  const scored = blocks.map((blk) => {
    const unseenCount = state && prioritizeUnseen
      ? blk.questions.filter((q) => !isQuestionSeen(q.id, state)).length
      : 0;
    return { blk, unseenRatio: unseenCount / blk.size, tie: rng() };
  });

  if (prioritizeUnseen && state) {
    scored.sort((a, b) => (b.unseenRatio - a.unseenRatio) || (b.tie - a.tie));
  } else {
    scored.sort((a, b) => b.tie - a.tie);
  }

  const ordered = scored.map((s) => s.blk);
  const totalAvailable = ordered.reduce((sum, b) => sum + b.size, 0);
  if (totalAvailable < targetCount) return null;

  const suffixSum = new Array(ordered.length + 1).fill(0);
  for (let i = ordered.length - 1; i >= 0; i--) {
    suffixSum[i] = suffixSum[i + 1] + ordered[i].size;
  }

  const dead = new Set();
  const chosen = [];
  let nodes = 0;
  const MAX_NODES = 25000;

  function dfs(idx, remaining) {
    if (remaining === 0) return true;
    if (idx >= ordered.length || remaining < 0) return false;
    if (suffixSum[idx] < remaining) return false;
    if (++nodes > MAX_NODES) return false;

    const key = `${idx}:${remaining}`;
    if (dead.has(key)) return false;

    const blk = ordered[idx];
    if (blk.size <= remaining) {
      chosen.push(blk);
      if (dfs(idx + 1, remaining - blk.size)) return true;
      chosen.pop();
    }
    if (dfs(idx + 1, remaining)) return true;

    dead.add(key);
    return false;
  }

  return dfs(0, targetCount) ? chosen : null;
}

export function generateBlueprintExam(config = {}, bank, state = null) {
  const {
    blueprintId = 'term1-lsdl6-60m',
    filters = {},
    seed = null,
    shuffleOptions = true,
    prioritizeUnseen = true,
  } = config;

  const blueprint = bank.blueprintsById[blueprintId];
  if (!blueprint) {
    return { ok: false, error: `Không tìm thấy cấu trúc đề: ${blueprintId}`, shortages: [] };
  }

  const actualSeed = seed && String(seed).trim() ? String(seed).trim() : randomSeedString('lsdl');
  const rng = createRng(actualSeed);

  const baseEligible = filterQuestions(
    bank.allGraded,
    {
      ...filters,
      includeSupplemental: false,
      examEligibleOnly: true,
      kinds: ['mcq', 'tf', 'tf_group'],
    },
    state
  );

  const selectedQuestions = [];
  const usedIds = new Set();
  const shortages = [];
  const sectionMap = {};
  const sectionSkillById = new Map();

  for (const sec of blueprint.sections) {
    const secPool = baseEligible.filter((q) => q.skill === sec.skill && !usedIds.has(q.id));
    const blocks = buildAtomicBlocks(secPool, bank);
    const availableCount = blocks.reduce((sum, b) => sum + b.size, 0);

    if (availableCount < sec.count) {
      shortages.push({
        skill: sec.skill,
        label: sec.label || sec.skill,
        required: sec.count,
        available: availableCount,
        reason: `Chỉ có ${availableCount}/${sec.count} câu đủ điều kiện theo bộ lọc hiện tại.`,
      });
      continue;
    }

    const pickedBlocks = pickExactBlocks(blocks, sec.count, rng, state, prioritizeUnseen);
    if (!pickedBlocks) {
      shortages.push({
        skill: sec.skill,
        label: sec.label || sec.skill,
        required: sec.count,
        available: availableCount,
        reason: `Các nhóm câu hỏi không thể ghép vừa đúng ${sec.count} câu.`,
      });
      continue;
    }

    const secQs = pickedBlocks.flatMap((b) => b.questions);
    sectionMap[sec.skill] = secQs.map((q) => q.id);
    for (const q of secQs) {
      usedIds.add(q.id);
      sectionSkillById.set(q.id, sec.skill);
      selectedQuestions.push(q);
    }
  }

  if (shortages.length > 0) {
    return {
      ok: false,
      seed: actualSeed,
      blueprintId,
      error: `Không đủ ngân hàng câu hỏi để sinh đề đúng cấu trúc ${blueprint.title}.`,
      shortages,
    };
  }

  const expectedTotal = blueprint.sections.reduce((s, x) => s + x.count, 0);
  if (selectedQuestions.length !== expectedTotal || usedIds.size !== expectedTotal) {
    return {
      ok: false,
      seed: actualSeed,
      blueprintId,
      error: 'Kiểm tra đầu ra sinh đề thất bại (số câu hoặc trùng lặp).',
      shortages,
    };
  }

  return {
    ok: true,
    title: `${blueprint.shortTitle || 'Đề sinh tự động'} (${actualSeed})`,
    mode: blueprint.isFullExam === false ? 'mini_test' : 'exam',
    isFullExam: blueprint.isFullExam !== false,
    blueprintId,
    seed: actualSeed,
    durationSeconds: blueprint.durationSeconds,
    totalScore: blueprint.totalScore,
    totalQuestions: expectedTotal,
    sectionMap,
    items: makeItems(selectedQuestions, { shuffleOptions, rng, sectionSkillById }),
  };
}

export function buildCustomMiniTest({ title, questions, durationMinutes = 30, shuffleOptions = false, seed = null }) {
  if (!Array.isArray(questions) || !questions.length) {
    return { ok: false, error: 'Không có câu hỏi nào để tạo mini test.' };
  }
  const actualSeed = seed || randomSeedString('mini');
  const rng = createRng(actualSeed);
  const durationSeconds = durationMinutes && Number(durationMinutes) > 0 ? Number(durationMinutes) * 60 : null;
  return {
    ok: true,
    title: title || `Mini test (${questions.length} câu)`,
    mode: 'mini_test',
    isFullExam: false,
    blueprintId: null,
    seed: actualSeed,
    durationSeconds,
    totalScore: 10,
    items: makeItems(questions, { shuffleOptions, rng }),
  };
}
