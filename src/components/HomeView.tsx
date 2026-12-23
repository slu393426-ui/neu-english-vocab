import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  Flame,
  Play,
  RefreshCw,
  Settings,
  Target,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { VOCAB_LIST } from '../data/vocab';
import { TEXTBOOK_META, UNITS } from '../data/vocab/units';
import { computeMasteryStatus, computeSummaryStats, getWordProgress } from '../engine/srs';

interface HomeViewProps {
  onContinueStudy: (unit?: number) => void;
  onStartSmartReview: () => void;
  onOpenQuizSetup: (preset?: { unit?: number; scope?: 'all' | 'weak' | 'due' | 'mistakes' }) => void;
  onStartMockExam: () => void;
  onOpenSettings: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onContinueStudy,
  onStartSmartReview,
  onOpenQuizSetup,
  onStartMockExam,
  onOpenSettings,
}) => {
  const { state, daysUntilExam } = useAppState();

  const filteredVocab = useMemo(() => {
    if (state.settings.glossaryFilter === 'all') return VOCAB_LIST;
    return VOCAB_LIST.filter((v) =>
      v.sources.some((s) => s.glossary === state.settings.glossaryFilter)
    );
  }, [state.settings.glossaryFilter]);

  const summary = useMemo(
    () => computeSummaryStats(filteredVocab, state),
    [filteredVocab, state]
  );

  const unitStats = useMemo(() => {
    const now = Date.now();
    return UNITS.map((u) => {
      const words = filteredVocab.filter((v) => v.units.includes(u.unit));
      let mastered = 0;
      let familiar = 0;
      let learning = 0;
      let weak = 0;
      for (const w of words) {
        const st = computeMasteryStatus(getWordProgress(state.progress, w.id), now);
        if (st === 'mastered') mastered++;
        else if (st === 'familiar') familiar++;
        else if (st === 'learning') learning++;
        else if (st === 'weak') weak++;
      }
      const total = words.length;
      const pct = total > 0 ? Math.round(((mastered + familiar * 0.6) / total) * 100) : 0;
      return { ...u, total, mastered, familiar, learning, weak, pct };
    });
  }, [filteredVocab, state.progress]);

  const lastMock = state.mockExams[0];

  return (
    <div className="stack-lg">
      {/* Top Bar */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">期末词汇冲刺</h1>
          <p className="page-subtitle">
            {TEXTBOOK_META.title} · Unit 1–10
            {state.settings.glossaryFilter !== 'all'
              ? ` · 仅 ${state.settings.glossaryFilter === 'reading' ? 'Reading' : 'Listening'}`
              : ''}
          </p>
        </div>
        <button className="btn-icon" onClick={onOpenSettings} aria-label="打开设置">
          <Settings size={19} />
        </button>
      </div>

      {/* Exam Countdown Hero */}
      <div className="hero-card">
        <div className="row-between" style={{ alignItems: 'flex-start', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 12, opacity: 0.85, fontWeight: 600, letterSpacing: '0.02em' }}>
              东北大学 · 大学英语期末词汇冲刺
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 14, opacity: 0.9 }}>距 {state.settings.examDate} 考试</span>
              <span className="tabular" style={{ fontSize: 38, fontWeight: 800, lineHeight: 1 }}>
                {daysUntilExam}
              </span>
              <span style={{ fontSize: 15, fontWeight: 700 }}>天</span>
            </div>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.22)',
              borderRadius: 12,
              padding: '7px 11px',
              textAlign: 'right',
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 700 }}>目标 20 / 20 分</div>
            <div style={{ opacity: 0.88 }}>20 题 · 限时 10 分钟</div>
          </div>
        </div>

        {/* Overall Mastery Bar */}
        <div style={{ marginBottom: 14 }}>
          <div className="row-between" style={{ fontSize: 12, opacity: 0.92, marginBottom: 6 }}>
            <span>全书熟练掌握度</span>
            <span className="tabular" style={{ fontWeight: 700 }}>
              {summary.mastered} / {summary.total}（
              {summary.total > 0 ? Math.round((summary.mastered / summary.total) * 100) : 0}%）
            </span>
          </div>
          <div
            style={{
              height: 8,
              borderRadius: 999,
              background: 'rgba(255,255,255,0.2)',
              overflow: 'hidden',
              display: 'flex',
            }}
          >
            <div
              style={{
                width: `${summary.total ? (summary.mastered / summary.total) * 100 : 0}%`,
                background: '#34D399',
              }}
            />
            <div
              style={{
                width: `${summary.total ? (summary.familiar / summary.total) * 100 : 0}%`,
                background: '#FBBF24',
              }}
            />
            <div
              style={{
                width: `${summary.total ? (summary.learning / summary.total) * 100 : 0}%`,
                background: '#93C5FD',
              }}
            />
          </div>
        </div>

        {/* Hero Primary CTAs */}
        <div className="grid-2">
          <button
            className="btn"
            style={{
              background: '#ffffff',
              color: '#1e3a8a',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              padding: '0 12px',
              fontSize: 13.5,
            }}
            onClick={() => onContinueStudy(state.lastStudyUnit)}
          >
            <Play size={15} fill="currentColor" style={{ flexShrink: 0 }} />
            继续学习 U{state.lastStudyUnit}
          </button>
          <button
            className="btn"
            style={{
              background: 'rgba(255,255,255,0.16)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.28)',
              whiteSpace: 'nowrap',
              padding: '0 12px',
              fontSize: 13.5,
            }}
            onClick={onStartSmartReview}
          >
            <RefreshCw size={15} style={{ flexShrink: 0 }} />
            今日复习 ({summary.dueToday})
          </button>
        </div>
      </div>

      {/* Real KPI Grid */}
      <div className="grid-4">
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>教材词汇总量</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>
            {summary.total}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            已学习 <span className="tabular">{summary.studied}</span> 词
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--emerald)', fontWeight: 700 }}>熟练掌握</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--emerald)' }}>
            {summary.mastered}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            基本掌握 <span className="tabular">{summary.familiar}</span> 词
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--rose)', fontWeight: 700 }}>薄弱词汇</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--rose)' }}>
            {summary.weak}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            待攻克错词 <span className="tabular">{summary.mistakesActive}</span>
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--amber)', fontWeight: 700 }}>今日待复习</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800, marginTop: 4, color: 'var(--amber)' }}>
            {summary.dueToday}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            学习中 <span className="tabular">{summary.learning}</span> 词
          </div>
        </div>
      </div>

      {/* Quick Action Shortcuts */}
      <div className="grid-2">
        <button
          className="card"
          style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 8 }}
          onClick={() => onOpenQuizSetup({ scope: summary.weak > 0 ? 'weak' : 'all' })}
        >
          <div className="row-between" style={{ width: '100%' }}>
            <span className="pill pill-accent">
              <ClipboardCheck size={13} /> 客观检测
            </span>
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>专项 / 综合测试</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            8 种题型自由组合，杜绝“伪掌握”
          </div>
        </button>

        <button
          className="card"
          style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 8 }}
          onClick={onStartMockExam}
        >
          <div className="row-between" style={{ width: '100%' }}>
            <span className="pill pill-amber">
              <Clock size={13} /> 10 分钟限时
            </span>
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>期末模拟考试</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            {lastMock
              ? `上次模考 ${lastMock.score}/${lastMock.totalQuestions} 分（${lastMock.accuracy}%）`
              : '20 题 / 满分 20 分 · 全真计时演练'}
          </div>
        </button>
      </div>

      {/* Unit 1-10 Progress */}
      <div>
        <div className="section-header">
          <h2 className="section-title">各 Unit 掌握进度</h2>
          <div className="row-wrap" style={{ fontSize: 11, color: 'var(--text-muted)', gap: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--emerald)' }} />
              熟练
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--amber)' }} />
              基本
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--rose)' }} />
              薄弱
            </span>
          </div>
        </div>

        <div className="stack-sm">
          {unitStats.map((u) => (
            <div key={u.unit} className="card" style={{ padding: '13px 15px' }}>
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="pill pill-accent">Unit {u.unit}</span>
                    <span style={{ fontWeight: 700, fontSize: 14.5 }}>{u.title}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.zhTitle}</span>
                  </div>
                </div>
                <span className="tabular" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', flexShrink: 0 }}>
                  {u.mastered}/{u.total}
                </span>
              </div>

              <div className="progress-track" style={{ marginBottom: 10 }}>
                <div
                  className="progress-seg"
                  style={{ width: `${u.total ? (u.mastered / u.total) * 100 : 0}%`, background: 'var(--emerald)' }}
                />
                <div
                  className="progress-seg"
                  style={{ width: `${u.total ? (u.familiar / u.total) * 100 : 0}%`, background: 'var(--amber)' }}
                />
                <div
                  className="progress-seg"
                  style={{ width: `${u.total ? (u.learning / u.total) * 100 : 0}%`, background: 'var(--accent)' }}
                />
                <div
                  className="progress-seg"
                  style={{ width: `${u.total ? (u.weak / u.total) * 100 : 0}%`, background: 'var(--rose)' }}
                />
              </div>

              <div className="row-between">
                <div className="row-wrap" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  <span>共 {u.total} 词</span>
                  {u.weak > 0 && (
                    <span style={{ color: 'var(--rose)', fontWeight: 600 }}>
                      <Flame size={11} style={{ verticalAlign: '-1px' }} /> 薄弱 {u.weak}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                    onClick={() => onContinueStudy(u.unit)}
                  >
                    <BookOpen size={13} />
                    学习
                  </button>
                  <button
                    className="btn btn-soft btn-sm"
                    style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                    onClick={() => onOpenQuizSetup({ unit: u.unit })}
                  >
                    <Target size={13} />
                    自测
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
