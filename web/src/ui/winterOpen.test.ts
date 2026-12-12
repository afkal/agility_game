import { describe, expect, it } from 'vitest';
import type { Calendar } from '../api.ts';
import { winterOpen } from './calendar.ts';

const calendar = (testMode: boolean, finishedUpTo: number): Calendar => ({
  today: { year: 2026, month: 12, day: 26 },
  season: 2026,
  testMode,
  doors: Array.from({ length: 24 }, (_, i) => ({ day: i + 1, state: 'open', best: i + 1 <= finishedUpTo ? 100 : null })),
});

describe('the Winter Course in the calendar', () => {
  it('stays closed until every door has a result', () => {
    expect(winterOpen(calendar(false, 23))).toBe(false);
    expect(winterOpen(calendar(false, 24))).toBe(true);
  });

  it('is open in test mode', () => {
    expect(winterOpen(calendar(true, 0))).toBe(true);
  });
});
