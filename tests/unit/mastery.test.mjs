import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyQuestionOutcome, updateFlashcardMastery } from '../../src/domain/mastery.js';

describe('Mastery & SRS tracking', () => {
  it('prevents double-counting the same sessionId via appliedSessionIds', () => {
    const clock = { now: () => 1_700_000_000_000 };
    const outcome = { status: 'correct', pointsEarned: 0.25, maxPoints: 0.25 };
    let stats = {};
    stats = applyQuestionOutcome(stats, 'ls-o-01', outcome, 'sess-A', 'practice', clock);
    stats = applyQuestionOutcome(stats, 'ls-o-01', outcome, 'sess-A', 'practice', clock);
    assert.equal(stats['ls-o-01'].attempts, 1);
    assert.equal(stats['ls-o-01'].correctCount, 1);
  });

  it('unanswered does NOT increment incorrectCount or attempts', () => {
    const clock = { now: () => 1_700_000_000_000 };
    const stats = applyQuestionOutcome({}, 'dl-o-01', { status: 'unanswered', pointsEarned: 0, maxPoints: 0.25 }, 'sess-1', 'exam', clock);
    assert.equal(stats['dl-o-01'].attempts, 0);
    assert.equal(stats['dl-o-01'].incorrectCount, 0);
    assert.equal(stats['dl-o-01'].unansweredCount, 1);
    assert.equal(stats['dl-o-01'].needsReview, true);
  });

  it('only clears needsReview after >=2 consecutive correct in >=2 distinct sessions', () => {
    let now = 1_700_000_000_000;
    const clock = { now: () => now };
    let stats = {};
    stats = applyQuestionOutcome(stats, 'dl-o-03', { status: 'incorrect', pointsEarned: 0, maxPoints: 0.25 }, 's1', 'practice', clock);
    assert.equal(stats['dl-o-03'].needsReview, true);

    now += 10000;
    stats = applyQuestionOutcome(stats, 'dl-o-03', { status: 'correct', pointsEarned: 0.25, maxPoints: 0.25 }, 's2', 'practice', clock);
    assert.equal(stats['dl-o-03'].needsReview, true, '1 correct session is not enough');

    now += 10000;
    stats = applyQuestionOutcome(stats, 'dl-o-03', { status: 'correct', pointsEarned: 0.25, maxPoints: 0.25 }, 's3', 'practice', clock);
    assert.equal(stats['dl-o-03'].needsReview, false, '2 distinct consecutive correct sessions clears needsReview');
  });

  it('progresses flashcard SRS ratings cleanly', () => {
    const clock = { now: () => 1_700_000_000_000 };
    let f = updateFlashcardMastery({}, 'fc-ls-01', 'good', clock);
    assert.equal(f['fc-ls-01'].status, 'review');
    f = updateFlashcardMastery(f, 'fc-ls-01', 'good', clock);
    f = updateFlashcardMastery(f, 'fc-ls-01', 'good', clock);
    assert.equal(f['fc-ls-01'].status, 'mastered');
  });
});
