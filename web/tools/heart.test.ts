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

  it('is caught by a double jump from the roof below it, never by one jump', () => {
    const heart = layout.hearts![0]!;
    const roof = layout.tables.find((t) => heart.x >= t.x0 && heart.x <= t.x1)!;
    const start = newGame(layout, level.speed);
    // The dog has just landed on the roof with a heart missing.
    placeDogAt(start, roof.x0 + 50);
    start.hearts = 2;
    const caught = (taps: number[]) => {
      const { state, ok } = play(start, taps, taps.at(-1)! + 75);
      return ok && state.hearts === 3;
    };
    const firsts = Array.from({ length: 14 }, (_, i) => i * 4);
    expect(firsts.filter((f) => caught([f]))).toEqual([]);
    const doubles = firsts.flatMap((f) => [10, 16, 22, 28, 34, 40].map((gap) => [f, f + gap]));
    // Room for a player's timing, but not for any double jump at all.
    const ways = doubles.filter(caught).length;
    expect(ways).toBeGreaterThanOrEqual(8);
    expect(ways).toBeLessThan(doubles.length / 2);
  });
});
