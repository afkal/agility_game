import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from '../../shared/constants.ts';
import { buildCourse } from '../../shared/courseData.ts';
import { jumpArcs } from './arcs.ts';

const flat = buildCourse({ id: 't', day: 900, name: 'T', speed: { door: 20 }, seed: 1, seedMode: 'piece', pieces: [{ id: 'run', pattern: 'flat', params: { length: 4000, cookies: false } }] });
const top = (points: { y: number }[]) => Math.max(...points.map((p) => p.y)) - GROUND_TOP;

describe('jump arcs', () => {
  it('reach about as high as the dog jumps: a double well above a single, a triple higher still', () => {
    const arcs = jumpArcs(flat, 257, { x: 0, y: GROUND_TOP + 200 }, { turbo: false, triple: true });
    const best = (kind: string) => Math.max(...arcs.filter((a) => a.kind === kind).map((a) => top(a.points)));
    expect(best('single')).toBeGreaterThan(120);
    expect(best('double')).toBeGreaterThan(best('single') + 100);
    expect(best('triple')).toBeGreaterThan(best('double') + 50);
    // Every arc starts on the snow and comes down on it.
    for (const arc of arcs) {
      expect(arc.points[0]!.y).toBeCloseTo(GROUND_TOP, 0);
      expect(arc.points.at(-1)!.y).toBeCloseTo(GROUND_TOP, 0);
    }
  });

  it('carry further with turbo', () => {
    const far = (turbo: boolean) => jumpArcs(flat, 257, { x: 0, y: GROUND_TOP }, { turbo, triple: false })[0]!.points.at(-1)!.x;
    expect(far(true)).toBeGreaterThan(far(false) + 50);
  });
});
