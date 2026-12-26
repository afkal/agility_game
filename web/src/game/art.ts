// Shape-drawn art. Every picture except the dog is drawn here from simple
// shapes, so it can later be swapped for an image in one place.
//
// The rules use a y-up world with y = 0 at the middle of the view. Phaser
// draws y-down from the top, so world heights go through `sy` first.

import type Phaser from 'phaser';
import {
  GROUND_BOTTOM,
  WORLD_WIDTH,
  GROUND_TOP,
  EAVE_BOTTOM,
  EAVE_HALF_WIDTH,
  EAVE_TOP,
  RING_CENTER_HEIGHT,
  RING_FRAME,
  RING_INNER_RADIUS,
  SEESAW_HEIGHT,
  SEESAW_LENGTH,
  TUNNEL_HEIGHT,
  WORLD_HEIGHT,
} from '../../shared/constants.ts';
import {
  type AFrame,
  type Branch,
  type DogWalk,
  type SnowPile,
  type Table,
  aframeApex,
  dogWalkParts,
  snowPileParts,
} from '../../shared/course.ts';
import {
  BEAM_GIFT_HEIGHT,
  BEAM_GIFT_WIDTH,
  SNOW_LUMP_HEIGHT,
  SNOW_LUMP_WIDTH,
} from '../../shared/constants.ts';
import type { Mood } from '../../shared/levels/registry.ts';
import type { Aabb } from '../../shared/physics.ts';

export const SKY = 0x73adeb;
export const SNOW_WHITE = 0xf7faff;
export const SNOW_SHADE = 0xccdef5;
export const CANDY_RED = 0xd91f29;
export const PINE_GREEN = 0x1a7a40;
export const DARK_PINE = 0x0f572e;
export const GOLD = 0xfacc38;
export const GINGERBREAD = 0xbd6e30;
export const ICING = 0xfffaf0;
const BISCUIT = 0xd9a45c;
const BISCUIT_EDGE = 0xa86f35;
export const HEART_RED = 0xeb2e4d;
const ICE = 0x9edbf2;
const DEEP_WATER = 0x3d78b3;
const TRUNK = 0x6b4529;
const FINNISH_BLUE = 0x0d3d8c;
/** A paler, clear-sky blue for Independence Day. */
export const FINNISH_SKY = 0x9cc9f2;
/** A dusky evening blue for Lucia's day. */
export const DUSK_SKY = 0x3d4a7d;
/** A grey, snow-filled sky for the blizzard. */
export const BLIZZARD_SKY = 0xaab8c8;
/** The deep blue of the longest night. */
export const NIGHT_SKY = 0x101a3a;
/** A clear night sky for the northern lights. */
export const AURORA_SKY = 0x14244a;
/** Colours of the northern lights' ribbons. */
export const AURORA_COLORS = [0x5cf0a8, 0x3fd2d9, 0xb48ce0] as const;
/** Pale, frosty green for the trees on the hills behind the course. */
const FROSTED_PINE = 0x5f9c83;

type G = Phaser.GameObjects.Graphics;

/** Screen y for a world height. */
export function sy(worldY: number): number {
  return WORLD_HEIGHT / 2 - worldY;
}

function rect(g: G, color: number, x0: number, y0: number, x1: number, y1: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRect(x0, sy(y1), x1 - x0, y1 - y0);
}

function circle(g: G, color: number, x: number, y: number, r: number): void {
  g.fillStyle(color, 1);
  g.fillCircle(x, sy(y), r);
}

function triangle(g: G, color: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void {
  g.fillStyle(color, 1);
  g.fillTriangle(ax, sy(ay), bx, sy(by), cx, sy(cy));
}

/** Alternating red and white, for candy-cane stripes. */
export function candyStripe(i: number): number {
  return i % 2 === 0 ? CANDY_RED : SNOW_WHITE;
}

export function drawGround(g: G, x0: number, x1: number): void {
  rect(g, SNOW_WHITE, x0, GROUND_BOTTOM - 200, x1, GROUND_TOP);
  rect(g, SNOW_SHADE, x0, GROUND_BOTTOM - 200, x1, GROUND_TOP - (GROUND_TOP - GROUND_BOTTOM) * 0.45);
}

/** Icy water at the bottom of a gap. */
export function drawPond(g: G, x0: number, x1: number): void {
  rect(g, DEEP_WATER, x0, GROUND_BOTTOM - 200, x1, GROUND_TOP - 60);
  rect(g, ICE, x0, GROUND_TOP - 67, x1, GROUND_TOP - 53);
}

/** A candy-cane post with a gold knob and a green bow. */
export function drawHurdle(g: G, b: Aabb): void {
  const w = b.max.x - b.min.x;
  const stripes = 6;
  const h = (b.max.y - b.min.y) / stripes;
  for (let i = 0; i < stripes; i++) {
    rect(g, candyStripe(i), b.min.x, b.min.y + h * i, b.max.x, b.min.y + h * (i + 1));
  }
  const cx = b.min.x + w / 2;
  circle(g, GOLD, cx, b.max.y + 6, 8);
  g.fillStyle(PINE_GREEN, 1);
  for (const dx of [-9, 9]) g.fillEllipse(cx + dx, sy(b.max.y - 8), 16, 10);
}

/** A snowman with a carrot nose, a red scarf and a top hat, standing on the course. */
export function drawSnowman(g: G, x: number, width: number, height: number, base = GROUND_TOP): void {
  const cx = x + width / 2;
  const bottom = width * 0.48;
  const middle = width * 0.36;
  const head = width * 0.27;
  const middleY = base + 2 * bottom + middle * 0.6;
  const headY = base + height - head;
  g.fillStyle(SNOW_SHADE, 1);
  g.fillEllipse(cx, sy(base + 2), width * 1.2, 8);
  for (const [r, y] of [
    [bottom, base + bottom],
    [middle, middleY],
    [head, headY],
  ] as const) {
    circle(g, SNOW_WHITE, cx, y, r);
    g.lineStyle(1.5, SNOW_SHADE, 1);
    g.strokeCircle(cx, sy(y), r);
  }
  g.lineStyle(0, 0, 0);
  // Coal buttons and eyes.
  for (const dy of [-6, 4]) circle(g, 0x2b2b33, cx, middleY + dy, 2.2);
  for (const dx of [-4, 4]) circle(g, 0x2b2b33, cx + dx, headY + 3, 1.8);
  // A carrot nose pointing at the oncoming dog.
  triangle(g, 0xf28c28, cx - 1, headY + 1, cx - 1, headY - 3, cx - 14, headY - 1);
  // Red scarf with a loose end.
  rect(g, CANDY_RED, cx - head - 1, headY - head - 4, cx + head + 1, headY - head + 2);
  rect(g, CANDY_RED, cx + 2, headY - head - 14, cx + 8, headY - head - 2);
  // Top hat.
  rect(g, 0x2b2b33, cx - head - 3, headY + head - 3, cx + head + 3, headY + head + 1);
  rect(g, 0x2b2b33, cx - head * 0.7, headY + head, cx + head * 0.7, headY + head + 14);
  rect(g, CANDY_RED, cx - head * 0.7, headY + head + 1, cx + head * 0.7, headY + head + 4);
}

/** A snowy spruce branch in the air, with a few baubles hanging under it. */
export function drawBranch(g: G, b: Branch, plain = false): void {
  rect(g, TRUNK, b.x0 - 6, b.top - 14, b.x1, b.top - 6);
  g.fillStyle(PINE_GREEN, 1);
  for (let x = b.x0 + 6; x < b.x1; x += 22) {
    g.fillEllipse(x, sy(b.top - 12), 34, 20);
  }
  g.fillStyle(DARK_PINE, 1);
  for (let x = b.x0 + 17; x < b.x1 - 6; x += 22) {
    g.fillEllipse(x, sy(b.top - 18), 22, 12);
  }
  g.fillStyle(SNOW_WHITE, 1);
  g.fillRoundedRect(b.x0 - 8, sy(b.top + 3), b.x1 - b.x0 + 14, 9, 4.5);
  // On a wintry (not Christmassy) course the branches carry snow, not baubles.
  if (plain) {
    g.fillStyle(SNOW_WHITE, 0.9);
    for (let x = b.x0 + 20; x < b.x1 - 10; x += 47) g.fillEllipse(x, sy(b.top - 20), 14, 7);
    return;
  }
  const colors = [CANDY_RED, GOLD, CANDY_RED];
  const step = (b.x1 - b.x0) / (colors.length + 1);
  colors.forEach((color, i) => {
    const x = b.x0 + step * (i + 1);
    rect(g, 0x8a8a8a, x - 0.75, b.top - 27, x + 0.75, b.top - 18);
    circle(g, color, x, b.top - 31, 6);
  });
}

const FROST = 0xe4f1ff;
const PALE_WOOD = 0xb7a58c;
const COLD_WATER = 0x1d3f63;
const FLOE = 0xe9f4fb;

/**
 * A spring branch (Winter Summit): a springy spruce bough, bowed under a
 * thick cushion of snow, on a curled root that shows it gives. `dip` (0 to 1)
 * bends it down, for the moment the dog lands. Wintry, not Christmassy.
 */
export function drawSpring(g: G, b: Branch, dip = 0): void {
  const sag = 10 * dip;
  const mid = (b.x0 + b.x1) / 2;
  // The curled root under it: two loops, the sign of a spring.
  g.lineStyle(4, TRUNK, 1);
  for (const dx of [-30, 30]) g.strokeEllipse(mid + dx, sy(b.top - 26 + sag / 2), 22, 18 - sag * 0.6);
  rect(g, TRUNK, b.x0 - 4, b.top - 13 + sag, b.x1 + 4, b.top - 6 + sag);
  g.fillStyle(PINE_GREEN, 1);
  for (let x = b.x0 + 8; x < b.x1; x += 20) g.fillEllipse(x, sy(b.top - 10 + sag), 30, 16);
  // The snow cushion, thicker in the middle.
  g.fillStyle(SNOW_WHITE, 1);
  g.fillRoundedRect(b.x0 - 8, sy(b.top + 10 - sag), b.x1 - b.x0 + 16, 14, 7);
  g.fillEllipse(mid, sy(b.top + 10 - sag), (b.x1 - b.x0) * 0.6, 14);
  g.fillStyle(SNOW_SHADE, 1);
  g.fillRoundedRect(b.x0 - 4, sy(b.top - 1 - sag), b.x1 - b.x0 + 8, 4, 2);
}

/**
 * A crumbling branch (Winter Summit): a pale, frost-cracked branch with a
 * thin crust of snow. Drawn around its own origin at (b.x0, b.top) so the
 * play scene can shake and drop it by moving the graphics.
 */
export function drawCrumble(g: G, b: Branch): void {
  const len = b.x1 - b.x0;
  // Local coordinates: x from the branch's start, y down from its top.
  g.fillStyle(PALE_WOOD, 1);
  g.fillRect(-6, 4, len + 8, 11);
  // Cracks.
  g.lineStyle(2, 0x6f604e, 1);
  for (let x = 30; x < len - 10; x += 55) {
    g.lineBetween(x, 4, x + 8, 10);
    g.lineBetween(x + 8, 10, x + 3, 15);
  }
  // Frost on top, icicles hanging under it.
  g.fillStyle(FROST, 1);
  g.fillRoundedRect(-8, -4, len + 12, 8, 4);
  g.fillStyle(SNOW_WHITE, 0.85);
  for (let x = 14; x < len; x += 38) g.fillTriangle(x - 4, 15, x + 4, 15, x, 26);
}

/**
 * A lake (Winter Summit): dark, cold open water too wide to jump, with ice
 * floes and a frozen rim on each shore.
 */
export function drawLake(g: G, x0: number, x1: number): void {
  rect(g, COLD_WATER, x0, GROUND_BOTTOM - 200, x1, GROUND_TOP - 60);
  // Ripples.
  g.lineStyle(2, 0x2f5f8a, 0.8);
  for (let x = x0 + 40, i = 0; x < x1 - 60; x += 130, i++) g.lineBetween(x, sy(GROUND_TOP - 75 - (i % 3) * 18), x + 50, sy(GROUND_TOP - 75 - (i % 3) * 18));
  // Ice floes riding on the water, spaced by a fixed pattern so the drawing is the same every time.
  g.fillStyle(FLOE, 1);
  for (let x = x0 + 120, i = 0; x < x1 - 160; x += 260 + (i % 4) * 70, i++) {
    const w = 70 + ((i * 37) % 60);
    g.fillEllipse(x, sy(GROUND_TOP - 62), w, 12);
  }
  // The frozen rim on both shores.
  g.fillStyle(ICE, 1);
  g.fillTriangle(x0, sy(GROUND_TOP - 40), x0 + 70, sy(GROUND_TOP - 62), x0, sy(GROUND_TOP - 70));
  g.fillTriangle(x1, sy(GROUND_TOP - 40), x1 - 70, sy(GROUND_TOP - 62), x1, sy(GROUND_TOP - 70));
}

/**
 * The sky high above the hills, for a tall course: stars that thicken with
 * height and bands of northern lights, drawn above the first screen (screen
 * y below 0), for a layer that moves slower than the course.
 */
export function drawHighSky(g: G): void {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const y = -1600 * Math.sqrt(random());
    g.fillStyle(0xffffff, 0.4 + random() * 0.6);
    g.fillCircle(random() * WORLD_WIDTH, y, random() < 0.1 ? 2.2 : 1.2);
  }
  AURORA_COLORS.forEach((color, i) => {
    g.fillStyle(color, 0.16);
    const base = -500 - i * 260;
    for (let x = -40; x < WORLD_WIDTH + 40; x += 40) g.fillEllipse(x, base + Math.sin(x / 170 + i) * 60, 90, 140);
  });
}

/** A snowy rock and a bare birch, to show an island in a lake. */
export function drawIslandRock(g: G, x: number): void {
  g.fillStyle(0x8c96a3, 1);
  g.fillEllipse(x, sy(GROUND_TOP + 18), 110, 50);
  g.fillStyle(SNOW_WHITE, 1);
  g.fillEllipse(x - 6, sy(GROUND_TOP + 34), 90, 22);
  // A bare birch: white trunk, dark marks, thin twigs.
  rect(g, 0xf3f3ee, x + 60, GROUND_TOP, x + 68, GROUND_TOP + 150);
  g.fillStyle(0x333333, 1);
  for (const h of [30, 70, 110]) g.fillRect(x + 60, sy(GROUND_TOP + h), 5, 3);
  g.lineStyle(2, 0x6b5a4a, 1);
  g.lineBetween(x + 64, sy(GROUND_TOP + 120), x + 40, sy(GROUND_TOP + 160));
  g.lineBetween(x + 64, sy(GROUND_TOP + 135), x + 90, sy(GROUND_TOP + 170));
}

/**
 * A ring on a striped post, to jump through: its post and the far half of
 * the ring, behind the dog. `drawRingFront` draws the near half over the dog,
 * so the dog seems to pass through it.
 */
export function drawRing(g: G, x: number): void {
  const centre = GROUND_TOP + RING_CENTER_HEIGHT;
  const bottom = centre - RING_INNER_RADIUS - RING_FRAME;
  const stripes = 5;
  const h = (bottom - GROUND_TOP) / stripes;
  for (let i = 0; i < stripes; i++) rect(g, candyStripe(i), x - 4, GROUND_TOP + h * i, x + 4, GROUND_TOP + h * (i + 1));
  drawRingHalf(g, x, Math.PI / 2, (3 * Math.PI) / 2);
}

/** The near half of a ring, drawn over the dog. */
export function drawRingFront(g: G, x: number): void {
  drawRingHalf(g, x, -Math.PI / 2, Math.PI / 2);
}

/** Half the ring's frame, as an arc of its narrow ellipse from angle `from` to `to`. */
function drawRingHalf(g: G, x: number, from: number, to: number): void {
  const cy = sy(GROUND_TOP + RING_CENTER_HEIGHT);
  const rx = RING_FRAME * 2;
  const ry = RING_INNER_RADIUS + RING_FRAME / 2;
  const points = Array.from({ length: 25 }, (_, i) => {
    const a = from + ((to - from) * i) / 24;
    return { x: x + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  }) as Phaser.Math.Vector2[];
  g.lineStyle(RING_FRAME, GOLD, 1);
  g.strokePoints(points, false);
  g.lineStyle(3, CANDY_RED, 1);
  g.strokePoints(points, false);
  g.lineStyle(0, 0, 0);
}

/**
 * The snowy eave of an elf's cabin, high over a single icicle: red roof
 * boards with a wooden edge and a thick load of snow on top.
 */
export function drawEave(g: G, x: number): void {
  const x0 = x - EAVE_HALF_WIDTH;
  const x1 = x + EAVE_HALF_WIDTH;
  const bottom = GROUND_TOP + EAVE_BOTTOM;
  const top = GROUND_TOP + EAVE_TOP;
  rect(g, 0x6b3b22, x0, bottom, x1, bottom + 22);
  rect(g, CANDY_RED, x0, bottom + 22, x1, top - 26);
  g.fillStyle(0xa8171f, 1);
  for (let px = x0 + 20; px < x1; px += 34) g.fillRect(px, sy(top - 26), 4, top - 26 - (bottom + 22));
  g.fillStyle(SNOW_WHITE, 1);
  g.fillRoundedRect(x0 - 10, sy(top), x1 - x0 + 20, 30, 14);
  for (const dx of [-90, -20, 60, 110]) g.fillEllipse(x + dx, sy(top - 26), 46, 18);
}

/** A single icicle, wide end up, from `top` down to `bottom` (world heights). */
export function drawFallingIcicle(g: G, x: number, top: number, bottom: number): void {
  g.fillStyle(0x2f6f9e, 1);
  g.fillTriangle(x - 11, sy(top), x + 11, sy(top), x, sy(bottom - 3));
  g.fillStyle(0x8fd0f0, 1);
  g.fillTriangle(x - 8, sy(top), x + 8, sy(top), x, sy(bottom));
  g.fillStyle(0xffffff, 0.85);
  g.fillTriangle(x - 3, sy(top), x + 1, sy(top), x - 1, sy(top - (top - bottom) * 0.5));
}

/** The seesaw's base: a little gift-wrapped block the plank pivots on. */
export function drawSeesawBase(g: G, x0: number): void {
  const pivot = x0 + SEESAW_LENGTH / 2;
  triangle(g, CANDY_RED, pivot - 34, GROUND_TOP, pivot + 34, GROUND_TOP, pivot, GROUND_TOP + SEESAW_HEIGHT / 2 - 6);
  rect(g, GOLD, pivot - 5, GROUND_TOP, pivot + 5, GROUND_TOP + SEESAW_HEIGHT / 2 - 12);
}

/** The seesaw plank where it is now. */
export function drawSeesawPlank(g: G, from: { x: number; y: number }, to: { x: number; y: number }): void {
  g.lineStyle(14, 0x8a5a2b, 1);
  g.lineBetween(from.x, sy(from.y - 7), to.x, sy(to.y - 7));
  g.lineStyle(4, SNOW_WHITE, 1);
  g.lineBetween(from.x, sy(from.y + 1), to.x, sy(to.y + 1));
  g.lineStyle(0, 0, 0);
}

/** A small flag for the progress count in the corner of the view. */
export function drawFlagIcon(g: G, x: number, y: number): void {
  g.fillStyle(TRUNK, 1);
  g.fillRect(x - 2, y - 20, 4, 40);
  g.fillStyle(GOLD, 1);
  g.fillTriangle(x + 2, y - 20, x + 2, y, x + 30, y - 10);
}

/** Agility tables are giant Christmas presents with snow on top. */
export function drawTable(g: G, t: Table): void {
  if (t.look === 'house') return drawHouse(g, t);
  if (t.look === 'chimney') return drawChimney(g, t);
  const cx = (t.x0 + t.x1) / 2;
  rect(g, CANDY_RED, t.x0, GROUND_TOP, t.x1, t.top);
  rect(g, GOLD, cx - 9, GROUND_TOP, cx + 9, t.top);
  rect(g, GOLD, t.x0, t.top - 29, t.x1, t.top - 15);
  rect(g, SNOW_WHITE, t.x0 - 4, t.top - 8, t.x1 + 4, t.top + 2);
  g.fillStyle(GOLD, 1);
  for (const dx of [-16, 16]) g.fillEllipse(cx + dx, sy(t.top + 7), 32, 18);
}

const HOUSE_RED = 0xa8322d;
const HOUSE_TRIM = 0xf3ead8;
const BRICK = 0x9c4a36;

/** A red wooden house with lit windows and a thick layer of snow on its flat roof, to run along. */
function drawHouse(g: G, t: Table): void {
  const width = t.x1 - t.x0;
  rect(g, HOUSE_RED, t.x0, GROUND_TOP, t.x1, t.top - 14);
  // Board lines.
  g.lineStyle(1, 0x7d2420, 0.6);
  for (let x = t.x0 + 14; x < t.x1 - 4; x += 14) g.lineBetween(x, sy(GROUND_TOP), x, sy(t.top - 14));
  g.lineStyle(0, 0, 0);
  // White corner boards and eaves.
  rect(g, HOUSE_TRIM, t.x0, GROUND_TOP, t.x0 + 6, t.top - 14);
  rect(g, HOUSE_TRIM, t.x1 - 6, GROUND_TOP, t.x1, t.top - 14);
  rect(g, HOUSE_TRIM, t.x0 - 6, t.top - 22, t.x1 + 6, t.top - 12);
  // Windows, a row for each floor.
  const floors = Math.max(1, Math.floor((t.top - GROUND_TOP - 40) / 90));
  const across = Math.max(1, Math.floor(width / 90));
  for (let f = 0; f < floors; f++) {
    const y = GROUND_TOP + 40 + f * 90;
    for (let i = 0; i < across; i++) {
      const wx = t.x0 + (width / across) * (i + 0.5);
      rect(g, HOUSE_TRIM, wx - 17, y - 3, wx + 17, y + 45);
      rect(g, WINDOW_LIGHT, wx - 13, y + 1, wx + 13, y + 41);
      rect(g, HOUSE_TRIM, wx - 1.5, y + 1, wx + 1.5, y + 41);
      rect(g, HOUSE_TRIM, wx - 13, y + 19, wx + 13, y + 22);
    }
  }
  // Snow on the roof, a little rounded and hanging over the edges.
  rect(g, SNOW_WHITE, t.x0 - 8, t.top - 12, t.x1 + 8, t.top + 4);
  g.fillStyle(SNOW_WHITE, 1);
  g.fillEllipse(t.x0 - 6, sy(t.top - 10), 16, 12);
  g.fillEllipse(t.x1 + 6, sy(t.top - 10), 16, 12);
}

/** A brick chimney with a snow cap and a wisp of smoke. */
function drawChimney(g: G, t: Table): void {
  rect(g, BRICK, t.x0, t.top - 60, t.x1, t.top - 6);
  g.lineStyle(1, 0x6e3122, 0.7);
  for (let y = t.top - 50; y < t.top - 6; y += 10) g.lineBetween(t.x0, sy(y), t.x1, sy(y));
  g.lineStyle(0, 0, 0);
  rect(g, 0x5a2a1d, t.x0 - 3, t.top - 10, t.x1 + 3, t.top - 4);
  rect(g, SNOW_WHITE, t.x0 - 5, t.top - 6, t.x1 + 5, t.top + 3);
  g.fillStyle(0xe6ecf3, 0.55);
  for (const [dx, dy, r] of [[6, 18, 8], [14, 32, 10], [24, 48, 12]] as const) g.fillCircle(t.x0 + 20 + dx, sy(t.top + dy), r);
}

/** Candy-striped chevrons. */
export function drawAFrame(g: G, a: AFrame): void {
  const left = a.x0;
  const right = a.x0 + 2 * a.halfWidth;
  const apex = aframeApex(a);
  [CANDY_RED, SNOW_WHITE, CANDY_RED, SNOW_WHITE].forEach((color, i) => {
    const t = i * 0.22;
    const shrink = (right - left) * t * 0.5;
    triangle(g, color, left + shrink, GROUND_TOP, right - shrink, GROUND_TOP, apex.x, apex.y - a.height * t * 0.9);
  });
  circle(g, GOLD, apex.x, apex.y + 4, 10);
}

/**
 * A spruce. `snowy` ones, for the hills behind the course, are paler and
 * heavy with snow, so the dog and the obstacles stand out in front of them.
 */
export function drawPine(g: G, x: number, baseY: number, height: number, snowy = false): void {
  const w = height * 0.45;
  rect(g, TRUNK, x - w * 0.09, baseY, x + w * 0.09, baseY + height * 0.2);
  [1, 0.78, 0.55].forEach((scale, i) => {
    const y0 = baseY + height * (0.15 + i * 0.22);
    const half = w * scale;
    const top = y0 + height * 0.42;
    triangle(g, snowy ? FROSTED_PINE : DARK_PINE, x - half, y0, x + half, y0, x, top);
    if (snowy) {
      // Snow over the upper half of each tier and a fringe along its bottom.
      triangle(g, SNOW_WHITE, x - half * 0.6, y0 + height * 0.17, x + half * 0.6, y0 + height * 0.17, x, top);
      g.fillStyle(SNOW_WHITE, 1);
      for (let k = -2; k <= 2; k++) g.fillEllipse(x + (half * k) / 2.6, sy(y0 + 2), half * 0.42, 7);
    } else {
      triangle(g, SNOW_WHITE, x - half * 0.35, y0 + height * 0.28, x + half * 0.35, y0 + height * 0.28, x, top);
    }
  });
}

/** Candy-cane gate posts, a banner, and a big tree with presents behind the line. */
export function drawFinish(g: G, x: number): void {
  const base = GROUND_TOP;
  drawPine(g, x + 330, base, 320);
  g.fillStyle(GOLD, 1);
  g.fillPoints(starPoints(x + 330, sy(base + 330), 18) as Phaser.Math.Vector2[], true);
  for (const [dx, w, h, color] of [
    [260, 50, 40, CANDY_RED],
    [400, 60, 50, PINE_GREEN],
    [330, 40, 30, GOLD],
  ] as const) {
    rect(g, color, x + dx - w / 2, base, x + dx + w / 2, base + h);
    rect(g, SNOW_WHITE, x + dx - 4, base, x + dx + 4, base + h);
  }
  for (const dx of [-110, 110]) {
    for (let i = 0; i < 10; i++) {
      rect(g, candyStripe(i), x + dx - 7, base + i * 22, x + dx + 7, base + (i + 1) * 22);
    }
  }
  rect(g, GOLD, x - 120, base + 208, x + 120, base + 242);
  rect(g, CANDY_RED, x - 114, base + 214, x + 114, base + 236);
}

export function starPoints(cx: number, cy: number, r: number): { x: number; y: number }[] {
  return Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
  });
}

/**
 * A checkpoint on a little pole; it changes once the dog has passed it. Most
 * doors fly a flag that turns gold. On Independence Day it is a Finnish flag
 * with a gold knob once passed; on Lucia's day a candle lantern that lights up.
 */
export function drawCheckpoint(g: G, x: number, reached: boolean, mood: Mood = 'christmas'): void {
  g.clear();
  if (mood === 'lucia') {
    drawLantern(g, x, reached);
    return;
  }
  rect(g, TRUNK, x - 3, GROUND_TOP, x + 3, GROUND_TOP + 96);
  if (mood === 'finnish') {
    const top = GROUND_TOP + 92;
    rect(g, SNOW_WHITE, x + 3, top - 30, x + 51, top);
    rect(g, FINNISH_BLUE, x + 3, top - 19, x + 51, top - 11);
    rect(g, FINNISH_BLUE, x + 16, top - 30, x + 24, top);
    if (reached) circle(g, GOLD, x, GROUND_TOP + 100, 6);
    return;
  }
  triangle(g, reached ? GOLD : PINE_GREEN, x + 3, GROUND_TOP + 88, x + 3, GROUND_TOP + 58, x + 45, GROUND_TOP + 73);
}

/** A candle lantern on a post, for Lucia's day: dark until the dog passes, then glowing warm. */
function drawLantern(g: G, x: number, lit: boolean): void {
  const FRAME = 0x2e2420;
  const bottom = GROUND_TOP + 100;
  const top = bottom + 44;
  const middle = (bottom + top) / 2;
  rect(g, FRAME, x - 3, GROUND_TOP, x + 3, bottom);
  if (lit) {
    g.fillStyle(0xffd27a, 0.2);
    g.fillCircle(x, sy(middle), 52);
    g.fillStyle(0xffd27a, 0.35);
    g.fillCircle(x, sy(middle), 32);
  }
  // Frame, glass, a roof and a ring to hang it by.
  rect(g, FRAME, x - 17, bottom, x + 17, top);
  rect(g, lit ? 0xfff0bd : 0x4a5370, x - 12, bottom + 5, x + 12, top - 5);
  rect(g, FRAME, x - 1.5, bottom + 5, x + 1.5, top - 5);
  triangle(g, FRAME, x - 21, top, x + 21, top, x, top + 14);
  g.lineStyle(3, FRAME, 1);
  g.strokeCircle(x, sy(top + 18), 5);
  g.lineStyle(0, 0, 0);
  // The candle, burning once lit.
  rect(g, lit ? SNOW_WHITE : 0xb9bfcc, x - 4, bottom + 6, x + 4, bottom + 20);
  if (lit) {
    triangle(g, 0xffb347, x - 4, bottom + 24, x + 4, bottom + 24, x, bottom + 35);
    circle(g, 0xffb347, x, bottom + 24, 4);
    circle(g, 0xfff6d5, x, bottom + 25, 2);
  }
}

/**
 * An agility tunnel: a ribbed green tube with snow on top. It is drawn in
 * front of the dog, so the dog disappears inside while it crawls through.
 */
export function drawTunnel(g: G, x0: number, x1: number, base = 0): void {
  const bottom = GROUND_TOP + base;
  const top = bottom + TUNNEL_HEIGHT;
  const middle = (top + bottom) / 2;
  const height = top - bottom;
  rect(g, PINE_GREEN, x0, bottom, x1, top);
  for (let x = x0 + 14; x < x1 - 8; x += 26) rect(g, DARK_PINE, x, bottom, x + 6, top);
  g.fillStyle(SNOW_WHITE, 1);
  g.fillRoundedRect(x0 - 4, sy(top + 6), x1 - x0 + 8, 12, 6);
  // Dark mouths at both ends, with a red rim.
  for (const x of [x0, x1]) {
    g.fillStyle(CANDY_RED, 1);
    g.fillEllipse(x, sy(middle), 30, height + 6);
    g.fillStyle(0x1d2a33, 1);
    g.fillEllipse(x, sy(middle - 3), 20, height - 10);
  }
}

/**
 * A little gingerbread man of the given height, centred on (0, 0) in screen
 * coordinates, for drawing into a container.
 */
export function drawGingerbreadMan(g: G, height: number, cx = 0, cy = 0): void {
  const s = height / 40;
  g.fillStyle(GINGERBREAD, 1);
  g.fillCircle(cx, cy - 12 * s, 7 * s);
  g.fillRoundedRect(cx - 7.5 * s, cy - 12 * s, 15 * s, 22 * s, 7 * s);
  g.fillRoundedRect(cx - 13 * s, cy - 7 * s, 26 * s, 6 * s, 3 * s);
  g.fillRoundedRect(cx - 8.5 * s, cy + 4 * s, 6.4 * s, 13 * s, 3 * s);
  g.fillRoundedRect(cx + 2.1 * s, cy + 4 * s, 6.4 * s, 13 * s, 3 * s);
  g.fillStyle(ICING, 1);
  for (const x of [-2.5, 2.5]) g.fillCircle(cx + x * s, cy - 13.5 * s, 1.2 * s);
  for (const y of [-2, 3]) g.fillCircle(cx, cy + y * s, 1.5 * s);
}

/**
 * A bone-shaped dog biscuit of the given width, tilted a little, centred on
 * (0, 0) in screen coordinates: the treat on courses outside the calendar.
 */
export function drawDogBiscuit(g: G, width: number, cx = 0, cy = 0): void {
  const s = width / 40;
  const tilt = -0.35;
  const at = (x: number, y: number) => ({ x: cx + (x * Math.cos(tilt) - y * Math.sin(tilt)) * s, y: cy + (x * Math.sin(tilt) + y * Math.cos(tilt)) * s });
  const bone = (grow: number, color: number) => {
    g.fillStyle(color, 1);
    for (const [x, y] of [[-14, -4.5], [-14, 4.5], [14, -4.5], [14, 4.5]] as const) {
      const p = at(x, y);
      g.fillCircle(p.x, p.y, (5.5 + grow) * s);
    }
    const shaft = [at(-14, -3.5 - grow), at(14, -3.5 - grow), at(14, 3.5 + grow), at(-14, 3.5 + grow)];
    g.fillPoints(shaft as Phaser.Math.Vector2[], true);
  };
  bone(1.3, BISCUIT_EDGE);
  bone(0, BISCUIT);
  // Baked dots, as on a real biscuit.
  g.fillStyle(BISCUIT_EDGE, 1);
  for (const [x, y] of [[-6, -1], [0, 1.5], [6, -1]] as const) {
    const p = at(x, y);
    g.fillCircle(p.x, p.y, 1.1 * s);
  }
  g.fillStyle(0xf3d9a8, 1);
  const shine = at(-14, -5.5);
  g.fillCircle(shine.x, shine.y, 1.8 * s);
}

/** A snowball centred on (0, 0), with marks so the rolling shows. */
export function drawSnowball(g: G, r: number, cx = 0, cy = 0): void {
  // A blue-grey rim and a shaded lower side, so the ball stands out against the snowy ground.
  g.fillStyle(0x7f9cc4, 1);
  g.fillCircle(cx, cy, r);
  g.fillStyle(0xb9cde6, 1);
  g.fillCircle(cx, cy, r - 2.5);
  g.fillStyle(SNOW_WHITE, 1);
  g.fillCircle(cx - r * 0.12, cy - r * 0.14, r * 0.78);
  g.fillStyle(0x9fb8d6, 1);
  g.fillCircle(cx + r * 0.45, cy + r * 0.1, r * 0.11);
  g.fillCircle(cx - r * 0.3, cy + r * 0.45, r * 0.09);
  g.fillCircle(cx + r * 0.05, cy - r * 0.45, r * 0.07);
}

/** A heart centred on (0, 0). */
export function drawHeart(g: G, size: number, color: number, alpha = 1, cx = 0, cy = 0): void {
  const r = size * 0.3;
  g.fillStyle(color, alpha);
  g.fillCircle(cx - r * 0.72, cy - r * 0.35, r);
  g.fillCircle(cx + r * 0.72, cy - r * 0.35, r);
  g.fillTriangle(cx - r * 1.6, cy - r * 0.1, cx + r * 1.6, cy - r * 0.1, cx, cy + r * 1.75);
}

/** Far hills and nearer hills with pines, drawn for one backdrop tile. */
export function drawHill(g: G, near: boolean): void {
  if (near) {
    g.fillStyle(0xe8f2ff, 1);
    g.fillEllipse(0, sy(-290), 520, 240);
    for (const [dx, h] of [
      [-90, 90],
      [-30, 120],
      [60, 100],
    ] as const) {
      drawPine(g, dx, -220, h, true);
    }
  } else {
    g.fillStyle(0xd6e8fa, 1);
    g.fillEllipse(0, sy(-260), 640, 340);
  }
}

const WOOD = 0x9a6a3a;
const DARK_WOOD = 0x6e4a26;
export const REINDEER_BROWN = 0x8a6040;
const REINDEER_DARK = 0x5a3c26;
const ANTLER = 0xd9c7a3;

/** The dog walk: striped ramps and a wooden plank with snow along the top, on candy-cane legs. */
export function drawDogWalk(g: G, w: DogWalk): void {
  const { up, plank, down } = dogWalkParts(w);
  // Legs under the plank.
  for (let x = plank.x0 + 40; x < plank.x1 - 20; x += 240) {
    for (let i = 0; i < 6; i++) rect(g, candyStripe(i), x - 5, GROUND_TOP + (i * (plank.top - GROUND_TOP)) / 6, x + 5, GROUND_TOP + ((i + 1) * (plank.top - GROUND_TOP)) / 6);
  }
  const thick = 14;
  for (const ramp of [up, down]) {
    g.fillStyle(WOOD, 1);
    g.fillPoints(
      [
        { x: ramp.start.x, y: sy(ramp.start.y) },
        { x: ramp.end.x, y: sy(ramp.end.y) },
        { x: ramp.end.x, y: sy(ramp.end.y - thick) },
        { x: ramp.start.x, y: sy(ramp.start.y - thick) },
      ] as Phaser.Math.Vector2[],
      true,
    );
    g.lineStyle(4, SNOW_WHITE, 1);
    g.lineBetween(ramp.start.x, sy(ramp.start.y + 1), ramp.end.x, sy(ramp.end.y + 1));
    g.lineStyle(0, 0, 0);
  }
  rect(g, WOOD, plank.x0, plank.top - thick, plank.x1, plank.top);
  rect(g, DARK_WOOD, plank.x0, plank.top - thick, plank.x1, plank.top - thick + 3);
  rect(g, SNOW_WHITE, plank.x0, plank.top - 1, plank.x1, plank.top + 3);
}

/** A rounded heap of snow standing on `baseY`, `width` across and `height` tall. */
function drawDome(g: G, x: number, baseY: number, width: number, height: number): void {
  const points = (dx: number, dy: number) =>
    Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * Math.PI;
      return { x: x + dx - (Math.cos(a) * width) / 2, y: sy(baseY + dy + Math.sin(a) ** 0.8 * height) };
    }) as Phaser.Math.Vector2[];
  g.fillStyle(SNOW_SHADE, 1);
  g.fillPoints(points(4, -2), true);
  g.fillStyle(SNOW_WHITE, 1);
  g.fillPoints(points(0, 0), true);
}

const GIFT_COLORS = [[0xd62f3a, GOLD], [0x2e9e5b, 0xd62f3a], [0x3b6fd8, SNOW_WHITE], [GOLD, 0x2e9e5b]] as const;

/** A gift box on the dog walk's plank, wrapped in a colour picked by where it stands. */
export function drawBeamGift(g: G, x: number, plankTop: number): void {
  const [paper, ribbon] = GIFT_COLORS[Math.abs(Math.round(x / 7)) % GIFT_COLORS.length]!;
  const x0 = x - BEAM_GIFT_WIDTH / 2;
  const x1 = x + BEAM_GIFT_WIDTH / 2;
  const top = plankTop + BEAM_GIFT_HEIGHT;
  rect(g, 0x00000, x0 + 3, plankTop, x1 + 3, top - 3);
  rect(g, paper, x0, plankTop, x1, top);
  rect(g, ribbon, x - 4, plankTop, x + 4, top);
  rect(g, ribbon, x0, plankTop + BEAM_GIFT_HEIGHT * 0.45, x1, plankTop + BEAM_GIFT_HEIGHT * 0.45 + 6);
  // A bow on top.
  g.fillStyle(ribbon, 1);
  g.fillEllipse(x - 8, sy(top + 5), 16, 10);
  g.fillEllipse(x + 8, sy(top + 5), 16, 10);
  circle(g, ribbon, x, top + 4, 4);
}

/** Weave poles, every other one drawn in front of the dog; `front` picks which set this is. */
export function drawWeavePoles(g: G, x0: number, x1: number, spacing: number, front: boolean): void {
  let i = 0;
  for (let x = x0; x <= x1 + 0.5; x += spacing, i++) {
    if ((i % 2 === 1) !== front) continue;
    for (let k = 0; k < 6; k++) rect(g, candyStripe(k), x - 4, GROUND_TOP + k * 20, x + 4, GROUND_TOP + (k + 1) * 20);
    circle(g, GOLD, x, GROUND_TOP + 124, 5);
  }
}

/** Glassy ice over the snow from x0 to x1. */
export function drawIce(g: G, x0: number, x1: number): void {
  rect(g, 0xbfe6f7, x0, GROUND_TOP - 10, x1, GROUND_TOP + 1);
  rect(g, 0x8fcbe8, x0, GROUND_TOP - 10, x1, GROUND_TOP - 7);
  g.fillStyle(0xffffff, 0.8);
  for (let x = x0 + 30; x < x1 - 30; x += 90) g.fillRect(x, sy(GROUND_TOP - 2), 34, 2);
}

/** A snow pile, with its icy slide down the far side. */
export function drawSnowPile(g: G, pile: SnowPile): void {
  const { up, shelf, top, slide } = snowPileParts(pile);
  const base = GROUND_TOP - 12;
  const outline = [
    { x: up.start.x - 20, y: base },
    { x: up.start.x, y: GROUND_TOP + 4 },
    { x: up.end.x, y: up.end.y },
    { x: shelf.max.x - 6, y: shelf.max.y },
    { x: top.min.x, y: shelf.max.y + 10 },
    { x: top.min.x + 4, y: top.max.y - 8 },
    { x: top.min.x + 20, y: top.max.y },
    { x: slide.start.x, y: slide.start.y },
    { x: slide.end.x, y: slide.end.y },
    { x: slide.end.x + 30, y: base },
  ];
  const toScreen = (dx: number, dy: number) => outline.map((p) => ({ x: p.x + dx, y: sy(p.y + dy) })) as Phaser.Math.Vector2[];
  g.fillStyle(SNOW_SHADE, 1);
  g.fillPoints(toScreen(6, -6), true);
  g.fillStyle(SNOW_WHITE, 1);
  g.fillPoints(toScreen(0, 0), true);
  // Shade low on the heap and on the wall up to the top, so it stands out from the snow behind.
  g.fillStyle(0xdde8f5, 1);
  g.fillPoints(
    [
      { x: up.start.x + 40, y: sy(base) },
      { x: top.min.x - 10, y: sy(shelf.max.y - 40) },
      { x: top.min.x + 4, y: sy(top.max.y - 60) },
      { x: slide.start.x + 120, y: sy(slide.start.y - 140) },
      { x: slide.end.x - 40, y: sy(base) },
    ] as Phaser.Math.Vector2[],
    true,
  );
  g.lineStyle(3, 0xb3c7de, 1);
  g.strokePoints(toScreen(0, 0).slice(0, -1), false);
  g.lineStyle(0, 0, 0);
  g.fillStyle(SNOW_WHITE, 1);
  g.fillEllipse(top.min.x + 70, sy(top.max.y - 5), 100, 18);
  g.fillEllipse(shelf.min.x + 40, sy(shelf.max.y - 5), 70, 14);
  // The icy slide.
  g.lineStyle(8, 0x9fd7f0, 1);
  g.lineBetween(slide.start.x, sy(slide.start.y - 3), slide.end.x, sy(slide.end.y - 3));
  g.lineStyle(2, 0xffffff, 0.9);
  g.lineBetween(slide.start.x + 20, sy(slide.start.y - 5), slide.end.x - 40, sy(slide.end.y + 4));
  g.lineStyle(0, 0, 0);
}

/** A snowbank behind the course with an elf on top, ready to throw. */
export function drawElf(g: G, x: number, feetY: number): void {
  const bank = feetY - GROUND_TOP + 4;
  g.fillStyle(0xd5e3f3, 1);
  g.fillEllipse(x + 10, sy(GROUND_TOP), 300, bank * 2);
  g.fillStyle(0xe8f0fa, 1);
  g.fillEllipse(x, sy(GROUND_TOP), 240, (bank - 4) * 2);
  // Boots, body, belt, face and a red cap with a bobble.
  rect(g, 0x3a2a22, x - 11, feetY, x - 3, feetY + 6);
  rect(g, 0x3a2a22, x + 3, feetY, x + 11, feetY + 6);
  rect(g, PINE_GREEN, x - 12, feetY + 6, x + 12, feetY + 38);
  rect(g, 0x2b2b33, x - 12, feetY + 18, x + 12, feetY + 22);
  circle(g, 0xf2c9a0, x, feetY + 47, 10);
  circle(g, 0x2b2b33, x - 4, feetY + 48, 1.4);
  triangle(g, CANDY_RED, x - 12, feetY + 52, x + 12, feetY + 52, x - 16, feetY + 78);
  circle(g, SNOW_WHITE, x - 16, feetY + 78, 4);
  rect(g, SNOW_WHITE, x - 12, feetY + 50, x + 12, feetY + 55);
  // An arm raised to throw.
  g.lineStyle(6, PINE_GREEN, 1);
  g.lineBetween(x - 10, sy(feetY + 32), x - 22, sy(feetY + 52));
  g.lineStyle(0, 0, 0);
}

/** The lump of snow a thrown ball leaves on the course. */
export function drawSnowLump(g: G, x: number): void {
  drawDome(g, x, GROUND_TOP - 4, SNOW_LUMP_WIDTH + 8, SNOW_LUMP_HEIGHT + 4);
  circle(g, SNOW_SHADE, x + 8, GROUND_TOP + SNOW_LUMP_HEIGHT - 12, 4);
}

/**
 * A reindeer running towards the dog, its left edge at `x`. `phase` turns
 * with the distance it has run and swings its legs in a gallop.
 */
export function drawRunningReindeer(g: G, x: number, phase: number, bells = false): void {
  const base = GROUND_TOP;
  const hip = base + 26;
  // Legs: the far pair darker, each pair swinging opposite to the other.
  const legs: [number, number, number][] = [
    [x + 24, 0, REINDEER_DARK],
    [x + 62, Math.PI, REINDEER_DARK],
    [x + 18, Math.PI, REINDEER_BROWN],
    [x + 56, 0, REINDEER_BROWN],
  ];
  for (const [lx, offset, color] of legs) {
    const swing = Math.sin(phase + offset) * 0.45;
    const footX = lx + Math.sin(swing) * 26;
    g.lineStyle(6, color, 1);
    g.lineBetween(lx, sy(hip), footX, sy(base + 4));
    g.lineStyle(0, 0, 0);
    circle(g, 0x2b2016, footX, base + 3, 3.5);
  }
  // Body, a pale belly and a white tail.
  const bob = Math.abs(Math.sin(phase)) * 3;
  g.fillStyle(REINDEER_BROWN, 1);
  g.fillEllipse(x + 44, sy(base + 38 + bob), 66, 30);
  g.fillStyle(0xe8dccb, 1);
  g.fillEllipse(x + 44, sy(base + 29 + bob), 44, 10);
  circle(g, SNOW_WHITE, x + 77, base + 44 + bob, 5);
  // Neck and a round head with a pale muzzle, facing left.
  g.fillStyle(REINDEER_BROWN, 1);
  g.fillPoints(
    [
      { x: x + 16, y: sy(base + 30 + bob) },
      { x: x + 34, y: sy(base + 44 + bob) },
      { x: x + 18, y: sy(base + 62 + bob) },
      { x: x + 6, y: sy(base + 54 + bob) },
    ] as Phaser.Math.Vector2[],
    true,
  );
  circle(g, REINDEER_BROWN, x + 12, base + 58 + bob, 12);
  g.fillStyle(0xe8dccb, 1);
  g.fillEllipse(x + 1, sy(base + 53 + bob), 16, 12);
  circle(g, 0x2b2016, x - 5, base + 54 + bob, 3);
  // A big friendly eye and an ear.
  circle(g, SNOW_WHITE, x + 11, base + 62 + bob, 4.5);
  circle(g, 0x2b2016, x + 10, base + 62 + bob, 2.6);
  circle(g, SNOW_WHITE, x + 9, base + 63 + bob, 0.9);
  triangle(g, REINDEER_DARK, x + 20, base + 64 + bob, x + 28, base + 66 + bob, x + 26, base + 58 + bob);
  // Small antlers.
  g.lineStyle(3.5, ANTLER, 1);
  for (const dx of [0, 8]) {
    const ax = x + 12 + dx;
    const ay = base + 68 + bob;
    g.lineBetween(ax, sy(ay), ax + 4, sy(ay + 22));
    g.lineBetween(ax + 2, sy(ay + 10), ax - 6, sy(ay + 17));
    g.lineBetween(ax + 3, sy(ay + 16), ax + 11, sy(ay + 23));
  }
  g.lineStyle(0, 0, 0);
  if (bells) {
    // A red collar with gold sleigh bells round its neck.
    g.lineStyle(4, CANDY_RED, 1);
    g.lineBetween(x + 8, sy(base + 50 + bob), x + 28, sy(base + 42 + bob));
    g.lineStyle(0, 0, 0);
    for (const [bx, by] of [[x + 13, base + 44], [x + 21, base + 41]] as const) {
      circle(g, GOLD, bx, by + bob, 4);
      circle(g, 0x9c7a12, bx, by - 1.5 + bob, 1.2);
    }
  }
}

export const WINDOW_LIGHT = 0xffd36b;

/** A little cottage with a snowy roof and warm lit windows, standing on `baseY`. */
export function drawCottage(g: G, x: number, baseY: number, w: number, h: number, wall: number): void {
  rect(g, wall, x - w / 2, baseY, x + w / 2, baseY + h);
  // Roof with snow on top.
  triangle(g, 0x6b3a2a, x - w / 2 - 14, baseY + h, x + w / 2 + 14, baseY + h, x, baseY + h + h * 0.7);
  triangle(g, SNOW_WHITE, x - w / 2 - 8, baseY + h + 8, x + w / 2 + 8, baseY + h + 8, x, baseY + h + h * 0.7 + 4);
  rect(g, 0x6b3a2a, x + w * 0.2, baseY + h + h * 0.25, x + w * 0.32, baseY + h + h * 0.65);
  rect(g, SNOW_WHITE, x + w * 0.19, baseY + h + h * 0.62, x + w * 0.33, baseY + h + h * 0.68);
  // Windows and a door.
  for (const dx of [-0.3, 0.3]) {
    rect(g, WINDOW_LIGHT, x + w * dx - 11, baseY + h * 0.45, x + w * dx + 11, baseY + h * 0.75);
    rect(g, wall, x + w * dx - 1.5, baseY + h * 0.45, x + w * dx + 1.5, baseY + h * 0.75);
  }
  rect(g, 0x5a3420, x - 10, baseY, x + 10, baseY + h * 0.55);
}

/** A stretch of village behind the course: cottages with lit windows among snowy spruces. */
export function drawVillage(g: G): void {
  g.fillStyle(0xe8f2ff, 1);
  g.fillEllipse(0, sy(-290), 560, 220);
  drawCottage(g, -120, -230, 110, 70, 0xc0392b);
  drawPine(g, -20, -225, 110, true);
  drawCottage(g, 90, -235, 120, 80, 0xd9a441);
  drawPine(g, 190, -228, 90, true);
}

/** Santa's house past the finish: a big red cottage with a wreath on the door and smoke from the chimney. */
export function drawSantaHouse(g: G, x: number): void {
  const base = GROUND_TOP;
  const w = 300;
  const h = 190;
  rect(g, 0xb3261e, x - w / 2, base, x + w / 2, base + h);
  // Log lines.
  for (let y = base + 24; y < base + h; y += 24) rect(g, 0x8f1d17, x - w / 2, y, x + w / 2, y + 3);
  triangle(g, 0x5a2f22, x - w / 2 - 30, base + h, x + w / 2 + 30, base + h, x, base + h + 150);
  triangle(g, SNOW_WHITE, x - w / 2 - 20, base + h + 14, x + w / 2 + 20, base + h + 14, x, base + h + 158);
  // Chimney and a puff of smoke.
  rect(g, 0x7a3b2e, x + 70, base + h + 60, x + 105, base + h + 150);
  rect(g, SNOW_WHITE, x + 66, base + h + 146, x + 109, base + h + 156);
  g.fillStyle(0xf2f5fa, 0.8);
  g.fillCircle(x + 92, sy(base + h + 180), 14);
  g.fillCircle(x + 110, sy(base + h + 205), 18);
  g.fillCircle(x + 135, sy(base + h + 235), 22);
  // Door with a wreath, and lit windows.
  rect(g, 0x5a3420, x - 28, base, x + 28, base + 110);
  g.lineStyle(7, PINE_GREEN, 1);
  g.strokeCircle(x, sy(base + 80), 13);
  g.lineStyle(0, 0, 0);
  circle(g, CANDY_RED, x, base + 66, 4);
  for (const dx of [-95, 95]) {
    rect(g, SNOW_WHITE, x + dx - 34, base + 70, x + dx + 34, base + 138);
    rect(g, WINDOW_LIGHT, x + dx - 29, base + 75, x + dx + 29, base + 133);
    rect(g, 0xb3261e, x + dx - 2, base + 75, x + dx + 2, base + 133);
    rect(g, 0xb3261e, x + dx - 29, base + 102, x + dx + 29, base + 106);
  }
  // A string of lights under the eaves.
  const colors = [CANDY_RED, GOLD, PINE_GREEN, 0x3b6fd8];
  for (let i = 0; i <= 12; i++) circle(g, colors[i % 4]!, x - w / 2 + (i * w) / 12, base + h - 6, 5);
}
