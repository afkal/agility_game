// The three dogs share one schnauzer silhouette. Elmo and Laku are black and
// told apart by their outfits' colours; Alma is white.

import type Phaser from 'phaser';
import { DEFAULT_DOG, type DogId, isDogId } from '../../shared/profiles.ts';
import type { Shape } from '../../shared/wardrobe.ts';
import type { CoatColour } from '../../shared/camp.ts';

export type DogTexture = `dog-${CoatColour}`;

export interface DogLook {
  name: string;
  texture: DogTexture;
}

const LOOKS: Record<DogId, DogLook> = {
  elmo: { name: 'Elmo', texture: 'dog-black' },
  laku: { name: 'Laku', texture: 'dog-black' },
  alma: { name: 'Alma', texture: 'dog-white' },
};

/** Draw outfit shapes, given in the dog picture's own coordinates. */
export function drawOutfit(g: Phaser.GameObjects.Graphics, shapes: readonly Shape[]): void {
  for (const s of shapes) {
    if (s.t === 'line') {
      g.lineStyle(s.w, s.c, 1);
      g.beginPath();
      g.moveTo(s.p[0]!, s.p[1]!);
      for (let i = 2; i < s.p.length; i += 2) g.lineTo(s.p[i]!, s.p[i + 1]!);
      g.strokePath();
      continue;
    }
    g.fillStyle(s.c, s.a ?? 1);
    if (s.t === 'rect') {
      if (s.r) g.fillRoundedRect(s.x, s.y, s.w, s.h, s.r);
      else g.fillRect(s.x, s.y, s.w, s.h);
    } else if (s.t === 'circle') {
      g.fillCircle(s.x, s.y, s.r);
    } else if (s.t === 'ellipse') {
      g.fillEllipse(s.x, s.y, s.w, s.h);
    } else {
      const points = [];
      for (let i = 0; i < s.p.length; i += 2) points.push({ x: s.p[i]!, y: s.p[i + 1]! });
      g.fillPoints(points as Phaser.Math.Vector2[], true);
    }
  }
}

/** How a dog looks; an unknown id falls back to Elmo. */
export function dogLook(id: unknown): DogLook {
  return LOOKS[isDogId(id) ? id : DEFAULT_DOG];
}

/** A rectangle in the dog picture's own units: 150 across, centred on (0, 0), y down. */
interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * A pair of legs as tools/jump-sprite.ts turns them for the jump picture:
 * everything in `cut` leaves the body and turns around `pivot`, together with
 * `overlap`, a strip of the body above the cut, so no gap opens at the joint.
 * Paw items turn around the same joints.
 */
export interface DogLeg {
  key: 'front' | 'hind';
  pivot: { x: number; y: number };
  /** Radius of the round joint drawn at the pivot in the jump picture. */
  joint: number;
  cut: Rect;
  overlap: Rect;
}

export const DOG_LEGS: readonly DogLeg[] = [
  { key: 'hind', pivot: { x: -21, y: 8 }, joint: 11.5, cut: { x0: -50, y0: 14, x1: -7, y1: 42 }, overlap: { x0: -30, y0: 3, x1: -12, y1: 14 } },
  { key: 'front', pivot: { x: 16, y: 7 }, joint: 10, cut: { x0: 5, y0: 14, x1: 28, y1: 42 }, overlap: { x0: 10, y0: 3, x1: 22, y1: 14 } },
];

/** Picture units across the silhouette image. */
export const PICTURE_UNITS = 150;

/** Leg angles in radians, clockwise on screen: front legs reach forward below zero, hind legs back above it. */
export interface LegPose {
  front: number;
  hind: number;
}

/** The pose of public/jumping-right.png, made by tools/jump-sprite.ts: front paws forward, hind paws back. */
export const JUMP_POSE: LegPose = { front: -0.85, hind: 0.6 };
const STANDING: LegPose = { front: 0, hind: 0 };

/** Where the legs are, and so the paw items worn on them: stretched out in a jump, straight otherwise. */
export function legPose(jumping: boolean): LegPose {
  return jumping ? JUMP_POSE : STANDING;
}

/** The texture of a dog standing or in a jump. */
export function dogTexture(look: DogLook, jumping: boolean): string {
  return jumping ? `${look.texture}-jump` : look.texture;
}

/** The light coats: a fill and an outline that shows against the snow. Black needs neither. */
export const COAT_TINTS: Record<Exclude<CoatColour, 'black'>, { body: string; edge: string }> = {
  white: { body: '#f4f6fa', edge: '#4a5a72' },
  grey: { body: '#9ba4b1', edge: '#3a4352' },
};

/** Add white and grey copies of the loaded black silhouettes, standing and in a jump. */
export function addCoatTextures(scene: Phaser.Scene): void {
  for (const [coat, tint] of Object.entries(COAT_TINTS)) {
    for (const pose of ['', '-jump']) {
      const key = `dog-${coat}${pose}`;
      const black = scene.textures.get(`dog-black${pose}`).getSourceImage() as HTMLImageElement;
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, tintedDog(black, tint.body, tint.edge));
    }
  }
}

/** A light dog with a dark outline, made from a black silhouette. */
function tintedDog(source: HTMLImageElement, body: string, edge: string): HTMLCanvasElement {
  const tinted = (color: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(source, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas;
  };
  const outline = tinted(edge);
  const fill = tinted(body);
  const result = document.createElement('canvas');
  result.width = source.width;
  result.height = source.height;
  const ctx = result.getContext('2d')!;
  const width = Math.max(2, Math.round(source.width / 120));
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    ctx.drawImage(outline, Math.cos(angle) * width, Math.sin(angle) * width);
  }
  ctx.drawImage(fill, 0, 0);
  return result;
}
