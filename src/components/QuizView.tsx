import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { VOCAB_LIST } from '../data/vocab';
import { UNITS } from '../data/vocab/units';
import {
  buildQuestionForEntry,
  generateQuiz,
  type QuizConfig,
  type QuizQuestion,
} from '../engine/quizGenerator';
import {
  buildErrorAdvice,
  gradeChineseMeaning,
  gradeEnglishSpelling,
} from '../engine/grader';
import { formatDuration, QUIZ_MODE_LIST } from '../utils/labels';
import { speakText } from '../utils/speech';
import type { QuizMode, VocabEntry, WordProgress } from '../types/vocab';

interface QuizPreset {
  unit?: number;
  scope?: QuizConfig['scope'];
  mode?: QuizMode;
  autoStart?: boolean;
  specificWords?: VocabEntry[];
}

interface QuizViewProps {
  preset?: QuizPreset | null;
  onConsumePreset?: () => void;
  onStartMockExam: () => void;
  onJumpToWord: (wordId: string) => void;
}

interface AnsweredRecord {
  question: QuizQuestion;
  userAnswer: string;
  isCorrect: boolean;
  needsManualReview: boolean;
  gradeReason: string;
  manuallyOverridden: boolean;
  responseMs: number;
  beforeProgress: WordProgress;
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];

export const QuizView: React.FC<QuizViewProps> = ({
  preset,
  onConsumePreset,
  onStartMockExam,
  onJumpToWord,
}) => {
  const { state, daysUntilExam, recordQuizAnswer, overrideAnswerToCorrect, showToast } =
    useAppState();

  // Setup state
  const [selectedMode, setSelectedMode] = useState<QuizMode>('mixed');
  const [selectedUnits, setSelectedUnits] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [scope, setScope] = useState<QuizConfig['scope']>('all');
  const [count, setCount] = useState<number>(15);
  const [timed, setTimed] = useState<boolean>(false);

  // Active quiz state
  const [phase, setPhase] = useState<'setup' | 'running' | 'summary'>('setup');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [currentAnswer, setCurrentAnswer] = useState<AnsweredRecord | null>(null);
  const [history, setHistory] = useState<AnsweredRecord[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const questionStartRef = useRef<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const launchQuestions = (qs: QuizQuestion[], isTimed: boolean, totalSec: number) => {
    if (qs.length === 0) {
      showToast('当前筛选条件下没有可生成的题目，请放宽单元或范围筛选');
      return;
    }
    setQuestions(qs);
    setCurrentIdx(0);
    setTextInput('');
    setCurrentAnswer(null);
    setHistory([]);
    setSecondsLeft(isTimed ? totalSec : 0);
    questionStartRef.current = Date.now();
    setPhase('running');
  };

  // Handle incoming presets (e.g. from Home, Study quick-test, Mistakes targeted drill)
  useEffect(() => {
    if (!preset) return;
    if (preset.specificWords && preset.specificWords.length > 0) {
      const qs: QuizQuestion[] = [];
      let i = 0;
      const modes: Array<'context-mc' | 'zh2en-spell' | 'en2zh-mc' | 'collocation-mc'> = [
        'context-mc',
        'zh2en-spell',
        'en2zh-mc',
        'collocation-mc',
      ];
      for (const word of preset.specificWords) {
        const chosenType = preset.mode && preset.mode !== 'mixed' ? preset.mode : modes[i % modes.length];
        const q =
          buildQuestionForEntry(word, chosenType, VOCAB_LIST, i) ??
          buildQuestionForEntry(word, 'en2zh-mc', VOCAB_LIST, i);
        if (q) {
          qs.push(q);
          i++;
        }
      }
      launchQuestions(qs, false, 0);
      onConsumePreset?.();
      return;
    }

    const nextUnits = preset.unit ? [preset.unit] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const nextScope = preset.scope ?? 'all';
    const nextMode = preset.mode ?? 'mixed';
    setSelectedUnits(nextUnits);
    setScope(nextScope);
    setSelectedMode(nextMode);

    if (preset.autoStart) {
      const qs = generateQuiz(
        VOCAB_LIST,
        state.progress,
        {
          mode: nextMode,
          units: nextUnits,
          scope: nextScope,
          count: 15,
          timed: false,
          glossaryFilter: state.settings.glossaryFilter,
        },
        daysUntilExam
      );
      launchQuestions(qs, false, 0);
    }
    onConsumePreset?.();
  }, [preset]);

  // Countdown timer when timed quiz is active
  useEffect(() => {
    if (phase !== 'running' || !timed) return;
    if (secondsLeft <= 0) {
      showToast('限时测试时间到，已自动结束本轮测试');
      setPhase('summary');
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, timed, secondsLeft, showToast]);

  const currentQ = questions[currentIdx] ?? null;

  useEffect(() => {
    if (phase === 'running' && currentQ?.inputMode === 'text' && !currentAnswer) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [phase, currentIdx, currentQ, currentAnswer]);

  const toggleUnit = (u: number) => {
    setSelectedUnits((prev) =>
      prev.includes(u) ? (prev.length > 1 ? prev.filter((x) => x !== u) : prev) : [...prev, u].sort((a, b) => a - b)
    );
  };

  const handleStartCustomQuiz = () => {
    const qs = generateQuiz(
      VOCAB_LIST,
      state.progress,
      {
        mode: selectedMode,
        units: selectedUnits,
        scope,
        count,
        timed,
        glossaryFilter: state.settings.glossaryFilter,
      },
      daysUntilExam
    );
    launchQuestions(qs, timed, count * 30);
  };

  const submitChoice = (choiceIdx: number) => {
    if (!currentQ || currentAnswer) return;
    const responseMs = Date.now() - questionStartRef.current;
    const isCorrect = choiceIdx === currentQ.correctIndex;
    const userAnswer = currentQ.options?.[choiceIdx] ?? '';
    const beforeProgress = recordQuizAnswer({
      wordId: currentQ.wordId,
      questionType: currentQ.type,
      isCorrect,
      responseMs,
      prompt: currentQ.contextSentence ?? currentQ.prompt,
      userAnswer,
      correctAnswer: currentQ.correctAnswer,
    });

    const rec: AnsweredRecord = {
      question: currentQ,
      userAnswer,
      isCorrect,
      needsManualReview: false,
      gradeReason: isCorrect ? '回答正确！' : '选项有误，请查看下方错因与解析。',
      manuallyOverridden: false,
      responseMs,
      beforeProgress,
    };
    setCurrentAnswer(rec);
    setHistory((prev) => [...prev, rec]);
  };

  const submitText = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentQ || currentAnswer) return;
    const responseMs = Date.now() - questionStartRef.current;
    const result =
      currentQ.type === 'zh2en-spell'
        ? gradeEnglishSpelling(textInput, currentQ.correctAnswer)
        : gradeChineseMeaning(textInput, currentQ.entry);

    const beforeProgress = recordQuizAnswer({
      wordId: currentQ.wordId,
      questionType: currentQ.type,
      isCorrect: result.isCorrect,
      responseMs,
      prompt: currentQ.prompt,
      userAnswer: textInput.trim() || '（未填写）',
      correctAnswer: currentQ.correctAnswer,
    });

    const rec: AnsweredRecord = {
      question: currentQ,
      userAnswer: textInput.trim() || '（未填写）',
      isCorrect: result.isCorrect,
      needsManualReview: result.needsManualReview,
      gradeReason: result.reason,
      manuallyOverridden: false,
      responseMs,
      beforeProgress,
    };
    setCurrentAnswer(rec);
    setHistory((prev) => [...prev, rec]);
  };

  const handleManualOverride = () => {
    if (!currentAnswer || currentAnswer.isCorrect) return;
    overrideAnswerToCorrect(currentAnswer.beforeProgress, {
      wordId: currentAnswer.question.wordId,
      questionType: currentAnswer.question.type,
      responseMs: currentAnswer.responseMs,
      prompt: currentAnswer.question.prompt,
      userAnswer: currentAnswer.userAnswer,
      correctAnswer: currentAnswer.question.correctAnswer,
    });
    const updated: AnsweredRecord = {
      ...currentAnswer,
      isCorrect: true,
      needsManualReview: false,
      manuallyOverridden: true,
      gradeReason: '已手动复核为正确。',
    };
    setCurrentAnswer(updated);
    setHistory((prev) => prev.map((item, idx) => (idx === prev.length - 1 ? updated : item)));
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      setPhase('summary');
      return;
    }
    setCurrentIdx((i) => i + 1);
    setTextInput('');
    setCurrentAnswer(null);
    questionStartRef.current = Date.now();
  };

  // Desktop keyboard shortcuts during quiz (1-4 / A-D to choose, Enter for next)
  useEffect(() => {
    if (phase !== 'running' || !currentQ) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (currentAnswer && e.key === 'Enter') {
        e.preventDefault();
        handleNext();
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || currentAnswer) return;
      if (currentQ.inputMode === 'choice' && currentQ.options) {
        const idxMap: Record<string, number> = {
          '1': 0,
          '2': 1,
          '3': 2,
          '4': 3,
          a: 0,
          b: 1,
          c: 2,
          d: 3,
        };
        const idx = idxMap[e.key.toLowerCase()];
        if (idx !== undefined && idx < currentQ.options.length) {
          e.preventDefault();
          submitChoice(idx);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const summaryStats = useMemo(() => {
    const total = history.length;
    const correct = history.filter((h) => h.isCorrect).length;
    const wrongItems = history.filter((h) => !h.isCorrect);
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    const totalSec = Math.round(history.reduce((acc, h) => acc + h.responseMs, 0) / 1000);
    return { total, correct, wrongItems, accuracy, totalSec };
  }, [history]);

  // --- SETUP SCREEN ---
  if (phase === 'setup') {
    return (
      <div className="stack-lg">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-title">客观词汇测试</h1>
            <p className="page-subtitle">拒绝“自以为认识” · 多题型客观检验真实掌握度</p>
          </div>
        </div>

        {/* Highlighted Final Mock Exam Banner */}
        <button
          className="hero-card"
          style={{ textAlign: 'left', width: '100%' }}
          onClick={onStartMockExam}
        >
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span
              style={{
                background: 'rgba(255,255,255,0.2)',
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 700,
              }}
            >
              全真考场节奏 · 限时 10 分钟
            </span>
            <ArrowRight size={18} />
          </div>
          <div style={{ fontSize: 18, fontWeight: 800 }}>东北大学期末词汇模拟考试</div>
          <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
            20 道语境词汇模拟训练题 · 满分 20 分 · 交卷前无答案提示 · 时间到自动交卷
          </div>
        </button>

        {/* Question Mode Picker */}
        <div className="stack-sm">
          <div className="section-title">1. 选择测试题型</div>
          <div className="grid-2">
            {QUIZ_MODE_LIST.map((item) => {
              const active = selectedMode === item.mode;
              return (
                <button
                  key={item.mode}
                  className="card"
                  style={{
                    textAlign: 'left',
                    padding: '12px 13px',
                    borderColor: active ? 'var(--accent)' : undefined,
                    background: active ? 'var(--accent-soft)' : undefined,
                  }}
                  onClick={() => setSelectedMode(item.mode)}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 14,
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    {item.label}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {item.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Unit Selector */}
        <div className="stack-sm">
          <div className="row-between">
            <div className="section-title">2. 选择考查 Unit</div>
            <button
              className="btn btn-sm"
              style={{ color: 'var(--accent)', minHeight: 28, padding: '0 6px' }}
              onClick={() =>
                setSelectedUnits(selectedUnits.length === 10 ? [1] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
              }
            >
              {selectedUnits.length === 10 ? '仅选 Unit 1' : '全选 Unit 1–10'}
            </button>
          </div>
          <div className="row-wrap">
            {UNITS.map((u) => {
              const active = selectedUnits.includes(u.unit);
              return (
                <button
                  key={u.unit}
                  className={`chip ${active ? 'active' : ''}`}
                  style={{ minHeight: 34, padding: '0 12px', fontSize: 13 }}
                  onClick={() => toggleUnit(u.unit)}
                >
                  Unit {u.unit}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scope, Count, Timer */}
        <div className="card stack-md">
          <div className="stack-sm">
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>3. 测试词库范围</div>
            <div className="row-wrap">
              {(
                [
                  { id: 'all', label: '全部教材词' },
                  { id: 'unmastered', label: '未熟练掌握' },
                  { id: 'weak', label: '薄弱 / 学习中' },
                  { id: 'due', label: '今日待复习' },
                  { id: 'mistakes', label: '错词本专攻' },
                  { id: 'bookmarked', label: '收藏词' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  className={`chip ${scope === s.id ? 'active' : ''}`}
                  style={{ minHeight: 34, fontSize: 13 }}
                  onClick={() => setScope(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="row-between" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div className="stack-sm">
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>4. 题量</div>
              <div className="row-wrap">
                {[10, 15, 20, 30].map((n) => (
                  <button
                    key={n}
                    className={`chip ${count === n ? 'active' : ''}`}
                    style={{ minHeight: 34, fontSize: 13 }}
                    onClick={() => setCount(n)}
                  >
                    {n} 题
                  </button>
                ))}
              </div>
            </div>

            <div className="stack-sm">
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>5. 计时模式</div>
              <button
                className={`btn btn-sm ${timed ? 'btn-soft' : 'btn-secondary'}`}
                onClick={() => setTimed((t) => !t)}
              >
                <Clock size={14} />
                {timed ? `已开启限时（${formatDuration(count * 30)}）` : '不限时（学习模式）'}
              </button>
            </div>
          </div>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', minHeight: 52, fontSize: 16 }}
          onClick={handleStartCustomQuiz}
        >
          <Play size={18} fill="currentColor" />
          开始客观测试
        </button>
      </div>
    );
  }

  // --- SUMMARY SCREEN ---
  if (phase === 'summary') {
    return (
      <div className="stack-lg">
        <div className="card card-lg stack-md" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>本轮测试完成</div>
          <div className="tabular" style={{ fontSize: 44, fontWeight: 800, lineHeight: 1.1 }}>
            {summaryStats.accuracy}%
          </div>
          <div className="row-wrap" style={{ justifyContent: 'center', gap: 16, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            <span>
              答对 <strong style={{ color: 'var(--emerald)' }}>{summaryStats.correct}</strong> / {summaryStats.total} 题
            </span>
            <span>用时 {formatDuration(summaryStats.totalSec)}</span>
          </div>

          <div className="grid-2" style={{ marginTop: 8 }}>
            <button className="btn btn-secondary" onClick={() => setPhase('setup')}>
              返回测试设置
            </button>
            {summaryStats.wrongItems.length > 0 ? (
              <button
                className="btn btn-primary"
                onClick={() => {
                  const retryWords = summaryStats.wrongItems.map((w) => w.question.entry);
                  const qs: QuizQuestion[] = [];
                  retryWords.forEach((entry, i) => {
                    const q =
                      buildQuestionForEntry(entry, 'context-mc', VOCAB_LIST, i) ??
                      buildQuestionForEntry(entry, 'en2zh-mc', VOCAB_LIST, i);
                    if (q) qs.push(q);
                  });
                  launchQuestions(qs, false, 0);
                }}
              >
                <RotateCcw size={16} />
                重测本轮错词 ({summaryStats.wrongItems.length})
              </button>
            ) : (
              <button className="btn btn-primary" onClick={handleStartCustomQuiz}>
                再来一轮
              </button>
            )}
          </div>
        </div>

        {/* Review All Questions */}
        <div className="stack-sm">
          <div className="section-title">本轮答题明细</div>
          {history.map((item, i) => (
            <div key={i} className="card" style={{ padding: '13px 14px' }}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {item.isCorrect ? (
                    <CheckCircle2 size={17} color="var(--emerald)" />
                  ) : (
                    <XCircle size={17} color="var(--rose)" />
                  )}
                  <strong>{item.question.entry.term}</strong>
                  <span className="pill pill-neutral">{item.question.badge}</span>
                </div>
                <button
                  className="btn btn-sm"
                  style={{ color: 'var(--accent)', minHeight: 28, padding: '0 6px' }}
                  onClick={() => onJumpToWord(item.question.wordId)}
                >
                  查看词卡
                </button>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                你的作答：<strong style={{ color: item.isCorrect ? 'var(--emerald)' : 'var(--rose)' }}>{item.userAnswer}</strong>
                {!item.isCorrect && (
                  <>
                    {' · '}正确答案：<strong style={{ color: 'var(--emerald)' }}>{item.question.correctAnswer}</strong>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- RUNNING QUIZ SCREEN ---
  if (!currentQ) return null;
  const advice =
    currentAnswer && !currentAnswer.isCorrect
      ? buildErrorAdvice(
          currentQ.entry,
          currentQ.type,
          currentAnswer.userAnswer,
          currentQ.correctAnswer
        )
      : null;

  return (
    <div className="stack-md">
      {/* Top Progress Header */}
      <div className="row-between">
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setPhase('setup')}
        >
          退出测试
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {timed && (
            <span
              className={`pill tabular ${secondsLeft < 60 ? 'pill-rose' : 'pill-amber'}`}
              style={{ fontSize: 12.5, padding: '4px 10px' }}
            >
              <Clock size={13} /> {formatDuration(secondsLeft)}
            </span>
          )}
          <span className="tabular" style={{ fontWeight: 800, fontSize: 14 }}>
            {currentIdx + 1} / {questions.length}
          </span>
        </div>
      </div>

      <div className="progress-track">
        <div
          className="progress-seg"
          style={{
            width: `${((currentIdx + (currentAnswer ? 1 : 0)) / questions.length) * 100}%`,
            background: 'var(--accent)',
          }}
        />
      </div>

      {/* Question Card */}
      <div className="card card-lg stack-md">
        <div className="row-between">
          <span className="pill pill-accent">{currentQ.badge}</span>
          <span className="pill pill-neutral">Unit {currentQ.entry.primaryUnit}</span>
        </div>

        <div>
          <div
            style={{
              fontSize: currentQ.contextSentence ? 14 : 24,
              fontWeight: currentQ.contextSentence ? 600 : 800,
              color: currentQ.contextSentence ? 'var(--text-secondary)' : 'var(--text-primary)',
              lineHeight: 1.35,
            }}
          >
            {currentQ.prompt}
          </div>

          {currentQ.subPrompt && (
            <div style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 6 }}>
              {currentQ.subPrompt}
            </div>
          )}

          {currentQ.contextSentence && (
            <div
              style={{
                marginTop: 12,
                padding: '14px 16px',
                borderRadius: 14,
                background: 'var(--bg-surface-alt)',
                fontSize: 17,
                fontWeight: 600,
                lineHeight: 1.65,
              }}
            >
              {currentQ.contextSentence}
            </div>
          )}
        </div>

        {/* Input / Choice Area */}
        {currentQ.inputMode === 'choice' && currentQ.options ? (
          <div className="stack-sm">
            {currentQ.options.map((opt, idx) => {
              let cls = 'choice-btn';
              if (currentAnswer) {
                if (idx === currentQ.correctIndex) cls += ' correct';
                else if (opt === currentAnswer.userAnswer && !currentAnswer.isCorrect) cls += ' wrong';
              }
              return (
                <button
                  key={idx}
                  className={cls}
                  disabled={!!currentAnswer}
                  onClick={() => submitChoice(idx)}
                >
                  <span className="choice-letter">{CHOICE_LETTERS[idx]}</span>
                  <span style={{ flex: 1, lineHeight: 1.4 }}>{opt}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={submitText} className="stack-sm">
            <input
              ref={inputRef}
              type="text"
              className="text-input"
              disabled={!!currentAnswer}
              placeholder={currentQ.hintText ?? '请输入你的答案...'}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {!currentAnswer && (
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                提交答案
              </button>
            )}
          </form>
        )}
      </div>

      {/* Instant Learning-Mode Feedback Panel */}
      {currentAnswer && (
        <div
          className="card stack-md"
          style={{
            borderColor: currentAnswer.isCorrect ? 'var(--emerald-border)' : 'var(--rose-border)',
            background: currentAnswer.isCorrect ? 'var(--emerald-soft)' : 'var(--rose-soft)',
          }}
        >
          <div className="row-between">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {currentAnswer.isCorrect ? (
                <CheckCircle2 size={20} color="var(--emerald)" />
              ) : (
                <XCircle size={20} color="var(--rose)" />
              )}
              <strong
                style={{
                  fontSize: 16,
                  color: currentAnswer.isCorrect ? 'var(--emerald)' : 'var(--rose)',
                }}
              >
                {currentAnswer.isCorrect
                  ? currentAnswer.manuallyOverridden
                    ? '已手动复核为正确'
                    : '回答正确'
                  : '回答有误 · 已自动加入错词本'}
              </strong>
            </div>
            <button
              className="btn-icon"
              style={{ width: 34, height: 34, minHeight: 34 }}
              onClick={() => speakText(currentQ.entry.term, state.settings.accent)}
              aria-label="朗读单词"
            >
              <Volume2 size={15} />
            </button>
          </div>

          <div
            className="card stack-sm"
            style={{ background: 'var(--bg-surface)', padding: 14, fontSize: 13.5 }}
          >
            <div>
              <span style={{ color: 'var(--text-muted)' }}>你的答案：</span>
              <strong style={{ color: currentAnswer.isCorrect ? 'var(--emerald)' : 'var(--rose)' }}>
                {currentAnswer.userAnswer}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>正确答案：</span>
              <strong style={{ color: 'var(--emerald)' }}>{currentQ.correctAnswer}</strong>
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>{currentAnswer.gradeReason}</div>

            {advice && (
              <>
                <div style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                  <AlertCircle size={14} style={{ verticalAlign: '-2px', marginRight: 5, color: 'var(--rose)' }} />
                  <strong>错因诊断：</strong>
                  {advice.cause}
                </div>
                <div>
                  <Sparkles size={14} style={{ verticalAlign: '-2px', marginRight: 5, color: 'var(--accent)' }} />
                  <strong>记忆建议：</strong>
                  {advice.tip}
                </div>
              </>
            )}

            <div style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>{currentQ.entry.term}</strong>{' '}
                <span className="ipa-text">{currentQ.entry.ipaUs || currentQ.entry.ipaUk}</span>{' '}
                {currentQ.entry.pos} · {currentQ.entry.meaning}
              </div>
              <div style={{ marginTop: 4 }}>{currentQ.explanation}</div>
              {currentQ.entry.confusables[0] && (
                <div style={{ marginTop: 4, color: 'var(--amber)' }}>
                  易混提醒：{currentQ.entry.confusables[0].word}（{currentQ.entry.confusables[0].meaning}）—{' '}
                  {currentQ.entry.confusables[0].diff}
                </div>
              )}
            </div>

            {/* Manual review button for text input answers */}
            {!currentAnswer.isCorrect && currentQ.inputMode === 'text' && (
              <div style={{ paddingTop: 6 }}>
                <button className="btn btn-success btn-sm" onClick={handleManualOverride}>
                  <ShieldCheck size={15} />
                  {currentAnswer.needsManualReview
                    ? '同义/近义表达无误，手动复核为正确'
                    : '我认为判分过严，手动复核为正确'}
                </button>
              </div>
            )}
          </div>

          <button className="btn btn-primary" style={{ width: '100%' }} onClick={handleNext}>
            {currentIdx + 1 >= questions.length ? '查看本轮报告' : '下一题'}
            <ArrowRight size={17} />
          </button>
        </div>
      )}
    </div>
  );
};
