import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from './constants.ts';
import { newGame, update } from './game.ts';
import { flatCourse } from './test-support.ts';

const DT = 1 / 60;
const SPEED = 400;

/** A flat run with a power-up just ahead of the dog, at the height it runs past. */
const withPowerUp = (kind: 'turbo' | 'magnet' | 'shield') => {
  const state = newGame(flatCourse(8000), SPEED);
  const x = state.dog.body.center.x + 200;
  return newGame(flatCourse(8000, { powerUps: [{ x, y: GROUND_TOP + 60, kind }] }), SPEED);
};
const run = (state: ReturnType<typeof newGame>, seconds: number) => {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += DT) {
    update(state, { jump: false }, DT);
    events.push(...state.events);
  }
  return events;
};

describe('power-ups', () => {
  it('running into one starts its effect, once', () => {
    const state = withPowerUp('turbo');
    const events = run(state, 1.5);
    expect(events.filter((e) => e === 'powerUp')).toHaveLength(1);
    expect(state.powerUps[0]!.taken).toBe(true);
    expect(state.effects.map((e) => e.kind)).toEqual(['turbo']);
  });

  it('a turbo makes the run go faster for a while', () => {
    const turbo = withPowerUp('turbo');
    const plain = newGame(flatCourse(8000), SPEED);
    run(turbo, 2);
    run(plain, 2);
    expect(turbo.scroll).toBeGreaterThan(plain.scroll + 150);
  });

  it('jumping over one misses it', () => {
    const state = withPowerUp('magnet');
    update(state, { jump: true }, DT);
    expect(run(state, 1.5)).not.toContain('powerUp');
    expect(state.powerUps[0]!.taken).toBe(false);
  });

  it('calendar doors have none', () => {
    expect(newGame(flatCourse(8000), SPEED).powerUps).toEqual([]);
  });
});

describe('the triple jump power-up', () => {
  /** Jump, double jump and try a third, returning the highest the dog got. */
  const threeTaps = (state: ReturnType<typeof newGame>) => {
    let peak = state.dog.body.center.y;
    for (let f = 0; f < 240; f++) {
      update(state, { jump: f === 0 || f === 24 || f === 48 }, DT);
      peak = Math.max(peak, state.dog.body.center.y);
      if (f > 2 && state.dog.body.grounded) break;
    }
    return peak;
  };

  it('lets the dog jump a third time in the air, higher than a double jump gets', () => {
    const plain = newGame(flatCourse(8000), SPEED);
    const triple = newGame(flatCourse(8000), SPEED);
    triple.effects = [{ kind: 'tripleJump', timeLeft: 8 }];
    expect(threeTaps(triple)).toBeGreaterThan(threeTaps(plain) + 60);
  });

  it('gives only one third jump per time in the air', () => {
    const state = newGame(flatCourse(8000), SPEED);
    state.effects = [{ kind: 'tripleJump', timeLeft: 8 }];
    for (let f = 0; f < 60; f++) update(state, { jump: f === 0 || f === 24 || f === 48 }, DT);
    expect(state.dog.tripleJumped).toBe(true);
    const vy = state.dog.body.velocity.y;
    update(state, { jump: true }, DT);
    expect(state.dog.body.velocity.y).toBeLessThan(vy);
  });
});
