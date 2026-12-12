// The dogs' eyes, drawn over the silhouette so the dogs look alive: one brown
// eye with a glint for every dog, so it shows on black Elmo and Laku and on
// white Alma alike. Now and then a dog blinks.
//
// Shapes are in the dog picture's own coordinates, like the outfit items.

import type { Shape } from './wardrobe.ts';

/** The eye's middle, under the brow at the front of the head. */
const EYE = { x: 33.4, y: -24.9 };
const PUPIL = 0x140d08;
const LID = 0x3a2a20;
const BROWN = 0x6e4a2a;
const GLINT = 0xffffff;

/** The eye open, or shut in a blink: the same brown eye for every dog. */
export function eyeShapes(open: boolean): Shape[] {
  const { x, y } = EYE;
  if (!open) return [{ t: 'line', p: [x - 2.1, y + 0.1, x, y + 1, x + 2.1, y + 0.1], w: 0.9, c: LID }];
  return [
    { t: 'ellipse', x, y, w: 4.2, h: 3.5, c: BROWN },
    { t: 'circle', x: x + 0.3, y: y + 0.1, r: 1.3, c: PUPIL },
    { t: 'circle', x: x + 1, y: y - 0.8, r: 0.75, c: GLINT },
  ];
}

/** Seconds between blinks: a few, never quite the same. */
export function nextBlinkIn(random: () => number = Math.random): number {
  return 2.5 + random() * 3.5;
}

/** How long a blink keeps the eye shut, in seconds. */
export const BLINK_TIME = 0.13;
