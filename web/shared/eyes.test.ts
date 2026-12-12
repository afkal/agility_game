import { describe, expect, it } from 'vitest';
import { eyeShapes, nextBlinkIn } from './eyes.ts';

describe('dog eyes', () => {
  it('has an open eye with a glint and a shut one for blinking, for every dog', () => {
    for (const dog of ['elmo', 'laku', 'alma'] as const) {
      expect(eyeShapes(dog, true).some((s) => s.t === 'circle' && s.c === 0xffffff)).toBe(true);
      expect(eyeShapes(dog, false)).toEqual([expect.objectContaining({ t: 'line' })]);
    }
  });

  it('blinks every few seconds', () => {
    expect(nextBlinkIn(() => 0)).toBe(2.5);
    expect(nextBlinkIn(() => 1)).toBe(6);
  });
});
