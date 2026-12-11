// The play scene: runs the rules every frame and draws their state. It owns
// no game rules of its own.

import Phaser from 'phaser';
import { DOG_HALF_SIZE, ELF_BALL_RADIUS, GROUND_TOP, WEAVE_POLE_SPACING, SEESAW_LENGTH, TUNNEL_INNER_HEIGHT, JUMP_VELOCITY, SNOWMAN_HEIGHT, SNOWMAN_WIDTH, COOKIE_RADIUS, SNOWBALL_RADIUS, WORLD_HEIGHT, WORLD_WIDTH } from '../../shared/constants.ts';
import { dogWalkParts, gapsOf, hurdleBox, reindeerBox, seesawRamp } from '../../shared/course.ts';
import { type GameState, advance, elfBallAt, elfFlightTime, elfHandHeight, fallingIcicleBox, newGame, seesawTip } from '../../shared/game.ts';
import type { Level } from '../../shared/levels/registry.ts';
import type { DogId } from '../../shared/profiles.ts';
import { leftEdge } from '../../shared/player.ts';
import * as art from './art.ts';
import { addWhiteDogTexture, dogLook, drawOutfit } from './dogs.ts';
import { type Outfit, outfitParts } from '../../shared/wardrobe.ts';
import { Hud } from './hud.ts';
import { Snow } from './snow.ts';

export interface PlaySceneOptions {
  level: Level;
  dogId: DogId;
  /** What the dog wears. */
  outfit: Outfit;
  /** True while the run should stand still, such as with the phone upright. */
  isPaused: () => boolean;
  onFinish: (gingerbread: number, hearts: number) => void;
  /** The last heart is gone; the player decides whether to try again. */
  onGameOver: () => void;
}

/** Course pictures are drawn in slices this wide, so only nearby ones render. */
const CHUNK = 1280;
/** How strongly the dog shows through a tunnel it crawls in. */
const DOG_IN_TUNNEL_ALPHA = 0.5;
/** Cookies are small, so they show through a tunnel more strongly than the dog. */
const COOKIE_IN_TUNNEL_ALPHA = 0.6;
/** The dog picture is square; its feet sit about a quarter of the way up. */
const DOG_PICTURE_SIZE = 150;
/** How quickly the picture turns towards the slope angle, per second. */
const TILT_RATE = 12;
/** In the air the nose points up while rising and down while falling, this far at most. */
const MAX_AIR_TILT = 0.45;
/** The view rises to keep at least this much room above the dog's head. */
const HEADROOM = 90;
/** How quickly the view follows the dog up and back down, per second. */
const CAMERA_RATE = 6;
/** How much bigger the snowman is drawn than its hit box. */
const SNOWMAN_LOOK_SCALE = 1.3;
/** Distance the dog covers in one running step, for the bounce and snow puffs. */
const STRIDE = 75;
/** How high the dog bounces on each step. */
const STEP_BOUNCE = 6;
/** How long a puff of kicked-up snow lasts, in seconds. */
const PUFF_LIFE = 0.45;
/** How big an elf far back in the landscape is drawn. */
const FAR_ELF_SCALE = 0.55;
/** How far ahead of the dog the headlamp reaches on the longest night. */
const HEADLAMP_REACH = 600;
/** The darkness picture is this many times the view, so it covers the view wherever the dog is. */
const DARKNESS_SCALE = 2;
/** Gust streaks: how many per stretch of gust, and how fast they blow towards the dog. */
const GUST_STREAK_SPACING = 70;
const GUST_STREAK_SPEED = 900;

interface Puff {
  image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  age: number;
}

interface Backdrop {
  container: Phaser.GameObjects.Container;
  baseX: number;
  depth: number;
  span: number;
}

export class PlayScene extends Phaser.Scene {
  private readonly options: PlaySceneOptions;
  private state!: GameState;
  private jumpQueued = false;
  private chunks: Phaser.GameObjects.Graphics[] = [];
  private checkpointFlags: Phaser.GameObjects.Graphics[] = [];
  private cookieImages: Phaser.GameObjects.Image[] = [];
  private snowballImages: Phaser.GameObjects.Image[] = [];
  private dog!: Phaser.GameObjects.Container;
  private dogPicture!: Phaser.GameObjects.Container;
  private outfitLayer!: Phaser.GameObjects.Container;
  private tilt = 0;
  private seesawPlanks!: Phaser.GameObjects.Graphics;
  private icicleGraphics!: Phaser.GameObjects.Graphics;
  private stride = 0;
  private lastDogX: number | null = null;
  private wasGrounded = true;
  private puffs: Puff[] = [];
  private cameraY: number | null = null;
  private backdrops: Backdrop[] = [];
  private hud!: Hud;
  private snow!: Snow;
  private confetti: { piece: Phaser.GameObjects.Rectangle; vx: number; vy: number; spin: number }[] = [];
  private elapsed = 0;
  private elfBalls!: Phaser.GameObjects.Graphics;
  private reindeerGraphics!: Phaser.GameObjects.Graphics;
  private gustStreaks!: Phaser.GameObjects.Graphics;
  private darkness: Phaser.GameObjects.Image | null = null;
  private aurora: Phaser.GameObjects.Graphics | null = null;

  constructor(options: PlaySceneOptions) {
    super({ key: 'play' });
    this.options = options;
  }

  preload(): void {
    this.load.image('dog-black', '/standing-right.png');
  }

  create(): void {
    addWhiteDogTexture(this);
    this.makeTextures();
    const mood = this.options.level.mood;
    const skies = {
      finnish: art.FINNISH_SKY,
      lucia: art.DUSK_SKY,
      blizzard: art.BLIZZARD_SKY,
      solstice: art.NIGHT_SKY,
      aurora: art.AURORA_SKY,
      village: art.DUSK_SKY,
      christmas: art.SKY,
    };
    this.cameras.main.setBackgroundColor(skies[mood ?? 'christmas']);
    this.scale.on('resize', (size: Phaser.Structs.Size) => {
      this.cameras.main.setSize(size.width, size.height);
      // A new view size jumps straight to the right height instead of easing there.
      this.cameraY = null;
    });
    this.state = newGame(this.options.level.build(), this.options.level.speed);

    this.createBackdrop();
    this.createCourse();
    this.createDog();
    this.snow = new Snow(this, mood === 'blizzard' ? { density: 3, wind: -140 } : {});
    if (mood === 'blizzard') this.createFog();
    if (mood === 'solstice') this.createDarkness();
    // The finish counts as the last flag.
    this.hud = new Hud(
      this,
      this.options.level.day,
      this.options.level.name,
      this.state.layout.checkpoints.length + 1,
      this.state.layout.cookies.length,
    );

    this.input.on('pointerdown', () => {
      this.jumpQueued = true;
    });
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.addCapture('SPACE');
      keyboard.on('keydown-SPACE', () => {
        this.jumpQueued = true;
      });
    }
  }

  /** Dress the dog in a new outfit, such as one with a just-won item. */
  setOutfit(outfit: Outfit): void {
    this.outfitLayer.removeAll(true);
    this.dressDog(outfit);
  }

  /** Draw each worn item in its own layer, moved, turned and scaled into place. */
  private dressDog(outfit: Outfit): void {
    for (const part of outfitParts(outfit, this.options.dogId)) {
      const { centre, placement: p } = part;
      const g = this.add.graphics().setPosition(-centre.x, -centre.y);
      drawOutfit(g, part.shapes);
      const item = this.add.container(centre.x + p.dx, centre.y + p.dy, [g]);
      item.setRotation((p.rotation * Math.PI) / 180).setScale(p.scale);
      this.outfitLayer.add(item);
    }
  }

  /** Start the level again from the beginning. */
  restart(): void {
    this.state = newGame(this.state.layout, this.state.speed);
    for (const piece of this.confetti) piece.piece.destroy();
    this.confetti = [];
    this.jumpQueued = false;
  }

  override update(_time: number, deltaMs: number): void {
    const dt = deltaMs / 1000;
    this.elapsed += dt;
    this.snow.update(dt, this.elapsed);
    this.updateConfetti(dt);

    if (this.state.phase === 'playing' && !this.options.isPaused()) {
      advance(this.state, { jump: this.jumpQueued }, dt);
      if (this.state.events.includes('finish')) {
        this.celebrate();
        this.options.onFinish(this.state.gingerbread, this.state.hearts);
      }
      if (this.state.events.includes('gameOver')) this.options.onGameOver();
    }
    this.jumpQueued = false;
    this.render(dt);
  }

  private makeTextures(): void {
    const g = this.make.graphics({}, false);
    const cookie = COOKIE_RADIUS * 2.4;
    art.drawGingerbreadMan(g, cookie, cookie / 2 + 4, cookie / 2 + 4);
    g.generateTexture('cookie', cookie + 8, cookie + 8);
    g.clear();
    art.drawSnowball(g, SNOWBALL_RADIUS, SNOWBALL_RADIUS + 2, SNOWBALL_RADIUS + 2);
    g.generateTexture('snowball', SNOWBALL_RADIUS * 2 + 4, SNOWBALL_RADIUS * 2 + 4);
    g.destroy();
  }

  /** Background hills that scroll slower than the course and wrap around. */
  private createBackdrop(): void {
    const span = WORLD_WIDTH * 2;
    const layer = (count: number, depth: number, offset: number, near: boolean) => {
      for (let i = 0; i < count; i++) {
        const g = this.add.graphics();
        // On Christmas Eve the near hills are the village the course runs through.
        if (near && this.options.level.mood === 'village') art.drawVillage(g);
        else art.drawHill(g, near);
        // Follows the camera up and down, so the hills stay on the ground when the view shows less sky.
        const container = this.add.container(0, 0, [g]).setScrollFactor(0, 1).setDepth(-100 + depth);
        this.backdrops.push({ container, baseX: (i * span) / count + offset, depth, span });
      }
    };
    layer(6, 0.15, 0, false);
    layer(5, 0.35, 120, true);
    if (this.options.level.mood === 'aurora') this.aurora = this.add.graphics().setScrollFactor(0).setDepth(-150);
  }

  /** Ribbons of northern lights slowly waving across the sky. */
  private drawAurora(): void {
    const g = this.aurora;
    if (!g) return;
    g.clear();
    const t = this.elapsed;
    art.AURORA_COLORS.forEach((color, k) => {
      for (let x = 0; x < WORLD_WIDTH; x += 12) {
        const wave = Math.sin(x * 0.004 + t * 0.4 + k * 1.7) * 45 + Math.sin(x * 0.011 - t * 0.7 + k) * 15;
        const top = 90 + k * 55 + wave;
        const height = 110 + Math.sin(x * 0.007 + t * 0.5 + k * 2.3) * 50;
        const glow = 0.12 + 0.08 * Math.sin(x * 0.02 + t * 1.3 + k);
        g.fillStyle(color, glow);
        g.fillRect(x, top, 12, height);
        g.fillStyle(color, glow * 0.6);
        g.fillRect(x, top + height, 12, height * 0.5);
      }
    });
  }

  private createCourse(): void {
    const layout = this.state.layout;
    const end = layout.finishX + WORLD_WIDTH * 2;
    for (let x = layout.ground[0]![0]; x < end; x += CHUNK) {
      this.chunks.push(this.add.graphics().setDepth(1));
    }
    const firstX = layout.ground[0]![0];
    const chunkAt = (x: number) => this.chunks[Math.min(this.chunks.length - 1, Math.max(0, Math.floor((x - firstX) / CHUNK)))]!;

    for (const [x0, x1] of layout.ground) {
      // Cut each run at the slice edges, so every slice holds only its own
      // stretch of ground and none goes missing when a slice is hidden.
      for (let x = x0; x < x1; ) {
        const sliceEnd = firstX + (Math.floor((x - firstX) / CHUNK) + 1) * CHUNK;
        const end = Math.min(sliceEnd, x1);
        art.drawGround(chunkAt(x), x, end);
        x = end;
      }
    }
    for (const [x0, x1] of gapsOf(layout)) art.drawPond(chunkAt(x0), x0, x1);
    for (const x of layout.hurdles) art.drawHurdle(chunkAt(x), hurdleBox(x));
    // The snowman is drawn a size bigger than the box that costs a heart, so it
    // shows well and a near miss stays a miss.
    for (const x of layout.snowmen) {
      const w = SNOWMAN_WIDTH * SNOWMAN_LOOK_SCALE;
      art.drawSnowman(chunkAt(x), x + SNOWMAN_WIDTH / 2 - w / 2, w, SNOWMAN_HEIGHT * SNOWMAN_LOOK_SCALE);
    }
    for (const branch of layout.branches) art.drawBranch(chunkAt(branch.x0), branch);
    for (const x of layout.rings) art.drawRing(chunkAt(x), x);
    for (const x of layout.seesaws) art.drawSeesawBase(chunkAt(x), x);
    for (const icicle of layout.fallingIcicles) art.drawEave(chunkAt(icicle.x), icicle.x);
    this.icicleGraphics = this.add.graphics().setDepth(3);
    this.seesawPlanks = this.add.graphics().setDepth(2);
    // Tunnels go in front of the dog, which crawls through out of sight.
    const tunnels = this.add.graphics().setDepth(11);
    for (const t of layout.tunnels) art.drawTunnel(tunnels, t.x0, t.x1, t.base);
    for (const t of layout.tables) art.drawTable(chunkAt(t.x0), t);
    for (const { x, base } of layout.raisedSnowmen) {
      const w = SNOWMAN_WIDTH * SNOWMAN_LOOK_SCALE;
      art.drawSnowman(chunkAt(x), x + SNOWMAN_WIDTH / 2 - w / 2, w, SNOWMAN_HEIGHT * SNOWMAN_LOOK_SCALE, base);
    }
    for (const a of layout.aframes) art.drawAFrame(chunkAt(a.x0), a);
    for (const [x0, x1] of layout.ice) art.drawIce(chunkAt(x0), x0, x1);
    for (const pile of layout.snowPiles) art.drawSnowPile(chunkAt(pile.x0), pile);
    for (const w of layout.dogWalks) art.drawDogWalk(chunkAt(w.x0), w);
    const plankTop = (x: number) => {
      const walk = layout.dogWalks.find((w) => x >= w.plankX0 && x <= w.plankX1);
      return walk ? dogWalkParts(walk).plank.top : GROUND_TOP;
    };
    for (const x of layout.beamGifts) art.drawBeamGift(chunkAt(x), x, plankTop(x));
    // Every other weave pole stands in front of the dog, so it seems to wind between them.
    const frontPoles = this.add.graphics().setDepth(11);
    for (const w of layout.weaves) {
      art.drawWeavePoles(chunkAt(w.x0), w.x0, w.x1, WEAVE_POLE_SPACING, false);
      art.drawWeavePoles(frontPoles, w.x0, w.x1, WEAVE_POLE_SPACING, true);
    }
    // Elves stand on snowbanks behind the course.
    const elves = this.add.graphics().setDepth(0);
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
      const hill = this.add.graphics().setDepth(-100);
      const top = GROUND_TOP + elfHandHeight(t) - 45 * FAR_ELF_SCALE;
      hill.fillStyle(0xdbe7f6, 1);
      hill.fillEllipse(t.elfX, art.sy(GROUND_TOP), 520, (top - GROUND_TOP + 6) * 2);
      const g = this.add.graphics().setDepth(-100).setScale(FAR_ELF_SCALE);
      art.drawElf(g, 0, GROUND_TOP);
      const feet = art.sy(GROUND_TOP + elfHandHeight(t) - 45 * FAR_ELF_SCALE);
      g.setPosition(t.elfX, feet - art.sy(GROUND_TOP) * FAR_ELF_SCALE);
    }
    this.elfBalls = this.add.graphics().setDepth(6);
    this.reindeerGraphics = this.add.graphics().setDepth(7);
    this.gustStreaks = this.add.graphics().setDepth(29);
    art.drawFinish(chunkAt(layout.finishX), layout.finishX);
    if (this.options.level.mood === 'village') art.drawSantaHouse(chunkAt(layout.finishX), layout.finishX + 720);

    this.checkpointFlags = layout.checkpoints.map((x) => {
      const flag = this.add.graphics().setDepth(2);
      art.drawCheckpoint(flag, x, false, this.options.level.mood);
      return flag;
    });
    // Cookies inside a tunnel show through it, so the player knows to crawl.
    const inTunnel = (c: { x: number; y: number }) =>
      layout.tunnels.some((t) => c.x > t.x0 && c.x < t.x1 && c.y < GROUND_TOP + (t.base ?? 0) + TUNNEL_INNER_HEIGHT);
    this.cookieImages = layout.cookies.map((c) =>
      inTunnel(c)
        ? this.add.image(c.x, art.sy(c.y), 'cookie').setDepth(12).setAlpha(COOKIE_IN_TUNNEL_ALPHA)
        : // On the longest night the cookies glow through the dark.
          this.add.image(c.x, art.sy(c.y), 'cookie').setDepth(this.options.level.mood === 'solstice' ? 26 : 5),
    );
  }

  private createDog(): void {
    const look = dogLook(this.options.dogId);
    const picture = this.add.image(0, 0, look.texture).setDisplaySize(DOG_PICTURE_SIZE, DOG_PICTURE_SIZE);
    this.outfitLayer = this.add.container(0, 0);
    this.dressDog(this.options.outfit);
    this.dogPicture = this.add.container(0, -2, [picture, this.outfitLayer]);
    this.dog = this.add.container(0, 0, [this.dogPicture]).setDepth(10);
  }

  private render(dt: number): void {
    const { state } = this;
    const camera = this.cameras.main;
    camera.scrollX = leftEdge(state.scroll);
    // A short view shows the bottom of the world: the course, not the sky.
    // It rises when the dog climbs high enough to leave the top of the view.
    const bottomY = WORLD_HEIGHT - camera.height;
    const dogTop = art.sy(state.dog.body.center.y + state.dog.body.half.y);
    const targetY = Math.max(0, Math.min(bottomY, dogTop - HEADROOM));
    this.cameraY = this.cameraY === null ? targetY : this.cameraY + (targetY - this.cameraY) * Math.min(dt * CAMERA_RATE, 1);
    camera.scrollY = this.cameraY;

    for (const b of this.backdrops) {
      const x = (((b.baseX - state.scroll * b.depth) % b.span) + b.span) % b.span;
      b.container.x = x - b.span / 2 + WORLD_WIDTH / 2;
    }
    const firstX = state.layout.ground[0]![0];
    this.chunks.forEach((g, i) => {
      const x0 = firstX + i * CHUNK;
      // Obstacles are drawn in the slice where they start and may reach into
      // the next one, so a slice stays visible a whole slice beyond the view.
      g.setVisible(x0 < camera.scrollX + WORLD_WIDTH && x0 + 2 * CHUNK > camera.scrollX);
    });
    this.icicleGraphics.clear();
    state.layout.fallingIcicles.forEach((icicle, i) => {
      if (icicle.x < camera.scrollX - 50 || icicle.x > camera.scrollX + WORLD_WIDTH + 50) return;
      const box = fallingIcicleBox(icicle.x, state.icicleDrops[i]!.drop);
      // Once in the snow, the tip is buried: draw it just reaching below the surface.
      const landed = box.min.y <= GROUND_TOP;
      art.drawFallingIcicle(this.icicleGraphics, icicle.x, box.max.y, landed ? GROUND_TOP - 8 : box.min.y);
    });
    this.seesawPlanks.clear();
    state.layout.seesaws.forEach((x0, i) => {
      if (x0 > camera.scrollX + WORLD_WIDTH || x0 + SEESAW_LENGTH < camera.scrollX) return;
      const ramp = seesawRamp(x0, seesawTip(state, i));
      art.drawSeesawPlank(this.seesawPlanks, ramp.start, ramp.end);
    });
    state.checkpointsReached.forEach((reached, i) => {
      const flag = this.checkpointFlags[i]!;
      if (flag.getData('reached') !== reached) {
        flag.setData('reached', reached);
        art.drawCheckpoint(flag, state.layout.checkpoints[i]!, reached, this.options.level.mood);
      }
    });
    state.cookies.forEach((c, i) => {
      const image = this.cookieImages[i]!;
      image.setVisible(!c.taken);
      image.y = art.sy(c.y) + Math.sin(this.elapsed * 2.5 + c.x * 0.01) * 4;
    });

    while (this.snowballImages.length < state.snowballs.length) {
      this.snowballImages.push(this.add.image(0, 0, 'snowball').setDepth(6));
    }
    this.snowballImages.forEach((image, i) => {
      const ball = state.snowballs[i];
      image.setVisible(Boolean(ball));
      if (ball) image.setPosition(ball.x, art.sy(ball.y)).setRotation(-ball.rotation);
    });

    this.drawElfBalls();
    this.drawReindeer();
    this.drawAurora();
    this.drawGusts();

    const body = state.dog.body;
    // Place the picture by the paws, so it stays put when the dog crawls and
    // its body box gets lower.
    this.dog.setPosition(body.center.x, art.sy(body.center.y - body.half.y + DOG_HALF_SIZE.y));
    const step = this.animateRun(dt);
    const { velocity } = state.dog.body;
    const airTilt = Math.max(-1, Math.min(1, velocity.y / JUMP_VELOCITY)) * MAX_AIR_TILT;
    const target = state.dog.groundAngle ?? airTilt;
    this.tilt += (target - this.tilt) * Math.min(dt * TILT_RATE, 1);
    this.dogPicture.setRotation(-this.tilt + step.wobble);
    // Inside a tunnel the dog shows through it as a faint shadow, like the cookies there.
    const crawling = state.dog.crawling;
    this.dog.setDepth(crawling ? 12 : 10);
    const blink = state.grace > 0 && Math.floor(this.elapsed * 8) % 2 === 0 ? 0.35 : 1;
    this.dog.setAlpha((crawling ? DOG_IN_TUNNEL_ALPHA : 1) * blink);

    if (state.events.includes('knockedOff')) this.puff(body.center.x, art.sy(body.center.y), 10);
    if (this.darkness) {
      this.darkness.setPosition(body.center.x - camera.scrollX, art.sy(body.center.y) - camera.scrollY);
    }

    const flagsReached = state.checkpointsReached.filter(Boolean).length + (state.phase === 'finished' ? 1 : 0);
    this.hud.update(state.hearts, state.gingerbread, flagsReached, state.events.includes('heartLost'));
  }

  /**
   * A light running look without leg frames: the dog bounces and squashes a
   * little on every step and kicks up snow behind it, with a bigger puff on
   * landing. Returns the small rock of the body to add to its tilt.
   */
  private animateRun(dt: number): { wobble: number } {
    const body = this.state.dog.body;
    const grounded = body.grounded;
    // Sliding on ice the dog stands still on its feet: no steps, no puffs.
    const stepping = grounded && !this.state.dog.sliding;
    const moved = this.lastDogX === null ? 0 : Math.max(body.center.x - this.lastDogX, 0);
    this.lastDogX = body.center.x;
    const feetY = art.sy(body.center.y - body.half.y);

    const before = Math.floor(this.stride);
    if (stepping) this.stride += moved / STRIDE;
    if (stepping && Math.floor(this.stride) !== before) {
      this.puff(body.center.x - 22, feetY, 3);
    }
    if (grounded && !this.wasGrounded) this.puff(body.center.x, feetY, 6);
    this.wasGrounded = grounded;

    const phase = this.stride * Math.PI;
    const lift = stepping ? Math.abs(Math.sin(phase)) : 0;
    const squash = stepping ? Math.cos(2 * phase) * 0.025 : 0;
    this.dogPicture.y = -2 - lift * STEP_BOUNCE;
    this.dogPicture.setScale(1 + squash, 1 - squash);

    for (const p of this.puffs) {
      if (!p.image.visible) continue;
      p.age += dt;
      const t = p.age / PUFF_LIFE;
      if (t >= 1) {
        p.image.setVisible(false);
        continue;
      }
      p.image.x += p.vx * dt;
      p.image.y += p.vy * dt;
      p.vy += 160 * dt;
      p.image.setAlpha(0.9 * (1 - t)).setScale(1.6 + t * 2.4);
    }
    return { wobble: stepping ? Math.sin(2 * phase) * 0.03 : 0 };
  }

  /** Snowballs in flight from the elves, with their shadows where they will land, and the lumps they leave. */
  private drawElfBalls(): void {
    const g = this.elfBalls;
    g.clear();
    const { layout, elfTimes } = this.state;
    layout.elfThrows.forEach((t, i) => {
      const time = elfTimes[i];
      if (time === null || time === undefined) return;
      const progress = time / elfFlightTime(t);
      if (progress >= 1) {
        art.drawSnowLump(g, t.x);
        return;
      }
      // The shadow darkens and grows as the ball comes down.
      g.fillStyle(0x51648a, 0.15 + 0.35 * progress);
      g.fillEllipse(t.x, art.sy(GROUND_TOP - 2), 30 + 40 * progress, 10 + 6 * progress);
      const ball = elfBallAt(t, progress);
      // The ball grows as it comes closer, from far back even more.
      const r = ELF_BALL_RADIUS * (t.far ? 0.3 + 0.7 * progress : 0.55 + 0.45 * progress);
      g.fillStyle(art.SNOW_SHADE, 1);
      g.fillCircle(ball.x + 2, art.sy(ball.y) + 2, r);
      g.fillStyle(art.SNOW_WHITE, 1);
      g.fillCircle(ball.x, art.sy(ball.y), r - 1);
      g.lineStyle(2, 0x9fb3cc, 1);
      g.strokeCircle(ball.x, art.sy(ball.y), r);
      g.lineStyle(0, 0, 0);
    });
  }

  /** Reindeer galloping towards the dog. */
  private drawReindeer(): void {
    const g = this.reindeerGraphics;
    g.clear();
    const left = this.cameras.main.scrollX;
    this.state.layout.reindeer.forEach((r, i) => {
      const time = this.state.reindeerTimes[i];
      if (time === null || time === undefined) return;
      const x = reindeerBox(r, time).min.x;
      if (x < left - 150 || x > left + WORLD_WIDTH + 50) return;
      art.drawRunningReindeer(g, x, (r.speed * time + this.elapsed * 200) * 0.06);
    });
  }

  /** Streaks of wind blowing across the gust stretches. */
  private drawGusts(): void {
    const g = this.gustStreaks;
    g.clear();
    const left = this.cameras.main.scrollX;
    for (const [x0, x1] of this.state.layout.gusts) {
      if (x1 < left || x0 > left + WORLD_WIDTH) continue;
      const count = Math.floor((x1 - x0) / GUST_STREAK_SPACING);
      for (let i = 0; i < count; i++) {
        // Each streak loops along the stretch at its own height, right to left.
        const travel = (this.elapsed * GUST_STREAK_SPEED + i * 397) % (x1 - x0);
        const x = x1 - travel;
        const y = GROUND_TOP + 30 + ((i * 53) % 360);
        const length = 70 + ((i * 37) % 90);
        g.lineStyle(4, 0xffffff, 0.75);
        g.lineBetween(x, art.sy(y), Math.min(x + length, x1), art.sy(y));
      }
    }
  }

  /** Fog over the blizzard: thin near the dog, thick further ahead. */
  private createFog(): void {
    const key = 'fog';
    if (!this.textures.exists(key)) {
      const texture = this.textures.createCanvas(key, WORLD_WIDTH, 8)!;
      const ctx = texture.getContext();
      const gradient = ctx.createLinearGradient(0, 0, WORLD_WIDTH, 0);
      gradient.addColorStop(0, 'rgba(235,242,250,0.2)');
      gradient.addColorStop(0.3, 'rgba(235,242,250,0.05)');
      gradient.addColorStop(0.55, 'rgba(235,242,250,0.35)');
      gradient.addColorStop(1, 'rgba(235,242,250,0.75)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, WORLD_WIDTH, 8);
      texture.refresh();
    }
    this.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(WORLD_WIDTH, WORLD_HEIGHT).setScrollFactor(0).setDepth(25);
  }

  /** The dark of the longest night, with the dog's headlamp shining ahead. */
  private createDarkness(): void {
    const key = 'darkness';
    const w = WORLD_WIDTH * DARKNESS_SCALE;
    const h = WORLD_HEIGHT * DARKNESS_SCALE;
    if (!this.textures.exists(key)) {
      const texture = this.textures.createCanvas(key, w, h)!;
      const ctx = texture.getContext();
      ctx.fillStyle = 'rgba(5,8,24,0.9)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-out';
      const cx = w / 2;
      const cy = h / 2;
      // A soft glow round the dog...
      const glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, 170);
      glow.addColorStop(0, 'rgba(0,0,0,1)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 170, cy - 170, 340, 340);
      // ...and a cone of light ahead, fading with distance. Cones of narrowing
      // width on top of each other soften its edges.
      const layers = 6;
      for (let i = 0; i < layers; i++) {
        const spread = 0.55 - i * 0.06;
        const cone = ctx.createRadialGradient(cx, cy, 40, cx, cy, HEADLAMP_REACH);
        cone.addColorStop(0, 'rgba(0,0,0,0.3)');
        cone.addColorStop(0.55, 'rgba(0,0,0,0.25)');
        cone.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 10);
        ctx.lineTo(cx + HEADLAMP_REACH * 1.1, cy - 10 - HEADLAMP_REACH * 1.1 * spread);
        ctx.lineTo(cx + HEADLAMP_REACH * 1.1, cy - 10 + HEADLAMP_REACH * 1.1 * spread);
        ctx.closePath();
        ctx.fill();
      }
      texture.refresh();
    }
    this.darkness = this.add.image(0, 0, key).setScrollFactor(0).setDepth(25);
  }

  /** Kick up `count` little clouds of snow at a point on the ground. */
  private puff(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      let p = this.puffs.find((candidate) => !candidate.image.visible);
      if (!p) {
        // Almost white, like powder snow.
        p = { image: this.add.image(0, 0, 'flake').setDepth(9).setTint(0xf2f7ff), vx: 0, vy: 0, age: 0 };
        this.puffs.push(p);
      }
      p.image.setPosition(x + (Math.random() - 0.5) * 24, y - 2).setVisible(true).setAlpha(0.9).setScale(1.6);
      p.vx = -40 - Math.random() * 60;
      p.vy = -50 - Math.random() * 60;
      p.age = 0;
    }
  }

  /** Confetti in Christmas colours falling across the view. */
  private celebrate(): void {
    const colors = [art.CANDY_RED, art.GOLD, art.PINE_GREEN, art.SNOW_WHITE];
    for (let i = 0; i < 120; i++) {
      const piece = this.add
        .rectangle(Math.random() * WORLD_WIDTH, -20 - Math.random() * WORLD_HEIGHT * 0.6, 10, 6, colors[i % colors.length])
        .setScrollFactor(0)
        .setDepth(50);
      this.confetti.push({ piece, vx: (Math.random() - 0.5) * 80, vy: 120 + Math.random() * 160, spin: (Math.random() - 0.5) * 8 });
    }
  }

  private updateConfetti(dt: number): void {
    for (const c of this.confetti) {
      c.piece.x += c.vx * dt;
      c.piece.y += c.vy * dt;
      c.piece.rotation += c.spin * dt;
      if (c.piece.y > WORLD_HEIGHT + 20) c.piece.y = -20;
    }
  }
}
