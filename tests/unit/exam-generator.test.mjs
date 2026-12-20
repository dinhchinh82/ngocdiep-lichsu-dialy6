import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildFixedExam, generateBlueprintExam } from '../../src/domain/exam-generator.js';
import { loadBankFromDisk } from '../fixtures/load-bank.mjs';

const bank = loadBankFromDisk();

describe('Exam generator — 100 seeds & 6 progressive fixed exams', () => {
  it('generates 100 valid 28-question combined exams across 100 seeds with zero duplicates & intact groups', () => {
    for (let i = 0; i < 100; i++) {
      const built = generateBlueprintExam({
        blueprintId: 'term1-lsdl6-60m',
        seed: `seed-test-${i}`,
        shuffleOptions: true,
      }, bank);
      assert.equal(built.ok, true, `Seed ${i} failed: ${built.error}`);
      assert.equal(built.items.length, 28);
      assert.equal(built.durationSeconds, 3600);
      const ids = built.items.map((it) => it.questionId);
      assert.equal(new Set(ids).size, 28, `Duplicate IDs on seed ${i}`);

      const idSet = new Set(ids);
      let points = 0;
      for (const qid of ids) {
        const q = bank.byId[qid];
        assert.ok(q && q.examEligible, `Non-examEligible question ${qid}`);
        points += q.maxPoints;
        if (q.groupId) {
          const grp = bank.groupsById[q.groupId];
          for (const memberId of grp.questionIds) {
            assert.ok(idSet.has(memberId), `Group ${q.groupId} broken on seed ${i}`);
          }
        }
      }
      assert.equal(Math.round(points * 100) / 100, 10.0);
    }
  });

  it('verifies all 6 fixed exams match blueprint & progressive difficulty tiers', () => {
    assert.equal(bank.exams.length, 6);
    for (const ex of bank.exams) {
      const built = buildFixedExam(ex.id, bank);
      assert.equal(built.ok, true);
      assert.equal(built.items.length, 28);
      const hardCount = built.items.filter((it) => {
        const d = bank.byId[it.questionId].difficulty;
        return d === 'medium' || d === 'advanced';
      }).length;
      const ratio = hardCount / built.items.length;
      if (ex.difficultyTier === 'plus10') {
        assert.ok(ratio >= 0.34 && ratio <= 0.38, `${ex.id} plus10 ratio=${ratio}`);
      } else if (ex.difficultyTier === 'plus20') {
        assert.ok(ratio >= 0.44 && ratio <= 0.50, `${ex.id} plus20 ratio=${ratio}`);
      }
    }
  });

  it('honestly reports shortage instead of silently lowering quotas', () => {
    const res = generateBlueprintExam({
      blueprintId: 'term1-lsdl6-60m',
      filters: { sourceId: 'outline' },
      seed: 'shortage-check',
    }, bank);
    assert.equal(res.ok, false);
    assert.ok(res.shortages.length > 0);
  });
});
