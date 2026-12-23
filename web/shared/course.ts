// Course layouts as data, and the geometry queries the rules, the drawing
// and the layout checks share. `builder.ts` lays the courses out.

import type { EffectKind } from './effects.ts';
import {
  SNOWMAN_HEIGHT,
  SNOWMAN_WIDTH,
  SEESAW_HEIGHT,
  SEESAW_LENGTH,
  TUNNEL_HEIGHT,
  TUNNEL_INNER_HEIGHT,
  GROUND_BOTTOM,
  GROUND_TOP,
  HURDLE_HEIGHT,
  HURDLE_WIDTH,
  DOG_WALK_HEIGHT,
  BEAM_GIFT_HEIGHT,
  BEAM_GIFT_WIDTH,
  SNOW_LUMP_HEIGHT,
  SNOW_LUMP_WIDTH,
  REINDEER_HEIGHT,
  REINDEER_START_AHEAD,
  REINDEER_WIDTH,
} from './constants.ts';
import { type Aabb, type Ramp, type Solid, type Vec2, rampHeightAt } from './physics.ts';

/** A treat on the course. A prize bone is worth `value` treats; others are worth one. */
export interface TreatSpot extends Vec2 {
  value?: number;
}

/** How many treats a treat spot is worth. */
export function treatValue(t: { value?: number }): number {
  return t.value ?? 1;
}

/** How many treats the course holds, prize bones counted at their worth. */
export function treatTotal(layout: { cookies: { value?: number }[] }): number {
  return layout.cookies.reduce((sum, c) => sum + treatValue(c), 0);
}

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
  /** A heart high over the roof, for a double jump from it. */
  heart?: boolean;
}

export interface Tunnel {
  x0: number;
  x1: number;
  /** Height of the tunnel's floor above the ground: 0 on the snow, more for one floating in the air. */
  base?: number;
}

export type BranchShape = 'climb' | 'descend' | 'ladder' | 'long' | 'bridge';

/** A power-up waiting on the course. */
export interface PowerUpSpot {
  x: number;
  y: number;
  kind: EffectKind;
}

export interface FallingIcicle {
  x: number;
  drops: boolean;
  /** The top of the shelf it hangs under; without it, it hangs from an eave over the snow. */
  top?: number;
}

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

/** A snowman by its left x, standing on the ground or up on a roof at `base`. */
export interface Snowman {
  x: number;
  base: number;
}

/** Everything that makes up one course. */
export interface CourseLayout {
  /** Snowy ground runs as [from x, to x]. Spaces between runs are gaps. */
  ground: [number, number][];
  /** Left x of each candy-cane hurdle standing on the ground. */
  hurdles: number[];
  /** Snowmen: no collision, but touching one costs a heart. */
  snowmen: Snowman[];
  /** Snowy spruce branches in the air: land on them from above, pass under or jump up through them. */
  branches: Branch[];
  /** Tunnels the dog crawls through by itself, as long as it reaches the mouth on the ground. */
  tunnels: Tunnel[];
  /** X of each ring on a post, to jump through. */
  rings: number[];
  /** Left x of each seesaw plank. */
  seesaws: number[];
  /**
   * Single icicles: `drops` ones fall ahead of the dog, the others stay
   * hanging. One with `top` hangs under the shelf (a branch, spring or
   * crumbling ledge) whose top that is, and drops onto whatever is below it;
   * one without hangs from a cabin eave over the snow.
   */
  fallingIcicles: FallingIcicle[];
  tables: Table[];
  aframes: AFrame[];
  cookies: TreatSpot[];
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
  /**
   * Stretches with a harder upper route above the ground, and what belongs
   * to each upper route. Its branches and cookies are in the lists above
   * too; this only says which ones they are. Calendar doors have none.
   */
  upperRoutes?: UpperRoute[];
  /** Power-ups to pick up by running into them, on courses whose rules have them. Calendar doors have none. */
  powerUps?: PowerUpSpot[];
  /** Springy boughs that fling the dog up when it lands on them (Winter Summit). Calendar doors have none. */
  springs?: Branch[];
  /** Frost-cracked branches that drop a moment after the dog lands on them (Winter Summit). Calendar doors have none. */
  crumbles?: Branch[];
  /** Hearts to catch, each giving back one lost heart (door 23). Most courses have none. */
  hearts?: { x: number; y: number }[];
}

export interface UpperRoute {
  x0: number;
  x1: number;
  branches: Branch[];
  cookies: TreatSpot[];
}

/**
 * The course with its upper routes taken away: only the ground route is
 * left. A course test runs the bot on it, to show the ground route can
 * always be finished on its own.
 */
export function lowerRoute(layout: CourseLayout): CourseLayout {
  const routes = layout.upperRoutes ?? [];
  const branches = new Set(routes.flatMap((r) => r.branches));
  const cookies = new Set(routes.flatMap((r) => r.cookies));
  const { upperRoutes: _, ...rest } = layout;
  return {
    ...rest,
    branches: layout.branches.filter((b) => !branches.has(b)),
    cookies: layout.cookies.filter((c) => !cookies.has(c)),
  };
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

export function snowmanBox({ x, base }: Snowman): Aabb {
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
  // Springs hold like branches; the bounce is a rule of its own. Crumbling branches are not fixed: see the game.
  for (const spring of layout.springs ?? []) solids.push({ kind: 'ledge', ledge: spring });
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
