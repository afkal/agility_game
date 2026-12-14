import { describe, expect, it } from 'vitest';
import { CRUMBLE_DELAY, GROUND_TOP } from './constants.ts';
import { buildCourse, parseCourse } from './courseData.ts';
import winterSummit from './courses/winter-summit.json' with { type: 'json' };
import { newGame, placeDogAt, update } from './game.ts';
import { doorSpeed } from './levels/registry.ts';
import { scrollWithHomeAt } from './player.ts';
import { FRAME, flatCourse, runFor, startRun, tap } from './test-support.ts';

const feet = (s: ReturnType<typeof startRun>) => s.dog.body.center.y - s.dog.body.half.y;

describe('spring branches', () => {
  const spring = { x0: 100, x1: 700, top: GROUND_TOP + 80 };

  /** Jump onto the spring and return the highest the feet get after it, above the spring. */
  function bounce(tapBeforeLanding: boolean): number {
    const state = startRun(flatCourse(3000, { springs: [spring] }));
    tap(state);
    let highest = -Infinity;
    let bounced = false;
    for (let t = 0; t < 2.5; t += FRAME) {
      const falling = state.dog.body.velocity.y < 0;
      const near = feet(state) - spring.top < 20 && feet(state) > spring.top;
      update(state, { jump: tapBeforeLanding && !bounced && falling && near }, FRAME);
      if (state.events.includes('spring')) bounced = true;
      if (bounced) highest = Math.max(highest, feet(state));
    }
    expect(bounced).toBe(true);
    return highest - spring.top;
  }

  it('flings the dog up by itself', () => {
    const height = bounce(false);
    expect(height).toBeGreaterThan(220);
    expect(height).toBeLessThan(280);
  });

  it('boosts much higher with a tap just before landing', () => {
    expect(bounce(true)).toBeGreaterThan(480);
  });

  it.each([0, 16])('turns a tap %i frames after a plain bounce into the boost', (wait) => {
    const state = startRun(flatCourse(3000, { springs: [spring] }));
    tap(state);
    let highest = -Infinity;
    for (let t = 0; t < 2.5; t += FRAME) {
      update(state, { jump: false }, FRAME);
      if (state.events.includes('spring')) {
        for (let f = 0; f < wait; f++) update(state, { jump: false }, FRAME);
        update(state, { jump: true }, FRAME);
        for (let u = 0; u < 1.5; u += FRAME) {
          update(state, { jump: false }, FRAME);
          highest = Math.max(highest, feet(state));
        }
        break;
      }
    }
    expect(highest - spring.top).toBeGreaterThan(450);
  });
});

describe('crumbling branches', () => {
  it('drops the dog a moment after it lands, and is whole again after a respawn', () => {
    const branch = { x0: 100, x1: 1500, top: GROUND_TOP + 80 };
    const state = startRun(flatCourse(3000, { crumbles: [branch], checkpoints: [] }));
    tap(state);
    // Wait until the dog stands on the branch.
    for (let t = 0; t < 2 && !(state.dog.body.grounded && feet(state) > GROUND_TOP + 40); t += FRAME) update(state, { jump: false }, FRAME);
    expect(feet(state)).toBeCloseTo(branch.top, 0);
    runFor(state, CRUMBLE_DELAY - 0.1);
    expect(feet(state)).toBeCloseTo(branch.top, 0);
    runFor(state, 0.6);
    expect(feet(state)).toBeCloseTo(GROUND_TOP, 0);
    expect(state.crumbleTimes[0]).not.toBeNull();
    placeDogAt(state, 0);
    expect(state.crumbleTimes[0]).toBeNull();
  });
});

describe('the second jump in a spring flight', () => {
  const spring = { x0: 100, x1: 900, top: GROUND_TOP + 80 };

  /** Bounce with a boost, then tap once more on the first frame `when` holds; return the vertical speed right after. */
  function tapWhen(when: (vy: number) => boolean): number {
    const state = startRun(flatCourse(3000, { springs: [spring] }));
    tap(state);
    for (let t = 0; t < 3; t += FRAME) {
      update(state, { jump: false }, FRAME);
      if (state.events.includes('spring')) break;
    }
    update(state, { jump: true }, FRAME);
    for (let t = 0; t < 3; t += FRAME) {
      const vy = state.dog.body.velocity.y;
      if (when(vy)) {
        update(state, { jump: true }, FRAME);
        return state.dog.body.velocity.y;
      }
      update(state, { jump: false }, FRAME);
    }
    throw new Error('never happened');
  }

  it('does not cut a boost short', () => {
    expect(tapWhen((vy) => vy > 1000)).toBeGreaterThan(900);
  });

  it('still jumps when the dog falls fast', () => {
    expect(tapWhen((vy) => vy < -700)).toBeGreaterThan(500);
  });
});

describe('the Winter Summit jump', () => {
  const layout = buildCourse(parseCourse(winterSummit));
  const launch = layout.springs!.at(-1)!;
  const reward = layout.branches.reduce((a, b) => (b.top > a.top ? b : a));

  /** Drop onto the launch spring at `x`, tap on `taps` frames, and say whether the dog lands on the reward ledge. */
  function lands(x: number, taps: number[]): boolean {
    const s = newGame(layout, doorSpeed(20), true);
    Object.assign(s.dog.body, { grounded: false, velocity: { x: 0, y: -400 } });
    s.dog.body.center = { x, y: launch.top + s.dog.body.half.y + 30 };
    s.scroll = scrollWithHomeAt(x);
    s.grace = 1e9;
    for (let f = 0; f < 200; f++) {
      update(s, { jump: taps.includes(f) }, FRAME);
      const b = s.dog.body;
      if (b.grounded && Math.abs(b.center.y - b.half.y - reward.top) < 1) return true;
      if (b.center.y < launch.top - 300) return false;
    }
    return false;
  }
  const airTaps = Array.from({ length: 110 }, (_, i) => i + 6);
  /** Boost taps from just before landing to the end of the tap window after the bounce. */
  const boostTaps = Array.from({ length: 12 }, (_, i) => 2 + i * 2);

  it('needs the boost and a second jump after it', () => {
    expect(airTaps.some((a) => lands(launch.x1, [a]))).toBe(false);
    expect(boostTaps.some((b) => lands(launch.x1, [b]) || lands(launch.x1 + 25, [b]))).toBe(false);
    expect(airTaps.some((a) => lands(launch.x1, [4, a]))).toBe(true);
    // A boost tapped late, well after the spring has bounced the dog, still makes it.
    expect(airTaps.some((a) => a > 18 && lands(launch.x1 - 60, [18, a]))).toBe(true);
  });

  it('catches a double jump off the last crumbling branch on the launch spring', () => {
    const crumble = layout.crumbles!.at(-1)!;
    /** Jump from the start of the last crumbling branch on frames `j1` and `j2`; say whether the dog bounces on the launch spring. */
    function bounces(j1: number, j2: number): boolean {
      const s = newGame(layout, doorSpeed(20), true);
      const x = crumble.x0 + 30;
      s.dog.body.center = { x, y: crumble.top + s.dog.body.half.y };
      s.dog.body.grounded = true;
      s.scroll = scrollWithHomeAt(x);
      s.grace = 1e9;
      for (let f = 0; f < 200; f++) {
        update(s, { jump: f === j1 || f === j2 }, FRAME);
        if (s.events.includes('spring')) return s.spring?.index === layout.springs!.length - 1;
        if (s.dog.body.center.y < launch.top - 300) return false;
      }
      return false;
    }
    const timings = Array.from({ length: 10 }, (_, i) => i * 3).flatMap((j1) => Array.from({ length: 12 }, (_, i) => [j1, j1 + 4 + i * 3] as const));
    const caught = timings.filter(([j1, j2]) => bounces(j1, j2)).length;
    expect(caught / timings.length).toBeGreaterThan(0.75);
  });

  it('works only from the far end of the spring, with the second tap from the top of the arc on', () => {
    expect(boostTaps.some((b) => airTaps.some((a) => a > b && lands(launch.x0 + 20, [b, a])))).toBe(false);
    const window = airTaps.filter((a) => lands(launch.x1, [4, a])).length;
    expect(window).toBeGreaterThan(3);
    expect(window).toBeLessThan(60);
  });
});
