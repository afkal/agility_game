// The play scene: runs the rules every frame and draws their state. It owns
// no game rules of its own.

import { POWER_UP_NAMES, drawPowerUpEffects } from './powerUps.ts';
import { CHUNK, PRIZE_LABEL_RISE, drawCourse, makeTreatTexture } from './courseView.ts';
import { type Reaction, Reactions } from './reactions.ts';
import { POINTS_PER_COOKIE } from '../../shared/score.ts';
import { DIZZY_CHAIN, FLIP_POINTS, FLIP_TIME } from '../../shared/tricks.ts';
import type { CoatColour } from '../../shared/camp.ts';
import Phaser from 'phaser';
import { CRUMBLE_DELAY, CRUMBLE_FALL_TIME, GRAVITY, PRIZE_SCALE, STARTING_HEARTS, REINDEER_WIDTH, DOG_HALF_SIZE, ELF_BALL_RADIUS, GROUND_TOP, SEESAW_LENGTH, JUMP_VELOCITY, SNOWBALL_RADIUS, WORLD_HEIGHT, WORLD_WIDTH } from '../../shared/constants.ts';
import { type CourseLayout, reindeerBox, seesawRamp, treatTotal } from '../../shared/course.ts';
import { type GameState, advance, placeDogAt, elfBallAt, elfFlightTime, icicleBoxNow, icicleFloors, newGame, seesawTip } from '../../shared/game.ts';
import { type Level, levelTitle } from '../../shared/levels/registry.ts';
import type { DogId } from '../../shared/profiles.ts';
import { leftEdge } from '../../shared/player.ts';
import * as art from './art.ts';
import { addCoatTextures, DOG_LEGS, type DogLeg, type DogLook, dogLook, dogTexture, drawOutfit, legPose } from './dogs.ts';
import { BLINK_TIME, eyeShapes, nextBlinkIn } from '../../shared/eyes.ts';
import { type Outfit, outfitParts, placementScale } from '../../shared/wardrobe.ts';
import { Hud } from './hud.ts';
import { ChristmasEve, Finale } from './christmasEve.ts';
import { MoodEffects } from './moods.ts';
import type { ChristmasSounds } from './sound.ts';
import { Snow } from './snow.ts';

export interface PlaySceneOptions {
  level: Level;
  dogId: DogId;
  /** The coat colour, when it is not the calendar dog's own. */
  coat?: CoatColour;
  /** What the dog wears. */
  outfit: Outfit;
  /** True while the run should stand still, such as with the phone upright. */
  isPaused: () => boolean;
  /** The run reached the finish, with its treats, hearts left and trick points. */
  onFinish: (gingerbread: number, hearts: number, tricks: number) => void;
  /** The last heart is gone; the player decides whether to try again. */
  onGameOver: () => void;
  /** Sounds, on the doors that have them. */
  sounds?: ChristmasSounds;
  /** Test play from the course editor; never set in the real game. */
  practice?: Practice;
}

/** How the course editor test-plays a course. */
export interface Practice {
  /** Start standing here, and come back here after losing a heart. */
  startX?: number;
  /** Start in the air with the feet at this height, falling onto whatever is below (only the first time). */
  startY?: number;
  /** Hearts never run out. */
  invincible?: boolean;
  /** Game speed: 0.5 is slow motion. */
  timeScale?: number;
  /** Called after every step of the rules, with whether jump was pressed for it. */
  onFrame?: (state: GameState, pressed: boolean) => void;
}

/** How strongly the dog shows through a tunnel it crawls in. */
const DOG_IN_TUNNEL_ALPHA = 0.5;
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
/** A tall course's camera follows a fall faster than a climb. */
const CAMERA_FALL_RATE = 10;
/** On a tall course the view holds still while the feet are between these shares of the way down. */
const HIGH_BAND_TOP = 0.5;
const HIGH_BAND_BOTTOM = 0.72;
/** How fast the high sky moves when the view climbs, as a share. */
const HIGH_SKY_FACTOR = 0.4;
/** How long a spring stays dipped after a bounce. */
const SPRING_DIP_TIME = 0.12;
/** Pixels to a metre, for the altitude shown on a tall course. */
const PX_PER_METRE = 50;
/** How much bigger a reindeer is drawn than its hit box. */
const REINDEER_LOOK_SCALE = 1.35;
/** Distance the dog covers in one running step, for the bounce and snow puffs. */
const STRIDE = 75;
/** Seconds in the air before the dog shows its jump picture, so a short drop off a step does not flicker. */
const JUMP_PICTURE_DELAY = 0.05;
/** How high the dog bounces on each step. */
const STEP_BOUNCE = 6;
/** How long a puff of kicked-up snow lasts, in seconds. */
const PUFF_LIFE = 0.45;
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
  private crumbleGraphics: Phaser.GameObjects.Graphics[] = [];
  private crumbleDropped: boolean[] = [];
  private springGraphics: Phaser.GameObjects.Graphics[] = [];
  private springDipped = -1;
  private altitude: Phaser.GameObjects.Text | null = null;
  private checkpointFlags: Phaser.GameObjects.Graphics[] = [];
  private cookieImages: Phaser.GameObjects.Image[] = [];
  private prizeLabels: (Phaser.GameObjects.Text | null)[] = [];
  private prizeGlows: (Phaser.GameObjects.Graphics | null)[] = [];
  private powerUpImages: Phaser.GameObjects.Image[] = [];
  /** Speed lines, magnet ring and shield bubble around the dog. */
  private powerUpLayer: Phaser.GameObjects.Graphics | null = null;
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
  /** Trick-point texts rising from the dog after flips. */
  private cheers: { text: Phaser.GameObjects.Text; age: number; dx: number }[] = [];
  private dizzyStars: Phaser.GameObjects.Graphics | null = null;
  private dizzyLabel: Phaser.GameObjects.Text | null = null;
  /** The dog's funny reactions: leaning in the turbo, a boast after an upper route, a sky treat. */
  private readonly reactions = new Reactions();
  private reaction: Reaction = { say: null, lean: 0, bounce: 1, scale: 1 };
  /** Seconds the dog stays dizzy after a chain of flips. */
  private dizzyTime = 0;
  private heartGraphics: Phaser.GameObjects.Graphics[] = [];
  private cameraY: number | null = null;
  private backdrops: Backdrop[] = [];
  private hud!: Hud;
  private snow!: Snow;
  private confetti: { piece: Phaser.GameObjects.Rectangle; vx: number; vy: number; spin: number }[] = [];
  private elapsed = 0;
  private elfBalls!: Phaser.GameObjects.Graphics;
  private reindeerGraphics!: Phaser.GameObjects.Graphics;
  private gustStreaks!: Phaser.GameObjects.Graphics;
  private mood!: MoodEffects;
  /** Village life on Christmas Eve, and its finale once the dog is home. */
  private christmasEve: ChristmasEve | null = null;
  private finale: Finale | null = null;

  constructor(options: PlaySceneOptions) {
    super({ key: 'play' });
    this.options = options;
  }

  preload(): void {
    this.load.image('dog-black', '/standing-right.png');
    this.load.image('dog-black-jump', '/jumping-right.png');
  }

  create(): void {
    addCoatTextures(this);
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
    this.state = this.newState(this.options.level.build());

    if (mood === 'village') this.christmasEve = new ChristmasEve(this, this.state.layout);
    this.createBackdrop();
    this.createCourse();
    this.createDog();
    this.snow = new Snow(this, mood === 'blizzard' ? { density: 3, wind: -140 } : {});
    this.mood = new MoodEffects(this, mood);
    // The finish counts as the last flag.
    this.hud = new Hud(
      this,
      levelTitle(this.options.level),
      this.state.layout.checkpoints.length + 1,
      // The new game's courses split into routes, so no run gets every treat.
      this.options.level.ownPoints ? null : treatTotal(this.state.layout),
      Boolean(this.options.sounds),
    );

    this.input.on('pointerdown', () => {
      this.jumpQueued = true;
      this.options.sounds?.unlock();
    });
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.addCapture('SPACE');
      keyboard.on('keydown-SPACE', () => {
        this.jumpQueued = true;
        this.options.sounds?.unlock();
      });
    }
  }

  /** The dog's look, in its chosen coat. */
  private look(): DogLook {
    const look = dogLook(this.options.dogId);
    return this.options.coat ? { ...look, texture: `dog-${this.options.coat}` } : look;
  }

  /** Dress the dog in a new outfit, such as one with a just-won item. */
  setOutfit(outfit: Outfit): void {
    this.outfitLayer.removeAll(true);
    for (const leg of this.legs) leg.paws.removeAll(true);
    this.dressDog(outfit);
  }

  /** Draw each worn item in its own layer, moved, turned and scaled into place. */
  private dressDog(outfit: Outfit): void {
    for (const part of outfitParts(outfit, this.options.dogId)) {
      const { centre, placement: p } = part;
      const g = this.add.graphics().setPosition(-centre.x, -centre.y);
      drawOutfit(g, part.shapes);
      const item = this.add.container(centre.x + p.dx, centre.y + p.dy, [g]);
      const scale = placementScale(p);
      item.setRotation((p.rotation * Math.PI) / 180).setScale(scale.x, scale.y);
      // Socks and boots go with the legs they are on.
      const leg = this.legs.find((l) => part.key.endsWith(`:${l.key}`) && outfit.paws === part.itemId);
      (leg ? leg.paws : this.outfitLayer).add(item);
    }
  }

  /** A new run on the course, from the start or from where a test play begins. */
  private newState(layout: CourseLayout): GameState {
    const state = newGame(layout, this.options.level.speed, Boolean(this.options.level.rules?.tricks));
    const x = this.options.practice?.startX;
    if (x !== undefined) {
      placeDogAt(state, x);
      state.latestCheckpoint = x;
      const y = this.options.practice?.startY;
      if (y !== undefined) {
        state.dog.body.center.y = y + state.dog.body.half.y;
        state.dog.body.grounded = false;
      }
    }
    return state;
  }

  /** Start the level again from the beginning. */
  /** Treats collected so far in the run. */
  treats(): number {
    return this.state?.gingerbread ?? 0;
  }

  restart(): void {
    this.state = this.newState(this.state.layout);
    for (const piece of this.confetti) piece.piece.destroy();
    this.confetti = [];
    this.jumpQueued = false;
    this.finale?.destroy();
    this.finale = null;
    this.christmasEve?.reset();
    this.reactions.reset();
  }

  override update(_time: number, deltaMs: number): void {
    const dt = deltaMs / 1000;
    this.elapsed += dt;
    this.snow.update(dt, this.elapsed);
    this.updateConfetti(dt);
    if (this.finale) {
      if (this.jumpQueued && this.finale.skippable) this.finale.skip();
      this.finale?.update(dt);
    }

    if (this.state.phase === 'playing' && !this.options.isPaused()) {
      const practice = this.options.practice;
      advance(this.state, { jump: this.jumpQueued }, dt * (practice?.timeScale ?? 1));
      if (practice?.invincible && this.state.events.includes('heartLost')) this.state.hearts = STARTING_HEARTS;
      // A test play that began in the air comes back there, not to the ground below (which may be a lake).
      if (practice?.startY !== undefined && this.state.events.includes('heartLost') && this.state.latestCheckpoint === practice.startX) {
        this.state.dog.body.center.y = practice.startY + this.state.dog.body.half.y;
        this.state.dog.body.grounded = false;
      }
      practice?.onFrame?.(this.state, this.jumpQueued);
      // On the camp's courses the dog crunches its treats; Christmas Eve has a carol instead.
      if (this.options.level.ownPoints) {
        if (this.state.events.includes('prize')) this.options.sounds?.crunch(true);
        else if (this.state.events.includes('cookie')) this.options.sounds?.crunch();
      }
      if (this.christmasEve && this.state.phase === 'playing') this.options.sounds?.music();
      if (this.state.events.includes('spring')) this.options.sounds?.spring();
      if (this.state.events.includes('finish')) {
        this.celebrate();
        const { gingerbread, hearts } = this.state;
        const tricks = this.state.tricks?.points ?? 0;
        // On Christmas Eve the result waits for the finale, which a tap skips.
        if (this.christmasEve) this.finale = new Finale(this, () => this.options.onFinish(gingerbread, hearts, tricks), this.options.sounds);
        else this.options.onFinish(gingerbread, hearts, tricks);
      }
      if (this.state.events.includes('gameOver')) this.options.onGameOver();
    }
    this.jumpQueued = false;
    this.render(dt);
  }

  private makeTextures(): void {
    makeTreatTexture(this, this.options.level.treat);
    const g = this.make.graphics({}, false);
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
        if (near) this.christmasEve?.addVillageElves(this, container);
        this.backdrops.push({ container, baseX: (i * span) / count + offset, depth, span });
      }
    };
    layer(6, 0.15, 0, false);
    layer(5, 0.35, 120, true);
  }

  private createCourse(): void {
    // The moving parts, drawn every frame; the rest of the course is drawn once.
    this.icicleGraphics = this.add.graphics().setDepth(3);
    this.seesawPlanks = this.add.graphics().setDepth(2);
    this.elfBalls = this.add.graphics().setDepth(6);
    this.reindeerGraphics = this.add.graphics().setDepth(7);
    this.gustStreaks = this.add.graphics().setDepth(29);
    const tall = Boolean(this.options.level.rules?.tall);
    // The new game's courses are wintry, not Christmassy: their branches carry no baubles.
    const course = drawCourse(this, this.state.layout, this.options.level.mood, {
      wintry: tall,
      plainBranches: Boolean(this.options.level.ownPoints),
    });
    this.chunks = course.chunks;
    this.crumbleGraphics = course.crumbles;
    this.crumbleDropped = course.crumbles.map(() => false);
    this.springGraphics = course.springs;
    this.heartGraphics = course.hearts;
    if (tall) {
      art.drawHighSky(this.add.graphics().setScrollFactor(0, HIGH_SKY_FACTOR).setDepth(-150));
      this.altitude = this.add
        .text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '22px', color: '#e8f4ff', stroke: '#14244a', strokeThickness: 4 })
        .setScrollFactor(0)
        .setDepth(40)
        .setOrigin(1, 0);
    }
    this.checkpointFlags = course.checkpointFlags;
    this.cookieImages = course.cookieImages;
    this.prizeLabels = course.prizeLabels;
    this.prizeGlows = course.prizeGlows;
    this.powerUpImages = course.powerUpImages;
  }

  private createDog(): void {
    this.picture = this.add.image(0, 0, dogTexture(this.look(), false)).setDisplaySize(DOG_PICTURE_SIZE, DOG_PICTURE_SIZE);
    // Paw items turn with the legs they are on when the dog shows its jump picture.
    this.legs = DOG_LEGS.map((leg) => {
      const paws = this.add.container(-leg.pivot.x, -leg.pivot.y);
      return { key: leg.key, paws, container: this.add.container(leg.pivot.x, leg.pivot.y, [paws]) };
    });
    this.outfitLayer = this.add.container(0, 0);
    this.dressDog(this.options.outfit);
    this.eye = this.add.graphics();
    this.drawEye(true);
    this.dogPicture = this.add.container(0, -2, [
      this.picture,
      ...this.legs.map((l) => l.container),
      this.eye,
      this.outfitLayer,
    ]);
    this.dog = this.add.container(0, 0, [this.dogPicture]).setDepth(10);
  }

  /** The dog's picture, standing or in a jump. */
  private picture!: Phaser.GameObjects.Image;
  /** The paw items worn on each pair of legs. */
  private legs: { key: DogLeg['key']; container: Phaser.GameObjects.Container; paws: Phaser.GameObjects.Container }[] = [];
  /** Seconds the dog has been in the air. */
  private airTime = 0;
  private jumping = false;

  /** The dog's eye, open or shut. */
  private eye!: Phaser.GameObjects.Graphics;
  /** Seconds into the run of the next blink. */
  private nextBlink = nextBlinkIn();

  private drawEye(open: boolean): void {
    this.eye.clear();
    drawOutfit(this.eye, eyeShapes(open));
  }

  /** Shut the eye for a moment every few seconds. */
  private blink(): void {
    const shut = this.elapsed >= this.nextBlink && this.elapsed < this.nextBlink + BLINK_TIME;
    if (shut !== this.eyeShut) {
      this.eyeShut = shut;
      this.drawEye(!shut);
    }
    if (this.elapsed >= this.nextBlink + BLINK_TIME) this.nextBlink = this.elapsed + nextBlinkIn();
  }
  private eyeShut = false;

  /**
   * The camera of a tall course: no ceiling. While the dog's feet stay in a
   * band of the view (between half and three quarters of the way down) the
   * view holds still; outside it the view follows, faster on the way down, so
   * a long fall never takes the dog off screen. It never shows below the snow.
   */
  private followHigh(camera: Phaser.Cameras.Scene2D.Camera, bottomY: number, dt: number): void {
    const body = this.state.dog.body;
    const feet = art.sy(body.center.y - body.half.y);
    const current = this.cameraY ?? bottomY;
    const share = (feet - current) / camera.height;
    let target = current;
    if (share < HIGH_BAND_TOP) target = feet - camera.height * HIGH_BAND_TOP;
    else if (share > HIGH_BAND_BOTTOM) target = feet - camera.height * HIGH_BAND_BOTTOM;
    target = Math.min(bottomY, target);
    const rate = target > current ? CAMERA_FALL_RATE : CAMERA_RATE;
    this.cameraY = this.cameraY === null ? target : current + (target - current) * Math.min(dt * rate, 1);
  }

  /** Crumbling branches shake and drop, springs dip, and the altitude shows on a tall course. */
  private renderClimbing(camera: Phaser.Cameras.Scene2D.Camera): void {
    const { state } = this;
    (state.layout.crumbles ?? []).forEach((b, i) => {
      const g = this.crumbleGraphics[i]!;
      const time = state.crumbleTimes[i] ?? null;
      if (time === null) {
        g.setPosition(b.x0, art.sy(b.top)).setAlpha(1).setVisible(true);
        this.crumbleDropped[i] = false;
      } else if (time < CRUMBLE_DELAY) {
        g.setPosition(b.x0 + Math.sin(time * 70) * 3 * (time / CRUMBLE_DELAY + 0.3), art.sy(b.top));
      } else {
        const fall = time - CRUMBLE_DELAY;
        if (!this.crumbleDropped[i]) {
          this.crumbleDropped[i] = true;
          this.puff((b.x0 + b.x1) / 2, art.sy(b.top), 8);
        }
        g.setPosition(b.x0, art.sy(b.top) + 0.5 * GRAVITY * fall * fall).setAlpha(Math.max(1 - fall / CRUMBLE_FALL_TIME, 0));
        g.setVisible(fall < CRUMBLE_FALL_TIME);
      }
    });
    // The spring the dog just bounced on dips for a moment.
    const spring = state.spring;
    const dipped = spring && spring.time < SPRING_DIP_TIME ? spring.index : -1;
    if (dipped !== this.springDipped) {
      for (const i of [this.springDipped, dipped]) {
        if (i < 0) continue;
        const g = this.springGraphics[i]!;
        g.clear();
        art.drawSpring(g, state.layout.springs![i]!, i === dipped ? 1 : 0);
      }
      if (dipped >= 0) this.puff(state.dog.body.center.x, art.sy(state.layout.springs![dipped]!.top), 6);
      this.springDipped = dipped;
    }
    if (this.altitude) {
      const body = state.dog.body;
      const metres = Math.round((body.center.y - body.half.y - GROUND_TOP) / PX_PER_METRE);
      // Shown once the dog is above the first screen.
      this.altitude.setVisible(camera.scrollY < 0);
      this.altitude.setText(`▲ ${metres} m`).setPosition(camera.width - 16, 60);
    }
  }

  private render(dt: number): void {
    this.blink();
    const { state } = this;
    const camera = this.cameras.main;
    camera.scrollX = leftEdge(state.scroll);
    // A short view shows the bottom of the world: the course, not the sky.
    // It rises when the dog climbs high enough to leave the top of the view.
    const bottomY = WORLD_HEIGHT - camera.height;
    const dogTop = art.sy(state.dog.body.center.y + state.dog.body.half.y);
    if (this.options.level.rules?.tall) {
      this.followHigh(camera, bottomY, dt);
    } else {
      const targetY = Math.max(0, Math.min(bottomY, dogTop - HEADROOM));
      this.cameraY = this.cameraY === null ? targetY : this.cameraY + (targetY - this.cameraY) * Math.min(dt * CAMERA_RATE, 1);
    }
    camera.scrollY = this.cameraY!;
    this.renderClimbing(camera);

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
    const floors = icicleFloors(state.layout);
    state.layout.fallingIcicles.forEach((icicle, i) => {
      if (icicle.x < camera.scrollX - 50 || icicle.x > camera.scrollX + WORLD_WIDTH + 50) return;
      const box = icicleBoxNow(state, i);
      // Once in the snow, the tip is buried: draw it just reaching below the surface.
      const landed = box.min.y <= floors[i]!;
      art.drawFallingIcicle(this.icicleGraphics, icicle.x, box.max.y, landed ? floors[i]! - 8 : box.min.y);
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
      if (c.value > 1) {
        // A prize bone beats like a heart, its glow swelling with each beat.
        const beat = Math.max(Math.sin(this.elapsed * 6), 0) ** 2;
        image.setScale(PRIZE_SCALE * (1 + 0.18 * beat));
        this.prizeGlows[i]?.setVisible(!c.taken).setY(image.y).setScale(0.8 + 0.6 * beat).setAlpha(0.5 + 0.5 * beat);
        this.prizeLabels[i]?.setVisible(!c.taken).setY(image.y - PRIZE_LABEL_RISE);
      }
    });
    state.powerUps.forEach((p, i) => {
      const image = this.powerUpImages[i]!;
      image.setVisible(!p.taken);
      image.y = art.sy(p.y) + Math.sin(this.elapsed * 3 + p.x * 0.01) * 6;
      image.setScale(1 + Math.sin(this.elapsed * 5) * 0.06);
    });

    // A heart beats while it has something to give, and is faint while no heart is missing.
    this.heartGraphics.forEach((g, i) => {
      const useful = state.hearts < STARTING_HEARTS;
      g.setVisible(!state.heartsTaken[i])
        .setAlpha(useful ? 1 : 0.45)
        .setScale(useful ? 1 + 0.15 * Math.max(Math.sin(this.elapsed * 6), 0) ** 2 : 1);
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
    this.mood.update(this.elapsed);
    this.christmasEve?.update(this.elapsed, this.cameras.main.scrollX);
    this.drawGusts();

    const body = state.dog.body;
    this.reaction = this.reactions.update(state, dt);
    // Place the picture by the paws, so it stays put when the dog crawls and
    // its body box gets lower.
    this.dog.setPosition(body.center.x, art.sy(body.center.y - body.half.y + DOG_HALF_SIZE.y));
    const step = this.animateRun(dt);
    const { velocity } = state.dog.body;
    const airTilt = Math.max(-1, Math.min(1, velocity.y / JUMP_VELOCITY)) * MAX_AIR_TILT;
    const target = state.dog.groundAngle ?? airTilt;
    this.tilt += (target - this.tilt) * Math.min(dt * TILT_RATE, 1);
    // A flip turns the picture once round, forwards; the body box never turns.
    const flipTime = state.tricks?.flipTime ?? null;
    const flip = flipTime === null ? 0 : Math.PI * 2 * easeFlip(flipTime / FLIP_TIME);
    this.dogPicture.setRotation(-this.tilt + step.wobble + flip + this.reaction.lean);
    // The dog is long and low: turned on end it reaches further down than in
    // the air, which looked like a faster fall. Lift it by that much, so its
    // lowest point keeps to the jump's path.
    this.dogPicture.y -= flipLift(flip);
    // Inside a tunnel the dog shows through it as a faint shadow, like the cookies there.
    const crawling = state.dog.crawling;
    this.dog.setDepth(crawling ? 12 : 10);
    const blink = state.grace > 0 && Math.floor(this.elapsed * 8) % 2 === 0 ? 0.35 : 1;
    this.dog.setAlpha((crawling ? DOG_IN_TUNNEL_ALPHA : 1) * blink);

    if (state.events.includes('knockedOff')) this.puff(body.center.x, art.sy(body.center.y), 10);
    if (state.events.includes('flip') && state.tricks) this.flipCheer(state.tricks.chain, body.center.x, art.sy(body.center.y + 150));
    // Each treat shows the points it is worth.
    if (state.events.includes('powerUp')) {
      const kind = state.effects.at(-1)?.kind;
      if (kind) this.cheer(POWER_UP_NAMES[kind], 36, body.center.x, art.sy(body.center.y + 120));
      this.options.sounds?.chime();
    }
    if (state.powerUps.length > 0) {
      this.powerUpLayer ??= this.add.graphics().setDepth(9);
      drawPowerUpEffects(this.powerUpLayer, state.effects, body.center.x, art.sy(body.center.y), this.elapsed, !state.dog.tripleJumped);
    }
    const said = this.reaction.say;
    if (state.events.includes('cookie')) {
      if (said === 'Yum!') this.cheer(`Yum! +${POINTS_PER_COOKIE}`, 32, body.center.x, art.sy(body.center.y + 80));
      else this.cheer(`+${POINTS_PER_COOKIE}`, 26, body.center.x, art.sy(body.center.y + 80));
    }
    if (state.events.includes('heart')) this.cheer('+1 ♥', 44, body.center.x, art.sy(body.center.y + 120));
    if (state.events.includes('prize')) {
      const prize = state.cookies.find((c) => c.taken && c.value > 1 && Math.abs(c.x - body.center.x) < 200);
      this.cheer(`Prize! +${(prize?.value ?? 1) * POINTS_PER_COOKIE}`, 44, body.center.x, art.sy(body.center.y + 120));
    }
    if (said === 'Top dog!') {
      this.cheer(said, 38, body.center.x, art.sy(body.center.y + 130));
      this.options.sounds?.chime();
    }
    this.updateCheers(dt, body.center.x);
    this.updateDizzy(body.center.x, art.sy(body.center.y + 48));
    this.mood.followDog(body.center.x - camera.scrollX, art.sy(body.center.y) - camera.scrollY);

    const flagsReached = state.checkpointsReached.filter(Boolean).length + (state.phase === 'finished' ? 1 : 0);
    this.hud.update(state.hearts, state.gingerbread, flagsReached, state.events.includes('heartLost'));
  }

  /** Show the jump picture while the dog is in the air, with paw items turned to match. */
  private showJump(dt: number): void {
    const dog = this.state.dog;
    this.airTime = dog.body.grounded ? 0 : this.airTime + dt;
    const jumping = this.airTime > JUMP_PICTURE_DELAY && !dog.crawling;
    if (jumping === this.jumping) return;
    this.jumping = jumping;
    this.picture.setTexture(dogTexture(this.look(), jumping)).setDisplaySize(DOG_PICTURE_SIZE, DOG_PICTURE_SIZE);
    const pose = legPose(jumping);
    for (const leg of this.legs) leg.container.setRotation(pose[leg.key]);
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
    this.dogPicture.y = -2 - lift * STEP_BOUNCE * this.reaction.bounce;
    this.showJump(dt);
    const grow = this.reaction.scale;
    this.dogPicture.setScale((1 + squash) * grow, (1 - squash) * grow);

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

  /** When each reindeer's bells last jingled, in seconds into the run. */
  private reindeerJingles = new Map<number, number>();

  /** Sleigh bells on a galloping reindeer, `screenX` across the view: louder as it nears the dog. */
  private jingleReindeer(i: number, screenX: number): void {
    const sounds = this.options.sounds;
    if (!sounds || screenX > WORLD_WIDTH || screenX < -100) return;
    const last = this.reindeerJingles.get(i) ?? -Infinity;
    if (this.elapsed - last < 0.26) return;
    this.reindeerJingles.set(i, this.elapsed);
    const near = 1 - Math.min(Math.abs(screenX - 320) / WORLD_WIDTH, 1);
    sounds.jingle(0.05 + 0.2 * near);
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
      if (x < left - 200 || x > left + WORLD_WIDTH + 80) return;
      // Drawn bigger than the box that costs a heart, from the middle of its feet,
      // like the snowman: it shows well and a near miss stays a miss.
      const feetX = x + REINDEER_WIDTH / 2;
      const feetY = art.sy(GROUND_TOP);
      g.save();
      g.translateCanvas(feetX, feetY);
      g.scaleCanvas(REINDEER_LOOK_SCALE, REINDEER_LOOK_SCALE);
      g.translateCanvas(-feetX, -feetY);
      art.drawRunningReindeer(g, x, (r.speed * time + this.elapsed * 200) * 0.06, this.christmasEve !== null);
      g.restore();
      this.jingleReindeer(i, x - left);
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

  /** Kick up `count` little clouds of snow at a point on the ground. */
  /** "+100", "+200 ×2"… rising from the dog after a flip; the third in a chain makes it dizzy. */
  private flipCheer(chain: number, x: number, y: number): void {
    this.cheer(chain > 1 ? `+${FLIP_POINTS * chain}  ×${chain}` : `+${FLIP_POINTS}`, chain > 1 ? 40 : 34, x, y);
    this.options.sounds?.chime();
    if (chain >= DIZZY_CHAIN) this.dizzyTime = DIZZY_SECONDS;
  }

  /**
   * Points rising from the dog and fading. High up there is no room above
   * the dog on a phone, so then they show beside it, below the hearts.
   */
  private cheer(text: string, size: number, x: number, y: number): void {
    const top = this.cameras.main.scrollY + CHEER_TOP;
    const dx = y < top ? CHEER_BESIDE : 0;
    const cheer = this.add
      .text(x + dx, Math.max(y, top), text, { fontFamily: 'FiraSans-Bold, sans-serif', fontSize: `${size}px`, color: '#facc38', stroke: '#1e3a5f', strokeThickness: size > 30 ? 6 : 5 })
      .setOrigin(0.5)
      .setDepth(30);
    this.cheers.push({ text: cheer, age: 0, dx });
  }

  /** The texts keep up with the dog as they rise, so they stay above it. */
  private updateCheers(dt: number, dogX: number): void {
    for (const cheer of this.cheers) {
      cheer.age += dt;
      cheer.text.x = dogX + cheer.dx;
      // They rise, but never out of sight above the view.
      cheer.text.y = Math.max(cheer.text.y - 70 * dt, this.cameras.main.scrollY + CHEER_TOP - 30);
      cheer.text.setAlpha(Math.max(0, 1 - cheer.age / CHEER_SECONDS));
    }
    for (const cheer of this.cheers.filter((c) => c.age >= CHEER_SECONDS)) cheer.text.destroy();
    this.cheers = this.cheers.filter((c) => c.age < CHEER_SECONDS);
  }

  /** Little stars circling the dog's head, and "Dizzy!" above them, for a moment after a chain of flips. */
  private updateDizzy(x: number, y: number): void {
    this.dizzyStars ??= this.add.graphics().setDepth(31);
    this.dizzyLabel ??= this.add
      .text(0, 0, 'Dizzy!', { fontFamily: 'FiraSans-Bold, sans-serif', fontSize: '30px', color: '#facc38', stroke: '#1e3a5f', strokeThickness: 5 })
      .setOrigin(0.5, 1)
      .setDepth(31);
    const g = this.dizzyStars;
    g.clear();
    this.dizzyLabel.setVisible(this.dizzyTime > 0);
    if (this.dizzyTime <= 0) return;
    this.dizzyTime -= this.game.loop.delta / 1000;
    g.setAlpha(Math.min(1, this.dizzyTime / 0.4));
    this.dizzyLabel.setPosition(x + 18, y - 18).setAlpha(Math.min(1, this.dizzyTime / 0.4));
    for (let i = 0; i < 3; i++) {
      const angle = this.elapsed * 6 + (i * Math.PI * 2) / 3;
      const sx = x + 18 + Math.cos(angle) * 34;
      const sy = y + Math.sin(angle) * 10;
      g.fillStyle(0xfacc38, 1);
      g.fillPoints(starPoints(sx, sy, 9, 4) as Phaser.Math.Vector2[], true);
    }
  }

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

/** The highest a points text starts in the view, below the hearts. */
const CHEER_TOP = 120;
/** How far ahead of the dog a points text shows when there is no room above it. */
const CHEER_BESIDE = 150;
/** Seconds a trick-point text takes to rise and fade. */
const CHEER_SECONDS = 1.1;
/** Seconds the dizzy stars circle the dog's head. */
const DIZZY_SECONDS = 1.6;

/** Half the width and height of the dog in its jump picture, in world units. */
const DOG_ART_HALF = { x: 48, y: 32 };

/** How much further down the turned dog reaches than the level one, at `angle` into a flip. */
function flipLift(angle: number): number {
  const reach = DOG_ART_HALF.x * Math.abs(Math.sin(angle)) + DOG_ART_HALF.y * Math.abs(Math.cos(angle));
  return reach - DOG_ART_HALF.y;
}

/**
 * A flip eases in and out, turning evenly through the middle. A flip that
 * started fast tipped the nose straight down on the way down from a jump and
 * looked like a dive, though the dog flies exactly the same path either way.
 */
function easeFlip(t: number): number {
  const p = Math.min(Math.max(t, 0), 1);
  return p * p * (3 - 2 * p);
}

/** The points of a five-pointed star around (x, y). */
function starPoints(x: number, y: number, outer: number, inner: number): Phaser.Types.Math.Vector2Like[] {
  const points: Phaser.Types.Math.Vector2Like[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
  }
  return points;
}
