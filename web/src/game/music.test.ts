import { describe, expect, it } from 'vitest';
import { CAROLS, medley, timed } from './music.ts';

describe('Christmas Eve music', () => {
  it('has as many beats of chords as of tune in every carol, in whole bars', () => {
    for (const carol of CAROLS) {
      const tune = timed(carol.melody).beats - (carol.pickup ?? 0);
      expect(timed(carol.chords).beats).toBe(tune);
      expect((tune + (carol.pickup ?? 0)) % carol.bar).toBe(0);
    }
  });

  it('plays the notes in order, within the range a phone plays well, for over a minute', () => {
    const { notes, length } = medley();
    expect(length).toBeGreaterThan(60);
    notes.forEach((n, i) => {
      expect(n.at).toBeGreaterThanOrEqual(i ? notes[i - 1]!.at : 0);
      expect(n.at).toBeLessThan(length);
      expect(n.freq).toBeGreaterThan(130);
      expect(n.freq).toBeLessThan(1300);
    });
  });
});
