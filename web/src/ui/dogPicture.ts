// A dog in its outfit as an SVG picture, for the menus. The game draws the
// same shapes with Phaser, so the dog looks the same in both.

import type { CoatColour } from '../../shared/camp.ts';
import { COAT_TINTS } from '../game/dogs.ts';
import { eyeShapes } from '../../shared/eyes.ts';
import type { DogId } from '../../shared/profiles.ts';
import { type Outfit, type OutfitPart, type Placements, type Shape, itemById, outfitParts, placementScale, shapesBox } from '../../shared/wardrobe.ts';

const SVG = 'http://www.w3.org/2000/svg';
const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function shapeElement(shape: Shape): SVGElement {
  const fill = (c: number, a = 1) => ({ fill: hex(c), 'fill-opacity': a });
  switch (shape.t) {
    case 'rect':
      return svg('rect', { x: shape.x, y: shape.y, width: shape.w, height: shape.h, rx: shape.r ?? 0, ...fill(shape.c, shape.a) });
    case 'circle':
      return svg('circle', { cx: shape.x, cy: shape.y, r: shape.r, ...fill(shape.c, shape.a) });
    case 'ellipse':
      return svg('ellipse', { cx: shape.x, cy: shape.y, rx: shape.w / 2, ry: shape.h / 2, ...fill(shape.c, shape.a) });
    case 'poly':
      return svg('polygon', { points: shape.p.join(' '), ...fill(shape.c, shape.a) });
    case 'line':
      return svg('polyline', {
        points: shape.p.join(' '),
        fill: 'none',
        stroke: hex(shape.c),
        'stroke-width': shape.w,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
  }
}

/**
 * A light coat: the black silhouette filled with the coat's colour and given
 * a thin dark outline, as in the game.
 */
function ensureCoatFilter(coat: keyof typeof COAT_TINTS): string {
  const id = `${coat}-dog`;
  if (document.getElementById(id)) return id;
  const { body, edge } = COAT_TINTS[coat];
  const holder = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' });
  const filter = svg('filter', { id, x: '-5%', y: '-5%', width: '110%', height: '110%' });
  filter.append(
    svg('feMorphology', { in: 'SourceAlpha', operator: 'dilate', radius: 1, result: 'grown' }),
    svg('feFlood', { 'flood-color': edge, result: 'edgeColour' }),
    svg('feComposite', { in: 'edgeColour', in2: 'grown', operator: 'in', result: 'outline' }),
    svg('feFlood', { 'flood-color': body, result: 'bodyColour' }),
    svg('feComposite', { in: 'bodyColour', in2: 'SourceAlpha', operator: 'in', result: 'body' }),
  );
  const merge = svg('feMerge', {});
  merge.append(svg('feMergeNode', { in: 'outline' }), svg('feMergeNode', { in: 'body' }));
  filter.append(merge);
  const defs = svg('defs', {});
  defs.append(filter);
  holder.append(defs);
  document.body.append(holder);
  return id;
}

/**
 * The menus' view of the dog: the dog itself, widened to the left when an
 * item reaches past it, such as a sleigh pulled behind.
 */
function fitViewBox(parts: readonly OutfitPart[]): string {
  let left = -52;
  for (const part of parts) {
    for (const shape of part.shapes) {
      const xs = shape.t === 'poly' || shape.t === 'line' ? shape.p.filter((_, i) => i % 2 === 0) : [shape.x];
      for (const x of xs) left = Math.min(left, x + part.placement.dx - 6);
    }
  }
  return `${left} -62 ${52 - left} 104`;
}

/**
 * The dog's eye, open, and shut for a moment every few seconds. Each picture
 * keeps its own beat, so dogs side by side do not blink together.
 */
function eyes(): SVGGElement {
  const period = (3.2 + Math.random() * 2.5).toFixed(2);
  const delay = `-${(Math.random() * 5).toFixed(2)}s`;
  const blink = (shapes: SVGElement[], values: string) => {
    const group = svg('g', {});
    group.append(...shapes);
    const animate = svg('animate', {
      attributeName: 'opacity',
      values,
      keyTimes: '0;0.96;1',
      dur: `${period}s`,
      begin: delay,
      repeatCount: 'indefinite',
      calcMode: 'discrete',
    });
    group.append(animate);
    return group;
  };
  const group = svg('g', { class: 'dog-eye' });
  group.append(blink(eyeShapes(true).map(shapeElement), '1;0;1'), blink(eyeShapes(false).map(shapeElement), '0;1;0'));
  return group;
}

/** One item as an SVG group, moved, turned and scaled into its place on the dog. */
export function partElement(part: OutfitPart): SVGGElement {
  const { centre, placement: p } = part;
  const scale = placementScale(p);
  const group = svg('g', {
    transform: `translate(${centre.x + p.dx} ${centre.y + p.dy}) rotate(${p.rotation}) scale(${scale.x} ${scale.y}) translate(${-centre.x} ${-centre.y})`,
    'data-item': part.itemId,
    'data-part': part.key,
  });
  group.append(...part.shapes.map(shapeElement));
  return group;
}

/**
 * An item on its own, as a dog would wear it, filling a square picture. Paw
 * items show one pair, the front one.
 */
export function itemPicture(itemId: string, dog: DogId, className: string): SVGSVGElement {
  const look = itemById(itemId)!.look(dog);
  const shapes = look.pieces?.find((p) => p.key === 'front')?.shapes ?? look.shapes;
  const box = shapesBox(shapes);
  const size = Math.max(box.w, box.h) * 1.2 + 4;
  const viewBox = `${box.x + box.w / 2 - size / 2} ${box.y + box.h / 2 - size / 2} ${size} ${size}`;
  const root = svg('svg', { viewBox, class: className, 'aria-hidden': 'true' });
  root.append(...shapes.map(shapeElement));
  return root;
}

/** The dog picture with its outfit drawn on top. The studio passes its unsaved placements. */
export function dogPicture(
  dog: DogId,
  outfit: Outfit,
  className = 'dog-picture',
  placements?: Placements,
  viewBox?: string,
  coat: CoatColour = dog === 'alma' ? 'white' : 'black',
): SVGSVGElement {
  const parts = outfitParts(outfit, dog, placements);
  const root = svg('svg', { viewBox: viewBox ?? fitViewBox(parts), class: className, 'aria-hidden': 'true' });
  const image = svg('image', { href: '/standing-right.png', x: -75, y: -75, width: 150, height: 150 });
  if (coat !== 'black') {
    // An SVG filter, not a CSS one: mobile Chrome ignores CSS filters inside SVG.
    image.setAttribute('filter', `url(#${ensureCoatFilter(coat)})`);
  }
  root.append(image, eyes(), ...parts.map(partElement));
  return root;
}
