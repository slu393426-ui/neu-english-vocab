import type { UnitMeta } from '../../types/vocab';

export const TEXTBOOK_META = {
  title: '新通用大学英语 1 综合教程（第二版）',
  englishTitle: 'Top Notch College English Integrated Course (2nd Ed.)',
  publisher: '高等教育出版社',
  examInfo: {
    school: '东北大学（NEU）',
    defaultExamDate: '2027-01-07',
    vocabQuestions: 20,
    maxScore: 20,
    durationMinutes: 10,
  },
};

export const UNITS: UnitMeta[] = [
  { unit: 1, title: 'Meeting People', zhTitle: '结识他人', bookPage: 10 },
  { unit: 2, title: 'Leisure Time Activities', zhTitle: '休闲活动', bookPage: 30 },
  { unit: 3, title: 'Talking About Families', zhTitle: '谈论家庭', bookPage: 54 },
  { unit: 4, title: 'Coping with Technology', zhTitle: '应对科技', bookPage: 76 },
  { unit: 5, title: 'Food and Health', zhTitle: '饮食与健康', bookPage: 98 },
  { unit: 6, title: 'Keeping Fit', zhTitle: '保持健康', bookPage: 120 },
  { unit: 7, title: 'Dressing Properly', zhTitle: '得体着装', bookPage: 140 },
  { unit: 8, title: 'Travelling', zhTitle: '旅行见闻', bookPage: 160 },
  { unit: 9, title: 'Taking Transportation', zhTitle: '交通出行', bookPage: 184 },
  { unit: 10, title: 'Shopping Smart', zhTitle: '精明购物', bookPage: 206 },
];
