/**
 * A bot that plays a course on the real game rules without losing a heart,
 * used by the cookie check and to record the golden replays.
 */
import { type CourseLayout, tunnelRoof } from '../shared/course.ts';
import { type GameState, newGame, update } from '../shared/game.ts';
import type { Level } from '../shared/levels/registry.ts';

export const DT = 1 / 60;

export function clone(state: GameState): GameState {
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
export function failed(state: GameState): boolean {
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
export function play(start: GameState, taps: readonly number[], frames: number, until?: (s: GameState) => boolean) {
  const state = clone(start);
  for (let f = 0; f < frames; f++) {
    update(state, { jump: taps.includes(f) }, DT);
    if (failed(state)) return { safe: f, state, ok: false };
    if (state.phase === 'finished' || until?.(state)) return { safe: frames, state, ok: true };
  }
  return { safe: frames, state, ok: true };
}

export const SINGLES = Array.from({ length: 36 }, (_, i) => [i * 2]);
export const DOUBLES = SINGLES.flatMap(([j]) => Array.from({ length: 12 }, (_, k) => [j!, j! + 8 + k * 3]));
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

/**
 * Runs a course with the survival bot from the start to the finish, tapping
 * only when the dog would otherwise come to harm. `onFrame` sees the state
 * before each frame. Returns the frames it tapped on, the end state and
 * anything that went wrong.
 */
export function survivalRun(level: Level, onFrame?: (state: GameState, frame: number) => void) {
  const layout = level.build();
  const state = newGame(layout, level.speed, Boolean(level.rules?.tricks));
  const taps: number[] = [];
  const problems: string[] = [];
  let plan: number[] = [];
  let frame = 0;
  while (state.phase === 'playing' && frame < 60 * 400) {
    onFrame?.(state, frame);
    if (plan.length === 0 && state.dog.body.grounded && !play(state, [], 80).ok) {
      const found = survivalPlan(state);
      if (found) plan = [...found];
      else problems.push(`bot could not get past x=${Math.round(state.dog.body.center.x)}`);
    }
    const tap = plan[0] === 0;
    if (tap) {
      plan.shift();
      taps.push(frame);
    }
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
  return { layout, state, taps, problems };
}
