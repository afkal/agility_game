import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from '../shared/constants.ts';
import { lowerRoute } from '../shared/course.ts';
import { WINTER } from '../shared/levels/registry.ts';
import { survivalRun } from './bot.ts';

describe('the Winter Course', () => {
  it('can be finished without losing a heart', () => {
    const { state, problems } = survivalRun(WINTER);
    expect(problems).toEqual([]);
    expect(state.phase).toBe('finished');
    expect(state.hearts).toBe(3);
  }, 60_000);

  it('has upper routes with more treats than the ground below them', () => {
    const layout = WINTER.build();
    const routes = layout.upperRoutes ?? [];
    expect(routes.length).toBeGreaterThanOrEqual(3);
    for (const route of routes) {
      const upper = route.cookies.length;
      const lower = layout.cookies.filter((c) => c.x >= route.x0 && c.x <= route.x1 && !route.cookies.includes(c)).length;
      expect(upper).toBeGreaterThan(lower);
    }
  });

  it('can be finished on the ground route alone, with every upper route taken away', () => {
    const { state, problems } = survivalRun({ ...WINTER, build: () => lowerRoute(WINTER.build()) });
    expect(problems).toEqual([]);
    expect(state.phase).toBe('finished');
  }, 60_000);

  it('has a turbo, a magnet, a shield and a triple jump, and the bot picks them up on its way and still finishes', () => {
    const kinds = new Set<string>();
    const { state, problems } = survivalRun(WINTER, (s) => {
      for (const e of s.effects) kinds.add(e.kind);
    });
    expect(WINTER.build().powerUps?.map((p) => p.kind).sort()).toEqual(['magnet', 'shield', 'tripleJump', 'turbo']);
    expect([...kinds].sort()).toEqual(['magnet', 'shield', 'tripleJump', 'turbo']);
    expect(problems).toEqual([]);
    expect(state.phase).toBe('finished');
  }, 60_000);

  it('can be finished with every power-up missed', () => {
    const { state, problems } = survivalRun({ ...WINTER, build: () => ({ ...WINTER.build(), powerUps: [] }) });
    expect(problems).toEqual([]);
    expect(state.phase).toBe('finished');
  }, 60_000);

  it('has treats up in the sky that only a triple jump reaches', () => {
    const layout = WINTER.build();
    const triple = layout.powerUps!.find((p) => p.kind === 'tripleJump')!;
    const sky = layout.cookies.filter((c) => c.x > triple.x && c.x < triple.x + 2600 && c.y > GROUND_TOP + 380);
    expect(sky.length).toBeGreaterThanOrEqual(9);
  });
});
