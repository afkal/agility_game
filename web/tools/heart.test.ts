import { describe, expect, it } from 'vitest';
import { newGame, placeDogAt } from '../shared/game.ts';
import { LEVELS, levelForDay } from '../shared/levels/registry.ts';
import { play } from './bot.ts';

describe("door 23's heart", () => {
  const level = levelForDay(23)!;
  const layout = level.build();

  it('is the only heart to catch in the calendar', () => {
    expect(layout.hearts).toHaveLength(1);
    expect(LEVELS.filter((l) => l.build().hearts).map((l) => l.day)).toEqual([23]);
  });

  const heart = layout.hearts![0]!;
  const flag = layout.checkpoints.at(-1)!;
  /** How many of the jumps tried from `x`, a heart missing, give it back and land safely. */
  const catches = (x: number, jumps: number[][]) => {
    const start = newGame(layout, level.speed);
    placeDogAt(start, x);
    start.hearts = 2;
    return jumps.filter((taps) => {
      const { state, ok } = play(start, taps, taps.at(-1)! + 75);
      return ok && state.hearts === 3;
    }).length;
  };
  const singles = (count: number) => Array.from({ length: count }, (_, i) => [i * 4]);
  const doubles = (count: number) => singles(count).flatMap(([f]) => [10, 16, 22, 28, 34, 40].map((gap) => [f!, f! + gap]));

  it('hangs between the last flag and the last roofs', () => {
    expect(heart.x).toBeGreaterThan(flag);
    expect(heart.x).toBeLessThan(layout.tables.find((t) => t.x0 > flag)!.x0);
  });

  it('is caught by a double jump on the way past, never by one jump', () => {
    expect(catches(flag - 300, singles(28))).toBe(0);
    expect(catches(flag - 300, doubles(28))).toBeGreaterThanOrEqual(60);
  });

  it('can still be caught when starting again from the flag', () => {
    expect(catches(flag, singles(16))).toBe(0);
    expect(catches(flag, doubles(16))).toBeGreaterThanOrEqual(30);
  });
});
