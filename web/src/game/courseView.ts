// The course as it stands still: ground, obstacles, flags, treats and
// power-ups, drawn once. The play scene and the course editor both draw the
// course with this, so the editor shows exactly what the game does. The
// moving parts (seesaw planks, icicles, elf balls, reindeer, gusts) are the
// play scene's own.

import Phaser from 'phaser';
import { COOKIE_RADIUS, DOG_HALF_SIZE, GROUND_TOP, HEART_RADIUS, LAKE_MIN_WIDTH, PRIZE_SCALE, SNOWMAN_HEIGHT, SNOWMAN_WIDTH, TUNNEL_INNER_HEIGHT, WEAVE_POLE_SPACING, WORLD_WIDTH } from '../../shared/constants.ts';
import { type CourseLayout, dogWalkParts, gapsOf, snowPileParts, hurdleBox, treatValue } from '../../shared/course.ts';

/** A prize bone's golden tint, and the glow that beats behind it. */
const PRIZE_TINT = 0xffe680;
const PRIZE_GLOW = 0xfff1a8;
/** How far above a prize bone's centre its "× 25" sits (its bottom edge). */
export const PRIZE_LABEL_RISE = 38;
import { elfHandHeight } from '../../shared/game.ts';
import type { Mood, Treat } from '../../shared/levels/registry.ts';
import * as art from './art.ts';
import { makePowerUpTextures, powerUpTexture } from './powerUps.ts';

/** Width of one slice of the course's drawing; slices off screen are hidden. */
export const CHUNK = 1280;
/** How see-through a treat inside a tunnel is drawn. */
const COOKIE_IN_TUNNEL_ALPHA = 0.6;
/** Snowmen are drawn this much bigger than the box that costs a heart. */
const SNOWMAN_LOOK_SCALE = 1.3;
/** A far elf is drawn this size, on a hill further back. */
const FAR_ELF_SCALE = 0.55;

export interface CourseObjects {
  chunks: Phaser.GameObjects.Graphics[];
  checkpointFlags: Phaser.GameObjects.Graphics[];
  cookieImages: Phaser.GameObjects.Image[];
  /** A "× 25" above each prize bone, null for plain treats, in treat order. */
  prizeLabels: (Phaser.GameObjects.Text | null)[];
  /** A soft glow behind each prize bone, centred on it, null for plain treats. */
  prizeGlows: (Phaser.GameObjects.Graphics | null)[];
  powerUpImages: Phaser.GameObjects.Image[];
  /** One drawing per heart to catch, centred on it. */
  hearts: Phaser.GameObjects.Graphics[];
  /** One drawing per crumbling branch, placed at its start and top, for the play scene to shake and drop. */
  crumbles: Phaser.GameObjects.Graphics[];
  /** One drawing per spring, for the play scene to dip when the dog bounces. */
  springs: Phaser.GameObjects.Graphics[];
}

/** How the course looks beyond its mood. */
export interface CourseStyle {
  /** Wintry, not Christmassy (Winter Summit): branches without baubles, lakes for wide gaps. */
  wintry?: boolean;
  /** Branches without baubles, on a course that is not otherwise wintry (Winter Wonderland). */
  plainBranches?: boolean;
}



/** The 'cookie' texture: gingerbread men in the calendar, dog biscuits elsewhere. */
export function makeTreatTexture(scene: Phaser.Scene, treat: Treat | undefined): void {
  const g = scene.make.graphics({}, false);
  const size = COOKIE_RADIUS * 2.4;
  if (treat === 'biscuit') art.drawDogBiscuit(g, size, size / 2 + 4, size / 2 + 4);
  else art.drawGingerbreadMan(g, size, size / 2 + 4, size / 2 + 4);
  g.generateTexture('cookie', size + 8, size + 8);
  g.destroy();
}

/** Draw the still course into `scene`. Needs the 'cookie' texture (see makeTreatTexture). */
export function drawCourse(scene: Phaser.Scene, layout: CourseLayout, mood: Mood | undefined, style: CourseStyle = {}): CourseObjects {
  const chunks: Phaser.GameObjects.Graphics[] = [];
  const end = layout.finishX + WORLD_WIDTH * 2;
  for (let x = layout.ground[0]![0]; x < end; x += CHUNK) {
    chunks.push(scene.add.graphics().setDepth(1));
  }
  const firstX = layout.ground[0]![0];
  const chunkAt = (x: number) => chunks[Math.min(chunks.length - 1, Math.max(0, Math.floor((x - firstX) / CHUNK)))]!;

  // Cut a run along the ground at the slice edges, so every slice holds only
  // its own stretch: none goes missing when a slice is hidden, and none ends
  // up under the snow of the next slice.
  const inSlices = (x0: number, x1: number, draw: (g: Phaser.GameObjects.Graphics, x0: number, x1: number) => void) => {
    for (let x = x0; x < x1; ) {
      const sliceEnd = firstX + (Math.floor((x - firstX) / CHUNK) + 1) * CHUNK;
      const end = Math.min(sliceEnd, x1);
      draw(chunkAt(x), x, end);
      x = end;
    }
  };

  for (const [x0, x1] of layout.ground) inSlices(x0, x1, art.drawGround);
  const gaps = gapsOf(layout);
  for (const [x0, x1] of gaps) {
    if (style.wintry && x1 - x0 >= LAKE_MIN_WIDTH) art.drawLake(chunkAt(x0), x0, x1);
    else art.drawPond(chunkAt(x0), x0, x1);
  }
  if (style.wintry) {
    // An island: a short run of ground with a lake on both sides.
    for (const [x0, x1] of layout.ground) {
      const lakeBefore = gaps.some(([g0, g1]) => g1 === x0 && g1 - g0 >= LAKE_MIN_WIDTH);
      const lakeAfter = gaps.some(([g0, g1]) => g0 === x1 && g1 - g0 >= LAKE_MIN_WIDTH);
      if (lakeBefore && lakeAfter) art.drawIslandRock(chunkAt(x0), x0 + 90);
    }
  }
  for (const x of layout.hurdles) art.drawHurdle(chunkAt(x), hurdleBox(x));
  for (const branch of layout.branches) art.drawBranch(chunkAt(branch.x0), branch, style.wintry || style.plainBranches);
  const springs = (layout.springs ?? []).map((b) => {
    const g = scene.add.graphics().setDepth(1);
    art.drawSpring(g, b);
    return g;
  });
  const crumbles = (layout.crumbles ?? []).map((b) => {
    const g = scene.add.graphics().setDepth(1).setPosition(b.x0, art.sy(b.top));
    art.drawCrumble(g, b);
    return g;
  });
  // The near half of each ring goes in front of the dog, so it jumps through, not past.
  const ringFronts = scene.add.graphics().setDepth(11);
  for (const x of layout.rings) {
    art.drawRing(chunkAt(x), x);
    art.drawRingFront(ringFronts, x);
  }
  for (const x of layout.seesaws) art.drawSeesawBase(chunkAt(x), x);
  for (const icicle of layout.fallingIcicles) if (icicle.top === undefined) art.drawEave(chunkAt(icicle.x), icicle.x);
  // Tunnels go in front of the dog, which crawls through out of sight.
  const tunnels = scene.add.graphics().setDepth(11);
  for (const t of layout.tunnels) art.drawTunnel(tunnels, t.x0, t.x1, t.base);
  for (const t of layout.tables) art.drawTable(chunkAt(t.x0), t);
  // Snowmen go after the tables, as some stand on roofs. Each is drawn a size
  // bigger than the box that costs a heart, so it shows well and a near miss stays a miss.
  for (const { x, base } of layout.snowmen) {
    const w = SNOWMAN_WIDTH * SNOWMAN_LOOK_SCALE;
    art.drawSnowman(chunkAt(x), x + SNOWMAN_WIDTH / 2 - w / 2, w, SNOWMAN_HEIGHT * SNOWMAN_LOOK_SCALE, base);
  }
  for (const a of layout.aframes) art.drawAFrame(chunkAt(a.x0), a);
  for (const [x0, x1] of layout.ice) {
    // Ice that starts on a snow pile's slide shows on the ground only from the slide's foot.
    const slide = layout.snowPiles.map((pile) => snowPileParts(pile).slide).find((s) => s.start.x === x0);
    // The dog slides, and jumps low, until its middle is past the ice. Draw the
    // ice on to its front by then, so it never slides with its paws on snow.
    inSlices(slide ? slide.end.x : x0, x1 + DOG_HALF_SIZE.x, art.drawIce);
  }
  for (const pile of layout.snowPiles) art.drawSnowPile(chunkAt(pile.x0), pile);
  for (const w of layout.dogWalks) art.drawDogWalk(chunkAt(w.x0), w);
  const plankTop = (x: number) => {
    const walk = layout.dogWalks.find((w) => x >= w.plankX0 && x <= w.plankX1);
    return walk ? dogWalkParts(walk).plank.top : GROUND_TOP;
  };
  for (const x of layout.beamGifts) art.drawBeamGift(chunkAt(x), x, plankTop(x));
  // Every other weave pole stands in front of the dog, so it seems to wind between them.
  const frontPoles = scene.add.graphics().setDepth(11);
  for (const w of layout.weaves) {
    art.drawWeavePoles(chunkAt(w.x0), w.x0, w.x1, WEAVE_POLE_SPACING, false);
    art.drawWeavePoles(frontPoles, w.x0, w.x1, WEAVE_POLE_SPACING, true);
  }
  // Elves stand on snowbanks behind the course.
  const elves = scene.add.graphics().setDepth(0);
  const placed = new Set<number>();
  for (const t of layout.elfThrows) {
    if (placed.has(t.elfX)) continue;
    placed.add(t.elfX);
    if (!t.far) {
      art.drawElf(elves, t.elfX, GROUND_TOP + elfHandHeight(t) - 45);
      continue;
    }
    // A far elf is drawn smaller, on a hill further back, with its hand at the throw's height.
    // The hill sits behind the backdrop hills, which hide its foot.
    const hill = scene.add.graphics().setDepth(-100);
    const top = GROUND_TOP + elfHandHeight(t) - 45 * FAR_ELF_SCALE;
    hill.fillStyle(0xdbe7f6, 1);
    hill.fillEllipse(t.elfX, art.sy(GROUND_TOP), 520, (top - GROUND_TOP + 6) * 2);
    const g = scene.add.graphics().setDepth(-100).setScale(FAR_ELF_SCALE);
    art.drawElf(g, 0, GROUND_TOP);
    const feet = art.sy(GROUND_TOP + elfHandHeight(t) - 45 * FAR_ELF_SCALE);
    g.setPosition(t.elfX, feet - art.sy(GROUND_TOP) * FAR_ELF_SCALE);
  }
  art.drawFinish(chunkAt(layout.finishX), layout.finishX);
  if (mood === 'village') art.drawSantaHouse(chunkAt(layout.finishX), layout.finishX + 720);

  const checkpointFlags = layout.checkpoints.map((x) => {
    const flag = scene.add.graphics().setDepth(2);
    art.drawCheckpoint(flag, x, false, mood);
    return flag;
  });
  // Cookies inside a tunnel show through it, so the player knows to crawl.
  const inTunnel = (c: { x: number; y: number }) =>
    layout.tunnels.some((t) => c.x > t.x0 && c.x < t.x1 && c.y < GROUND_TOP + (t.base ?? 0) + TUNNEL_INNER_HEIGHT);
  const cookieImages = layout.cookies.map((c) =>
    treatValue(c) > 1
      ? // A prize bone: the treat, big and golden, in front of the course.
        scene.add.image(c.x, art.sy(c.y), 'cookie').setDepth(6).setScale(PRIZE_SCALE).setTint(PRIZE_TINT)
      : inTunnel(c)
      ? scene.add.image(c.x, art.sy(c.y), 'cookie').setDepth(12).setAlpha(COOKIE_IN_TUNNEL_ALPHA)
      : // On the longest night the cookies glow through the dark.
        scene.add.image(c.x, art.sy(c.y), 'cookie').setDepth(mood === 'solstice' ? 26 : 5),
  );
  const prizeLabels = layout.cookies.map((c) =>
    treatValue(c) > 1
      ? scene.add
          .text(c.x, art.sy(c.y) - PRIZE_LABEL_RISE, `× ${treatValue(c)}`, {
            fontFamily: 'FiraSans-Bold, sans-serif',
            fontSize: '40px',
            color: '#ffd24a',
            stroke: '#3a2a00',
            strokeThickness: 6,
          })
          .setOrigin(0.5, 1)
          .setDepth(6)
      : null,
  );
  const prizeGlows = layout.cookies.map((c) => {
    if (treatValue(c) <= 1) return null;
    const glow = scene.add.graphics().setDepth(5).setPosition(c.x, art.sy(c.y));
    for (let r = 46; r > 10; r -= 6) {
      glow.fillStyle(PRIZE_GLOW, 0.1);
      glow.fillCircle(0, 0, r);
    }
    return glow;
  });
  if ((layout.powerUps ?? []).length > 0 && !scene.textures.exists(powerUpTexture('turbo'))) makePowerUpTextures(scene);
  const powerUpImages = (layout.powerUps ?? []).map((p) => scene.add.image(p.x, art.sy(p.y), powerUpTexture(p.kind)).setDepth(5));
  const hearts = (layout.hearts ?? []).map((h) => {
    const g = scene.add.graphics().setDepth(5).setPosition(h.x, art.sy(h.y));
    art.drawHeart(g, HEART_RADIUS * 2.4, 0xffffff);
    art.drawHeart(g, HEART_RADIUS * 2, art.HEART_RED);
    return g;
  });
  return { chunks, checkpointFlags, cookieImages, prizeLabels, prizeGlows, powerUpImages, hearts, crumbles, springs };
}
