import { describe, expect, it } from 'vitest';
import winterWonderland from '../courses/winter-wonderland.json' with { type: 'json' };
import { type CourseDef, buildCourseWithPieces, parseCourse } from '../courseData.ts';
import { GROUND_TOP } from '../constants.ts';
import { lintCourse } from './lint.ts';

const lint = (def: CourseDef) => {
  const { layout, pieces } = buildCourseWithPieces(def);
  return lintCourse(def, layout, pieces).map((w) => `${w.piece}: ${w.message}`);
};
const course = (pieces: CourseDef['pieces']): CourseDef => ({ id: 't', day: 900, name: 'T', speed: { door: 10 }, seed: 5, seedMode: 'piece', pieces });
type Piece = CourseDef['pieces'][number];
const lead: Piece = { id: 'lead', pattern: 'flat', params: { length: 1500 } };

describe('course lint', () => {
  it('knows a power-up step makes its effect known to the steps after it', () => {
    expect(lint(parseCourse(winterWonderland)).join('\n')).not.toContain('needs tripleJump');
    const sky = course([lead, { id: 'sky', pattern: 'sky', params: { length: 1200 } }]);
    expect(lint(sky)).toContain('sky: needs tripleJump, which no earlier piece introduces');
  });

  it('warns of hard pieces in a row without a flag, and of flags far apart', () => {
    const climb = (id: string): Piece => ({ id, pattern: 'routeSplit', params: { lower: [{ pattern: 'flat', params: { length: 2500 } }] } });
    const warnings = lint(course([lead, climb('a'), climb('b'), climb('c')]));
    expect(warnings.some((w) => w.startsWith('c: 3 hard pieces in a row'))).toBe(true);
    expect(warnings.some((w) => w.includes('to the next flag'))).toBe(false);
    const long = lint(course([lead, { id: 'run', pattern: 'flat', params: { length: 6000 } }, { id: 'run-2', pattern: 'flat', params: { length: 6000 } }, { id: 'run-3', pattern: 'flat', params: { length: 2000 } }]));
    expect(long.some((w) => w.includes('to the next flag'))).toBe(true);
  });

  it('warns of obstacles standing on each other', () => {
    const crowded = course([lead, { id: 'h', pattern: 'freeform', params: { length: 1000 }, overrides: { add: [{ list: 'hurdles', item: { x: 300 } }, { list: 'rings', item: { x: 340 } }] } }]);
    expect(lint(crowded).some((w) => w.includes('stand on each other'))).toBe(true);
  });

  it('warns of an icicle that hangs from no shelf, or too low to run under', () => {
    const shelf = (top: number, icicleTop: number): Piece => ({
      id: 'cave',
      pattern: 'freeform',
      params: { length: 1500 },
      overrides: {
        add: [
          { list: 'branches', item: { x0: 300, x1: 900, top } },
          { list: 'fallingIcicles', item: { x: 600, drops: false, top: icicleTop } },
        ],
      },
    });
    const icicleWarnings = (piece: Piece) => lint(course([lead, piece])).filter((w) => w.includes('icicle'));
    expect(icicleWarnings(shelf(GROUND_TOP + 330, GROUND_TOP + 330))).toEqual([]);
    expect(icicleWarnings(shelf(GROUND_TOP + 330, GROUND_TOP + 400))).toEqual(['cave: the icicle at x=1500 hangs from no shelf']);
    expect(icicleWarnings(shelf(GROUND_TOP + 220, GROUND_TOP + 220)).some((w) => w.includes('too low to run under'))).toBe(true);
  });

  it('passes a lake built by the lake pattern, and warns of one with no path or flag', () => {
    const lake = course([lead, { id: 'lake', pattern: 'lake', params: { islands: [1500] } }, { id: 'after', pattern: 'flat', params: { length: 1500 } }]);
    expect(lint(lake).filter((w) => w.includes('lake') || w.includes('flag at'))).toEqual([]);
    // The same water with everything over it taken away.
    const { layout } = buildCourseWithPieces(lake);
    const bare = course([lead, { id: 'lake', pattern: 'lake', params: { islands: [1500] }, overrides: { remove: layout.branches.map((_, i) => `lake/branches#${i}`), add: [] } }]);
    const bareWarnings = lint(bare);
    expect(bareWarnings.some((w) => w.includes('the path over the lake gives out'))).toBe(true);
    expect(bareWarnings.some((w) => w.includes('no climb starts within reach'))).toBe(true);
  });
});
