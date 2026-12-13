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
 */
import { GROUND_TOP, SNOWMAN_WIDTH } from '../constants.ts';
import { type CourseLayout, gapsOf } from '../course.ts';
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

  // Upper routes pay more than the ground below them.
  for (const route of layout.upperRoutes ?? []) {
    const lower = layout.cookies.filter((c) => c.x >= route.x0 && c.x <= route.x1 && !route.cookies.includes(c)).length;
    if (route.cookies.length <= lower) {
      warnings.push({ piece: pieceAt(pieces, route.x0), message: `the upper route has ${route.cookies.length} treats, the ground below ${lower}: the risk does not pay` });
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
