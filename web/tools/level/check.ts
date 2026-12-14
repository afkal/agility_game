/**
 * The checking bot's report on a course of the new game: whether the ground
 * route finishes with no power-ups, which treats and power-ups can be
 * reached, each piece's best haul on its upper and lower routes, how wide
 * the timing window is for each tap on the best line, how hard each piece
 * and route is by its tightest tap, and the most points the course gives.
 *
 * Difficulty is relative, for comparing pieces and routes with each other
 * and with how they feel to play: a tap's window is how much earlier or
 * later it may come and the dog still lands where it did, safe.
 *
 * The course is searched one piece at a time (see search.ts): the states
 * that come out of one piece go into the next. `quick` takes seconds and
 * runs in the editor and the tests; `full` searches finer and takes minutes,
 * for before a release.
 */
import type { CourseDef, PieceSpan } from '../../shared/courseData.ts';
import { buildCourseWithPieces } from '../../shared/courseData.ts';
import { type CourseLayout, lowerRoute } from '../../shared/course.ts';
import { coursePoints } from '../../shared/coursePoints.ts';
import { type LintWarning, lintCourse, lintText } from '../../shared/pieces/lint.ts';
import { type GameState, newGame, update } from '../../shared/game.ts';
import { doorSpeed } from '../../shared/levels/speed.ts';
import { STARTING_HEARTS } from '../../shared/constants.ts';
import { failed } from '../bot.ts';
import { DT, FULL, QUICK, type SearchSettings, type Walker, beam, cloneState, haul, reachLocally, tapsOf } from './search.ts';

export type CheckMode = 'quick' | 'full';

export interface TapWindow {
  /** Where the dog was when it tapped. */
  x: number;
  /** A jump from the ground or in the air. */
  kind: 'ground' | 'air';
  /** How much earlier or later the tap may come and still work, in all, in milliseconds. */
  ms: number;
}

/** How hard a stretch is, by its tightest tap. */
export type Difficulty = 'easy' | 'medium' | 'hard' | 'tight';

export function difficultyOf(ms: number | undefined): Difficulty {
  if (ms === undefined || ms >= 150) return 'easy';
  if (ms >= 100) return 'medium';
  if (ms >= 50) return 'hard';
  return 'tight';
}

export interface RouteFigures {
  /** Treats taken in the piece on its best run. */
  treats: number;
  /** The tightest tap on that run in the piece, in milliseconds; none if it needs no tap. */
  tightestMs?: number;
  difficulty: Difficulty;
}

export interface PieceReport {
  id: string;
  pattern: string;
  x0: number;
  x1: number;
  treats: number;
  reachable: number;
  /** The tightest tap in the piece on the best line, and what that makes the piece. */
  tightestMs?: number;
  difficulty: Difficulty;
  /** The best run on the upper route and on the ground route, for pieces with an upper route. */
  upper?: RouteFigures;
  lower?: RouteFigures;
}

export interface LevelReport {
  course: string;
  mode: CheckMode;
  seconds: number;
  /** The ground route finishes, with every power-up and upper route taken away, without losing a heart. */
  finishableWithoutPowerUps: boolean;
  treats: { total: number; reachable: number; unreachable: { x: number; y: number }[] };
  powerUps: { kind: string; x: number; reachable: boolean }[];
  pieces: PieceReport[];
  /** Timing windows of the taps on the best line, from the start. */
  windows: TapWindow[];
  /** The best line found: treats, trick points, and the points with every heart kept. */
  best: { treats: number; tricks: number; points: number };
  /** Things worth a look, in words. */
  flags: string[];
  /** The course-building rules it breaks (warnings only). */
  lint: LintWarning[];
}

/** Taps whose window is narrower than this are flagged as very hard. */
const NARROW_MS = 50;
/** Landings this close in height count as the same place; branches on a route are further apart. */
const SAME_PLACE = 50;
/** How far a tap is moved each way when measuring its window: a quarter of a second. */
const WINDOW_REACH = 15;

export function checkCourse(def: CourseDef, mode: CheckMode = 'quick'): LevelReport {
  const started = performance.now();
  const settings: SearchSettings = mode === 'quick' ? QUICK : FULL;
  const { layout, pieces } = buildCourseWithPieces(def);
  const speed = doorSpeed(def.speed.door);
  const tricks = Boolean(def.rules?.tricks);
  const start = (l: CourseLayout): Walker => ({ state: newGame(l, speed, tricks), frame: 0, taps: null, high: 0, frames: 0, base: 0 });

  // The whole course, piece by piece.
  const treats = new Set<number>();
  const powerUps = new Set<number>();
  const pieceReports: PieceReport[] = [];
  let entries = [start(layout)];
  for (const piece of pieces) {
    // Upper routes need taps at the right moment, so their pieces are searched more finely.
    const hasRoute = (layout.upperRoutes ?? []).some((r) => r.x0 >= piece.x0 && r.x0 < piece.x1);
    const result = beam(entries, piece.x1, hasRoute ? settings.fineStep : settings.step, settings.perBand);
    result.treats.forEach((i) => treats.add(i));
    result.powerUps.forEach((i) => powerUps.add(i));
    const found = { treats, powerUps };
    const inPiece = layout.cookies.map((c, i) => ({ c, i })).filter(({ c }) => c.x >= piece.x0 && c.x < piece.x1);
    for (const { i } of inPiece) if (!treats.has(i)) reachLocally(result.snapshots, i, settings, found);
    pieceReports.push(pieceReport(piece, layout, inPiece.map(({ i }) => i), treats, result.exits, (taps) => tapWindows(start(layout), taps, WINDOW_REACH, piece)));
    entries = pickExits(result.exits, settings.exits);
    if (entries.length === 0) break;
  }

  const finished = entries.filter((w) => w.state.phase === 'finished');
  const bestRun = finished.sort((a, b) => haul(b.state) - haul(a.state))[0];
  const windows = bestRun ? tapWindows(start(layout), tapsOf(bestRun.taps), WINDOW_REACH) : [];
  for (const p of pieceReports) {
    p.tightestMs = tightest(windows.filter((w) => w.x >= p.x0 && w.x < p.x1));
    p.difficulty = difficultyOf(p.tightestMs);
  }

  // The easiest way: the ground route alone, with nothing to pick up.
  const bare = { ...lowerRoute(layout), powerUps: [] };
  const easy = beam([start(bare)], bare.finishX + 1, QUICK.step, 2, false);
  const finishableWithoutPowerUps = easy.exits.some((w) => w.state.phase === 'finished');

  const unreachable = layout.cookies.filter((_, i) => !treats.has(i)).map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
  const flags: string[] = [];
  if (!finishableWithoutPowerUps) flags.push('The ground route does not finish without power-ups.');
  if (!bestRun) flags.push('The bot found no way to the finish.');
  if (unreachable.length > 0) flags.push(`${unreachable.length} treats could not be reached.`);
  for (const w of windows.filter((w) => w.ms < NARROW_MS)) flags.push(`A very tight ${w.kind} jump at x=${w.x} (${w.ms} ms).`);
  const powerUpList = (layout.powerUps ?? []).map((p, i) => ({ kind: p.kind, x: Math.round(p.x), reachable: powerUps.has(i) }));
  for (const p of powerUpList.filter((p) => !p.reachable)) flags.push(`The ${p.kind} at x=${p.x} could not be reached.`);

  const bestTreats = bestRun?.state.gingerbread ?? 0;
  const bestTricks = bestRun?.state.tricks?.points ?? 0;
  return {
    course: def.id,
    mode,
    seconds: Math.round((performance.now() - started) / 100) / 10,
    finishableWithoutPowerUps,
    treats: { total: layout.cookies.length, reachable: treats.size, unreachable },
    powerUps: powerUpList,
    pieces: pieceReports,
    windows,
    best: { treats: bestTreats, tricks: bestTricks, points: coursePoints({ treats: bestTreats, tricks: bestTricks, hearts: STARTING_HEARTS }) },
    flags,
    lint: lintCourse(def, layout, pieces),
  };
}

/** The states to carry into the next piece: the best few, spread over heights. */
function pickExits(exits: Walker[], count: number): Walker[] {
  const sorted = [...exits].sort((a, b) => haul(b.state) - haul(a.state));
  const picked: Walker[] = [];
  const bands = new Set<number>();
  // First the best of each height band, then the rest by points.
  for (const w of sorted) {
    const band = Math.round(w.state.dog.body.center.y / 60);
    if (!bands.has(band)) {
      bands.add(band);
      picked.push(w);
    }
  }
  for (const w of sorted) if (!picked.includes(w)) picked.push(w);
  return picked.slice(0, count);
}

function tightest(windows: TapWindow[]): number | undefined {
  return windows.length > 0 ? Math.min(...windows.map((w) => w.ms)) : undefined;
}

function pieceReport(piece: PieceSpan, layout: CourseLayout, indexes: number[], treats: Set<number>, exits: Walker[], windowsOf: (taps: number[]) => TapWindow[]): PieceReport {
  const report: PieceReport = { id: piece.id, pattern: piece.pattern, x0: Math.round(piece.x0), x1: Math.round(piece.x1), treats: indexes.length, reachable: indexes.filter((i) => treats.has(i)).length, difficulty: 'easy' };
  const route = (layout.upperRoutes ?? []).find((r) => r.x0 >= piece.x0 && r.x0 < piece.x1);
  if (!route) return report;
  const taken = (w: Walker) => w.state.gingerbread - w.base;
  const best = (list: Walker[]) => list.sort((a, b) => taken(b) - taken(a))[0];
  // Up on the route for a good part of the piece, or never standing up high at all.
  const upper = best(exits.filter((w) => w.frames > 0 && w.high / w.frames >= 0.15));
  const lower = best(exits.filter((w) => w.high === 0));
  const figures = (w: Walker): RouteFigures => {
    const ms = tightest(windowsOf(tapsOf(w.taps)));
    return { treats: taken(w), tightestMs: ms, difficulty: difficultyOf(ms) };
  };
  if (lower) report.lower = figures(lower);
  if (upper) report.upper = figures(upper);
  return report;
}

/** Replay `taps` from a fresh copy of `start` for `frames` frames, or until harm. */
function replay(start: GameState, from: number, taps: Set<number>, frames: number, onFrame?: (s: GameState, frame: number) => boolean | void) {
  const state = cloneState(start);
  for (let f = from; f < from + frames; f++) {
    update(state, { jump: taps.has(f) }, DT);
    if (failed(state)) return { state, ok: false };
    if (onFrame?.(state, f) || state.phase !== 'playing') break;
  }
  return { state, ok: true };
}

/** Where the dog first comes down after `from` (the top of what it lands on), or null. */
function landing(start: GameState, from: number, taps: Set<number>, after: number, frames: number): number | null {
  let wasAir = false;
  let top: number | null = null;
  const run = replay(start, from, taps, frames, (s, f) => {
    const b = s.dog.body;
    if (f < after) return;
    if (!b.grounded) wasAir = true;
    else if (wasAir) {
      top = Math.round(b.center.y - b.half.y);
      return true;
    }
  });
  return run.ok ? top : null;
}

/**
 * For each tap on the line (in `piece`, if given), how far it can move
 * earlier or later, the other taps staying put, with the dog still coming
 * down on the same thing (the same ledge, branch or the snow) and coming to
 * no harm over the next second and a half.
 */
function tapWindows(start: Walker, taps: number[], reach: number, piece?: PieceSpan): TapWindow[] {
  const windows: TapWindow[] = [];
  const all = new Set(taps);
  const snapshots = new Map<number, GameState>();
  const info = new Map<number, { x: number; grounded: boolean }>();
  const state = cloneState(start.state);
  const last = (taps.at(-1) ?? 0) + 1;
  const wanted = new Set(taps.map((t) => Math.max(0, t - reach)));
  for (let f = 0; f <= last; f++) {
    if (wanted.has(f)) snapshots.set(f, cloneState(state));
    if (all.has(f)) info.set(f, { x: Math.round(state.dog.body.center.x), grounded: state.dog.body.grounded });
    update(state, { jump: all.has(f) }, DT);
  }
  const horizon = 90;
  for (const t of taps) {
    const at = info.get(t)!;
    if (piece && (at.x < piece.x0 || at.x >= piece.x1)) continue;
    const from = Math.max(0, t - reach);
    const snap = snapshots.get(from)!;
    // Taps that come before the next landing belong to the same jump and stay put.
    const goal = landing(snap, from, all, t, t - from + horizon);
    if (goal === null) continue;
    const works = (shift: number) => {
      const moved = new Set([...all].filter((x) => x !== t));
      moved.add(t + shift);
      if (!replay(snap, from, moved, t - from + horizon).ok) return false;
      const top = landing(snap, from, moved, Math.min(t, t + shift), t - from + horizon);
      // Close enough is the same place: a slope is lower or higher a little along.
      return top !== null && Math.abs(top - goal) < SAME_PLACE;
    };
    let early = 0;
    while (early < reach && works(-(early + 1))) early++;
    let late = 0;
    while (late < reach && works(late + 1)) late++;
    windows.push({ x: at.x, kind: at.grounded ? 'ground' : 'air', ms: Math.round(((early + late + 1) * 1000) / 60) });
  }
  return windows;
}

/** The report as text for the command line. */
export function reportText(r: LevelReport): string {
  const lines = [
    `${r.course} (${r.mode}, ${r.seconds} s)`,
    `  Ground route without power-ups: ${r.finishableWithoutPowerUps ? 'finishes' : 'DOES NOT FINISH'}`,
    `  Treats: ${r.treats.reachable} of ${r.treats.total} reachable`,
    ...r.treats.unreachable.map((c) => `    unreachable treat at (${c.x}, ${c.y})`),
    `  Power-ups: ${r.powerUps.map((p) => `${p.kind}${p.reachable ? '' : ' (UNREACHABLE)'}`).join(', ') || 'none'}`,
    `  Best line: ${r.best.treats} treats, ${r.best.tricks} trick points, ${r.best.points} points with every heart`,
    '  Pieces:',
    ...r.pieces.map((p) => {
      const ms = (v?: number) => (v === undefined ? 'no tap' : `${v} ms`);
      const route = (name: string, f?: RouteFigures) => (f ? `  ${name}: ${f.treats} treats, ${f.difficulty} (${ms(f.tightestMs)})` : '');
      return `    ${p.id.padEnd(20)} ${p.pattern.padEnd(10)} treats ${`${p.reachable}/${p.treats}`.padEnd(6)} ${p.difficulty.padEnd(6)} ${ms(p.tightestMs).padEnd(7)}${route('upper', p.upper)}${route('lower', p.lower)}`;
    }),
    `  Taps on the best line: ${r.windows.length}, tightest ${Math.min(...r.windows.map((w) => w.ms), Infinity)} ms`,
    ...r.flags.map((f) => `  ! ${f}`),
    ...r.lint.map((w) => `  lint: ${lintText(w)}`),
  ];
  return lines.join('\n');
}
