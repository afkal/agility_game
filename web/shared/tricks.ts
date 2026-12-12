// Flips: a second jump taken near the top of the first one turns the dog
// head over heels. Each flip earns trick points, and flips chained before
// the dog touches the snowy ground again earn more: landing on branches,
// boxes or ramps keeps the chain going. Only courses whose rules switch
// tricks on have them; calendar doors never do.
//
// The flip is drawing only: the dog's hitbox does not turn, so a flip
// through a ring is fine.

import { GROUND_TOP } from './constants.ts';
import type { CourseLayout } from './course.ts';
import type { Dog } from './player.ts';

/** A second jump flips when the dog's vertical speed is below this, near the top of the first jump. */
export const FLIP_WINDOW = 220;
/** Seconds one flip takes to draw. */
export const FLIP_TIME = 0.5;
/** Points for a flip, times its place in the chain: 100, 200, 300… */
export const FLIP_POINTS = 100;
/** The flip in a chain after which the dog is dizzy. */
export const DIZZY_CHAIN = 3;

export interface Tricks {
  /** Trick points so far in the run. */
  points: number;
  /** Flips since the dog last stood on the snowy ground. */
  chain: number;
  /** Seconds into the flip being drawn, or null when the dog is not flipping. */
  flipTime: number | null;
}

export function newTricks(): Tricks {
  return { points: 0, chain: 0, flipTime: null };
}

/** Whether a second jump at this vertical speed is near enough the top of the first to flip. */
export function flips(verticalSpeed: number): boolean {
  return Math.abs(verticalSpeed) < FLIP_WINDOW;
}

/**
 * Follow the dog's tricks for one step. `airJumpedBefore` and `speedBefore`
 * are the dog's state before it moved this step: a second jump this step
 * at the right moment is a flip. Returns whether the dog flipped.
 */
export function updateTricks(tricks: Tricks, dog: Dog, layout: CourseLayout, airJumpedBefore: boolean, speedBefore: number, dt: number): boolean {
  const flipped = !airJumpedBefore && dog.airJumped && !dog.body.grounded && flips(speedBefore);
  if (flipped) {
    tricks.chain += 1;
    tricks.points += FLIP_POINTS * tricks.chain;
    tricks.flipTime = 0;
  } else if (tricks.flipTime !== null) {
    tricks.flipTime += dt;
    if (dog.body.grounded || tricks.flipTime >= FLIP_TIME) tricks.flipTime = null;
  }
  if (dog.body.grounded && onSnowyGround(dog, layout)) tricks.chain = 0;
  return flipped;
}

/** Whether the dog stands on the snowy ground itself, not on something raised. */
function onSnowyGround(dog: Dog, layout: CourseLayout): boolean {
  const { center, half } = dog.body;
  const feet = center.y - half.y;
  return Math.abs(feet - GROUND_TOP) < 1 && layout.ground.some(([from, to]) => center.x >= from && center.x <= to);
}
