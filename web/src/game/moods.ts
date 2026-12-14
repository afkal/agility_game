// Effects that set a door's mood beyond its sky colour: the blizzard's fog,
// the dark of the longest night with the dog's headlamp, and northern lights.

import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../../shared/constants.ts';
import type { Mood } from '../../shared/levels/registry.ts';
import * as art from './art.ts';

/** How far ahead of the dog the headlamp reaches on the longest night. */
const HEADLAMP_REACH = 600;
/** The darkness picture is this many times the view, so it covers the view wherever the dog is. */
const DARKNESS_SCALE = 2;

export class MoodEffects {
  private darkness: Phaser.GameObjects.Image | null = null;
  private aurora: Phaser.GameObjects.Graphics | null = null;

  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, mood: Mood | undefined) {
    this.scene = scene;
    if (mood === 'blizzard') this.createFog();
    if (mood === 'solstice') this.createDarkness();
    if (mood === 'aurora') this.aurora = scene.add.graphics().setScrollFactor(0).setDepth(-150);
  }

  /** Animate what moves by itself, `elapsed` seconds into the run. */
  update(elapsed: number): void {
    if (this.aurora) this.drawAurora(this.aurora, elapsed);
  }

  /** Keep what centres on the dog on it, the dog being at (x, y) in the view. */
  followDog(x: number, y: number): void {
    this.darkness?.setPosition(x, y);
  }

  /** Ribbons of northern lights slowly waving across the sky. */
  private drawAurora(g: Phaser.GameObjects.Graphics, t: number): void {
    g.clear();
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

  /** Fog over the blizzard: thin near the dog, thick further ahead. */
  private createFog(): void {
    const key = 'fog';
    if (!this.scene.textures.exists(key)) {
      const texture = this.scene.textures.createCanvas(key, WORLD_WIDTH, 8)!;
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
    this.scene.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(WORLD_WIDTH, WORLD_HEIGHT).setScrollFactor(0).setDepth(25);
  }

  /** The dark of the longest night, with the dog's headlamp shining ahead. */
  private createDarkness(): void {
    const key = 'darkness';
    const w = WORLD_WIDTH * DARKNESS_SCALE;
    const h = WORLD_HEIGHT * DARKNESS_SCALE;
    if (!this.scene.textures.exists(key)) {
      const texture = this.scene.textures.createCanvas(key, w, h)!;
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
    this.darkness = this.scene.add.image(0, 0, key).setScrollFactor(0).setDepth(25);
  }
}
