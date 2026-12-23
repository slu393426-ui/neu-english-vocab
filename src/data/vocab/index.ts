import type { VocabEntry } from '../../types/vocab';
import unit01 from './units/unit01.json';
import unit02 from './units/unit02.json';
import unit03 from './units/unit03.json';
import unit04 from './units/unit04.json';
import unit05 from './units/unit05.json';
import unit06 from './units/unit06.json';
import unit07 from './units/unit07.json';
import unit08 from './units/unit08.json';
import unit09 from './units/unit09.json';
import unit10 from './units/unit10.json';
import auditData from './audit.json';

export const VOCAB_LIST: VocabEntry[] = [
  ...(unit01 as VocabEntry[]),
  ...(unit02 as VocabEntry[]),
  ...(unit03 as VocabEntry[]),
  ...(unit04 as VocabEntry[]),
  ...(unit05 as VocabEntry[]),
  ...(unit06 as VocabEntry[]),
  ...(unit07 as VocabEntry[]),
  ...(unit08 as VocabEntry[]),
  ...(unit09 as VocabEntry[]),
  ...(unit10 as VocabEntry[]),
];

export const VOCAB_MAP: Record<string, VocabEntry> = Object.fromEntries(
  VOCAB_LIST.map((entry) => [entry.id, entry])
);

export const VOCAB_AUDIT = auditData;
