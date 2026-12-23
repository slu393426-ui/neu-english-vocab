import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Target,
  Volume2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { VOCAB_LIST } from '../data/vocab';
import { UNITS } from '../data/vocab/units';
import { computeMasteryStatus, getWordProgress } from '../engine/srs';
import { ERROR_CATEGORY_LABELS, MASTERY_META, QUESTION_TYPE_LABELS } from '../utils/labels';
import { speakText } from '../utils/speech';
import type { ErrorCategory, VocabEntry } from '../types/vocab';

interface MistakesViewProps {
  onDrillMistakes: (words: VocabEntry[]) => void;
  onJumpToWord: (wordId: string) => void;
}

export const MistakesView: React.FC<MistakesViewProps> = ({
  onDrillMistakes,
  onJumpToWord,
}) => {
  const { state } = useAppState();
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'resolved'>('active');
  const [unitFilter, setUnitFilter] = useState<number | 'all'>('all');
  const [errorFilter, setErrorFilter] = useState<ErrorCategory | 'all'>('all');
  const [sortBy, setSortBy] = useState<'wrongCount' | 'recent' | 'mastery'>('wrongCount');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const allMistakeItems = useMemo(() => {
    const now = Date.now();
    return VOCAB_LIST.map((entry) => {
      const progress = getWordProgress(state.progress, entry.id);
      const status = computeMasteryStatus(progress, now);
      return { entry, progress, status };
    }).filter((item) => item.progress.inMistakeBook);
  }, [state.progress]);

  const activeCount = allMistakeItems.filter((i) => i.progress.activeMistake || i.status === 'weak').length;
  const resolvedCount = allMistakeItems.length - activeCount;

  const filtered = useMemo(() => {
    let list = allMistakeItems.filter((item) => {
      const isActive = item.progress.activeMistake || item.status === 'weak';
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'resolved' && isActive) return false;
      if (unitFilter !== 'all' && !item.entry.units.includes(unitFilter)) return false;
      if (
        errorFilter !== 'all' &&
        !item.progress.mistakeLogs.some((l) => l.errorCategory === errorFilter)
      ) {
        return false;
      }
      return true;
    });

    const masteryRank = { weak: 0, learning: 1, familiar: 2, mastered: 3, unlearned: 4 };
    list = [...list].sort((a, b) => {
      if (sortBy === 'wrongCount') return b.progress.wrongCount - a.progress.wrongCount;
      if (sortBy === 'recent') {
        const ta = a.progress.mistakeLogs[0]?.timestamp ?? 0;
        const tb = b.progress.mistakeLogs[0]?.timestamp ?? 0;
        return tb - ta;
      }
      return masteryRank[a.status] - masteryRank[b.status];
    });
    return list;
  }, [allMistakeItems, statusFilter, unitFilter, errorFilter, sortBy]);

  return (
    <div className="stack-md">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">错词本</h1>
          <p className="page-subtitle">自动收录每次答错的目标词，高频错词优先强化</p>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid-3">
        <div className="card" style={{ padding: 13 }}>
          <div style={{ fontSize: 12, color: 'var(--rose)', fontWeight: 700 }}>待攻克错词</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800, color: 'var(--rose)' }}>
            {activeCount}
          </div>
        </div>
        <div className="card" style={{ padding: 13 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>历史累计错词</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800 }}>
            {allMistakeItems.length}
          </div>
        </div>
        <div className="card" style={{ padding: 13 }}>
          <div style={{ fontSize: 12, color: 'var(--emerald)', fontWeight: 700 }}>已稳定攻克</div>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800, color: 'var(--emerald)' }}>
            {resolvedCount}
          </div>
        </div>
      </div>

      {/* Targeted Mistake Drill CTA */}
      {filtered.length > 0 && (
        <button
          className="btn btn-primary"
          style={{ width: '100%', minHeight: 48 }}
          onClick={() => onDrillMistakes(filtered.slice(0, 20).map((f) => f.entry))}
        >
          <Target size={17} />
          开始错词专项强化测试（优先抽选前 {Math.min(filtered.length, 20)} 词）
        </button>
      )}

      {/* Filters */}
      <div className="stack-sm">
        <div className="chip-row">
          {(
            [
              { id: 'active', label: `待攻克 (${activeCount})` },
              { id: 'all', label: `全部历史 (${allMistakeItems.length})` },
              { id: 'resolved', label: `已稳定 (${resolvedCount})` },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              className={`chip ${statusFilter === s.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="row-wrap" style={{ gap: 8 }}>
          <select
            className="text-input"
            style={{ width: 'auto', minHeight: 36, padding: '4px 10px', fontSize: 12.5 }}
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
          >
            <option value="all">全部 Unit</option>
            {UNITS.map((u) => (
              <option key={u.unit} value={u.unit}>
                Unit {u.unit}
              </option>
            ))}
          </select>

          <select
            className="text-input"
            style={{ width: 'auto', minHeight: 36, padding: '4px 10px', fontSize: 12.5 }}
            value={errorFilter}
            onChange={(e) => setErrorFilter(e.target.value as ErrorCategory | 'all')}
          >
            <option value="all">全部错因</option>
            {Object.entries(ERROR_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            className="text-input"
            style={{ width: 'auto', minHeight: 36, padding: '4px 10px', fontSize: 12.5 }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'wrongCount' | 'recent' | 'mastery')}
          >
            <option value="wrongCount">按错误次数排序</option>
            <option value="recent">按最近出错排序</option>
            <option value="mastery">按掌握程度排序</option>
          </select>
        </div>
      </div>

      {/* Mistake List */}
      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          {allMistakeItems.length === 0 ? (
            <>
              <CheckCircle2 size={32} color="var(--emerald)" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700, fontSize: 15 }}>错词本目前为空</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                在「测试」或「模拟考试」中答错的教材词汇会自动收录到这里，并记录错因历史。
              </div>
            </>
          ) : (
            <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
              当前筛选条件下暂无错词记录。
            </div>
          )}
        </div>
      ) : (
        <div className="stack-sm">
          {filtered.map(({ entry, progress, status }) => {
            const isExpanded = expandedId === entry.id;
            const errorCats = Array.from(new Set(progress.mistakeLogs.map((l) => l.errorCategory)));
            return (
              <div key={entry.id} className="card" style={{ padding: 14 }}>
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 17 }}>{entry.term}</strong>
                      <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{entry.pos}</span>
                      <span className={`pill ${MASTERY_META[status].pillClass}`}>
                        {MASTERY_META[status].label}
                      </span>
                      <span className="pill pill-rose">
                        <Flame size={11} /> 错 {progress.wrongCount} 次
                      </span>
                    </div>
                    <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                      {entry.meaning}
                    </div>
                    <div className="row-wrap" style={{ marginTop: 6, gap: 6 }}>
                      <span className="pill pill-neutral">Unit {entry.primaryUnit}</span>
                      {errorCats.map((cat) => (
                        <span key={cat} className="pill pill-amber">
                          {ERROR_CATEGORY_LABELS[cat]}
                        </span>
                      ))}
                      {progress.attempts > 0 && (
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          正确率 {Math.round((progress.correctCount / progress.attempts) * 100)}%（连对{' '}
                          {progress.streak}）
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      className="btn-icon"
                      style={{ width: 34, height: 34, minHeight: 34 }}
                      onClick={() => speakText(entry.term, state.settings.accent)}
                      aria-label="朗读"
                    >
                      <Volume2 size={15} />
                    </button>
                    <button
                      className="btn-icon"
                      style={{ width: 34, height: 34, minHeight: 34 }}
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      aria-label="展开历史"
                    >
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div
                    className="stack-sm"
                    style={{
                      marginTop: 12,
                      paddingTop: 12,
                      borderTop: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
                      历史错题记录（最近 {Math.min(progress.mistakeLogs.length, 5)} 条）
                    </div>
                    {progress.mistakeLogs.slice(0, 5).map((log, i) => (
                      <div
                        key={i}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: 'var(--bg-surface-alt)',
                          fontSize: 12.5,
                          lineHeight: 1.5,
                        }}
                      >
                        <div className="row-between" style={{ marginBottom: 3 }}>
                          <span style={{ fontWeight: 700, color: 'var(--accent)' }}>
                            {QUESTION_TYPE_LABELS[log.questionType]?.short ?? log.questionType}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {new Date(log.timestamp).toLocaleString('zh-CN', {
                              month: '2-digit',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)' }}>
                          <AlertCircle size={12} style={{ verticalAlign: '-1px', marginRight: 4, color: 'var(--rose)' }} />
                          误答：<strong style={{ color: 'var(--rose)' }}>{log.userAnswer}</strong> → 正解：
                          <strong style={{ color: 'var(--emerald)' }}>{log.correctAnswer}</strong>
                        </div>
                      </div>
                    ))}

                    <div className="grid-2" style={{ marginTop: 4 }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => onJumpToWord(entry.id)}
                      >
                        <BookOpen size={14} /> 精学词卡
                      </button>
                      <button
                        className="btn btn-soft btn-sm"
                        onClick={() => onDrillMistakes([entry])}
                      >
                        <Target size={14} /> 单测强化
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
