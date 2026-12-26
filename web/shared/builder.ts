// The builder that lays the courses out, obstacle by obstacle, with the
// cookies that go with each.

import type { EffectKind } from './effects.ts';
import {
  SNOWMAN_HEIGHT,
  SNOWMAN_WIDTH,
  RING_CENTER_HEIGHT,
  SEESAW_LENGTH,
  TUNNEL_HEIGHT,
  GROUND_TOP,
  DOG_HALF_SIZE,
  DOOR_ONE_SPEED,
  GRAVITY,
  JUMP_VELOCITY,
  HURDLE_WIDTH,
  WORLD_WIDTH,
  DOG_WALK_HEIGHT,
  DOG_WALK_RAMP,
  BEAM_GIFT_PAIR,
  WEAVE_POLE_SPACING,
  REINDEER_START_AHEAD,
  REINDEER_WIDTH,
  ELF_FAR_FLIGHT_TIME,
  ELF_FLIGHT_TIME,
  PRIZE_VALUE,
} from './constants.ts';
import { type AFrame, type Branch, type BranchShape, type CourseLayout, type RoofHouse, aframeApex, snowPileParts } from './course.ts';
import type { Vec2 } from './physics.ts';

/** How high a heart hangs: out of reach of one jump, well within a double. */
const HEART_LIFT = 285;
/** How far past its checkpoint a heart hangs: far enough to catch when starting again from the flag. */
const HEART_PAST_CHECKPOINT = 220;

/** Cookies inside a tunnel float this low, where only a crawling dog reaches them. */
const TUNNEL_COOKIE_LIFT = 22;

/*
 * Cookie heights above the surface below them. Most are placed off the path a
 * dog takes anyway, so collecting them takes a jump of its own:
 *
 * - WALK: the dog runs into it (few of these).
 * - JUMP: needs a jump of its own.
 * - HIGH: needs a full, well-timed jump.
 * - DOUBLE: above the top of a single jump, so it needs the second jump.
 */
const WALK = 60;
const JUMP = 190;
const HIGH = 235;
const DOUBLE = 300;
/** Treats this high above the snow are out of a double jump's reach, but not a triple jump's. */
const TRIPLE = 420;

/**
 * Small groups of cookies, as offsets from a point on the surface: how far
 * along and how high above it each cookie floats. Each asks for a different
 * jump: a single one, a stack for the second jump, an arc to jump through,
 * a line rising or falling with the jump, a row to run or hop along.
 */
const SHAPES = {
  single: [[0, JUMP + 20]],
  stack: [[0, JUMP], [0, DOUBLE + 10]],
  tower: [[0, WALK], [0, JUMP - 10], [0, DOUBLE + 10]],
  arc: [[-70, 170], [0, HIGH], [70, 170]],
  wideArc: [[-120, 110], [-60, 190], [0, HIGH], [60, 190], [120, 110]],
  rise: [[-90, WALK + 30], [0, JUMP - 30], [90, HIGH + 10]],
  fall: [[-90, HIGH + 10], [0, JUMP - 30], [90, WALK + 30]],
  vee: [[-70, HIGH], [0, JUMP - 60], [70, HIGH]],
  rowLow: [[-90, WALK], [0, WALK], [90, WALK]],
  rowHigh: [[-60, JUMP], [0, JUMP], [60, JUMP]],
  pairHigh: [[-35, DOUBLE], [35, DOUBLE]],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;
type ShapeName = keyof typeof SHAPES;

/** How far a chimney stands up from its roof. */
const CHIMNEY_HEIGHT = 55;

/** No cookie is closer than this to the start. */
const EMPTY_START = 300;

/** The first door whose cookies are laid out in the varied shapes; earlier doors keep their layouts for fair leaderboards. */
const FIRST_VARIED_DOOR = 12;

/** A cookie past a raised obstacle floats this high above its top: out of reach from the ground. */
const RAISED_COOKIE_LIFT = 285;

/** How far before its starting point a snowball meets a dog running at door speed. */
const SNOWBALL_MEETS_DOG = 390;

/** How much wider than a single jump carries a wide gap is. */
const WIDE_GAP_EXTRA = 30;

/** About how many of the single icicles drop, when a course leaves it to chance. */
const DROP_SHARE = 2 / 3;

/** A seesaw's cookie: a single jump reaches it only from the plank's high point. */
const SEESAW_COOKIE_HEIGHT = 320;

/** Sky cookies float above the top of a single jump, so they need the second jump. */
const SKY_COOKIE_LIFT = DOUBLE - 10;
/** Lakes (Winter Summit): the shore before the water, with its flag, and the far shore after it. */
const SHORE = 700;
const FAR_SHORE = 900;
/** How far after a lake's flag its climb starts: room for the jump onto it. */
const CLIMB_FROM_FLAG = 250;
/** The gap between one step of a climb and the next. */
const CLIMB_GAP = 90;
/** How high a spring step climbs: a plain bounce reaches about 250 px above the spring. */
const SPRING_STEP = 200;
/** The middle path's branches and the jumps between them. */
const PATH_LENGTH = 300;
const PATH_GAP = 150;
/**
 * The summit jump. The launching spring is long, so a double jump off the
 * last crumbling branch still lands on it, and deeper below the reward
 * ledge than a spring jump reaches (about 514 px): only a spring jump and a
 * double jump get there, from anywhere on the spring.
 */
const SUMMIT_SPRING_LENGTH = 260;
const SUMMIT_SPRING_DROP = 520;
/** From the spring's far end to the reward ledge. */
const SUMMIT_GAP = 120;
const REWARD_LENGTH = 520;

/** A small seeded random source, so a course is the same on every build. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Lays a course out left to right from a cursor. */
export class Builder {
  x = -600;
  layout: CourseLayout = {
    ground: [],
    hurdles: [],
    snowmen: [],
    branches: [],
    tunnels: [],
    rings: [],
    seesaws: [],
    fallingIcicles: [],
    tables: [],
    aframes: [],
    cookies: [],
    checkpoints: [],
    snowballs: [],
    dogWalks: [],
    beamGifts: [],
    weaves: [],
    ice: [],
    snowPiles: [],
    elfThrows: [],
    reindeer: [],
    gusts: [],
    startX: 0,
    finishX: 0,
  };
  private random: () => number;
  /**
   * A second random source for the varied cookie shapes, so the doors laid
   * out before them draw the same numbers from `random` as they always have.
   */
  private variety: () => number;
  private readonly varied: boolean;
  /** How many gift mountains the course has had, from a random first shape. */
  private mountains: number | undefined;

  /** The door's fixed speed, which decides how far a jump carries. */
  private readonly speed: number;

  /** `seed` varies where the cookies go; each door uses its own, its day. */
  constructor(seed = 1, speed = DOOR_ONE_SPEED) {
    this.random = seeded(seed);
    this.variety = seeded(seed * 7_919 + 17);
    this.varied = seed >= FIRST_VARIED_DOOR;
    this.speed = speed;
  }

  /**
   * Start drawing from fresh random sources, as a new builder with `seed`
   * would. A course made of pieces each with its own seed calls this before
   * every piece, so re-rolling one piece leaves the others as they were.
   * Calendar doors never call it.
   */
  reseed(seed: number): void {
    this.random = seeded(seed);
    this.variety = seeded(seed * 7_919 + 17);
  }

  /** A group of cookies in `shape` around `x`, measured from the surface at `base`. */
  private shape(name: ShapeName, x: number, base: number): void {
    for (const [dx, lift] of SHAPES[name]) this.cookie(x + dx, base + lift);
  }

  /**
   * On the varied doors, one of `base` and `extra` picked at random; on the
   * earlier doors always `base`, so their layouts stay as they were.
   */
  private vary<T>(base: T, extra: readonly T[]): T {
    if (!this.varied) return base;
    const options = [base, ...extra];
    return options[Math.floor(this.variety() * options.length)]!;
  }

  ground(length: number): void {
    const end = this.x + length;
    const last = this.layout.ground.at(-1);
    if (last && Math.abs(last[1] - this.x) < 0.01) {
      last[1] = end;
    } else {
      this.layout.ground.push([this.x, end]);
    }
    this.x = end;
  }

  cookie(x: number, y: number): void {
    this.layout.cookies.push({ x, y });
  }

  /**
   * A power-up on its own stretch of snow, at the height the dog runs past,
   * so running on picks it up. Jumping over it misses it.
   */
  powerUp(kind: EffectKind, length = 300): void {
    (this.layout.powerUps ??= []).push({ x: this.x + length / 2, y: GROUND_TOP + WALK, kind });
    this.ground(length);
  }

  /**
   * Flat ground with treats so high up that only a triple jump reaches them:
   * arcs of three, well above where a double jump gets to. The ground below
   * is easy, so a run without the power-up just runs on.
   */
  sky(length: number): void {
    const start = this.x;
    for (let x = start + 300; x < start + length - 200; x += 600) {
      this.cookie(x - 70, GROUND_TOP + TRIPLE - 20);
      this.cookie(x, GROUND_TOP + TRIPLE);
      this.cookie(x + 70, GROUND_TOP + TRIPLE - 20);
    }
    this.ground(length);
  }

  /**
   * Flat snowy ground, optionally with cookies along it in small groups at
   * varied heights: one to jump for, a pair stacked for a double jump, an arc
   * to jump through, now and then an easy one, or a quiet stretch.
   */
  flat(length: number, cookies: boolean): void {
    const start = this.x;
    if (cookies) {
      for (let x = start + 180; x < start + length - 120; x += 380) {
        const roll = this.random();
        const lift = roll < 0.3 ? this.random() * 40 : 0;
        if (this.varied && this.variety() < 0.6) {
          // A shape of its own, or now and then nothing at all.
          const name = this.vary<ShapeName | 'none'>('none', ['single', 'stack', 'tower', 'arc', 'wideArc', 'rise', 'fall', 'vee', 'rowLow', 'rowHigh', 'pairHigh']);
          if (name !== 'none') this.shape(name, x, GROUND_TOP);
        } else if (roll < 0.3) {
          this.cookie(x, GROUND_TOP + JUMP + lift);
        } else if (roll < 0.5) {
          this.cookie(x, GROUND_TOP + JUMP);
          this.cookie(x, GROUND_TOP + DOUBLE + 10);
        } else if (roll < 0.75) {
          this.cookie(x - 70, GROUND_TOP + 170);
          this.cookie(x, GROUND_TOP + HIGH);
          this.cookie(x + 70, GROUND_TOP + 170);
        } else if (roll < 0.87) {
          this.cookie(x, GROUND_TOP + WALK);
        }
      }
    }
    this.ground(length);
  }

  /**
   * Snowy spruce branches in the air, in one of several shapes, with their
   * cookies up on or above the branches. Running along the ground underneath
   * is always safe too; the cookies are the reason to climb. Without a shape
   * named, the door's random source picks one, so courses vary.
   *
   * - climb: a low branch, then a higher one beyond it
   * - descend: a high one first, for the second jump, then a lower one
   * - ladder: three branches stepping up, cookies at the very top
   * - long: one long low branch with a row of cookies along it
   * - bridge: a long branch over a gap, which can also be jumped below it
   */
  branches(shape?: BranchShape): void {
    const shapes: BranchShape[] = ['climb', 'descend', 'ladder', 'long', 'bridge'];
    const chosen = shape ?? shapes[Math.floor(this.random() * shapes.length)]!;
    const x0 = this.x + 150;
    const add = (from: number, length: number, height: number): Branch => {
      const branch = { x0: from, x1: from + length, top: GROUND_TOP + height };
      this.layout.branches.push(branch);
      return branch;
    };
    let end: number;
    if (chosen === 'climb') {
      const low = add(x0, 260, 140);
      const high = add(x0 + 340, 260, 260);
      this.cookie(low.x0 + 130, low.top + WALK);
      this.cookie(high.x0 + 70, high.top + WALK);
      this.cookie(high.x0 + 190, high.top + WALK);
      end = high.x1;
    } else if (chosen === 'descend') {
      const high = add(x0 + 60, 280, 250);
      const low = add(x0 + 420, 280, 130);
      this.cookie(high.x0 + 90, high.top + WALK);
      this.cookie(high.x0 + 200, high.top + WALK);
      this.cookie(low.x0 + 140, low.top + JUMP);
      end = low.x1;
    } else if (chosen === 'ladder') {
      add(x0, 200, 130);
      add(x0 + 250, 200, 235);
      const top = add(x0 + 500, 240, 335);
      this.cookie(top.x0 + 60, top.top + WALK);
      this.cookie(top.x0 + 180, top.top + WALK);
      this.cookie(top.x0 + 120, top.top + JUMP);
      end = top.x1;
    } else if (chosen === 'long') {
      const long = add(x0, 720, 150);
      for (let x = long.x0 + 100; x < long.x1 - 60; x += 130) this.cookie(x, long.top + WALK);
      this.cookie(long.x0 + 360, long.top + JUMP + 40);
      end = long.x1;
    } else {
      const bridge = add(x0, 560, 150);
      this.cookie(bridge.x0 + 140, bridge.top + WALK);
      this.cookie(bridge.x0 + 280, bridge.top + WALK);
      this.cookie(bridge.x0 + 420, bridge.top + WALK);
      // The gap under the middle of the bridge.
      this.ground(x0 + 220 - this.x);
      this.x += 120;
      end = bridge.x1;
    }
    const last = this.layout.branches.at(-1)!;
    this.maybeRaisedCookie(last.x1, last.top - GROUND_TOP);
    this.ground(end - this.x + 300);
  }

  /**
   * A high arc of cookies under the northern lights, reached only by jumping
   * from something raised and taking the second jump at the top: from a
   * spruce branch, or from the raised end of a seesaw.
   */
  auroraArc(from: 'branch' | 'seesaw'): void {
    const heights = [70, 120, 145, 120, 70];
    if (from === 'branch') {
      const branch = { x0: this.x + 150, x1: this.x + 450, top: GROUND_TOP + 150 };
      this.layout.branches.push(branch);
      this.cookie(branch.x0 + 60, branch.top + WALK);
      heights.forEach((h, i) => this.cookie(branch.x0 + 140 + i * 60, branch.top + DOUBLE + h - 160));
      this.ground(branch.x1 - this.x + 350);
      return;
    }
    const x0 = this.x + 150;
    this.layout.seesaws.push(x0);
    heights.forEach((h, i) => this.cookie(x0 + 300 + i * 60, GROUND_TOP + SEESAW_COOKIE_HEIGHT + h - 135));
    this.ground(x0 + SEESAW_LENGTH - this.x + 450);
  }

  /** Flat ground with two cookies so high in the air that only a second jump reaches them. */
  skyCookies(length: number): void {
    const middle = this.x + length / 2;
    this.cookie(middle - 60, GROUND_TOP + SKY_COOKIE_LIFT);
    this.cookie(middle + 60, GROUND_TOP + SKY_COOKIE_LIFT);
    this.ground(length);
  }

  /**
   * Snowballs rolling in one after another, `gaps` apart. Close together a
   * single jump clears two; further apart each needs its own jump.
   */
  snowballs(gaps: number[]): void {
    let x = this.x + 900;
    const balls = [x];
    for (const gap of gaps) {
      x += gap;
      balls.push(x);
    }
    this.layout.snowballs.push(...balls);
    // Each ball meets the dog about this far before where it appears.
    const meets = balls.map((ball) => ball - SNOWBALL_MEETS_DOG);
    // A cookie a little before or past where the first ball arrives, so it
    // takes a jump of its own while keeping clear of the ball; and between
    // balls far enough apart, one low down for staying on the ground.
    const first = meets[0]!;
    if (this.pick(['early', 'late']) === 'early') this.cookie(first - 230, GROUND_TOP + HIGH);
    else this.cookie(first + 260, GROUND_TOP + JUMP);
    for (let i = 1; i < meets.length; i++) {
      if (balls[i]! - balls[i - 1]! >= 400) this.cookie((meets[i - 1]! + meets[i]!) / 2, GROUND_TOP + WALK);
    }
    this.ground(x - this.x + 200);
  }

  /**
   * A tunnel the dog crawls through by itself. Its cookies are either inside,
   * for a dog that crawls, or on top, for one that jumps up onto it in time;
   * the player has to spot which and choose. There is no jumping inside, so
   * whatever comes right after the far end needs a quick jump.
   */
  tunnel(length = 360, after = 300, cookies: 'inside' | 'top' = 'inside'): void {
    const x0 = this.x + 250;
    const x1 = x0 + length;
    this.layout.tunnels.push({ x0, x1 });
    const lift = cookies === 'inside' ? TUNNEL_COOKIE_LIFT : TUNNEL_HEIGHT + WALK;
    for (let x = x0 + 80; x < x1 - 40; x += 110) this.cookie(x, GROUND_TOP + lift);
    // Now and then one more just before the mouth or just after the far end.
    const extra = cookies === 'inside' ? this.vary<'none' | 'mouth' | 'out'>('none', ['mouth', 'out']) : 'none';
    if (extra === 'mouth') this.cookie(x0 - 110, GROUND_TOP + JUMP);
    if (extra === 'out' && after >= 250) this.cookie(x1 + 140, GROUND_TOP + JUMP + 20);
    this.ground(x1 - this.x + after);
  }

  /**
   * A tunnel floating in the air. The dog has to jump so that it meets the
   * mouth at the right height to slip in; too high it lands on the roof, too
   * low it bumps off and runs on underneath. Either way only the cookies
   * inside are lost. `height` above a single jump needs the second jump.
   */
  floatingTunnel(height = 140, length = 360): void {
    const x0 = this.x + 400;
    const x1 = x0 + length;
    this.layout.tunnels.push({ x0, x1, base: height });
    for (let x = x0 + 80; x < x1 - 40; x += 110) this.cookie(x, GROUND_TOP + height + TUNNEL_COOKIE_LIFT);
    this.ground(x1 - this.x + 300);
  }

  /**
   * A ring on a post to jump through, with a cookie in its middle. The dog
   * has to be inside the opening as it goes through: the top of a jump is
   * the place, so the take-off has to be timed.
   */
  ring(): void {
    const x = this.x + 260;
    this.layout.rings.push(x);
    this.cookie(x, GROUND_TOP + RING_CENTER_HEIGHT);
    // Sometimes more cookies along the jump through it, before or after the ring.
    const trail = this.vary<'none' | 'before' | 'after' | 'both'>('none', ['before', 'after', 'both']);
    if (trail === 'before' || trail === 'both') this.cookie(x - 100, GROUND_TOP + RING_CENTER_HEIGHT - 45);
    if (trail === 'after' || trail === 'both') this.cookie(x + 100, GROUND_TOP + RING_CENTER_HEIGHT - 45);
    this.ground(500);
  }

  /**
   * A gap too wide for a single jump at this door's speed: only the second
   * jump carries the dog across. A cookie floats high over the middle.
   */
  wideGap(): void {
    const singleJump = (this.speed * 2 * JUMP_VELOCITY) / GRAVITY + 2 * DOG_HALF_SIZE.x;
    const width = Math.ceil(singleJump + WIDE_GAP_EXTRA);
    const spot = this.vary<'top' | 'pair' | 'climb'>('top', ['pair', 'climb']);
    if (spot === 'top') this.cookie(this.x + width / 2, GROUND_TOP + DOUBLE);
    else if (spot === 'pair') this.shape('pairHigh', this.x + width / 2, GROUND_TOP);
    else this.shape('rise', this.x + width / 2, GROUND_TOP + 60);
    this.x += width;
  }

  /**
   * A single icicle over the snow. One that drops falls well ahead of the dog
   * and sticks up as a spike to jump over; one that stays hanging must be
   * passed under without a jump. Which it is the player has to see in time;
   * without `drops` given, the course's random source decides.
   */
  fallingIcicle(drops?: boolean): void {
    this.icicleRow([drops ?? this.random() < DROP_SHARE]);
    this.ground(240);
  }

  /**
   * Single icicles one after another, each dropping or staying hanging as
   * given, or for a number of them, as the course's random source decides. Every one has the same low cookie just before it, so the cookies
   * give nothing away: the player has to watch the icicles.
   */
  icicleRow(drops: boolean[] | number): void {
    const which = typeof drops === 'number' ? Array.from({ length: drops }, () => this.random() < DROP_SHARE) : drops;
    for (const falls of which) {
      const x = this.x + 330;
      this.layout.fallingIcicles.push({ x, drops: falls });
      this.cookie(x - 140, GROUND_TOP + WALK);
      this.ground(340);
    }
    this.ground(220);
  }

  /**
   * A seesaw. The dog runs up the plank, and a moment after it passes the
   * middle the plank tips down. A jump right then starts high; a late one
   * starts from near the snow. What follows is made for the high start:
   *
   * - cookie: one in the air that a single jump reaches only from the top,
   *   and a late jump only with the second jump
   * - branch: a high branch with cookies, reached in one jump only from the top
   * - none: just the seesaw
   */
  seesaw(then: 'cookie' | 'branch' | 'none' = 'cookie'): void {
    const x0 = this.x + 150;
    this.layout.seesaws.push(x0);
    if (then === 'cookie') {
      const spot = this.vary<'one' | 'pair' | 'arc'>('one', ['pair', 'arc']);
      if (spot === 'one') this.cookie(x0 + 380, GROUND_TOP + SEESAW_COOKIE_HEIGHT);
      else if (spot === 'pair') {
        this.cookie(x0 + 340, GROUND_TOP + SEESAW_COOKIE_HEIGHT);
        this.cookie(x0 + 420, GROUND_TOP + SEESAW_COOKIE_HEIGHT);
      } else {
        this.cookie(x0 + 320, GROUND_TOP + SEESAW_COOKIE_HEIGHT - 50);
        this.cookie(x0 + 380, GROUND_TOP + SEESAW_COOKIE_HEIGHT);
        this.cookie(x0 + 440, GROUND_TOP + SEESAW_COOKIE_HEIGHT - 50);
      }
    }
    if (then === 'branch') {
      const branch = { x0: x0 + 400, x1: x0 + 700, top: GROUND_TOP + 260 };
      this.layout.branches.push(branch);
      for (let x = branch.x0 + 80; x < branch.x1 - 40; x += 100) this.cookie(x, branch.top + WALK);
      this.ground(branch.x1 - this.x + 300);
      return;
    }
    this.ground(x0 + SEESAW_LENGTH - this.x + 350);
  }

  /**
   * A mountain of gift boxes stepping up to a treasure of cookies, and back
   * down. Each one on a course takes the next of a few shapes, and its
   * cookies sit differently: along the top, over each step, in an arc or a
   * high pair above the summit. Every step up is within one jump.
   */
  giftMountain(): void {
    const x0 = this.x + 150;
    const shapes: [number, number][][] = [
      // [width, height] of each step, left to right.
      [[220, 90], [220, 175], [280, 255], [200, 140]],
      [[180, 100], [160, 190], [200, 110], [180, 200], [160, 100]],
      [[160, 70], [160, 140], [160, 210], [240, 280], [180, 150]],
      [[300, 120], [320, 210], [220, 120]],
      [[160, 85], [160, 170], [180, 255], [160, 170], [160, 85]],
    ];
    if (this.mountains === undefined) this.mountains = Math.floor(this.variety() * shapes.length);
    const steps = shapes[this.mountains++ % shapes.length]!;
    let from = x0;
    const boxes = steps.map(([width, height]) => {
      const box = { x0: from, x1: from + width, top: GROUND_TOP + height };
      from += width;
      return box;
    });
    this.layout.tables.push(...boxes);
    const summit = boxes.reduce((a, b) => (b.top > a.top ? b : a));
    const mid = (summit.x0 + summit.x1) / 2;
    const spot = this.pick(['top', 'steps', 'arc', 'high'] as const);
    if (spot === 'top') {
      for (let x = summit.x0 + 40; x < summit.x1 - 20; x += 70) this.cookie(x, summit.top + WALK);
    } else if (spot === 'steps') {
      for (const box of boxes) if (box !== summit) this.cookie((box.x0 + box.x1) / 2, box.top + JUMP);
    } else if (spot === 'arc') {
      this.shape('arc', mid, summit.top);
    } else {
      // A jump carries the dog forward, so the high pair sits towards the far end of the top.
      this.cookie(summit.x0 + 50, summit.top + WALK);
      this.shape('pairHigh', summit.x0 + 150, summit.top - 30);
    }
    this.ground(from - this.x + 450);
  }

  /**
   * A run along the roofs of houses of different heights, with alleys
   * between them to jump across: falling into one costs a heart. Chimneys
   * stand on some roofs to jump over or onto, and snowmen on others. The
   * cookies sit along a roof, in an arc over an alley, or high above a
   * chimney or a snowman for the second jump.
   */
  roofs(houses: RoofHouse[]): void {
    let x = this.x + 150;
    let previousTop = GROUND_TOP;
    for (const house of houses) {
      if (house.alley) {
        this.ground(x - this.x);
        // An arc over the alley, following the jump across, now and then.
        if (this.pick([true, false, false])) {
          this.shape('arc', x + Math.min(house.alley / 2, 70), previousTop);
        }
        this.x += house.alley;
        x += house.alley;
      }
      const top = GROUND_TOP + house.height;
      this.layout.tables.push({ x0: x, x1: x + house.width, top, look: 'house' });
      const mid = x + house.width / 2;
      if (house.on === 'chimney') {
        this.layout.tables.push({ x0: mid - 20, x1: mid + 20, top: top + CHIMNEY_HEIGHT, look: 'chimney' });
      } else if (house.on === 'snowman') {
        this.layout.snowmen.push({ x: mid - SNOWMAN_WIDTH / 2, base: top });
      }
      const spot = this.pick(['row', 'high', 'none'] as const);
      if (spot === 'row') {
        for (let cx = x + 50; cx < x + house.width - 30; cx += 70) {
          if (!house.on || Math.abs(cx - mid) > 90) this.cookie(cx, top + WALK);
        }
      } else if (spot === 'high') {
        // Over the thing on the roof, or high over a bare one for the second jump.
        const lift = house.on === 'chimney' ? CHIMNEY_HEIGHT + JUMP : house.on === 'snowman' ? SNOWMAN_HEIGHT + 150 : DOUBLE - 20;
        this.cookie(mid + 30, top + lift);
      }
      previousTop = top;
      x += house.width;
    }
    this.ground(x - this.x + 300);
  }

  /** A tunnel with a hurdle right after it: the jump has to come the moment the dog is out. */
  tunnelThenHurdle(length = 360): void {
    this.tunnel(length, 0);
    this.hurdle(true);
  }

  /**
   * A snowman to jump over. Its cookie is in a different place each time:
   * high above it for the second jump, just before it for an early jump, or
   * just past it for a late one.
   */
  snowman(): void {
    const x = this.x + 200;
    const mid = x + SNOWMAN_WIDTH / 2;
    this.layout.snowmen.push({ x, base: GROUND_TOP });
    const spot = this.vary(this.pick(['above', 'before', 'after'] as const), ['arc', 'rise', 'fall'] as const);
    if (spot === 'above') this.cookie(mid, GROUND_TOP + SNOWMAN_HEIGHT + 200);
    else if (spot === 'before') this.cookie(mid - 110, GROUND_TOP + HIGH);
    else if (spot === 'after') this.cookie(mid + 130, GROUND_TOP + HIGH);
    else this.shape(spot, mid, GROUND_TOP + 30);
    this.ground(400);
  }

  /**
   * A hurdle whose cookies sit differently each time, so the jump has to be
   * timed differently: high above it for the second jump, before it for an
   * early jump stretched over the bar, past it for a late jump, or one just
   * after the landing for a quick new jump.
   */
  hurdle(afterTunnel = false): void {
    const x = this.x + 200;
    this.layout.hurdles.push(x);
    const mid = x + HURDLE_WIDTH / 2;
    // Right after a tunnel the dog comes out crawling, so the stack, whose top
    // cookie would wait just past the mouth, becomes an arc over the hurdle.
    const extra = afterTunnel ? (['arc', 'arc', 'vee', 'rowLow'] as const) : (['arc', 'stack', 'vee', 'rowLow'] as const);
    const spot = this.vary(this.pick(['above', 'before', 'after', 'landing'] as const), extra);
    if (spot === 'above') this.cookie(mid, GROUND_TOP + DOUBLE);
    else if (spot === 'before') this.cookie(mid - 120, GROUND_TOP + JUMP);
    else if (spot === 'after') this.cookie(mid + 110, GROUND_TOP + HIGH);
    else if (spot === 'landing') this.cookie(mid + 230, GROUND_TOP + JUMP);
    else if (spot === 'stack') this.shape('stack', mid - 140, GROUND_TOP);
    // A row to run along after the landing.
    else if (spot === 'rowLow') this.shape('rowLow', mid + 250, GROUND_TOP);
    else this.shape(spot, mid, GROUND_TOP);
    this.ground(400);
  }

  /** One of `options`, from this course's random source. */
  private pick<T>(options: readonly T[]): T {
    return options[Math.floor(this.random() * options.length)]!;
  }

  /**
   * Now and then, a cookie in the air just past a raised obstacle, too high
   * to reach from the ground but within a jump from the top of the obstacle.
   */
  private maybeRaisedCookie(endX: number, topHeight: number): void {
    if (this.random() < 0.5) this.cookie(endX + 70, GROUND_TOP + topHeight + RAISED_COOKIE_LIFT);
  }

  /** A single agility table of the given length and height, with cookies to jump for above it. */
  table(length: number, height: number): void {
    const x0 = this.x + 150;
    const x1 = x0 + length;
    const top = GROUND_TOP + height;
    this.layout.tables.push({ x0, x1, top });
    const spot = this.vary<'jumps' | 'walk' | 'arc' | 'tower'>('jumps', ['walk', 'arc', 'tower']);
    if (spot === 'jumps') {
      for (let x = x0 + 110; x < x1 - 60; x += 180) this.cookie(x, top + JUMP);
    } else if (spot === 'walk') {
      for (let x = x0 + 70; x < x1 - 40; x += 80) this.cookie(x, top + WALK);
    } else {
      this.shape(spot, (x0 + x1) / 2, top);
    }
    this.maybeRaisedCookie(x1, height);
    this.ground(x1 - this.x + 250);
  }

  /** Two tables in a row, the second one higher: the dog climbs up. */
  stairs(low: number, high: number): void {
    const x0 = this.x + 150;
    const mid = x0 + 260;
    const x1 = mid + 320;
    this.layout.tables.push({ x0, x1: mid, top: GROUND_TOP + low });
    this.layout.tables.push({ x0: mid, x1, top: GROUND_TOP + high });
    this.cookie(x0 + 130, GROUND_TOP + low + JUMP);
    this.cookie(mid + 180, GROUND_TOP + high + HIGH);
    this.maybeRaisedCookie(x1, high);
    this.ground(x1 - this.x + 300);
  }

  /**
   * A gap whose cookie moves about: high over the middle for a jump timed to
   * peak there, over the near edge for an early jump saved by the second
   * one, or over the far bank for a long, late jump.
   */
  gap(width: number): void {
    const spot = this.vary(this.pick(['middle', 'near', 'far'] as const), ['arc', 'fall'] as const);
    if (spot === 'middle') this.cookie(this.x + width / 2, GROUND_TOP + HIGH);
    else if (spot === 'near') this.cookie(this.x - 40, GROUND_TOP + DOUBLE - 30);
    else if (spot === 'far') this.cookie(this.x + width + 90, GROUND_TOP + JUMP);
    else this.shape(spot, this.x + width / 2, GROUND_TOP);
    this.x += width;
  }

  /**
   * The A-frame. Walking over it collects nothing: one cookie waits for a jump
   * at the top, and two high over the slopes need the second jump.
   */
  aframe(): void {
    const aframe: AFrame = { x0: this.x + 150, halfWidth: 300, height: 150 };
    const apex = aframeApex(aframe);
    this.layout.aframes.push(aframe);
    const slope = (dx: number) => GROUND_TOP + (aframe.height * (aframe.halfWidth - Math.abs(dx))) / aframe.halfWidth;
    const spot = this.vary<'classic' | 'apexArc' | 'climb' | 'launch' | 'down'>('classic', ['apexArc', 'climb', 'launch', 'down']);
    if (spot === 'classic') {
      this.cookie(apex.x, apex.y + JUMP - 20);
      this.cookie(aframe.x0 + 150, GROUND_TOP + 75 + DOUBLE - 20);
      this.cookie(apex.x + 150, GROUND_TOP + 75 + DOUBLE - 20);
    } else if (spot === 'apexArc') {
      // An arc to jump through right at the top.
      this.shape('arc', apex.x, apex.y);
    } else if (spot === 'climb') {
      // A trail to run up, and one to jump for at the top.
      for (const dx of [-220, -150, -80]) this.cookie(apex.x + dx, slope(dx) + WALK);
      this.cookie(apex.x + 20, apex.y + JUMP);
    } else if (spot === 'launch') {
      // A high pair past the top, for a jump off the top and the second jump.
      this.shape('pairHigh', apex.x + 140, slope(140));
    } else {
      // Hops on the way down.
      for (const dx of [80, 170, 260]) this.cookie(apex.x + dx, slope(dx) + JUMP - 40);
    }
    this.ground(2 * aframe.halfWidth + 400);
  }

  /**
   * A dog walk with gift boxes on its plank that knock the dog off: one alone,
   * or a pair side by side, cleared in one jump. Cookies line the plank, so
   * falling off loses the rest of them, but no heart. With `tempt`, a pair of
   * cookies hangs high near the end: the second jump reaches them but carries
   * the dog off the end of the plank, past the last cookies on it.
   */
  dogWalk(gifts: ('gift' | 'pair')[], plankLength = 1000, tempt = false): void {
    const x0 = this.x + 150;
    const plankX0 = x0 + DOG_WALK_RAMP;
    const plankX1 = plankX0 + plankLength;
    const x1 = plankX1 + DOG_WALK_RAMP;
    this.layout.dogWalks.push({ x0, plankX0, plankX1, x1 });
    const top = GROUND_TOP + DOG_WALK_HEIGHT;
    const room = plankLength - 200 - (tempt ? 250 : 0);
    const spacing = room / Math.max(gifts.length, 1);
    const busy: number[] = [];
    gifts.forEach((kind, i) => {
      const x = plankX0 + 150 + spacing * (i + 0.5);
      busy.push(x);
      if (kind === 'gift') {
        this.layout.beamGifts.push(x);
      } else {
        this.layout.beamGifts.push(x - BEAM_GIFT_PAIR / 2, x + BEAM_GIFT_PAIR / 2);
      }
      this.cookie(x, top + JUMP - 20);
    });
    if (tempt) {
      const x = plankX1 - 180;
      busy.push(x);
      this.cookie(x - 30, top + DOUBLE + 20);
      this.cookie(x + 30, top + DOUBLE + 20);
    }
    // Cookies between the gifts, which only a dog still up on the plank collects:
    // in a row, bobbing up and down for little hops, or in bunches with gaps.
    const row = this.vary<'row' | 'bob' | 'bunches'>('row', ['bob', 'bunches']);
    let n = 0;
    for (let x = plankX0 + 60; x < plankX1 - 40; x += 110, n++) {
      if (busy.some((b) => Math.abs(b - x) <= 110)) continue;
      if (row === 'bunches' && n % 4 === 3) continue;
      this.cookie(x, top + (row === 'bob' && n % 2 === 1 ? JUMP - 70 : WALK));
    }
    this.ground(x1 - this.x + 300);
  }

  /** Weave poles the dog runs through by itself, with a cookie in every other gap. */
  weave(poles = 12): void {
    const x0 = this.x + 200;
    const x1 = x0 + (poles - 1) * WEAVE_POLE_SPACING;
    this.layout.weaves.push({ x0, x1 });
    const spot = this.vary<'every-other' | 'all' | 'wave'>('every-other', ['all', 'wave']);
    const step = spot === 'every-other' ? WEAVE_POLE_SPACING * 2 : WEAVE_POLE_SPACING;
    let n = 0;
    for (let x = x0 + WEAVE_POLE_SPACING / 2; x < x1; x += step, n++) {
      // A wave rises and sinks over the poles, for a hop now and then.
      const lift = spot === 'wave' ? WALK + Math.round(Math.sin(n * 0.9) ** 2 * 70) : WALK;
      this.cookie(x, GROUND_TOP + lift);
    }
    this.ground(x1 - this.x + 300);
  }

  /**
   * A stretch of ice. The dog slides along it, slowing down, and a jump from
   * the ice stays low. Low cookies on the ice slide into reach; what comes
   * after it needs a full jump, taken from the snow just past the ice.
   */
  icePatch(length: number, then: 'hurdle' | 'snowman' | 'none' = 'hurdle'): void {
    const x0 = this.x + 100;
    const x1 = x0 + length;
    this.layout.ice.push([x0, x1]);
    // Low cookies slide into reach; a higher one now and then takes a low hop from the ice.
    const spot = this.vary<'row' | 'hops' | 'zigzag'>('row', ['hops', 'zigzag']);
    let n = 0;
    for (let x = x0 + 120; x < x1 - 60; x += 160, n++) {
      const hop = spot === 'hops' || (spot === 'zigzag' && n % 2 === 1);
      this.cookie(x, GROUND_TOP + (hop ? WALK + 45 : WALK));
    }
    this.ground(x1 - this.x);
    if (then === 'hurdle') this.hurdle();
    else if (then === 'snowman') this.snowman();
    else this.ground(300);
  }

  /**
   * A snow pile: up a gentle slope to a shelf, a jump up the wall to the top
   * where the cookies are, and an icy slide down the far side onto a short
   * stretch of ice.
   */
  snowPile(): void {
    const pile = { x0: this.x + 150 };
    this.layout.snowPiles.push(pile);
    const parts = snowPileParts(pile);
    const spot = this.vary<'row' | 'arc' | 'stack'>('row', ['arc', 'stack']);
    if (spot === 'row') {
      for (let x = parts.top.min.x + 50; x < parts.top.max.x - 20; x += 70) this.cookie(x, parts.top.max.y + WALK);
    } else {
      this.shape(spot, (parts.top.min.x + parts.top.max.x) / 2, parts.top.max.y);
    }
    this.cookie(parts.shelf.min.x + 70, parts.shelf.max.y + JUMP);
    this.layout.ice.push([parts.slide.start.x, parts.x1 + 220]);
    this.ground(parts.x1 + 420 - this.x);
  }

  /**
   * An elf behind the course throws a snowball that lands ahead of the dog,
   * where it stays as a lump of snow to jump over. Its cookie floats above.
   */
  elfThrow(lead = 650): void {
    const x = this.x + 350;
    this.layout.elfThrows.push({ x, from: x - lead, elfX: x + 260, far: false });
    this.overLump(x);
    this.ground(550);
  }

  /** Cookies over a lump of snow an elf's ball leaves: one high, an arc, or one after it. */
  private overLump(x: number): void {
    const spot = this.vary<'one' | 'arc' | 'after'>('one', ['arc', 'after']);
    if (spot === 'one') this.cookie(x, GROUND_TOP + HIGH);
    else if (spot === 'arc') this.shape('arc', x, GROUND_TOP);
    else this.cookie(x + 110, GROUND_TOP + JUMP);
  }

  /**
   * One elf throwing `count` snowballs, one after another, to different
   * places on the course. Most land well ahead of the dog; a `late` one comes
   * down just as the dog arrives, so the jump over its lump has to wait until
   * the ball is down. A `far` elf stands far back in the landscape.
   */
  elfVolley(count: number, far = false, late: number[] = []): void {
    const first = this.x + 400;
    const spacing = 340;
    const flight = far ? ELF_FAR_FLIGHT_TIME : ELF_FLIGHT_TIME;
    const middle = first + ((count - 1) * spacing) / 2;
    for (let i = 0; i < count; i++) {
      const x = first + i * spacing;
      // How far the dog runs while the ball is in the air, plus where it is when the ball lands.
      const lead = flight * this.speed + (late.includes(i) ? 170 : 380);
      this.layout.elfThrows.push({ x, from: x - lead, elfX: middle + (far ? 380 : 220), far });
      this.overLump(x);
    }
    this.ground(first + (count - 1) * spacing + 450 - this.x);
  }

  /**
   * A reindeer running towards the dog at `speed`, to be jumped over. It
   * starts as it comes into view and meets the dog a little ahead of here,
   * with a cookie in the air there. The snow is clear all the way it runs.
   */
  reindeer(speed: number): void {
    const meet = this.x + 400;
    const x = meet + (REINDEER_START_AHEAD * speed) / (this.speed + speed);
    this.layout.reindeer.push({ x, speed });
    const spot = this.vary<'one' | 'arc' | 'stack'>('one', ['arc', 'stack']);
    if (spot === 'one') this.cookie(meet + 40, GROUND_TOP + HIGH);
    else this.shape(spot, meet + 40, GROUND_TOP);
    this.ground(Math.max(x + REINDEER_WIDTH, meet + 450) - this.x);
  }

  /** Whatever `build` lays out, in a gust of headwind. */
  gust(build: () => void): void {
    const from = this.x;
    build();
    this.layout.gusts.push([from, this.x]);
  }

  /** A long clear run where a snowball comes rolling towards the dog. */
  snowball(): void {
    this.layout.snowballs.push(this.x + 900);
    this.ground(1_100);
  }

  /**
   * A stretch with two routes. `lower` lays out the ground route as usual,
   * and it must always be possible to finish on its own. Above it, an upper
   * route of spruce branches climbs up and runs along at a height, with more
   * cookies than the ground below. Falling off the upper route only drops
   * the dog to the ground route.
   *
   * - treetops: two steps up, then a row of branches about 300 up
   * - high: three steps up, then a row about 400 up, with longer gaps
   */
  splitRoute(lower: () => void, shape: 'treetops' | 'high' = 'treetops'): void {
    const x0 = this.x;
    lower();
    const x1 = this.x;
    const route = { x0, x1, branches: [] as Branch[], cookies: [] as Vec2[] };
    const ledge = (from: number, length: number, height: number) => {
      const branch = { x0: from, x1: from + length, top: GROUND_TOP + height };
      this.layout.branches.push(branch);
      route.branches.push(branch);
      return branch;
    };
    const cookie = (x: number, y: number) => {
      const c = { x, y };
      this.layout.cookies.push(c);
      route.cookies.push(c);
    };
    const steps = shape === 'treetops' ? [150, 270] : [150, 260, 370];
    const rowHeight = shape === 'treetops' ? 300 : 400;
    const gap = shape === 'treetops' ? 150 : 200;
    let x = x0 + 150;
    for (const height of steps) {
      const step = ledge(x, 220, height);
      cookie(step.x0 + 110, step.top + WALK);
      x = step.x1 + 120;
    }
    // The row runs on while there is room for a whole branch before the stretch ends.
    while (x + 300 <= x1 - 100) {
      const branch = ledge(x, 300, rowHeight);
      for (const dx of [60, 150, 240]) cookie(branch.x0 + dx, branch.top + WALK);
      // A cookie over the gap, for a jump from branch to branch.
      cookie(branch.x1 + gap / 2, branch.top + JUMP - 40);
      x = branch.x1 + gap;
    }
    (this.layout.upperRoutes ??= []).push(route);
  }

  /**
   * Solid snow with a spring on it, low enough to jump onto, and treats up
   * where a plain bounce and a jumped one go. A miss costs nothing.
   */
  springPad(length: number): void {
    const x0 = this.x;
    this.ground(length);
    const spring = this.spring(x0 + length / 2 - 80, 160, GROUND_TOP + 50);
    const mid = (spring.x0 + spring.x1) / 2;
    for (const [dx, dy] of [[-40, 170], [40, 240], [120, 250]] as const) this.cookie(mid + dx, spring.top + dy);
    for (const [dx, dy] of [[100, 450], [180, 500], [260, 470]] as const) this.cookie(mid + dx, spring.top + dy);
  }

  /** A climb (see `climb`) over solid snow to `height`, then solid snow on for the drop. */
  climbOverSnow(kind: 'branches' | 'springs', height: number, rise: number): void {
    const x0 = this.x;
    const end = this.climb(x0 + 150, GROUND_TOP, GROUND_TOP + height, kind, rise);
    // A last treat out over the drop, for a flip on the way down.
    this.cookie(end + 160, GROUND_TOP + height + 40);
    this.ground(end + 700 - x0);
  }

  /** A springy bough (Winter Summit): landing on it flings the dog up. */
  spring(x0: number, length: number, top: number): Branch {
    const spring = { x0, x1: x0 + length, top };
    (this.layout.springs ??= []).push(spring);
    return spring;
  }

  /** A frost-cracked branch (Winter Summit) that drops a moment after the dog lands on it. */
  crumble(x0: number, length: number, top: number): Branch {
    const branch = { x0, x1: x0 + length, top };
    (this.layout.crumbles ??= []).push(branch);
    return branch;
  }

  /**
   * A climb of ledges from just above `fromTop` up to `toTop`, starting at
   * `x` and going forward. `branches` is a staircase of branches `rise`
   * apart; `springs` puts a spring before each branch, so the dog bounces
   * up a bigger step. Returns where the last ledge ends. Treats sit on the
   * steps. Nothing here moves the builder along: the ground under the climb
   * is laid apart.
   */
  climb(x: number, fromTop: number, toTop: number, kind: 'branches' | 'springs', rise: number, route?: { branches: Branch[]; cookies: Vec2[] }): number {
    const treat = (cx: number, cy: number) => {
      const c = { x: cx, y: cy };
      this.layout.cookies.push(c);
      route?.cookies.push(c);
    };
    let top = fromTop;
    while (top < toTop - 1) {
      if (kind === 'springs') {
        // A spring a little up, then a branch high above it: the bounce carries the dog there.
        const spring = this.spring(x, 220, top + 20);
        top = Math.min(toTop, spring.top + SPRING_STEP);
        const branch = this.ledgeAt(spring.x0 + 230, 380, top, route);
        treat(branch.x0 + 190, branch.top + WALK);
        x = branch.x1 + CLIMB_GAP;
      } else {
        top = Math.min(toTop, top + rise);
        const branch = this.ledgeAt(x, 280, top, route);
        treat(branch.x0 + 140, branch.top + WALK);
        x = branch.x1 + CLIMB_GAP;
      }
    }
    return x - CLIMB_GAP;
  }

  private ledgeAt(x0: number, length: number, top: number, route?: { branches: Branch[] }): Branch {
    const branch = { x0, x1: x0 + length, top };
    this.layout.branches.push(branch);
    route?.branches.push(branch);
    return branch;
  }

  /**
   * A lake (Winter Summit): open water too wide to jump, with islands, and
   * a middle path of branches above it that every run must climb up to.
   *
   * - A shore with a flag, then the lake, broken by islands (centres given
   *   from the lake's start), each with a flag and its own climb back up.
   * - From the shore, a climb (`climb`, `rise`) up to the middle path at
   *   `height` above the snow; the path runs in branches over the water,
   *   with a jump between each, and ends over the far shore.
   * - With `summit`, an optional upper route climbs on from the path's
   *   start (springs, then crumbling branches) to `summitHeight`, ending in
   *   one hard jump onto a reward ledge with a prize bone. Missing the
   *   jump drops the dog onto the middle path, which runs under it all.
   */
  lake(options: { width: number; islands: number[]; islandLength: number; height: number; climb: 'branches' | 'springs'; rise: number; summit: boolean; summitHeight: number }): void {
    const { width, islands, islandLength, height, climb, rise, summit, summitHeight } = options;
    const shore = this.x;
    // The flag first, then room to run and jump onto the climb, also after coming back to the flag.
    this.checkpoint();
    this.ground(SHORE - 300);
    const lakeX0 = this.x;
    // Water and islands.
    const islandSpans: [number, number][] = [];
    let at = 0;
    for (const centre of [...islands].sort((a, b) => a - b)) {
      const from = Math.max(at, centre - islandLength / 2);
      this.x = lakeX0 + from;
      islandSpans.push([this.x, this.x + islandLength]);
      this.ground(150);
      this.checkpoint();
      this.ground(Math.max(islandLength - 450, 0));
      at = this.x - lakeX0;
    }
    this.x = Math.max(this.x, lakeX0 + width);
    const lakeX1 = this.x;
    this.ground(FAR_SHORE);
    const pathTop = GROUND_TOP + height;

    // The climb from the shore and the middle path.
    let x = this.climb(shore + CLIMB_FROM_FLAG + 150, GROUND_TOP, pathTop, climb, rise) + 130;
    const path: Branch[] = [];
    while (x < lakeX1 + 60) {
      const branch = this.ledgeAt(x, PATH_LENGTH, pathTop);
      path.push(branch);
      // Under a summit the path keeps fewer treats: the climb is where they are.
      for (const dx of summit && path.length > 1 ? [150] : [70, 150, 230]) this.cookie(branch.x0 + dx, branch.top + WALK);
      this.cookie(branch.x1 + PATH_GAP / 2, branch.top + JUMP - 40);
      x = branch.x1 + PATH_GAP;
    }
    // Each island has its own way back up to the path.
    for (const [i0] of islandSpans) this.climb(i0 + 300 + CLIMB_FROM_FLAG, GROUND_TOP, pathTop, climb, rise);
    // An island's climb ends on the path itself: where its last ledge runs into a path branch, they become one.
    const level = this.layout.branches.filter((b) => b.top === pathTop && b.x1 > lakeX0 && b.x0 < lakeX1 + FAR_SHORE).sort((a, b) => a.x0 - b.x0);
    for (let i = 1; i < level.length; i++) {
      const prev = level[i - 1]!;
      const cur = level[i]!;
      if (cur.x0 > prev.x1) continue;
      prev.x1 = Math.max(prev.x1, cur.x1);
      this.layout.branches.splice(this.layout.branches.indexOf(cur), 1);
      const at = path.indexOf(cur);
      if (at >= 0) path.splice(at, 1);
      level.splice(i--, 1);
    }

    if (!summit || path.length < 4) return;
    // The summit: springs up from the path, crumbling branches along the top, then the jump.
    const route = { x0: path[0]!.x0, x1: lakeX1, branches: [] as Branch[], cookies: [] as Vec2[] };
    let sx = this.climb(path[1]!.x0, pathTop, GROUND_TOP + summitHeight - 150, 'springs', rise, route) + 140;
    const summitTop = GROUND_TOP + summitHeight;
    for (let i = 0; i < 3; i++) {
      const branch = this.crumble(sx, 200, summitTop - 150 + i * 50);
      const c = { x: branch.x0 + 100, y: branch.top + WALK };
      this.layout.cookies.push(c);
      route.cookies.push(c);
      sx = branch.x1 + 150;
    }
    // The summit jump: a spring below the reward ledge and well short of it. Only a jumped bounce
    // with a second jump after it carries the dog up there.
    const launch = this.spring(sx - 100, SUMMIT_SPRING_LENGTH, summitTop - SUMMIT_SPRING_DROP);
    const reward = this.ledgeAt(launch.x1 + SUMMIT_GAP, REWARD_LENGTH, summitTop, route);
    // One prize bone near the far end: whoever reaches the ledge runs into it.
    const prize = { x: reward.x1 - 80, y: reward.top + WALK, value: PRIZE_VALUE };
    this.layout.cookies.push(prize);
    route.cookies.push(prize);
    route.x1 = Math.max(route.x1, reward.x1);
    (this.layout.upperRoutes ??= []).push(route);
  }

  /** A flag to start again from; with `heart`, a heart to catch by a double jump right after it. */
  checkpoint(heart = false): void {
    const x = this.x + 150;
    this.layout.checkpoints.push(x);
    if (heart) (this.layout.hearts ??= []).push({ x: x + HEART_PAST_CHECKPOINT, y: GROUND_TOP + HEART_LIFT });
    this.ground(300);
  }

  finish(): void {
    this.layout.finishX = this.x + 300;
    // Plenty of ground after the line so the view never runs off the end.
    this.ground(300 + WORLD_WIDTH * 1.5);
  }

  /**
   * The finished layout. Cookies laid out behind the starting point or past
   * the finish line can never be collected, so they are left out: the cookie
   * total shown to the player is exactly what can be collected.
   */
  build(): CourseLayout {
    const { startX, finishX } = this.layout;
    // The first stretch is left empty too: a cookie right at the start is behind the dog before it can jump.
    const first = startX + EMPTY_START;
    this.layout.cookies = this.layout.cookies.filter((c) => c.x > first && c.x < finishX);
    return this.layout;
  }
}
