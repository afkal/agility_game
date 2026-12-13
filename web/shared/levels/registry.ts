// Every released level, by December day. A door is released when its level is
// listed here; the game and the server both read this list.

import { DOOR_ONE_SPEED } from '../constants.ts';
import { doorSpeed } from './speed.ts';
import type { CourseLayout } from '../course.ts';
import { door1, door2, door3, door4, door5, door6, door7 } from './week1.ts';
import { door8, door9, door10, door11, door12, door13, door14 } from './week2.ts';
import { door15, door16, door17, door18, door19, door20, door21 } from './week3.ts';
import { door22, door23, door24 } from './week4.ts';
import { warmupCourse } from './warmup.ts';
import { WINTER_SPEED, winterCourse } from './winter.ts';
import type { StarRules } from '../stars.ts';

/** A level's look beyond the course itself. */
export type Mood = 'christmas' | 'finnish' | 'lucia' | 'blizzard' | 'solstice' | 'aurora' | 'village';

export interface Level {
  day: number;
  /** Player-facing name of the level, without the day number. */
  name: string;
  /** Fixed scroll speed in pixels per second. */
  speed: number;
  build: () => CourseLayout;
  mood?: Mood;
  /** What the treats look like: gingerbread men in the calendar (the default), dog biscuits elsewhere. */
  treat?: Treat;
  /** New mechanics switched on for this course; calendar doors have none. */
  rules?: CourseRules;
  /** Test courses score with points and stars instead of the calendar's saved results. */
  stars?: StarRules;
}

/** Mechanics of the next game, each off unless a course turns it on. */
export interface CourseRules {
  /** Flips and trick points. */
  tricks?: boolean;
  /** Power-ups to pick up, such as turbo. */
  powerUps?: boolean;
  /** Holding the tap jumps higher than a short tap. */
  holdJump?: boolean;
}

export type Treat = 'gingerbread' | 'biscuit';

export { doorSpeed };

const door = (day: number, name: string, build: () => CourseLayout, mood?: Mood): Level => ({
  day,
  name,
  speed: doorSpeed(day),
  build,
  mood,
});

export const LEVELS: readonly Level[] = [
  door(1, 'Joulurata', door1),
  door(2, 'Lumipallot', door2),
  door(3, 'Lumiukot', door3),
  door(4, 'Kuusikko', door4),
  door(5, 'Putket', door5),
  door(6, 'Itsenäisyyspäivä', door6, 'finnish'),
  door(7, 'Piparitalkoot', door7),
  door(8, 'Renkaat', door8),
  door(9, 'Jäiset purot', door9),
  door(10, 'Jääpuikot', door10),
  door(11, 'Keinut', door11),
  door(12, 'Lahjavuori', door12),
  door(13, 'Lucian päivä', door13, 'lucia'),
  door(14, 'Tonttujen paja', door14),
  door(15, 'Puomi', door15),
  door(16, 'Pujottelu', door16),
  door(17, 'Liukas jää', door17),
  door(18, 'Lumisota', door18),
  door(19, 'Porot', door19),
  door(20, 'Lumimyrsky', door20, 'blizzard'),
  door(21, 'Talvipäivänseisaus', door21, 'solstice'),
  door(22, 'Revontulet', door22, 'aurora'),
  door(23, 'Aatonaatto', door23),
  door(24, 'Jouluaatto', door24, 'village'),
];

/**
 * The warm-up course. It has day 0 so it shares the doors' saving and
 * leaderboards, but it is not a calendar door: it is always open and wins no
 * item.
 */
export const WARMUP: Level = { day: 0, name: 'Lämmittelyrata', speed: DOOR_ONE_SPEED, build: warmupCourse };

/**
 * The Winter Course, a test course for the next game outside the calendar.
 * Its day is only an id: it is never a door and its results are never saved.
 */
export const WINTER: Level = {
  day: 100,
  name: 'Winter Course',
  speed: WINTER_SPEED,
  build: winterCourse,
  mood: 'aurora',
  treat: 'biscuit',
  rules: { tricks: true, holdJump: true },
  stars: { treatShare: 0.8, trickPoints: 300 },
};

/** The level for a door, the warm-up course for day 0, or the Winter Course. */
/** The new game's courses, in the order its course list shows them. */
export const CAMP_COURSES: readonly Level[] = [WINTER];

export function levelForDay(day: number): Level | undefined {
  if (day === WARMUP.day) return WARMUP;
  if (day === WINTER.day) return WINTER;
  return LEVELS.find((level) => level.day === day);
}

/** The level's title for players: calendar doors carry their number, other courses only their name. */
export function levelTitle(level: Level): string {
  return LEVELS.includes(level) ? `Luukku ${level.day} · ${level.name}` : level.name;
}

const cookieCounts = new Map<number, number>();

/** How many cookies the level holds, for validating results. */
export function cookieCount(level: Level): number {
  let count = cookieCounts.get(level.day);
  if (count === undefined) {
    count = level.build().cookies.length;
    cookieCounts.set(level.day, count);
  }
  return count;
}
