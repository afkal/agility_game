// Christmas Eve, door 24: life in the village while the dog runs (twinkling
// stars and the Christmas star, elves peeking from behind cottages, a fox
// darting past, lamp posts with jingling bells) and the finale at the finish
// (Santa's sleigh across the sky, fireworks and a Christmas greeting).

import Phaser from 'phaser';
import { GROUND_TOP, WORLD_WIDTH } from '../../shared/constants.ts';
import type { CourseLayout } from '../../shared/course.ts';
import * as art from './art.ts';

type G = Phaser.GameObjects.Graphics;

/** A fixed random source, so the sky and the village look the same on every run. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1_103_515_245 + 12_345) % 2_147_483_648;
    return s / 2_147_483_648;
  };
}

const SKIN = 0xf2c9a0;
const FOX = 0xe0722a;
const COAL = 0x2b2b33;

/** Cottages to peek from: one this far apart along the course. */
const COTTAGE_SPACING = 1600;
/** Lamp posts with bells: one this far apart, between the cottages. */
const LAMP_SPACING = 1600;
/** Where along the course a fox darts past, as shares of its length. */
const FOX_SPOTS = [0.17, 0.46, 0.74];
/** How fast the fox runs, against the dog's direction. */
const FOX_SPEED = 430;
/** How long the finale plays before the result shows, unless the player taps on. */
export const FINALE_TIME = 7;

export class ChristmasEve {
  private readonly sky: G;
  private readonly stars: { x: number; y: number; r: number; speed: number; phase: number }[] = [];
  private readonly elves: G;
  private readonly bells: G;
  private readonly fox: G;
  private readonly cottages: { x: number; side: boolean }[] = [];
  private readonly lamps: number[] = [];
  private readonly foxes: { x: number; start: number | null }[];

  constructor(scene: Phaser.Scene, layout: CourseLayout) {
    const random = seeded(24);
    for (let i = 0; i < 70; i++) {
      this.stars.push({ x: random() * WORLD_WIDTH, y: 80 + random() * 260, r: 1 + random() * 1.8, speed: 1.5 + random() * 3, phase: random() * 6 });
    }
    this.sky = scene.add.graphics().setScrollFactor(0).setDepth(-140);

    // Behind the course: elves first, so the cottages hide all but their heads.
    this.elves = scene.add.graphics().setDepth(0.3);
    const houses = scene.add.graphics().setDepth(0.4);
    this.bells = scene.add.graphics().setDepth(0.5);
    this.fox = scene.add.graphics().setDepth(0.2).setAlpha(0.95);
    const walls = [0xc0392b, 0xd9a441, 0x2f6b4f, 0x3d5a9e];
    for (let x = 900, k = 0; x < layout.finishX - 500; x += COTTAGE_SPACING, k++) {
      this.cottages.push({ x, side: k % 2 === 1 });
      art.drawCottage(houses, x, GROUND_TOP, 110, 70, walls[k % walls.length]!);
    }
    for (let x = 900 + LAMP_SPACING / 2; x < layout.finishX - 300; x += LAMP_SPACING) {
      this.lamps.push(x);
      drawLampPost(houses, x);
    }
    this.foxes = FOX_SPOTS.map((share) => ({ x: layout.finishX * share, start: null }));
  }

  /** A new run: the foxes dart past again. */
  reset(): void {
    for (const fox of this.foxes) fox.start = null;
  }

  /** Animate the village, `elapsed` seconds into the run, with the view's left edge at `left`. */
  update(elapsed: number, left: number): void {
    this.drawSky(elapsed);
    this.drawElves(elapsed, left);
    this.drawBells(elapsed, left);
    this.drawFoxes(elapsed, left);
  }

  /** Twinkling stars and the bright Christmas star with its rays. */
  private drawSky(t: number): void {
    const g = this.sky;
    g.clear();
    for (const s of this.stars) {
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * s.speed + s.phase));
      g.fillStyle(0xfff6d8, twinkle);
      g.fillCircle(s.x, s.y, s.r);
    }
    // Below the HUD, over the middle of the course ahead.
    const cx = WORLD_WIDTH * 0.66;
    const cy = 165;
    const pulse = 1 + 0.08 * Math.sin(t * 2.2);
    g.fillStyle(0xfff1b0, 0.12);
    g.fillCircle(cx, cy, 46 * pulse);
    g.fillStyle(0xfff1b0, 0.2);
    g.fillCircle(cx, cy, 28 * pulse);
    g.lineStyle(2, 0xfff1b0, 0.5);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4 + t * 0.15;
      const r = (i % 2 === 0 ? 70 : 42) * pulse;
      g.lineBetween(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.lineStyle(0, 0, 0);
    g.fillStyle(art.GOLD, 1);
    g.fillPoints(art.starPoints(cx, cy, 15 * pulse) as Phaser.Math.Vector2[], true);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(cx, cy, 4);
  }

  /** Elves peeking up over a cottage roof or out from its side now and then. */
  private drawElves(t: number, left: number): void {
    const g = this.elves;
    g.clear();
    this.cottages.forEach(({ x, side }, k) => {
      if (x < left - 200 || x > left + WORLD_WIDTH + 200) return;
      const peek = Math.min(Math.max(Math.sin(t * 1.1 + k * 1.9) * 2.2 - 0.8, 0), 1);
      if (peek === 0) return;
      if (side) drawElfHead(g, x + 50 + peek * 22, art.sy(GROUND_TOP + 42), -0.25);
      else drawElfHead(g, x + 8, art.sy(GROUND_TOP + 108 + peek * 30), 0);
    });
  }

  /** Bells on the lamp posts, swinging and ringing. */
  private drawBells(t: number, left: number): void {
    const g = this.bells;
    g.clear();
    this.lamps.forEach((x, k) => {
      if (x < left - 100 || x > left + WORLD_WIDTH + 100) return;
      for (const [dx, offset] of [[-16, 0], [16, 1.3]] as const) {
        const swing = Math.sin(t * 4 + k + offset) * 0.35;
        drawBell(g, x + dx, art.sy(GROUND_TOP + 150), swing);
      }
    });
  }

  /** A fox darting along the slope behind the village, the other way from the dog. */
  private drawFoxes(t: number, left: number): void {
    const g = this.fox;
    g.clear();
    for (const fox of this.foxes) {
      if (fox.start === null && left + WORLD_WIDTH > fox.x) fox.start = t;
      if (fox.start === null) continue;
      const run = t - fox.start;
      const x = fox.x + 150 - run * FOX_SPEED;
      if (x < left - 150) continue;
      // Up the snowy slope behind the cottages, so it never looks like something on the course.
      drawFox(g, x, art.sy(GROUND_TOP + 62), run * 18);
    }
  }
}

/** A lamp post with a warm lantern, a red bow and a garland, ready for its bells. */
function drawLampPost(g: G, x: number): void {
  const foot = art.sy(GROUND_TOP);
  g.fillStyle(0x1f2d2a, 1);
  g.fillRect(x - 4, foot - 175, 8, 175);
  g.fillRect(x - 12, foot - 8, 24, 8);
  // Arm and lantern.
  g.fillRect(x - 22, foot - 178, 44, 5);
  g.fillStyle(art.WINDOW_LIGHT, 0.25);
  g.fillCircle(x, foot - 196, 26);
  g.fillStyle(0x1f2d2a, 1);
  g.fillRect(x - 11, foot - 212, 22, 4);
  g.fillStyle(art.WINDOW_LIGHT, 1);
  g.fillRect(x - 8, foot - 208, 16, 26);
  g.fillStyle(art.SNOW_WHITE, 1);
  g.fillRect(x - 13, foot - 216, 26, 5);
  // A spruce garland and a red bow where the bells hang.
  g.fillStyle(art.PINE_GREEN, 1);
  g.fillCircle(x - 8, foot - 168, 7);
  g.fillCircle(x + 8, foot - 168, 7);
  g.fillStyle(art.CANDY_RED, 1);
  g.fillTriangle(x, foot - 166, x - 12, foot - 174, x - 12, foot - 158);
  g.fillTriangle(x, foot - 166, x + 12, foot - 174, x + 12, foot - 158);
  g.fillCircle(x, foot - 166, 4);
}

/** A golden bell hanging from (x, y) in view coordinates, swung by `angle`. */
function drawBell(g: G, x: number, y: number, angle: number): void {
  const at = (dx: number, dy: number) => ({ x: x + dx * Math.cos(angle) - dy * Math.sin(angle), y: y + dx * Math.sin(angle) + dy * Math.cos(angle) });
  const top = at(0, 6);
  g.lineStyle(2, art.CANDY_RED, 1);
  g.lineBetween(x, y, top.x, top.y);
  g.lineStyle(0, 0, 0);
  g.fillStyle(art.GOLD, 1);
  g.fillPoints([at(-4, 6), at(4, 6), at(9, 18), at(-9, 18)] as Phaser.Math.Vector2[], true);
  g.fillStyle(0xd9a520, 1);
  g.fillRect(at(-10, 18).x, at(-10, 18).y - 1, 20, 3);
  const clapper = at(Math.sin(angle * 3) * 4, 22);
  g.fillCircle(clapper.x, clapper.y, 2.5);
  g.fillStyle(0xffffff, 0.8);
  g.fillCircle(at(-3, 10).x, at(-3, 10).y, 1.4);
}

/** An elf's face and red cap, centred at (x, y) in view coordinates, tilted by `tilt`. */
function drawElfHead(g: G, x: number, y: number, tilt: number): void {
  g.fillStyle(SKIN, 1);
  g.fillCircle(x, y, 11);
  g.fillCircle(x - 11, y + 1, 3.5);
  g.fillCircle(x + 11, y + 1, 3.5);
  g.fillStyle(COAL, 1);
  g.fillCircle(x - 4, y, 1.6);
  g.fillCircle(x + 4, y, 1.6);
  g.fillStyle(0xe88a8a, 1);
  g.fillCircle(x, y + 4, 2);
  g.fillStyle(art.CANDY_RED, 1);
  const tip = { x: x + 16 + tilt * 30, y: y - 30 };
  g.fillTriangle(x - 12, y - 7, x + 12, y - 7, tip.x, tip.y);
  g.fillStyle(art.SNOW_WHITE, 1);
  g.fillRect(x - 13, y - 9, 26, 5);
  g.fillCircle(tip.x, tip.y, 4);
}

/** A running fox facing left, its feet at (x, feet) in view coordinates. */
function drawFox(g: G, x: number, feet: number, phase: number): void {
  for (const [dx, offset] of [[-14, 0], [-8, Math.PI], [14, Math.PI], [20, 0]] as const) {
    const swing = Math.sin(phase + offset) * 9;
    g.lineStyle(4, 0x3a2418, 1);
    g.lineBetween(x + dx, feet - 14, x + dx + swing, feet);
  }
  g.lineStyle(0, 0, 0);
  // Bushy tail with a white tip.
  g.fillStyle(FOX, 1);
  g.fillEllipse(x + 44, feet - 26, 40, 16);
  g.fillStyle(art.SNOW_WHITE, 1);
  g.fillCircle(x + 62, feet - 28, 6);
  // Body, white chest, head, ears and snout.
  g.fillStyle(FOX, 1);
  g.fillEllipse(x + 4, feet - 22, 50, 20);
  g.fillCircle(x - 22, feet - 32, 10);
  g.fillTriangle(x - 26, feet - 38, x - 20, feet - 52, x - 15, feet - 38);
  g.fillTriangle(x - 32, feet - 38, x - 30, feet - 51, x - 24, feet - 40);
  g.fillTriangle(x - 28, feet - 36, x - 28, feet - 26, x - 44, feet - 29);
  g.fillStyle(art.SNOW_WHITE, 1);
  g.fillEllipse(x - 14, feet - 20, 16, 10);
  g.fillStyle(COAL, 1);
  g.fillCircle(x - 44, feet - 29, 2.2);
  g.fillCircle(x - 25, feet - 34, 1.6);
}

/**
 * The finale at the finish: Santa's sleigh flies across the sky behind its
 * reindeer, fireworks burst and a Christmas greeting rises. Calls `done` when
 * it has played, or sooner if `skip` is called.
 */
export class Finale {
  private readonly g: G;
  private readonly team: G;
  private readonly greeting: Phaser.GameObjects.Text;
  private readonly sparks: { x: number; y: number; vx: number; vy: number; age: number; life: number; color: number }[] = [];
  private time = 0;
  private nextBurst = 0.3;
  private finished = false;
  private readonly done: () => void;

  constructor(scene: Phaser.Scene, done: () => void) {
    this.done = done;
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(45);
    this.team = scene.add.graphics().setScrollFactor(0).setDepth(46).setScale(0.6);
    this.greeting = scene.add
      .text(WORLD_WIDTH / 2, 300, 'Hyvää joulua!', {
        fontFamily: 'FiraSans-Bold, sans-serif',
        fontSize: '92px',
        fontStyle: 'bold',
        color: '#ffd84d',
        stroke: '#7a1a14',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(60)
      .setScale(0)
      .setAlpha(0);
  }

  /** Whether the finale is past its first moment, so a tap skips it rather than being the jump that crossed the line. */
  get skippable(): boolean {
    return this.time > 1;
  }

  skip(): void {
    this.end();
  }

  update(dt: number): void {
    if (this.finished) return;
    this.time += dt;
    const t = this.time;
    // The greeting grows in after the sleigh has set off.
    const grow = Math.min(Math.max((t - 1.2) / 0.6, 0), 1);
    const ease = 1 - (1 - grow) ** 3;
    this.greeting.setScale(ease * (1 + 0.03 * Math.sin(t * 3))).setAlpha(grow);

    this.nextBurst -= dt;
    if (this.nextBurst <= 0 && t < FINALE_TIME - 1) {
      this.burst();
      this.nextBurst = 0.35 + Math.random() * 0.4;
    }
    this.drawSparks(dt);
    this.drawSleigh(t);
    if (t >= FINALE_TIME) this.end();
  }

  /** Take the finale away, for a new run. */
  destroy(): void {
    this.finished = true;
    this.g.destroy();
    this.team.destroy();
    this.greeting.destroy();
  }

  private end(): void {
    if (this.finished) return;
    this.finished = true;
    this.done();
  }

  private burst(): void {
    const colors = [art.GOLD, art.CANDY_RED, 0x6fe08a, 0x8fc4ff, 0xffffff, 0xff8fd2];
    const color = colors[Math.floor(Math.random() * colors.length)]!;
    const x = 120 + Math.random() * (WORLD_WIDTH - 240);
    const y = 90 + Math.random() * 220;
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const v = 150 + Math.random() * 90;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 1.1 + Math.random() * 0.4, color });
    }
  }

  private drawSparks(dt: number): void {
    const g = this.g;
    g.clear();
    for (const s of this.sparks) {
      s.age += dt;
      s.vy += 120 * dt;
      s.vx *= 1 - 0.9 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const fade = 1 - s.age / s.life;
      if (fade <= 0) continue;
      g.fillStyle(s.color, fade);
      g.fillCircle(s.x, s.y, 3.2 * fade + 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) if (this.sparks[i]!.age > this.sparks[i]!.life) this.sparks.splice(i, 1);
  }

  /** Reindeer pulling Santa's sleigh across the sky from right to left, leaving a trail of stardust. */
  private drawSleigh(t: number): void {
    const g = this.team;
    g.clear();
    const scale = 0.6;
    const x = WORLD_WIDTH + 200 - t * 330;
    const y = 200 + Math.sin(t * 1.6) * 30;
    if (x < -900) return;
    // Graphics are scaled, so draw in unscaled units around the scene's own ground line.
    const ground = art.sy(GROUND_TOP);
    g.setPosition(x, y - ground * scale);
    const local = (vx: number) => vx / scale;
    // Stardust behind the sleigh.
    for (let i = 0; i < 18; i++) {
      const tx = local(330) + i * 28;
      const ty = ground - 30 + Math.sin(t * 6 + i) * 8 - i * 2;
      g.fillStyle(art.GOLD, Math.max(0, 0.8 - i * 0.045));
      g.fillCircle(tx, ty, 4 - i * 0.15);
    }
    // Three reindeer in a row, galloping through the air.
    for (let i = 0; i < 3; i++) art.drawRunningReindeer(g, i * 105, t * 10 + i);
    // Reins to the sleigh.
    g.lineStyle(2, art.GOLD, 1);
    g.lineBetween(10, ground - 45, local(330) - 10, ground - 50);
    g.lineStyle(0, 0, 0);
    drawSleigh(g, local(330), ground);
    // A red nose on the leader.
    g.fillStyle(0xff3b30, 1);
    g.fillCircle(-6, ground - 54, 5);
  }
}

/** Santa in his sleigh with a sack of presents, the sleigh's front at `x`, its runner at `ground`. */
function drawSleigh(g: G, x: number, ground: number): void {
  // Sack of presents.
  g.fillStyle(0x8a5a2b, 1);
  g.fillCircle(x + 120, ground - 72, 30);
  g.fillStyle(art.CANDY_RED, 1);
  g.fillRect(x + 100, ground - 116, 20, 18);
  g.fillStyle(art.PINE_GREEN, 1);
  g.fillRect(x + 122, ground - 112, 18, 16);
  // Santa: coat, belt, face, beard, hat.
  g.fillStyle(art.CANDY_RED, 1);
  g.fillEllipse(x + 62, ground - 68, 44, 50);
  g.fillStyle(COAL, 1);
  g.fillRect(x + 42, ground - 66, 40, 6);
  g.fillStyle(SKIN, 1);
  g.fillCircle(x + 58, ground - 100, 13);
  g.fillStyle(art.SNOW_WHITE, 1);
  g.fillEllipse(x + 56, ground - 88, 26, 22);
  g.fillStyle(art.CANDY_RED, 1);
  g.fillTriangle(x + 44, ground - 108, x + 72, ground - 108, x + 80, ground - 132);
  g.fillStyle(art.SNOW_WHITE, 1);
  g.fillRect(x + 42, ground - 112, 32, 7);
  g.fillCircle(x + 80, ground - 132, 5);
  // Sleigh body with a curled front and gold trim.
  g.fillStyle(0xb3261e, 1);
  g.fillPoints(
    [
      { x: x - 10, y: ground - 80 },
      { x: x + 10, y: ground - 70 },
      { x: x + 150, y: ground - 70 },
      { x: x + 150, y: ground - 24 },
      { x: x + 20, y: ground - 24 },
    ] as Phaser.Math.Vector2[],
    true,
  );
  g.fillStyle(art.GOLD, 1);
  g.fillRect(x + 20, ground - 32, 130, 5);
  g.fillCircle(x - 10, ground - 80, 6);
  // Runners.
  g.lineStyle(4, art.GOLD, 1);
  g.lineBetween(x - 4, ground - 8, x + 160, ground - 8);
  g.lineBetween(x + 40, ground - 24, x + 40, ground - 8);
  g.lineBetween(x + 120, ground - 24, x + 120, ground - 8);
  g.lineStyle(0, 0, 0);
}
