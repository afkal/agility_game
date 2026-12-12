// Flips: a third tap in the air, after the double jump, turns the dog head
// over heels. The double jump stays as it always was. A flip catches the
// dog's fall and lets it hang while it turns, so it feels like air time and
// not a dive; it comes once per time in the air, and only with room below to
// come round. Each flip earns trick points, and flips chained before
// the dog touches the snowy ground again earn more: landing on branches,
// boxes or ramps keeps the chain going. Only courses whose rules switch
// tricks on have them; calendar doors never do.
//
// The flip is drawing only: the dog's hitbox does not turn, so a flip
// through a ring is fine.

import { GROUND_TOP } from './constants.ts';
import type { CourseLayout } from './course.ts';
import type { Dog } from './player.ts';

/** How high above what is below it the dog must be for a flip: room to come round before landing. */
export const FLIP_ROOM = 70;
/** Share of gravity while the dog turns: it hangs in the air for the flip. */
export const FLIP_GRAVITY = 0.35;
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
  /** Whether the dog has flipped since it last stood on something: one flip per time in the air. */
  flipped: boolean;
}

export function newTricks(): Tricks {
  return { points: 0, chain: 0, flipTime: null, flipped: false };
}

/**
 * Whether a tap now is a flip: the dog is in the air after its double jump,
 * has not flipped yet this time in the air, and is high enough above what is
 * below it. Otherwise the tap is an ordinary one, kept for the next landing.
 */
export function canFlip(tricks: Tricks, dog: Dog, layout: CourseLayout): boolean {
  if (dog.body.grounded || !dog.airJumped || tricks.flipped || dog.knockedOff || dog.crawling) return false;
  const { center, half } = dog.body;
  const feet = center.y - half.y;
  return feet - floorBelow(layout, center.x, feet) >= FLIP_ROOM;
}

/**
 * Follow the dog's tricks for one step, after it has moved. `flip` says the
 * player's tap this step was a flip. Returns whether the dog flipped.
 */
export function updateTricks(tricks: Tricks, dog: Dog, layout: CourseLayout, flip: boolean, dt: number): boolean {
  if (flip) {
    tricks.chain += 1;
    tricks.points += FLIP_POINTS * tricks.chain;
    tricks.flipTime = 0;
    tricks.flipped = true;
    // The flip catches the fall: the dog stops dropping and turns in the air.
    dog.body.velocity.y = Math.max(dog.body.velocity.y, 0);
  } else if (tricks.flipTime !== null) {
    tricks.flipTime += dt;
    if (dog.body.grounded || tricks.flipTime >= FLIP_TIME) tricks.flipTime = null;
  }
  dog.gravityScale = tricks.flipTime === null ? 1 : FLIP_GRAVITY;
  if (dog.body.grounded) {
    tricks.flipped = false;
    if (onSnowyGround(dog, layout)) tricks.chain = 0;
  }
  return flip;
}

/** The highest ground, branch or table top under x that is not above `feet`; far below over a gap. */
function floorBelow(layout: CourseLayout, x: number, feet: number): number {
  let floor = -Infinity;
  const consider = (top: number) => {
    if (top <= feet + 1) floor = Math.max(floor, top);
  };
  if (layout.ground.some(([from, to]) => x >= from && x <= to)) consider(GROUND_TOP);
  for (const b of layout.branches) if (x >= b.x0 && x <= b.x1) consider(b.top);
  for (const t of layout.tables) if (x >= t.x0 && x <= t.x1) consider(t.top);
  return floor;
}

/** Whether the dog stands on the snowy ground itself, not on something raised. */
function onSnowyGround(dog: Dog, layout: CourseLayout): boolean {
  const { center, half } = dog.body;
  const feet = center.y - half.y;
  return Math.abs(feet - GROUND_TOP) < 1 && layout.ground.some(([from, to]) => center.x >= from && center.x <= to);
}
