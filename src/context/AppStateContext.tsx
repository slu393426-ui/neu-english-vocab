import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AppStateData,
  MockExamRecord,
  QuestionType,
  UserSettings,
  WordProgress,
} from '../types/vocab';
import {
  createInitialState,
  exportBackupJson,
  loadAppState,
  parseBackupJson,
  saveAppState,
} from '../engine/storage';
import {
  getDaysUntilExam,
  getWordProgress,
  markWordStudied,
  overrideLastAnswerToCorrect,
  recordTestOutcome,
  touchDailyActivity,
} from '../engine/srs';

interface SubmitAnswerPayload {
  wordId: string;
  questionType: QuestionType;
  isCorrect: boolean;
  responseMs: number;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
}

interface AppStateContextValue {
  state: AppStateData;
  resolvedTheme: 'light' | 'dark';
  daysUntilExam: number;
  toast: string | null;
  showToast: (msg: string) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  markStudied: (wordId: string, unit?: number, index?: number) => void;
  setLastStudyPosition: (unit: number, index: number) => void;
  toggleBookmark: (wordId: string) => void;
  recordQuizAnswer: (payload: SubmitAnswerPayload) => WordProgress;
  overrideAnswerToCorrect: (beforeProgress: WordProgress, payload: Omit<SubmitAnswerPayload, 'isCorrect'>) => void;
  recordMockExam: (record: MockExamRecord) => void;
  exportData: () => string;
  importData: (jsonStr: string) => { ok: boolean; error?: string };
  resetAllData: () => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppStateData>(() => loadAppState());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    state.settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : state.settings.theme;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const daysUntilExam = useMemo(
    () => getDaysUntilExam(state.settings.examDate),
    [state.settings.examDate]
  );

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const markStudied = useCallback((wordId: string, unit?: number, index?: number) => {
    setState((prev) => {
      const curr = getWordProgress(prev.progress, wordId);
      const wasUnseen = !curr.seenInStudy;
      const updated = markWordStudied(curr);
      return {
        ...prev,
        progress: { ...prev.progress, [wordId]: updated },
        daily: wasUnseen
          ? touchDailyActivity(prev.daily, { studiedCount: 1, studySeconds: 12 })
          : prev.daily,
        lastStudyUnit: unit ?? prev.lastStudyUnit,
        lastStudyIndex: index ?? prev.lastStudyIndex,
      };
    });
  }, []);

  const setLastStudyPosition = useCallback((unit: number, index: number) => {
    setState((prev) => ({
      ...prev,
      lastStudyUnit: unit,
      lastStudyIndex: index,
    }));
  }, []);

  const toggleBookmark = useCallback((wordId: string) => {
    setState((prev) => {
      const curr = getWordProgress(prev.progress, wordId);
      return {
        ...prev,
        progress: {
          ...prev.progress,
          [wordId]: { ...curr, bookmarked: !curr.bookmarked },
        },
      };
    });
  }, []);

  const recordQuizAnswer = useCallback(
    (payload: SubmitAnswerPayload): WordProgress => {
      let snapshotBefore = getWordProgress(state.progress, payload.wordId);
      setState((prev) => {
        const before = getWordProgress(prev.progress, payload.wordId);
        snapshotBefore = before;
        const after = recordTestOutcome(before, {
          questionType: payload.questionType,
          isCorrect: payload.isCorrect,
          responseMs: payload.responseMs,
          prompt: payload.prompt,
          userAnswer: payload.userAnswer,
          correctAnswer: payload.correctAnswer,
          daysUntilExam: getDaysUntilExam(prev.settings.examDate),
        });
        return {
          ...prev,
          progress: { ...prev.progress, [payload.wordId]: after },
          daily: touchDailyActivity(prev.daily, {
            testedCount: 1,
            correctCount: payload.isCorrect ? 1 : 0,
            wrongCount: payload.isCorrect ? 0 : 1,
            studySeconds: Math.max(3, Math.round(payload.responseMs / 1000)),
          }),
        };
      });
      return snapshotBefore;
    },
    [state.progress]
  );

  const overrideAnswerToCorrect = useCallback(
    (beforeProgress: WordProgress, payload: Omit<SubmitAnswerPayload, 'isCorrect'>) => {
      setState((prev) => {
        const corrected = overrideLastAnswerToCorrect(beforeProgress, {
          questionType: payload.questionType,
          responseMs: payload.responseMs,
          prompt: payload.prompt,
          userAnswer: payload.userAnswer,
          correctAnswer: payload.correctAnswer,
          daysUntilExam: getDaysUntilExam(prev.settings.examDate),
        });
        return {
          ...prev,
          progress: { ...prev.progress, [payload.wordId]: corrected },
          daily: touchDailyActivity(prev.daily, {
            correctCount: 1,
            wrongCount: -1,
          }),
        };
      });
      showToast('已手动复核为正确，并同步更新掌握度与错词本');
    },
    [showToast]
  );

  const recordMockExam = useCallback((record: MockExamRecord) => {
    setState((prev) => {
      const days = getDaysUntilExam(prev.settings.examDate);
      const nextProgress = { ...prev.progress };
      let correctCount = 0;
      let wrongCount = 0;

      for (const q of record.questions) {
        const before = getWordProgress(nextProgress, q.wordId);
        const userAns = q.selectedIndex !== null ? q.options[q.selectedIndex] ?? '' : '（未作答）';
        const correctAns = q.options[q.correctIndex] ?? q.term;
        nextProgress[q.wordId] = recordTestOutcome(before, {
          questionType: 'context-mc',
          isCorrect: q.isCorrect,
          responseMs: Math.round((record.durationSeconds * 1000) / Math.max(record.totalQuestions, 1)),
          prompt: q.prompt,
          userAnswer: userAns,
          correctAnswer: correctAns,
          daysUntilExam: days,
          now: record.finishedAt,
        });
        if (q.isCorrect) correctCount++;
        else wrongCount++;
      }

      return {
        ...prev,
        progress: nextProgress,
        mockExams: [record, ...prev.mockExams].slice(0, 50),
        daily: touchDailyActivity(prev.daily, {
          testedCount: record.totalQuestions,
          correctCount,
          wrongCount,
          studySeconds: record.durationSeconds,
          mockExamsCount: 1,
        }),
      };
    });
  }, []);

  const exportData = useCallback(() => exportBackupJson(state), [state]);

  const importData = useCallback(
    (jsonStr: string) => {
      const parsed = parseBackupJson(jsonStr);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      setState(parsed.state);
      showToast('学习记录已成功恢复');
      return { ok: true };
    },
    [showToast]
  );

  const resetAllData = useCallback(() => {
    setState(createInitialState());
    showToast('已重置所有本地学习记录');
  }, [showToast]);

  return (
    <AppStateContext.Provider
      value={{
        state,
        resolvedTheme,
        daysUntilExam,
        toast,
        showToast,
        updateSettings,
        markStudied,
        setLastStudyPosition,
        toggleBookmark,
        recordQuizAnswer,
        overrideAnswerToCorrect,
        recordMockExam,
        exportData,
        importData,
        resetAllData,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
