// Layout checks that prove every released level can be completed at its own
// fixed speed.

import { describe, expect, it } from 'vitest';
import { AIR_JUMP_VELOCITY, SNOWMAN_HEIGHT, SNOWMAN_WIDTH, COOKIE_RADIUS, DOG_HALF_SIZE, GRAVITY, GROUND_TOP, HURDLE_HEIGHT, HURDLE_WIDTH, JUMP_VELOCITY } from '../constants.ts';
import { gapsOf, solidsOf, surfaceAt } from '../course.ts';
import { aabbFromCenter, overlaps } from '../physics.ts';
import { LEVELS, WARMUP } from './registry.ts';

/** Extra room kept on every jump so courses are comfortable, not exact. */
const MARGIN = 20;
/** How far before a cookie a dog can take off for it and still reach it at the top of the jump. */
const RUN_UP = 150;
const airtime = 2 * JUMP_VELOCITY / GRAVITY;
const jumpHeight = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);
const airJumpHeight = (AIR_JUMP_VELOCITY * AIR_JUMP_VELOCITY) / (2 * GRAVITY);

/** How long the dog's feet stay above `height` during a jump from the ground. */
function timeAbove(height: number): number {
  const disc = JUMP_VELOCITY * JUMP_VELOCITY - 2 * GRAVITY * height;
  return (2 * Math.sqrt(Math.max(disc, 0))) / GRAVITY;
}

describe.each([...LEVELS, WARMUP].map((level) => [level.day, level] as const))('level %i', (_day, level) => {
  const layout = level.build();

  it('has gaps the dog can fall into and jump over, the wide ones with the second jump', () => {
    const dogWidth = 2 * DOG_HALF_SIZE.x;
    // The second jump taken at the top of the first: up, then from the top of
    // the second jump down to the snow.
    const secondFall = (AIR_JUMP_VELOCITY + Math.sqrt(AIR_JUMP_VELOCITY ** 2 + 2 * GRAVITY * jumpHeight)) / GRAVITY;
    const reach = level.speed * (airtime / 2 + secondFall);
    for (const [a, b] of gapsOf(layout)) {
      const width = b - a;
      expect(width, `gap at ${a}`).toBeGreaterThan(dogWidth);
      expect(width, `gap at ${a}`).toBeLessThanOrEqual(reach + dogWidth - MARGIN);
    }
  });

  it('has hurdles the dog can clear', () => {
    const needed = HURDLE_WIDTH + 2 * DOG_HALF_SIZE.x + MARGIN;
    expect(level.speed * timeAbove(HURDLE_HEIGHT)).toBeGreaterThanOrEqual(needed);
  });

  it('has snowmen on flat ground that a jump clears', () => {
    const clearDistance = timeAbove(SNOWMAN_HEIGHT + MARGIN) * level.speed;
    for (const x of layout.snowmen) {
      expect(clearDistance, `snowman at ${x}`).toBeGreaterThan(2 * DOG_HALF_SIZE.x + SNOWMAN_WIDTH + MARGIN);
      for (const probe of [x - 150, x, x + SNOWMAN_WIDTH + 150]) {
        expect(surfaceAt(layout, probe), `snowman at ${x}`).toBe(GROUND_TOP);
      }
    }
  });

  it('has every step up lower than a jump', () => {
    for (const table of layout.tables) {
      // The surface just before the table is what the dog jumps from.
      const before = surfaceAt(layout, table.x0 - 1) ?? GROUND_TOP;
      expect(table.top - before, `table at ${table.x0}`).toBeLessThanOrEqual(jumpHeight - 2 * MARGIN);
    }
  });

  it('has checkpoints on solid ground clear of obstacles', () => {
    expect(layout.checkpoints.length).toBeGreaterThan(0);
    for (const x of layout.checkpoints) {
      for (const dx of [-DOG_HALF_SIZE.x, 0, DOG_HALF_SIZE.x]) {
        expect(surfaceAt(layout, x + dx), `checkpoint at ${x}`).toBe(GROUND_TOP);
      }
      for (const h of layout.hurdles) {
        expect(Math.abs(h - x), `checkpoint at ${x}`).toBeGreaterThan(150);
      }
    }
  });

  /** The highest place to stand under `x` that is below `y`, branches included. */
  const standAt = (x: number, y: number) =>
    Math.max(
      surfaceAt(layout, x) ?? GROUND_TOP,
      ...layout.branches.filter((b) => x >= b.x0 && x <= b.x1 && b.top < y).map((b) => b.top),
    );

  /**
   * The highest place to jump from for a cookie at (x, y): under it, or a
   * little before it, since a jump carries the dog forward. A cookie just
   * past a table can be meant for a jump off the table.
   */
  const standBelow = (x: number, y: number) => {
    let best = -Infinity;
    for (let from = x - RUN_UP; from <= x; from += 10) best = Math.max(best, standAt(from, y));
    return best;
  };

  it('has every branch within reach of the ground or a lower branch', () => {
    for (const branch of layout.branches) {
      const from = Math.max(
        GROUND_TOP,
        ...layout.branches.filter((b) => b.top < branch.top && b.x1 >= branch.x0 - 200 && b.x0 <= branch.x1).map((b) => b.top),
      );
      // Reachable from below with the second jump at most.
      expect(branch.top - from, `branch at ${branch.x0}`).toBeLessThanOrEqual(jumpHeight + airJumpHeight - MARGIN);
      // Room to run underneath.
      expect(branch.top - GROUND_TOP, `branch at ${branch.x0}`).toBeGreaterThan(2 * DOG_HALF_SIZE.y + MARGIN);
    }
  });

  it('never asks for a jump under icicles: nothing to jump over there, and no snowball meets the dog there', () => {
    const jumps = [
      ...layout.hurdles,
      ...layout.snowmen,
      ...layout.rings,
      ...gapsOf(layout).flatMap(([a, b]) => [a, b]),
      ...layout.tables.flatMap((t) => [t.x0, t.x1]),
      ...layout.seesaws,
      // Roughly where each snowball meets the dog.
      ...layout.snowballs.map((x) => x - 390),
      ...layout.fallingIcicles.filter((i) => i.drops).map((i) => i.x),
    ];
    const noJumpZones = [
      ...layout.icicles,
      ...layout.fallingIcicles.filter((i) => !i.drops).map((i) => ({ x0: i.x - 9, x1: i.x + 9 })),
    ];
    for (const zone of noJumpZones) {
      for (const x of jumps) {
        const clear = x < zone.x0 - 250 || x > zone.x1 + 60;
        expect(clear, `jump at ${x} near icicles ${zone.x0}–${zone.x1}`).toBe(true);
      }
    }
  });

  it('keeps everything that lifts the dog away from the eaves, so no jump from it hits one', () => {
    const raised = [
      ...layout.tables.flatMap((t) => [t.x0, t.x1]),
      ...layout.aframes.flatMap((a) => [a.x0, a.x0 + 2 * a.halfWidth]),
      ...layout.seesaws.flatMap((x) => [x, x + 440]),
      ...layout.branches.flatMap((b) => [b.x0, b.x1]),
      ...layout.tunnels.flatMap((t) => [t.x0, t.x1]),
    ];
    for (const icicle of layout.fallingIcicles) {
      for (const x of raised) {
        const clear = x < icicle.x - 140 - 200 || x > icicle.x + 140 + 40;
        expect(clear, `raised obstacle at ${x} near the eave at ${icicle.x}`).toBe(true);
      }
    }
  });

  it('has flat, clear ground before every ring for the run-up', () => {
    for (const x of layout.rings) {
      for (let probe = x - 300; probe <= x + 100; probe += 20) {
        expect(surfaceAt(layout, probe), `ring at ${x}`).toBe(GROUND_TOP);
      }
      const others = [...layout.hurdles, ...layout.snowmen, ...layout.rings.filter((r) => r !== x)];
      for (const o of others) expect(Math.abs(o - x), `ring at ${x}`).toBeGreaterThan(250);
    }
  });

  it('has every cookie between the start and the finish, so the total shown is what can be collected', () => {
    for (const c of layout.cookies) {
      expect(c.x, `cookie at ${c.x}`).toBeGreaterThan(layout.startX);
      expect(c.x, `cookie at ${c.x}`).toBeLessThan(layout.finishX);
    }
  });

  it('has no cookie inside an obstacle or out of reach', () => {
    // A cookie may need the second jump, taken at the top of the first.
    const reachAboveSurface = jumpHeight + airJumpHeight + 2 * DOG_HALF_SIZE.y - MARGIN;
    const boxes = solidsOf(layout).flatMap((s) => (s.kind === 'box' ? [s.box] : []));
    for (const c of layout.cookies) {
      const cookieBox = aabbFromCenter(c, { x: COOKIE_RADIUS, y: COOKIE_RADIUS });
      expect(boxes.some((b) => overlaps(cookieBox, b)), `cookie at ${c.x},${c.y}`).toBe(false);
      const below = standBelow(c.x, c.y);
      expect(c.y - COOKIE_RADIUS - below, `cookie at ${c.x},${c.y}`).toBeLessThanOrEqual(reachAboveSurface);
    }
  });

  it('ends after every obstacle and lasts as long as planned', () => {
    const lastObstacle = Math.max(
      ...layout.hurdles,
      ...layout.snowmen,
      ...layout.tables.map((t) => t.x1),
      ...layout.aframes.map((a) => a.x0 + 2 * a.halfWidth),
      ...gapsOf(layout).map((g) => g[1]),
      ...layout.snowballs,
    );
    expect(layout.finishX).toBeGreaterThan(lastObstacle);
    const seconds = (layout.finishX - layout.startX) / level.speed;
    // Doors are a challenge of two to three minutes; the warm-up is a short practice.
    const [shortest, longest] = level === WARMUP ? [30, 90] : [120, 180];
    expect(seconds).toBeGreaterThanOrEqual(shortest);
    expect(seconds).toBeLessThanOrEqual(longest);
  });

  it('builds the same course every time', () => {
    expect(level.build()).toEqual(layout);
  });
});
