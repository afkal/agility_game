/**
 * Lint for courses of the new game: the course-building rules as warnings,
 * so they shape hand-made courses before any generator exists. None of them
 * stops a course from being saved or played.
 *
 * - A mechanic is introduced (alone and safe) before a piece needs it.
 * - Hard stretches come in waves: no more than a few hard pieces in a row
 *   without a flag between them.
 * - Flags are not too far apart, and each stands on clear snow.
 * - Obstacles do not stand on top of each other.
 * - An upper route pays more than the ground below it.
 * - Lakes (Winter Summit): a flag on the shore and on every island, a climb
 *   that starts within reach of the flag, and a middle path that runs all the
 *   way across, under any summit too.
 * - An icicle under a shelf hangs from a shelf, high enough to run under.
 */
import { GROUND_TOP, ICICLE_BOTTOM, LAKE_MIN_WIDTH, SNOWMAN_WIDTH } from '../constants.ts';
import { SINGLE_ICICLE_LENGTH, icicleFloors, icicleHang } from '../game.ts';
import { type CourseLayout, gapsOf, treatTotal } from '../course.ts';
import type { CourseDef, PieceSpan } from '../courseData.ts';
import { type Mechanic, PATTERNS, type Params, type PatternName, type StepDef } from './patterns.ts';

export interface LintWarning {
  /** The piece it is about, if it is about one. */
  piece?: string;
  message: string;
}

/** Mechanics every player knows from the start: the calendar teaches them. */
const KNOWN: readonly Mechanic[] = ['jump', 'doubleJump'];
/** Pieces this hard or harder count as hard for the waves rule. */
const HARD = 3;
/** At most this many hard pieces in a row without a flag. */
const MAX_HARD_RUN = 2;
/** Flags (and the start and the finish) no further apart than this. */
const MAX_FLAG_GAP = 12_000;
/** Obstacles on the ground closer than this stand on each other. */
const CROWDED = 90;
/** A lake's flag stands at most this far before the water. */
const SHORE_FLAG = 900;
/** The climb starts at most this far after the flag, and its first ledge this high. */
const CLIMB_REACH = 700;
const FIRST_LEDGE = 200;
/** Over a lake, the middle path's ledges are no further apart than this. */
const PATH_GAP = 260;

/** Every pattern a piece uses, its own and those of its steps, with their parameters. */
function patternsOf(pattern: PatternName, params: Params | undefined): { pattern: PatternName; params: Params }[] {
  const out = [{ pattern, params: params ?? {} }];
  for (const value of Object.values(params ?? {})) {
    if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object') {
      for (const step of value as StepDef[]) out.push(...patternsOf(step.pattern, step.params));
    }
  }
  return out;
}

export function lintCourse(def: CourseDef, layout: CourseLayout, pieces: PieceSpan[]): LintWarning[] {
  const warnings: LintWarning[] = [];
  const known = new Set<Mechanic>(KNOWN);

  // Mechanics in order, and the waves of hard pieces.
  let hardRun: string[] = [];
  for (const piece of def.pieces) {
    const used = patternsOf(piece.pattern, piece.params);
    // In order: a power-up step makes its effect known to the steps after it.
    const needs = new Set<Mechanic>();
    for (const { pattern, params } of used) {
      for (const m of PATTERNS[pattern].requires) if (!known.has(m)) needs.add(m);
      for (const m of PATTERNS[pattern].introduces) known.add(m);
      if (pattern === 'powerUp' && typeof params.kind === 'string') known.add(params.kind as Mechanic);
    }
    for (const m of needs) warnings.push({ piece: piece.id, message: `needs ${m}, which no earlier piece introduces` });
    if (used.some(({ pattern }) => pattern === 'checkpoint')) hardRun = [];
    else if (Math.max(...used.map(({ pattern }) => PATTERNS[pattern].difficulty)) >= HARD) {
      hardRun.push(piece.id);
      if (hardRun.length === MAX_HARD_RUN + 1) warnings.push({ piece: piece.id, message: `${hardRun.length} hard pieces in a row (${hardRun.join(', ')}) without a flag to rest at` });
    } else hardRun = [];
  }

  // Flags: not too far apart, and on clear snow.
  const stops = [layout.startX, ...layout.checkpoints, layout.finishX].sort((a, b) => a - b);
  for (let i = 1; i < stops.length; i++) {
    if (stops[i]! - stops[i - 1]! > MAX_FLAG_GAP) {
      warnings.push({ piece: pieceAt(pieces, stops[i - 1]!), message: `${Math.round(stops[i]! - stops[i - 1]!)} px from x=${Math.round(stops[i - 1]!)} to the next flag` });
    }
  }
  const gaps = gapsOf(layout);
  for (const x of layout.checkpoints) {
    const why = gaps.some(([a, b]) => x >= a - 40 && x <= b + 40)
      ? 'over a gap'
      : layout.hurdles.some((h) => Math.abs(h - x) < CROWDED) || layout.snowmen.some((s) => s.base === GROUND_TOP && x > s.x - 40 && x < s.x + SNOWMAN_WIDTH + 40)
        ? 'next to an obstacle'
        : layout.ice.some(([a, b]) => x >= a && x <= b)
          ? 'on ice'
          : null;
    if (why) warnings.push({ piece: pieceAt(pieces, x), message: `the flag at x=${Math.round(x)} stands ${why}` });
  }

  // Obstacles on top of each other.
  const ground = [
    ...layout.hurdles.map((x) => ({ x, what: 'hurdle' })),
    ...layout.rings.map((x) => ({ x, what: 'ring' })),
    ...layout.snowmen.filter((s) => s.base === GROUND_TOP).map((s) => ({ x: s.x + SNOWMAN_WIDTH / 2, what: 'snowman' })),
  ].sort((a, b) => a.x - b.x);
  for (let i = 1; i < ground.length; i++) {
    const [a, b] = [ground[i - 1]!, ground[i]!];
    if (b.x - a.x < CROWDED) warnings.push({ piece: pieceAt(pieces, a.x), message: `a ${a.what} and a ${b.what} stand on each other at x=${Math.round(a.x)}` });
  }
  const branches = [...layout.branches].sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i < branches.length; i++) {
    for (let j = i + 1; j < branches.length && branches[j]!.x0 < branches[i]!.x1; j++) {
      if (Math.abs(branches[j]!.top - branches[i]!.top) < 40) {
        warnings.push({ piece: pieceAt(pieces, branches[i]!.x0), message: `two branches overlap at x=${Math.round(branches[j]!.x0)}` });
      }
    }
  }

  // Lakes: flags on the shore and islands, a climb within reach, a middle path all the way.
  const lakes = gaps.filter(([a, b]) => b - a >= LAKE_MIN_WIDTH);
  const routeLedges = new Set((layout.upperRoutes ?? []).flatMap((r) => r.branches));
  const ledges = [...layout.branches.filter((b) => !routeLedges.has(b)), ...(layout.springs ?? []), ...(layout.crumbles ?? [])];
  for (const [a, b] of lakes) {
    const piece = pieceAt(pieces, a);
    // The shores before the water: the run before it, and any island inside the lake's stretch is its own lake pair.
    const shore = layout.ground.find(([, x1]) => x1 === a);
    const flag = layout.checkpoints.filter((x) => shore && x >= Math.max(shore[0], a - SHORE_FLAG) && x <= a).at(-1);
    if (flag === undefined) {
      warnings.push({ piece, message: `no flag on the shore before the lake at x=${Math.round(a)}` });
    } else if (!ledges.some((l) => l.x0 >= flag && l.x0 <= flag + CLIMB_REACH && l.top - GROUND_TOP <= FIRST_LEDGE)) {
      warnings.push({ piece, message: `no climb starts within reach of the flag at x=${Math.round(flag)}` });
    }
    // The middle path: nothing to stand on for too long over the water.
    const over = ledges.filter((l) => l.x1 > a && l.x0 < b).sort((p, q) => p.x0 - q.x0);
    let reached = a;
    for (const l of over) {
      if (l.x0 - reached > PATH_GAP) break;
      reached = Math.max(reached, l.x1);
    }
    if (b - reached > PATH_GAP) warnings.push({ piece, message: `the path over the lake gives out at x=${Math.round(reached)}, ${Math.round(b - reached)} px before the far shore` });
  }

  // Icicles under shelves: a shelf to hang from, and room to run under one that stays.
  const shelves = [...layout.branches, ...(layout.springs ?? []), ...(layout.crumbles ?? [])];
  const floors = icicleFloors(layout);
  layout.fallingIcicles.forEach((icicle, i) => {
    if (icicle.top === undefined) return;
    const piece = pieceAt(pieces, icicle.x);
    if (!shelves.some((b) => b.top === icicle.top && icicle.x >= b.x0 && icicle.x <= b.x1)) {
      warnings.push({ piece, message: `the icicle at x=${Math.round(icicle.x)} hangs from no shelf` });
    }
    const room = icicleHang(icicle) - SINGLE_ICICLE_LENGTH - floors[i]!;
    if (room < ICICLE_BOTTOM) {
      warnings.push({ piece, message: `the icicle at x=${Math.round(icicle.x)} hangs ${Math.round(room)} px above what is below: too low to run under (${ICICLE_BOTTOM} needed)` });
    }
  });

  // Upper routes pay more than the ground below them.
  for (const route of layout.upperRoutes ?? []) {
    const lower = treatTotal({ cookies: layout.cookies.filter((c) => c.x >= route.x0 && c.x <= route.x1 && !route.cookies.includes(c)) });
    const upper = treatTotal(route);
    if (upper <= lower) {
      warnings.push({ piece: pieceAt(pieces, route.x0), message: `the upper route has ${upper} treats, the ground below ${lower}: the risk does not pay` });
    }
  }
  return warnings;
}

function pieceAt(pieces: PieceSpan[], x: number): string | undefined {
  return pieces.find((p) => x >= p.x0 && x < p.x1)?.id;
}

export function lintText(w: LintWarning): string {
  return w.piece ? `${w.piece}: ${w.message}` : w.message;
}
