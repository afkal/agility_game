import { describe, expect, it } from 'vitest';
import type { Calendar } from '../api.ts';
import { giftOpen } from './calendar.ts';

const calendar = (testMode: boolean, finished: number[]): Calendar => ({
  today: { year: 2026, month: 12, day: 24 },
  season: 2026,
  testMode,
  doors: Array.from({ length: 24 }, (_, i) => ({ day: i + 1, state: 'open', best: finished.includes(i + 1) ? 100 : null })),
});

describe('the gift box under the calendar', () => {
  it('opens once door 24 has a result', () => {
    expect(giftOpen(calendar(false, [1, 2, 23]))).toBe(false);
    expect(giftOpen(calendar(false, [24]))).toBe(true);
  });

  it('is open in test mode', () => {
    expect(giftOpen(calendar(true, []))).toBe(true);
  });
});
