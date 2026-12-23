import type { AppStateData, UserSettings } from '../types/vocab';

const STORAGE_KEY = 'neu_english_vocab_state_v1';
const CURRENT_SCHEMA_VERSION = 1;

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'system',
  accent: 'us',
  examDate: '2027-01-07',
  autoPlayAudio: false,
  defaultHideMeaning: true,
  glossaryFilter: 'all',
};

export function createInitialState(): AppStateData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: Date.now(),
    settings: { ...DEFAULT_SETTINGS },
    progress: {},
    daily: {},
    mockExams: [],
    lastStudyUnit: 1,
    lastStudyIndex: 0,
  };
}

export function loadAppState(): AppStateData {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppStateData>;
    return migrateState(parsed);
  } catch {
    return createInitialState();
  }
}

export function saveAppState(state: AppStateData): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: AppStateData = {
      ...state,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.error('Failed to persist study state:', err);
  }
}

export function migrateState(raw: Partial<AppStateData>): AppStateData {
  const base = createInitialState();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
    },
    progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
    daily: raw.daily && typeof raw.daily === 'object' ? raw.daily : {},
    mockExams: Array.isArray(raw.mockExams) ? raw.mockExams : [],
    lastStudyUnit:
      typeof raw.lastStudyUnit === 'number' && raw.lastStudyUnit >= 1 && raw.lastStudyUnit <= 10
        ? raw.lastStudyUnit
        : 1,
    lastStudyIndex:
      typeof raw.lastStudyIndex === 'number' && raw.lastStudyIndex >= 0 ? raw.lastStudyIndex : 0,
  };
}

export function exportBackupJson(state: AppStateData): string {
  return JSON.stringify(
    {
      app: 'neu-english-vocab',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
}

export function parseBackupJson(jsonStr: string): { ok: true; state: AppStateData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonStr);
    const data = parsed?.app === 'neu-english-vocab' && parsed?.data ? parsed.data : parsed;
    if (!data || typeof data !== 'object' || (!data.progress && !data.settings && !data.daily)) {
      return { ok: false, error: '备份文件格式不正确，未找到有效学习数据。' };
    }
    return { ok: true, state: migrateState(data as Partial<AppStateData>) };
  } catch {
    return { ok: false, error: 'JSON 解析失败，请确认选择的是正确的备份文件。' };
  }
}
