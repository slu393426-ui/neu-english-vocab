import type {
  AppStateData,
  DailyActivity,
  ErrorCategory,
  MasteryStatus,
  MistakeLog,
  QuestionType,
  VocabEntry,
  WordProgress,
} from '../types/vocab';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysUntilExam(examDateStr: string, now: Date = new Date()): number {
  const parts = examDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 15;
  const examStart = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const diff = Math.ceil((examStart.getTime() - todayStart.getTime()) / DAY_MS);
  return Math.max(0, diff);
}

export function createEmptyProgress(wordId: string): WordProgress {
  return {
    wordId,
    status: 'unlearned',
    seenInStudy: false,
    firstStudiedAt: null,
    lastStudiedAt: null,
    lastTestedAt: null,
    nextReviewAt: null,
    attempts: 0,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    maxStreak: 0,
    avgResponseMs: 0,
    passedTypes: [],
    typeStats: {},
    bookmarked: false,
    inMistakeBook: false,
    activeMistake: false,
    mistakeLogs: [],
  };
}

export function getWordProgress(
  progressMap: Record<string, WordProgress>,
  wordId: string
): WordProgress {
  return progressMap[wordId] ?? createEmptyProgress(wordId);
}

/**
 * Evaluate mastery level strictly from objective performance data.
 * Never marks a word as 'mastered' from a single correct answer or from self-reported study alone.
 */
export function computeMasteryStatus(p: WordProgress, now: number = Date.now()): MasteryStatus {
  if (!p.seenInStudy && p.attempts === 0) {
    return 'unlearned';
  }

  if (p.attempts === 0) {
    return 'learning';
  }

  const accuracy = p.correctCount / p.attempts;
  const distinctPassedTypes = p.passedTypes.length;
  const spanHours =
    p.firstStudiedAt && p.lastTestedAt
      ? (p.lastTestedAt - p.firstStudiedAt) / HOUR_MS
      : 0;

  // Check for weak state first
  if (p.activeMistake && p.streak < 2) {
    return 'weak';
  }
  if (p.streak === 0 && p.wrongCount > 0) {
    return 'weak';
  }
  if (p.attempts >= 2 && accuracy < 0.65) {
    return 'weak';
  }
  if (p.wrongCount >= 2 && p.streak < 2) {
    return 'weak';
  }

  // Mastered requires multi-attempt, multi-type, high-accuracy, sustained stability
  const hasSpacedRetention = spanHours >= 4 || p.streak >= 4;
  const isFastEnough = p.avgResponseMs === 0 || p.avgResponseMs <= 12000;
  if (
    p.attempts >= 3 &&
    p.streak >= 3 &&
    accuracy >= 0.8 &&
    distinctPassedTypes >= 2 &&
    hasSpacedRetention &&
    isFastEnough &&
    !p.activeMistake
  ) {
    // Decay check: if severely overdue (> 5 days past nextReviewAt), downgrade to familiar
    if (p.nextReviewAt && now - p.nextReviewAt > 5 * DAY_MS) {
      return 'familiar';
    }
    return 'mastered';
  }

  // Familiar: at least 2 objective correct answers in a row or solid accuracy with >=2 attempts
  if (p.attempts >= 2 && p.streak >= 2 && accuracy >= 0.7) {
    return 'familiar';
  }
  if (p.attempts >= 3 && p.streak >= 1 && accuracy >= 0.75 && !p.activeMistake) {
    return 'familiar';
  }

  return 'learning';
}

/**
 * Short-term exam-compressed spaced repetition interval calculator (in ms).
 * Automatically compresses intervals as the Jan 7 exam date approaches.
 */
export function computeNextReviewIntervalMs(
  p: WordProgress,
  wasCorrect: boolean,
  responseMs: number,
  daysUntilExam: number
): number {
  if (!wasCorrect) {
    // Immediate short-term reinforcement (15 min)
    return 15 * 60 * 1000;
  }

  // Base intervals in hours for short-term sprint: 4h -> 14h -> 32h -> 60h -> 96h
  const baseHoursByStreak = [4, 4, 14, 32, 60, 96];
  const idx = Math.min(p.streak, baseHoursByStreak.length - 1);
  let hours = baseHoursByStreak[idx];

  // Hesitation penalty: slow correct recall (> 9s) shortens interval by 25%
  if (responseMs > 9000) {
    hours *= 0.75;
  }

  // Historical mistake penalty: previously missed words stay tighter until solidly mastered
  if (p.wrongCount > 0 && p.status !== 'mastered') {
    hours *= Math.max(0.55, 1 - p.wrongCount * 0.12);
  }

  // Mastered words with resolved mistake history get lower review frequency
  if (p.status === 'mastered') {
    hours = Math.max(hours, 72);
  }

  // Exam proximity compression: never schedule past exam when exam is soon
  if (daysUntilExam <= 2) {
    hours = Math.min(hours, 12);
  } else if (daysUntilExam <= 5) {
    hours = Math.min(hours, 28);
  } else if (daysUntilExam <= 10) {
    hours = Math.min(hours, 60);
  } else {
    hours = Math.min(hours, 96);
  }

  return Math.round(Math.max(1, hours) * HOUR_MS);
}

export function mapQuestionTypeToErrorCategory(qType: QuestionType): ErrorCategory {
  switch (qType) {
    case 'en2zh-mc':
    case 'en2zh-input':
    case 'zh2en-mc':
      return 'meaning';
    case 'zh2en-spell':
      return 'spelling';
    case 'context-mc':
      return 'context';
    case 'collocation-mc':
      return 'collocation';
    case 'wordform-mc':
      return 'wordform';
    case 'confusable-mc':
      return 'confusable';
  }
}

export function markWordStudied(
  prev: WordProgress,
  now: number = Date.now()
): WordProgress {
  const next: WordProgress = {
    ...prev,
    seenInStudy: true,
    firstStudiedAt: prev.firstStudiedAt ?? now,
    lastStudiedAt: now,
    nextReviewAt: prev.nextReviewAt ?? now + 2 * HOUR_MS,
  };
  next.status = computeMasteryStatus(next, now);
  return next;
}

export interface RecordAnswerInput {
  questionType: QuestionType;
  isCorrect: boolean;
  responseMs: number;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  daysUntilExam: number;
  now?: number;
}

export function recordTestOutcome(
  prev: WordProgress,
  input: RecordAnswerInput
): WordProgress {
  const now = input.now ?? Date.now();
  const attempts = prev.attempts + 1;
  const correctCount = prev.correctCount + (input.isCorrect ? 1 : 0);
  const wrongCount = prev.wrongCount + (input.isCorrect ? 0 : 1);
  const streak = input.isCorrect ? prev.streak + 1 : 0;
  const maxStreak = Math.max(prev.maxStreak, streak);

  const clampedMs = Math.min(Math.max(input.responseMs, 300), 60000);
  const avgResponseMs =
    prev.attempts === 0
      ? clampedMs
      : Math.round((prev.avgResponseMs * prev.attempts + clampedMs) / attempts);

  const prevTypeStat = prev.typeStats[input.questionType] ?? { attempts: 0, correct: 0 };
  const typeStats = {
    ...prev.typeStats,
    [input.questionType]: {
      attempts: prevTypeStat.attempts + 1,
      correct: prevTypeStat.correct + (input.isCorrect ? 1 : 0),
    },
  };

  const passedTypes =
    input.isCorrect && !prev.passedTypes.includes(input.questionType)
      ? [...prev.passedTypes, input.questionType]
      : prev.passedTypes;

  let mistakeLogs = prev.mistakeLogs;
  let inMistakeBook = prev.inMistakeBook;
  let activeMistake = prev.activeMistake;

  if (!input.isCorrect) {
    const newLog: MistakeLog = {
      timestamp: now,
      questionType: input.questionType,
      errorCategory: mapQuestionTypeToErrorCategory(input.questionType),
      prompt: input.prompt,
      userAnswer: input.userAnswer || '（未作答）',
      correctAnswer: input.correctAnswer,
    };
    mistakeLogs = [newLog, ...prev.mistakeLogs].slice(0, 30);
    inMistakeBook = true;
    activeMistake = true;
  } else if (activeMistake && streak >= 2) {
    // After 2 consecutive correct answers, clear activeMistake flag while keeping historical mistake logs
    activeMistake = false;
  }

  const next: WordProgress = {
    ...prev,
    seenInStudy: true,
    firstStudiedAt: prev.firstStudiedAt ?? now,
    lastStudiedAt: now,
    lastTestedAt: now,
    attempts,
    correctCount,
    wrongCount,
    streak,
    maxStreak,
    avgResponseMs,
    passedTypes,
    typeStats,
    inMistakeBook,
    activeMistake,
    mistakeLogs,
    status: prev.status,
    nextReviewAt: prev.nextReviewAt,
  };

  next.status = computeMasteryStatus(next, now);
  const intervalMs = computeNextReviewIntervalMs(
    next,
    input.isCorrect,
    clampedMs,
    input.daysUntilExam
  );
  next.nextReviewAt = now + intervalMs;
  return next;
}

/**
 * Re-grade a just-submitted answer manually (e.g. for input-type valid synonym).
 * Reverts the wrong attempt and applies a correct attempt cleanly.
 */
export function overrideLastAnswerToCorrect(
  beforeAnswer: WordProgress,
  input: Omit<RecordAnswerInput, 'isCorrect'>
): WordProgress {
  return recordTestOutcome(beforeAnswer, { ...input, isCorrect: true });
}

export function isDueForReview(p: WordProgress, now: number = Date.now()): boolean {
  if (p.status === 'unlearned') return false;
  if (p.status === 'weak' || p.activeMistake) return true;
  if (p.nextReviewAt === null) return true;
  return p.nextReviewAt <= now;
}

/**
 * Computes a numerical urgency score for smart review ordering.
 * Higher score = higher priority to review right now.
 */
export function computeReviewPriority(
  p: WordProgress,
  daysUntilExam: number,
  now: number = Date.now()
): number {
  let score = 0;

  if (p.status === 'weak' || p.activeMistake) score += 120;
  if (p.status === 'learning') score += 60;
  if (p.status === 'familiar') score += 25;
  if (p.status === 'mastered') score += 5;
  if (p.status === 'unlearned') score += 40;

  // Repeated error amplification
  score += Math.min(p.wrongCount * 22, 110);

  // Overdue urgency
  if (p.nextReviewAt !== null && p.nextReviewAt <= now) {
    const overdueHours = (now - p.nextReviewAt) / HOUR_MS;
    score += Math.min(40 + overdueHours * 2.5, 130);
  }

  // Slow response hesitancy boost
  if (p.avgResponseMs > 8000) {
    score += 15;
  }

  // Missing multi-type verification boost
  if (p.attempts > 0 && p.passedTypes.length < 2) {
    score += 14;
  }

  // Exam proximity boost for non-mastered words
  if (daysUntilExam <= 5 && p.status !== 'mastered') {
    score += 20;
  }

  return score;
}

export function getSmartReviewQueue(
  entries: VocabEntry[],
  progressMap: Record<string, WordProgress>,
  daysUntilExam: number,
  limit?: number
): VocabEntry[] {
  const now = Date.now();
  const scored = entries
    .map((entry) => {
      const p = getWordProgress(progressMap, entry.id);
      const due = isDueForReview(p, now);
      return {
        entry,
        due,
        score: computeReviewPriority(p, daysUntilExam, now),
      };
    })
    .filter((item) => item.due || getWordProgress(progressMap, item.entry.id).status === 'weak');

  scored.sort((a, b) => b.score - a.score);
  const result = scored.map((s) => s.entry);
  return limit ? result.slice(0, limit) : result;
}

export function touchDailyActivity(
  dailyMap: Record<string, DailyActivity>,
  patch: Partial<Omit<DailyActivity, 'date'>>,
  dateStr: string = getLocalDateString()
): Record<string, DailyActivity> {
  const existing: DailyActivity = dailyMap[dateStr] ?? {
    date: dateStr,
    studiedCount: 0,
    testedCount: 0,
    correctCount: 0,
    wrongCount: 0,
    studySeconds: 0,
    mockExamsCount: 0,
  };
  return {
    ...dailyMap,
    [dateStr]: {
      date: dateStr,
      studiedCount: existing.studiedCount + (patch.studiedCount ?? 0),
      testedCount: existing.testedCount + (patch.testedCount ?? 0),
      correctCount: existing.correctCount + (patch.correctCount ?? 0),
      wrongCount: existing.wrongCount + (patch.wrongCount ?? 0),
      studySeconds: existing.studySeconds + (patch.studySeconds ?? 0),
      mockExamsCount: existing.mockExamsCount + (patch.mockExamsCount ?? 0),
    },
  };
}

export function computeSummaryStats(
  entries: VocabEntry[],
  state: AppStateData
) {
  const now = Date.now();
  let unlearned = 0;
  let learning = 0;
  let weak = 0;
  let familiar = 0;
  let mastered = 0;
  let dueToday = 0;
  let mistakesActive = 0;
  let mistakesTotal = 0;

  for (const entry of entries) {
    const p = getWordProgress(state.progress, entry.id);
    const status = computeMasteryStatus(p, now);
    if (status === 'unlearned') unlearned++;
    else if (status === 'learning') learning++;
    else if (status === 'weak') weak++;
    else if (status === 'familiar') familiar++;
    else if (status === 'mastered') mastered++;

    if (isDueForReview(p, now)) dueToday++;
    if (p.activeMistake) mistakesActive++;
    if (p.inMistakeBook) mistakesTotal++;
  }

  return {
    total: entries.length,
    studied: entries.length - unlearned,
    unlearned,
    learning,
    weak,
    familiar,
    mastered,
    dueToday,
    mistakesActive,
    mistakesTotal,
  };
}
