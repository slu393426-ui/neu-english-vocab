import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  Flame,
  Moon,
  Play,
  RefreshCw,
  Settings,
  Sun,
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
  const { state, resolvedTheme, daysUntilExam, updateSettings } = useAppState();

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
  const masteredPct = summary.total > 0 ? Math.round((summary.mastered / summary.total) * 100) : 0;

  return (
    <div className="stack-lg">
      {/* Top Bar with quick theme toggle & settings */}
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
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn-icon"
            onClick={() => updateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })}
            aria-label="切换深浅色模式"
            title={resolvedTheme === 'dark' ? '切换浅色模式' : '切换深色模式'}
          >
            {resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button className="btn-icon" onClick={onOpenSettings} aria-label="打开设置">
            <Settings size={18} />
          </button>
        </div>
      </div>

      {/* Exam Countdown Hero */}
      <div className="hero-card">
        <div className="row-between hero-inner-clear" style={{ alignItems: 'flex-start', marginBottom: 16 }}>
          <div className="hero-inner-clear">
            <div style={{ fontSize: 12, opacity: 0.84, fontWeight: 600, letterSpacing: '0.02em' }}>
              东北大学 · 大学英语期末词汇冲刺
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginTop: 6 }}>
              <span style={{ fontSize: 13.5, opacity: 0.9 }}>距 {state.settings.examDate}</span>
              <span className="tabular" style={{ fontSize: 40, fontWeight: 800, lineHeight: 1 }}>
                {daysUntilExam}
              </span>
              <span style={{ fontSize: 15, fontWeight: 700 }}>天</span>
            </div>
          </div>
          <div className="hero-goal-badge">
            <div style={{ fontWeight: 700 }}>目标 20 / 20 分</div>
            <div style={{ opacity: 0.86 }}>20 题 · 10 分钟</div>
          </div>
        </div>

        {/* Overall Mastery Bar */}
        <div className="hero-inner-clear" style={{ marginBottom: 16 }}>
          <div className="row-between hero-inner-clear" style={{ fontSize: 12, opacity: 0.92, marginBottom: 7 }}>
            <span>全书熟练掌握度</span>
            <span className="tabular" style={{ fontWeight: 700 }}>
              {summary.mastered} / {summary.total}（{masteredPct}%）
            </span>
          </div>
          <div className="hero-progress-track">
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
        <div className="grid-2 hero-inner-clear">
          <button
            className="btn hero-btn-primary"
            onClick={() => onContinueStudy(state.lastStudyUnit)}
          >
            <Play size={15} fill="currentColor" style={{ flexShrink: 0 }} />
            继续学习 U{state.lastStudyUnit}
          </button>
          <button
            className="btn hero-btn-ghost"
            onClick={onStartSmartReview}
          >
            <RefreshCw size={15} style={{ flexShrink: 0 }} />
            今日复习 ({summary.dueToday})
          </button>
        </div>
      </div>

      {/* Refined 2x2 KPI Grid */}
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-label">
            <span className="kpi-dot" style={{ backgroundColor: 'var(--accent)' }} />
            教材词汇总量
          </div>
          <div className="kpi-value tabular">{summary.total}</div>
          <div className="kpi-sub">
            已学习 <span className="tabular">{summary.studied}</span> 词
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label" style={{ color: 'var(--emerald)' }}>
            <span className="kpi-dot" style={{ backgroundColor: 'var(--emerald)' }} />
            熟练掌握
          </div>
          <div className="kpi-value tabular" style={{ color: 'var(--emerald)' }}>
            {summary.mastered}
          </div>
          <div className="kpi-sub">
            基本掌握 <span className="tabular">{summary.familiar}</span> 词
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label" style={{ color: 'var(--rose)' }}>
            <span className="kpi-dot" style={{ backgroundColor: 'var(--rose)' }} />
            薄弱词汇
          </div>
          <div className="kpi-value tabular" style={{ color: 'var(--rose)' }}>
            {summary.weak}
          </div>
          <div className="kpi-sub">
            待攻克错词 <span className="tabular">{summary.mistakesActive}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label" style={{ color: 'var(--amber)' }}>
            <span className="kpi-dot" style={{ backgroundColor: 'var(--amber)' }} />
            今日待复习
          </div>
          <div className="kpi-value tabular" style={{ color: 'var(--amber)' }}>
            {summary.dueToday}
          </div>
          <div className="kpi-sub">
            学习中 <span className="tabular">{summary.learning}</span> 词
          </div>
        </div>
      </div>

      {/* Polished Quick Action Tiles */}
      <div className="grid-2">
        <button
          className="action-tile"
          onClick={() => onOpenQuizSetup({ scope: summary.weak > 0 ? 'weak' : 'all' })}
        >
          <div className="row-between" style={{ width: '100%' }}>
            <span
              className="action-tile-icon"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <ClipboardCheck size={18} />
            </span>
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>专项 / 综合测试</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>
              8 种客观题型，杜绝伪掌握
            </div>
          </div>
        </button>

        <button className="action-tile" onClick={onStartMockExam}>
          <div className="row-between" style={{ width: '100%' }}>
            <span
              className="action-tile-icon"
              style={{ backgroundColor: 'var(--amber-soft)', color: 'var(--amber)' }}
            >
              <Clock size={18} />
            </span>
            <ArrowRight size={16} color="var(--text-muted)" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>期末模拟考试</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>
              {lastMock
                ? `上次 ${lastMock.score}/${lastMock.totalQuestions} 分（${lastMock.accuracy}%）`
                : '20 题 / 10 分钟全真计时'}
            </div>
          </div>
        </button>
      </div>

      {/* Unit 1-10 Progress */}
      <div>
        <div className="section-header">
          <h2 className="section-title">各 Unit 掌握进度</h2>
          <div className="row-wrap" style={{ fontSize: 11, color: 'var(--text-muted)', gap: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: 'var(--emerald)' }} />
              熟练
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: 'var(--amber)' }} />
              基本
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: 'var(--rose)' }} />
              薄弱
            </span>
          </div>
        </div>

        <div className="stack-sm">
          {unitStats.map((u) => (
            <div key={u.unit} className="card" style={{ padding: '13px 15px' }}>
              <div className="row-between" style={{ marginBottom: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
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
                  style={{ width: `${u.total ? (u.mastered / u.total) * 100 : 0}%`, backgroundColor: 'var(--emerald)' }}
                />
                <div
                  className="progress-seg"
                  style={{ width: `${u.total ? (u.familiar / u.total) * 100 : 0}%`, backgroundColor: 'var(--amber)' }}
                />
                <div
                  className="progress-seg"
                  style={{ width: `${u.total ? (u.learning / u.total) * 100 : 0}%`, backgroundColor: 'var(--accent)' }}
                />
                <div
                  className="progress-seg"
                  style={{ width: `${u.total ? (u.weak / u.total) * 100 : 0}%`, backgroundColor: 'var(--rose)' }}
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
