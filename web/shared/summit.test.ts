import { describe, expect, it } from 'vitest';
import { CRUMBLE_DELAY, GROUND_TOP } from './constants.ts';
import { placeDogAt, update } from './game.ts';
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

  it('turns a tap right after a plain bounce into the boost', () => {
    const state = startRun(flatCourse(3000, { springs: [spring] }));
    tap(state);
    let highest = -Infinity;
    for (let t = 0; t < 2.5; t += FRAME) {
      update(state, { jump: false }, FRAME);
      if (state.events.includes('spring')) {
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
