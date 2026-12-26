// How power-ups look: their icons on the course and what shows around the dog
// while one is running.

import type Phaser from 'phaser';
import { EFFECTS, type Effect, type EffectKind } from '../../shared/effects.ts';
import { COOKIE_RADIUS } from '../../shared/constants.ts';

/** What shows when one is picked up. Only the new game, which is in English, has power-ups. */
export const POWER_UP_NAMES: Record<EffectKind, string> = { turbo: 'Turbo!', magnet: 'Magnet!', shield: 'Shield!', tripleJump: 'Triple jump!' };

/** Radius of a power-up icon, in world units. */
export const POWER_UP_ICON_RADIUS = 30;

const COLOURS: Record<EffectKind, number> = { turbo: 0xf59e0b, magnet: 0xe5484d, shield: 0x3b82f6, tripleJump: 0x22a55b };

/** Texture key for a power-up's icon. */
export const powerUpTexture = (kind: EffectKind) => `power-${kind}`;

/** Make the icon textures: a bright disc with a white rim and a symbol. */
export function makePowerUpTextures(scene: Phaser.Scene): void {
  const r = POWER_UP_ICON_RADIUS;
  const size = r * 2 + 8;
  const c = size / 2;
  for (const kind of Object.keys(COLOURS) as EffectKind[]) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(c, c, r + 4);
    g.fillStyle(COLOURS[kind], 1);
    g.fillCircle(c, c, r);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeCircle(c, c, r);
    g.fillStyle(0xffffff, 1);
    if (kind === 'turbo') {
      // A lightning bolt.
      g.fillPoints(
        [
          { x: c + 4, y: c - 20 },
          { x: c - 11, y: c + 3 },
          { x: c - 1, y: c + 3 },
          { x: c - 5, y: c + 20 },
          { x: c + 11, y: c - 4 },
          { x: c + 1, y: c - 4 },
        ] as Phaser.Math.Vector2[],
        true,
      );
    } else if (kind === 'magnet') {
      // A horseshoe magnet, its tips down.
      g.lineStyle(8, 0xffffff, 1);
      g.beginPath();
      g.arc(c, c - 2, 11, Math.PI, 0, false);
      g.strokePath();
      g.fillRect(c - 15, c - 3, 8, 12);
      g.fillRect(c + 7, c - 3, 8, 12);
      g.fillStyle(0x9aa4b2, 1);
      g.fillRect(c - 15, c + 9, 8, 6);
      g.fillRect(c + 7, c + 9, 8, 6);
    } else if (kind === 'tripleJump') {
      // Three chevrons stacked upwards.
      g.lineStyle(5, 0xffffff, 1);
      for (let i = 0; i < 3; i++) {
        const y = c + 13 - i * 11;
        g.beginPath();
        g.moveTo(c - 11, y + 5);
        g.lineTo(c, y - 4);
        g.lineTo(c + 11, y + 5);
        g.strokePath();
      }
    } else {
      // A shield.
      g.fillPoints(
        [
          { x: c - 13, y: c - 15 },
          { x: c + 13, y: c - 15 },
          { x: c + 13, y: c - 1 },
          { x: c, y: c + 17 },
          { x: c - 13, y: c - 1 },
        ] as Phaser.Math.Vector2[],
        true,
      );
    }
    g.generateTexture(powerUpTexture(kind), size, size);
    g.destroy();
  }
}

/**
 * Draw what the running power-ups look like around the dog at (x, y), in
 * screen coordinates: speed lines behind it in a turbo, a faint ring as far
 * as a magnet reaches, a bubble round it with a shield, and with a triple
 * jump green chevrons under its paws, bright while the third jump is still
 * there to use. Each blinks in its last second.
 */
export function drawPowerUpEffects(
  g: Phaser.GameObjects.Graphics,
  effects: readonly Effect[],
  x: number,
  y: number,
  time: number,
  tripleReady = false,
): void {
  g.clear();
  for (const e of effects) {
    const ending = e.timeLeft < 1 && Math.floor(time * 8) % 2 === 0;
    const alpha = ending ? 0.35 : 1;
    if (e.kind === 'turbo') {
      // Turbo orange, which shows against both the snow and the night sky.
      g.lineStyle(5, COLOURS.turbo, 0.85 * alpha);
      for (let i = 0; i < 4; i++) {
        const ly = y - 30 + i * 18;
        const len = 50 + ((time * 400 + i * 37) % 60);
        g.lineBetween(x - 60 - len, ly, x - 55, ly);
      }
    } else if (e.kind === 'magnet') {
      const reach = COOKIE_RADIUS + (EFFECTS.magnet.reach ?? 0);
      g.lineStyle(3, COLOURS.magnet, (0.35 + 0.15 * Math.sin(time * 6)) * alpha);
      g.strokeCircle(x, y, reach);
    } else if (e.kind === 'tripleJump') {
      const bright = (tripleReady ? 0.95 : 0.3) * alpha;
      g.lineStyle(4, COLOURS.tripleJump, bright);
      for (let i = 0; i < 3; i++) {
        const cy = y + 46 + i * 9 + Math.sin(time * 8 + i) * 1.5;
        g.beginPath();
        g.moveTo(x - 14, cy + 5);
        g.lineTo(x, cy - 3);
        g.lineTo(x + 14, cy + 5);
        g.strokePath();
      }
    } else {
      g.fillStyle(COLOURS.shield, 0.16 * alpha);
      g.fillCircle(x, y, 72);
      g.lineStyle(3, 0x9cc6ff, 0.8 * alpha);
      g.strokeCircle(x, y, 72);
    }
  }
}
