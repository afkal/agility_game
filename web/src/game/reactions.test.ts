import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from '../../shared/constants.ts';
import type { GameState } from '../../shared/game.ts';
import { Reactions } from './reactions.ts';

/** Just enough of a game state for the reactions: one upper route from 1000 to 2000. */
function fakeState(): GameState {
  return {
    layout: { upperRoutes: [{ x0: 1000, x1: 2000, branches: [], cookies: [] }] },
    dog: { body: { center: { x: 0, y: GROUND_TOP + 32 }, half: { x: 40, y: 32 }, grounded: true } },
    effects: [],
    events: [],
  } as unknown as GameState;
}

/** Run the dog from `from` to `to` at a height of `feet` above the snow, returning everything said. */
function run(reactions: Reactions, state: GameState, from: number, to: number, feet: (x: number) => number): string[] {
  const said: string[] = [];
  for (let x = from; x <= to; x += 5) {
    state.dog.body.center.x = x;
    state.dog.body.center.y = GROUND_TOP + feet(x) + 32;
    const r = reactions.update(state, 1 / 60);
    if (r.say) said.push(r.say);
  }
  return said;
}

describe('the dog reactions', () => {
  it('boasts "Top dog!" after running an upper route on high', () => {
    const said = run(new Reactions(), fakeState(), 800, 2300, (x) => (x > 1100 && x < 2000 ? 200 : 0));
    expect(said).toEqual(['Top dog!']);
  });

  it('says nothing after taking the ground route under it', () => {
    expect(run(new Reactions(), fakeState(), 800, 2300, () => 0)).toEqual([]);
  });

  it('says nothing for a route only partly run on high', () => {
    expect(run(new Reactions(), fakeState(), 800, 2300, (x) => (x > 1000 && x < 1400 ? 200 : 0))).toEqual([]);
  });

  it('says "Yum!" for a treat high up in the sky, not for one near the snow', () => {
    const reactions = new Reactions();
    const state = fakeState();
    state.events = ['cookie'];
    state.dog.body.center.y = GROUND_TOP + 400;
    expect(reactions.update(state, 1 / 60).say).toBe('Yum!');
    state.dog.body.center.y = GROUND_TOP + 100;
    expect(reactions.update(state, 1 / 60).say).toBeNull();
  });

  it('leans forward with bigger bounds in the turbo', () => {
    const state = fakeState();
    state.effects = [{ kind: 'turbo', timeLeft: 2 }];
    const r = new Reactions().update(state, 1 / 60);
    expect(r.lean).toBeGreaterThan(0);
    expect(r.bounce).toBeGreaterThan(1);
  });
});
