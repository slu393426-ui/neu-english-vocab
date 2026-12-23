import assert from 'node:assert/strict';
import {
  computeMasteryStatus,
  computeNextReviewIntervalMs,
  createEmptyProgress,
  markWordStudied,
  overrideLastAnswerToCorrect,
  recordTestOutcome,
} from '../src/engine/srs';
import { gradeChineseMeaning, gradeEnglishSpelling } from '../src/engine/grader';
import { generateFinalMockExam, generateQuiz } from '../src/engine/quizGenerator';
import { exportBackupJson, parseBackupJson, createInitialState } from '../src/engine/storage';
import { VOCAB_LIST } from '../src/data/vocab';

function runTests() {
  console.log('Running NEU Vocab Engine Verification Suite...');
  console.log(`Loaded VOCAB_LIST size: ${VOCAB_LIST.length}`);

  // 1. SRS Mastery strictness: NEVER mastered on 1 correct answer or study-only
  let p = createEmptyProgress('test-word');
  assert.equal(p.status, 'unlearned');

  p = markWordStudied(p, 1000);
  assert.equal(p.status, 'learning', 'Study flip alone must stay learning');

  p = recordTestOutcome(p, {
    questionType: 'en2zh-mc',
    isCorrect: true,
    responseMs: 2500,
    prompt: 'test',
    userAnswer: '测试',
    correctAnswer: '测试',
    daysUntilExam: 15,
    now: 2000,
  });
  assert.notEqual(p.status, 'mastered', 'Single correct answer must NEVER become mastered');

  // 2. Wrong answer adds to mistake book & sets weak + short interval
  const beforeWrong = p;
  p = recordTestOutcome(p, {
    questionType: 'zh2en-spell',
    isCorrect: false,
    responseMs: 5000,
    prompt: '测试',
    userAnswer: 'tset',
    correctAnswer: 'test',
    daysUntilExam: 15,
    now: 3000,
  });
  assert.equal(p.status, 'weak', 'Wrong answer must mark word as weak');
  assert.equal(p.inMistakeBook, true);
  assert.equal(p.activeMistake, true);
  assert.equal(p.mistakeLogs.length, 1);

  // Manual override reverts mistake and marks correct
  const overridden = overrideLastAnswerToCorrect(beforeWrong, {
    questionType: 'zh2en-spell',
    responseMs: 5000,
    prompt: '测试',
    userAnswer: 'test',
    correctAnswer: 'test',
    daysUntilExam: 15,
    now: 3000,
  });
  assert.equal(overridden.activeMistake, false);
  assert.equal(overridden.streak, 2);

  // 3. Mastered requires >=3 attempts, >=3 streak, >=2 distinct types, spaced retention
  let m = createEmptyProgress('mastery-check');
  const t0 = 1_700_000_000_000;
  m = recordTestOutcome(m, {
    questionType: 'en2zh-mc',
    isCorrect: true,
    responseMs: 2200,
    prompt: 'p1',
    userAnswer: 'a',
    correctAnswer: 'a',
    daysUntilExam: 15,
    now: t0,
  });
  m = recordTestOutcome(m, {
    questionType: 'context-mc',
    isCorrect: true,
    responseMs: 2400,
    prompt: 'p2',
    userAnswer: 'a',
    correctAnswer: 'a',
    daysUntilExam: 15,
    now: t0 + 5 * 3600 * 1000,
  });
  assert.equal(m.status, 'familiar', '2 correct answers should be familiar, not mastered');

  m = recordTestOutcome(m, {
    questionType: 'zh2en-spell',
    isCorrect: true,
    responseMs: 3100,
    prompt: 'p3',
    userAnswer: 'a',
    correctAnswer: 'a',
    daysUntilExam: 15,
    now: t0 + 10 * 3600 * 1000,
  });
  assert.equal(computeMasteryStatus(m, t0 + 10 * 3600 * 1000), 'mastered');

  // 4. Exam proximity compression check
  const intervalFar = computeNextReviewIntervalMs(m, true, 2500, 15);
  const intervalNear = computeNextReviewIntervalMs(m, true, 2500, 2);
  assert.ok(intervalNear < intervalFar, 'Intervals must compress when exam is near');

  // 5. Spelling & Chinese meaning grader checks
  assert.equal(gradeEnglishSpelling('  Check-In ', 'check-in').isCorrect, true);
  assert.equal(gradeEnglishSpelling('check in', 'check-in').isCorrect, true);
  assert.equal(gradeEnglishSpelling('be saturated with', 'be/become saturated with').isCorrect, true);
  assert.equal(gradeEnglishSpelling('become saturated with', 'be/become saturated with').isCorrect, true);
  assert.equal(gradeEnglishSpelling('traveling', 'travelling').isCorrect, true);
  assert.equal(gradeEnglishSpelling('acqiure', 'acquire').isCorrect, false);

  const sampleEntry = VOCAB_LIST[0];
  if (sampleEntry) {
    assert.equal(gradeChineseMeaning(sampleEntry.meaning, sampleEntry).isCorrect, true);
    const ambiguous = gradeChineseMeaning('完全无关的意思测试', sampleEntry);
    assert.equal(ambiguous.isCorrect, false);
    assert.equal(ambiguous.needsManualReview, true, 'Non-matching Chinese answer should allow manual review');
  }

  // 6. Backup & Restore JSON roundtrip
  const st = createInitialState();
  st.progress['mastery-check'] = m;
  const json = exportBackupJson(st);
  const restored = parseBackupJson(json);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.state.progress['mastery-check'].streak, 3);
  }

  // 7. Quiz & Mock Exam generation checks (when vocab bank populated)
  if (VOCAB_LIST.length >= 100) {
    const modes = [
      'en2zh-mc',
      'en2zh-input',
      'zh2en-mc',
      'zh2en-spell',
      'context-mc',
      'collocation-mc',
      'wordform-mc',
      'confusable-mc',
      'mixed',
    ] as const;
    for (const mode of modes) {
      const qs = generateQuiz(
        VOCAB_LIST,
        {},
        { mode, units: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], scope: 'all', count: 15, timed: false },
        15
      );
      assert.equal(qs.length, 15, `Mode ${mode} should generate 15 questions`);
      for (const q of qs) {
        if (q.inputMode === 'choice') {
          assert.equal(q.options?.length, 4, `Mode ${mode} choice must have 4 options`);
          assert.equal(new Set(q.options).size, 4, `Mode ${mode} choices must be distinct`);
          assert.ok(q.correctIndex !== undefined && q.correctIndex >= 0 && q.correctIndex < 4);
        }
      }
    }

    const mock = generateFinalMockExam(VOCAB_LIST, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(mock.length, 20, 'Mock exam must generate exactly 20 questions');
    assert.equal(new Set(mock.map((q) => q.wordId)).size, 20, 'Mock exam must have 20 distinct target words');
    for (const q of mock) {
      assert.ok(q.contextSentence?.includes('______'), `Mock exam question ${q.wordId} must contain blank`);
      assert.equal(q.options?.length, 4);
    }
    console.log('All 9 quiz modes + 20-question Mock Exam verified against full textbook bank!');
  }

  console.log('ALL ENGINE TESTS PASSED 100%!');
}

runTests();
