import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  List,
  Search,
  Shuffle,
  Sparkles,
  Target,
  Volume2,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { VOCAB_LIST } from '../data/vocab';
import { UNITS } from '../data/vocab/units';
import { computeMasteryStatus, getSmartReviewQueue, getWordProgress } from '../engine/srs';
import { formatSyllabusTag, MASTERY_META } from '../utils/labels';
import { speakText } from '../utils/speech';
import type { VocabEntry } from '../types/vocab';

type StudyMode = 'unit' | 'review' | 'random' | 'bookmarked' | 'browse';

interface StudyViewProps {
  initialMode?: StudyMode;
  initialUnit?: number;
  focusWordId?: string | null;
  onClearFocusWord?: () => void;
  onQuickTestWord: (entry: VocabEntry) => void;
}

export const StudyView: React.FC<StudyViewProps> = ({
  initialMode = 'unit',
  initialUnit,
  focusWordId,
  onClearFocusWord,
  onQuickTestWord,
}) => {
  const {
    state,
    daysUntilExam,
    markStudied,
    setLastStudyPosition,
    toggleBookmark,
    showToast,
  } = useAppState();

  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [selectedUnit, setSelectedUnit] = useState<number>(initialUnit ?? state.lastStudyUnit ?? 1);
  const [glossarySubFilter, setGlossarySubFilter] = useState<'all' | 'reading' | 'listening'>(
    state.settings.glossaryFilter
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(!state.settings.defaultHideMeaning);
  const [randomSeed, setRandomSeed] = useState(0);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialUnit) {
      setSelectedUnit(initialUnit);
      setCardIndex(0);
    }
  }, [initialUnit]);

  const baseFiltered = useMemo(() => {
    if (glossarySubFilter === 'all') return VOCAB_LIST;
    return VOCAB_LIST.filter((v) => v.sources.some((s) => s.glossary === glossarySubFilter));
  }, [glossarySubFilter]);

  const deck = useMemo<VocabEntry[]>(() => {
    if (mode === 'unit') {
      return baseFiltered.filter((v) => v.units.includes(selectedUnit));
    }
    if (mode === 'review') {
      const due = getSmartReviewQueue(baseFiltered, state.progress, daysUntilExam);
      return due.length > 0 ? due : baseFiltered.slice(0, 30);
    }
    if (mode === 'bookmarked') {
      return baseFiltered.filter((v) => getWordProgress(state.progress, v.id).bookmarked);
    }
    if (mode === 'random') {
      const arr = [...baseFiltered];
      // Deterministic Fisher-Yates seeded by randomSeed
      let s = randomSeed + 1337;
      const rand = () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
    // browse / search mode
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseFiltered.filter((v) => v.units.includes(selectedUnit));
    return baseFiltered.filter(
      (v) =>
        v.term.toLowerCase().includes(q) ||
        v.meaning.toLowerCase().includes(q) ||
        v.textbookFocus.toLowerCase().includes(q) ||
        v.sources.some((s) => s.meaningBook.toLowerCase().includes(q))
    );
  }, [mode, baseFiltered, selectedUnit, state.progress, daysUntilExam, randomSeed, searchQuery]);

  // Handle jump to specific word (e.g. from Mistakes or Stats)
  useEffect(() => {
    if (!focusWordId) return;
    const target = VOCAB_LIST.find((v) => v.id === focusWordId);
    if (!target) return;
    setGlossarySubFilter('all');
    setMode('unit');
    setSelectedUnit(target.primaryUnit);
    const unitDeck = VOCAB_LIST.filter((v) => v.units.includes(target.primaryUnit));
    const idx = unitDeck.findIndex((v) => v.id === focusWordId);
    if (idx >= 0) {
      setCardIndex(idx);
      setRevealed(true);
    }
    onClearFocusWord?.();
  }, [focusWordId, onClearFocusWord]);

  const safeIndex = deck.length > 0 ? Math.min(cardIndex, deck.length - 1) : 0;
  const current = deck[safeIndex] ?? null;

  useEffect(() => {
    if (mode === 'unit' && current) {
      setLastStudyPosition(selectedUnit, safeIndex);
    }
  }, [mode, selectedUnit, safeIndex, current, setLastStudyPosition]);

  const handlePlay = (text: string, accent: 'us' | 'uk', key: string) => {
    setSpeakingKey(key);
    speakText(text, accent, {
      onEnd: () => setSpeakingKey((prev) => (prev === key ? null : prev)),
      onError: (msg) => {
        setSpeakingKey(null);
        showToast(msg);
      },
    });
  };

  const handleReveal = () => {
    const nextRev = !revealed;
    setRevealed(nextRev);
    if (nextRev && current) {
      markStudied(current.id, mode === 'unit' ? selectedUnit : current.primaryUnit, safeIndex);
    }
  };

  const goCard = (delta: number) => {
    if (deck.length === 0) return;
    if (current && revealed) {
      markStudied(current.id, mode === 'unit' ? selectedUnit : current.primaryUnit, safeIndex);
    }
    const nextIdx = (safeIndex + delta + deck.length) % deck.length;
    setCardIndex(nextIdx);
    setRevealed(!state.settings.defaultHideMeaning);
  };

  // Desktop keyboard shortcuts (ArrowLeft/Right, Space to reveal, A to speak)
  useEffect(() => {
    if (mode === 'browse') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goCard(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goCard(-1);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleReveal();
      } else if (e.key.toLowerCase() === 'a' && current) {
        handlePlay(current.term, state.settings.accent, state.settings.accent);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const currentProgress = current ? getWordProgress(state.progress, current.id) : null;
  const currentMastery = currentProgress ? computeMasteryStatus(currentProgress) : 'unlearned';

  return (
    <div className="stack-md">
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">单词学习</h1>
          <p className="page-subtitle">主动回忆 · 先思考释义，再展开深度解析</p>
        </div>
        <select
          className="text-input"
          style={{ width: 'auto', minHeight: 36, padding: '4px 10px', fontSize: 12.5 }}
          value={glossarySubFilter}
          onChange={(e) => {
            setGlossarySubFilter(e.target.value as 'all' | 'reading' | 'listening');
            setCardIndex(0);
          }}
        >
          <option value="all">全部词表</option>
          <option value="reading">Reading 词表</option>
          <option value="listening">Listening 词表</option>
        </select>
      </div>

      {/* Mode Selector Chips */}
      <div className="chip-row">
        {(
          [
            { id: 'unit', label: '按 Unit 顺序' },
            { id: 'review', label: '智能待复习' },
            { id: 'random', label: '随机抽学' },
            { id: 'bookmarked', label: '我的收藏' },
            { id: 'browse', label: '搜索 / 词表' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            className={`chip ${mode === m.id ? 'active' : ''}`}
            onClick={() => {
              setMode(m.id);
              setCardIndex(0);
              setRevealed(!state.settings.defaultHideMeaning);
              if (m.id === 'random') setRandomSeed((s) => s + 1);
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Unit Selector Strip (for Unit & Browse modes) */}
      {(mode === 'unit' || (mode === 'browse' && !searchQuery.trim())) && (
        <div className="chip-row">
          {UNITS.map((u) => (
            <button
              key={u.unit}
              className={`chip ${selectedUnit === u.unit ? 'active' : ''}`}
              style={{ minHeight: 32, padding: '0 11px', fontSize: 12.5 }}
              onClick={() => {
                setSelectedUnit(u.unit);
                setCardIndex(0);
                setRevealed(!state.settings.defaultHideMeaning);
              }}
            >
              U{u.unit}
            </button>
          ))}
        </div>
      )}

      {/* Search Box in Browse mode */}
      {mode === 'browse' && (
        <div style={{ position: 'relative' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 14,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="text"
            className="text-input"
            style={{ paddingLeft: 40, paddingRight: 38 }}
            placeholder="搜索全书英文单词、词组或中文释义..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                padding: 6,
              }}
              onClick={() => setSearchQuery('')}
              aria-label="清除搜索"
            >
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {/* Browse List View */}
      {mode === 'browse' ? (
        <div className="stack-sm">
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            共匹配 <strong className="tabular">{deck.length}</strong> 条教材词汇（点击任意词条进入精学卡片）
          </div>
          {deck.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
              未找到匹配的教材词汇，请尝试其他关键词。
            </div>
          ) : (
            deck.map((item, idx) => {
              const p = getWordProgress(state.progress, item.id);
              const st = computeMasteryStatus(p);
              return (
                <button
                  key={item.id}
                  className="card"
                  style={{ textAlign: 'left', padding: '12px 14px', width: '100%' }}
                  onClick={() => {
                    setSelectedUnit(item.primaryUnit);
                    setMode('unit');
                    const unitList = baseFiltered.filter((v) => v.units.includes(item.primaryUnit));
                    const foundIdx = unitList.findIndex((v) => v.id === item.id);
                    setCardIndex(foundIdx >= 0 ? foundIdx : idx);
                    setRevealed(true);
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16 }}>{item.term}</strong>
                      <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{item.pos}</span>
                      <span className="ipa-text" style={{ fontSize: 12.5 }}>
                        {item.ipaUs || item.ipaUk}
                      </span>
                    </div>
                    <span className={`pill ${MASTERY_META[st].pillClass}`}>
                      {MASTERY_META[st].label}
                    </span>
                  </div>
                  <div className="row-between">
                    <span style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{item.meaning}</span>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                      U{item.primaryUnit}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      ) : !current ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
            {mode === 'bookmarked' ? '还没有收藏任何单词' : '当前筛选下暂无词条'}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {mode === 'bookmarked'
              ? '学习时点击卡片右上角书签即可收藏重点词条。'
              : '请切换其他 Unit 或词表筛选条件。'}
          </div>
        </div>
      ) : (
        /* Active Recall Flashcard */
        <div className="stack-md">
          {/* Deck Progress Strip */}
          <div className="row-between" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            <span>
              {mode === 'unit' && `Unit ${selectedUnit} · ${UNITS[selectedUnit - 1]?.title ?? ''}`}
              {mode === 'review' && '智能复习队列（薄弱与到期优先）'}
              {mode === 'random' && '全书随机抽学'}
              {mode === 'bookmarked' && '我的重点收藏'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {mode === 'random' && (
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ minHeight: 28, padding: '0 9px', fontSize: 12 }}
                  onClick={() => {
                    setRandomSeed((s) => s + 1);
                    setCardIndex(0);
                    setRevealed(!state.settings.defaultHideMeaning);
                  }}
                >
                  <Shuffle size={12} /> 换一批
                </button>
              )}
              <span className="tabular" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {safeIndex + 1} / {deck.length}
              </span>
            </div>
          </div>

          <div className="card card-lg stack-md">
            {/* Top Metadata Row */}
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <div className="row-wrap" style={{ gap: 6 }}>
                <span className={`pill ${MASTERY_META[currentMastery].pillClass}`}>
                  {MASTERY_META[currentMastery].label}
                </span>
                {current.sources.slice(0, 2).map((s, i) => (
                  <span key={i} className="pill pill-neutral">
                    U{s.unit} · {s.glossary === 'reading' ? 'Reading' : 'Listening'} {s.section} · P.{s.bookPage}
                  </span>
                ))}
                {current.cefr && <span className="pill pill-accent">CEFR {current.cefr}</span>}
                {formatSyllabusTag(current.syllabusLevel) && (
                  <span className="pill pill-violet">{formatSyllabusTag(current.syllabusLevel)}</span>
                )}
              </div>

              <button
                className="btn-icon"
                style={{
                  color: currentProgress?.bookmarked ? 'var(--amber)' : 'var(--text-muted)',
                  borderColor: currentProgress?.bookmarked ? 'var(--amber-border)' : undefined,
                  background: currentProgress?.bookmarked ? 'var(--amber-soft)' : undefined,
                }}
                onClick={() => toggleBookmark(current.id)}
                aria-label="收藏单词"
              >
                <Bookmark size={18} fill={currentProgress?.bookmarked ? 'currentColor' : 'none'} />
              </button>
            </div>

            {/* Word Headword & Phonetics */}
            <div style={{ padding: '6px 0 4px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: current.term.length > 22 ? 24 : 30,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    lineHeight: 1.2,
                  }}
                >
                  {current.term}
                </h2>
                {current.pos && (
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: 'var(--accent)',
                      background: 'var(--accent-soft)',
                      padding: '2px 8px',
                      borderRadius: 6,
                    }}
                  >
                    {current.pos}
                  </span>
                )}
              </div>

              {/* UK & US Pronunciation Buttons */}
              <div className="row-wrap" style={{ marginTop: 12, gap: 8 }}>
                <button
                  className={`btn btn-sm ${speakingKey === 'us' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => handlePlay(current.term, 'us', 'us')}
                >
                  <Volume2 size={15} />
                  <span>美</span>
                  <span className="ipa-text" style={{ color: speakingKey === 'us' ? '#fff' : undefined }}>
                    {current.ipaUs || current.ipaUk || '朗读'}
                  </span>
                </button>
                <button
                  className={`btn btn-sm ${speakingKey === 'uk' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => handlePlay(current.term, 'uk', 'uk')}
                >
                  <Volume2 size={15} />
                  <span>英</span>
                  <span className="ipa-text" style={{ color: speakingKey === 'uk' ? '#fff' : undefined }}>
                    {current.ipaUk || current.ipaUs || '朗读'}
                  </span>
                </button>
              </div>
            </div>

            {/* Active Recall Gate */}
            {!revealed ? (
              <button
                onClick={handleReveal}
                style={{
                  width: '100%',
                  padding: '34px 18px',
                  borderRadius: 16,
                  border: '1.5px dashed var(--border-strong)',
                  background: 'var(--bg-surface-alt)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  color: 'var(--text-secondary)',
                }}
              >
                <Eye size={22} color="var(--accent)" />
                <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>
                  先在脑中回忆释义与搭配，点击揭示解析
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  主动回忆提取比直接看答案记忆留存率高 2 倍以上
                </span>
              </button>
            ) : (
              <div className="stack-md" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 16 }}>
                {/* Textbook Definition & Core Exam Focus */}
                <div className="stack-sm">
                  <div style={{ fontSize: 19, fontWeight: 800, color: 'var(--text-primary)' }}>
                    {current.meaning}
                  </div>
                  {current.textbookFocus && (
                    <div
                      style={{
                        background: 'var(--accent-soft)',
                        border: '1px solid var(--accent-border)',
                        borderRadius: 12,
                        padding: '10px 12px',
                        fontSize: 13.5,
                        color: 'var(--text-primary)',
                      }}
                    >
                      <strong style={{ color: 'var(--accent)' }}>教材重点义项：</strong>
                      {current.textbookFocus}
                    </div>
                  )}
                </div>

                {/* Collocations */}
                {current.collocations.length > 0 && (
                  <div className="stack-sm">
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                      常见搭配（辅助知识）
                    </div>
                    <div className="stack-sm" style={{ gap: 6 }}>
                      {current.collocations.map((c, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '8px 12px',
                            borderRadius: 10,
                            background: 'var(--bg-surface-alt)',
                            fontSize: 13.5,
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>{c.en}</span>
                          <span style={{ color: 'var(--text-secondary)', textAlign: 'right' }}>{c.zh}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Memory Method / Roots */}
                {(current.memory.roots || current.memory.tip) && (
                  <div className="stack-sm">
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                      词根词缀与记忆方法
                    </div>
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: 12,
                        background: 'var(--bg-surface-alt)',
                        fontSize: 13.5,
                        lineHeight: 1.6,
                      }}
                    >
                      {current.memory.roots && (
                        <div style={{ fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>
                          <Sparkles size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                          {current.memory.roots}
                        </div>
                      )}
                      <div style={{ color: 'var(--text-secondary)' }}>{current.memory.tip}</div>
                    </div>
                  </div>
                )}

                {/* Word Forms */}
                {current.wordForms.length > 0 && (
                  <div className="stack-sm">
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                      常见词形变化与派生（辅助知识）
                    </div>
                    <div className="row-wrap">
                      {current.wordForms.map((wf, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 10,
                            border: '1px solid var(--border-subtle)',
                            fontSize: 13,
                          }}
                        >
                          <strong>{wf.form}</strong>{' '}
                          <span style={{ color: 'var(--accent)', fontSize: 12 }}>{wf.pos}</span>{' '}
                          <span style={{ color: 'var(--text-secondary)' }}>{wf.meaning}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Confusables */}
                {current.confusables.length > 0 && (
                  <div className="stack-sm">
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                      易混词 / 近义词辨析（辅助知识）
                    </div>
                    {current.confusables.map((cf, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          border: '1px solid var(--amber-border)',
                          background: 'var(--amber-soft)',
                          fontSize: 13.5,
                          lineHeight: 1.55,
                        }}
                      >
                        <strong>{cf.word}</strong>
                        {cf.pos ? ` (${cf.pos})` : ''} — {cf.meaning}
                        <div style={{ color: 'var(--text-secondary)', marginTop: 3 }}>{cf.diff}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Examples */}
                {current.examples.length > 0 && (
                  <div className="stack-sm">
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>
                      双语例句
                    </div>
                    {current.examples.map((ex, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '11px 13px',
                          borderRadius: 12,
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-surface)',
                        }}
                      >
                        <div className="row-between" style={{ alignItems: 'flex-start' }}>
                          <div style={{ fontSize: 14.5, fontWeight: 500, lineHeight: 1.55 }}>
                            {ex.en}
                          </div>
                          <button
                            className="btn-icon"
                            style={{ width: 32, height: 32, minHeight: 32, flexShrink: 0 }}
                            onClick={() => handlePlay(ex.en, state.settings.accent, `ex-${idx}`)}
                            aria-label="朗读例句"
                          >
                            <Volume2 size={14} />
                          </button>
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                          {ex.zh}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Objective Test CTA (instead of self-rating "I know it") */}
                <div
                  className="row-between"
                  style={{
                    paddingTop: 6,
                    borderTop: '1px solid var(--border-subtle)',
                    fontSize: 12.5,
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>
                    客观答题记录：{currentProgress?.correctCount ?? 0}/{currentProgress?.attempts ?? 0} 正确
                  </span>
                  <button
                    className="btn btn-soft btn-sm"
                    onClick={() => onQuickTestWord(current)}
                  >
                    <Target size={14} />
                    立即检验本词
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* One-hand Bottom Action Bar */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr 1fr', gap: 8 }}>
            <button
              className="btn btn-secondary"
              style={{ whiteSpace: 'nowrap', padding: '0 10px', gap: 4, fontSize: 13.5 }}
              onClick={() => goCard(-1)}
            >
              <ChevronLeft size={17} style={{ flexShrink: 0 }} />
              上一词
            </button>
            <button
              className="btn btn-primary"
              style={{ whiteSpace: 'nowrap', padding: '0 12px', fontSize: 13.5 }}
              onClick={handleReveal}
            >
              {revealed ? <EyeOff size={16} style={{ flexShrink: 0 }} /> : <Eye size={16} style={{ flexShrink: 0 }} />}
              {revealed ? '隐藏答案' : '显示解析'}
            </button>
            <button
              className="btn btn-secondary"
              style={{ whiteSpace: 'nowrap', padding: '0 10px', gap: 4, fontSize: 13.5 }}
              onClick={() => goCard(1)}
            >
              下一词
              <ChevronRight size={17} style={{ flexShrink: 0 }} />
            </button>
          </div>

          {/* Quick switch to list */}
          <div style={{ textAlign: 'center' }}>
            <button
              className="btn btn-sm"
              style={{ color: 'var(--text-muted)' }}
              onClick={() => setMode('browse')}
            >
              <List size={14} /> 查看本单元完整词表
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
