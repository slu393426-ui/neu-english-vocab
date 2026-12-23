export type AccentType = 'us' | 'uk';

interface SpeechState {
  voices: SpeechSynthesisVoice[];
  loaded: boolean;
}

const state: SpeechState = {
  voices: [],
  loaded: false,
};

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    state.voices = voices;
    state.loaded = true;
  }
  return state.voices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    loadVoices();
  };
}

function pickVoice(accent: AccentType): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  if (voices.length === 0) return null;

  const targetLang = accent === 'uk' ? 'en-GB' : 'en-US';
  const preferredNames =
    accent === 'uk'
      ? ['Daniel', 'Martha', 'Arthur', 'Google UK English Female', 'Google UK English Male', 'Microsoft Sonia', 'Microsoft Libby']
      : ['Samantha', 'Alex', 'Nicky', 'Aaron', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny', 'Microsoft Guy'];

  // 1. Exact preferred natural voice
  for (const name of preferredNames) {
    const match = voices.find(
      (v) => v.name.includes(name) && v.lang.toLowerCase().startsWith(targetLang.toLowerCase())
    );
    if (match) return match;
  }

  // 2. Any voice matching exact locale
  const localeMatch = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
  if (localeMatch) return localeMatch;

  // 3. Any locale prefix match (e.g. en_GB)
  const prefixMatch = voices.find((v) =>
    v.lang.replace('_', '-').toLowerCase().startsWith(targetLang.toLowerCase())
  );
  if (prefixMatch) return prefixMatch;

  // 4. Any English voice
  const anyEnglish = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  return anyEnglish ?? null;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function speakText(
  text: string,
  accent: AccentType = 'us',
  options?: { rate?: number; onStart?: () => void; onEnd?: () => void; onError?: (msg: string) => void }
): boolean {
  if (!isSpeechSupported()) {
    options?.onError?.('当前浏览器不支持语音朗读功能');
    return false;
  }

  const cleaned = text
    .replace(/\.\.\./g, ' ')
    .replace(/…/g, ' ')
    .replace(/\//g, ' ')
    .trim();

  if (!cleaned) return false;

  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }

    const utterance = new SpeechSynthesisUtterance(cleaned);
    const voice = pickVoice(accent);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = accent === 'uk' ? 'en-GB' : 'en-US';
    }
    utterance.rate = options?.rate ?? 0.94;
    utterance.pitch = 1;

    utterance.onstart = () => options?.onStart?.();
    utterance.onend = () => options?.onEnd?.();
    utterance.onerror = (ev) => {
      // 'interrupted' or 'canceled' happens naturally when user clicks again quickly
      if (ev.error !== 'interrupted' && ev.error !== 'canceled') {
        options?.onError?.('朗读未能启动，请检查设备静音键或浏览器音频权限');
      }
      options?.onEnd?.();
    };

    // Short delay prevents iOS Safari from swallowing utterance right after cancel()
    window.setTimeout(() => {
      try {
        synth.speak(utterance);
      } catch {
        options?.onError?.('语音合成调用失败');
        options?.onEnd?.();
      }
    }, 35);

    return true;
  } catch {
    options?.onError?.('当前环境无法播放语音');
    return false;
  }
}

export function stopSpeaking(): void {
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
