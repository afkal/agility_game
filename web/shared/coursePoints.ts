// Points on the new game's courses, such as Winter Wonderland: treats, trick
// points and hearts left. A course shows each player's best as its record;
// the treats also add up as the player's biscuits. Calendar doors keep their
// own scoring in score.ts.

import { POINTS_PER_COOKIE, POINTS_PER_HEART } from './score.ts';

export interface CourseRun {
  treats: number;
  tricks: number;
  hearts: number;
}

/** The points of a finished run on a course of the new game. */
export function coursePoints(run: CourseRun): number {
  return run.treats * POINTS_PER_COOKIE + run.tricks + run.hearts * POINTS_PER_HEART;
}
