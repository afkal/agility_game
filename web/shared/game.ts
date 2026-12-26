// One run of a level: the state the rules keep and the per-frame update that
// moves it on. The play scene draws from this state; tests drive it directly.

import { type Effect, extraReach, shielded, speedFactor, startEffect, tickEffects, tripleJumps } from './effects.ts';
import { type Tricks, newTricks, updateTricks } from './tricks.ts';
import {
  FALL_LIMIT,
  CRUMBLE_DELAY,
  COYOTE_TIME,
  GRAVITY,
  JUMP_VELOCITY,
  SPRING_JUMP_FACTOR,
  SPRING_BOUNCE_VELOCITY,
  GROUND_TOP,
  JUMP_BUFFER_TIME,
  MAX_FRAME_DELTA,
  RESPAWN_GRACE,
  SNOWBALL_GRAVITY,
  SNOWBALL_HIT_SHRINK,
  SNOWBALL_RADIUS,
  SNOWBALL_SPEED,
  STARTING_HEARTS,
  SNOWMAN_HIT_SHRINK,
  RING_CENTER_HEIGHT,
  RING_FRAME,
  RING_INNER_RADIUS,
  RING_SLACK,
  EAVE_BOTTOM,
  EAVE_HALF_WIDTH,
  EAVE_TOP,
  ICICLE_BOTTOM,
  ICICLE_SPIKE_HEIGHT,
  FALLING_ICICLE_DROP_DISTANCE,
  FALLING_ICICLE_GRAVITY,
  FALLING_ICICLE_HALF_WIDTH,
  SEESAW_LENGTH,
  SEESAW_TIP_DELAY,
  SEESAW_TIP_TIME,
  COOKIE_RADIUS,
  PRIZE_SCALE,
  HEART_RADIUS,
  POWER_UP_RADIUS,
  DOG_WALK_HEIGHT,
  ELF_BALL_RADIUS,
  ELF_FAR_FLIGHT_TIME,
  ELF_FLIGHT_TIME,
  ELF_HIT_SHARE,
} from './constants.ts';
import {
  treatValue,
  type CourseLayout,
  type ElfThrow,
  type FallingIcicle,
  type PowerUpSpot,
  beamGiftBox,
  reindeerBox,
  seesawRamp,
  snowLumpBox,
  snowmanBox,
  solidsOf,
  surfaceAt,
} from './course.ts';
import { type Aabb, type Solid, aabbFromCenter, bodyBox, overlaps } from './physics.ts';
import { type Dog, dogStandingAt, leftEdge, moveDog, paceOf, rightEdge, scrollWithHomeAt } from './player.ts';

export interface Snowball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** Rolling angle in radians, for the picture. */
  rotation: number;
}

export interface Cookie {
  x: number;
  y: number;
  /** How many treats it is worth: more than one for a prize bone. */
  value: number;
  taken: boolean;
}

/** Something that happened during an update, for sounds and visual cues. */
export type GameEvent = 'cookie' | 'prize' | 'checkpoint' | 'heartLost' | 'gameOver' | 'finish' | 'knockedOff' | 'flip' | 'powerUp' | 'spring' | 'heart';

export interface GameState {
  layout: CourseLayout;
  /** Everything solid this moment: the fixed course plus the seesaw planks where they are now. */
  solids: Solid[];
  /** The course's fixed solids, which never move. */
  fixedSolids: Solid[];
  /**
   * How far each single icicle has dropped below where it hangs, and how fast
   * it is falling, in layout order. It has landed once `drop` reaches its
   * hanging height.
   */
  icicleDrops: { drop: number; speed: number }[];
  /** Seconds since each elf threw its snowball, or null before the throw, in layout order. */
  elfTimes: (number | null)[];
  /** Seconds since each reindeer started running, or null before that, in layout order. */
  reindeerTimes: (number | null)[];
  /** Seconds since the dog passed each seesaw's middle, or null before that, in layout order. */
  seesawTimes: (number | null)[];
  /** Fixed course speed in pixels per second. */
  speed: number;
  /** World x of the centre of the view. */
  scroll: number;
  dog: Dog;
  hearts: number;
  gingerbread: number;
  cookies: Cookie[];
  /** The course's power-ups and whether each has been picked up. */
  powerUps: (PowerUpSpot & { taken: boolean })[];
  /** Whether each of the course's hearts has been caught, in layout order. One caught stays so for the whole run. */
  heartsTaken: boolean[];
  /** Whether the dog has passed each checkpoint, in layout order. */
  checkpointsReached: boolean[];
  /** X of the latest checkpoint passed, if any. */
  latestCheckpoint: number | null;
  /** Seconds of respawn protection left. */
  grace: number;
  /** Snowball start positions that have not rolled in yet. */
  pendingSnowballs: number[];
  snowballs: Snowball[];
  /** `over` once the last heart is lost; the player chooses whether to try again. */
  phase: 'playing' | 'finished' | 'over';
  /** Power-ups running on the dog. */
  effects: Effect[];
  /** Flips and trick points, on courses that have tricks; null elsewhere. */
  tricks: Tricks | null;
  /** Events from the latest update. */
  events: GameEvent[];
  /** Seconds since the dog first stood on each crumbling branch, or null while it waits. */
  crumbleTimes: (number | null)[];
  /** The latest spring bounce: which spring, seconds since, and whether the dog jumped on it. */
  spring: { index: number; time: number; jumped: boolean } | null;
}

export interface GameInput {
  /** A tap or Space press since the previous update. */
  jump: boolean;
}

/** A fresh run of the course: three hearts, no cookies, dog at the start. `tricks` switches flips on. */
export function newGame(layout: CourseLayout, speed: number, tricks = false): GameState {
  const startSurface = surfaceAt(layout, layout.startX) ?? GROUND_TOP;
  return {
    layout,
    solids: [
      ...fixedSolidsOf(layout),
      ...layout.seesaws.map((x): Solid => ({ kind: 'ramp', ramp: seesawRamp(x, 0) })),
      ...(layout.crumbles ?? []).map((ledge): Solid => ({ kind: 'ledge', ledge })),
    ],
    fixedSolids: fixedSolidsOf(layout),
    seesawTimes: layout.seesaws.map(() => null),
    elfTimes: layout.elfThrows.map(() => null),
    reindeerTimes: layout.reindeer.map(() => null),
    icicleDrops: layout.fallingIcicles.map(() => ({ drop: 0, speed: 0 })),
    speed,
    scroll: scrollWithHomeAt(layout.startX),
    dog: dogStandingAt({ x: layout.startX, y: startSurface }),
    hearts: STARTING_HEARTS,
    gingerbread: 0,
    cookies: layout.cookies.map((c) => ({ x: c.x, y: c.y, value: treatValue(c), taken: false })),
    powerUps: (layout.powerUps ?? []).map((p) => ({ ...p, taken: false })),
    heartsTaken: (layout.hearts ?? []).map(() => false),
    checkpointsReached: layout.checkpoints.map(() => false),
    latestCheckpoint: null,
    grace: 0,
    pendingSnowballs: [...layout.snowballs],
    snowballs: [],
    phase: 'playing',
    effects: [],
    tricks: tricks ? newTricks() : null,
    events: [],
    crumbleTimes: (layout.crumbles ?? []).map(() => null),
    spring: null,
  };
}

/** A frame longer than this is a stall (a hidden tab, a slow start): only this much of it is played. */
const LONGEST_FRAME = 0.25;

/**
 * Advance the run by a whole frame of `frameDt` seconds, in steps short
 * enough for the rules. A slow frame is played in full, so the game keeps its
 * speed on a phone that draws fewer frames, such as right after starting.
 * Events from all the steps are kept; the steps stop if the run ends.
 */
export function advance(state: GameState, input: GameInput, frameDt: number): void {
  let remaining = Math.min(frameDt, LONGEST_FRAME);
  const events: GameEvent[] = [];
  let jump = input.jump;
  while (remaining > 1e-6 && state.phase === 'playing') {
    const dt = Math.min(remaining, MAX_FRAME_DELTA);
    update(state, { jump }, dt);
    events.push(...state.events);
    jump = false;
    remaining -= dt;
  }
  state.events = events;
}

/** Advance the run by `rawDt` seconds. Does nothing once the run is finished or over. */
export function update(state: GameState, input: GameInput, rawDt: number): void {
  state.events = [];
  if (state.phase !== 'playing') return;
  const dt = Math.min(rawDt, MAX_FRAME_DELTA);
  if (dt <= 0) return;

  // Power-ups such as turbo change the speed of the whole run, view and dog together.
  state.effects = tickEffects(state.effects, dt);
  const speed = state.speed * speedFactor(state.effects);
  // The view slows down with the dog on ice, in a gust or in the weave poles.
  state.scroll += paceOf(state.dog, speed, state.layout) * dt;
  tipSeesaws(state, dt);
  dropIcicles(state, dt);
  throwSnowballs(state, dt);
  runReindeer(state, dt);
  crumbleBranches(state, dt);
  const previousX = state.dog.body.center.x;
  if (input.jump) state.dog.jumpBuffer = JUMP_BUFFER_TIME;
  state.dog.canTripleJump = tripleJumps(state.effects);
  jumpAfterBounce(state, dt);
  const wasGrounded = state.dog.body.grounded;
  moveDog(state.dog, state.scroll, speed, state.solids, dt, state.layout);
  bounceOnSprings(state, wasGrounded);
  if (state.tricks && updateTricks(state.tricks, state.dog, state.layout, dt)) state.events.push('flip');
  spawnDueSnowballs(state);
  moveSnowballs(state, dt);
  trackCheckpoints(state);
  knockOffDogWalk(state);
  if (checkHazards(state, dt, previousX)) return;
  collectCookies(state);
  collectPowerUps(state);
  collectHearts(state);
  checkFinish(state);
}

function spawnDueSnowballs(state: GameState): void {
  if (state.pendingSnowballs.length === 0) return;
  const due = rightEdge(state.scroll) + SNOWBALL_RADIUS * 2;
  state.pendingSnowballs = state.pendingSnowballs.filter((x) => {
    if (x > due) return true;
    state.snowballs.push({
      x,
      y: GROUND_TOP + SNOWBALL_RADIUS,
      vx: -SNOWBALL_SPEED,
      vy: 0,
      radius: SNOWBALL_RADIUS,
      rotation: 0,
    });
    return false;
  });
}

function moveSnowballs(state: GameState, dt: number): void {
  for (const ball of state.snowballs) {
    ball.x += ball.vx * dt;
    const restingHeight = GROUND_TOP + ball.radius;
    const onGround = surfaceAt(state.layout, ball.x) !== null && ball.y >= restingHeight - 0.01;
    if (onGround) {
      ball.vy = 0;
      ball.y = restingHeight;
    } else {
      ball.vy -= SNOWBALL_GRAVITY * dt;
      ball.y += ball.vy * dt;
    }
    ball.rotation += (ball.vx * dt) / ball.radius;
  }
  const gone = leftEdge(state.scroll) - 300;
  state.snowballs = state.snowballs.filter((b) => b.y >= FALL_LIMIT && b.x >= gone);
}

function trackCheckpoints(state: GameState): void {
  const { dog } = state;
  state.layout.checkpoints.forEach((x, i) => {
    if (state.checkpointsReached[i] || dog.body.center.x < x || !dog.body.grounded) return;
    state.checkpointsReached[i] = true;
    if (state.latestCheckpoint === null || x > state.latestCheckpoint) state.latestCheckpoint = x;
    state.events.push('checkpoint');
  });
}

/**
 * Something on the course that can cost the dog a heart. `fall` always
 * counts; `edge` (being left behind by the view) waits out the respawn
 * protection; `hit` (something hitting the dog) also waits it out and is
 * shrugged off by a shield.
 */
interface Hazard {
  kind: 'fall' | 'edge' | 'hit';
  hurts: (state: GameState, dogBox: Aabb, previousX: number) => boolean;
}

/** Every hazard on the course. A new obstacle that can hurt the dog adds itself here. */
const HAZARDS: readonly Hazard[] = [
  { kind: 'fall', hurts: (state) => state.dog.body.center.y < FALL_LIMIT },
  { kind: 'edge', hurts: (state, dogBox) => dogBox.min.x < leftEdge(state.scroll) },
  {
    kind: 'hit',
    hurts: (state, dogBox) =>
      state.snowballs.some((ball) => {
        const half = ball.radius - SNOWBALL_HIT_SHRINK;
        return overlaps(aabbFromCenter({ x: ball.x, y: ball.y }, { x: half, y: half }), dogBox);
      }),
  },
  {
    kind: 'hit',
    hurts: (state, dogBox) =>
      state.layout.snowmen.some((snowman) => {
        const box = snowmanBox(snowman);
        box.min.x += SNOWMAN_HIT_SHRINK;
        box.max.x -= SNOWMAN_HIT_SHRINK;
        return overlaps(box, dogBox);
      }),
  },
  {
    kind: 'hit',
    hurts: (state, dogBox) =>
      state.layout.fallingIcicles.some((_, i) => overlaps(icicleBoxNow(state, i), dogBox)),
  },
  {
    kind: 'hit',
    hurts: (state, dogBox, previousX) =>
      state.layout.rings.some((x) => previousX < x && state.dog.body.center.x >= x && !throughRing(dogBox)),
  },
  {
    kind: 'hit',
    hurts: (state, dogBox) =>
      state.layout.reindeer.some((r, i) => {
        const time = state.reindeerTimes[i];
        return time !== null && time !== undefined && overlaps(reindeerBox(r, time), dogBox);
      }),
  },
  {
    kind: 'hit',
    hurts: (state, dogBox) =>
      state.layout.elfThrows.some((t, i) => {
        const time = state.elfTimes[i];
        if (time === null || time === undefined) return false;
        const progress = time / elfFlightTime(t);
        if (progress >= 1) return overlaps(snowLumpBox(t.x), dogBox);
        if (progress < 1 - ELF_HIT_SHARE) return false;
        const ball = elfBallAt(t, progress);
        return overlaps(aabbFromCenter(ball, { x: ELF_BALL_RADIUS, y: ELF_BALL_RADIUS }), dogBox);
      }),
  },
];

/** Whether a hazard of this kind can hurt the dog right now. */
function exposed(state: GameState, kind: Hazard['kind']): boolean {
  if (kind === 'fall') return true;
  if (state.grace > 0) return false;
  return kind === 'edge' || !shielded(state.effects);
}

/**
 * Put the dog standing at `x` with the view around it, as after losing a
 * heart: what lies ahead (snowballs, reindeer, elves, icicles, power-ups)
 * is set back to wait for the dog, and running power-ups end.
 */
export function placeDogAt(state: GameState, x: number): void {
  state.dog = dogStandingAt({ x, y: surfaceAt(state.layout, x) ?? GROUND_TOP });
  state.scroll = scrollWithHomeAt(x);
  // Every snowball still ahead of the view comes back, so retrying a stretch
  // from the checkpoint meets the same snowballs again.
  state.snowballs = [];
  // Reindeer ahead have not started running yet.
  state.reindeerTimes = state.reindeerTimes.map((t, i) => (state.layout.reindeer[i]!.x > x ? null : t));
  // Elves ahead have not thrown yet.
  state.elfTimes = state.elfTimes.map((t, i) => (state.layout.elfThrows[i]!.x > x ? null : t));
  // Icicles ahead hang again, ready to drop as before.
  state.icicleDrops = state.icicleDrops.map((d, i) => (state.layout.fallingIcicles[i]!.x > x ? { drop: 0, speed: 0 } : d));
  const ahead = rightEdge(state.scroll);
  state.pendingSnowballs = state.layout.snowballs.filter((sx) => sx > ahead);
  // Power-ups end, and those ahead wait to be picked up again.
  state.effects = [];
  for (const p of state.powerUps) if (p.x > x) p.taken = false;
  // Crumbling branches ahead are whole again.
  state.crumbleTimes = state.crumbleTimes.map((t, i) => (state.layout.crumbles![i]!.x1 > x ? null : t));
  state.spring = null;
}

/** Lose a heart if any hazard hurt the dog. Returns true when that was the last heart. */
function checkHazards(state: GameState, dt: number, previousX: number): boolean {
  state.grace = Math.max(state.grace - dt, 0);
  const dogBox = bodyBox(state.dog.body);
  if (!HAZARDS.some((h) => exposed(state, h.kind) && h.hurts(state, dogBox, previousX))) return false;

  state.hearts = Math.max(state.hearts - 1, 0);
  if (state.hearts === 0) {
    state.phase = 'over';
    state.events.push('heartLost', 'gameOver');
    return true;
  }

  placeDogAt(state, state.latestCheckpoint ?? state.layout.startX);
  state.grace = RESPAWN_GRACE;
  state.events.push('heartLost');
  return false;
}

/**
 * A dog up on a dog walk that runs into a gift box on the plank is knocked
 * off and falls to the snow below. It loses no heart, only the cookies
 * further along the plank.
 */
function knockOffDogWalk(state: GameState): void {
  const { dog, layout } = state;
  if (dog.knockedOff || layout.beamGifts.length === 0) return;
  const feet = dog.body.center.y - dog.body.half.y;
  if (feet < GROUND_TOP + DOG_WALK_HEIGHT - 4) return;
  const dogBox = bodyBox(dog.body);
  if (!layout.beamGifts.some((x) => overlaps(beamGiftBox(x), dogBox))) return;
  dog.knockedOff = true;
  dog.body.grounded = false;
  dog.body.velocity.y = Math.min(dog.body.velocity.y, 0);
  dog.jumpBuffer = 0;
  dog.airJumped = true;
  state.events.push('knockedOff');
}

/** Each reindeer starts running towards the dog as it comes into view. */
function runReindeer(state: GameState, dt: number): void {
  const edge = rightEdge(state.scroll);
  state.layout.reindeer.forEach((r, i) => {
    const time = state.reindeerTimes[i]!;
    if (time === null) {
      if (edge >= r.x) state.reindeerTimes[i] = 0;
    } else {
      state.reindeerTimes[i] = time + dt;
    }
  });
}

/** Each elf throws its snowball once the dog passes the throw's starting point. */
function throwSnowballs(state: GameState, dt: number): void {
  const x = state.dog.body.center.x;
  state.layout.elfThrows.forEach((t, i) => {
    const time = state.elfTimes[i]!;
    if (time === null) {
      if (x >= t.from) state.elfTimes[i] = 0;
    } else if (time < elfFlightTime(t)) {
      state.elfTimes[i] = Math.min(time + dt, elfFlightTime(t));
    }
  });
}

/** How long an elf's snowball is in the air. */
export function elfFlightTime(t: ElfThrow): number {
  return t.far ? ELF_FAR_FLIGHT_TIME : ELF_FLIGHT_TIME;
}

/** Height of the hand an elf throws from: on a snowbank by the course, or far back up the hills. */
export function elfHandHeight(t: ElfThrow): number {
  return t.far ? 300 : 170;
}

/**
 * Where a thrown snowball is `progress` of the way through its flight: from
 * the elf's hand in an arc down to the course.
 */
export function elfBallAt(t: ElfThrow, progress: number): { x: number; y: number } {
  const p = Math.min(Math.max(progress, 0), 1);
  const startY = GROUND_TOP + elfHandHeight(t);
  const endY = GROUND_TOP + ELF_BALL_RADIUS;
  return {
    x: t.elfX + (t.x - t.elfX) * p,
    y: startY + (endY - startY) * p + Math.sin(Math.PI * p) * (t.far ? 300 : 220),
  };
}

/**
 * Whether a dog passing a ring's post goes cleanly through the opening, or
 * over the whole ring. Anything else hits the frame or the post.
 */
function throughRing(dogBox: Aabb): boolean {
  const centre = GROUND_TOP + RING_CENTER_HEIGHT;
  const inside = dogBox.min.y >= centre - RING_INNER_RADIUS - RING_SLACK && dogBox.max.y <= centre + RING_INNER_RADIUS + RING_SLACK;
  const over = dogBox.min.y >= centre + RING_INNER_RADIUS + RING_FRAME;
  return inside || over;
}

/** Let each dropping icicle fall once the dog is close, until it sticks in the snow. */
function dropIcicles(state: GameState, dt: number): void {
  const x = state.dog.body.center.x;
  const floors = icicleFloors(state.layout);
  state.layout.fallingIcicles.forEach((icicle, i) => {
    const d = state.icicleDrops[i]!;
    const fall = icicleFallHeight(icicle, floors[i]!);
    if (!icicle.drops || d.drop >= fall) return;
    if (d.speed === 0 && x < icicle.x - FALLING_ICICLE_DROP_DISTANCE) return;
    d.speed += FALLING_ICICLE_GRAVITY * dt;
    d.drop = Math.min(d.drop + d.speed * dt, fall);
  });
}

/** A single icicle reaches from the eave down to the same low height as the icicle ceilings. */
export const SINGLE_ICICLE_LENGTH = EAVE_BOTTOM - ICICLE_BOTTOM;

/** How far below a shelf's top an icicle hangs from it: the shelf's own thickness. */
export const SHELF_UNDERSIDE = 14;

/** Where an icicle's top is while it hangs: under its eave, or under its shelf. */
export function icicleHang(icicle: FallingIcicle): number {
  return icicle.top === undefined ? GROUND_TOP + EAVE_BOTTOM : icicle.top - SHELF_UNDERSIDE;
}

/**
 * What each icicle would stick into if it dropped: the snow under an eave, or
 * the highest fixed surface below a shelf's icicle (the floor or a lower
 * shelf; crumbling ledges may be gone). With nothing below, it falls out of
 * the world.
 */
export function icicleFloors(layout: CourseLayout): number[] {
  let floors = floorCache.get(layout);
  if (!floors) {
    floors = layout.fallingIcicles.map((icicle) => (icicle.top === undefined ? GROUND_TOP : surfaceBelow(layout, icicle.x, icicleHang(icicle) - SINGLE_ICICLE_LENGTH)));
    floorCache.set(layout, floors);
  }
  return floors;
}
const floorCache = new WeakMap<CourseLayout, number[]>();

/** The highest fixed surface at `x` no higher than `y`, or below the world if there is none. */
function surfaceBelow(layout: CourseLayout, x: number, y: number): number {
  let best = FALL_LIMIT - SINGLE_ICICLE_LENGTH;
  const consider = (h: number) => {
    if (h <= y && h > best) best = h;
  };
  if (layout.ground.some(([a, b]) => x >= a && x <= b)) consider(GROUND_TOP);
  for (const t of layout.tables) if (x >= t.x0 && x <= t.x1) consider(t.top);
  for (const b of [...layout.branches, ...(layout.springs ?? [])]) if (x >= b.x0 && x <= b.x1) consider(b.top);
  return best;
}

/** How far an icicle falls before its tip sticks into what is below, leaving a spike standing. */
function icicleFallHeight(icicle: FallingIcicle, floor: number): number {
  return icicleHang(icicle) - floor - ICICLE_SPIKE_HEIGHT;
}

/** An icicle where it is now: hanging, falling, or standing in the snow as a spike. */
export function fallingIcicleBox(icicle: FallingIcicle, drop: number, floor: number): Aabb {
  const top = icicleHang(icicle) - drop;
  return {
    min: { x: icicle.x - FALLING_ICICLE_HALF_WIDTH, y: Math.max(top - SINGLE_ICICLE_LENGTH, floor) },
    max: { x: icicle.x + FALLING_ICICLE_HALF_WIDTH, y: top },
  };
}

/** The `i`th icicle of a run, where it is now. */
export function icicleBoxNow(state: GameState, i: number): Aabb {
  return fallingIcicleBox(state.layout.fallingIcicles[i]!, state.icicleDrops[i]!.drop, icicleFloors(state.layout)[i]!);
}

/**
 * The course's solids that never move, with the cabin eaves over single
 * icicles: a jump that reaches an eave bumps its head and falls back down.
 */
function fixedSolidsOf(layout: CourseLayout): Solid[] {
  const eaves = layout.fallingIcicles.filter((icicle) => icicle.top === undefined);
  return [...solidsOf(layout), ...eaves.map((icicle): Solid => ({ kind: 'box', box: eaveBox(icicle.x) }))];
}

/** The cabin eave a single icicle hangs from: too high and too wide to clear, so a jump into it bumps and falls back. */
export function eaveBox(x: number): Aabb {
  return {
    min: { x: x - EAVE_HALF_WIDTH, y: GROUND_TOP + EAVE_BOTTOM },
    max: { x: x + EAVE_HALF_WIDTH, y: GROUND_TOP + EAVE_TOP },
  };
}

/**
 * Tip each seesaw the dog has passed the middle of, and set it back once the
 * dog is behind it again (after a respawn). The planks then join the solids.
 */
function tipSeesaws(state: GameState, dt: number): void {
  if (state.layout.seesaws.length === 0) return;
  const x = state.dog.body.center.x;
  state.seesawTimes = state.layout.seesaws.map((x0, i) => {
    const time = state.seesawTimes[i]!;
    if (x < x0) return null;
    if (time !== null) return time + dt;
    return x >= x0 + SEESAW_LENGTH / 2 ? 0 : null;
  });
  state.solids = [
    ...state.fixedSolids,
    ...state.layout.seesaws.map((x0, i): Solid => ({ kind: 'ramp', ramp: seesawRamp(x0, seesawTip(state, i)) })),
  ];
}

/** Whether the dog stands on this branch right now. */
function standsOn(state: GameState, b: { x0: number; x1: number; top: number }): boolean {
  const body = state.dog.body;
  return body.grounded && Math.abs(body.center.y - body.half.y - b.top) < 1 && body.center.x + body.half.x > b.x0 && body.center.x - body.half.x < b.x1;
}

/**
 * Start the clock on each crumbling branch the dog stands on; once it has
 * held for CRUMBLE_DELAY it drops out of the solids. Courses without
 * crumbling branches are left alone.
 */
function crumbleBranches(state: GameState, dt: number): void {
  const crumbles = state.layout.crumbles;
  if (!crumbles || crumbles.length === 0) return;
  state.crumbleTimes = crumbles.map((b, i) => {
    const time = state.crumbleTimes[i] ?? null;
    if (time !== null) return time + dt;
    return standsOn(state, b) ? 0 : null;
  });
  state.solids = [
    ...state.fixedSolids,
    ...state.layout.seesaws.map((x0, i): Solid => ({ kind: 'ramp', ramp: seesawRamp(x0, seesawTip(state, i)) })),
    ...crumbles.filter((_, i) => (state.crumbleTimes[i] ?? 0) < CRUMBLE_DELAY).map((ledge): Solid => ({ kind: 'ledge', ledge })),
  ];
}

/** A jump on a spring: the ground's jump, made stronger. */
const SPRING_JUMP_VELOCITY = JUMP_VELOCITY * SPRING_JUMP_FACTOR;

/**
 * A tap just after a plain spring bounce is still a jump on the spring, as a
 * tap just after running off an edge is still a jump from it (coyote time).
 * The dog moves on as if it had jumped at the bounce, so a late tap never
 * goes higher than one on time.
 */
function jumpAfterBounce(state: GameState, dt: number): void {
  const spring = state.spring;
  if (!spring) return;
  spring.time += dt;
  const dog = state.dog;
  if (dog.jumpBuffer > 0 && !spring.jumped && spring.time <= COYOTE_TIME) {
    dog.body.velocity.y = SPRING_JUMP_VELOCITY - GRAVITY * spring.time;
    spring.jumped = true;
    dog.jumpBuffer = 0;
  }
}

/**
 * Landing on a spring flings the dog straight back up: a spring jump if the
 * player tapped just before landing (the jump buffer), else a plain bounce.
 * The bounce is a landing, so the double jump is there again.
 */
function bounceOnSprings(state: GameState, wasGrounded: boolean): void {
  const springs = state.layout.springs;
  if (!springs || springs.length === 0 || wasGrounded || !state.dog.body.grounded) return;
  const index = springs.findIndex((b) => standsOn(state, b));
  if (index < 0) return;
  const dog = state.dog;
  const jumped = dog.jumpBuffer > 0;
  dog.body.velocity.y = jumped ? SPRING_JUMP_VELOCITY : SPRING_BOUNCE_VELOCITY;
  dog.body.grounded = false;
  dog.jumpBuffer = 0;
  dog.coyote = 0;
  state.spring = { index, time: 0, jumped };
  state.events.push('spring');
}

/** How far seesaw `i` has tipped, from 0 (resting on its near end) to 1 (on its far end). */
export function seesawTip(state: GameState, i: number): number {
  const time = state.seesawTimes[i];
  if (time === null || time === undefined) return 0;
  return Math.min(Math.max((time - SEESAW_TIP_DELAY) / SEESAW_TIP_TIME, 0), 1);
}

function collectCookies(state: GameState): void {
  const dogBox = bodyBox(state.dog.body);
  // A magnet reaches treats further away.
  const reach = COOKIE_RADIUS + extraReach(state.effects);
  for (const cookie of state.cookies) {
    if (cookie.taken) continue;
    const r = cookie.value > 1 ? reach + COOKIE_RADIUS * (PRIZE_SCALE - 1) : reach;
    const box = aabbFromCenter(cookie, { x: r, y: r });
    if (overlaps(box, dogBox)) {
      cookie.taken = true;
      state.gingerbread += cookie.value;
      state.events.push(cookie.value > 1 ? 'prize' : 'cookie');
    }
  }
}

/** Running into a power-up starts its effect. */
function collectPowerUps(state: GameState): void {
  if (state.powerUps.length === 0) return;
  const dogBox = bodyBox(state.dog.body);
  for (const p of state.powerUps) {
    if (p.taken || !overlaps(aabbFromCenter(p, { x: POWER_UP_RADIUS, y: POWER_UP_RADIUS }), dogBox)) continue;
    p.taken = true;
    state.effects = startEffect(state.effects, p.kind);
    state.events.push('powerUp');
  }
}

/** A heart gives back a lost one. With all of them left there is nothing to give back, so it stays for later. */
function collectHearts(state: GameState): void {
  const dogBox = bodyBox(state.dog.body);
  state.layout.hearts?.forEach((h, i) => {
    if (state.heartsTaken[i] || state.hearts >= STARTING_HEARTS) return;
    if (!overlaps(aabbFromCenter(h, { x: HEART_RADIUS, y: HEART_RADIUS }), dogBox)) return;
    state.heartsTaken[i] = true;
    state.hearts++;
    state.events.push('heart');
  });
}

function checkFinish(state: GameState): void {
  if (state.dog.body.center.x >= state.layout.finishX) {
    state.dog.jumpBuffer = 0;
    state.phase = 'finished';
    state.events.push('finish');
  }
}
