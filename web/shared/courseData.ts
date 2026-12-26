/**
 * Courses of the new game as data: a course is an ordered list of pieces,
 * each a pattern from the pattern library with its parameters, plus changes
 * made by hand. The course editor reads and writes these files, and the
 * game builds its levels from them. Calendar doors never go through here.
 *
 * Randomness (`seedMode`):
 * - 'course': one builder with the course's seed lays every piece in order,
 *   exactly as a course written in code does. A converted course needs this
 *   to come out identical; re-rolling a piece then moves the treats of every
 *   piece after it.
 * - 'piece': each piece draws from its own seed, so re-rolling one piece
 *   leaves the others as they were. The mode for new courses.
 *
 * Changes by hand (`overrides`) name the items a piece made by a stable id,
 * `<piece>/<list>#<n>`: the n-th item the piece added to that layout list,
 * counted from 0. Moving shifts an item's position fields; removing takes it
 * out of the course (and out of its upper route); adding puts new items in,
 * placed from the piece's start.
 */
import { Builder } from './builder.ts';
import type { CourseLayout } from './course.ts';
import type { Level, Mood, Treat, CourseRules } from './levels/registry.ts';
import { doorSpeed } from './levels/speed.ts';
import { type Params, type ParamSpec, type PatternName, type StepDef, PATTERNS, isPatternName, withDefaults } from './pieces/patterns.ts';

/** Layout lists whose items a piece may move, remove or add by hand. */
export const EDITABLE_LISTS = ['cookies', 'powerUps', 'branches', 'hurdles', 'snowmen', 'rings', 'snowPiles', 'tables', 'springs', 'crumbles', 'fallingIcicles'] as const;
export type EditableList = (typeof EDITABLE_LISTS)[number];

/** Position fields shifted sideways and up when an item is moved. */
const X_FIELDS = ['x', 'x0', 'x1'];
const Y_FIELDS = ['y', 'top', 'base'];
/** Lists of plain x positions rather than objects. */
const NUMBER_LISTS: readonly EditableList[] = ['hurdles', 'rings'];

export interface PieceOverrides {
  move?: Record<string, { dx: number; dy: number }>;
  remove?: string[];
  /** Items to add, with x measured from the piece's start. */
  add?: { list: EditableList; item: Record<string, unknown> }[];
}

export interface PieceDef {
  /** Unique within the course, e.g. 'spruce-climb-1'. */
  id: string;
  pattern: PatternName;
  params?: Params;
  /** The piece's own seed, in seedMode 'piece'. */
  seed?: number;
  /** Re-rolling leaves a locked piece alone. */
  locked?: boolean;
  overrides?: PieceOverrides;
}

export interface CourseDef {
  /** The course's file name, e.g. 'winter-wonderland'. */
  id: string;
  /** The level's id, as results are saved under it. Never a calendar door. */
  day: number;
  name: string;
  /** Scroll speed, as the calendar door whose speed it shares. */
  speed: { door: number };
  mood?: Mood;
  treat?: Treat;
  rules?: CourseRules;
  seed: number;
  seedMode: 'course' | 'piece';
  pieces: PieceDef[];
}

/**
 * Which piece made a layout item, and how to name it in that piece's
 * overrides: `id` for an item the pattern laid (`<piece>/<list>#n`), or
 * `added` for the index in the piece's `overrides.add`.
 */
export interface ItemRef {
  piece: string;
  id?: string;
  added?: number;
}

/** For each editable list, the ref of each item, by its index in the built layout. */
export type ItemRefs = Record<EditableList, (ItemRef | undefined)[]>;

/** Where a piece lies along the course. */
export interface PieceSpan {
  id: string;
  pattern: PatternName;
  x0: number;
  x1: number;
}

/** Lay the course out, piece by piece. */
export function buildCourse(def: CourseDef): CourseLayout {
  return buildCourseWithPieces(def).layout;
}

/**
 * The course's layout and where each of its pieces lies. The last piece
 * runs on to the finish line.
 */
export function buildCourseWithPieces(def: CourseDef): { layout: CourseLayout; pieces: PieceSpan[]; items: ItemRefs } {
  const b = new Builder(def.seed, doorSpeed(def.speed.door));
  const pieces: PieceSpan[] = [];
  const items = Object.fromEntries(EDITABLE_LISTS.map((list) => [list, []])) as unknown as ItemRefs;
  for (const piece of def.pieces) {
    if (def.seedMode === 'piece') b.reseed(piece.seed ?? def.seed);
    const before = lengths(b.layout);
    const start = b.x;
    PATTERNS[piece.pattern].place(b, withDefaults(piece.pattern, piece.params ?? {}));
    const made = lengths(b.layout);
    if (piece.overrides) applyOverrides(b.layout, piece, before, start);
    // Name what this piece left in each list: the laid items that were not removed, then the added ones.
    const removed = new Set(piece.overrides?.remove ?? []);
    for (const list of EDITABLE_LISTS) {
      for (let n = 0; n < made[list] - before[list]; n++) {
        const id = `${piece.id}/${list}#${n}`;
        if (!removed.has(id)) items[list].push({ piece: piece.id, id });
      }
      (piece.overrides?.add ?? []).forEach((extra, added) => extra.list === list && items[list].push({ piece: piece.id, added }));
    }
    pieces.push({ id: piece.id, pattern: piece.pattern, x0: start, x1: b.x });
  }
  b.finish();
  // build() leaves out treats at the very start and past the finish, so treats are followed by identity.
  const cookieRefs = new Map(b.layout.cookies.map((c, i) => [c, items.cookies[i]]));
  const layout = b.build();
  items.cookies = layout.cookies.map((c) => cookieRefs.get(c));
  pieces.at(-1)!.x1 = layout.finishX;
  return { layout, pieces, items };
}

/** A level the game can play, from a course's data. */
export function levelFromCourse(def: CourseDef): Level {
  return {
    day: def.day,
    name: def.name,
    speed: doorSpeed(def.speed.door),
    build: () => buildCourse(def),
    ...(def.mood ? { mood: def.mood } : {}),
    ...(def.treat ? { treat: def.treat } : {}),
    ...(def.rules ? { rules: def.rules } : {}),
    ownPoints: true,
  };
}

type Lists = Record<EditableList, unknown[] | undefined>;

function lengths(layout: CourseLayout): Record<EditableList, number> {
  const lists = layout as unknown as Lists;
  return Object.fromEntries(EDITABLE_LISTS.map((name) => [name, lists[name]?.length ?? 0])) as Record<EditableList, number>;
}

/** The item a piece made, by its stable id, or undefined if it made no such item. */
function itemById(layout: CourseLayout, piece: PieceDef, id: string, before: Record<EditableList, number>): { list: EditableList; index: number } | undefined {
  const match = /^(.+)\/([a-zA-Z]+)#(\d+)$/.exec(id);
  if (!match || match[1] !== piece.id || !(EDITABLE_LISTS as readonly string[]).includes(match[2]!)) return undefined;
  const list = match[2] as EditableList;
  const index = before[list] + Number(match[3]);
  const items = (layout as unknown as Lists)[list] ?? [];
  return index < items.length ? { list, index } : undefined;
}

function applyOverrides(layout: CourseLayout, piece: PieceDef, before: Record<EditableList, number>, start: number): void {
  const lists = layout as unknown as Lists;
  const { move = {}, remove = [], add = [] } = piece.overrides!;
  for (const [id, { dx, dy }] of Object.entries(move)) {
    const found = itemById(layout, piece, id, before);
    if (!found) throw new Error(`Piece ${piece.id} has no item ${id} to move`);
    const list = lists[found.list]!;
    if (typeof list[found.index] === 'number') {
      list[found.index] = (list[found.index] as number) + dx;
      continue;
    }
    const item = list[found.index] as Record<string, number>;
    for (const field of X_FIELDS) if (typeof item[field] === 'number') item[field] += dx;
    for (const field of Y_FIELDS) if (typeof item[field] === 'number') item[field] += dy;
  }
  // Removing by index after moving, from the back, so the indexes stay right.
  const doomed = remove.map((id) => {
    const found = itemById(layout, piece, id, before);
    if (!found) throw new Error(`Piece ${piece.id} has no item ${id} to remove`);
    return found;
  });
  for (const { list, index } of doomed.sort((a, b) => b.index - a.index)) {
    const [item] = lists[list]!.splice(index, 1);
    for (const route of layout.upperRoutes ?? []) {
      route.branches = route.branches.filter((x) => x !== item);
      route.cookies = route.cookies.filter((x) => x !== item);
    }
  }
  for (const { list, item } of add) {
    const placed: Record<string, unknown> = { ...item };
    for (const field of X_FIELDS) if (typeof placed[field] === 'number') placed[field] = (placed[field] as number) + start;
    const target = lists[list] ?? ((layout as unknown as Record<string, unknown[]>)[list] = []);
    target.push(NUMBER_LISTS.includes(list) ? placed.x : placed);
  }
}

// ---------------------------------------------------------------------------
// Validation: a course file is checked strictly before it is built, so a
// mistake in the editor or by hand shows as a clear message, not a strange course.

/** The problems with a course file; an empty list means it is a valid course. */
export function courseProblems(value: unknown): string[] {
  const problems: string[] = [];
  const add = (where: string, what: string) => problems.push(`${where}: ${what}`);
  if (!isObject(value)) return ['the course is not an object'];
  const known = ['id', 'day', 'name', 'speed', 'mood', 'treat', 'rules', 'seed', 'seedMode', 'pieces'];
  for (const key of Object.keys(value)) if (!known.includes(key)) add('course', `unknown field "${key}"`);
  if (typeof value.id !== 'string' || !/^[a-z0-9-]+$/.test(value.id)) add('course', 'id must be lowercase letters, digits and dashes');
  if (!Number.isInteger(value.day) || (value.day as number) <= 24) add('course', 'day must be a whole number above 24 (not a calendar door)');
  if (typeof value.name !== 'string' || value.name === '') add('course', 'name is missing');
  if (!isObject(value.speed) || !Number.isInteger(value.speed.door) || (value.speed.door as number) < 1 || (value.speed.door as number) > 24) {
    add('course', 'speed must be { door: 1–24 }');
  }
  if (!Number.isInteger(value.seed)) add('course', 'seed must be a whole number');
  if (value.seedMode !== 'course' && value.seedMode !== 'piece') add('course', "seedMode must be 'course' or 'piece'");
  if (!Array.isArray(value.pieces) || value.pieces.length === 0) {
    add('course', 'pieces must be a list with at least one piece');
    return problems;
  }
  const ids = new Set<string>();
  value.pieces.forEach((piece, i) => {
    const where = `piece ${i + 1}`;
    if (!isObject(piece)) return add(where, 'not an object');
    for (const key of Object.keys(piece)) if (!['id', 'pattern', 'params', 'seed', 'locked', 'overrides'].includes(key)) add(where, `unknown field "${key}"`);
    if (typeof piece.id !== 'string' || !/^[a-z0-9-]+$/.test(piece.id)) add(where, 'id must be lowercase letters, digits and dashes');
    else if (ids.has(piece.id)) add(where, `id "${piece.id}" is used twice`);
    else ids.add(piece.id);
    const name = typeof piece.id === 'string' ? `piece "${piece.id}"` : where;
    if (piece.seed !== undefined && !Number.isInteger(piece.seed)) add(name, 'seed must be a whole number');
    if (piece.locked !== undefined && typeof piece.locked !== 'boolean') add(name, 'locked must be true or false');
    checkPattern(name, piece.pattern, piece.params, add);
    if (piece.overrides !== undefined) checkOverrides(name, piece.overrides, add);
  });
  return problems;
}

/** The course file as a course, or an error listing what is wrong with it. */
export function parseCourse(value: unknown): CourseDef {
  const problems = courseProblems(value);
  if (problems.length > 0) throw new Error(`Invalid course:\n- ${problems.join('\n- ')}`);
  return value as CourseDef;
}

function checkPattern(where: string, pattern: unknown, params: unknown, add: (where: string, what: string) => void): void {
  if (!isPatternName(pattern)) return add(where, `unknown pattern "${String(pattern)}"`);
  if (params !== undefined && !isObject(params)) return add(where, 'params must be an object');
  const given = (params ?? {}) as Record<string, unknown>;
  const specs: Record<string, ParamSpec> = PATTERNS[pattern].params;
  for (const key of Object.keys(given)) if (!(key in specs)) add(where, `${pattern} has no parameter "${key}"`);
  for (const [key, spec] of Object.entries(specs)) {
    const v = given[key];
    if (v === undefined) {
      if (!('default' in spec) || spec.default === undefined) add(where, `${pattern} needs "${key}"`);
      continue;
    }
    const problem = paramProblem(spec, v, `${where} › ${pattern}.${key}`, add);
    if (problem) add(where, `${pattern}.${key} ${problem}`);
  }
}

function paramProblem(spec: ParamSpec, v: unknown, where: string, add: (where: string, what: string) => void): string | null {
  const inRange = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  switch (spec.kind) {
    case 'number':
      return inRange(v, spec.min, spec.max) ? null : `must be a number from ${spec.min} to ${spec.max}`;
    case 'boolean':
      return typeof v === 'boolean' ? null : 'must be true or false';
    case 'enum':
      return typeof v === 'string' && spec.values.includes(v) ? null : `must be one of ${spec.values.join(', ')}`;
    case 'numbers':
      return Array.isArray(v) && v.every((x) => inRange(x, spec.min, spec.max)) ? null : `must be a list of numbers from ${spec.min} to ${spec.max}`;
    case 'enums':
      return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && spec.values.includes(x)) ? null : `must be a list of ${spec.values.join(', ')}`;
    case 'booleans':
      return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'boolean') ? null : 'must be a list of true and false';
    case 'steps':
      if (!Array.isArray(v) || v.length === 0) return 'must be a list of steps';
      v.forEach((step, i) => {
        const at = `${where} step ${i + 1}`;
        if (!isObject(step)) return add(at, 'not an object');
        for (const key of Object.keys(step)) if (key !== 'pattern' && key !== 'params') add(at, `unknown field "${key}"`);
        if (step.pattern === 'steps' || step.pattern === 'freeform') return add(at, `${String(step.pattern)} cannot be a step`);
        checkPattern(at, step.pattern, step.params, add);
      });
      return null;
  }
}

function checkOverrides(where: string, value: unknown, add: (where: string, what: string) => void): void {
  if (!isObject(value)) return add(where, 'overrides must be an object');
  for (const key of Object.keys(value)) if (!['move', 'remove', 'add'].includes(key)) add(where, `overrides has no "${key}"`);
  const id = /^[a-z0-9-]+\/[a-zA-Z]+#\d+$/;
  if (value.move !== undefined) {
    if (!isObject(value.move)) add(where, 'overrides.move must be an object');
    else
      for (const [key, d] of Object.entries(value.move)) {
        if (!id.test(key)) add(where, `"${key}" is not an item id like piece/cookies#0`);
        if (!isObject(d) || typeof d.dx !== 'number' || typeof d.dy !== 'number') add(where, `move of ${key} needs dx and dy`);
      }
  }
  if (value.remove !== undefined && !(Array.isArray(value.remove) && value.remove.every((x) => typeof x === 'string' && id.test(x)))) {
    add(where, 'overrides.remove must be a list of item ids');
  }
  if (value.add !== undefined) {
    if (!Array.isArray(value.add)) add(where, 'overrides.add must be a list');
    else
      for (const extra of value.add) {
        if (!isObject(extra) || !(EDITABLE_LISTS as readonly string[]).includes(extra.list as string) || !isObject(extra.item)) {
          add(where, `each added item needs a list (${EDITABLE_LISTS.join(', ')}) and an item`);
        }
      }
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type { StepDef };
