// Points and stars on test courses such as the Winter Course: treats, trick
// points and hearts left make the points, and three stars mark how well the
// run went. Calendar doors keep their own scoring in score.ts.

import { POINTS_PER_COOKIE, POINTS_PER_HEART } from './score.ts';
import { STARTING_HEARTS } from './constants.ts';

/** What a course asks for its second and third star. */
export interface StarRules {
  /** Share of the course's treats for the second star, from 0 to 1. */
  treatShare: number;
  /** Trick points that earn the third star even with a heart lost. */
  trickPoints: number;
}

export interface StarRun {
  treats: number;
  treatTotal: number;
  tricks: number;
  hearts: number;
}

export interface Stars {
  points: number;
  /** Each star in order: reaching the finish, enough treats, and a clean or trick-filled run. */
  earned: [boolean, boolean, boolean];
}

/** Points and stars of a finished run. */
export function starsFor(run: StarRun, rules: StarRules): Stars {
  const points = run.treats * POINTS_PER_COOKIE + run.tricks + run.hearts * POINTS_PER_HEART;
  const enoughTreats = run.treatTotal > 0 && run.treats >= Math.ceil(run.treatTotal * rules.treatShare);
  const clean = run.hearts === STARTING_HEARTS || run.tricks >= rules.trickPoints;
  return { points, earned: [true, enoughTreats, clean] };
}
