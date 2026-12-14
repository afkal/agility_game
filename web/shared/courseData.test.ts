import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import winterWonderland from './courses/winter-wonderland.json' with { type: 'json' };
import { type CourseDef, buildCourse, buildCourseWithPieces, courseProblems, parseCourse } from './courseData.ts';
import { LEVELS, WINTER } from './levels/registry.ts';
import { PATTERNS, type Params, type PatternName } from './pieces/patterns.ts';

const fingerprint = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** A small course of the given pieces, laid out with a seed per piece. */
function course(pieces: CourseDef['pieces'], seedMode: CourseDef['seedMode'] = 'piece'): CourseDef {
  return { id: 'test', day: 900, name: 'Test', speed: { door: 10 }, seed: 5, seedMode, pieces };
}

describe('Winter Wonderland as course data', () => {
  it('builds exactly the layout the course had when it was written in code', () => {
    // Recorded from the code version before it was converted (2026-12-13).
    // Change it only when the course is meant to change.
    expect(fingerprint(buildCourse(parseCourse(winterWonderland)))).toBe('a11515508d6fbc6fdfbe2bb967ce17b276420ffdf81bc1044be2fea0542082f6');
  });

  it('is the level the game plays', () => {
    expect(WINTER).toMatchObject({ day: 100, name: 'Winter Wonderland', mood: 'aurora', treat: 'biscuit', rules: { tricks: true }, ownPoints: true });
    expect(fingerprint(WINTER.build())).toBe(fingerprint(buildCourse(parseCourse(winterWonderland))));
  });
});

describe('calendar doors', () => {
  it('gain none of the new game’s layout lists', () => {
    for (const level of LEVELS) {
      const layout = level.build();
      expect(layout.powerUps, `door ${level.day}`).toBeUndefined();
      expect(layout.upperRoutes, `door ${level.day}`).toBeUndefined();
    }
  });
});

describe('the course validator', () => {
  const valid = () => structuredClone(winterWonderland) as unknown as Record<string, unknown> & { pieces: Record<string, unknown>[] };

  it('accepts Winter Wonderland', () => {
    expect(courseProblems(winterWonderland)).toEqual([]);
  });

  it('names what is wrong', () => {
    const cases: [string, (c: ReturnType<typeof valid>) => void, string][] = [
      ['unknown pattern', (c) => (c.pieces[0]!.pattern = 'trampoline'), 'unknown pattern "trampoline"'],
      ['missing parameter', (c) => (c.pieces[1]!.params = {}), 'routeSplit needs "lower"'],
      ['out of range', (c) => (c.pieces[0]!.params = { steps: [{ pattern: 'flat', params: { length: 5 } }] }), 'flat.length must be a number from 100'],
      ['unknown parameter', (c) => (c.pieces[3]!.params = { colour: 'red' }), 'checkpoint has no parameter "colour"'],
      ['twice the same id', (c) => (c.pieces[2]!.id = 'opening'), 'id "opening" is used twice'],
      ['a calendar door', (c) => (c.day = 12), 'day must be a whole number above 24'],
      ['unknown field', (c) => (c.colour = 'red'), 'unknown field "colour"'],
      ['bad item id', (c) => (c.pieces[3]!.overrides = { remove: ['cookie 1'] }), 'overrides.remove must be a list of item ids'],
      ['nested freeform', (c) => (c.pieces[0]!.params = { steps: [{ pattern: 'freeform', params: { length: 300 } }] }), 'freeform cannot be a step'],
    ];
    for (const [what, spoil, message] of cases) {
      const c = valid();
      spoil(c);
      expect(courseProblems(c).join('\n'), what).toContain(message);
      expect(() => parseCourse(c), what).toThrow(message);
    }
  });
});

describe('seeds', () => {
  const pieces = (seed: number): CourseDef['pieces'] => [
    { id: 'a', pattern: 'flat', params: { length: 1500 }, seed: 1 },
    { id: 'b', pattern: 'flat', params: { length: 1500 }, seed },
    { id: 'c', pattern: 'flat', params: { length: 1500 }, seed: 3 },
  ];
  const cookiesIn = (def: CourseDef, from: number, to: number) => buildCourse(def).cookies.filter((c) => c.x >= from && c.x < to);

  it("with a seed per piece, re-rolling one piece leaves the others' treats as they were", () => {
    const one = course(pieces(2));
    const other = course(pieces(77));
    // Pieces run from x -600 on: a is -600..900, b 900..2400, c 2400..3900.
    expect(cookiesIn(other, -600, 900)).toEqual(cookiesIn(one, -600, 900));
    expect(cookiesIn(other, 2400, 3900)).toEqual(cookiesIn(one, 2400, 3900));
    expect(cookiesIn(other, 900, 2400)).not.toEqual(cookiesIn(one, 900, 2400));
  });

  it('with one seed for the course, the pieces draw from one stream', () => {
    const one = course(pieces(2), 'course');
    const other = course(pieces(77), 'course');
    expect(buildCourse(other)).toEqual(buildCourse(one));
  });
});

describe('changes by hand', () => {
  const route: CourseDef['pieces'][number] = {
    id: 'split',
    pattern: 'routeSplit',
    params: { lower: [{ pattern: 'flat', params: { length: 1600, cookies: false } }] },
  };
  // Treats at the very start are left out of every course, so the route comes after an empty stretch.
  const lead: CourseDef['pieces'][number] = { id: 'lead', pattern: 'flat', params: { length: 1500, cookies: false } };
  const plain = buildCourse(course([lead, route]));

  it('moves an item the piece made', () => {
    const moved = buildCourse(course([lead, { ...route, overrides: { move: { 'split/branches#0': { dx: 40, dy: 25 } } } }]));
    expect(moved.branches[0]).toEqual({ x0: plain.branches[0]!.x0 + 40, x1: plain.branches[0]!.x1 + 40, top: plain.branches[0]!.top + 25 });
    // The upper route holds the same branch, so it moved there too.
    expect(moved.upperRoutes![0]!.branches[0]).toBe(moved.branches[0]);
  });

  it('removes an item, from its upper route too', () => {
    const removed = buildCourse(course([lead, { ...route, overrides: { remove: ['split/cookies#0'] } }]));
    expect(removed.cookies).toHaveLength(plain.cookies.length - 1);
    expect(removed.upperRoutes![0]!.cookies).toHaveLength(plain.upperRoutes![0]!.cookies.length - 1);
    expect(removed.cookies).not.toContainEqual(plain.cookies[0]);
  });

  it('adds items placed from the piece start', () => {
    const added = buildCourse(course([lead, { id: 'free', pattern: 'freeform', params: { length: 1200 }, overrides: { add: [{ list: 'cookies', item: { x: 500, y: 0 } }] } }]));
    // The course starts at x -600, so the freeform piece starts at 900.
    expect(added.cookies).toContainEqual({ x: 1400, y: 0 });
  });

  it('moves and adds hurdles and rings, which are plain x positions', () => {
    const hurdles: CourseDef['pieces'][number] = { id: 'h', pattern: 'steps', params: { steps: [{ pattern: 'hurdle' }, { pattern: 'flat', params: { length: 600 } }] } };
    const before = buildCourse(course([lead, hurdles])).hurdles;
    const after = buildCourse(course([lead, { ...hurdles, overrides: { move: { 'h/hurdles#0': { dx: 60, dy: 0 } }, add: [{ list: 'rings', item: { x: 300 } }] } }]));
    expect(after.hurdles).toEqual([before[0]! + 60]);
    expect(after.rings).toEqual([900 + 300]);
  });

  it('names every item by the piece that made it, for the editor', () => {
    const def = course([lead, { ...route, overrides: { remove: ['split/cookies#0'], add: [{ list: 'cookies', item: { x: 100, y: 0 } }] } }]);
    const { layout, items } = buildCourseWithPieces(def);
    expect(items.cookies).toHaveLength(layout.cookies.length);
    expect(items.branches).toHaveLength(layout.branches.length);
    expect(items.branches[0]).toEqual({ piece: 'split', id: 'split/branches#0' });
    // The removed treat is gone from the names too, and the added one is named by its place in the list.
    expect(items.cookies[0]).toEqual({ piece: 'split', id: 'split/cookies#1' });
    expect(items.cookies.at(-1)).toEqual({ piece: 'split', added: 0 });
    // Moving an item by the name the editor got moves that very item.
    const target = layout.cookies[3]!;
    const name = items.cookies[3]!.id!;
    const moved = buildCourse({ ...def, pieces: [lead, { ...def.pieces[1]!, overrides: { ...def.pieces[1]!.overrides, move: { [name]: { dx: 0, dy: 50 } } } }] });
    expect(moved.cookies[3]).toEqual({ x: target.x, y: target.y + 50 });
  });

  it('refuses an item the piece never made', () => {
    expect(() => buildCourse(course([lead, { ...route, overrides: { remove: ['split/cookies#999'] } }]))).toThrow('has no item split/cookies#999');
  });
});

describe('the pattern library', () => {
  /** Parameters for the patterns that have some without a default. */
  const SAMPLE: Partial<Record<PatternName, Params>> = {
    steps: { steps: [{ pattern: 'hurdle' }] },
    freeform: { length: 600 },
    routeSplit: { lower: [{ pattern: 'flat', params: { length: 1600 } }] },
    flat: { length: 600 },
    lake: { islands: [1500] },
    branches: { shape: 'ladder' },
    auroraArc: { from: 'branch' },
    dogWalk: { gifts: ['gift'] },
    snowballs: { gaps: [300] },
    icePatch: { length: 300 },
    powerUp: { kind: 'turbo' },
    sky: { length: 1800 },
    reindeer: { speed: 130 },
    icicleRow: { drops: [true] },
  };

  it('lays out every pattern, and every one passes the validator', () => {
    for (const pattern of Object.keys(PATTERNS) as PatternName[]) {
      const def = course([{ id: 'only', pattern, ...(SAMPLE[pattern] ? { params: SAMPLE[pattern] } : {}) }]);
      expect(courseProblems(def), pattern).toEqual([]);
      expect(() => buildCourse(def), pattern).not.toThrow();
    }
  });

  it('says how hard each pattern is and what it needs', () => {
    for (const [name, pattern] of Object.entries(PATTERNS)) {
      expect(pattern.difficulty, name).toBeGreaterThanOrEqual(1);
      expect(pattern.summary.length, name).toBeGreaterThan(5);
    }
    expect(PATTERNS.sky.requires).toContain('tripleJump');
    expect(PATTERNS.routeSplit.upperRoute).toBe(true);
  });
});
