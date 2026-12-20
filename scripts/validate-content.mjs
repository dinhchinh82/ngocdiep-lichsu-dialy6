/**
 * Tier 1 Content Integrity & Security Validator for ngocdiep-lichsu-dialy6.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const errors = [];
const warnings = [];
const fail = (msg) => errors.push(msg);

const readJson = (rel) => {
  const full = path.join(ROOT, rel.replace(/^\.\//, ''));
  if (!fs.existsSync(full)) {
    fail(`Missing required JSON file: ${rel}`);
    return null;
  }
  return JSON.parse(fs.readFileSync(full, 'utf8'));
};

const normOpt = (s) => String(s ?? '').normalize('NFC').replace(/<[^>]*>/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

const manifest = readJson('data/manifest.json');
if (!manifest) {
  console.error('Fatal errors:\n' + errors.join('\n'));
  process.exit(1);
}

const curriculum = readJson(manifest.files.curriculum);
const topics = readJson(manifest.files.topics);
const groups = readJson(manifest.files.groups);
const flashcards = readJson(manifest.files.flashcards);
const lessons = readJson(manifest.files.lessons);
const blueprints = readJson(manifest.files.blueprints);
const exams = readJson(manifest.files.exams);
const pending = readJson(manifest.files.pending);

const allQuestions = [];
for (const qFile of manifest.files.questions) {
  const arr = readJson(qFile);
  if (Array.isArray(arr)) allQuestions.push(...arr);
}

// 1. Assets SHA-256 & relative path check
const assetById = new Map();
for (const asset of manifest.assets || []) {
  if (assetById.has(asset.id)) fail(`Duplicate asset id: ${asset.id}`);
  assetById.set(asset.id, asset);
  if (!asset.path.startsWith('./')) fail(`Asset path must start with './': ${asset.path}`);
  const full = path.join(ROOT, asset.path.replace(/^\.\//, ''));
  if (!fs.existsSync(full)) {
    fail(`Missing asset file on disk: ${asset.path}`);
    continue;
  }
  const buf = fs.readFileSync(full);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (buf.length !== asset.bytes) fail(`Asset bytes mismatch for ${asset.id}: ${buf.length} != ${asset.bytes}`);
  if (sha !== asset.sha256) fail(`Asset SHA-256 mismatch for ${asset.id}`);
}
if (manifest.assets.length !== 4) fail(`Expected 4 SVG figure assets, got ${manifest.assets.length}`);

// 2. Question integrity, uniqueness, dangling refs, 6 kinds, sanitizer check
const qById = new Map();
const validUnits = new Set((curriculum?.units || []).map((u) => u.id));
const validThemes = new Set((topics?.themes || []).map((t) => t.id));
const validGroups = new Map((groups || []).map((g) => [g.id, g]));
const validSkills = new Set(['lichsu_mcq', 'lichsu_tf', 'lichsu_essay', 'dialy_mcq', 'dialy_tf', 'dialy_essay']);
const validNorms = new Set(['exact', 'casefold-trim', 'sentence-basic', 'number-unit', 'japanese-kana']);
const ALLOWED_HTML = new Set(['b', 'strong', 'i', 'em', 'u', 'sup', 'sub', 'br', 'p', 'ul', 'ol', 'li', 'span', 'code', 'pre', 'ruby', 'rt', 'rp', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'caption']);

function checkSafeHtml(str, loc) {
  const text = String(str ?? '');
  if (/<(script|iframe|object|embed|style)\b/i.test(text)) fail(`Dangerous HTML tag found in ${loc}`);
  if (/\son[a-z]+\s*=/i.test(text)) fail(`Inline event handler found in ${loc}`);
  if (/javascript:/i.test(text)) fail(`javascript: URI found in ${loc}`);
  const tagRe = /<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g;
  let m;
  while ((m = tagRe.exec(text)) !== null) {
    if (!ALLOWED_HTML.has(m[1].toLowerCase())) {
      fail(`Disallowed HTML tag <${m[1]}> in ${loc}`);
    }
  }
}

for (const q of allQuestions) {
  if (!q.id || typeof q.id !== 'string') fail('Question missing id');
  if (qById.has(q.id)) fail(`Duplicate question id: ${q.id}`);
  qById.set(q.id, q);

  if (!validSkills.has(q.skill)) fail(`Invalid skill '${q.skill}' on ${q.id}`);
  if (q.status !== 'reviewed') fail(`Non-reviewed question '${q.id}' in graded pool`);
  if (!q.provenance?.origin) fail(`Missing provenance.origin on ${q.id}`);
  if (!q.explanationVi || !String(q.explanationVi).trim()) fail(`Missing explanationVi on ${q.id}`);

  checkSafeHtml(q.prompt, `${q.id}.prompt`);
  checkSafeHtml(q.explanationVi, `${q.id}.explanationVi`);
  if (q.modelAnswer) checkSafeHtml(q.modelAnswer, `${q.id}.modelAnswer`);

  for (const uid of q.unitIds || []) {
    if (!validUnits.has(uid)) fail(`Dangling unitId '${uid}' on ${q.id}`);
  }
  for (const tid of q.topicIds || []) {
    if (!validThemes.has(tid)) fail(`Dangling topicId '${tid}' on ${q.id}`);
  }
  if (q.groupId && !validGroups.has(q.groupId)) fail(`Dangling groupId '${q.groupId}' on ${q.id}`);
  if (q.imageRef && !assetById.has(q.imageRef)) fail(`Dangling imageRef '${q.imageRef}' on ${q.id}`);

  if (q.kind === 'mcq' || q.kind === 'tf') {
    if (!Array.isArray(q.options) || q.options.length < 2) {
      fail(`Choice question ${q.id} must have >=2 options`);
    } else {
      const optIds = new Set();
      const optTexts = new Set();
      for (const o of q.options) {
        if (!o.id) fail(`Option missing id on ${q.id}`);
        if (optIds.has(o.id)) fail(`Duplicate option id '${o.id}' on ${q.id}`);
        optIds.add(o.id);
        const nt = normOpt(o.text);
        if (optTexts.has(nt)) fail(`Duplicate normalized option text '${o.text}' on ${q.id}`);
        optTexts.add(nt);
        checkSafeHtml(o.text, `${q.id}.option.${o.id}`);
      }
      if (q.answerSpec?.type !== 'choice' || !Array.isArray(q.answerSpec.acceptedOptionIds) || !q.answerSpec.acceptedOptionIds.length) {
        fail(`Invalid choice answerSpec on ${q.id}`);
      } else {
        for (const aid of q.answerSpec.acceptedOptionIds) {
          if (!optIds.has(aid)) fail(`acceptedOptionId '${aid}' missing in ${q.id}`);
        }
      }
    }
  } else if (q.kind === 'tf_group') {
    if (!Array.isArray(q.statements) || q.statements.length !== 4) {
      fail(`tf_group ${q.id} must have exactly 4 statements`);
    }
    if (q.answerSpec?.type !== 'tf-group' || !q.answerSpec.answers) {
      fail(`tf_group ${q.id} invalid answerSpec`);
    } else {
      for (const st of q.statements || []) {
        if (typeof q.answerSpec.answers[st.id] !== 'boolean') {
          fail(`tf_group ${q.id} missing boolean answer for '${st.id}'`);
        }
        checkSafeHtml(st.text, `${q.id}.statement.${st.id}`);
      }
    }
  } else if (q.kind === 'fill') {
    if (!Array.isArray(q.answerSpec?.accepted) || !q.answerSpec.accepted.length) {
      fail(`fill ${q.id} must have non-empty accepted[]`);
    }
    if (!validNorms.has(q.answerSpec?.normalization)) {
      fail(`fill ${q.id} invalid normalization '${q.answerSpec?.normalization}'`);
    }
  } else if (q.kind === 'reorder') {
    if (!Array.isArray(q.tokens) || q.tokens.length < 2) fail(`reorder ${q.id} must have >=2 tokens`);
    const tids = new Set((q.tokens || []).map((t) => t.id));
    for (const seq of q.answerSpec?.acceptedSequences || []) {
      for (const tid of seq) {
        if (!tids.has(tid)) fail(`reorder ${q.id} references unknown token '${tid}'`);
      }
    }
  } else if (q.kind === 'self_assess') {
    if (q.examEligible !== false) fail(`self_assess ${q.id} must have examEligible=false`);
    if (q.maxPoints !== 0) fail(`self_assess ${q.id} must have maxPoints=0`);
  } else {
    fail(`Unknown kind '${q.kind}' on ${q.id}`);
  }
}

// 3. Pending isolation
for (const pq of pending || []) {
  if (qById.has(pq.id)) fail(`Pending question ${pq.id} collides with graded pool`);
  if (pq.examEligible !== false) fail(`Pending question ${pq.id} must have examEligible=false`);
}

// 4. Baseline preservation & counts
const outlineQs = allQuestions.filter((q) => q.sourceId === 'outline');
if (outlineQs.length !== 36) fail(`Expected 36 outline baseline questions (10 History + 26 Geography), got ${outlineQs.length}`);
const mockQs = allQuestions.filter((q) => /^mock0[1-6]$/.test(q.sourceId));
if (mockQs.length !== 168) fail(`Expected 168 mock questions (6 × 28), got ${mockQs.length}`);

// 5. Groups integrity
const seenGroupIds = new Set();
for (const g of groups || []) {
  if (seenGroupIds.has(g.id)) fail(`Duplicate group id: ${g.id}`);
  seenGroupIds.add(g.id);
  checkSafeHtml(g.text, `group.${g.id}.text`);
  if (g.imageRef && !assetById.has(g.imageRef)) fail(`Group ${g.id} dangling imageRef ${g.imageRef}`);
  for (const qid of g.questionIds || []) {
    const q = qById.get(qid);
    if (!q) fail(`Group ${g.id} references missing question ${qid}`);
    else if (q.groupId !== g.id) fail(`Question ${qid} groupId != ${g.id}`);
  }
}

// 6. Flashcards integrity
const seenCardIds = new Set();
for (const f of flashcards || []) {
  if (seenCardIds.has(f.id)) fail(`Duplicate flashcard id: ${f.id}`);
  seenCardIds.add(f.id);
  for (const uid of f.unitIds || []) {
    if (!validUnits.has(uid)) fail(`Flashcard ${f.id} dangling unitId ${uid}`);
  }
}

// 7. Fixed exams, blueprint, and difficulty tier ratios
const bp = (blueprints || []).find((b) => b.id === 'term1-lsdl6-60m');
if (!bp) fail('Missing blueprint term1-lsdl6-60m');
if ((exams || []).length !== 6) fail(`Expected 6 fixed exams, got ${(exams || []).length}`);

for (const exam of exams || []) {
  if (exam.orderedQuestionIds.length !== 28) fail(`Exam ${exam.id} expected 28 questions, got ${exam.orderedQuestionIds.length}`);
  if (new Set(exam.orderedQuestionIds).size !== 28) fail(`Exam ${exam.id} has duplicate question IDs`);
  const secCounts = {};
  let hardOrMed = 0;
  let totalPoints = 0;
  for (const qid of exam.orderedQuestionIds) {
    const q = qById.get(qid);
    if (!q) { fail(`Exam ${exam.id} missing question ${qid}`); continue; }
    if (!q.examEligible) fail(`Exam ${exam.id} includes non-examEligible question ${qid}`);
    secCounts[q.skill] = (secCounts[q.skill] || 0) + 1;
    if (q.difficulty === 'medium' || q.difficulty === 'advanced') hardOrMed++;
    totalPoints += q.maxPoints;
  }
  if (Math.abs(totalPoints - 10) > 0.001) fail(`Exam ${exam.id} totalPoints=${totalPoints} != 10`);
  for (const sec of bp.sections) {
    if (secCounts[sec.skill] !== sec.count) fail(`Exam ${exam.id} section ${sec.skill}=${secCounts[sec.skill]} != ${sec.count}`);
  }
  const ratio = hardOrMed / exam.orderedQuestionIds.length;
  if (exam.difficultyTier === 'plus10' && (ratio < 0.32 || ratio > 0.40)) {
    fail(`Exam ${exam.id} (plus10) medium+advanced ratio ${(ratio * 100).toFixed(1)}% outside 32–40%`);
  }
  if (exam.difficultyTier === 'plus20' && (ratio < 0.42 || ratio > 0.52)) {
    fail(`Exam ${exam.id} (plus20) medium+advanced ratio ${(ratio * 100).toFixed(1)}% outside 42–52%`);
  }
}

// 8. Subpath safety scan across src/ and index.html (forbid /data/, /assets/, history.pushState)
function walkFiles(dir) {
  const res = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) res.push(...walkFiles(full));
    else res.push(full);
  }
  return res;
}
for (const file of [path.join(ROOT, 'index.html'), ...walkFiles(path.join(ROOT, 'src'))]) {
  const txt = fs.readFileSync(file, 'utf8');
  if (/['"`]\/(data|assets|src)\//.test(txt)) fail(`Root-relative path found in ${path.relative(ROOT, file)}`);
  if (/history\.pushState/.test(txt)) fail(`history.pushState found in ${path.relative(ROOT, file)}`);
  if (/chip-english6-v[12]/.test(txt)) fail(`Forbidden English storage key found in ${path.relative(ROOT, file)}`);
}

if (warnings.length) console.warn('Warnings:\n' + warnings.map((w) => '  - ' + w).join('\n'));
if (errors.length) {
  console.error('Validation FAILED:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}

console.log('Validation PASSED!');
console.log(`  Outline baseline : ${outlineQs.length} (10 History + 26 Geography)`);
console.log(`  Mock exams 1-6   : ${mockQs.length} (6 exams × 28q · 10.0 pts each)`);
console.log(`  Supplemental     : ${allQuestions.filter((q) => q.sourceId === 'supplemental').length} (reorder + fill)`);
console.log(`  Pending excluded : ${pending.length}`);
console.log(`  Groups           : ${groups.length}`);
console.log(`  Flashcards       : ${flashcards.length}`);
console.log(`  Verified SVG art : ${manifest.assets.length} (SHA-256 matched)`);
console.log(`  Unit guides      : ${(lessons.unitGuides || []).length} · Timeline: ${(lessons.timeline || []).length}`);
