// Rules of the third week's obstacles: the dog walk, ice, elves' snowballs,
// reindeer and headwind.

import { describe, expect, it } from 'vitest';
import { DOG_WALK_HEIGHT, ELF_FLIGHT_TIME, GROUND_TOP, JUMP_VELOCITY, ICE_JUMP_SHARE } from './constants.ts';
import { Builder } from './builder.ts';
import { reindeerMeeting } from './course.ts';
import { update } from './game.ts';
import { homeX } from './player.ts';
import { FRAME, flatCourse, runFor, startRun, tap } from './test-support.ts';

/** A dog walk starting at 200 with its plank from 460 to 1460, and what stands on it. */
function dogWalkCourse(extra: { beamGifts?: number[] }) {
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

  it('knocks the dog off at a gift box, down to the snow, without losing a heart', () => {
    const state = startRun(dogWalkCourse({ beamGifts: [900] }));
    runTo(state, 1_200);
    expect(state.dog.body.grounded).toBe(true);
    expect(feet(state)).toBeCloseTo(GROUND_TOP, 0);
    expect(state.hearts).toBe(3);
  });

  it('keeps a dog that jumps over the gift box up on the plank', () => {
    const state = startRun(dogWalkCourse({ beamGifts: [900] }));
    runTo(state, 800);
    tap(state);
    runTo(state, 1_200);
    expect(feet(state)).toBeCloseTo(GROUND_TOP + DOG_WALK_HEIGHT, 0);
  });

  it('clears a pair of gift boxes side by side in one jump', () => {
    const state = startRun(dogWalkCourse({ beamGifts: [880, 920] }));
    runTo(state, 810);
    tap(state);
    runTo(state, 1_200);
    expect(feet(state)).toBeCloseTo(GROUND_TOP + DOG_WALK_HEIGHT, 0);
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

  it('slows the view with the dog, so it keeps its place and never races to catch up after the ice', () => {
    const state = startRun(flatCourse(50_000, { ice: [[200, 3_000]] }));
    let fastest = 0;
    for (let t = 0; t < 30 && state.dog.body.center.x < 4_000; t += FRAME) {
      update(state, { jump: false }, FRAME);
      expect(Math.abs(homeX(state.scroll) - state.dog.body.center.x), `at ${state.dog.body.center.x}`).toBeLessThan(2);
      if (state.dog.body.center.x > 3_000) fastest = Math.max(fastest, state.dog.body.velocity.x);
    }
    expect(state.hearts).toBe(3);
    expect(fastest).toBeLessThanOrEqual(200 + 1e-6);
  });

  it('lets the dog run again once off the ice', () => {
    const state = startRun(flatCourse(50_000, { ice: [[200, 600]] }));
    runTo(state, 900);
    expect(state.dog.sliding).toBe(false);
  });
});

describe('elves and reindeer', () => {
  it('leaves a lump of snow where an elf’s ball lands, which costs a heart to run into', () => {
    const state = startRun(flatCourse(50_000, { elfThrows: [{ x: 900, from: 250, elfX: 1_160, far: false }] }));
    runTo(state, 260);
    expect(state.elfTimes[0]).not.toBeNull();
    runFor(state, ELF_FLIGHT_TIME);
    expect(state.elfTimes[0]).toBe(ELF_FLIGHT_TIME);
    runTo(state, 950);
    expect(state.hearts).toBe(2);
  });

  it('drops a late ball close in front of the dog, still in time to jump its lump', () => {
    const course = () => {
      const b = new Builder(1, 200);
      b.flat(1_500, false);
      b.elfVolley(1, false, [0]);
      b.flat(2_000, false);
      b.finish();
      return b.build();
    };
    const landing = course().elfThrows[0]!.x;
    const state = startRun(course());
    for (let t = 0; t < 30 && state.elfTimes[0] !== ELF_FLIGHT_TIME; t += FRAME) update(state, { jump: false }, FRAME);
    expect(landing - state.dog.body.center.x).toBeGreaterThan(140);
    expect(landing - state.dog.body.center.x).toBeLessThan(200);
    runTo(state, landing - 90);
    tap(state);
    runTo(state, landing + 300);
    expect(state.hearts).toBe(3);

    const ignoring = startRun(course());
    runTo(ignoring, landing + 300);
    expect(ignoring.hearts).toBe(2);
  });

  it('sends a reindeer running towards the dog, which a jump at the right moment clears', () => {
    const course = (speed: number) => {
      const b = new Builder(1, 200);
      b.flat(1_500, false);
      b.reindeer(speed);
      b.flat(2_000, false);
      b.finish();
      return b.build();
    };
    /** How far before the meeting point a jump clears the reindeer, for each try that does. */
    const clearingJumps = (speed: number) => {
      const layout = course(speed);
      const meet = reindeerMeeting(layout.reindeer[0]!, 200);
      const ignoring = startRun(layout);
      runTo(ignoring, meet + 300);
      expect(ignoring.hearts, `reindeer at ${speed}`).toBe(2);
      const clearing: number[] = [];
      for (let before = 0; before <= 300; before += 10) {
        const state = startRun(layout);
        runTo(state, meet - before);
        tap(state);
        runTo(state, meet + 300);
        if (state.hearts === 3) clearing.push(before);
      }
      return clearing;
    };
    const slow = clearingJumps(80);
    const fast = clearingJumps(200);
    expect(slow.length).toBeGreaterThanOrEqual(3);
    expect(fast.length).toBeGreaterThanOrEqual(3);
    // The faster it comes, the earlier the jump.
    // Coming into view at the same place, a faster one reaches the dog sooner, so the jump comes earlier.
    expect(reindeerMeeting({ x: 3_000, speed: 200 }, 200)).toBeLessThan(reindeerMeeting({ x: 3_000, speed: 80 }, 200) - 150);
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

  it('runs on at the course speed after a jump in the wind, without catching up', () => {
    const state = startRun(flatCourse(50_000, { gusts: [[400, 900]] }));
    runTo(state, 500);
    tap(state);
    let fastest = 0;
    for (let t = 0; t < 4; t += FRAME) {
      update(state, { jump: false }, FRAME);
      fastest = Math.max(fastest, state.dog.body.velocity.x);
    }
    expect(fastest).toBeLessThanOrEqual(200 + 1e-6);
  });
});

describe('weave poles', () => {
  it('slow the dog down pole by pole and let it back up to speed after', () => {
    const state = startRun(flatCourse(50_000, { weaves: [{ x0: 400, x1: 1_000 }] }));
    runTo(state, 500);
    const early = state.dog.body.velocity.x;
    runTo(state, 980);
    expect(state.dog.body.velocity.x).toBeLessThan(early);
    expect(state.dog.body.velocity.x).toBeGreaterThanOrEqual(0.75 * 200 - 1);
    runTo(state, 1_400);
    expect(state.dog.body.velocity.x).toBeCloseTo(200, 0);
    expect(Math.abs(homeX(state.scroll) - state.dog.body.center.x)).toBeLessThan(2);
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
