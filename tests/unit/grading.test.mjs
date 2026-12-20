import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { gradeQuestion, gradeSession } from '../../src/domain/grading.js';
import { normalizeAnswer } from '../../src/utils/normalize.js';
import { sanitizeHtml } from '../../src/utils/sanitize.js';
import { loadBankFromDisk } from '../fixtures/load-bank.mjs';

const bank = loadBankFromDisk();

describe('Grading engine — all 6 question kinds', () => {
  it('grades mcq correctly and handles unanswered', () => {
    const q = bank.byId['ls-o-01'];
    assert.equal(gradeQuestion(q, 'ls-o-01:opt0').status, 'correct');
    assert.equal(gradeQuestion(q, 'ls-o-01:opt0').pointsEarned, 0.25);
    assert.equal(gradeQuestion(q, 'ls-o-01:opt1').status, 'incorrect');
    assert.equal(gradeQuestion(q, null).status, 'unanswered');
  });

  it('grades tf_group with GDPT 2018 progressive scoring curve (0/10/25/50/100%)', () => {
    const q = bank.byId['dl-o-tf1']; // a: false, b: true, c: true, d: false
    assert.equal(gradeQuestion(q, {}).status, 'unanswered');

    const r0 = gradeQuestion(q, { a: true, b: false, c: false, d: true });
    assert.equal(r0.correctSubCount, 0);
    assert.equal(r0.pointsEarned, 0);

    const r1 = gradeQuestion(q, { a: false, b: false, c: false, d: true });
    assert.equal(r1.correctSubCount, 1);
    assert.equal(r1.pointsEarned, 0.1);

    const r2 = gradeQuestion(q, { a: false, b: true, c: false, d: true });
    assert.equal(r2.correctSubCount, 2);
    assert.equal(r2.pointsEarned, 0.25);

    const r3 = gradeQuestion(q, { a: false, b: true, c: true, d: true });
    assert.equal(r3.correctSubCount, 3);
    assert.equal(r3.pointsEarned, 0.5);
    assert.equal(r3.status, 'incorrect');

    const r4 = gradeQuestion(q, { a: false, b: true, c: true, d: false });
    assert.equal(r4.correctSubCount, 4);
    assert.equal(r4.pointsEarned, 1.0);
    assert.equal(r4.status, 'correct');
  });

  it('grades fill preserving Vietnamese NFC diacritics and number-unit normalization', () => {
    const qText = bank.byId['sup-ls-fl-1']; // Biển Thước
    assert.equal(gradeQuestion(qText, '  biển thước ').status, 'correct');
    assert.equal(gradeQuestion(qText, 'Bien Thuoc').status, 'incorrect', 'Must NOT strip Vietnamese diacritics');

    const qNum = bank.byId['sup-dl-fl-2']; // 3400 km
    assert.equal(gradeQuestion(qNum, '3.400 km').status, 'correct');
    assert.equal(gradeQuestion(qNum, '3400km').status, 'correct');

    const qTemp = bank.byId['sup-dl-fl-3']; // 1000°C
    assert.equal(gradeQuestion(qTemp, '1000 oC').status, 'correct');
    assert.equal(gradeQuestion(qTemp, '1000°C').status, 'correct');

    assert.equal(normalizeAnswer('2,5 cm', 'number-unit'), normalizeAnswer('2.5cm', 'number-unit'));
    assert.equal(normalizeAnswer('m3', 'number-unit'), 'm³');
    // Verify japanese-kana mode distinction as well
    assert.notEqual(normalizeAnswer('きて', 'japanese-kana'), normalizeAnswer('きって', 'japanese-kana'));
    assert.notEqual(normalizeAnswer('おばさん', 'japanese-kana'), normalizeAnswer('おばあさん', 'japanese-kana'));
  });

  it('grades reorder sequences accurately', () => {
    const q = bank.byId['sup-dl-ro-1']; // t2 -> t3 -> t1
    assert.equal(gradeQuestion(q, ['t2', 't3', 't1']).status, 'correct');
    assert.equal(gradeQuestion(q, ['t1', 't3', 't2']).status, 'incorrect');
  });

  it('grades self_assess with maxPoints=0 and separates from auto score in gradeSession', () => {
    const q = bank.byId['ls-o-10'];
    const res = gradeQuestion(q, { text: 'Chữ La-tinh từ La Mã...', checked: [0, 1] });
    assert.equal(res.status, 'self_assess');
    assert.equal(res.maxPoints, 0);
    assert.equal(res.pointsEarned, 0);
    assert.equal(res.selfEstimatedPoints, 1.0);

    const essayOnlySession = {
      items: [{ questionId: 'ls-o-10' }],
      responses: { 'ls-o-10': { text: 'Bài làm thử', checked: [0, 1, 2] } },
    };
    const graded = gradeSession(essayOnlySession, bank);
    assert.equal(graded.gradedTotal, 0);
    assert.equal(graded.score, null);
    assert.equal(graded.selfAssessed, 1);
    assert.equal(graded.selfSummary.estimatedPoints, 1.5);
  });

  it('sanitizer wraps tables in .table-scroll and strips scripts/handlers', () => {
    const html = sanitizeHtml('<table><tr><td onclick="alert(1)">Vỏ</td></tr></table><script>evil()</script><sup>2</sup><ruby>漢<rt>かん</rt></ruby>');
    assert.ok(html.includes('<div class="table-scroll"><table>'));
    assert.ok(!html.includes('onclick'));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('<sup>2</sup>'));
    assert.ok(html.includes('<ruby>漢<rt>かん</rt></ruby>'));
  });
});
