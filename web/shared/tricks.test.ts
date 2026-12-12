import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from './constants.ts';
import { newGame, update } from './game.ts';
import { dogStandingAt } from './player.ts';
import { FLIP_POINTS, FLIP_TIME, newTricks, updateTricks } from './tricks.ts';
import { flatCourse } from './test-support.ts';

const SPEED = 400;
const DT = 1 / 60;

/** A run on flat ground, with tricks on or off. */
const run = (tricks: boolean) => newGame(flatCourse(6000), SPEED, tricks);

/** Jump, then play on until the dog's vertical speed has fallen to `upTo`, then tap again. */
function jumpThenTapAt(state: ReturnType<typeof run>, upTo: number) {
  update(state, { jump: true }, DT);
  while (state.dog.body.velocity.y > upTo) update(state, { jump: false }, DT);
  update(state, { jump: true }, DT);
}

describe('flips', () => {
  it('a second jump near the top of the first is a flip, worth trick points', () => {
    const state = run(true);
    jumpThenTapAt(state, 100);
    expect(state.events).toContain('flip');
    expect(state.tricks).toMatchObject({ points: FLIP_POINTS, chain: 1 });
    expect(state.tricks!.flipTime).not.toBeNull();
  });

  it('a second jump early in the first, while still rising fast, is a plain jump', () => {
    const state = run(true);
    jumpThenTapAt(state, 500);
    expect(state.events).not.toContain('flip');
    expect(state.tricks!.points).toBe(0);
  });

  it('the flip ends when it has turned once, and landing on the snow starts the chain over', () => {
    const state = run(true);
    jumpThenTapAt(state, 100);
    for (let t = 0; t < FLIP_TIME + DT; t += DT) update(state, { jump: false }, DT);
    expect(state.tricks!.flipTime).toBeNull();
    while (!state.dog.body.grounded) update(state, { jump: false }, DT);
    update(state, { jump: false }, DT);
    expect(state.tricks!.chain).toBe(0);
    // The next flip starts the chain again at its first link.
    jumpThenTapAt(state, 100);
    expect(state.tricks!.points).toBe(2 * FLIP_POINTS);
  });

  it('landing on something raised, such as a branch, keeps the chain going', () => {
    const layout = flatCourse(6000);
    const tricks = { ...newTricks(), chain: 2 };
    const onBranch = dogStandingAt({ x: 500, y: GROUND_TOP + 270 });
    updateTricks(tricks, onBranch, layout, false, 0, DT);
    expect(tricks.chain).toBe(2);
    const onSnow = dogStandingAt({ x: 500, y: GROUND_TOP });
    updateTricks(tricks, onSnow, layout, false, 0, DT);
    expect(tricks.chain).toBe(0);
  });

  it('never happens on a course without tricks, such as a calendar door', () => {
    const state = run(false);
    jumpThenTapAt(state, 100);
    expect(state.tricks).toBeNull();
    expect(state.events).not.toContain('flip');
  });
});
