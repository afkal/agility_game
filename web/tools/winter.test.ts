import { describe, expect, it } from 'vitest';
import { WINTER } from '../shared/levels/registry.ts';
import { survivalRun } from './bot.ts';

describe('the Winter Course', () => {
  it('can be finished without losing a heart', () => {
    const { state, problems } = survivalRun(WINTER);
    expect(problems).toEqual([]);
    expect(state.phase).toBe('finished');
    expect(state.hearts).toBe(3);
  });
});
