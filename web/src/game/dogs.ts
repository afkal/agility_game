// The three dogs share one schnauzer silhouette. Elmo and Laku are black and
// told apart by their outfits' colours; Alma is white.

import type Phaser from 'phaser';
import { DEFAULT_DOG, type DogId, isDogId } from '../../shared/profiles.ts';
import type { Shape } from '../../shared/wardrobe.ts';

export interface DogLook {
  name: string;
  texture: 'dog-black' | 'dog-white';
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
 * A pair of legs cut out of the silhouette so it can swing: everything in
 * `cut` leaves the body and turns around `pivot`. `overlap` is a strip of the
 * body above the cut that goes along with the leg, drawn behind the body, so
 * no gap opens at the joint when the leg swings.
 */
export interface DogLeg {
  key: 'front' | 'hind';
  pivot: { x: number; y: number };
  cut: Rect;
  overlap: Rect;
}

export const DOG_LEGS: readonly DogLeg[] = [
  { key: 'hind', pivot: { x: -21, y: 8 }, cut: { x0: -50, y0: 14, x1: -7, y1: 42 }, overlap: { x0: -30, y0: 3, x1: -12, y1: 14 } },
  { key: 'front', pivot: { x: 16, y: 7 }, cut: { x0: 5, y0: 14, x1: 28, y1: 42 }, overlap: { x0: 10, y0: 3, x1: 22, y1: 14 } },
];

/** Picture units across the silhouette image. */
const PICTURE_UNITS = 150;

/** The texture of a dog picture's body or one of its legs, as its fill or its outline. */
export function dogPartTexture(texture: DogLook['texture'], part: 'body' | DogLeg['key'], layer: 'fill' | 'outline' = 'fill'): string {
  return `${texture}-${part}-${layer}`;
}

/** Whether the dog has an outline drawn around it: the white dog does, so it shows against the snow. */
export function hasOutline(texture: DogLook['texture']): boolean {
  return texture === 'dog-white';
}

/**
 * The dog's fill and, for the white dog, its outline, as separate pictures
 * made from the loaded black silhouette. Keeping them apart lets every
 * outline be drawn behind every fill, so where a leg meets the body the
 * outline of one never cuts across the other.
 */
function dogLayers(scene: Phaser.Scene, texture: DogLook['texture']): { fill: CanvasImageSource; outline?: HTMLCanvasElement; size: number } {
  const source = scene.textures.get('dog-black').getSourceImage() as HTMLImageElement;
  if (!hasOutline(texture)) return { fill: source, size: source.width };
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
  const line = tinted('#4a5a72');
  const outline = document.createElement('canvas');
  outline.width = source.width;
  outline.height = source.height;
  const ctx = outline.getContext('2d')!;
  const width = Math.max(2, Math.round(source.width / 120));
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    ctx.drawImage(line, Math.cos(angle) * width, Math.sin(angle) * width);
  }
  return { fill: tinted('#f4f6fa'), outline, size: source.width };
}

/** Cut a dog picture into a body and swinging legs, once per texture. */
export function addDogPartTextures(scene: Phaser.Scene, texture: DogLook['texture']): void {
  if (scene.textures.exists(dogPartTexture(texture, 'body'))) return;
  const layers = dogLayers(scene, texture);
  const k = layers.size / PICTURE_UNITS;
  const px = (r: Rect): [number, number, number, number] => [
    (r.x0 + PICTURE_UNITS / 2) * k,
    (r.y0 + PICTURE_UNITS / 2) * k,
    (r.x1 - r.x0) * k,
    (r.y1 - r.y0) * k,
  ];
  const cut = (layer: 'fill' | 'outline', image: CanvasImageSource) => {
    const canvas = () => {
      const c = document.createElement('canvas');
      c.width = layers.size;
      c.height = layers.size;
      return c;
    };
    const body = canvas();
    const bodyCtx = body.getContext('2d')!;
    bodyCtx.drawImage(image, 0, 0);
    for (const leg of DOG_LEGS) bodyCtx.clearRect(...px(leg.cut));
    scene.textures.addCanvas(dogPartTexture(texture, 'body', layer), body);

    for (const leg of DOG_LEGS) {
      const c = canvas();
      const ctx = c.getContext('2d')!;
      ctx.beginPath();
      ctx.rect(...px(leg.cut));
      ctx.rect(...px(leg.overlap));
      ctx.clip();
      ctx.drawImage(image, 0, 0);
      scene.textures.addCanvas(dogPartTexture(texture, leg.key, layer), c);
    }
  };
  cut('fill', layers.fill);
  if (layers.outline) cut('outline', layers.outline);
}

/** Leg angles in radians, clockwise on screen: front legs reach forward below zero, hind legs back above it. */
export interface LegPose {
  front: number;
  hind: number;
}

/** In the air the dog stretches out, front paws forward and hind paws back. */
const AIR_POSE: LegPose = { front: -0.85, hind: 0.6 };
const STANDING: LegPose = { front: 0, hind: 0 };

/** Where the legs should be: stretched out in a jump, straight otherwise. */
export function legPose(airborne: boolean): LegPose {
  return airborne ? AIR_POSE : STANDING;
}
