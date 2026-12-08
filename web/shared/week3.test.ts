// Rules of the third week's obstacles: the dog walk, ice, elves' snowballs,
// reindeer and headwind.

import { describe, expect, it } from 'vitest';
import { DOG_WALK_HEIGHT, ELF_FLIGHT_TIME, GROUND_TOP, JUMP_VELOCITY, ICE_JUMP_SHARE } from './constants.ts';
import { Builder } from './course.ts';
import { update } from './game.ts';
import { FRAME, flatCourse, runFor, startRun, tap } from './test-support.ts';

/** A dog walk starting at 200 with its plank from 460 to 1460, and what stands on it. */
function dogWalkCourse(extra: { beamDrifts?: number[]; beamBranches?: number[] }) {
  return flatCourse(50_000, { dogWalks: [{ x0: 200, plankX0: 460, plankX1: 1460, x1: 1720 }], ...extra });
}

const feet = (state: ReturnType<typeof startRun>) => state.dog.body.center.y - state.dog.body.half.y;

/** Run until the dog's centre reaches `x`, or until it loses a heart. */
function runTo(state: ReturnType<typeof startRun>, x: number): void {
  for (let t = 0; t < 30 && state.dog.body.center.x < x; t += FRAME) {
    update(state, { jump: false }, FRAME);
    if (state.events.includes('heartLost')) return;
  }
}

describe('dog walk', () => {
  it('carries the dog up the ramp and along the plank', () => {
    const state = startRun(dogWalkCourse({}));
    runTo(state, 900);
    expect(feet(state)).toBeCloseTo(GROUND_TOP + DOG_WALK_HEIGHT, 0);
  });

  it('knocks the dog off at a snowdrift, down to the snow, without losing a heart', () => {
    const state = startRun(dogWalkCourse({ beamDrifts: [900] }));
    runTo(state, 1_200);
    expect(state.dog.body.grounded).toBe(true);
    expect(feet(state)).toBeCloseTo(GROUND_TOP, 0);
    expect(state.hearts).toBe(3);
  });

  it('keeps a dog that jumps over the snowdrift up on the plank', () => {
    const state = startRun(dogWalkCourse({ beamDrifts: [900] }));
    runTo(state, 800);
    tap(state);
    runTo(state, 1_200);
    expect(feet(state)).toBeCloseTo(GROUND_TOP + DOG_WALK_HEIGHT, 0);
  });

  it('lets a dog run under a low branch but knocks off one that jumps into it', () => {
    const walking = startRun(dogWalkCourse({ beamBranches: [880] }));
    runTo(walking, 1_200);
    expect(feet(walking)).toBeCloseTo(GROUND_TOP + DOG_WALK_HEIGHT, 0);

    const jumping = startRun(dogWalkCourse({ beamBranches: [880] }));
    runTo(jumping, 850);
    tap(jumping);
    runTo(jumping, 1_200);
    expect(feet(jumping)).toBeCloseTo(GROUND_TOP, 0);
    expect(jumping.hearts).toBe(3);
  });
});

describe('ice', () => {
  it('slows a sliding dog down but never below the slowest share', () => {
    const state = startRun(flatCourse(50_000, { ice: [[200, 700]] }));
    runTo(state, 260);
    expect(state.dog.sliding).toBe(true);
    const early = state.dog.body.velocity.x;
    runTo(state, 650);
    expect(state.dog.body.velocity.x).toBeLessThan(early);
    expect(state.dog.body.velocity.x).toBeGreaterThanOrEqual(0.7 * 200 - 1e-6);
    expect(state.hearts).toBe(3);
  });

  it('gives only a low jump from the ice', () => {
    const state = startRun(flatCourse(50_000, { ice: [[200, 1_400]] }));
    runTo(state, 500);
    tap(state);
    expect(state.dog.body.velocity.y).toBeLessThanOrEqual(JUMP_VELOCITY * ICE_JUMP_SHARE);
  });

  it('lets the dog run again once off the ice', () => {
    const state = startRun(flatCourse(50_000, { ice: [[200, 600]] }));
    runTo(state, 900);
    expect(state.dog.sliding).toBe(false);
  });
});

describe('elves and reindeer', () => {
  it('leaves a lump of snow where an elf’s ball lands, which costs a heart to run into', () => {
    const state = startRun(flatCourse(50_000, { elfThrows: [{ x: 900, from: 250 }] }));
    runTo(state, 260);
    expect(state.elfTimes[0]).not.toBeNull();
    runFor(state, ELF_FLIGHT_TIME);
    expect(state.elfTimes[0]).toBe(ELF_FLIGHT_TIME);
    runTo(state, 950);
    expect(state.hearts).toBe(2);
  });

  it('lets the dog run under a reindeer but not jump under it', () => {
    const under = startRun(flatCourse(50_000, { reindeer: [{ x: 600, calf: false }] }));
    runTo(under, 900);
    expect(under.hearts).toBe(3);

    const jumping = startRun(flatCourse(50_000, { reindeer: [{ x: 600, calf: false }] }));
    runTo(jumping, 560);
    tap(jumping);
    runFor(jumping, 0.4);
    expect(jumping.hearts).toBe(2);
  });

  it('costs a heart to run into a calf', () => {
    const state = startRun(flatCourse(50_000, { reindeer: [{ x: 600, calf: true }] }));
    runTo(state, 700);
    expect(state.hearts).toBe(2);
  });
});

describe('headwind', () => {
  it('makes a jump carry less far', () => {
    const jumpDistance = (gusts: [number, number][]) => {
      const state = startRun(flatCourse(50_000, { gusts }));
      runTo(state, 500);
      const from = state.dog.body.center.x;
      tap(state);
      for (let t = 0; t < 2 && !(t > 0.1 && state.dog.body.grounded); t += FRAME) update(state, { jump: false }, FRAME);
      return state.dog.body.center.x - from;
    };
    expect(jumpDistance([[400, 2_000]])).toBeLessThan(jumpDistance([]) - 30);
  });
});

describe('builder', () => {
  it('lays out a snow pile whose wall is within a jump and whose slide is icy', () => {
    const b = new Builder(1, 200);
    b.flat(300, false);
    b.snowPile();
    const layout = b.build();
    expect(layout.snowPiles).toHaveLength(1);
    expect(layout.ice).toHaveLength(1);
  });
});
