import { describe, expect, it } from 'vitest';
import { HARMONY, MELODY, carol, timed } from './music.ts';

describe('Christmas Eve music', () => {
  it('has as many beats of chords as of tune, in whole bars, so it repeats in step', () => {
    const { beats } = timed(MELODY);
    expect(timed(HARMONY).beats).toBe(beats);
    expect(beats % 4).toBe(0);
  });

  it('plays the notes in order, within the range a phone plays well', () => {
    const { notes, length } = carol();
    notes.forEach((n, i) => {
      expect(n.at).toBeGreaterThanOrEqual(i ? notes[i - 1]!.at : 0);
      expect(n.at).toBeLessThan(length);
      expect(n.freq).toBeGreaterThan(130);
      expect(n.freq).toBeLessThan(1300);
    });
  });
});
