import { describe, expect, it } from 'vitest';
import { coursePoints } from './coursePoints.ts';

describe('course points', () => {
  it('adds up treats, trick points and hearts left', () => {
    expect(coursePoints({ treats: 12, tricks: 75, hearts: 2 })).toBe(12 * 10 + 75 + 2 * 50);
  });
});
