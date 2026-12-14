// The dog: jumping, running with the scroll and catching up after a stop.

import {
  CRAWL_HALF_HEIGHT,
  CRAWL_LOOKAHEAD,
  GROUND_TOP,
  AIR_JUMP_LATEST_FALL,
  AIR_JUMP_VELOCITY,
  CATCH_UP_GAIN,
  COYOTE_TIME,
  DOG_HALF_SIZE,
  GRAVITY,
  HOME_FROM_LEFT_EDGE,
  JUMP_VELOCITY,
  MAX_CATCH_UP_SPEED,
  WORLD_WIDTH,
  GUST_SHARE,
  ICE_FRICTION,
  ICE_JUMP_SHARE,
  ICE_SLOWEST,
  WEAVE_RECOVERY,
  WEAVE_SLOWEST,
} from './constants.ts';
import { within } from './course.ts';
import { type Body, type Solid, type Vec2, step } from './physics.ts';

export interface Dog {
  body: Body;
  /** Time left in which a jump still counts as from the ground. */
  coyote: number;
  /** Time left in which a recent jump press is still waiting to fire. */
  jumpBuffer: number;
  /** The dog tried to run forward this frame and an obstacle stopped it. */
  blocked: boolean;
  /** Slope underfoot in radians, or null in the air. The picture tilts to it. */
  groundAngle: number | null;
  /** The second jump of this jump has been used; it comes back on landing. */
  airJumped: boolean;
  /**
   * Flung up by a spring and not landed since. In such a flight the second
   * jump waits until the dog has slowed to it (so it never cuts a boost
   * short) and still works however fast the dog falls.
   */
  springFlight: boolean;
  /** A triple jump power-up is running: a third jump in the air is allowed. */
  canTripleJump: boolean;
  /** The third jump of this jump has been used; it comes back on landing. */
  tripleJumped: boolean;
  /** Low down, crawling through a tunnel; jumps wait until it is out. */
  crawling: boolean;
  /** Sliding on ice at `slideSpeed`, not running. */
  sliding: boolean;
  slideSpeed: number;
  /** Knocked off a dog walk: falling through the plank to the snow below. */
  knockedOff: boolean;
}

/** The parts of the course that change how the dog moves. */
export interface Terrain {
  tunnels?: readonly CrawlZone[];
  /** Icy stretches as [from x, to x]. */
  ice?: readonly [number, number][];
  /** Gusts of headwind as [from x, to x]. */
  gusts?: readonly [number, number][];
  /** Rows of weave poles. */
  weaves?: readonly { x0: number; x1: number }[];
}

/**
 * How fast the dog moves forward on the terrain it is on: the course speed,
 * or less while it slides on ice, is held back by a gust in the air, or
 * winds through weave poles. The view slows down with it, so the dog keeps
 * its place on the screen and runs on normally afterwards, without having
 * to catch up.
 */
export function paceOf(dog: Dog, speed: number, terrain: Terrain = {}): number {
  const x = dog.body.center.x;
  let pace = speed;
  if (dog.sliding) pace = Math.min(pace, dog.slideSpeed);
  if (!dog.body.grounded && within(terrain.gusts ?? [], x)) pace = Math.min(pace, speed * GUST_SHARE);
  for (const w of terrain.weaves ?? []) {
    if (x < w.x0 || x > w.x1 + WEAVE_RECOVERY) continue;
    // Slower pole by pole, then quickly back up to speed past the last one.
    const share = x <= w.x1 ? (x - w.x0) / (w.x1 - w.x0) : 1 - (x - w.x1) / WEAVE_RECOVERY;
    pace = Math.min(pace, speed * (1 - (1 - WEAVE_SLOWEST) * share));
  }
  return pace;
}

/** How far below and above a floating tunnel's floor the paws may be to slip into its mouth. */
const MOUTH_BELOW = 50;
const MOUTH_ABOVE = 85;

/** A stretch of the course the dog crawls through, from x0 to x1. */
export interface CrawlZone {
  x0: number;
  x1: number;
  /** Height of the tunnel floor above the ground. */
  base?: number;
}

export function dogStandingAt(feet: Vec2): Dog {
  return {
    body: {
      center: { x: feet.x, y: feet.y + DOG_HALF_SIZE.y },
      half: { x: DOG_HALF_SIZE.x, y: DOG_HALF_SIZE.y },
      velocity: { x: 0, y: 0 },
      grounded: true,
    },
    coyote: COYOTE_TIME,
    jumpBuffer: 0,
    blocked: false,
    groundAngle: 0,
    airJumped: false,
    springFlight: false,
    canTripleJump: false,
    tripleJumped: false,
    crawling: false,
    sliding: false,
    slideSpeed: 0,
    knockedOff: false,
  };
}

/** Left edge of the view whose centre is at world x `scroll`. */
export function leftEdge(scroll: number): number {
  return scroll - WORLD_WIDTH / 2;
}

export function rightEdge(scroll: number): number {
  return scroll + WORLD_WIDTH / 2;
}

/** Where the dog normally runs, in world x, for the view at `scroll`. */
export function homeX(scroll: number): number {
  return leftEdge(scroll) + HOME_FROM_LEFT_EDGE;
}

/** The scroll position that puts the dog's home at world `x`. */
export function scrollWithHomeAt(x: number): number {
  return x - HOME_FROM_LEFT_EDGE + WORLD_WIDTH / 2;
}

/**
 * Run, jump and collide for one frame. `scroll` is the view position after
 * this frame's scrolling, and `speed` the course speed.
 */
export function moveDog(
  dog: Dog,
  scroll: number,
  speed: number,
  solids: readonly Solid[],
  dt: number,
  terrain: Terrain = {},
): void {
  // The view has already moved this frame, so `behind` includes this frame's
  // scroll distance. Never run past home: at home the dog keeps pace.
  const behind = homeX(scroll) - dog.body.center.x;
  const catchUp = Math.min(Math.max(behind * CATCH_UP_GAIN, 0), MAX_CATCH_UP_SPEED);
  const toHome = Math.max(behind / dt, 0);
  const running = Math.min(paceOf(dog, speed, terrain) + catchUp, toHome);
  dog.body.velocity.x = running;

  crawl(dog, terrain.tunnels ?? []);
  slide(dog, terrain.ice ?? [], speed, running, dt);
  dog.body.velocity.x = Math.min(dog.body.velocity.x, paceOf(dog, speed, terrain) + catchUp, toHome);

  if (dog.crawling) {
    // No room to jump inside a tunnel.
    dog.jumpBuffer = 0;
  } else if (dog.jumpBuffer > 0 && (dog.body.grounded || dog.coyote > 0)) {
    // Ice gives no grip, so a jump from it stays low.
    dog.body.velocity.y = dog.sliding ? JUMP_VELOCITY * ICE_JUMP_SHARE : JUMP_VELOCITY;
    dog.body.grounded = false;
    dog.jumpBuffer = 0;
    dog.coyote = 0;
  } else if (dog.jumpBuffer > 0 && !dog.airJumped && airJumpAllowed(dog)) {
    // A second tap in the air jumps again from where the dog is.
    dog.body.velocity.y = AIR_JUMP_VELOCITY;
    dog.airJumped = true;
    dog.jumpBuffer = 0;
  } else if (dog.jumpBuffer > 0 && dog.canTripleJump && !dog.tripleJumped && airJumpAllowed(dog)) {
    // With a triple jump power-up, a third tap jumps once more, as high as the second.
    dog.body.velocity.y = AIR_JUMP_VELOCITY;
    dog.tripleJumped = true;
    dog.jumpBuffer = 0;
  }

  // A dog knocked off a dog walk falls through its plank, the only level ramp.
  const outcome = step(dog.body, dog.knockedOff ? solids.filter((s) => !isPlank(s)) : solids, GRAVITY, dt);
  if (dog.knockedOff && dog.body.grounded) dog.knockedOff = false;
  dog.blocked = outcome.blocked;
  dog.groundAngle = outcome.groundAngle;

  dog.coyote = dog.body.grounded ? COYOTE_TIME : Math.max(dog.coyote - dt, 0);
  if (dog.body.grounded) {
    dog.airJumped = false;
    dog.springFlight = false;
    dog.tripleJumped = false;
  }
  dog.jumpBuffer = Math.max(dog.jumpBuffer - dt, 0);
}

/** Whether a jump in the air may fire now: not once the dog falls fast, except in a spring flight. */
function airJumpAllowed(dog: Dog): boolean {
  const vy = dog.body.velocity.y;
  return dog.springFlight ? vy <= AIR_JUMP_VELOCITY : vy > -AIR_JUMP_LATEST_FALL;
}

function isPlank(solid: Solid): boolean {
  return solid.kind === 'ramp' && solid.ramp.start.y === solid.ramp.end.y;
}

/**
 * Slide while on the ice: the dog keeps the speed it came with and slows
 * down, but never below a share of the course speed. Down a slope it keeps
 * full speed. In the air it keeps sliding speed until it lands.
 */
function slide(dog: Dog, ice: readonly [number, number][], speed: number, running: number, dt: number): void {
  const onIce = dog.body.grounded && within(ice, dog.body.center.x);
  if (onIce) {
    if (!dog.sliding) dog.slideSpeed = running;
    dog.sliding = true;
    const downhill = (dog.groundAngle ?? 0) < -0.05;
    dog.slideSpeed = downhill ? Math.max(dog.slideSpeed, speed) : Math.max(dog.slideSpeed - ICE_FRICTION * dt, speed * ICE_SLOWEST);
  } else if (dog.body.grounded) {
    dog.sliding = false;
  }
}

/**
 * Drop to a crawl at a tunnel mouth and stand up again past its end. Only a
 * dog running on the ground crawls in: one arriving in the air hits the
 * tunnel's front, and one on top of the tunnel just runs along it.
 */
function crawl(dog: Dog, tunnels: readonly CrawlZone[]): void {
  const { body } = dog;
  const feet = body.center.y - body.half.y;
  const zone = tunnels.find(
    (t) => body.center.x + body.half.x + CRAWL_LOOKAHEAD >= t.x0 && body.center.x - body.half.x <= t.x1,
  );
  const inZone = zone !== undefined;
  if (zone && !dog.crawling) {
    const floor = GROUND_TOP + (zone.base ?? 0);
    // A tunnel on the snow takes a dog running on the ground. A floating one
    // takes a dog meeting its mouth at about the floor's height, in a jump.
    const atMouth = body.center.x - body.half.x < zone.x0;
    const entering = zone.base
      ? atMouth && feet >= floor - MOUTH_BELOW && feet <= floor + MOUTH_ABOVE
      : body.grounded && Math.abs(feet - floor) <= 1;
    if (entering) {
      dog.crawling = true;
      body.half.y = CRAWL_HALF_HEIGHT;
      body.center.y = floor + body.half.y;
      body.velocity.y = Math.max(body.velocity.y, 0);
      body.grounded = true;
    }
  } else if (!inZone && dog.crawling) {
    dog.crawling = false;
    body.half.y = DOG_HALF_SIZE.y;
    body.center.y = feet + body.half.y;
  }
}
