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

  it('makes a jump on it about 1.7 times as strong', () => {
    expect(bounce(true)).toBeGreaterThan(480);
  });

  /** Bounce without a tap, tap `wait` frames later, and return the highest the feet get above the spring. */
  function tapAfterBounce(wait: number): number {
    const state = startRun(flatCourse(3000, { springs: [spring] }));
    tap(state);
    for (let t = 0; t < 2.5 && !state.events.includes('spring'); t += FRAME) update(state, { jump: false }, FRAME);
    for (let f = 0; f < wait; f++) update(state, { jump: false }, FRAME);
    update(state, { jump: true }, FRAME);
    let highest = -Infinity;
    for (let u = 0; u < 1.5; u += FRAME) {
      update(state, { jump: false }, FRAME);
      highest = Math.max(highest, feet(state));
    }
    return highest - spring.top;
  }

  it('takes a tap just after the bounce (coyote time) as a jump on it, never higher than one on time', () => {
    expect(tapAfterBounce(3)).toBeGreaterThan(450);
    expect(tapAfterBounce(3)).toBeLessThanOrEqual(bounce(true) + 1);
  });

  it('takes a later tap as a plain double jump', () => {
    expect(tapAfterBounce(12)).toBeLessThan(420);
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

describe('the double jump after a spring jump', () => {
  const spring = { x0: 100, x1: 900, top: GROUND_TOP + 80 };

  /** Jump on the spring, then tap once more on the first frame `when` holds; return the vertical speed right after. */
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

  it('never slows the dog down', () => {
    expect(tapWhen((vy) => vy > 1000)).toBeGreaterThan(900);
  });

  it('stops working once the dog falls fast, as anywhere', () => {
    expect(tapWhen((vy) => vy < -700)).toBeLessThan(-600);
  });
});

describe('the Winter Summit jump', () => {
  const layout = buildCourse(parseCourse(winterSummit));
  const launch = layout.springs!.at(-1)!;
  const reward = layout.branches.reduce((a, b) => (b.top > a.top ? b : a));

  /** Drop onto the launch spring at `x` off a double jump, tap on `taps` frames, and say whether the dog lands on the reward ledge. */
  function lands(x: number, taps: number[]): boolean {
    const s = newGame(layout, doorSpeed(20), true);
    Object.assign(s.dog.body, { grounded: false, velocity: { x: 0, y: -400 } });
    s.dog.body.center = { x, y: launch.top + s.dog.body.half.y + 30 };
    // No jumps left until it lands, as after a double jump.
    s.dog.coyote = 0;
    s.dog.airJumped = true;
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
  const taps = Array.from({ length: 116 }, (_, i) => i);
  const along = [0, 0.25, 0.5, 0.75, 1].map((p) => launch.x0 + p * (launch.x1 - launch.x0));

  it('holds a prize bone near its far end, where the dog runs into it', () => {
    const prizes = layout.cookies.filter((c) => (c.value ?? 1) > 1);
    expect(prizes).toHaveLength(1);
    expect(prizes[0]!.x).toBeGreaterThan(reward.x1 - 150);
    expect(prizes[0]!.x).toBeLessThan(reward.x1);
  });

  it('is never reached with one tap', () => {
    expect(along.some((x) => taps.some((t) => lands(x, [t])))).toBe(false);
  }, 30000);

  it('is reached with a spring jump and a double jump from anywhere on the spring', () => {
    for (const x of along) {
      const window = taps.filter((a) => a > 1 && lands(x, [1, a])).length;
      expect(window).toBeGreaterThan(10);
      expect(window).toBeLessThan(50);
    }
  }, 30000);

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
    expect(caught / timings.length).toBeGreaterThan(0.7);
  }, 30000);
});
