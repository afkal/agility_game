/**
 * The checking bot's search: it plays a course of the new game on the real
 * rules, one piece at a time, and finds which treats and power-ups can be
 * reached, the best haul along the way and the taps that get it.
 *
 * It is a beam search over tap timings. Every few frames each state in the
 * beam either taps or does not; states that lose a heart drop out; states
 * that end up alike (same height band, speed, jumps left, place and running
 * power-ups) are merged, keeping the one with more points; and a cap per
 * height band keeps the beam small. Upper routes survive because the cap is
 * per band, not overall.
 *
 * A coarse beam misses taps that need a precise moment. So, piece by piece,
 * every treat the beam did not reach gets a finer local search from the
 * beam's own snapshots before it, high ones included, so treats on an upper
 * route are tried from up there.
 *
 * Pure TypeScript with no Phaser, so it runs in Node and in a browser Worker.
 */
import type { GameState } from '../../shared/game.ts';
import { update } from '../../shared/game.ts';
import { GROUND_TOP } from '../../shared/constants.ts';
import { failed } from '../bot.ts';

export const DT = 1 / 60;

export interface SearchSettings {
  /** Frames between tap decisions in the coarse beam. */
  step: number;
  /** States kept per height band. */
  perBand: number;
  /** Frames between tap decisions in the local search for a missed treat. */
  fineStep: number;
  /** States kept per height band in the local search. */
  finePerBand: number;
  /** Snapshots tried per missed treat. */
  fineStarts: number;
  /** States carried from one piece to the next. */
  exits: number;
}

export const QUICK: SearchSettings = { step: 4, perBand: 3, fineStep: 2, finePerBand: 4, fineStarts: 4, exits: 10 };
export const FULL: SearchSettings = { step: 3, perBand: 6, fineStep: 1, finePerBand: 6, fineStarts: 10, exits: 24 };

/** Taps as a shared list from the newest back, so branching states share their history. */
export interface TapList {
  frame: number;
  prev: TapList | null;
}

export function tapsOf(list: TapList | null): number[] {
  const out: number[] = [];
  for (let t = list; t; t = t.prev) out.push(t.frame);
  return out.reverse();
}

/** One state in the beam, with what it took to get there. */
export interface Walker {
  state: GameState;
  /** Frames since the course began. */
  frame: number;
  taps: TapList | null;
  /** Frames this piece the dog stood well above the snow (up on a route), and frames in all. */
  high: number;
  frames: number;
  /** Treats the state had when this piece began. */
  base: number;
}

/**
 * A copy of a state that shares what never changes during a run (the
 * layout and the fixed solids; the solids list is made anew every frame).
 * A plain recursive copy: the state is only numbers, strings, arrays and
 * plain objects, and this is many times faster than structuredClone.
 */
export function cloneState(s: GameState): GameState {
  const { layout, fixedSolids, solids, ...rest } = s;
  return { ...copy(rest), layout, fixedSolids, solids } as GameState;
}

function copy<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) out[i] = copy(value[i]);
    return out as T;
  }
  const out: Record<string, unknown> = {};
  for (const key in value) out[key] = copy((value as Record<string, unknown>)[key]);
  return out as T;
}

/** Points of a state so far, for comparing states: treats and trick points. */
export function haul(s: GameState): number {
  return s.gingerbread * 10 + (s.tricks?.points ?? 0);
}

/** Feet this far above the snow count as being up on a route. */
const HIGH_FEET = 90;

function feetAbove(s: GameState): number {
  const b = s.dog.body;
  return b.center.y - b.half.y - GROUND_TOP;
}

/** Whether a tap now would do anything: on the ground, or with a jump left in the air. */
function canTap(s: GameState): boolean {
  const d = s.dog;
  return d.body.grounded || !d.airJumped || (d.canTripleJump && !d.tripleJumped);
}

function keyOf(s: GameState): string {
  const b = s.dog.body;
  const d = s.dog;
  return [
    Math.round(b.center.y / 12),
    Math.round(b.velocity.y / 80),
    `${d.airJumped ? 1 : 0}${d.tripleJumped ? 1 : 0}${b.grounded ? 1 : 0}`,
    Math.round(b.center.x / 24),
    s.effects.map((e) => `${e.kind}${Math.round(e.timeLeft)}`).join(''),
  ].join(',');
}

/** Advance a walker `frames` frames, tapping on the first if `tap`. Null if it came to harm. */
export function stepWalker(w: Walker, frames: number, tap: boolean): Walker | null {
  const state = cloneState(w.state);
  let { high, frames: total } = w;
  for (let f = 0; f < frames; f++) {
    update(state, { jump: tap && f === 0 }, DT);
    if (failed(state)) return null;
    total++;
    if (state.dog.body.grounded && feetAbove(state) > HIGH_FEET) high++;
    if (state.phase !== 'playing') break;
  }
  return { state, frame: w.frame + frames, taps: tap ? { frame: w.frame, prev: w.taps } : w.taps, high, frames: total, base: w.base };
}

/** Keep the best state of each kind, then the best few in each height band. */
function prune(walkers: Walker[], perBand: number): Walker[] {
  const byKey = new Map<string, Walker>();
  for (const w of walkers) {
    // Runs that have been up on a route this piece and runs that have not are kept apart.
    const key = `${keyOf(w.state)},${w.high > 0 ? 'u' : 'l'}`;
    const old = byKey.get(key);
    if (!old || haul(old.state) < haul(w.state)) byKey.set(key, w);
  }
  const bands = new Map<number, Walker[]>();
  for (const w of byKey.values()) {
    // Runs with a jump left are kept apart from those without, so a climb that needs one is not crowded out.
    const band = (Math.round(w.state.dog.body.center.y / 40) * 2 + (w.high > 0 ? 1 : 0)) * 2 + (canTap(w.state) ? 1 : 0);
    let list = bands.get(band);
    if (!list) bands.set(band, (list = []));
    list.push(w);
  }
  return [...bands.values()].flatMap((list) => list.sort((a, b) => haul(b.state) - haul(a.state)).slice(0, perBand));
}

/** What the search found in one stretch of course. */
export interface StretchResult {
  /** Indexes of the treats some safe state took. */
  treats: Set<number>;
  powerUps: Set<number>;
  /** States past the stretch's end (or finished). */
  exits: Walker[];
  /** Snapshots along the way, for the local searches. */
  snapshots: Walker[];
}

function record(found: { treats: Set<number>; powerUps: Set<number> }, s: GameState): void {
  s.cookies.forEach((c, i) => c.taken && found.treats.add(i));
  s.powerUps.forEach((p, i) => p.taken && found.powerUps.add(i));
}

/**
 * Run the beam from `entries` until every state is past `x1`. Snapshots are
 * kept every few decisions for the local searches.
 */
export function beam(entries: Walker[], x1: number, step: number, perBand: number, keepSnapshots = true): StretchResult {
  const found = { treats: new Set<number>(), powerUps: new Set<number>() };
  const exits: Walker[] = [];
  const snapshots: Walker[] = [];
  let frontier = entries.map((w) => ({ ...w, high: 0, frames: 0, base: w.state.gingerbread }));
  let decisions = 0;
  while (frontier.length > 0) {
    const next: Walker[] = [];
    for (const w of frontier) {
      for (const tap of canTap(w.state) ? [false, true] : [false]) {
        const n = stepWalker(w, step, tap);
        if (!n) continue;
        record(found, n.state);
        if (n.state.phase === 'finished' || n.state.dog.body.center.x >= x1) exits.push(n);
        else next.push(n);
      }
    }
    frontier = prune(next, perBand);
    if (keepSnapshots && decisions++ % 3 === 0) snapshots.push(...frontier);
  }
  return { treats: found.treats, powerUps: found.powerUps, exits: prune(exits, perBand * 2), snapshots };
}

/**
 * A finer search for treat `index` from the snapshots a little before it.
 * Returns true as soon as a safe state takes it.
 */
export function reachLocally(snapshots: Walker[], index: number, settings: SearchSettings, found: { treats: Set<number>; powerUps: Set<number> }): boolean {
  const cookie = snapshots[0]?.state.cookies[index];
  if (!cookie) return false;
  // Snapshots from well before the treat up to just before it, highest first, spread out.
  const near = snapshots
    .filter((w) => w.state.dog.body.center.x > cookie.x - 1100 && w.state.dog.body.center.x < cookie.x - 40 && !w.state.cookies[index]!.taken)
    .sort((a, b) => b.state.dog.body.center.y - a.state.dog.body.center.y);
  const picks: Walker[] = [];
  const stride = Math.max(1, Math.floor(near.length / settings.fineStarts));
  for (let i = 0; i < near.length && picks.length < settings.fineStarts; i += stride) picks.push(near[i]!);
  for (const start of picks) {
    if (fineBeam(start, index, cookie.x, settings, found)) return true;
  }
  // Last, exact tap plans of one, two or three jumps, frame by frame, from more snapshots.
  const more: Walker[] = [];
  const wide = Math.max(1, Math.floor(near.length / (settings.fineStarts * 3)));
  for (let i = 0; i < near.length; i += wide) more.push(near[i]!);
  for (const start of more) {
    for (const taps of plansFor(start.state)) {
      if (playPlan(start, taps, index, cookie.x, found)) return true;
    }
  }
  return false;
}

const SINGLES = Array.from({ length: 40 }, (_, i) => [i * 2]);
const DOUBLES = SINGLES.flatMap(([j]) => Array.from({ length: 12 }, (_, k) => [j!, j! + 8 + k * 3]));
const TRIPLES = DOUBLES.filter((_, n) => n % 2 === 0).flatMap(([a, b]) => [10, 16, 22, 28].map((k) => [a!, b!, b! + k]));

function plansFor(s: GameState): number[][] {
  const triple = s.effects.some((e) => e.kind === 'tripleJump');
  return triple ? [...SINGLES, ...DOUBLES, ...TRIPLES] : [...SINGLES, ...DOUBLES];
}

/** Play a tap plan from a walker until the treat is taken, the dog comes to harm or it is well past. */
function playPlan(start: Walker, taps: number[], index: number, x: number, found: { treats: Set<number>; powerUps: Set<number> }): boolean {
  const state = cloneState(start.state);
  const last = taps.at(-1)! + 120;
  for (let f = 0; f <= last; f++) {
    update(state, { jump: taps.includes(f) }, DT);
    if (failed(state)) return false;
    if (state.cookies[index]!.taken) {
      record(found, state);
      return true;
    }
    if (state.phase !== 'playing' || state.dog.body.center.x > x + 150) return false;
  }
  return false;
}

function fineBeam(start: Walker, index: number, x: number, settings: SearchSettings, found: { treats: Set<number>; powerUps: Set<number> }): boolean {
  let frontier = [start];
  while (frontier.length > 0) {
    const next: Walker[] = [];
    for (const w of frontier) {
      for (const tap of canTap(w.state) ? [false, true] : [false]) {
        const n = stepWalker(w, settings.fineStep, tap);
        if (!n) continue;
        record(found, n.state);
        if (n.state.cookies[index]!.taken) return true;
        if (n.state.phase === 'playing' && n.state.dog.body.center.x < x + 150) next.push(n);
      }
    }
    frontier = prune(next, settings.finePerBand);
  }
  return false;
}
