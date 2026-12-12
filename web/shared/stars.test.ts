import { describe, expect, it } from 'vitest';
import { starsFor } from './stars.ts';

const rules = { treatShare: 0.8, trickPoints: 300 };

describe('stars', () => {
  it('gives the first star for reaching the finish', () => {
    expect(starsFor({ treats: 0, treatTotal: 50, tricks: 0, hearts: 1 }, rules).earned).toEqual([true, false, false]);
  });

  it('gives the second star from the treat share up, rounding the need up', () => {
    expect(starsFor({ treats: 40, treatTotal: 50, tricks: 0, hearts: 1 }, rules).earned[1]).toBe(true);
    expect(starsFor({ treats: 39, treatTotal: 50, tricks: 0, hearts: 1 }, rules).earned[1]).toBe(false);
    expect(starsFor({ treats: 79, treatTotal: 99, tricks: 0, hearts: 1 }, rules).earned[1]).toBe(false);
    expect(starsFor({ treats: 80, treatTotal: 99, tricks: 0, hearts: 1 }, rules).earned[1]).toBe(true);
  });

  it('gives the third star for keeping every heart, or for enough trick points', () => {
    expect(starsFor({ treats: 0, treatTotal: 50, tricks: 0, hearts: 3 }, rules).earned[2]).toBe(true);
    expect(starsFor({ treats: 0, treatTotal: 50, tricks: 300, hearts: 1 }, rules).earned[2]).toBe(true);
    expect(starsFor({ treats: 0, treatTotal: 50, tricks: 299, hearts: 2 }, rules).earned[2]).toBe(false);
  });

  it('counts treats, tricks and hearts in the points', () => {
    expect(starsFor({ treats: 12, treatTotal: 50, tricks: 75, hearts: 2 }, rules).points).toBe(12 * 10 + 75 + 2 * 50);
  });
});
