import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from './constants.ts';
import { EFFECTS, extraReach, shielded, speedFactor, startEffect, tickEffects } from './effects.ts';
import { atDogHeight, flatCourse, runFor, runUntilHeartLost, startRun } from './test-support.ts';

describe('effects', () => {
  it('change nothing when none is running', () => {
    expect(speedFactor([])).toBe(1);
    expect(extraReach([])).toBe(0);
    expect(shielded([])).toBe(false);
  });

  it('run out after their duration', () => {
    let effects = startEffect([], 'turbo');
    effects = tickEffects(effects, EFFECTS.turbo.duration - 0.1);
    expect(effects).toHaveLength(1);
    effects = tickEffects(effects, 0.2);
    expect(effects).toHaveLength(0);
  });

  it('start again from the full duration when picked up twice', () => {
    const effects = startEffect(tickEffects(startEffect([], 'turbo'), 3), 'turbo');
    expect(effects).toEqual([{ kind: 'turbo', timeLeft: EFFECTS.turbo.duration }]);
  });
});

describe('effects in a run', () => {
  it('turbo speeds up the view and the dog together by its factor', () => {
    const plain = startRun(flatCourse(50_000));
    const turbo = startRun(flatCourse(50_000));
    runFor(plain, 0.5);
    runFor(turbo, 0.5);
    turbo.effects = startEffect([], 'turbo');
    const scrollBefore = { plain: plain.scroll, turbo: turbo.scroll };
    const dogBefore = { plain: plain.dog.body.center.x, turbo: turbo.dog.body.center.x };
    runFor(plain, 1);
    runFor(turbo, 1);
    const factor = EFFECTS.turbo.speedFactor!;
    expect((turbo.scroll - scrollBefore.turbo) / (plain.scroll - scrollBefore.plain)).toBeCloseTo(factor, 2);
    expect((turbo.dog.body.center.x - dogBefore.turbo) / (plain.dog.body.center.x - dogBefore.plain)).toBeCloseTo(factor, 1);
  });

  it('turbo wears off and the run goes back to its own speed', () => {
    const state = startRun(flatCourse(50_000));
    state.effects = startEffect([], 'turbo');
    runFor(state, EFFECTS.turbo.duration + 0.5);
    expect(state.effects).toHaveLength(0);
    const before = state.scroll;
    runFor(state, 1);
    expect(state.scroll - before).toBeCloseTo(state.speed, 0);
  });

  it('a magnet picks up a treat high above the dog', () => {
    const high = { x: 400, y: atDogHeight(400).y + 100 };
    const plain = startRun(flatCourse(50_000, { cookies: [high] }));
    const magnet = startRun(flatCourse(50_000, { cookies: [high] }));
    magnet.effects = startEffect([], 'magnet');
    runFor(plain, 3);
    runFor(magnet, 3);
    expect(plain.gingerbread).toBe(0);
    expect(magnet.gingerbread).toBe(1);
  });

  it('a shield shrugs off a snowman but not a fall', () => {
    const snowman = startRun(flatCourse(50_000, { snowmen: [{ x: 400, base: GROUND_TOP }] }));
    snowman.effects = startEffect([], 'shield');
    runFor(snowman, 3);
    expect(snowman.hearts).toBe(3);

    const gap = startRun(
      flatCourse(50_000, {
        ground: [
          [-1_000, 600],
          [720, 50_000],
        ],
      }),
    );
    gap.effects = startEffect([], 'shield');
    runUntilHeartLost(gap, 6);
    expect(gap.hearts).toBe(2);
  });
});
