/**
 * The pattern library: every kind of piece a course of the new game can be
 * made of. A pattern is code, a piece is data: a piece names its pattern and
 * gives its parameters, and the pattern lays it out with the builder.
 *
 * Most patterns wrap one builder method. `steps` runs a list of them as one
 * piece, `routeSplit` puts an upper route of branches over a ground stretch
 * made of steps, and `freeform` lays only snowy ground: everything in it is
 * placed by hand (see the piece's overrides in courseData.ts).
 *
 * Each pattern also says how hard it is and which mechanics it introduces or
 * needs, so the editor, the checking bot and a later generator can reason
 * about a course without playing it.
 */
import type { Builder } from '../builder.ts';
import type { BranchShape } from '../course.ts';
import type { EffectKind } from '../effects.ts';

/** What a parameter may be. Every parameter without a default must be given. */
export type ParamSpec =
  | { kind: 'number'; min: number; max: number; default?: number }
  | { kind: 'boolean'; default?: boolean }
  | { kind: 'enum'; values: readonly string[]; default?: string }
  | { kind: 'numbers'; min: number; max: number }
  | { kind: 'enums'; values: readonly string[] }
  | { kind: 'booleans' }
  | { kind: 'steps' };

export type ParamValue = number | boolean | string | number[] | string[] | boolean[] | StepDef[];
export type Params = Record<string, ParamValue>;

/** One builder call inside a `steps` or `routeSplit` piece. */
export interface StepDef {
  pattern: PatternName;
  params?: Params;
}

/** Mechanics a pattern can introduce to the player or need them to know. */
export type Mechanic = 'jump' | 'doubleJump' | 'crawl' | 'seesaw' | 'ice' | 'upperRoute' | 'flip' | 'spring' | 'crumble' | 'lake' | EffectKind;

export interface Pattern {
  /** One line for the editor's palette. */
  summary: string;
  params: Record<string, ParamSpec>;
  /** 1 (anyone) to 5 (needs real skill). */
  difficulty: 1 | 2 | 3 | 4 | 5;
  introduces: readonly Mechanic[];
  requires: readonly Mechanic[];
  /** Whether it lays an upper route above the ground route. */
  upperRoute: boolean;
  /** Whether it can only be a step inside another piece, never a piece of its own. */
  stepOnly?: boolean;
  place(b: Builder, p: Params): void;
}

const num = (min: number, max: number, def?: number): ParamSpec => ({ kind: 'number', min, max, ...(def === undefined ? {} : { default: def }) });
const LENGTH = num(100, 6000);
const BRANCH_SHAPES: readonly BranchShape[] = ['climb', 'descend', 'ladder', 'long', 'bridge'];
const POWER_UPS: readonly EffectKind[] = ['turbo', 'magnet', 'shield', 'tripleJump'];

/** Lay a list of steps with their own patterns. */
export function placeSteps(b: Builder, steps: StepDef[]): void {
  for (const step of steps) PATTERNS[step.pattern].place(b, withDefaults(step.pattern, step.params ?? {}));
}

/** The parameters with every missing one taken from its default. */
export function withDefaults(pattern: PatternName, params: Params): Params {
  const out: Params = { ...params };
  for (const [name, spec] of Object.entries(PATTERNS[pattern].params)) {
    if (out[name] === undefined && 'default' in spec && spec.default !== undefined) out[name] = spec.default;
  }
  return out;
}

const n = (p: Params, name: string) => p[name] as number;
const s = <T extends string>(p: Params, name: string) => p[name] as T;

export const PATTERNS = {
  steps: {
    summary: 'A run of steps as one piece',
    params: { steps: { kind: 'steps' } },
    difficulty: 1,
    introduces: [],
    requires: [],
    upperRoute: false,
    place: (b, p) => placeSteps(b, p.steps as StepDef[]),
  },
  freeform: {
    summary: 'Snowy ground to place things on by hand',
    params: { length: LENGTH },
    difficulty: 1,
    introduces: [],
    requires: [],
    upperRoute: false,
    place: (b, p) => b.ground(n(p, 'length')),
  },
  routeSplit: {
    summary: 'An upper route of branches over a ground stretch',
    params: { shape: { kind: 'enum', values: ['treetops', 'high'], default: 'treetops' }, lower: { kind: 'steps' } },
    difficulty: 3,
    introduces: ['upperRoute'],
    requires: ['doubleJump'],
    upperRoute: true,
    place: (b, p) => b.splitRoute(() => placeSteps(b, p.lower as StepDef[]), s(p, 'shape')),
  },
  flat: {
    summary: 'Flat snow, with or without treats',
    params: { length: LENGTH, cookies: { kind: 'boolean', default: true } },
    difficulty: 1,
    introduces: [],
    requires: [],
    upperRoute: false,
    place: (b, p) => b.flat(n(p, 'length'), p.cookies as boolean),
  },
  springPad: {
    summary: 'A spring over solid snow, with treats up where its bounce goes (teaches the spring)',
    params: { length: { kind: 'number', min: 600, max: 2000, default: 900 } },
    difficulty: 1,
    introduces: ['spring'],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.springPad(n(p, 'length')),
  },
  climb: {
    summary: 'A staircase of branches or springs over solid snow, with a flip-friendly drop after it',
    params: {
      kind: { kind: 'enum', values: ['branches', 'springs'], default: 'branches' },
      height: { kind: 'number', min: 200, max: 1200, default: 600 },
      rise: { kind: 'number', min: 80, max: 200, default: 130 },
    },
    difficulty: 2,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.climbOverSnow(s(p, 'kind'), n(p, 'height'), n(p, 'rise')),
  },
  lake: {
    summary: 'A lake too wide to jump, with islands; a middle path of branches above it must be climbed to, and an optional summit',
    params: {
      width: { kind: 'number', min: 1500, max: 9000, default: 3000 },
      islands: { kind: 'numbers', min: 0, max: 9000 },
      islandLength: { kind: 'number', min: 600, max: 1500, default: 800 },
      height: { kind: 'number', min: 300, max: 1000, default: 600 },
      climb: { kind: 'enum', values: ['branches', 'springs'], default: 'branches' },
      rise: { kind: 'number', min: 80, max: 200, default: 130 },
      summit: { kind: 'boolean', default: false },
      summitHeight: { kind: 'number', min: 900, max: 2200, default: 1500 },
    },
    difficulty: 3,
    introduces: ['lake'],
    requires: ['jump'],
    upperRoute: true,
    place: (b, p) =>
      b.lake({
        width: n(p, 'width'),
        islands: (p.islands as number[] | undefined) ?? [],
        islandLength: n(p, 'islandLength'),
        height: n(p, 'height'),
        climb: s(p, 'climb'),
        rise: n(p, 'rise'),
        summit: p.summit as boolean,
        summitHeight: n(p, 'summitHeight'),
      }),
  },
  checkpoint: {
    summary: 'A flag to come back to after losing a heart',
    params: {},
    difficulty: 1,
    introduces: [],
    requires: [],
    upperRoute: false,
    place: (b) => b.checkpoint(),
  },
  hurdle: {
    summary: 'A hurdle',
    params: {},
    difficulty: 1,
    introduces: ['jump'],
    requires: [],
    upperRoute: false,
    place: (b) => b.hurdle(),
  },
  branches: {
    summary: 'Spruce branches to climb',
    params: { shape: { kind: 'enum', values: BRANCH_SHAPES } },
    difficulty: 2,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.branches(s<BranchShape>(p, 'shape')),
  },
  ring: {
    summary: 'A ring to jump through',
    params: {},
    difficulty: 2,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b) => b.ring(),
  },
  seesaw: {
    summary: 'A seesaw that throws the dog up',
    params: { then: { kind: 'enum', values: ['cookie', 'branch', 'none'], default: 'cookie' } },
    difficulty: 2,
    introduces: ['seesaw'],
    requires: [],
    upperRoute: false,
    place: (b, p) => b.seesaw(s(p, 'then')),
  },
  snowman: {
    summary: 'A snowman to jump over',
    params: {},
    difficulty: 1,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b) => b.snowman(),
  },
  auroraArc: {
    summary: 'An arc of treats in the aurora, from a branch or a seesaw',
    params: { from: { kind: 'enum', values: ['branch', 'seesaw'] } },
    difficulty: 3,
    introduces: [],
    requires: ['doubleJump'],
    upperRoute: false,
    place: (b, p) => b.auroraArc(s(p, 'from')),
  },
  tunnelThenHurdle: {
    summary: 'A tunnel with a hurdle right after it',
    params: { length: num(200, 800, 360) },
    difficulty: 2,
    introduces: ['crawl'],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.tunnelThenHurdle(n(p, 'length')),
  },
  floatingTunnel: {
    summary: 'A tunnel up on legs',
    params: { height: num(60, 300, 140), length: num(200, 800, 360) },
    difficulty: 2,
    introduces: [],
    requires: ['crawl', 'jump'],
    upperRoute: false,
    place: (b, p) => b.floatingTunnel(n(p, 'height'), n(p, 'length')),
  },
  dogWalk: {
    summary: 'A dog walk with gifts on its plank',
    params: { gifts: { kind: 'enums', values: ['gift', 'pair'] }, plankLength: num(400, 2000, 1000), tempt: { kind: 'boolean', default: false } },
    difficulty: 2,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.dogWalk(p.gifts as ('gift' | 'pair')[], n(p, 'plankLength'), p.tempt as boolean),
  },
  giftMountain: {
    summary: 'A mountain of gifts to climb',
    params: {},
    difficulty: 2,
    introduces: [],
    requires: ['doubleJump'],
    upperRoute: false,
    place: (b) => b.giftMountain(),
  },
  snowballs: {
    summary: 'Snowballs rolling at the dog, with these gaps',
    params: { gaps: { kind: 'numbers', min: 100, max: 2000 } },
    difficulty: 2,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.snowballs(p.gaps as number[]),
  },
  wideGap: {
    summary: 'A wide gap to double jump over',
    params: {},
    difficulty: 2,
    introduces: [],
    requires: ['doubleJump'],
    upperRoute: false,
    place: (b) => b.wideGap(),
  },
  icePatch: {
    summary: 'Ice the dog slides on',
    params: { length: num(100, 1500), then: { kind: 'enum', values: ['hurdle', 'snowman', 'none'], default: 'hurdle' } },
    difficulty: 2,
    introduces: ['ice'],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.icePatch(n(p, 'length'), s(p, 'then')),
  },
  powerUp: {
    summary: 'A power-up on its own stretch of snow',
    params: { kind: { kind: 'enum', values: POWER_UPS }, length: num(200, 1000, 300) },
    difficulty: 1,
    introduces: [],
    requires: [],
    upperRoute: false,
    place: (b, p) => b.powerUp(s<EffectKind>(p, 'kind'), n(p, 'length')),
  },
  sky: {
    summary: 'Treats up in the sky that only a triple jump reaches',
    params: { length: LENGTH },
    difficulty: 3,
    introduces: [],
    requires: ['tripleJump'],
    upperRoute: false,
    place: (b, p) => b.sky(n(p, 'length')),
  },
  aframe: {
    summary: 'An A-frame to run over',
    params: {},
    difficulty: 1,
    introduces: [],
    requires: [],
    upperRoute: false,
    place: (b) => b.aframe(),
  },
  reindeer: {
    summary: 'A reindeer running at the dog',
    params: { speed: num(50, 400) },
    difficulty: 2,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.reindeer(n(p, 'speed')),
  },
  weave: {
    summary: 'Weave poles that slow the dog',
    params: { poles: num(4, 24, 12) },
    difficulty: 1,
    introduces: [],
    requires: [],
    upperRoute: false,
    place: (b, p) => b.weave(n(p, 'poles')),
  },
  elfThrow: {
    summary: "An elf's snowball thrown at the dog",
    params: { lead: num(300, 1200, 650) },
    difficulty: 3,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.elfThrow(n(p, 'lead')),
  },
  icicleRow: {
    summary: 'Icicles under eaves; the marked ones drop',
    params: { drops: { kind: 'booleans' } },
    difficulty: 2,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b, p) => b.icicleRow(p.drops as boolean[]),
  },
  snowPile: {
    summary: 'A pile of snow to jump over',
    params: {},
    difficulty: 1,
    introduces: [],
    requires: ['jump'],
    upperRoute: false,
    place: (b) => b.snowPile(),
  },
} satisfies Record<string, Pattern>;

export type PatternName = keyof typeof PATTERNS;

export function isPatternName(name: unknown): name is PatternName {
  return typeof name === 'string' && Object.hasOwn(PATTERNS, name);
}
