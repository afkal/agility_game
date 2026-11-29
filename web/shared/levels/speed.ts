import { DOOR_ONE_SPEED } from '../constants.ts';

/** Each door runs a little faster than the one before. */
const SPEED_STEP = 3;

/** The fixed scroll speed of a door, in pixels per second. */
export function doorSpeed(day: number): number {
  return DOOR_ONE_SPEED + SPEED_STEP * (day - 1);
}
