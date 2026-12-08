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
  COOKIE_RADIUS,
  DOG_HALF_SIZE,
  DOOR_ONE_SPEED,
  GRAVITY,
  JUMP_VELOCITY,
  HURDLE_HEIGHT,
  HURDLE_WIDTH,
  WORLD_WIDTH,
  DOG_WALK_HEIGHT,
  DOG_WALK_RAMP,
  BEAM_DRIFT_HEIGHT,
  BEAM_DRIFT_WIDTH,
  BEAM_BRANCH_BOTTOM,
  BEAM_BRANCH_LENGTH,
  BEAM_BRANCH_TOP,
  WEAVE_POLE_SPACING,
  SNOW_LUMP_HEIGHT,
  SNOW_LUMP_WIDTH,
  REINDEER_BELLY,
  REINDEER_LENGTH,
  REINDEER_TOP,
  CALF_HEIGHT,
  CALF_WIDTH,
} from './constants.ts';
import { type Aabb, type Ramp, type Solid, type Vec2, rampHeightAt } from './physics.ts';

export interface Table {
  x0: number;
  x1: number;
  top: number;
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
  x: number;
  from: number;
}

export interface Reindeer {
  /** Left x of the reindeer's body. */
  x: number;
  /** A calf to jump over, rather than a full-grown reindeer to run under. */
  calf: boolean;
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
  /** X of each snowdrift on a dog walk's plank: hitting one knocks the dog off. */
  beamDrifts: number[];
  /** Left x of each low branch over a dog walk's plank: jumping into one knocks the dog off. */
  beamBranches: number[];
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

export function snowmanBox(x: number): Aabb {
  return { min: { x, y: GROUND_TOP }, max: { x: x + SNOWMAN_WIDTH, y: GROUND_TOP + SNOWMAN_HEIGHT } };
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

/** A snowdrift on a dog walk's plank. */
export function beamDriftBox(x: number): Aabb {
  const top = GROUND_TOP + DOG_WALK_HEIGHT;
  return { min: { x: x - BEAM_DRIFT_WIDTH / 2, y: top }, max: { x: x + BEAM_DRIFT_WIDTH / 2, y: top + BEAM_DRIFT_HEIGHT } };
}

/** A low branch over a dog walk's plank. */
export function beamBranchBox(x0: number): Aabb {
  const top = GROUND_TOP + DOG_WALK_HEIGHT;
  return { min: { x: x0, y: top + BEAM_BRANCH_BOTTOM }, max: { x: x0 + BEAM_BRANCH_LENGTH, y: top + BEAM_BRANCH_TOP } };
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

/** What of a reindeer the dog must not touch: a big one's body, head and antlers above its belly, or a whole calf. */
export function reindeerBox(r: Reindeer): Aabb {
  if (r.calf) return { min: { x: r.x, y: GROUND_TOP }, max: { x: r.x + CALF_WIDTH, y: GROUND_TOP + CALF_HEIGHT } };
  return { min: { x: r.x, y: GROUND_TOP + REINDEER_BELLY }, max: { x: r.x + REINDEER_LENGTH, y: GROUND_TOP + REINDEER_TOP } };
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
    beamDrifts: [],
    beamBranches: [],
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

  /** The door's fixed speed, which decides how far a jump carries. */
  private readonly speed: number;

  /** `seed` varies where the cookies on flat ground go; each door uses its own. */
  constructor(seed = 1, speed = DOOR_ONE_SPEED) {
    this.random = seeded(seed);
    this.speed = speed;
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
        if (roll < 0.3) {
          this.cookie(x, GROUND_TOP + JUMP + this.random() * 40);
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
    this.ground(500);
  }

  /**
   * A gap too wide for a single jump at this door's speed: only the second
   * jump carries the dog across. A cookie floats high over the middle.
   */
  wideGap(): void {
    const singleJump = (this.speed * 2 * JUMP_VELOCITY) / GRAVITY + 2 * DOG_HALF_SIZE.x;
    const width = Math.ceil(singleJump + WIDE_GAP_EXTRA);
    this.cookie(this.x + width / 2, GROUND_TOP + DOUBLE);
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
    if (then === 'cookie') this.cookie(x0 + 380, GROUND_TOP + SEESAW_COOKIE_HEIGHT);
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
   * A mountain of gift boxes stepping up to a treasure of cookies on top, and
   * a step back down. Every step is within one jump of the one below.
   */
  giftMountain(): void {
    const x0 = this.x + 150;
    const steps = [
      { from: 0, to: 220, height: 90 },
      { from: 220, to: 440, height: 175 },
      { from: 440, to: 720, height: 255 },
      { from: 720, to: 920, height: 140 },
    ];
    for (const step of steps) this.layout.tables.push({ x0: x0 + step.from, x1: x0 + step.to, top: GROUND_TOP + step.height });
    for (let x = x0 + 480; x < x0 + 700; x += 70) this.cookie(x, GROUND_TOP + 255 + WALK);
    this.cookie(x0 + 300, GROUND_TOP + 175 + JUMP);
    this.ground(920 + 150 + 300);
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
    const spot = this.pick(['above', 'before', 'after']);
    if (spot === 'above') this.cookie(mid, GROUND_TOP + SNOWMAN_HEIGHT + 200);
    else if (spot === 'before') this.cookie(mid - 110, GROUND_TOP + HIGH);
    else this.cookie(mid + 130, GROUND_TOP + HIGH);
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
    const spot = this.pick(['above', 'before', 'after', 'landing']);
    if (spot === 'above') this.cookie(mid, GROUND_TOP + DOUBLE);
    else if (spot === 'before') this.cookie(mid - 120, GROUND_TOP + JUMP);
    else if (spot === 'after') this.cookie(mid + 110, GROUND_TOP + HIGH);
    else this.cookie(mid + 230, GROUND_TOP + JUMP);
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
    for (let x = x0 + 110; x < x1 - 60; x += 180) {
      this.cookie(x, top + JUMP);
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
    const spot = this.pick(['middle', 'near', 'far']);
    if (spot === 'middle') this.cookie(this.x + width / 2, GROUND_TOP + HIGH);
    else if (spot === 'near') this.cookie(this.x - 40, GROUND_TOP + DOUBLE - 30);
    else this.cookie(this.x + width + 90, GROUND_TOP + JUMP);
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
    this.cookie(apex.x, apex.y + JUMP - 20);
    this.cookie(aframe.x0 + 150, GROUND_TOP + 75 + DOUBLE - 20);
    this.cookie(apex.x + 150, GROUND_TOP + 75 + DOUBLE - 20);
    this.ground(2 * aframe.halfWidth + 400);
  }

  /**
   * A dog walk with things on its plank that knock the dog off: snowdrifts to
   * jump over and low branches to stay down under. Cookies line the plank, so
   * falling off loses the rest of them, but no heart. The cookies at a branch
   * sit low under it, and the one at a drift above it, so they show what to do.
   */
  dogWalk(obstacles: ('drift' | 'branch')[], plankLength = 1000): void {
    const x0 = this.x + 150;
    const plankX0 = x0 + DOG_WALK_RAMP;
    const plankX1 = plankX0 + plankLength;
    const x1 = plankX1 + DOG_WALK_RAMP;
    this.layout.dogWalks.push({ x0, plankX0, plankX1, x1 });
    const top = GROUND_TOP + DOG_WALK_HEIGHT;
    const spacing = (plankLength - 200) / Math.max(obstacles.length, 1);
    obstacles.forEach((kind, i) => {
      const x = plankX0 + 150 + spacing * (i + 0.5);
      if (kind === 'drift') {
        this.layout.beamDrifts.push(x);
        this.cookie(x, top + JUMP - 20);
      } else {
        this.layout.beamBranches.push(x - BEAM_BRANCH_LENGTH / 2);
        this.cookie(x, top + WALK);
      }
    });
    // Cookies between the obstacles, which only a dog still up on the plank collects.
    const busy = [...obstacles.map((_, i) => plankX0 + 150 + spacing * (i + 0.5))];
    for (let x = plankX0 + 60; x < plankX1 - 40; x += 110) {
      if (busy.every((b) => Math.abs(b - x) > 110)) this.cookie(x, top + WALK);
    }
    this.ground(x1 - this.x + 300);
  }

  /** Weave poles the dog runs through by itself, with a cookie in every other gap. */
  weave(poles = 12): void {
    const x0 = this.x + 200;
    const x1 = x0 + (poles - 1) * WEAVE_POLE_SPACING;
    this.layout.weaves.push({ x0, x1 });
    for (let x = x0 + WEAVE_POLE_SPACING / 2; x < x1; x += WEAVE_POLE_SPACING * 2) this.cookie(x, GROUND_TOP + WALK);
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
    for (let x = x0 + 120; x < x1 - 60; x += 160) this.cookie(x, GROUND_TOP + WALK);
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
    for (let x = parts.top.min.x + 50; x < parts.top.max.x - 20; x += 70) this.cookie(x, parts.top.max.y + WALK);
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
    this.layout.elfThrows.push({ x, from: x - lead });
    this.cookie(x, GROUND_TOP + HIGH);
    this.ground(550);
  }

  /** A full-grown reindeer to run under, with cookies under its belly. */
  reindeer(): void {
    const x = this.x + 250;
    this.layout.reindeer.push({ x, calf: false });
    this.cookie(x + 40, GROUND_TOP + WALK);
    this.cookie(x + REINDEER_LENGTH - 30, GROUND_TOP + WALK);
    this.ground(REINDEER_LENGTH + 550);
  }

  /** A reindeer calf to jump over. */
  calf(): void {
    const x = this.x + 200;
    this.layout.reindeer.push({ x, calf: true });
    this.cookie(x + CALF_WIDTH / 2 + 30, GROUND_TOP + HIGH);
    this.ground(450);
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
    this.layout.cookies = this.layout.cookies.filter((c) => c.x > startX + COOKIE_RADIUS && c.x < finishX);
    return this.layout;
  }
}
