import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type CourseDef, parseCourse } from '../shared/courseData.ts';
import { checkCourse } from './level/check.ts';

const dir = new URL('../shared/courses/', import.meta.url);
const courses = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => parseCourse(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))));

describe('every course of the new game, checked by the bot', () => {
  for (const def of courses) {
    it(`${def.id}: finishes without power-ups, and every treat and power-up can be reached`, () => {
      const report = checkCourse(def, 'quick');
      expect(report.finishableWithoutPowerUps).toBe(true);
      expect(report.treats.unreachable).toEqual([]);
      expect(report.powerUps.filter((p) => !p.reachable)).toEqual([]);
      expect(report.best.treats).toBeGreaterThan(0);
      // Every upper route can be run, by a skilled player at least now and then.
      for (const piece of report.pieces.filter((p) => p.pattern === 'routeSplit')) {
        expect(piece.upper, piece.id).toBeDefined();
        expect(piece.upper!.skilled, piece.id).toBeGreaterThan(0);
      }
    }, 120_000);
  }
});

describe('the checking bot', () => {
  const small = (pieces: CourseDef['pieces']): CourseDef => ({ id: 'small', day: 901, name: 'Small', speed: { door: 10 }, seed: 3, seedMode: 'piece', pieces });

  it('finds a treat too high to reach', () => {
    const def = small([
      { id: 'lead', pattern: 'flat', params: { length: 1500, cookies: false } },
      { id: 'free', pattern: 'freeform', params: { length: 1200 }, overrides: { add: [{ list: 'cookies', item: { x: 600, y: 600 } }] } },
    ]);
    const report = checkCourse(def);
    expect(report.treats.unreachable).toHaveLength(1);
    expect(report.flags.join(' ')).toContain('1 treats could not be reached');
  });

  it('reports the best line through the game’s own points', () => {
    const report = checkCourse(small([{ id: 'run', pattern: 'flat', params: { length: 3000 } }]));
    expect(report.treats.unreachable).toEqual([]);
    expect(report.best.treats).toBe(report.treats.total);
    expect(report.best.points).toBe(report.best.treats * 10 + report.best.tricks + 150);
    expect(report.finishableWithoutPowerUps).toBe(true);
  });
});
