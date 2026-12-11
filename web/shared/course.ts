// Course layouts as data, the builder that lays them out, and the geometry
// queries the rules and the layout checks share.

import {
  SNOWMAN_HEIGHT,
  SNOWMAN_WIDTH,
  RING_CENTER_HEIGHT,
  SEESAW_HEIGHT,
  SEESAW_LENGTH,
  TUNNEL_HEIGHT,
  TUNNEL_INNER_HEIGHT,
  GROUND_BOTTOM,
  GROUND_TOP,
  DOG_HALF_SIZE,
  DOOR_ONE_SPEED,
  GRAVITY,
  JUMP_VELOCITY,
  HURDLE_HEIGHT,
  HURDLE_WIDTH,
  WORLD_WIDTH,
  DOG_WALK_HEIGHT,
  DOG_WALK_RAMP,
  BEAM_GIFT_HEIGHT,
  BEAM_GIFT_PAIR,
  BEAM_GIFT_WIDTH,
  WEAVE_POLE_SPACING,
  SNOW_LUMP_HEIGHT,
  SNOW_LUMP_WIDTH,
  REINDEER_HEIGHT,
  REINDEER_START_AHEAD,
  REINDEER_WIDTH,
  ELF_FAR_FLIGHT_TIME,
  ELF_FLIGHT_TIME,
} from './constants.ts';
import { type Aabb, type Ramp, type Solid, type Vec2, rampHeightAt } from './physics.ts';

export interface Table {
  x0: number;
  x1: number;
  top: number;
  /** How it looks: a gift box (the default), a house to run along the roof of, or a chimney on a roof. */
  look?: 'house' | 'chimney';
}

/** One house of a rooftop run: its size, the alley before it and what stands on its roof. */
export interface RoofHouse {
  width: number;
  height: number;
  /** Width of the alley before it, a gap to fall into; none for the first house. */
  alley?: number;
  on?: 'chimney' | 'snowman';
}

export interface Tunnel {
  x0: number;
  x1: number;
  /** Height of the tunnel's floor above the ground: 0 on the snow, more for one floating in the air. */
  base?: number;
}

export type BranchShape = 'climb' | 'descend' | 'ladder' | 'long' | 'bridge';

export interface Branch {
  x0: number;
  x1: number;
  top: number;
}

/** A dog walk: a ramp up from x0, a plank from plankX0 to plankX1, a ramp down to x1. */
export interface DogWalk {
  x0: number;
  plankX0: number;
  plankX1: number;
  x1: number;
}

/**
 * A snow pile: a gentle slope up to a low shelf, a wall to jump up to the
 * high top, and an icy slide down the far side.
 */
export interface SnowPile {
  x0: number;
}

/** An elf's snowball, landing at `x` once the dog passes `from`. */
export interface ElfThrow {
  /** Where the ball lands. */
  x: number;
  /** The elf throws once the dog passes this x. */
  from: number;
  /** Where the elf stands, behind the course. */
  elfX: number;
  /** Far back in the landscape rather than on a snowbank by the course. */
  far: boolean;
}

export interface Reindeer {
  /** Where the reindeer starts running towards the dog, as it comes into view. */
  x: number;
  /** How fast it runs, in pixels per second. */
  speed: number;
}

export interface AFrame {
  x0: number;
  halfWidth: number;
  height: number;
}

/** Everything that makes up one course. */
export interface CourseLayout {
  /** Snowy ground runs as [from x, to x]. Spaces between runs are gaps. */
  ground: [number, number][];
  /** Left x of each candy-cane hurdle standing on the ground. */
  hurdles: number[];
  /** Left x of each snowman: no collision, but touching one costs a heart. */
  snowmen: number[];
  /** Snowmen standing up on a roof, `base` being the roof top. */
  raisedSnowmen: { x: number; base: number }[];
  /** Snowy spruce branches in the air: land on them from above, pass under or jump up through them. */
  branches: Branch[];
  /** Tunnels the dog crawls through by itself, as long as it reaches the mouth on the ground. */
  tunnels: Tunnel[];
  /** X of each ring on a post, to jump through. */
  rings: number[];
  /** Left x of each seesaw plank. */
  seesaws: number[];
  /** Single icicles: `drops` ones fall ahead of the dog, the others stay hanging. */
  fallingIcicles: { x: number; drops: boolean }[];
  tables: Table[];
  aframes: AFrame[];
  cookies: Vec2[];
  /** Checkpoint x positions, each on solid ground. */
  checkpoints: number[];
  /** Where each rolling snowball appears, as an x on the ground. */
  snowballs: number[];
  dogWalks: DogWalk[];
  /** X of each gift box on a dog walk's plank: running into one knocks the dog off. */
  beamGifts: number[];
  /** Rows of weave poles, from x0 to x1, that the dog weaves through by itself. */
  weaves: { x0: number; x1: number }[];
  /** Icy stretches as [from x, to x], where the dog slides. */
  ice: [number, number][];
  snowPiles: SnowPile[];
  elfThrows: ElfThrow[];
  reindeer: Reindeer[];
  /** Gusts of headwind as [from x, to x], where jumps carry less far. */
  gusts: [number, number][];
  startX: number;
  finishX: number;
}

export function aframeApex(a: AFrame): Vec2 {
  return { x: a.x0 + a.halfWidth, y: GROUND_TOP + a.height };
}

export function aframeRamps(a: AFrame): [Ramp, Ramp] {
  const apex = aframeApex(a);
  return [
    { start: { x: a.x0, y: GROUND_TOP }, end: apex },
    { start: apex, end: { x: a.x0 + 2 * a.halfWidth, y: GROUND_TOP } },
  ];
}

export function groundBox(x0: number, x1: number): Aabb {
  return { min: { x: x0, y: GROUND_BOTTOM }, max: { x: x1, y: GROUND_TOP } };
}

export function hurdleBox(x: number): Aabb {
  return { min: { x, y: GROUND_TOP }, max: { x: x + HURDLE_WIDTH, y: GROUND_TOP + HURDLE_HEIGHT } };
}

export function snowmanBox(x: number, base = GROUND_TOP): Aabb {
  return { min: { x, y: base }, max: { x: x + SNOWMAN_WIDTH, y: base + SNOWMAN_HEIGHT } };
}

/** The tunnel's solid roof: low enough that only a crawling dog fits under it. */
export function tunnelRoof(t: Tunnel): Aabb {
  const floor = GROUND_TOP + (t.base ?? 0);
  return { min: { x: t.x0, y: floor + TUNNEL_INNER_HEIGHT }, max: { x: t.x1, y: floor + TUNNEL_HEIGHT } };
}

/** The floor of a tunnel floating in the air: a thin board the crawling dog runs along. */
export function tunnelFloor(t: Tunnel): Aabb {
  const floor = GROUND_TOP + (t.base ?? 0);
  return { min: { x: t.x0, y: floor - TUNNEL_FLOOR_THICKNESS }, max: { x: t.x1, y: floor } };
}

/** How thick a floating tunnel's floor is. */
const TUNNEL_FLOOR_THICKNESS = 14;

/**
 * The seesaw plank as a walkable slope, `tip` of the way from resting on its
 * near end (0) to resting on its far end (1).
 */
export function seesawRamp(x0: number, tip: number): Ramp {
  return {
    start: { x: x0, y: GROUND_TOP + SEESAW_HEIGHT * tip },
    end: { x: x0 + SEESAW_LENGTH, y: GROUND_TOP + SEESAW_HEIGHT * (1 - tip) },
  };
}

export function tableBox(table: Table): Aabb {
  return { min: { x: table.x0, y: GROUND_TOP }, max: { x: table.x1, y: table.top } };
}

/** The dog walk's two ramps and its plank. */
export function dogWalkParts(w: DogWalk): { up: Ramp; plank: { x0: number; x1: number; top: number }; down: Ramp } {
  const top = GROUND_TOP + DOG_WALK_HEIGHT;
  return {
    up: { start: { x: w.x0, y: GROUND_TOP }, end: { x: w.plankX0, y: top } },
    plank: { x0: w.plankX0, x1: w.plankX1, top },
    down: { start: { x: w.plankX1, y: top }, end: { x: w.x1, y: GROUND_TOP } },
  };
}

/** A gift box on a dog walk's plank. */
export function beamGiftBox(x: number): Aabb {
  const top = GROUND_TOP + DOG_WALK_HEIGHT;
  return { min: { x: x - BEAM_GIFT_WIDTH / 2, y: top }, max: { x: x + BEAM_GIFT_WIDTH / 2, y: top + BEAM_GIFT_HEIGHT } };
}

/** Heights and lengths of a snow pile's parts. */
export const SNOW_PILE = { slopeLength: 160, shelf: 80, shelfLength: 140, top: 175, topLength: 220, slideLength: 420 } as const;

/** The pile's slope up, its two flat-topped parts, and its icy slide down. */
export function snowPileParts(p: SnowPile): { up: Ramp; shelf: Aabb; top: Aabb; slide: Ramp; x1: number } {
  const shelfX0 = p.x0 + SNOW_PILE.slopeLength;
  const topX0 = shelfX0 + SNOW_PILE.shelfLength;
  const slideX0 = topX0 + SNOW_PILE.topLength;
  const x1 = slideX0 + SNOW_PILE.slideLength;
  return {
    up: { start: { x: p.x0, y: GROUND_TOP }, end: { x: shelfX0, y: GROUND_TOP + SNOW_PILE.shelf } },
    shelf: { min: { x: shelfX0, y: GROUND_TOP }, max: { x: topX0, y: GROUND_TOP + SNOW_PILE.shelf } },
    top: { min: { x: topX0, y: GROUND_TOP }, max: { x: slideX0, y: GROUND_TOP + SNOW_PILE.top } },
    slide: { start: { x: slideX0, y: GROUND_TOP + SNOW_PILE.top }, end: { x: x1, y: GROUND_TOP } },
    x1,
  };
}

/** The lump of snow a thrown snowball leaves where it lands. */
export function snowLumpBox(x: number): Aabb {
  return { min: { x: x - SNOW_LUMP_WIDTH / 2, y: GROUND_TOP }, max: { x: x + SNOW_LUMP_WIDTH / 2, y: GROUND_TOP + SNOW_LUMP_HEIGHT } };
}

/** A reindeer `time` seconds after it started running. */
export function reindeerBox(r: Reindeer, time: number): Aabb {
  const x = r.x - r.speed * time;
  return { min: { x, y: GROUND_TOP }, max: { x: x + REINDEER_WIDTH, y: GROUND_TOP + REINDEER_HEIGHT } };
}

/** Where a dog running at `courseSpeed` meets a reindeer: the x of the dog's centre. */
export function reindeerMeeting(r: Reindeer, courseSpeed: number): number {
  const time = REINDEER_START_AHEAD / (courseSpeed + r.speed);
  return r.x - REINDEER_START_AHEAD + courseSpeed * time;
}

/** Whether `x` is on one of the given stretches. */
export function within(stretches: readonly [number, number][], x: number): boolean {
  return stretches.some(([a, b]) => x >= a && x <= b);
}

export function solidsOf(layout: CourseLayout): Solid[] {
  const solids: Solid[] = [];
  for (const [x0, x1] of layout.ground) solids.push({ kind: 'box', box: groundBox(x0, x1) });
  for (const x of layout.hurdles) solids.push({ kind: 'box', box: hurdleBox(x) });
  for (const t of layout.tables) solids.push({ kind: 'box', box: tableBox(t) });
  for (const a of layout.aframes) {
    for (const ramp of aframeRamps(a)) solids.push({ kind: 'ramp', ramp });
  }
  for (const branch of layout.branches) solids.push({ kind: 'ledge', ledge: branch });
  for (const tunnel of layout.tunnels) {
    solids.push({ kind: 'box', box: tunnelRoof(tunnel) });
    if (tunnel.base) solids.push({ kind: 'box', box: tunnelFloor(tunnel) });
  }
  for (const walk of layout.dogWalks) {
    const parts = dogWalkParts(walk);
    // The plank is a level ramp, so the dog walks smoothly onto it from the ramp up.
    const plank: Ramp = { start: { x: parts.plank.x0, y: parts.plank.top }, end: { x: parts.plank.x1, y: parts.plank.top } };
    solids.push({ kind: 'ramp', ramp: parts.up }, { kind: 'ramp', ramp: plank }, { kind: 'ramp', ramp: parts.down });
  }
  for (const pile of layout.snowPiles) {
    const parts = snowPileParts(pile);
    solids.push(
      { kind: 'ramp', ramp: parts.up },
      { kind: 'box', box: parts.shelf },
      { kind: 'box', box: parts.top },
      { kind: 'ramp', ramp: parts.slide },
    );
  }
  return solids;
}

/** Gaps between ground runs, as [from x, to x]. */
export function gapsOf(layout: CourseLayout): [number, number][] {
  const gaps: [number, number][] = [];
  for (let i = 1; i < layout.ground.length; i++) {
    const prev = layout.ground[i - 1]!;
    const next = layout.ground[i]!;
    if (next[0] > prev[1]) gaps.push([prev[1], next[0]]);
  }
  return gaps;
}

/**
 * Height of the highest walkable surface under `x` on the ground level, or
 * null over a gap. Branches in the air do not count: nothing respawns or rolls
 * on them.
 */
export function surfaceAt(layout: CourseLayout, x: number): number | null {
  let best: number | null = null;
  const consider = (h: number) => {
    best = best === null ? h : Math.max(best, h);
  };
  if (layout.ground.some(([a, b]) => x >= a && x <= b)) consider(GROUND_TOP);
  for (const t of layout.tables) {
    if (x >= t.x0 && x <= t.x1) consider(t.top);
  }
  for (const a of layout.aframes) {
    for (const ramp of aframeRamps(a)) {
      const h = rampHeightAt(ramp, x);
      if (h !== null) consider(h);
    }
  }
  for (const pile of layout.snowPiles) {
    const parts = snowPileParts(pile);
    for (const ramp of [parts.up, parts.slide]) {
      const h = rampHeightAt(ramp, x);
      if (h !== null) consider(h);
    }
    for (const box of [parts.shelf, parts.top]) {
      if (x >= box.min.x && x <= box.max.x) consider(box.max.y);
    }
  }
  for (const w of layout.dogWalks) {
    const { up, plank, down } = dogWalkParts(w);
    for (const ramp of [up, down]) {
      const h = rampHeightAt(ramp, x);
      if (h !== null) consider(h);
    }
    if (x >= plank.x0 && x <= plank.x1) consider(plank.top);
  }
  return best;
}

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
    raisedSnowmen: [],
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
  private readonly random: () => number;
  /**
   * A second random source for the varied cookie shapes, so the doors laid
   * out before them draw the same numbers from `random` as they always have.
   */
  private readonly variety: () => number;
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
        this.layout.raisedSnowmen.push({ x: mid - SNOWMAN_WIDTH / 2, base: top });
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
    this.hurdle();
  }

  /**
   * A snowman to jump over. Its cookie is in a different place each time:
   * high above it for the second jump, just before it for an early jump, or
   * just past it for a late one.
   */
  snowman(): void {
    const x = this.x + 200;
    const mid = x + SNOWMAN_WIDTH / 2;
    this.layout.snowmen.push(x);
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
  hurdle(): void {
    const x = this.x + 200;
    this.layout.hurdles.push(x);
    const mid = x + HURDLE_WIDTH / 2;
    const spot = this.vary(this.pick(['above', 'before', 'after', 'landing'] as const), ['arc', 'stack', 'vee', 'rowLow'] as const);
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

  checkpoint(): void {
    this.layout.checkpoints.push(this.x + 150);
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
