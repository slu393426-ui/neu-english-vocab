import type { ErrorCategory, QuestionType, VocabEntry } from '../types/vocab';

export interface GradeResult {
  isCorrect: boolean;
  needsManualReview: boolean;
  confidence: 'exact' | 'tolerant' | 'ambiguous' | 'wrong';
  reason: string;
}

/** Normalize English input for tolerant comparison */
function normalizeEnglish(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[’‘`]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ');
}

/** Generate acceptable English variants for a textbook term/phrase */
function getEnglishVariants(term: string): string[] {
  const base = normalizeEnglish(term);
  const variants = new Set<string>([base]);

  // Handle slash alternatives e.g. "be/become saturated with" -> "be saturated with", "become saturated with"
  if (base.includes('/')) {
    const tokens = base.split(' ');
    const expanded: string[][] = [[]];
    for (const tok of tokens) {
      if (tok.includes('/')) {
        const opts = tok.split('/').filter(Boolean);
        const next: string[][] = [];
        for (const prefix of expanded) {
          for (const opt of opts) {
            next.push([...prefix, opt]);
          }
        }
        expanded.length = 0;
        expanded.push(...next);
      } else {
        for (const prefix of expanded) prefix.push(tok);
      }
    }
    for (const seq of expanded) {
      variants.add(seq.join(' '));
    }
  }

  // Handle ellipses in phrases like "take ... apart" or "be responsible for ..."
  for (const v of Array.from(variants)) {
    const noEllipsis = v
      .replace(/\.{2,}/g, '')
      .replace(/…/g, '')
      .replace(/\bsb\.?\b/g, '')
      .replace(/\bsth\.?\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (noEllipsis) variants.add(noEllipsis);

    // Hyphen vs space tolerance (e.g. check-in vs check in)
    if (v.includes('-')) {
      variants.add(v.replace(/-/g, ' '));
      variants.add(v.replace(/-/g, ''));
    }

    // Optional parenthetical words e.g. "(be) amazed at"
    const noParens = v.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    if (noParens) variants.add(noParens);
    const keepParens = v.replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
    if (keepParens) variants.add(keepParens);
  }

  return Array.from(variants);
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function gradeEnglishSpelling(userInput: string, targetTerm: string): GradeResult {
  const norm = normalizeEnglish(userInput);
  if (!norm) {
    return {
      isCorrect: false,
      needsManualReview: false,
      confidence: 'wrong',
      reason: '未输入拼写答案。',
    };
  }

  const variants = getEnglishVariants(targetTerm);
  if (variants.includes(norm)) {
    const exact = norm === normalizeEnglish(targetTerm);
    return {
      isCorrect: true,
      needsManualReview: false,
      confidence: exact ? 'exact' : 'tolerant',
      reason: exact ? '拼写完全准确！' : '拼写正确（已兼容空格/连字符/可选词形式）。',
    };
  }

  // Check if user wrote UK/US spelling variation (e.g. -our/-or, -ise/-ize, -re/-er, travelling/traveling)
  const swapUsUk = (s: string) =>
    s
      .replace(/ize\b/g, 'ise')
      .replace(/our\b/g, 'or')
      .replace(/lling\b/g, 'ling')
      .replace(/lled\b/g, 'led')
      .replace(/tre\b/g, 'ter');

  if (variants.some((v) => swapUsUk(v) === swapUsUk(norm))) {
    return {
      isCorrect: true,
      needsManualReview: false,
      confidence: 'tolerant',
      reason: '拼写正确（已兼容英美拼写差异）。',
    };
  }

  // Close typo check -> mark wrong with helpful diff hint
  const minDist = Math.min(...variants.map((v) => levenshtein(norm, v)));
  if (minDist === 1 && targetTerm.length >= 4) {
    return {
      isCorrect: false,
      needsManualReview: false,
      confidence: 'wrong',
      reason: `拼写非常接近（仅差 1 个字母），请重点核对字母顺序或双写字母：正确拼写为 "${targetTerm}"。`,
    };
  }

  return {
    isCorrect: false,
    needsManualReview: false,
    confidence: 'wrong',
    reason: `拼写有误，目标拼写为 "${targetTerm}"。`,
  };
}

/** Clean and extract Chinese meaning units from textbook definitions */
function extractChineseSenses(meaning: string): string[] {
  // Remove parenthetical notes like （尤指…） or (sb.)
  const stripped = meaning
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/…/g, '')
    .replace(/\.\.\./g, '');

  const parts = stripped
    .split(/[；;，,、/]+/)
    .map((s) => s.trim().replace(/^的/, '').replace(/的$/, ''))
    .filter((s) => s.length >= 1);

  return Array.from(new Set(parts));
}

function normalizeChinese(s: string): string {
  return s
    .trim()
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[\s，,；;。、！!？?~～…·.]/g, '')
    .replace(/的$/, '');
}

export function gradeChineseMeaning(userInput: string, entry: VocabEntry): GradeResult {
  const raw = userInput.trim();
  if (!raw) {
    return {
      isCorrect: false,
      needsManualReview: false,
      confidence: 'wrong',
      reason: '未输入中文释义。',
    };
  }

  const allMeanings = [
    entry.meaning,
    entry.textbookFocus,
    ...entry.sources.map((s) => s.meaningBook),
  ].filter(Boolean);

  const senses = Array.from(new Set(allMeanings.flatMap(extractChineseSenses)));
  const userParts = extractChineseSenses(raw);
  const normUser = normalizeChinese(raw);

  // 1. Direct match or containment with any textbook sense
  for (const sense of senses) {
    const normSense = normalizeChinese(sense);
    if (!normSense) continue;
    if (normUser === normSense) {
      return {
        isCorrect: true,
        needsManualReview: false,
        confidence: 'exact',
        reason: '释义准确匹配教材义项！',
      };
    }
    for (const up of userParts) {
      const nup = normalizeChinese(up);
      if (nup.length >= 2 && (nup === normSense || normSense.includes(nup) || nup.includes(normSense))) {
        return {
          isCorrect: true,
          needsManualReview: false,
          confidence: 'tolerant',
          reason: `命中教材核心义项「${sense}」！`,
        };
      }
      if (nup.length === 1 && normSense.length === 1 && nup === normSense) {
        return {
          isCorrect: true,
          needsManualReview: false,
          confidence: 'exact',
          reason: `命中教材核心义项「${sense}」！`,
        };
      }
    }
  }

  // 2. Character overlap check — could be a valid Chinese synonym or paraphrase
  const targetChars = new Set(senses.map(normalizeChinese).join('').split(''));
  const userChars = normUser.split('');
  const overlapCount = userChars.filter((c) => targetChars.has(c)).length;
  const overlapRatio = userChars.length > 0 ? overlapCount / userChars.length : 0;

  if (overlapRatio >= 0.5 && overlapCount >= 1) {
    return {
      isCorrect: false,
      needsManualReview: true,
      confidence: 'ambiguous',
      reason: '你的回答与教材中文释义接近（可能是近义表达），请对照参考释义手动复核是否算对。',
    };
  }

  // Any non-empty Chinese response >= 2 chars that didn't match literally still gets optional manual review
  return {
    isCorrect: false,
    needsManualReview: normUser.length >= 2,
    confidence: 'wrong',
    reason: '未直接匹配教材核心义项；若你填写的是准确同义表达，可点击下方「手动复核为正确」。',
  };
}

export function buildErrorAdvice(
  entry: VocabEntry,
  questionType: QuestionType,
  userAnswer: string,
  correctAnswer: string
): { errorCategory: ErrorCategory; cause: string; tip: string } {
  switch (questionType) {
    case 'zh2en-spell':
      return {
        errorCategory: 'spelling',
        cause: `拼写记忆不牢固（你的输入：${userAnswer || '未作答'}，正确：${correctAnswer}）。`,
        tip: entry.memory.roots
          ? `结合构词拆分记忆：${entry.memory.roots}；按音节读出 ${entry.ipaUs} 边读边写 2 遍。`
          : `按音标 ${entry.ipaUs} 划分音节朗读并默写，重点留意易错字母组合。`,
      };
    case 'context-mc':
      return {
        errorCategory: 'context',
        cause: '在句子语境中未能快速锁定词义或词性搭配。',
        tip: `重点记住教材高频语境义「${entry.textbookFocus || entry.meaning}」，留意句中词性信号与固定搭配。`,
      };
    case 'collocation-mc':
      return {
        errorCategory: 'collocation',
        cause: '对该词的介词/动宾固定搭配掌握不够熟练。',
        tip: entry.collocations[0]
          ? `把短语整体打包记忆，如「${entry.collocations[0].en}（${entry.collocations[0].zh}）」，不要孤立背单词。`
          : `复习该词在教材例句中的高频固定搭配。`,
      };
    case 'wordform-mc':
      return {
        errorCategory: 'wordform',
        cause: '词性判断或派生词形变化容易混淆。',
        tip:
          entry.wordForms.length > 0
            ? `梳理词族：${entry.wordForms
                .slice(0, 3)
                .map((w) => `${w.form}(${w.pos})`)
                .join(' / ')}，做题先看空格在句中充当什么成分。`
            : `先判断空格词性（名/动/形/副），再匹配对应词缀。`,
      };
    case 'confusable-mc':
      return {
        errorCategory: 'confusable',
        cause: '形近词或近义词边界不够清晰，容易互串。',
        tip:
          entry.confusables[0]
            ? `对比区分 ${entry.term} 与 ${entry.confusables[0].word}：${entry.confusables[0].diff}`
            : `结合例句核心语义场景，区分近义词的搭配对象与感情色彩。`,
      };
    default:
      return {
        errorCategory: 'meaning',
        cause: '英汉词义映射反应慢或义项记混。',
        tip: entry.memory.tip || `遮住中文释义多做 2 轮主动回忆，强化「${entry.term} → ${entry.meaning}」反射。`,
      };
  }
}
