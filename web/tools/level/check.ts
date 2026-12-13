/**
 * The checking bot's report on a course of the new game: whether the ground
 * route finishes with no power-ups, which treats and power-ups can be
 * reached, each piece's best haul on its upper and lower routes, how wide
 * the timing window is for each tap on the best line, how often a skilled
 * player and a child would get along each upper route, and the most points
 * the course gives.
 *
 * The course is searched one piece at a time (see search.ts): the states
 * that come out of one piece go into the next. `quick` takes seconds and
 * runs in the editor and the tests; `full` searches finer and takes minutes,
 * for before a release.
 */
import type { CourseDef, PieceSpan } from '../../shared/courseData.ts';
import { buildCourseWithPieces } from '../../shared/courseData.ts';
import { type Branch, type CourseLayout, lowerRoute } from '../../shared/course.ts';
import { coursePoints } from '../../shared/coursePoints.ts';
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

export interface RouteFigures {
  /** Treats taken in the piece on its best run. */
  treats: number;
  /** Share of runs with a skilled player's timing (σ 35 ms) that get along the route, from 0 to 1. */
  skilled?: number;
  /** The same with a child's timing (σ 70 ms). */
  child?: number;
}

export interface PieceReport {
  id: string;
  pattern: string;
  x0: number;
  x1: number;
  treats: number;
  reachable: number;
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
}

/** Taps whose window is narrower than this are flagged as very hard. */
const NARROW_MS = 50;
const TRIALS = { quick: 40, full: 500 };
const WINDOW_REACH = { quick: 6, full: 10 };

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
    pieceReports.push(pieceReport(piece, layout, inPiece.map(({ i }) => i), treats, result.exits, mode));
    entries = pickExits(result.exits, settings.exits);
    if (entries.length === 0) break;
  }

  const finished = entries.filter((w) => w.state.phase === 'finished');
  const bestRun = finished.sort((a, b) => haul(b.state) - haul(a.state))[0];
  const windows = bestRun ? tapWindows(start(layout), tapsOf(bestRun.taps), WINDOW_REACH[mode]) : [];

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

function pieceReport(piece: PieceSpan, layout: CourseLayout, indexes: number[], treats: Set<number>, exits: Walker[], mode: CheckMode): PieceReport {
  const report: PieceReport = { id: piece.id, pattern: piece.pattern, x0: Math.round(piece.x0), x1: Math.round(piece.x1), treats: indexes.length, reachable: indexes.filter((i) => treats.has(i)).length };
  const route = (layout.upperRoutes ?? []).find((r) => r.x0 >= piece.x0 && r.x0 < piece.x1);
  if (!route) return report;
  const taken = (w: Walker) => w.state.gingerbread - w.base;
  const best = (list: Walker[]) => list.sort((a, b) => taken(b) - taken(a))[0];
  // Up on the route for a good part of the piece, or never standing up high at all.
  const upper = best(exits.filter((w) => w.frames > 0 && w.high / w.frames >= 0.15));
  const lower = best(exits.filter((w) => w.high === 0));
  if (lower) report.lower = { treats: taken(lower) };
  if (upper) report.upper = { treats: taken(upper), ...routeSuccess(upper, piece, route.branches.at(-1)!, layout, TRIALS[mode]) };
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

/**
 * For each tap on the line, how far it can move earlier or later, the
 * other taps staying put, with the dog still safe and losing at most one
 * treat over the next second and a half.
 */
function tapWindows(start: Walker, taps: number[], reach: number): TapWindow[] {
  const windows: TapWindow[] = [];
  const all = new Set(taps);
  // Snapshots a little before every tap, from one replay of the line.
  const wanted = new Set(taps.map((t) => Math.max(0, t - reach)));
  const snapshots = new Map<number, GameState>();
  const info = new Map<number, { x: number; grounded: boolean }>();
  const state = cloneState(start.state);
  const last = (taps.at(-1) ?? 0) + 1;
  for (let f = 0; f <= last; f++) {
    if (wanted.has(f)) snapshots.set(f, cloneState(state));
    if (all.has(f)) info.set(f, { x: Math.round(state.dog.body.center.x), grounded: state.dog.body.grounded });
    update(state, { jump: all.has(f) }, DT);
  }
  const horizon = 90;
  for (const t of taps) {
    const from = Math.max(0, t - reach);
    const snap = snapshots.get(from)!;
    const goal = replay(snap, from, all, t - from + horizon);
    if (!goal.ok) continue;
    const target = haul(goal.state) - 10;
    const works = (shift: number) => {
      const moved = new Set([...all].filter((x) => x !== t));
      moved.add(t + shift);
      const run = replay(snap, from, moved, t - from + horizon);
      return run.ok && haul(run.state) >= target;
    };
    let early = 0;
    while (early < reach && works(-(early + 1))) early++;
    let late = 0;
    while (late < reach && works(late + 1)) late++;
    const at = info.get(t)!;
    windows.push({ x: at.x, kind: at.grounded ? 'ground' : 'air', ms: Math.round(((early + late + 1) * 1000) / 60) });
  }
  return windows;
}

/** A seeded random source, so a report is the same on every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A normally spread random number (Box–Muller). */
function gauss(random: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

/**
 * How often a player gets along an upper route: the best upper line's taps
 * in this piece are each moved by a random timing error, and a run counts
 * if the dog lands on the route's last branch and stays safe to the piece's end.
 */
function routeSuccess(line: Walker, piece: PieceSpan, lastBranch: Branch, layout: CourseLayout, trials: number): { skilled: number; child: number } {
  const taps = tapsOf(line.taps);
  // The state where the piece began on this line, from a replay from the start.
  const fresh = newGame(layout, line.state.speed, line.state.tricks !== null);
  let entry: GameState | null = null;
  let entryFrame = 0;
  replay(fresh, 0, new Set(taps), 60 * 600, (s, f) => {
    if (s.dog.body.center.x >= piece.x0) {
      entry = cloneState(s);
      entryFrame = f + 1;
      return true;
    }
  });
  if (!entry) return { skilled: 0, child: 0 };
  const inPiece = taps.filter((t) => t >= entryFrame);
  const before = taps.filter((t) => t < entryFrame);
  const random = seeded(Math.round(piece.x0));
  const share = (sigmaMs: number) => {
    let good = 0;
    for (let n = 0; n < trials; n++) {
      const moved = new Set([...before, ...inPiece.map((t) => t + Math.round((gauss(random) * sigmaMs * 60) / 1000))]);
      let landed = false;
      const run = replay(entry!, entryFrame, moved, 60 * 120, (s) => {
        const b = s.dog.body;
        if (b.grounded && Math.abs(b.center.y - b.half.y - lastBranch.top) < 2 && b.center.x >= lastBranch.x0 && b.center.x <= lastBranch.x1) landed = true;
        return b.center.x >= piece.x1;
      });
      if (run.ok && landed) good++;
    }
    return Math.round((good / trials) * 100) / 100;
  };
  return { skilled: share(35), child: share(70) };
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
      const route = (name: string, f?: RouteFigures) =>
        f ? ` ${name} ${f.treats}${f.skilled === undefined ? '' : ` (skilled ${Math.round(f.skilled * 100)} %, child ${Math.round((f.child ?? 0) * 100)} %)`}` : '';
      return `    ${p.id.padEnd(20)} ${p.pattern.padEnd(10)} treats ${p.reachable}/${p.treats}${route('upper', p.upper)}${route('lower', p.lower)}`;
    }),
    `  Taps on the best line: ${r.windows.length}, tightest ${Math.min(...r.windows.map((w) => w.ms), Infinity)} ms`,
    ...r.flags.map((f) => `  ! ${f}`),
  ];
  return lines.join('\n');
}
