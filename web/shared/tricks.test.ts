import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from './constants.ts';
import { type GameState, newGame, update } from './game.ts';
import { dogStandingAt } from './player.ts';
import { FLIP_MIN_FALL, FLIP_POINTS, FLIP_TIME, fallTime, newTricks, updateTricks } from './tricks.ts';
import { flatCourse } from './test-support.ts';

const SPEED = 400;
const DT = 1 / 60;

/** A run on flat ground, with tricks on or off. */
const run = (tricks: boolean) => newGame(flatCourse(6000), SPEED, tricks);

const tap = (state: GameState) => update(state, { jump: true }, DT);
const wait = (state: GameState, until: (s: GameState) => boolean) => {
  for (let n = 0; n < 600 && !until(state); n++) update(state, { jump: false }, DT);
};
/** Jump, and take the double jump near the top of the first one. */
const doubleJump = (state: GameState) => {
  tap(state);
  wait(state, (s) => s.dog.body.velocity.y < 100);
  tap(state);
};
/** A double jump from high up, as if off a treetop branch: the dog is lifted while it rises. */
const highDoubleJump = (state: GameState) => {
  doubleJump(state);
  state.dog.body.center.y += 400;
};
/** Everything that happened until the dog lands again. */
const untilLanding = (state: GameState) => {
  const seen: string[] = [];
  const heights: number[] = [];
  for (let n = 0; n < 600; n++) {
    update(state, { jump: false }, DT);
    seen.push(...state.events);
    heights.push(state.dog.body.center.y);
    if (state.dog.body.grounded) break;
  }
  return { seen, heights };
};

describe('flips', () => {
  it('an ordinary double jump from the snow never flips: its fall is too short', () => {
    const state = run(true);
    doubleJump(state);
    const { seen } = untilLanding(state);
    expect(seen).not.toContain('flip');
    expect(state.tricks!.points).toBe(0);
  });

  it('a double jump from high up flips by itself once, at the top, for trick points', () => {
    const state = run(true);
    highDoubleJump(state);
    const { seen } = untilLanding(state);
    expect(seen.filter((e) => e === 'flip')).toHaveLength(1);
    expect(state.tricks).toMatchObject({ points: FLIP_POINTS, chain: 0, flipTime: null });
  });

  it('the dog flies exactly the same path with or without the flip', () => {
    const flipping = run(true);
    const plain = run(false);
    highDoubleJump(flipping);
    highDoubleJump(plain);
    expect(untilLanding(flipping).heights).toEqual(untilLanding(plain).heights);
  });

  it('the turn ends before the dog lands', () => {
    const state = run(true);
    highDoubleJump(state);
    wait(state, (s) => s.tricks!.flipTime !== null);
    let left = 0;
    while (!state.dog.body.grounded && left < 600) {
      update(state, { jump: false }, DT);
      if (state.tricks!.flipTime === null) left += 1;
    }
    expect(left * DT).toBeGreaterThan(FLIP_MIN_FALL - FLIP_TIME - 0.05);
  });

  it('works out the fall to whatever is below: a branch close under the dog makes it short', () => {
    const dog = dogStandingAt({ x: 500, y: GROUND_TOP + 600 });
    dog.body.grounded = false;
    const open = flatCourse(6000);
    const branch = flatCourse(6000, { branches: [{ x0: 0, x1: 2000, top: GROUND_TOP + 550 }] });
    expect(fallTime(dog, open)).toBeGreaterThan(FLIP_MIN_FALL);
    expect(fallTime(dog, branch)).toBeLessThan(0.3);
  });

  it('landing on something raised, such as a branch, keeps the chain going', () => {
    const layout = flatCourse(6000);
    const tricks = { ...newTricks(), chain: 2 };
    updateTricks(tricks, dogStandingAt({ x: 500, y: GROUND_TOP + 270 }), layout, DT);
    expect(tricks.chain).toBe(2);
    updateTricks(tricks, dogStandingAt({ x: 500, y: GROUND_TOP }), layout, DT);
    expect(tricks.chain).toBe(0);
  });

  it('never happens on a course without tricks, such as a calendar door', () => {
    const state = run(false);
    highDoubleJump(state);
    expect(untilLanding(state).seen).not.toContain('flip');
    expect(state.tricks).toBeNull();
  });
});
