// Jump arcs for the course editor: from a chosen point, where the dog's feet
// go with a single, a double and a triple jump, worked out with the game's
// own rules on the real course (so branches and roofs catch the dog).

import type { CourseLayout } from '../../shared/course.ts';
import { startEffect } from '../../shared/effects.ts';
import { type GameState, newGame, update } from '../../shared/game.ts';
import { scrollWithHomeAt } from '../../shared/player.ts';
import { cloneState } from '../../tools/level/search.ts';

export type ArcKind = 'single' | 'double' | 'triple';

export interface Arc {
  kind: ArcKind;
  /** The feet's path, in world coordinates (y up). */
  points: { x: number; y: number }[];
}

export interface ArcOptions {
  turbo: boolean;
  triple: boolean;
}

const DT = 1 / 60;
/** Frames after the first tap at which the second one comes. */
const SECOND_TAPS = [6, 10, 14, 18, 22, 26, 30, 34, 38, 44];
/** Frames after the second tap at which the third one comes. */
const THIRD_TAPS = [8, 16, 24];

const feet = (s: GameState) => ({ x: s.dog.body.center.x, y: s.dog.body.center.y - s.dog.body.half.y });

/** The arcs from where the dog would stand at (x, y): it drops onto whatever is below first. */
export function jumpArcs(layout: CourseLayout, speed: number, at: { x: number; y: number }, options: ArcOptions): Arc[] {
  const state = newGame(layout, speed, false);
  const body = state.dog.body;
  body.center.x = at.x;
  body.center.y = at.y + body.half.y + 1;
  body.velocity.y = 0;
  body.grounded = false;
  state.scroll = scrollWithHomeAt(at.x);
  // Hazards do no harm while working out arcs.
  state.grace = 1e9;
  if (options.turbo) state.effects = startEffect(state.effects, 'turbo');
  if (options.triple) state.effects = startEffect(state.effects, 'tripleJump');
  // Let the dog come down onto the snow or whatever is under the point.
  for (let f = 0; f < 120 && !state.dog.body.grounded; f++) update(state, { jump: false }, DT);
  if (!state.dog.body.grounded) return [];

  const plans: { kind: ArcKind; taps: number[] }[] = [{ kind: 'single', taps: [0] }];
  for (const second of SECOND_TAPS) plans.push({ kind: 'double', taps: [0, second] });
  if (options.triple) for (const second of [10, 20, 30]) for (const third of THIRD_TAPS) plans.push({ kind: 'triple', taps: [0, second, second + third] });

  return plans.map(({ kind, taps }) => {
    const s = cloneState(state);
    const points = [feet(s)];
    let airborne = false;
    for (let f = 0; f < 240; f++) {
      const x = s.dog.body.center.x;
      update(s, { jump: taps.includes(f) }, DT);
      // A hazard sends the dog back to a flag: the arc ends where it was hurt.
      if (s.dog.body.center.x < x - 20 || s.phase !== 'playing') break;
      if (f % 2 === 0) points.push(feet(s));
      if (!s.dog.body.grounded) airborne = true;
      else if (airborne) {
        points.push(feet(s));
        break;
      }
    }
    return { kind, points };
  });
}
