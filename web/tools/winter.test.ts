import { describe, expect, it } from 'vitest';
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
});
