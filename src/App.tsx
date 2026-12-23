import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Home,
  Settings,
} from 'lucide-react';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { HomeView } from './components/HomeView';
import { StudyView } from './components/StudyView';
import { QuizView } from './components/QuizView';
import { MistakesView } from './components/MistakesView';
import { StatsView } from './components/StatsView';
import { MockExamView } from './components/MockExamView';
import { SettingsModal } from './components/SettingsModal';
import { VOCAB_LIST } from './data/vocab';
import { computeSummaryStats } from './engine/srs';
import type { MockExamRecord, QuizMode, VocabEntry } from './types/vocab';

type TabId = 'home' | 'study' | 'quiz' | 'mistakes' | 'stats';

interface QuizLaunchPreset {
  unit?: number;
  scope?: 'all' | 'unmastered' | 'weak' | 'mistakes' | 'due' | 'bookmarked';
  mode?: QuizMode;
  autoStart?: boolean;
  specificWords?: VocabEntry[];
}

const AppShell: React.FC = () => {
  const { state, toast } = useAppState();
  const [tab, setTab] = useState<TabId>('home');
  const [studyMode, setStudyMode] = useState<'unit' | 'review' | 'random' | 'bookmarked' | 'browse'>('unit');
  const [studyUnit, setStudyUnit] = useState<number | undefined>(undefined);
  const [focusWordId, setFocusWordId] = useState<string | null>(null);
  const [quizPreset, setQuizPreset] = useState<QuizLaunchPreset | null>(null);
  const [mockExamActive, setMockExamActive] = useState(false);
  const [reviewMockRecord, setReviewMockRecord] = useState<MockExamRecord | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const summary = useMemo(() => computeSummaryStats(VOCAB_LIST, state), [state]);

  const navItems: Array<{ id: TabId; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'home', label: '首页', icon: Home },
    { id: 'study', label: '学习', icon: BookOpen },
    { id: 'quiz', label: '测试', icon: ClipboardCheck },
    { id: 'mistakes', label: '错词', icon: AlertTriangle, badge: summary.mistakesActive || undefined },
    { id: 'stats', label: '统计', icon: BarChart3 },
  ];

  const handleOpenStudy = (unit?: number) => {
    setMockExamActive(false);
    setStudyMode('unit');
    setStudyUnit(unit ?? state.lastStudyUnit);
    setTab('study');
  };

  const handleStartSmartReview = () => {
    setMockExamActive(false);
    setStudyMode('review');
    setTab('study');
  };

  const handleOpenQuiz = (preset?: QuizLaunchPreset) => {
    setMockExamActive(false);
    if (preset) setQuizPreset(preset);
    setTab('quiz');
  };

  const handleJumpToWord = (wordId: string) => {
    setMockExamActive(false);
    setFocusWordId(wordId);
    setTab('study');
  };

  const handleQuickTestWord = (entry: VocabEntry) => {
    setMockExamActive(false);
    setQuizPreset({ specificWords: [entry], mode: 'context-mc' });
    setTab('quiz');
  };

  const handleDrillWords = (words: VocabEntry[]) => {
    setMockExamActive(false);
    setReviewMockRecord(null);
    setQuizPreset({ specificWords: words, mode: 'mixed' });
    setTab('quiz');
  };

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="desktop-sidebar">
        <div className="sidebar-brand">
          <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.02em' }}>东大英语词考</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            新通用大学英语 1 · 期末冲刺
          </div>
        </div>

        <nav className="stack-sm" style={{ flex: 1 }}>
          {navItems.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              className={`sidebar-nav-btn ${!mockExamActive && tab === id ? 'active' : ''}`}
              onClick={() => {
                setMockExamActive(false);
                setReviewMockRecord(null);
                setTab(id);
              }}
            >
              <Icon size={18} />
              <span style={{ flex: 1, textAlign: 'left' }}>{label}</span>
              {badge ? (
                <span className="pill pill-rose tabular" style={{ fontSize: 11 }}>
                  {badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <button className="sidebar-nav-btn" onClick={() => setSettingsOpen(true)}>
          <Settings size={18} />
          <span>设置与备份</span>
        </button>
      </aside>

      {/* Main Content */}
      <main className="app-main">
        {mockExamActive ? (
          <MockExamView
            reviewRecord={reviewMockRecord}
            onExit={() => {
              setMockExamActive(false);
              setReviewMockRecord(null);
            }}
            onDrillWrongWords={handleDrillWords}
          />
        ) : (
          <>
            {tab === 'home' && (
              <HomeView
                onContinueStudy={handleOpenStudy}
                onStartSmartReview={handleStartSmartReview}
                onOpenQuizSetup={(p) => handleOpenQuiz(p)}
                onStartMockExam={() => {
                  setReviewMockRecord(null);
                  setMockExamActive(true);
                }}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {tab === 'study' && (
              <StudyView
                initialMode={studyMode}
                initialUnit={studyUnit}
                focusWordId={focusWordId}
                onClearFocusWord={() => setFocusWordId(null)}
                onQuickTestWord={handleQuickTestWord}
              />
            )}

            {tab === 'quiz' && (
              <QuizView
                preset={quizPreset}
                onConsumePreset={() => setQuizPreset(null)}
                onStartMockExam={() => {
                  setReviewMockRecord(null);
                  setMockExamActive(true);
                }}
                onJumpToWord={handleJumpToWord}
              />
            )}

            {tab === 'mistakes' && (
              <MistakesView
                onDrillMistakes={handleDrillWords}
                onJumpToWord={handleJumpToWord}
              />
            )}

            {tab === 'stats' && (
              <StatsView
                onOpenMockReport={(rec) => {
                  setReviewMockRecord(rec);
                  setMockExamActive(true);
                }}
                onJumpToWord={handleJumpToWord}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom 5-Tab Navigation (hidden during active mock exam to prevent accidental exits) */}
      {!mockExamActive && (
        <nav className="bottom-nav" aria-label="主导航">
          {navItems.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              className={`nav-item ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              <span className="nav-item-icon">
                <Icon size={20} strokeWidth={tab === id ? 2.3 : 1.9} />
              </span>
              <span>{label}</span>
              {badge ? <span className="nav-badge tabular">{badge > 99 ? '99+' : badge}</span> : null}
            </button>
          ))}
        </nav>
      )}

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};

export function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  );
}

export default App;
