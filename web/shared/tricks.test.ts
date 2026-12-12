import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from './constants.ts';
import { type GameState, newGame, update } from './game.ts';
import { dogStandingAt } from './player.ts';
import { FLIP_POINTS, FLIP_TIME, newTricks, updateTricks } from './tricks.ts';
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

describe('flips', () => {
  it('the second tap is still a plain double jump', () => {
    const state = run(true);
    doubleJump(state);
    expect(state.events).not.toContain('flip');
    expect(state.dog.airJumped).toBe(true);
    expect(state.tricks!.points).toBe(0);
  });

  it('a third tap in the air is a flip, worth trick points, and the dog hangs while it turns', () => {
    const state = run(true);
    const plain = run(true);
    doubleJump(state);
    doubleJump(plain);
    wait(state, (s) => s.dog.body.velocity.y < -200);
    wait(plain, (s) => s.dog.body.velocity.y < -200);
    tap(state);
    update(plain, { jump: false }, DT);
    expect(state.events).toContain('flip');
    expect(state.tricks).toMatchObject({ points: FLIP_POINTS, chain: 1, flipped: true });
    // The flip caught the fall, and halfway through it the dog is still higher than without it.
    for (let t = 0; t < FLIP_TIME / 2; t += DT) {
      update(state, { jump: false }, DT);
      update(plain, { jump: false }, DT);
    }
    expect(state.dog.body.center.y).toBeGreaterThan(plain.dog.body.center.y + 30);
    expect(state.dog.body.velocity.y).toBeGreaterThan(plain.dog.body.velocity.y);
  });

  it('after the flip, gravity is back to full', () => {
    const state = run(true);
    doubleJump(state);
    tap(state);
    expect(state.dog.gravityScale).toBeLessThan(1);
    for (let t = 0; t < FLIP_TIME + DT; t += DT) update(state, { jump: false }, DT);
    expect(state.dog.gravityScale).toBe(1);
  });

  it('flips once per time in the air', () => {
    const state = run(true);
    doubleJump(state);
    tap(state);
    tap(state);
    expect(state.tricks!.points).toBe(FLIP_POINTS);
  });

  it('needs room to come round: a tap just above the snow is an ordinary tap', () => {
    const state = run(true);
    doubleJump(state);
    wait(state, (s) => s.dog.body.velocity.y < 0 && s.dog.body.center.y - s.dog.body.half.y - GROUND_TOP < 30);
    tap(state);
    expect(state.events).not.toContain('flip');
  });

  it('the flip ends when it has turned once, and landing on the snow starts the chain over', () => {
    const state = run(true);
    doubleJump(state);
    tap(state);
    for (let t = 0; t < FLIP_TIME + DT; t += DT) update(state, { jump: false }, DT);
    expect(state.tricks!.flipTime).toBeNull();
    wait(state, (s) => s.dog.body.grounded);
    update(state, { jump: false }, DT);
    expect(state.tricks).toMatchObject({ chain: 0, flipped: false });
    doubleJump(state);
    tap(state);
    expect(state.tricks!.points).toBe(2 * FLIP_POINTS);
  });

  it('landing on something raised, such as a branch, keeps the chain going', () => {
    const layout = flatCourse(6000);
    const tricks = { ...newTricks(), chain: 2 };
    updateTricks(tricks, dogStandingAt({ x: 500, y: GROUND_TOP + 270 }), layout, false, DT);
    expect(tricks.chain).toBe(2);
    updateTricks(tricks, dogStandingAt({ x: 500, y: GROUND_TOP }), layout, false, DT);
    expect(tricks.chain).toBe(0);
  });

  it('never happens on a course without tricks, such as a calendar door', () => {
    const state = run(false);
    doubleJump(state);
    tap(state);
    expect(state.tricks).toBeNull();
    expect(state.events).not.toContain('flip');
  });
});
