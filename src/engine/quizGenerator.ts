import type { QuestionType, QuizMode, VocabEntry, WordProgress } from '../types/vocab';
import { computeReviewPriority, getWordProgress } from './srs';

export interface QuizQuestion {
  id: string;
  wordId: string;
  entry: VocabEntry;
  type: QuestionType;
  badge: string;
  prompt: string;
  subPrompt?: string;
  contextSentence?: string;
  contextTranslation?: string;
  inputMode: 'choice' | 'text';
  options?: string[];
  correctIndex?: number;
  correctAnswer: string;
  explanation: string;
  hintText?: string;
}

export interface QuizConfig {
  mode: QuizMode;
  units: number[]; // e.g. [1,2,...,10]
  scope: 'all' | 'unmastered' | 'weak' | 'mistakes' | 'due' | 'bookmarked';
  count: number;
  timed: boolean;
  timeLimitSeconds?: number;
  glossaryFilter?: 'all' | 'reading' | 'listening';
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function primaryPosTag(pos: string): string {
  const lower = pos.toLowerCase();
  if (lower.includes('v.')) return 'v';
  if (lower.includes('adj.')) return 'adj';
  if (lower.includes('adv.')) return 'adv';
  if (lower.includes('n.')) return 'n';
  return 'other';
}

/**
 * Pick 3 plausible distractors with strict anti-leakage rules:
 * - Same category (word vs phrase)
 * - Prefer same POS
 * - Similar display text length so option length never gives away the answer
 * - No duplicate display strings
 */
function pickDistractors(
  target: VocabEntry,
  pool: VocabEntry[],
  getText: (e: VocabEntry) => string,
  count: number = 3
): VocabEntry[] {
  const targetText = getText(target).trim();
  const targetLen = targetText.length;
  const targetPos = primaryPosTag(target.pos);

  const candidates = pool.filter((e) => {
    if (e.id === target.id) return false;
    const txt = getText(e).trim();
    if (!txt || txt.toLowerCase() === targetText.toLowerCase()) return false;
    return true;
  });

  // Score each candidate for plausibility
  const scored = candidates.map((e) => {
    const txt = getText(e).trim();
    let score = 0;
    if (e.category === target.category) score += 50;
    if (primaryPosTag(e.pos) === targetPos) score += 35;
    // Length similarity bonus
    const lenRatio = Math.abs(txt.length - targetLen) / Math.max(targetLen, 3);
    if (lenRatio <= 0.3) score += 30;
    else if (lenRatio <= 0.6) score += 15;
    else score -= 20;
    // Prefer same or nearby unit so vocabulary difficulty matches
    if (Math.abs(e.primaryUnit - target.primaryUnit) <= 2) score += 10;
    // Add controlled randomness so distractors stay fresh
    score += Math.random() * 24;
    return { entry: e, score, txt };
  });

  scored.sort((a, b) => b.score - a.score);

  const picked: VocabEntry[] = [];
  const usedTexts = new Set<string>([targetText.toLowerCase()]);
  for (const item of scored) {
    if (picked.length >= count) break;
    const key = item.txt.toLowerCase();
    if (usedTexts.has(key)) continue;
    usedTexts.add(key);
    picked.push(item.entry);
  }
  return picked;
}

function makeShuffledChoices(correctText: string, distractorTexts: string[]): {
  options: string[];
  correctIndex: number;
} {
  const unique = [correctText, ...distractorTexts.filter((d) => d !== correctText)].slice(0, 4);
  const tagged = unique.map((text, idx) => ({ text, isCorrect: idx === 0 }));
  const shuffled = shuffle(tagged);
  return {
    options: shuffled.map((t) => t.text),
    correctIndex: shuffled.findIndex((t) => t.isCorrect),
  };
}

function buildBlankedSentence(en: string, target: string, term: string): { blanked: string; matched: string } | null {
  // Handle discontinuous phrases like "replace ... with" or "take ... apart" without erasing the object in between
  if (term.includes('...') || term.includes('…')) {
    const parts = term
      .split(/\.{2,}|…/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 2 && target) {
      const idx = en.toLowerCase().indexOf(target.toLowerCase());
      if (idx >= 0) {
        const matchedSlice = en.slice(idx, idx + target.length);
        const tailEsc = parts[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const headWord = parts[0].split(/\s+/)[0].replace(/e$/, '');
        const splitRegex = new RegExp(
          `^(${headWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[a-z]*(?:\\s+\\S+){0,${Math.max(0, parts[0].split(/\s+/).length - 1)}})\\s+(.+?)\\s+(${tailEsc})$`,
          'i'
        );
        const m = matchedSlice.match(splitRegex);
        if (m) {
          const replacement = `______ ${m[2]} ______`;
          return {
            blanked: en.slice(0, idx) + replacement + en.slice(idx + target.length),
            matched: matchedSlice,
          };
        }
      }
    }
  }

  const candidates = [target, term].filter(Boolean);
  for (const cand of candidates) {
    const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    const match = en.match(regex);
    if (match) {
      return {
        blanked: en.replace(regex, '______'),
        matched: match[0],
      };
    }
  }
  // Fallback stem matching for inflected forms (e.g. acquire -> acquired/acquiring)
  const base = term.split(/\s+/)[0].replace(/e$/, '');
  if (base.length >= 4 && !term.includes(' ')) {
    const stemRegex = new RegExp(`\\b${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[a-z]*\\b`, 'i');
    const match = en.match(stemRegex);
    if (match) {
      return {
        blanked: en.replace(stemRegex, '______'),
        matched: match[0],
      };
    }
  }
  return null;
}

export function buildQuestionForEntry(
  entry: VocabEntry,
  type: QuestionType,
  allPool: VocabEntry[],
  qIdx: number
): QuizQuestion | null {
  const id = `q-${Date.now()}-${qIdx}-${entry.id}-${type}`;

  if (type === 'en2zh-mc') {
    const distractors = pickDistractors(entry, allPool, (e) => e.meaning, 3);
    if (distractors.length < 3) return null;
    const { options, correctIndex } = makeShuffledChoices(
      entry.meaning,
      distractors.map((d) => d.meaning)
    );
    return {
      id,
      wordId: entry.id,
      entry,
      type,
      badge: '英译中选择',
      prompt: entry.term,
      subPrompt: [entry.pos, entry.ipaUs || entry.ipaUk].filter(Boolean).join('  '),
      inputMode: 'choice',
      options,
      correctIndex,
      correctAnswer: entry.meaning,
      explanation: `${entry.term}（${entry.pos || '词组'}）：${entry.meaning}。${entry.textbookFocus ? `教材重点：${entry.textbookFocus}` : ''}`,
    };
  }

  if (type === 'en2zh-input') {
    return {
      id,
      wordId: entry.id,
      entry,
      type,
      badge: '英译中输入',
      prompt: entry.term,
      subPrompt: [entry.pos, entry.ipaUs || entry.ipaUk].filter(Boolean).join('  '),
      inputMode: 'text',
      correctAnswer: entry.meaning,
      hintText: '输入中文核心释义（支持教材任一核心义项）',
      explanation: `${entry.term}（${entry.pos || '词组'}）：${entry.meaning}。`,
    };
  }

  if (type === 'zh2en-mc') {
    const distractors = pickDistractors(entry, allPool, (e) => e.term, 3);
    if (distractors.length < 3) return null;
    const { options, correctIndex } = makeShuffledChoices(
      entry.term,
      distractors.map((d) => d.term)
    );
    return {
      id,
      wordId: entry.id,
      entry,
      type,
      badge: '中译英选择',
      prompt: entry.meaning,
      subPrompt: entry.pos ? `词性：${entry.pos}` : '词组 / 表达',
      inputMode: 'choice',
      options,
      correctIndex,
      correctAnswer: entry.term,
      explanation: `「${entry.meaning}」对应教材词条 ${entry.term}（${entry.pos || '词组'}）。`,
    };
  }

  if (type === 'zh2en-spell') {
    return {
      id,
      wordId: entry.id,
      entry,
      type,
      badge: '中译英拼写',
      prompt: entry.meaning,
      subPrompt: [entry.pos ? `词性：${entry.pos}` : '词组表达', `Unit ${entry.primaryUnit}`].join(' · '),
      inputMode: 'text',
      correctAnswer: entry.term,
      hintText: entry.category === 'phrase' ? '请输入完整英文词组（不区分大小写）' : `请输入英文单词（首字母 ${entry.term[0].toLowerCase()}，共 ${entry.term.length} 个字符）`,
      explanation: `正确拼写：${entry.term} ${entry.ipaUs || entry.ipaUk}（${entry.pos || '词组'}）${entry.meaning}。`,
    };
  }

  if (type === 'context-mc') {
    const ex = entry.examples[0];
    if (ex) {
      const blank = buildBlankedSentence(ex.en, ex.blankTarget ?? entry.term, entry.term);
      if (blank) {
        const answerDisplay = entry.term;
        const distractors = pickDistractors(entry, allPool, (e) => e.term, 3);
        if (distractors.length >= 3) {
          const { options, correctIndex } = makeShuffledChoices(
            answerDisplay,
            distractors.map((d) => d.term)
          );
          return {
            id,
            wordId: entry.id,
            entry,
            type,
            badge: '语境词汇选择',
            prompt: '根据句子语境，选择最恰当的教材词汇或表达填入空白处：',
            contextSentence: blank.blanked,
            contextTranslation: ex.zh,
            inputMode: 'choice',
            options,
            correctIndex,
            correctAnswer: answerDisplay,
            explanation: `原句使用「${blank.matched}」（原形 ${entry.term}，意为“${entry.meaning}”）。句意：${ex.zh}`,
          };
        }
      }
    }
    // Fallback to zh2en-mc style contextual stem if no blankable example exists
    return buildQuestionForEntry(entry, 'zh2en-mc', allPool, qIdx);
  }

  if (type === 'collocation-mc') {
    const col = entry.collocations[0];
    if (col) {
      const blank = buildBlankedSentence(col.en, entry.term, entry.term);
      if (blank) {
        const distractors = pickDistractors(entry, allPool, (e) => e.term, 3);
        if (distractors.length >= 3) {
          const { options, correctIndex } = makeShuffledChoices(
            entry.term,
            distractors.map((d) => d.term)
          );
          return {
            id,
            wordId: entry.id,
            entry,
            type,
            badge: '固定搭配选择',
            prompt: '选择能构成下列常见搭配的词汇：',
            contextSentence: `${blank.blanked}  （${col.zh}）`,
            inputMode: 'choice',
            options,
            correctIndex,
            correctAnswer: entry.term,
            explanation: `常见搭配：${col.en}（${col.zh}）。目标词 ${entry.term}：${entry.meaning}。`,
          };
        }
      }
      // Or test the Chinese meaning of the collocation
      const otherCols = shuffle(
        allPool.filter((e) => e.id !== entry.id && e.collocations.length > 0)
      ).slice(0, 3);
      if (otherCols.length === 3) {
        const { options, correctIndex } = makeShuffledChoices(
          col.zh,
          otherCols.map((o) => o.collocations[0].zh)
        );
        return {
          id,
          wordId: entry.id,
          entry,
          type,
          badge: '固定搭配选择',
          prompt: `选择搭配「${col.en}」最恰当的中文含义：`,
          subPrompt: `来自核心词 ${entry.term}（Unit ${entry.primaryUnit}）`,
          inputMode: 'choice',
          options,
          correctIndex,
          correctAnswer: col.zh,
          explanation: `搭配「${col.en}」意为「${col.zh}」。`,
        };
      }
    }
    return null;
  }

  if (type === 'wordform-mc') {
    if (entry.wordForms.length >= 1) {
      const targetForm = entry.wordForms[Math.floor(Math.random() * entry.wordForms.length)];
      const formOptions = new Set<string>([entry.term, ...entry.wordForms.map((f) => f.form)]);
      // Gather other forms or nearby words of similar length so there are always 4 choices
      const otherCandidates: string[] = [];
      for (const f of formOptions) {
        if (f.toLowerCase() !== targetForm.form.toLowerCase()) otherCandidates.push(f);
      }
      if (otherCandidates.length < 3) {
        const extra = pickDistractors(entry, allPool, (e) => e.term, 5).map((e) => e.term);
        for (const ex of extra) {
          if (otherCandidates.length >= 3) break;
          if (ex.toLowerCase() !== targetForm.form.toLowerCase() && !otherCandidates.includes(ex)) {
            otherCandidates.push(ex);
          }
        }
      }
      if (otherCandidates.length >= 3) {
        const { options, correctIndex } = makeShuffledChoices(
          targetForm.form,
          otherCandidates.slice(0, 3)
        );
        return {
          id,
          wordId: entry.id,
          entry,
          type,
          badge: '词性与词形变化',
          prompt: `教材词「${entry.term}」（${entry.pos} ${entry.meaning}）对应的 ${targetForm.pos} 形式「${targetForm.meaning}」是？`,
          subPrompt: `词族转换辨识 · Unit ${entry.primaryUnit}`,
          inputMode: 'choice',
          options,
          correctIndex,
          correctAnswer: targetForm.form,
          explanation: `${entry.term}（${entry.pos}）→ ${targetForm.form}（${targetForm.pos}，${targetForm.meaning}）。`,
        };
      }
    }
    return null;
  }

  if (type === 'confusable-mc') {
    if (entry.confusables.length >= 1) {
      const conf = entry.confusables[0];
      const ex = entry.examples[0];
      const blank = ex ? buildBlankedSentence(ex.en, ex.blankTarget ?? entry.term, entry.term) : null;
      const extraDistractors = pickDistractors(entry, allPool, (e) => e.term, 4)
        .map((e) => e.term)
        .filter((t) => t.toLowerCase() !== conf.word.toLowerCase() && t.toLowerCase() !== entry.term.toLowerCase());
      const distractorTexts = [conf.word, ...entry.confusables.slice(1).map((c) => c.word), ...extraDistractors]
        .filter((v, i, a) => a.indexOf(v) === i && v.toLowerCase() !== entry.term.toLowerCase())
        .slice(0, 3);

      if (distractorTexts.length === 3) {
        const { options, correctIndex } = makeShuffledChoices(entry.term, distractorTexts);
        return {
          id,
          wordId: entry.id,
          entry,
          type,
          badge: '近义/易混词辨析',
          prompt: blank
            ? '辨析下列形近或近义词，选择最符合语境的一项：'
            : `下列选项中，表示「${entry.meaning}」且注意与 ${conf.word} 区分的是：`,
          contextSentence: blank?.blanked,
          contextTranslation: blank ? ex?.zh : undefined,
          subPrompt: blank ? undefined : `词性：${entry.pos || '词组'}`,
          inputMode: 'choice',
          options,
          correctIndex,
          correctAnswer: entry.term,
          explanation: `正确答案：${entry.term}（${entry.meaning}）。易混辨析：${conf.word}（${conf.meaning}）—— ${conf.diff}`,
        };
      }
    }
    return null;
  }

  return null;
}

export function filterEntriesForQuiz(
  allEntries: VocabEntry[],
  progressMap: Record<string, WordProgress>,
  config: QuizConfig,
  daysUntilExam: number
): VocabEntry[] {
  const unitSet = new Set(config.units);
  let list = allEntries.filter((e) => {
    const unitOk = e.units.some((u) => unitSet.has(u));
    if (!unitOk) return false;
    if (config.glossaryFilter && config.glossaryFilter !== 'all') {
      return e.sources.some((s) => s.glossary === config.glossaryFilter);
    }
    return true;
  });

  const now = Date.now();
  if (config.scope === 'unmastered') {
    list = list.filter((e) => getWordProgress(progressMap, e.id).status !== 'mastered');
  } else if (config.scope === 'weak') {
    list = list.filter((e) => {
      const st = getWordProgress(progressMap, e.id).status;
      return st === 'weak' || st === 'learning';
    });
  } else if (config.scope === 'mistakes') {
    list = list.filter((e) => getWordProgress(progressMap, e.id).inMistakeBook);
  } else if (config.scope === 'due') {
    list = list.filter((e) => {
      const p = getWordProgress(progressMap, e.id);
      return p.status === 'weak' || p.activeMistake || (p.nextReviewAt !== null && p.nextReviewAt <= now);
    });
  } else if (config.scope === 'bookmarked') {
    list = list.filter((e) => getWordProgress(progressMap, e.id).bookmarked);
  }

  // Prioritize weak / overdue words while keeping controlled shuffle so tests feel varied
  list.sort((a, b) => {
    const pa = computeReviewPriority(getWordProgress(progressMap, a.id), daysUntilExam, now);
    const pb = computeReviewPriority(getWordProgress(progressMap, b.id), daysUntilExam, now);
    return pb - pa + (Math.random() * 45 - 22.5);
  });

  return list;
}

export function generateQuiz(
  allEntries: VocabEntry[],
  progressMap: Record<string, WordProgress>,
  config: QuizConfig,
  daysUntilExam: number
): QuizQuestion[] {
  const candidates = filterEntriesForQuiz(allEntries, progressMap, config, daysUntilExam);
  const questions: QuizQuestion[] = [];
  const mixedTypes: QuestionType[] = [
    'context-mc',
    'en2zh-mc',
    'zh2en-mc',
    'zh2en-spell',
    'collocation-mc',
    'wordform-mc',
    'confusable-mc',
    'en2zh-input',
  ];

  let idx = 0;
  for (const entry of candidates) {
    if (questions.length >= config.count) break;
    let q: QuizQuestion | null = null;
    if (config.mode === 'mixed') {
      // Interleaved practice: pick a question type suited to this entry and not overly repetitive
      const preferredOrder = shuffle(mixedTypes);
      for (const t of preferredOrder) {
        q = buildQuestionForEntry(entry, t, allEntries, idx);
        if (q) break;
      }
    } else {
      q = buildQuestionForEntry(entry, config.mode, allEntries, idx);
    }
    if (q) {
      questions.push(q);
      idx++;
    }
  }

  return questions;
}

/**
 * Generates a standardized 20-question Final Mock Exam (20 pts, 10 min)
 * drawn strictly from confirmed textbook entries using contextual MCQs.
 */
export function generateFinalMockExam(
  allEntries: VocabEntry[],
  unitScope: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
): QuizQuestion[] {
  const unitSet = new Set(unitScope);
  const eligible = shuffle(
    allEntries.filter(
      (e) => e.units.some((u) => unitSet.has(u)) && e.examples.length > 0
    )
  );

  // Ensure balanced coverage across units when all 10 units are selected (approx 2 per unit)
  const byUnit = new Map<number, VocabEntry[]>();
  for (const u of unitScope) byUnit.set(u, []);
  for (const e of eligible) {
    if (byUnit.has(e.primaryUnit)) {
      byUnit.get(e.primaryUnit)!.push(e);
    }
  }

  const chosen: VocabEntry[] = [];
  const usedIds = new Set<string>();
  const perUnitTarget = Math.max(1, Math.floor(20 / Math.max(unitScope.length, 1)));

  for (const u of shuffle(unitScope)) {
    const arr = byUnit.get(u) ?? [];
    let added = 0;
    for (const e of arr) {
      if (added >= perUnitTarget || chosen.length >= 20) break;
      if (usedIds.has(e.id)) continue;
      chosen.push(e);
      usedIds.add(e.id);
      added++;
    }
  }

  // Fill remainder to exactly 20
  for (const e of eligible) {
    if (chosen.length >= 20) break;
    if (usedIds.has(e.id)) continue;
    chosen.push(e);
    usedIds.add(e.id);
  }

  const finalOrder = shuffle(chosen);
  const questions: QuizQuestion[] = [];
  let idx = 0;
  for (const entry of finalOrder) {
    const q = buildQuestionForEntry(entry, 'context-mc', allEntries, idx++);
    if (q) {
      q.badge = '模拟训练题 · 语境词汇';
      questions.push(q);
    }
  }
  return questions.slice(0, 20);
}
