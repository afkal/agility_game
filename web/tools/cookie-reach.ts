/**
 * Plays each door with a bot on the real game rules and checks that every
 * cookie can be collected.
 *
 * A survival bot first runs the course without losing a heart or falling off
 * a dog walk, keeping snapshots along the way. Then, for every cookie the bot
 * did not happen to take, it searches tap plans (one or two jumps, from
 * snapshots a little before the cookie) until one collects it without losing
 * a heart first. Cookies no plan reaches are reported.
 *
 * Running along a tunnel's roof is a fair way only past a tunnel with no
 * cookies inside: the player cannot take both the roof and the tunnel, so
 * there the bot stays off the roof.
 *
 * Usage: npm run check:cookies [-- day ...]. It takes a few minutes for all doors.
 */
import { type CourseLayout, tunnelRoof } from '../shared/course.ts';
import { type GameState, newGame, update } from '../shared/game.ts';
import { LEVELS } from '../shared/levels/registry.ts';

const DT = 1 / 60;

function clone(state: GameState): GameState {
  const { layout, ...rest } = state;
  return { ...structuredClone(rest), layout } as GameState;
}

/** Roofs of the tunnels with cookies inside, which the bot may not run along. */
const closedRoofs = new WeakMap<CourseLayout, ReturnType<typeof tunnelRoof>[]>();

function roofsOff(layout: CourseLayout) {
  let roofs = closedRoofs.get(layout);
  if (!roofs) {
    roofs = layout.tunnels
      .map(tunnelRoof)
      .filter((roof) => layout.cookies.some((c) => c.x >= roof.min.x && c.x <= roof.max.x && c.y < roof.min.y));
    closedRoofs.set(layout, roofs);
  }
  return roofs;
}

/** Whether something went wrong for the bot in the latest update. */
function failed(state: GameState): boolean {
  if (state.events.includes('heartLost') || state.events.includes('knockedOff') || state.phase === 'over') return true;
  const { body } = state.dog;
  const feet = body.center.y - body.half.y;
  return (
    body.grounded &&
    roofsOff(state.layout).some((r) => body.center.x >= r.min.x && body.center.x <= r.max.x && Math.abs(feet - r.max.y) < 2)
  );
}

/**
 * Plays `frames` frames from a copy of `start`, tapping on the frames in
 * `taps`. Returns how many frames passed safely, and the state at the end.
 */
function play(start: GameState, taps: readonly number[], frames: number, until?: (s: GameState) => boolean) {
  const state = clone(start);
  for (let f = 0; f < frames; f++) {
    update(state, { jump: taps.includes(f) }, DT);
    if (failed(state)) return { safe: f, state, ok: false };
    if (state.phase === 'finished' || until?.(state)) return { safe: frames, state, ok: true };
  }
  return { safe: frames, state, ok: true };
}

const SINGLES = Array.from({ length: 36 }, (_, i) => [i * 2]);
const DOUBLES = SINGLES.flatMap(([j]) => Array.from({ length: 12 }, (_, k) => [j!, j! + 8 + k * 3]));
/** Two jumps one after the other, the second after landing from the first. */
const SEPARATE = SINGLES.filter((_, n) => n % 2 === 0).flatMap(([j]) => Array.from({ length: 12 }, (_, k) => [j!, j! + 50 + k * 4]));

/** A tap plan that keeps the dog safe for the next while, from the middle of the window that works. */
function survivalPlan(state: GameState): number[] | null {
  // Long enough to land from the last jump and run on a little.
  const horizon = 80;
  for (const family of [SINGLES, DOUBLES, SEPARATE]) {
    // Each plan is followed well past its last tap, so a late jump cannot look safe just because the dog is still in the air.
    const good = family.filter((taps) => play(state, taps, taps.at(-1)! + horizon).ok);
    if (good.length > 0) return good[Math.floor(good.length / 2)]!;
  }
  return null;
}

const QUICK = [[], ...SINGLES, ...DOUBLES];
const STEPS = [...SINGLES.filter((_, n) => n % 2 === 0), ...DOUBLES.filter((_, n) => n % 3 === 0)];

/**
 * Whether cookie `i` at `x` can be collected from one of `starts`. A plan of
 * one or two jumps is tried first; failing that, the search climbs: it keeps
 * the places where the dog lands safely after a jump (a step of a gift
 * mountain, a branch) and jumps on from there, a few landings deep.
 */
function canReach(starts: GameState[], i: number, x: number): boolean {
  const passed = (s: GameState) => s.cookies[i]!.taken || s.dog.body.center.x > x + 150;
  if (starts.some((st) => QUICK.some((taps) => play(st, taps, 200, passed).state.cookies[i]!.taken))) return true;
  let frontier = starts;
  for (let depth = 0; depth < 4 && frontier.length > 0; depth++) {
    const landed = new Map<string, GameState>();
    for (const st of frontier) {
      for (const taps of STEPS) {
        const last = taps.at(-1)!;
        // Play on until the dog has stood on something for a moment after its last jump.
        let frame = 0;
        let standing = 0;
        const result = play(st, taps, 240, (s) => {
          frame++;
          if (passed(s)) return true;
          standing = frame > last + 1 && s.dog.body.grounded ? standing + 1 : 0;
          return standing > 6;
        });
        const end = result.state;
        if (end.cookies[i]!.taken) return true;
        if (!result.ok || end.dog.body.center.x > x || !end.dog.body.grounded) continue;
        const key = `${Math.round(end.dog.body.center.x / 20)},${Math.round(end.dog.body.center.y / 10)}`;
        if (!landed.has(key)) landed.set(key, end);
      }
    }
    // Keep the highest landings, which are the ones a climb needs.
    frontier = [...landed.values()].sort((a, b) => b.dog.body.center.y - a.dog.body.center.y).slice(0, 24);
  }
  return false;
}

interface Snapshot {
  x: number;
  state: GameState;
}

function runDoor(day: number) {
  const level = LEVELS.find((l) => l.day === day)!;
  const layout = level.build();
  let state = newGame(layout, level.speed);
  const snapshots: Snapshot[] = [];
  const problems: string[] = [];
  let plan: number[] = [];
  let frame = 0;
  while (state.phase === 'playing' && frame < 60 * 400) {
    if (frame % 6 === 0) snapshots.push({ x: state.dog.body.center.x, state: clone(state) });
    if (plan.length === 0 && state.dog.body.grounded && !play(state, [], 80).ok) {
      const found = survivalPlan(state);
      if (found) plan = [...found];
      else problems.push(`bot could not get past x=${Math.round(state.dog.body.center.x)}`);
    }
    const tap = plan[0] === 0;
    if (tap) plan.shift();
    plan = plan.map((f) => f - 1);
    update(state, { jump: tap }, DT);
    if (failed(state)) {
      problems.push(`bot lost a heart or fell off at x=${Math.round(state.dog.body.center.x)}`);
      // Carry on from a fresh copy past the trouble so the rest is still checked.
      if ((state.phase as string) === 'over') break;
      plan = [];
    }
    frame++;
  }
  const taken = state.cookies.map((c) => c.taken);
  const missing: string[] = [];
  layout.cookies.forEach((c, i) => {
    if (taken[i]) return;
    const from = snapshots
      .filter((s) => s.x > c.x - 1100 && s.x < c.x - 60)
      .reverse()
      .filter((_, n) => n % 3 === 0)
      .map((s) => s.state);
    const reached = canReach(from, i, c.x);
    if (!reached) missing.push(`(${Math.round(c.x)}, ${Math.round(c.y)})`);
  });
  return { day, cookies: layout.cookies.length, botTook: taken.filter(Boolean).length, missing, problems, finished: state.phase === 'finished' };
}

const days = process.argv.slice(2).map(Number);
for (const day of days.length > 0 ? days : LEVELS.map((l) => l.day)) {
  const started = Date.now();
  const r = runDoor(day);
  console.log(
    `door ${r.day}: ${r.cookies} cookies, bot took ${r.botTook}, unreachable ${r.missing.length}${r.finished ? '' : ' (bot did not finish)'} [${((Date.now() - started) / 1000).toFixed(0)} s]`,
  );
  for (const m of r.missing) console.log(`  unreachable cookie at ${m}`);
  for (const p of r.problems.slice(0, 5)) console.log(`  ${p}`);
}
