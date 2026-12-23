import type { ErrorCategory, MasteryStatus, QuestionType, QuizMode, SyllabusLevel } from '../types/vocab';

export const MASTERY_META: Record<
  MasteryStatus,
  { label: string; pillClass: string; color: string }
> = {
  unlearned: { label: '未学习', pillClass: 'pill-neutral', color: 'var(--border-strong)' },
  learning: { label: '学习中', pillClass: 'pill-accent', color: 'var(--accent)' },
  weak: { label: '薄弱', pillClass: 'pill-rose', color: 'var(--rose)' },
  familiar: { label: '基本掌握', pillClass: 'pill-amber', color: 'var(--amber)' },
  mastered: { label: '熟练掌握', pillClass: 'pill-emerald', color: 'var(--emerald)' },
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, { label: string; short: string; desc: string }> = {
  'en2zh-mc': { label: '英译中选择题', short: '英译中选择', desc: '看英文选教材中文释义' },
  'en2zh-input': { label: '英译中输入题', short: '英译中输入', desc: '看英文手写中文核心义项' },
  'zh2en-mc': { label: '中译英选择题', short: '中译英选择', desc: '看中文选对应英文词条' },
  'zh2en-spell': { label: '中译英拼写题', short: '中译英拼写', desc: '看中文释义完整拼写英文' },
  'context-mc': { label: '语境词汇选择题', short: '语境词汇', desc: '结合英文句意选词填空' },
  'collocation-mc': { label: '固定搭配选择题', short: '固定搭配', desc: '考查教材常见动宾/介词搭配' },
  'wordform-mc': { label: '词性与词形变化题', short: '词性词形', desc: '辨析派生词与词性转换' },
  'confusable-mc': { label: '近义与易混词辨析题', short: '易混辨析', desc: '区分形近/近义词用法差异' },
};

export const QUIZ_MODE_LIST: Array<{ mode: QuizMode; label: string; desc: string }> = [
  { mode: 'mixed', label: '综合随机测试', desc: '交错混合多种题型，抗遗忘效果最佳' },
  { mode: 'context-mc', label: '语境词汇选择', desc: '贴近大学英语期末单句填空语境' },
  { mode: 'en2zh-mc', label: '英译中选择题', desc: '快速排查见词识义盲区' },
  { mode: 'en2zh-input', label: '英译中输入题', desc: '主动输出中文释义（支持手动复核）' },
  { mode: 'zh2en-mc', label: '中译英选择题', desc: '看中文释义精准锁定英文' },
  { mode: 'zh2en-spell', label: '中译英拼写题', desc: '强化高频词拼写与字母细节' },
  { mode: 'collocation-mc', label: '固定搭配选择', desc: '专攻动宾、介词与短语搭配' },
  { mode: 'wordform-mc', label: '词性与词形变化', desc: '巩固派生词与不同词性形态' },
  { mode: 'confusable-mc', label: '近义/易混词辨析', desc: '击破易混淆形近与近义词' },
];

export const ERROR_CATEGORY_LABELS: Record<ErrorCategory, string> = {
  meaning: '词义记忆',
  spelling: '拼写失误',
  context: '语境理解',
  collocation: '固定搭配',
  wordform: '词性词形',
  confusable: '易混辨析',
};

export function formatSyllabusTag(level: SyllabusLevel): string | null {
  if (level === 'higher') return '★ 较高要求';
  if (level === 'highest') return '▲ 更高要求';
  if (level === 'extra') return '◆ 教材超纲';
  return null;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
