// Flips: a special effect for really long jumps. When the dog reaches the top
// of a double jump with a long way to fall, say off a high spruce branch down
// to the snow, it turns head over heels on the way down by itself. The game
// knows the whole course, so at the top of the jump it works out how long the
// fall will take, and flips only when the turn has time to come round before
// landing. Ordinary jumps never flip. Each flip earns trick points, and flips
// chained before the dog touches the snowy ground again earn more. Only
// courses whose rules switch tricks on have them; calendar doors never do.
//
// The flip is drawing only: the dog flies exactly the same path either way,
// and its hitbox does not turn, so a flip through a ring is fine.

import { GRAVITY, GROUND_TOP } from './constants.ts';
import { type CourseLayout, surfaceAt } from './course.ts';
import type { Dog } from './player.ts';

/** Seconds one flip takes to draw. */
export const FLIP_TIME = 0.5;
/**
 * Seconds of fall from the top of a double jump that earn a flip. A double
 * jump from the snow falls for under 0.6 s; one off a treetop branch, 0.8 s or more.
 */
export const FLIP_MIN_FALL = 0.75;
/** The longest fall worked out, in seconds. */
const LONGEST_FALL = 2;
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
  /** The air jumps this time in the air whose top has been judged for a flip: 0, 2 (the double jump) or 3 (a triple jump). */
  judged: number;
}

export function newTricks(): Tricks {
  return { points: 0, chain: 0, flipTime: null, judged: 0 };
}

/**
 * Follow the dog's tricks for one step, after it has moved. At the top of a
 * double jump, the dog flips if the fall ahead is long enough for a whole
 * turn. Returns whether it flipped this step.
 */
export function updateTricks(tricks: Tricks, dog: Dog, layout: CourseLayout, dt: number): boolean {
  let flip = false;
  if (tricks.flipTime !== null) {
    tricks.flipTime += dt;
    if (dog.body.grounded || tricks.flipTime >= FLIP_TIME) tricks.flipTime = null;
  }
  // The top of the double jump is judged, and the top of a triple jump again.
  const jumps = dog.tripleJumped ? 3 : 2;
  const atTop = !dog.body.grounded && dog.airJumped && dog.body.velocity.y <= 0 && !dog.knockedOff && !dog.crawling;
  if (atTop && tricks.judged < jumps && tricks.flipTime === null) {
    tricks.judged = jumps;
    flip = fallTime(dog, layout) >= FLIP_MIN_FALL;
  }
  if (flip) {
    tricks.chain += 1;
    tricks.points += FLIP_POINTS * tricks.chain;
    tricks.flipTime = 0;
  }
  if (dog.body.grounded) {
    tricks.judged = 0;
    if (onSnowyGround(dog, layout)) tricks.chain = 0;
  }
  return flip;
}

/**
 * Seconds until the dog lands, if it flies on as it is now: forward at its
 * running speed and falling under gravity, until its feet meet the ground, a
 * branch, a table or anything else to stand on below them.
 */
export function fallTime(dog: Dog, layout: CourseLayout): number {
  const { center, half, velocity } = dog.body;
  const feet = center.y - half.y;
  const STEP = 1 / 60;
  for (let t = STEP; t < LONGEST_FALL; t += STEP) {
    const x = center.x + velocity.x * t;
    const y = feet + velocity.y * t - (GRAVITY * t * t) / 2;
    if (y <= floorBelow(layout, x, feet)) return t;
  }
  return LONGEST_FALL;
}

/** The highest thing to stand on under x that is not above `feet`; the snow's level over a gap. */
function floorBelow(layout: CourseLayout, x: number, feet: number): number {
  let floor = GROUND_TOP;
  const consider = (top: number) => {
    if (top <= feet + 1) floor = Math.max(floor, top);
  };
  for (const b of layout.branches) if (x >= b.x0 && x <= b.x1) consider(b.top);
  for (const t of layout.tables) if (x >= t.x0 && x <= t.x1) consider(t.top);
  // Ramps, piles and the like.
  const surface = surfaceAt(layout, x);
  if (surface !== null) consider(surface);
  return floor;
}

/** Whether the dog stands on the snowy ground itself, not on something raised. */
function onSnowyGround(dog: Dog, layout: CourseLayout): boolean {
  const { center, half } = dog.body;
  const feet = center.y - half.y;
  return Math.abs(feet - GROUND_TOP) < 1 && layout.ground.some(([from, to]) => center.x >= from && center.x <= to);
}
