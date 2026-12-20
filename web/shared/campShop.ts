// The bone shop's outfit catalogue for the new game (draft): wintry items a
// camp dog can buy with the bones it has collected. Unlike the calendar's
// items, each has one look for every coat colour.
//
// Shapes are in the dog picture's own coordinates, like the calendar's items
// (see wardrobe.ts). `placedAs` borrows a calendar item's placement until the
// outfit studio gives each its own.

import { type Item, type Shape, legAt, legBand, onPaws, pawSeam, star } from './wardrobe.ts';

export type PriceTier = 'starter' | 'regular' | 'fancy' | 'treasure';

export interface ShopItem extends Item {
  price: number;
  tier: PriceTier;
}

const WHITE = 0xf7faff;
const GOLD = 0xfacc38;
const SILVER = 0xc9d2de;
const ICE = 0x9fd8ff;
const SKY = 0x3b8fe0;
const NAVY = 0x223a6b;
const ORANGE = 0xff7a1a;
const RED = 0xd91f29;
const DARK_RED = 0x8c141b;
const FUR = 0xeee3cc;
const BROWN = 0x8a5a2b;
const DARK_BROWN = 0x5a3a1f;
const ROPE = 0xf2c230;
const TEAL = 0x2fc6b0;
const AURORA_GREEN = 0x4ee07a;
const LILAC = 0xb48ce0;
const CHARCOAL = 0x3a3f4a;

/** A six-armed snowflake of lines. */
function snowflake(x: number, y: number, r: number, c: number, w = 1.2): Shape[] {
  return [0, 1, 2].map((i): Shape => {
    const a = (i * Math.PI) / 3;
    return { t: 'line', p: [x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r], w, c };
  });
}

/** A loop of rope, as a closed line around an ellipse. */
function loop(x: number, y: number, rx: number, ry: number, w: number, c: number): Shape {
  const p = Array.from({ length: 17 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  }).flat();
  return { t: 'line', p, w, c };
}

const item = (id: string, slot: Item['slot'], price: number, tier: PriceTier, look: Item['look'], placedAs?: string): ShopItem => ({
  id: `camp-${id}`,
  slot,
  day: 0,
  price,
  tier,
  look,
  ...(placedAs ? { placedAs } : {}),
});

export const SHOP_ITEMS: readonly ShopItem[] = [
  // Starter: about one run's bones.
  item('snowflake-clip', 'head', 100, 'starter', () => ({
    name: 'Snowflake clip',
    shapes: [{ t: 'circle', x: 22, y: -37, r: 5, c: SKY }, ...snowflake(22, -37, 4.2, WHITE)],
  }), 'top-hat'),
  item('winter-bandana', 'neck', 150, 'starter', () => ({
    name: 'Winter bandana',
    shapes: [
      { t: 'rect', x: 12, y: -21, w: 24, h: 5, r: 2.5, c: SKY },
      { t: 'poly', p: [14, -18, 34, -18, 24, -5], c: SKY },
      { t: 'circle', x: 20, y: -14, r: 1.2, c: WHITE },
      { t: 'circle', x: 27, y: -13, r: 1.2, c: WHITE },
      { t: 'circle', x: 24, y: -9, r: 1.2, c: WHITE },
    ],
  }), 'collar'),
  item('rescue-whistle', 'neck', 200, 'starter', () => ({
    name: 'Rescue whistle',
    shapes: [
      { t: 'line', p: [12, -19, 24, -14, 36, -19], w: 1.6, c: ORANGE },
      { t: 'rect', x: 21, y: -14, w: 8, h: 5, r: 2, c: ORANGE },
      { t: 'circle', x: 22, y: -11.5, r: 1.3, c: CHARCOAL },
    ],
  }), 'collar'),

  // Regular: a few runs.
  item('carrot-nose', 'snout', 400, 'regular', () => ({
    name: 'Snowman carrot',
    shapes: [
      { t: 'poly', p: [40, -23, 40, -15, 55, -20], c: ORANGE },
      { t: 'line', p: [44, -21.5, 45, -19], w: 0.9, c: 0xc75a0e },
      { t: 'line', p: [48, -20.5, 48.8, -18.6], w: 0.9, c: 0xc75a0e },
    ],
  }), 'red-nose'),
  item('ski-helmet', 'head', 500, 'regular', () => ({
    name: 'Ski helmet',
    shapes: [
      { t: 'ellipse', x: 27, y: -34, w: 26, h: 20, c: RED },
      { t: 'rect', x: 25.5, y: -44, w: 3, h: 10, c: WHITE },
      { t: 'rect', x: 14, y: -33, w: 26, h: 4.5, r: 2.2, c: CHARCOAL },
    ],
  }), 'bobble-hat'),
  item('climbing-rope', 'back', 600, 'regular', () => ({
    name: 'Climbing rope',
    shapes: [
      loop(-6, -16, 9, 6, 2.2, ROPE),
      loop(-5, -15, 7, 4.5, 2.2, 0xe0a81e),
      { t: 'line', p: [-2, -21, 2, -10], w: 2.5, c: RED },
    ],
  })),
  item('puffer-jacket', 'back', 700, 'regular', () => ({
    name: 'Puffer jacket',
    shapes: [
      { t: 'poly', p: [14, -17, -20, -12, -26, 3, 9, -2], c: RED },
      { t: 'line', p: [12, -12, -21, -7], w: 1.2, c: DARK_RED },
      { t: 'line', p: [10, -7, -23, -2], w: 1.2, c: DARK_RED },
      { t: 'line', p: [12, -16.5, -19, -11.5], w: 2.5, c: CHARCOAL },
    ],
  }), 'aurora-cape'),

  // Fancy: most items, a week of play.
  item('trapper-hat', 'head', 1200, 'fancy', () => ({
    name: 'Trapper hat',
    shapes: [
      { t: 'ellipse', x: 27, y: -35, w: 24, h: 16, c: DARK_BROWN },
      { t: 'poly', p: [14, -31, 22, -31, 21, -18, 15, -20], c: FUR },
      { t: 'rect', x: 13, y: -34, w: 28, h: 7, r: 3.5, c: FUR },
    ],
  }), 'bobble-hat'),
  item('snowshoes', 'paws', 1400, 'fancy', () => ({
    name: 'Snowshoes',
    ...onPaws((leg) => {
      const sole = legAt(leg, leg.bottom - 1);
      const mid = (sole.left + sole.right) / 2;
      return [
        { t: 'ellipse', x: mid, y: leg.bottom + 0.5, w: sole.right - sole.left + 14, h: 4, c: BROWN },
        { t: 'ellipse', x: mid, y: leg.bottom + 0.5, w: sole.right - sole.left + 9, h: 2, c: FUR },
        legBand(leg, leg.bottom - 3, leg.bottom - 1.5, DARK_BROWN, 0.8),
        ...pawSeam(leg, DARK_BROWN),
      ];
    }),
  })),
  item('ski-goggles', 'snout', 1500, 'fancy', () => ({
    name: 'Ski goggles',
    shapes: [
      { t: 'line', p: [18, -29, 29, -26.5], w: 2.5, c: CHARCOAL },
      { t: 'rect', x: 28, y: -29.5, w: 11, h: 8, r: 3.5, c: CHARCOAL },
      { t: 'rect', x: 29, y: -28.5, w: 9, h: 6, r: 2.5, c: ORANGE },
      { t: 'poly', p: [30, -27.5, 33, -27.5, 31, -24], c: 0xffd28a },
    ],
  })),
  item('rescue-vest', 'back', 1600, 'fancy', () => ({
    name: 'Rescue vest',
    shapes: [
      { t: 'poly', p: [14, -17, -20, -12, -24, 2, 10, -1], c: ORANGE },
      { t: 'line', p: [11, -6, -22, -2], w: 2, c: SILVER },
      { t: 'rect', x: -6, y: -14, w: 9, h: 3, c: WHITE },
      { t: 'rect', x: -3, y: -17, w: 3, h: 9, c: WHITE },
    ],
  }), 'aurora-cape'),
  item('rescue-barrel', 'neck', 1800, 'fancy', () => ({
    name: 'Rescue barrel',
    shapes: [
      { t: 'rect', x: 12, y: -20, w: 24, h: 5, r: 2.5, c: RED },
      { t: 'rect', x: 18, y: -15, w: 12, h: 9, r: 3, c: BROWN },
      { t: 'rect', x: 20.5, y: -15, w: 1.6, h: 9, c: DARK_BROWN },
      { t: 'rect', x: 25.9, y: -15, w: 1.6, h: 9, c: DARK_BROWN },
    ],
  }), 'collar'),
  item('snow-boots', 'paws', 2000, 'fancy', () => ({
    name: 'Snow boots',
    ...onPaws((leg) => [
      legBand(leg, leg.top, leg.bottom, SKY, 1),
      legBand(leg, leg.bottom - 2, leg.bottom, NAVY, 1.4),
      ...pawSeam(leg, NAVY),
      legBand(leg, leg.top, leg.top + 3, FUR, 1.6),
    ]),
  })),
  item('snowboard', 'back', 2500, 'fancy', () => ({
    name: 'Snowboard',
    shapes: [
      // Resting on the dog's back, which falls from the neck to the tail.
      { t: 'poly', p: [-27, -10.5, 8, -17, 9.5, -12, -26, -5.4], c: TEAL },
      { t: 'line', p: [-21, -9, -9, -11.2], w: 1.5, c: WHITE },
      star(2.5, -13.8, 2.4, GOLD),
      { t: 'rect', x: -15, y: -12.5, w: 3, h: 4, c: CHARCOAL },
      { t: 'rect', x: -5, y: -14.3, w: 3, h: 4, c: CHARCOAL },
    ],
  })),

  // Treasure: long goals.
  item('summit-medal', 'neck', 4000, 'treasure', () => ({
    name: 'Summit medal',
    shapes: [
      // Hung from the neck onto the chest, so it is drawn upright, not along the collar.
      { t: 'poly', p: [14, -16, 18, -17, 24.5, -2, 22, -1], c: SKY },
      { t: 'poly', p: [27, -13, 30, -11, 25, -1, 22.5, -2], c: RED },
      { t: 'circle', x: 23.5, y: 2.5, r: 6, c: GOLD, a: 0.35 },
      { t: 'circle', x: 23.5, y: 2.5, r: 4.6, c: GOLD },
      star(23.5, 2.5, 2.8, WHITE),
    ],
  })),
  item('aurora-crown', 'head', 5000, 'treasure', () => ({
    name: 'Aurora crown',
    shapes: [
      { t: 'poly', p: [16, -33, 17, -44, 21.5, -38, 27, -48, 32.5, -38, 37, -44, 38, -33], c: GOLD },
      { t: 'circle', x: 27, y: -40, r: 2.4, c: AURORA_GREEN },
      { t: 'circle', x: 21, y: -36, r: 1.8, c: TEAL },
      { t: 'circle', x: 33, y: -36, r: 1.8, c: LILAC },
      ...snowflake(27, -48, 2.4, ICE, 0.9),
    ],
  }), 'top-hat'),
];

export const TIER_NAMES: Record<PriceTier, string> = {
  starter: 'Starter',
  regular: 'Regular',
  fancy: 'Fancy',
  treasure: 'Treasure',
};
