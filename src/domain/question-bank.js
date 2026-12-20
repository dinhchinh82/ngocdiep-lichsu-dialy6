/**
 * Unified question bank accessor and subject-authentic labels for Lịch sử & Địa lí 6 (HK I · KNTT).
 */

export const SUBJECT_LABELS = {
  lichsu: 'Phân môn Lịch sử',
  dialy: 'Phân môn Địa lí',
};

export const SUBJECT_SHORT = {
  lichsu: 'Lịch sử',
  dialy: 'Địa lí',
};

export const SKILL_LABELS = {
  lichsu_mcq: 'Lịch sử · Trắc nghiệm',
  lichsu_tf: 'Lịch sử · Đúng/Sai 4 ý',
  lichsu_essay: 'Lịch sử · Tự luận & Vận dụng',
  dialy_mcq: 'Địa lí · Trắc nghiệm',
  dialy_tf: 'Địa lí · Đúng/Sai 4 ý',
  dialy_essay: 'Địa lí · Tự luận & Thực hành',
};

export const SKILL_SHORT = {
  lichsu_mcq: 'Sử (TN)',
  lichsu_tf: 'Sử (Đ/S)',
  lichsu_essay: 'Sử (TL)',
  dialy_mcq: 'Địa (TN)',
  dialy_tf: 'Địa (Đ/S)',
  dialy_essay: 'Địa (TL)',
};

export const KIND_LABELS = {
  mcq: 'Trắc nghiệm 4 lựa chọn',
  tf: 'Đúng / Sai đơn',
  tf_group: 'Đúng / Sai 4 ý (GDPT 2018)',
  fill: 'Trả lời ngắn / Số liệu',
  reorder: 'Sắp xếp trình tự',
  self_assess: 'Tự luận (Rubric chấm chéo)',
};

export const SOURCE_LABELS = {
  outline: 'Đề cương gốc',
  mock01: 'Đề thử 1 (Chuẩn)',
  mock02: 'Đề thử 2 (Chuẩn)',
  mock03: 'Đề thử 3 (+10%)',
  mock04: 'Đề thử 4 (+10%)',
  mock05: 'Đề thử 5 (+20%)',
  mock06: 'Đề thử 6 (+20%)',
  supplemental: 'Bài luyện bổ trợ',
};

export const BASELINE_SOURCES = new Set(['outline']);
export const MOCK_SOURCES = new Set(['mock01', 'mock02', 'mock03', 'mock04', 'mock05', 'mock06']);

export function getQuestionSubject(q) {
  if (!q) return 'lichsu';
  if (q.subject) return q.subject;
  if (String(q.skill || '').startsWith('dialy')) return 'dialy';
  return 'lichsu';
}

export function createQuestionBank(bundle) {
  const {
    manifest,
    curriculum,
    topics,
    groups,
    flashcards,
    lessons,
    blueprints,
    exams,
    questions,
    pending = [],
  } = bundle;

  const allGraded = questions.filter((q) => q.status === 'reviewed');
  const outlineBaseline = allGraded.filter((q) => BASELINE_SOURCES.has(q.sourceId));
  const mockQuestions = allGraded.filter((q) => MOCK_SOURCES.has(q.sourceId));
  const supplemental = allGraded.filter((q) => q.sourceId === 'supplemental');

  const byId = Object.fromEntries(allGraded.map((q) => [q.id, q]));
  const groupsById = Object.fromEntries(groups.map((g) => [g.id, g]));
  const flashcardsById = Object.fromEntries(flashcards.map((f) => [f.id, f]));
  const unitsById = Object.fromEntries(curriculum.units.map((u) => [u.id, u]));
  const conceptsById = Object.fromEntries((topics.concepts || []).map((c) => [c.id, c]));
  const themesById = Object.fromEntries((topics.themes || []).map((t) => [t.id, t]));
  const blueprintsById = Object.fromEntries(blueprints.map((b) => [b.id, b]));
  const examsById = Object.fromEntries(exams.map((e) => [e.id, e]));
  const assetsById = Object.fromEntries((manifest.assets || []).map((a) => [a.id, a]));

  const resolveGroup = (q) => (q?.groupId ? groupsById[q.groupId] || null : null);
  const resolveImage = (q) => {
    const grp = resolveGroup(q);
    const ref = q?.imageRef || grp?.imageRef || null;
    return ref ? assetsById[ref] || null : null;
  };
  const resolveContext = (q) => {
    const grp = resolveGroup(q);
    return q?.inlineContext || grp?.text || '';
  };
  const getDisplayOptions = (q, optionOrder) => {
    const opts = q?.options || [];
    if (!Array.isArray(optionOrder) || optionOrder.length !== opts.length) return opts;
    const map = new Map(opts.map((o) => [o.id, o]));
    const ordered = optionOrder.map((id) => map.get(id)).filter(Boolean);
    return ordered.length === opts.length ? ordered : opts;
  };

  return {
    manifest,
    contentVersion: manifest.contentVersion || '1.0.0',
    curriculum,
    units: curriculum.units,
    unitsById,
    topics,
    conceptsById,
    themesById,
    groups,
    groupsById,
    flashcards,
    flashcardsById,
    lessons,
    blueprints,
    blueprintsById,
    exams,
    examsById,
    assets: manifest.assets || [],
    assetsById,
    allGraded,
    outlineBaseline,
    mockQuestions,
    supplemental,
    pending,
    byId,
    resolveGroup,
    resolveImage,
    resolveContext,
    getDisplayOptions,
  };
}
