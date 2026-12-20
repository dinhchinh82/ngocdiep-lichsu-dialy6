import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSession, isPracticeQuestionLocked, recordAnswer, submitSession, isSessionExpired } from '../../src/domain/session.js';
import { createEmptyState } from '../../src/storage/migration.js';
import { loadBankFromDisk } from '../fixtures/load-bank.mjs';

const bank = loadBankFromDisk();

describe('Session lifecycle & lockedIds guards', () => {
  it('never locks reorder or tf_group drafts early before explicit submit in practice mode', () => {
    let now = 1_700_000_000_000;
    const clock = { now: () => now };
    const session = createSession({
      mode: 'practice',
      title: 'Test drafts',
      items: [
        { questionId: 'sup-dl-ro-1' },
        { questionId: 'dl-o-tf1' },
        { questionId: 'dl-o-tl4a' },
      ],
    }, clock);

    // Partial drafts saved without lockedIds
    session.responses['sup-dl-ro-1'] = ['t2'];
    session.responses['dl-o-tf1'] = { a: false };
    session.responses['dl-o-tl4a'] = { text: 'Nháp tự luận', checked: [0] };

    assert.equal(isPracticeQuestionLocked(session, bank.byId['sup-dl-ro-1']), false);
    assert.equal(isPracticeQuestionLocked(session, bank.byId['dl-o-tf1']), false);
    assert.equal(isPracticeQuestionLocked(session, bank.byId['dl-o-tl4a']), false);

    // Explicitly submit tf_group via recordAnswer -> NOW locks
    let state = { ...createEmptyState('1.0.0'), activeSession: session };
    const r = recordAnswer(state, 'dl-o-tf1', { a: false, b: true, c: true, d: false }, bank, clock);
    assert.equal(r.changed, true);
    assert.equal(isPracticeQuestionLocked(r.state.activeSession, bank.byId['dl-o-tf1']), true);

    // Self-assess stays unlocked even after recordAnswer
    const rEssay = recordAnswer(r.state, 'dl-o-tl4a', { text: 'Bản mới', checked: [0, 1] }, bank, clock);
    assert.equal(isPracticeQuestionLocked(rEssay.state.activeSession, bank.byId['dl-o-tl4a']), false);
  });

  it('submitSession is strictly idempotent (double submit & deadline expiry write exactly 1 history entry)', () => {
    let now = 1_700_000_000_000;
    const clock = { now: () => now };
    const session = createSession({
      mode: 'exam',
      title: 'Đề thi 60 phút',
      durationSeconds: 3600,
      items: [{ questionId: 'ls-o-01' }, { questionId: 'dl-o-01' }],
    }, clock);
    let state = { ...createEmptyState('1.0.0'), activeSession: session };
    state = recordAnswer(state, 'ls-o-01', 'ls-o-01:opt0', bank, clock).state;

    // Advance past deadline
    now += 4_000_000;
    assert.equal(isSessionExpired(state.activeSession, clock), true);

    const sub1 = submitSession(state, bank, { auto: true }, clock);
    assert.equal(sub1.alreadySubmitted, false);
    assert.equal(sub1.state.history.length, 1);
    assert.equal(sub1.state.activeSession, null);

    // Simulate duplicate submit with stale reference
    const sub2 = submitSession({ ...sub1.state, activeSession: session }, bank, { auto: false }, clock);
    assert.equal(sub2.alreadySubmitted, true);
    assert.equal(sub2.state.history.length, 1);
  });
});
