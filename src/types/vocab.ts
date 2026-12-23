export type GlossaryType = 'reading' | 'listening';

export type SyllabusLevel = 'higher' | 'highest' | 'extra' | null;

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | null;

export interface VocabSource {
  glossary: GlossaryType;
  unit: number;
  section: string; // e.g. 'Text A', 'Text B', 'Text C', 'Lesson 1', 'Lesson 2'
  bookPage: number;
  orderInSection: number;
  meaningBook: string;
  posBook: string;
  ipaBook: string;
  cefr: CefrLevel;
  syllabusLevel: SyllabusLevel;
}

export interface CollocationItem {
  en: string;
  zh: string;
}

export interface WordFormItem {
  form: string;
  pos: string;
  meaning: string;
}

export interface ConfusableItem {
  word: string;
  pos?: string;
  meaning: string;
  diff: string;
}

export interface ExampleSentence {
  en: string;
  zh: string;
  /** Exact substring inside `en` to replace with `______` in context MCQs */
  blankTarget?: string;
}

export interface MemoryAid {
  roots?: string;
  tip: string;
}

export interface VocabEntry {
  id: string;
  term: string;
  category: 'word' | 'phrase';
  pos: string;
  ipaUk: string;
  ipaUs: string;
  meaning: string;
  textbookFocus: string;
  cefr: CefrLevel;
  syllabusLevel: SyllabusLevel;
  primaryUnit: number;
  units: number[];
  sources: VocabSource[];
  // Auxiliary teaching knowledge (strictly separated from tested vocabulary targets)
  collocations: CollocationItem[];
  memory: MemoryAid;
  wordForms: WordFormItem[];
  confusables: ConfusableItem[];
  examples: ExampleSentence[];
}

export interface UnitMeta {
  unit: number;
  title: string;
  zhTitle: string;
  bookPage: number;
}

export type MasteryStatus =
  | 'unlearned'
  | 'learning'
  | 'weak'
  | 'familiar'
  | 'mastered';

export type QuestionType =
  | 'en2zh-mc'
  | 'en2zh-input'
  | 'zh2en-mc'
  | 'zh2en-spell'
  | 'context-mc'
  | 'collocation-mc'
  | 'wordform-mc'
  | 'confusable-mc';

export type QuizMode = QuestionType | 'mixed';

export type ErrorCategory =
  | 'meaning'
  | 'spelling'
  | 'context'
  | 'collocation'
  | 'wordform'
  | 'confusable';

export interface QuestionTypeStat {
  attempts: number;
  correct: number;
}

export interface MistakeLog {
  timestamp: number;
  questionType: QuestionType;
  errorCategory: ErrorCategory;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  note?: string;
}

export interface WordProgress {
  wordId: string;
  status: MasteryStatus;
  seenInStudy: boolean;
  firstStudiedAt: number | null;
  lastStudiedAt: number | null;
  lastTestedAt: number | null;
  nextReviewAt: number | null;
  attempts: number;
  correctCount: number;
  wrongCount: number;
  streak: number;
  maxStreak: number;
  avgResponseMs: number;
  /** Distinct question types answered correctly at least once */
  passedTypes: QuestionType[];
  typeStats: Partial<Record<QuestionType, QuestionTypeStat>>;
  bookmarked: boolean;
  /** True when word has been added to mistake book (stays true as history; activeMistake tracks unresolved) */
  inMistakeBook: boolean;
  activeMistake: boolean;
  mistakeLogs: MistakeLog[];
}

export interface DailyActivity {
  date: string; // YYYY-MM-DD local date
  studiedCount: number;
  testedCount: number;
  correctCount: number;
  wrongCount: number;
  studySeconds: number;
  mockExamsCount: number;
}

export interface MockExamQuestionRecord {
  wordId: string;
  term: string;
  unit: number;
  prompt: string;
  options: string[];
  correctIndex: number;
  selectedIndex: number | null;
  isCorrect: boolean;
  explanation: string;
}

export interface MockExamRecord {
  id: string;
  startedAt: number;
  finishedAt: number;
  durationSeconds: number;
  totalQuestions: number;
  score: number;
  accuracy: number;
  autoSubmitted: boolean;
  unitScope: number[];
  questions: MockExamQuestionRecord[];
}

export interface UserSettings {
  theme: 'system' | 'light' | 'dark';
  accent: 'us' | 'uk';
  examDate: string; // YYYY-MM-DD, default '2027-01-07'
  autoPlayAudio: boolean;
  defaultHideMeaning: boolean;
  glossaryFilter: 'all' | 'reading' | 'listening';
}

export interface AppStateData {
  schemaVersion: number;
  updatedAt: number;
  settings: UserSettings;
  progress: Record<string, WordProgress>;
  daily: Record<string, DailyActivity>;
  mockExams: MockExamRecord[];
  lastStudyUnit: number;
  lastStudyIndex: number;
}
