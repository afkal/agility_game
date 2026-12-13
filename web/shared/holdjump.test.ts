import { describe, expect, it } from 'vitest';
import { type GameState, newGame, update } from './game.ts';
import { flatCourse } from './test-support.ts';

const DT = 1 / 60;
const SPEED = 400;

const run = (holdJump: boolean) => newGame(flatCourse(6000), SPEED, false, holdJump);

/** Press, keep the finger down for `frames` frames, then let go; returns the highest the dog got. */
function jumpHolding(state: GameState, frames: number, doubleAt?: number): number {
  let peak = state.dog.body.center.y;
  for (let f = 0; f < 200; f++) {
    const jump = f === 0 || f === doubleAt;
    const held = f < frames || (doubleAt !== undefined && f >= doubleAt && f < doubleAt + frames);
    update(state, { jump, held }, DT);
    peak = Math.max(peak, state.dog.body.center.y);
    if (f > 2 && state.dog.body.grounded) break;
  }
  return peak;
}

describe('hold to jump higher', () => {
  it('a held jump goes exactly as high as a jump on a course without it', () => {
    expect(jumpHolding(run(true), 200)).toBe(jumpHolding(run(false), 200));
  });

  it('a quick tap jumps lower, and holding longer jumps higher', () => {
    const quick = jumpHolding(run(true), 6);
    const longer = jumpHolding(run(true), 18);
    const full = jumpHolding(run(true), 200);
    expect(quick).toBeLessThan(longer);
    expect(longer).toBeLessThan(full);
    // About two thirds as high, from the snow.
    const ground = run(true).dog.body.center.y;
    expect((quick - ground) / (full - ground)).toBeGreaterThan(0.5);
    expect((quick - ground) / (full - ground)).toBeLessThan(0.8);
  });

  it('the double jump can be cut short too', () => {
    const quick = jumpHolding(run(true), 6, 24);
    const held = jumpHolding(run(true), 200, 24);
    expect(quick).toBeLessThan(held);
  });

  it('letting go does nothing on a course without it, such as a calendar door', () => {
    expect(jumpHolding(run(false), 6)).toBe(jumpHolding(run(false), 200));
  });

  it('without a held state given, the finger counts as held', () => {
    const state = run(true);
    let peak = state.dog.body.center.y;
    for (let f = 0; f < 120; f++) {
      update(state, { jump: f === 0 }, DT);
      peak = Math.max(peak, state.dog.body.center.y);
    }
    expect(peak).toBe(jumpHolding(run(false), 200));
  });
});
