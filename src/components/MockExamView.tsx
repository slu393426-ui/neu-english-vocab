import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { VOCAB_LIST } from '../data/vocab';
import { UNITS } from '../data/vocab/units';
import { generateFinalMockExam, type QuizQuestion } from '../engine/quizGenerator';
import { formatDuration } from '../utils/labels';
import type { MockExamRecord, VocabEntry } from '../types/vocab';

const EXAM_DURATION_SECONDS = 10 * 60; // 10 minutes
const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];

interface MockExamViewProps {
  onExit: () => void;
  onDrillWrongWords: (words: VocabEntry[]) => void;
  reviewRecord?: MockExamRecord | null;
}

export const MockExamView: React.FC<MockExamViewProps> = ({
  onExit,
  onDrillWrongWords,
  reviewRecord,
}) => {
  const { recordMockExam, showToast } = useAppState();

  const [phase, setPhase] = useState<'brief' | 'exam' | 'report'>(
    reviewRecord ? 'report' : 'brief'
  );
  const [unitScope, setUnitScope] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [flagged, setFlagged] = useState<boolean[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(EXAM_DURATION_SECONDS);
  const [showSheet, setShowSheet] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [report, setReport] = useState<MockExamRecord | null>(reviewRecord ?? null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong'>('wrong');

  const startedAtRef = useRef<number>(0);
  const deadlineRef = useRef<number>(0);
  const submittedRef = useRef<boolean>(false);

  const finalizeExam = useCallback(
    (autoSubmitted: boolean) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      const finishedAt = Date.now();
      const durationSeconds = Math.min(
        EXAM_DURATION_SECONDS,
        Math.max(1, Math.round((finishedAt - startedAtRef.current) / 1000))
      );

      let score = 0;
      const records = questions.map((q, idx) => {
        const sel = answers[idx] ?? null;
        const isCorrect = sel !== null && sel === q.correctIndex;
        if (isCorrect) score++;
        return {
          wordId: q.wordId,
          term: q.entry.term,
          unit: q.entry.primaryUnit,
          prompt: q.contextSentence ?? q.prompt,
          options: q.options ?? [],
          correctIndex: q.correctIndex ?? 0,
          selectedIndex: sel,
          isCorrect,
          explanation: q.explanation,
        };
      });

      const examRecord: MockExamRecord = {
        id: `mock-${finishedAt}`,
        startedAt: startedAtRef.current,
        finishedAt,
        durationSeconds,
        totalQuestions: questions.length,
        score,
        accuracy: questions.length > 0 ? Math.round((score / questions.length) * 100) : 0,
        autoSubmitted,
        unitScope: [...unitScope],
        questions: records,
      };

      recordMockExam(examRecord);
      setReport(examRecord);
      setReviewFilter(score < questions.length ? 'wrong' : 'all');
      setShowSubmitConfirm(false);
      setShowSheet(false);
      setPhase('report');
      if (autoSubmitted) {
        showToast('10 分钟考试时间结束，系统已自动交卷！');
      }
    },
    [answers, questions, recordMockExam, showToast, unitScope]
  );

  // Strict wall-clock countdown timer (accurate even if iPhone screen locks or tab sleeps)
  useEffect(() => {
    if (phase !== 'exam') return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem <= 0) {
        finalizeExam(true);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [phase, finalizeExam]);

  const startExam = () => {
    const qs = generateFinalMockExam(VOCAB_LIST, unitScope);
    if (qs.length < 5) {
      showToast('所选范围题目不足，请至少选择 1 个完整单元');
      return;
    }
    const now = Date.now();
    submittedRef.current = false;
    startedAtRef.current = now;
    deadlineRef.current = now + EXAM_DURATION_SECONDS * 1000;
    setQuestions(qs);
    setAnswers(Array(qs.length).fill(null));
    setFlagged(Array(qs.length).fill(false));
    setCurrentIdx(0);
    setSecondsLeft(EXAM_DURATION_SECONDS);
    setPhase('exam');
  };

  const toggleUnit = (u: number) => {
    setUnitScope((prev) =>
      prev.includes(u) ? (prev.length > 1 ? prev.filter((x) => x !== u) : prev) : [...prev, u].sort((a, b) => a - b)
    );
  };

  const answeredCount = answers.filter((a) => a !== null).length;

  // --- BRIEFING SCREEN ---
  if (phase === 'brief') {
    return (
      <div className="stack-lg">
        <div className="row-between">
          <button className="btn btn-secondary btn-sm" onClick={onExit}>
            <ChevronLeft size={16} /> 返回
          </button>
          <span className="pill pill-amber">模拟训练题</span>
        </div>

        <div className="card card-lg stack-md">
          <div>
            <h1 className="page-title" style={{ fontSize: 21 }}>
              东北大学期末词汇模拟考试
            </h1>
            <p className="page-subtitle">严格对标期末考试时间与题量，提前适应考场节奏</p>
          </div>

          <div className="grid-3">
            <div className="card" style={{ background: 'var(--bg-surface-alt)', textAlign: 'center', padding: '12px 8px' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>总题量</div>
              <div className="tabular" style={{ fontSize: 19, fontWeight: 800, whiteSpace: 'nowrap' }}>20 题</div>
            </div>
            <div className="card" style={{ background: 'var(--bg-surface-alt)', textAlign: 'center', padding: '12px 8px' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>满分</div>
              <div className="tabular" style={{ fontSize: 19, fontWeight: 800, whiteSpace: 'nowrap' }}>20 分</div>
            </div>
            <div className="card" style={{ background: 'var(--bg-surface-alt)', textAlign: 'center', padding: '12px 8px' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>考试限时</div>
              <div className="tabular" style={{ fontSize: 19, fontWeight: 800, whiteSpace: 'nowrap' }}>10 分钟</div>
            </div>
          </div>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: 'var(--amber-soft)',
              border: '1px solid var(--amber-border)',
              fontSize: 13,
              lineHeight: 1.6,
              color: 'var(--text-primary)',
            }}
          >
            <AlertTriangle size={15} style={{ verticalAlign: '-2px', marginRight: 6, color: 'var(--amber)' }} />
            <strong>题型说明：</strong>
            由于未提供学校真实样题，本模拟考采用<strong>语境词汇四选一模拟训练题</strong>（全部严格出自教材确认词库），用于训练考场速度与语境辨识能力，不等同于学校真实考卷原题格式。
          </div>

          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
            <li>答题期间<strong>不显示任何答案提示或正误反馈</strong></li>
            <li>支持随时切换题号、标记不确定题目，可提前交卷</li>
            <li>10 分钟倒计时归零后自动交卷，生成错题诊断报告并同步错词本</li>
          </ul>

          <div className="stack-sm">
            <div style={{ fontSize: 13, fontWeight: 700 }}>抽题单元范围（默认全书 Unit 1–10）</div>
            <div className="row-wrap">
              {UNITS.map((u) => (
                <button
                  key={u.unit}
                  className={`chip ${unitScope.includes(u.unit) ? 'active' : ''}`}
                  style={{ minHeight: 32, padding: '0 11px', fontSize: 12.5 }}
                  onClick={() => toggleUnit(u.unit)}
                >
                  U{u.unit}
                </button>
              ))}
            </div>
          </div>

          <button
            className="btn btn-primary"
            style={{ width: '100%', minHeight: 52, fontSize: 16 }}
            onClick={startExam}
          >
            <Play size={18} fill="currentColor" />
            开始 10 分钟模拟考试
          </button>
        </div>
      </div>
    );
  }

  // --- REPORT SCREEN ---
  if (phase === 'report' && report) {
    const wrongEntries: VocabEntry[] = report.questions
      .filter((q) => !q.isCorrect)
      .map((q) => VOCAB_LIST.find((v) => v.id === q.wordId))
      .filter((v): v is VocabEntry => Boolean(v));

    const unitMissed = new Map<number, number>();
    for (const q of report.questions) {
      if (!q.isCorrect) unitMissed.set(q.unit, (unitMissed.get(q.unit) ?? 0) + 1);
    }
    const weakUnitsText = Array.from(unitMissed.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([u, cnt]) => `Unit ${u}（错 ${cnt} 题）`)
      .join('、');

    const shownQuestions =
      reviewFilter === 'wrong'
        ? report.questions.map((q, idx) => ({ q, idx })).filter((x) => !x.q.isCorrect)
        : report.questions.map((q, idx) => ({ q, idx }));

    return (
      <div className="stack-lg">
        <div className="row-between">
          <button className="btn btn-secondary btn-sm" onClick={onExit}>
            <ChevronLeft size={16} /> 返回
          </button>
          <span className="pill pill-neutral">
            {report.autoSubmitted ? '时间到自动交卷' : '主动交卷'}
          </span>
        </div>

        <div className="card card-lg stack-md" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>
            模拟考试成绩单（模拟训练题）
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 6 }}>
            <span
              className="tabular"
              style={{
                fontSize: 52,
                fontWeight: 800,
                lineHeight: 1,
                color:
                  report.score >= 18
                    ? 'var(--emerald)'
                    : report.score >= 14
                    ? 'var(--amber)'
                    : 'var(--rose)',
              }}
            >
              {report.score}
            </span>
            <span style={{ fontSize: 18, color: 'var(--text-muted)', fontWeight: 700 }}>
              / {report.totalQuestions} 分
            </span>
          </div>

          <div className="grid-3">
            <div className="card" style={{ background: 'var(--bg-surface-alt)', padding: 10 }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>正确率</div>
              <div className="tabular" style={{ fontSize: 18, fontWeight: 800 }}>{report.accuracy}%</div>
            </div>
            <div className="card" style={{ background: 'var(--bg-surface-alt)', padding: 10 }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>答题用时</div>
              <div className="tabular" style={{ fontSize: 18, fontWeight: 800 }}>
                {formatDuration(report.durationSeconds)}
              </div>
            </div>
            <div className="card" style={{ background: 'var(--bg-surface-alt)', padding: 10 }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>错题数</div>
              <div className="tabular" style={{ fontSize: 18, fontWeight: 800, color: 'var(--rose)' }}>
                {report.totalQuestions - report.score}
              </div>
            </div>
          </div>

          {/* Targeted Exam Advice */}
          <div
            style={{
              textAlign: 'left',
              padding: '12px 14px',
              borderRadius: 12,
              background: 'var(--accent-soft)',
              border: '1px solid var(--accent-border)',
              fontSize: 13.5,
              lineHeight: 1.6,
            }}
          >
            <strong>针对性复习建议：</strong>
            {wrongEntries.length === 0
              ? '本次模拟考取得满分！建议继续使用“拼写题”与“易混词辨析”保持高位状态，确保考前不回生。'
              : `本次失分集中在 ${weakUnitsText}。所有 ${wrongEntries.length} 个错词已自动同步至错词本，建议先立即完成一轮错词特训，再回看对应 Unit 的语境例句。`}
          </div>

          <div className="grid-2">
            <button className="btn btn-secondary" onClick={() => setPhase('brief')}>
              <RotateCcw size={16} /> 再考一套
            </button>
            {wrongEntries.length > 0 ? (
              <button
                className="btn btn-primary"
                onClick={() => onDrillWrongWords(wrongEntries)}
              >
                特训本次错词 ({wrongEntries.length})
              </button>
            ) : (
              <button className="btn btn-primary" onClick={onExit}>
                完成复盘
              </button>
            )}
          </div>
        </div>

        {/* Question Breakdown */}
        <div className="stack-sm">
          <div className="row-between">
            <h2 className="section-title">试题解析</h2>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className={`chip ${reviewFilter === 'wrong' ? 'active' : ''}`}
                style={{ minHeight: 30, fontSize: 12 }}
                onClick={() => setReviewFilter('wrong')}
              >
                仅看错题 ({report.totalQuestions - report.score})
              </button>
              <button
                className={`chip ${reviewFilter === 'all' ? 'active' : ''}`}
                style={{ minHeight: 30, fontSize: 12 }}
                onClick={() => setReviewFilter('all')}
              >
                全部 ({report.totalQuestions})
              </button>
            </div>
          </div>

          {shownQuestions.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 28, color: 'var(--emerald)', fontWeight: 700 }}>
              本次考试零错题！
            </div>
          ) : (
            shownQuestions.map(({ q, idx }) => (
              <div key={idx} className="card stack-sm" style={{ padding: 14 }}>
                <div className="row-between">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {q.isCorrect ? (
                      <CheckCircle2 size={17} color="var(--emerald)" />
                    ) : (
                      <XCircle size={17} color="var(--rose)" />
                    )}
                    <strong>第 {idx + 1} 题 · {q.term}</strong>
                  </div>
                  <span className="pill pill-neutral">Unit {q.unit}</span>
                </div>
                <div style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--text-primary)' }}>{q.prompt}</div>
                <div style={{ fontSize: 13 }}>
                  你的选择：
                  <strong style={{ color: q.isCorrect ? 'var(--emerald)' : 'var(--rose)' }}>
                    {q.selectedIndex !== null
                      ? `${CHOICE_LETTERS[q.selectedIndex]}. ${q.options[q.selectedIndex]}`
                      : '未作答'}
                  </strong>
                  {!q.isCorrect && (
                    <>
                      {' · '}正确答案：
                      <strong style={{ color: 'var(--emerald)' }}>
                        {CHOICE_LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}
                      </strong>
                    </>
                  )}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                    background: 'var(--bg-surface-alt)',
                    padding: '8px 10px',
                    borderRadius: 10,
                  }}
                >
                  {q.explanation}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // --- ACTIVE EXAM SCREEN (NO FEEDBACK / NO HINTS) ---
  const currentQ = questions[currentIdx];
  if (!currentQ) return null;

  const timerTone =
    secondsLeft <= 60 ? 'pill-rose' : secondsLeft <= 120 ? 'pill-amber' : 'pill-accent';

  return (
    <div className="stack-md">
      {/* Sticky Exam Status Bar */}
      <div
        className="card row-between"
        style={{
          position: 'sticky',
          top: 'calc(8px + var(--safe-top))',
          zIndex: 20,
          padding: '10px 14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={`pill tabular ${timerTone}`} style={{ fontSize: 14, padding: '5px 11px' }}>
            <Clock size={14} /> {formatDuration(secondsLeft)}
          </span>
          <span className="tabular" style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 700 }}>
            已答 {answeredCount}/{questions.length}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setShowSheet(true)}
            aria-label="打开答题卡"
          >
            <Grid size={15} /> 答题卡
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowSubmitConfirm(true)}
          >
            <Send size={14} /> 交卷
          </button>
        </div>
      </div>

      {/* Exam Question Card */}
      <div className="card card-lg stack-md">
        <div className="row-between">
          <span className="pill pill-neutral">
            第 {currentIdx + 1} / {questions.length} 题 · 模拟训练题
          </span>
          <button
            className={`btn btn-sm ${flagged[currentIdx] ? 'btn-danger' : 'btn-secondary'}`}
            style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
            onClick={() =>
              setFlagged((prev) => prev.map((f, i) => (i === currentIdx ? !f : f)))
            }
          >
            <Flag size={13} />
            {flagged[currentIdx] ? '已标记' : '标记'}
          </button>
        </div>

        <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
          选择最恰当的单词或表达填入句子空白处（考试中不提供答案提示）：
        </div>

        <div
          style={{
            padding: '16px 16px',
            borderRadius: 14,
            background: 'var(--bg-surface-alt)',
            fontSize: 17.5,
            fontWeight: 600,
            lineHeight: 1.65,
          }}
        >
          {currentQ.contextSentence ?? currentQ.prompt}
        </div>

        <div className="stack-sm">
          {(currentQ.options ?? []).map((opt, idx) => {
            const isSelected = answers[currentIdx] === idx;
            return (
              <button
                key={idx}
                className={`choice-btn ${isSelected ? 'selected' : ''}`}
                onClick={() => {
                  setAnswers((prev) => prev.map((a, i) => (i === currentIdx ? idx : a)));
                }}
              >
                <span className="choice-letter">{CHOICE_LETTERS[idx]}</span>
                <span style={{ flex: 1 }}>{opt}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Prev / Next Navigation */}
      <div className="grid-2">
        <button
          className="btn btn-secondary"
          disabled={currentIdx === 0}
          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
        >
          <ChevronLeft size={18} /> 上一题
        </button>
        {currentIdx + 1 < questions.length ? (
          <button
            className="btn btn-primary"
            onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
          >
            下一题 <ChevronRight size={18} />
          </button>
        ) : (
          <button
            className="btn btn-primary"
            onClick={() => setShowSubmitConfirm(true)}
          >
            <Send size={16} /> 完成并交卷
          </button>
        )}
      </div>

      {/* Answer Sheet Modal */}
      {showSheet && (
        <div className="modal-backdrop" onClick={() => setShowSheet(false)}>
          <div className="modal-sheet stack-md" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <h3 className="section-title">答题卡（{answeredCount}/{questions.length}）</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowSheet(false)}>
                关闭
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
              {questions.map((_, i) => {
                const done = answers[i] !== null;
                const isFlag = flagged[i];
                const isCurr = i === currentIdx;
                return (
                  <button
                    key={i}
                    className="btn btn-sm tabular"
                    style={{
                      minHeight: 44,
                      border: isCurr
                        ? '2px solid var(--accent)'
                        : isFlag
                        ? '1.5px solid var(--amber)'
                        : '1px solid var(--border-subtle)',
                      background: done
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface-alt)',
                      color: done ? 'var(--accent)' : 'var(--text-secondary)',
                      position: 'relative',
                    }}
                    onClick={() => {
                      setCurrentIdx(i);
                      setShowSheet(false);
                    }}
                  >
                    {i + 1}
                    {isFlag && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: 6,
                          height: 6,
                          borderRadius: 99,
                          background: 'var(--amber)',
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div className="modal-backdrop" onClick={() => setShowSubmitConfirm(false)}>
          <div className="modal-sheet stack-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="section-title" style={{ fontSize: 18 }}>
              确认提前交卷？
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
              当前已完成 <strong>{answeredCount}</strong> / {questions.length} 题
              {answeredCount < questions.length
                ? `，还有 ${questions.length - answeredCount} 题未作答（未作答将计 0 分）。`
                : '，全部题目均已作答。'}
              剩余时间 {formatDuration(secondsLeft)}。
            </p>
            <div className="grid-2">
              <button
                className="btn btn-secondary"
                onClick={() => setShowSubmitConfirm(false)}
              >
                继续检查
              </button>
              <button className="btn btn-primary" onClick={() => finalizeExam(false)}>
                确认交卷
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
