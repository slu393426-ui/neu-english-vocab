import React, { useMemo } from 'react';
import { Award, BarChart3, ChevronRight, Flame, TrendingUp } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { VOCAB_LIST } from '../data/vocab';
import { UNITS } from '../data/vocab/units';
import { computeSummaryStats, getLocalDateString, getWordProgress } from '../engine/srs';
import { formatDuration, MASTERY_META, QUESTION_TYPE_LABELS } from '../utils/labels';
import type { MockExamRecord, QuestionType } from '../types/vocab';

interface StatsViewProps {
  onOpenMockReport: (record: MockExamRecord) => void;
  onJumpToWord: (wordId: string) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  onOpenMockReport,
  onJumpToWord,
}) => {
  const { state } = useAppState();
  const summary = useMemo(() => computeSummaryStats(VOCAB_LIST, state), [state]);

  // Last 10 days real daily activity (no fabricated numbers!)
  const dailySeries = useMemo(() => {
    const days: Array<{ label: string; date: string; studied: number; tested: number; correct: number }> = [];
    const now = new Date();
    for (let i = 9; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = getLocalDateString(d);
      const rec = state.daily[key];
      days.push({
        date: key,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        studied: rec?.studiedCount ?? 0,
        tested: rec?.testedCount ?? 0,
        correct: rec?.correctCount ?? 0,
      });
    }
    return days;
  }, [state.daily]);

  const maxDailyTotal = Math.max(1, ...dailySeries.map((d) => d.studied + d.tested));
  const totalTestedAllTime = Object.values(state.daily).reduce((acc, d) => acc + d.testedCount, 0);
  const totalCorrectAllTime = Object.values(state.daily).reduce((acc, d) => acc + d.correctCount, 0);
  const overallAccuracy =
    totalTestedAllTime > 0 ? Math.round((totalCorrectAllTime / totalTestedAllTime) * 100) : null;

  // Per-unit real accuracy
  const unitAccuracy = useMemo(() => {
    return UNITS.map((u) => {
      const words = VOCAB_LIST.filter((v) => v.units.includes(u.unit));
      let attempts = 0;
      let correct = 0;
      for (const w of words) {
        const p = getWordProgress(state.progress, w.id);
        attempts += p.attempts;
        correct += p.correctCount;
      }
      return {
        unit: u.unit,
        title: u.title,
        attempts,
        accuracy: attempts > 0 ? Math.round((correct / attempts) * 100) : null,
      };
    });
  }, [state.progress]);

  // Per-question-type real accuracy
  const typeAccuracy = useMemo(() => {
    const agg: Record<QuestionType, { attempts: number; correct: number }> = {
      'en2zh-mc': { attempts: 0, correct: 0 },
      'en2zh-input': { attempts: 0, correct: 0 },
      'zh2en-mc': { attempts: 0, correct: 0 },
      'zh2en-spell': { attempts: 0, correct: 0 },
      'context-mc': { attempts: 0, correct: 0 },
      'collocation-mc': { attempts: 0, correct: 0 },
      'wordform-mc': { attempts: 0, correct: 0 },
      'confusable-mc': { attempts: 0, correct: 0 },
    };

    for (const p of Object.values(state.progress)) {
      for (const [t, stat] of Object.entries(p.typeStats)) {
        const qt = t as QuestionType;
        if (agg[qt] && stat) {
          agg[qt].attempts += stat.attempts;
          agg[qt].correct += stat.correct;
        }
      }
    }

    return (Object.keys(agg) as QuestionType[]).map((qt) => ({
      type: qt,
      label: QUESTION_TYPE_LABELS[qt].short,
      attempts: agg[qt].attempts,
      accuracy:
        agg[qt].attempts > 0 ? Math.round((agg[qt].correct / agg[qt].attempts) * 100) : null,
    }));
  }, [state.progress]);

  // Weakest words leaderboard (only real words with actual mistakes)
  const weakestWords = useMemo(() => {
    return VOCAB_LIST.map((entry) => ({
      entry,
      progress: getWordProgress(state.progress, entry.id),
    }))
      .filter((x) => x.progress.wrongCount > 0)
      .sort((a, b) => {
        if (b.progress.wrongCount !== a.progress.wrongCount) {
          return b.progress.wrongCount - a.progress.wrongCount;
        }
        const accA = a.progress.attempts > 0 ? a.progress.correctCount / a.progress.attempts : 0;
        const accB = b.progress.attempts > 0 ? b.progress.correctCount / b.progress.attempts : 0;
        return accA - accB;
      })
      .slice(0, 12);
  }, [state.progress]);

  return (
    <div className="stack-lg">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">学习统计</h1>
          <p className="page-subtitle">100% 真实本地答题与学习数据，无虚构曲线</p>
        </div>
      </div>

      {/* Top Overview Strip */}
      <div className="grid-3">
        <div className="card" style={{ padding: 13 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>累计客观答题</div>
          <div className="tabular" style={{ fontSize: 22, fontWeight: 800 }}>
            {totalTestedAllTime} 题
          </div>
        </div>
        <div className="card" style={{ padding: 13 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>综合正确率</div>
          <div className="tabular" style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent)' }}>
            {overallAccuracy !== null ? `${overallAccuracy}%` : '—'}
          </div>
        </div>
        <div className="card" style={{ padding: 13 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>模拟考试次数</div>
          <div className="tabular" style={{ fontSize: 22, fontWeight: 800 }}>
            {state.mockExams.length} 次
          </div>
        </div>
      </div>

      {/* Mastery Distribution */}
      <div className="card stack-md">
        <div className="row-between">
          <h2 className="section-title">单词掌握程度分布</h2>
          <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            共 {summary.total} 词
          </span>
        </div>

        <div className="progress-track" style={{ height: 12 }}>
          <div
            className="progress-seg"
            style={{ width: `${summary.total ? (summary.mastered / summary.total) * 100 : 0}%`, background: 'var(--emerald)' }}
          />
          <div
            className="progress-seg"
            style={{ width: `${summary.total ? (summary.familiar / summary.total) * 100 : 0}%`, background: 'var(--amber)' }}
          />
          <div
            className="progress-seg"
            style={{ width: `${summary.total ? (summary.learning / summary.total) * 100 : 0}%`, background: 'var(--accent)' }}
          />
          <div
            className="progress-seg"
            style={{ width: `${summary.total ? (summary.weak / summary.total) * 100 : 0}%`, background: 'var(--rose)' }}
          />
        </div>

        <div className="grid-2" style={{ gap: 8 }}>
          {(
            [
              { key: 'mastered', count: summary.mastered },
              { key: 'familiar', count: summary.familiar },
              { key: 'learning', count: summary.learning },
              { key: 'weak', count: summary.weak },
              { key: 'unlearned', count: summary.unlearned },
            ] as const
          ).map((row) => (
            <div
              key={row.key}
              className="row-between"
              style={{
                padding: '7px 10px',
                borderRadius: 10,
                background: 'var(--bg-surface-alt)',
                fontSize: 13,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <i
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 99,
                    background: MASTERY_META[row.key].color,
                  }}
                />
                {MASTERY_META[row.key].label}
              </span>
              <strong className="tabular">{row.count}</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Daily Activity Bar Chart */}
      <div className="card stack-md">
        <div className="row-between">
          <h2 className="section-title">
            <TrendingUp size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            近 10 日学习与测试趋势
          </h2>
          <div style={{ display: 'flex', gap: 10, fontSize: 11.5, color: 'var(--text-muted)' }}>
            <span>■ 测题</span>
            <span style={{ color: 'var(--accent)' }}>■ 新学</span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(10, 1fr)',
            gap: 6,
            alignItems: 'end',
            height: 120,
            paddingTop: 14,
          }}
        >
          {dailySeries.map((day) => {
            const total = day.studied + day.tested;
            const hPct = total > 0 ? Math.max(10, Math.round((total / maxDailyTotal) * 100)) : 4;
            const testRatio = total > 0 ? Math.round((day.tested / total) * 100) : 0;
            return (
              <div
                key={day.date}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  height: '100%',
                  justifyContent: 'flex-end',
                  gap: 4,
                }}
              >
                <span className="tabular" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {total > 0 ? total : ''}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: 26,
                    height: `${hPct}%`,
                    borderRadius: 6,
                    background: total > 0 ? 'var(--accent)' : 'var(--bg-surface-alt)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                  }}
                >
                  {day.tested > 0 && (
                    <div
                      style={{
                        height: `${testRatio}%`,
                        background: 'var(--emerald)',
                        width: '100%',
                      }}
                    />
                  )}
                </div>
                <span className="tabular" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mock Exam History */}
      <div className="card stack-md">
        <div className="row-between">
          <h2 className="section-title">
            <Award size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            历次期末模拟考成绩
          </h2>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>满分 20 分</span>
        </div>

        {state.mockExams.length === 0 ? (
          <div style={{ fontSize: 13.5, color: 'var(--text-muted)', padding: '10px 0' }}>
            暂无模拟考试记录。完成一次 10 分钟期末模拟考后，这里将展示真实成绩曲线与复盘入口。
          </div>
        ) : (
          <div className="stack-sm">
            {state.mockExams.map((exam) => (
              <button
                key={exam.id}
                className="row-between"
                style={{
                  padding: '11px 12px',
                  borderRadius: 12,
                  background: 'var(--bg-surface-alt)',
                  width: '100%',
                  textAlign: 'left',
                }}
                onClick={() => onOpenMockReport(exam)}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <span
                      className="tabular"
                      style={{
                        color:
                          exam.score >= 18
                            ? 'var(--emerald)'
                            : exam.score >= 14
                            ? 'var(--amber)'
                            : 'var(--rose)',
                        marginRight: 8,
                      }}
                    >
                      {exam.score} / {exam.totalQuestions} 分
                    </span>
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      正确率 {exam.accuracy}% · 用时 {formatDuration(exam.durationSeconds)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {new Date(exam.finishedAt).toLocaleString('zh-CN')}
                    {exam.autoSubmitted ? ' · 自动交卷' : ''}
                  </div>
                </div>
                <ChevronRight size={16} color="var(--text-muted)" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Question Type Accuracy */}
      <div className="card stack-md">
        <h2 className="section-title">
          <BarChart3 size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          各题型正确率
        </h2>
        <div className="stack-sm">
          {typeAccuracy.map((t) => (
            <div key={t.type}>
              <div className="row-between" style={{ fontSize: 13, marginBottom: 4 }}>
                <span>{t.label}</span>
                <span className="tabular" style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                  {t.accuracy !== null ? `${t.accuracy}%（${t.attempts} 题）` : '尚未测试'}
                </span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-seg"
                  style={{
                    width: `${t.accuracy ?? 0}%`,
                    background:
                      t.accuracy === null
                        ? 'transparent'
                        : t.accuracy >= 80
                        ? 'var(--emerald)'
                        : t.accuracy >= 60
                        ? 'var(--amber)'
                        : 'var(--rose)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Unit Accuracy */}
      <div className="card stack-md">
        <h2 className="section-title">各 Unit 答题正确率</h2>
        <div className="grid-2" style={{ gap: 10 }}>
          {unitAccuracy.map((u) => (
            <div
              key={u.unit}
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--bg-surface-alt)',
              }}
            >
              <div className="row-between" style={{ fontSize: 13, marginBottom: 5 }}>
                <strong>Unit {u.unit}</strong>
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {u.accuracy !== null ? `${u.accuracy}%` : '—'}
                </span>
              </div>
              <div className="progress-track" style={{ height: 6 }}>
                <div
                  className="progress-seg"
                  style={{
                    width: `${u.accuracy ?? 0}%`,
                    background:
                      u.accuracy === null
                        ? 'transparent'
                        : u.accuracy >= 80
                        ? 'var(--emerald)'
                        : u.accuracy >= 60
                        ? 'var(--amber)'
                        : 'var(--rose)',
                  }}
                />
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                {u.attempts > 0 ? `已测 ${u.attempts} 次` : '尚未测试'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Weakest Vocabulary Ranking */}
      <div className="card stack-md">
        <h2 className="section-title">
          <Flame size={16} style={{ verticalAlign: '-2px', marginRight: 6, color: 'var(--rose)' }} />
          薄弱词汇排行（按累计失误）
        </h2>
        {weakestWords.length === 0 ? (
          <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
            暂无失误记录。开始客观测试后，最容易出错的教材词汇会自动排在这里提醒重点攻克。
          </div>
        ) : (
          <div className="stack-sm">
            {weakestWords.map(({ entry, progress }, idx) => (
              <button
                key={entry.id}
                className="row-between"
                style={{
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-surface-alt)',
                  width: '100%',
                  textAlign: 'left',
                }}
                onClick={() => onJumpToWord(entry.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="tabular" style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', width: 18 }}>
                    #{idx + 1}
                  </span>
                  <div>
                    <strong style={{ fontSize: 14.5 }}>{entry.term}</strong>{' '}
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>U{entry.primaryUnit}</span>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{entry.meaning}</div>
                  </div>
                </div>
                <span className="pill pill-rose">错 {progress.wrongCount} 次</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
