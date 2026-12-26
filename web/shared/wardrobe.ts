// The dogs' wardrobe: what each dog can wear and when it is won.
//
// Every dog starts with a collar. Finishing a door's course with a dog wins
// that door's item for that dog, ready in its wardrobe, so running the same
// course again with another dog is worth it. Elmo and Laku
// get the same items in their own colours; Alma gets her own, girlier ones.
//
// Items are drawn from simple shapes in the dog picture's own coordinates: a
// 150 by 150 square centred on (0, 0), y growing down, the dog facing right.
// The game draws them with Phaser and the menus draw them as SVG, so a dog
// looks the same everywhere.

import { COLLAR_COLOURS, type CollarColour, collarItemId } from './camp.ts';
import type { DogId } from './profiles.ts';
import { PLACEMENTS } from './wardrobe-placement.ts';

/** Slots in drawing order: what is on the back first, the head last. */
export const SLOTS = ['back', 'neck', 'paws', 'snout', 'head'] as const;
export type Slot = (typeof SLOTS)[number];

/** Slots as the wardrobe lists them, from the head down to the paws. */
export const SLOTS_TOP_DOWN: readonly Slot[] = ['head', 'snout', 'neck', 'back', 'paws'];

export const SLOT_NAMES: Record<Slot, string> = {
  head: 'Päähän',
  snout: 'Kuonoon',
  neck: 'Kaulaan',
  back: 'Selkään',
  paws: 'Tassuihin',
};

export type Shape =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; c: number; a?: number }
  | { t: 'circle'; x: number; y: number; r: number; c: number; a?: number }
  | { t: 'ellipse'; x: number; y: number; w: number; h: number; c: number; a?: number }
  | { t: 'poly'; p: number[]; c: number; a?: number }
  | { t: 'line'; p: number[]; w: number; c: number };

/** A part of an item placed on its own, such as the socks on one pair of paws. */
export interface ItemPiece {
  key: string;
  shapes: Shape[];
}

export interface ItemLook {
  name: string;
  shapes: Shape[];
  /** Parts placed one by one, each around its own centre; together they are `shapes`. */
  pieces?: ItemPiece[];
}

export interface Item {
  id: string;
  slot: Slot;
  /** The door whose course wins it, or 0 for what every dog starts with. */
  day: number;
  look: (dog: DogId) => ItemLook;
  /** Another item whose placement on the dog this one shares. */
  placedAs?: string;
}

const RED = 0xd91f29;
const GREEN = 0x1a9a50;
const BLUE = 0x3b6fd8;
const PINK = 0xf06aa8;
const LIGHT_PINK = 0xffb3d4;
const LILAC = 0xb48ce0;
const GOLD = 0xfacc38;
const SILVER = 0xc9d2de;
const WHITE = 0xf7faff;
/** Pink pearls, which show on Alma's white coat. */
const PEARL = 0xf49ac1;
const BROWN = 0x8a5a2b;
const BLACK = 0x22252c;

/** Elmo's and Laku's colour of a shared item. */
const boys = (dog: DogId, elmo: number, laku: number) => (dog === 'laku' ? laku : elmo);

export const star = (x: number, y: number, r: number, c: number): Shape => ({
  t: 'poly',
  c,
  p: Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  }).flat(),
});

const scarf = (c: number): Shape[] => [
  { t: 'rect', x: 12, y: -22, w: 24, h: 9, r: 4, c },
  { t: 'poly', p: [14, -18, 4, -6, 10, -4], c },
];


const NAVY = 0x223a6b;
const TEAL = 0x2fc6b0;
const AURORA_GREEN = 0x4ee07a;
const NEON = 0xd8f23a;
const FLAME = 0xffb347;

/**
 * The outline of the dog's lower legs in the picture, measured from it row by
 * row: [y, left edge, right edge]. Behind, both hind paws show, the far one
 * standing lower and the near one's toes in front of it, so one item covers
 * them both. In front the two forelegs are one.
 */
const HIND_LEG: readonly (readonly [number, number, number])[] = [
  [24, -41.2, -22.5], [24.5, -41.5, -24.8], [25, -41.5, -25.8], [25.5, -41.7, -26.5], [26, -42.2, -26.7],
  [26.5, -42.7, -26.7], [27, -42.4, -26.7], [27.5, -42.2, -27], [28, -42.4, -27], [28.5, -42.9, -27],
  [29, -43.1, -26.5], [29.5, -43.6, -26.2], [30, -43.6, -26.2], [30.5, -43.6, -26], [31, -43.4, -26.2],
  [31.5, -43.4, -26.5], [32, -43.4, -27.2], [32.5, -43.1, -27.7], [33, -42.9, -28.6], [33.5, -42.4, -33.7],
  [34, -42, -33.5], [34.5, -41, -33.5], [35, -40.1, -33.3], [35.5, -40.1, -33.3], [36, -39.6, -33.3],
  [36.5, -39, -33.5], [36.9, -37.8, -33.8],
];
const FRONT_LEG: readonly (readonly [number, number, number])[] = [
  [22, 9.6, 22], [22.5, 9.6, 22.3], [23, 9.4, 22.3], [23.5, 9.6, 22.3], [24, 9.8, 21.6], [24.5, 9.8, 21.6],
  [25, 9.8, 21.8], [25.5, 9.8, 21.8], [26, 9.8, 21.6], [26.5, 9.8, 21.1], [27, 9.8, 21.1], [27.5, 9.8, 20.9],
  [28, 10.1, 21.1], [28.5, 10.5, 21.1], [29, 10.5, 21.6], [29.5, 10.5, 22], [30, 10.5, 22.5], [30.5, 10.5, 22.7],
  [31, 10.8, 23], [31.5, 10.8, 23], [32, 11.7, 23], [32.5, 11.7, 23.2], [33, 12, 23.2], [33.5, 12.2, 23],
  [34, 13.4, 23], [34.5, 13.8, 22], [35, 14.3, 21.8], [35.5, 14.8, 21.6], [36, 15.4, 21],
];

/** A lower leg to dress: its outline, where a sock starts, and where the paw meets the snow. */
export interface Leg {
  key: string;
  rows: readonly (readonly [number, number, number])[];
  top: number;
  bottom: number;
}

const LEGS: readonly Leg[] = [
  { key: 'hind', rows: HIND_LEG, top: 25, bottom: 36.9 },
  { key: 'front', rows: FRONT_LEG, top: 24, bottom: 36 },
];

/** The leg's outline between two heights, a little wider so its black edge stays hidden. */
export function legBand(leg: Leg, from: number, to: number, c: number, grow = 0.6): Shape {
  const inside = leg.rows.filter(([y]) => y >= from - 0.01 && y <= to + 0.01);
  const rows = inside.length > 0 ? inside : [leg.rows.reduce((a, b) => (Math.abs(b[0] - from) < Math.abs(a[0] - from) ? b : a))];
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  const edge = [[from, first[1], first[2]] as const, ...rows, [to, last[1], last[2]] as const];
  const bottom = to >= leg.bottom - 0.01 ? grow : 0;
  const left = edge.flatMap(([y, l], i) => [l - grow, y + (i === edge.length - 1 ? bottom : 0)]);
  const right = [...edge].reverse().flatMap(([y, , r], i) => [r + grow, y + (i === 0 ? bottom : 0)]);
  return { t: 'poly', p: [...left, ...right], c };
}

/** The leg's width at a height. */
export function legAt(leg: Leg, y: number): { left: number; right: number } {
  const row = leg.rows.reduce((a, b) => (Math.abs(b[0] - y) < Math.abs(a[0] - y) ? b : a));
  return { left: row[1], right: row[2] };
}

/**
 * Something worn on the paws, shaped from the dog's own legs so it covers
 * them. The hind and the front legs are placed one by one in the studio.
 */
export function onPaws(draw: (leg: Leg) => Shape[]): { shapes: Shape[]; pieces: ItemPiece[] } {
  const pieces = LEGS.map((leg) => ({ key: leg.key, shapes: draw(leg) }));
  return { shapes: pieces.flatMap((piece) => piece.shapes), pieces };
}

/** A thin seam between the two hind paws, so both still show under one sock. */
export const pawSeam = (leg: Leg, c: number): Shape[] =>
  leg.key === 'hind' ? [{ t: 'line', p: [-32.8, 29.5, -33.3, 31.5, -33.6, 33.4], w: 1, c }] : [];

export const ITEMS: readonly Item[] = [
  {
    id: 'collar',
    slot: 'neck',
    day: 0,
    look: (dog) => ({
      name: 'Kaulapanta',
      shapes: [
        { t: 'rect', x: 12, y: -20, w: 24, h: 5, r: 2.5, c: dog === 'alma' ? PINK : boys(dog, RED, GREEN) },
        { t: 'circle', x: 24, y: -13.5, r: 2.5, c: GOLD },
      ],
    }),
  },
  {
    id: 'scarf',
    slot: 'neck',
    day: 2,
    look: (dog) => ({ name: 'Kaulahuivi', shapes: scarf(dog === 'alma' ? PINK : boys(dog, RED, GREEN)) }),
  },
  {
    id: 'santa-hat',
    slot: 'head',
    day: 1,
    look: (dog) => ({
      name: 'Tonttulakki',
      shapes: [
        { t: 'poly', p: [21, -32, 41, -33, 16, -53], c: RED },
        { t: 'rect', x: 19.5, y: -35.5, w: 23, h: 7, r: 3.5, c: WHITE },
        { t: 'circle', x: 15, y: -53, r: 4.5, c: dog === 'alma' ? LIGHT_PINK : WHITE },
      ],
    }),
  },
  {
    id: 'antlers',
    slot: 'head',
    day: 3,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Rusetti',
            shapes: [
              { t: 'poly', p: [24, -36, 12, -44, 13, -30], c: PINK },
              { t: 'poly', p: [24, -36, 35, -46, 36, -31], c: PINK },
              { t: 'circle', x: 24, y: -36, r: 3.5, c: LIGHT_PINK },
            ],
          }
        : {
            name: 'Poronsarvet',
            shapes: [
              { t: 'line', p: [22, -33, 18, -46, 12, -54], w: 3.5, c: boys(dog, BROWN, GOLD) },
              { t: 'line', p: [18, -46, 24, -54], w: 3, c: boys(dog, BROWN, GOLD) },
              { t: 'line', p: [30, -34, 30, -48, 26, -57], w: 3.5, c: boys(dog, BROWN, GOLD) },
              { t: 'line', p: [30, -48, 36, -55], w: 3, c: boys(dog, BROWN, GOLD) },
            ],
          },
  },
  {
    id: 'bell-collar',
    slot: 'neck',
    day: 4,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Helmikaulakoru',
            shapes: [13, 18, 23, 28, 33].map((x, i) => ({ t: 'circle', x, y: -17 + (i % 2) * 1.5, r: 2.8, c: PEARL }) as Shape),
          }
        : {
            name: 'Kulkuspanta',
            shapes: [
              { t: 'rect', x: 12, y: -21, w: 24, h: 6, r: 3, c: boys(dog, RED, GREEN) },
              { t: 'circle', x: 24, y: -12, r: 4.5, c: boys(dog, GOLD, SILVER) },
              { t: 'rect', x: 22.5, y: -11, w: 3, h: 2, c: BLACK },
            ],
          },
  },
  {
    id: 'cape',
    slot: 'back',
    day: 5,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Keijunsiivet',
            shapes: [
              { t: 'ellipse', x: -2, y: -26, w: 18, h: 30, c: LIGHT_PINK, a: 0.75 },
              { t: 'ellipse', x: -12, y: -22, w: 16, h: 26, c: LILAC, a: 0.75 },
            ],
          }
        : {
            name: 'Viitta',
            shapes: [
              { t: 'poly', p: [14, -17, -20, -12, -27, 3, 8, -4], c: boys(dog, RED, BLUE) },
              { t: 'line', p: [-27, 3, 8, -4], w: 2.5, c: GOLD },
            ],
          },
  },
  {
    id: 'elf-hat',
    slot: 'head',
    day: 6,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Tiara',
            shapes: [
              { t: 'poly', p: [17, -33, 19, -42, 23, -36, 27, -45, 31, -36, 35, -42, 37, -33], c: GOLD },
              { t: 'circle', x: 27, y: -39, r: 2.5, c: PINK },
            ],
          }
        : {
            name: 'Tonttumyssy',
            shapes: [
              { t: 'poly', p: [20, -32, 40, -33, 4, -48], c: boys(dog, GREEN, BLUE) },
              { t: 'poly', p: [24, -36, 32, -36, 18, -41], c: boys(dog, RED, WHITE) },
              { t: 'rect', x: 19, y: -35.5, w: 23, h: 6, r: 3, c: boys(dog, RED, WHITE) },
              { t: 'circle', x: 3, y: -48, r: 4, c: GOLD },
            ],
          },
  },
  {
    id: 'bow-tie',
    slot: 'neck',
    day: 7,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Sydänriipus',
            shapes: [
              { t: 'line', p: [14, -20, 24, -14, 34, -20], w: 1.5, c: GOLD },
              { t: 'circle', x: 22.3, y: -12, r: 2.6, c: PINK },
              { t: 'circle', x: 25.7, y: -12, r: 2.6, c: PINK },
              { t: 'poly', p: [19.8, -11.2, 28.2, -11.2, 24, -6.5], c: PINK },
            ],
          }
        : {
            name: 'Rusetti',
            shapes: [
              { t: 'poly', p: [24, -16, 15, -21, 15, -11], c: boys(dog, RED, GREEN) },
              { t: 'poly', p: [24, -16, 33, -21, 33, -11], c: boys(dog, RED, GREEN) },
              { t: 'circle', x: 24, y: -16, r: 2.5, c: GOLD },
            ],
          },
  },
  {
    id: 'gift-bag',
    slot: 'back',
    day: 8,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Prinsessaviitta',
            shapes: [
              { t: 'poly', p: [14, -17, -20, -12, -28, 4, 8, -4], c: LILAC },
              star(-10, -6, 3.5, WHITE),
              star(2, -9, 3, WHITE),
            ],
          }
        : {
            name: 'Lahjareppu',
            shapes: [
              { t: 'rect', x: -14, y: -26, w: 20, h: 15, r: 2, c: boys(dog, RED, GREEN) },
              { t: 'rect', x: -6, y: -26, w: 4, h: 15, c: GOLD },
              { t: 'circle', x: -6, y: -28, r: 3, c: GOLD },
            ],
          },
  },
  {
    id: 'star-band',
    slot: 'head',
    day: 9,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Lumihiutalepanta',
            shapes: [
              { t: 'line', p: [17, -33, 27, -37, 37, -33], w: 2.5, c: PINK },
              { t: 'line', p: [27, -46, 27, -36], w: 2, c: 0x9edbf2 },
              { t: 'line', p: [22.5, -43.5, 31.5, -38.5], w: 2, c: 0x9edbf2 },
              { t: 'line', p: [22.5, -38.5, 31.5, -43.5], w: 2, c: 0x9edbf2 },
            ],
          }
        : {
            name: 'Tähtipanta',
            shapes: [{ t: 'line', p: [17, -33, 27, -37, 37, -33], w: 2.5, c: boys(dog, RED, BLUE) }, star(27, -43, 7, boys(dog, GOLD, SILVER))],
          },
  },
  {
    id: 'wool-socks',
    slot: 'paws',
    day: 10,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Pörrösukat',
            ...onPaws((leg) => {
              const top = legAt(leg, leg.top);
              return [
                legBand(leg, leg.top, leg.bottom, LIGHT_PINK),
                ...pawSeam(leg, PINK),
                { t: 'circle', x: top.left + 2, y: leg.top, r: 3.2, c: PINK },
                { t: 'circle', x: (top.left + top.right) / 2, y: leg.top - 0.8, r: 3.2, c: PINK },
                { t: 'circle', x: top.right - 2, y: leg.top, r: 3.2, c: PINK },
              ];
            }),
          }
        : {
            name: 'Villasukat',
            ...onPaws((leg) => [
              legBand(leg, leg.top, leg.bottom, boys(dog, RED, GREEN)),
              legBand(leg, leg.top + 2, leg.top + 3.5, WHITE, 0.7),
              legBand(leg, leg.top + 5.5, leg.top + 7, WHITE, 0.7),
              ...pawSeam(leg, boys(dog, 0x8c141b, 0x0f5c2f)),
            ]),
          },
  },
  {
    id: 'bobble-hat',
    slot: 'head',
    day: 11,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Korvalämmittimet',
            shapes: [
              { t: 'line', p: [18, -30, 24, -40, 32, -38], w: 2.5, c: PINK },
              { t: 'circle', x: 19, y: -29, r: 6, c: LIGHT_PINK },
              { t: 'circle', x: 19, y: -29, r: 3, c: WHITE },
            ],
          }
        : {
            name: 'Tupsupipo',
            shapes: [
              { t: 'ellipse', x: 27, y: -35, w: 24, h: 16, c: boys(dog, RED, BLUE) },
              { t: 'rect', x: 14, y: -34, w: 26, h: 6, r: 3, c: WHITE },
              { t: 'circle', x: 27, y: -44, r: 4.5, c: WHITE },
            ],
          },
  },
  {
    id: 'light-string',
    slot: 'neck',
    day: 12,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Kimallusnauha',
            shapes: [
              { t: 'rect', x: 12, y: -20, w: 24, h: 5, r: 2.5, c: PINK },
              star(17, -17.5, 3, WHITE),
              star(25, -17.5, 3, GOLD),
              star(32, -17.5, 3, WHITE),
            ],
          }
        : {
            name: 'Jouluvalot',
            shapes: [
              { t: 'line', p: [12, -19, 18, -15, 24, -18, 30, -14, 36, -17], w: 1.5, c: boys(dog, 0x1d5a2e, 0x2a2a2a) },
              { t: 'circle', x: 15, y: -16, r: 2.5, c: RED },
              { t: 'circle', x: 21, y: -16, r: 2.5, c: GOLD },
              { t: 'circle', x: 27, y: -15, r: 2.5, c: BLUE },
              { t: 'circle', x: 33, y: -15, r: 2.5, c: GREEN },
            ],
          },
  },
  {
    id: 'star-boy-hat',
    slot: 'head',
    day: 13,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Lucian kruunu',
            shapes: [
              { t: 'ellipse', x: 27, y: -33, w: 28, h: 7, c: 0x2e7d32 },
              ...[18, 24, 30, 36].flatMap((x): Shape[] => [
                { t: 'rect', x: x - 1.5, y: -44, w: 3, h: 10, c: WHITE },
                { t: 'ellipse', x, y: -47, w: 3.5, h: 6, c: FLAME },
              ]),
            ],
          }
        : {
            name: 'Tähtipojan hattu',
            shapes: [
              { t: 'poly', p: [16, -33, 38, -33, 27, -66], c: WHITE },
              star(27, -50, 4.5, boys(dog, GOLD, SILVER)),
              { t: 'rect', x: 15, y: -35, w: 24, h: 4, r: 2, c: boys(dog, GOLD, SILVER) },
            ],
          },
  },
  {
    id: 'santa-beard',
    slot: 'snout',
    day: 14,
    look: (dog) => {
      // White for the black dogs; pink with gold sparkles so it shows on Alma.
      const c = dog === 'alma' ? LIGHT_PINK : WHITE;
      return {
        name: dog === 'alma' ? 'Kimallusparta' : 'Joulupukin parta',
        shapes: [
          { t: 'ellipse', x: 36, y: -9, w: 18, h: 20, c },
          { t: 'circle', x: 30, y: -6, r: 6, c },
          { t: 'circle', x: 41, y: -5, r: 6, c },
          { t: 'circle', x: 36, y: 0, r: 5, c },
          { t: 'ellipse', x: 39, y: -16, w: 16, h: 6, c },
          ...(dog === 'alma' ? [star(32, -8, 2.5, GOLD), star(40, -3, 2, GOLD), star(37, -13, 1.8, WHITE)] : []),
        ],
      };
    },
  },
  {
    id: 'bell-harness',
    slot: 'back',
    day: 15,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Tähtiviitta',
            shapes: [
              { t: 'poly', p: [14, -17, -20, -12, -27, 4, 8, -4], c: NAVY },
              star(-14, -6, 3, GOLD),
              star(-2, -9, 2.5, GOLD),
              star(-20, -1, 2, WHITE),
            ],
          }
        : {
            name: 'Kulkusvaljaat',
            shapes: [
              { t: 'line', p: [-14, -12, -16, 6], w: 4, c: boys(dog, RED, BROWN) },
              { t: 'line', p: [6, -15, 6, 4], w: 4, c: boys(dog, RED, BROWN) },
              { t: 'line', p: [-14, -11, 6, -14], w: 3, c: boys(dog, RED, BROWN) },
              { t: 'circle', x: -4, y: -10, r: 3, c: GOLD },
              { t: 'circle', x: 6, y: 6, r: 3, c: GOLD },
              { t: 'circle', x: -16, y: 8, r: 3, c: GOLD },
            ],
          },
  },
  {
    id: 'striped-scarf',
    slot: 'neck',
    day: 16,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Pitsikaulus',
            shapes: [13, 18, 23, 28, 33].map((x) => ({ t: 'circle', x, y: -15, r: 3.6, c: LILAC }) as Shape),
          }
        : {
            name: 'Raitakaulaliina',
            shapes: [
              { t: 'rect', x: 12, y: -22, w: 24, h: 9, r: 4, c: boys(dog, RED, BLUE) },
              { t: 'rect', x: 18, y: -22, w: 3, h: 9, c: WHITE },
              { t: 'rect', x: 27, y: -22, w: 3, h: 9, c: WHITE },
              { t: 'poly', p: [14, -18, -6, -8, -4, -3, 16, -12], c: boys(dog, RED, BLUE) },
              { t: 'poly', p: [4, -13, 0, -10, 2, -7, 6, -10], c: WHITE },
            ],
          },
  },
  {
    id: 'skates',
    slot: 'paws',
    day: 17,
    look: (dog) => ({
      name: dog === 'alma' ? 'Taitoluistimet' : 'Luistimet',
      ...onPaws((leg) => {
        // The boot covers the paw; the blade runs along its sole on the snow.
        const sole = legAt(leg, leg.bottom - 1.5);
        const y = leg.bottom + 0.4;
        return [
          legBand(leg, leg.top + 1, leg.bottom, dog === 'alma' ? LILAC : boys(dog, RED, GREEN)),
          legBand(leg, leg.top + 1, leg.top + 2.5, WHITE, 0.8),
          ...pawSeam(leg, BLACK),
          { t: 'line', p: [sole.left - 2, y, sole.right + 2, y, sole.right + 3.5, y - 2.5], w: 1.8, c: SILVER },
        ];
      }),
    }),
  },
  {
    id: 'top-hat',
    slot: 'head',
    day: 18,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Kukkahattu',
            shapes: [
              { t: 'ellipse', x: 27, y: -34, w: 32, h: 6, c: LIGHT_PINK },
              { t: 'ellipse', x: 27, y: -39, w: 16, h: 10, c: LIGHT_PINK },
              { t: 'circle', x: 21, y: -39, r: 3, c: PINK },
              { t: 'circle', x: 26, y: -42, r: 3, c: WHITE },
              { t: 'circle', x: 31, y: -39, r: 3, c: LILAC },
            ],
          }
        : {
            name: 'Silinterihattu',
            shapes: [
              { t: 'rect', x: 15, y: -36, w: 26, h: 4, r: 2, c: BLACK },
              { t: 'rect', x: 19, y: -54, w: 18, h: 19, c: BLACK },
              { t: 'rect', x: 19, y: -42, w: 18, h: 4, c: boys(dog, RED, GREEN) },
            ],
          },
  },
  {
    id: 'red-nose',
    slot: 'snout',
    day: 19,
    look: (dog) => ({
      name: dog === 'alma' ? 'Kimallusnenä' : 'Rudolfin nenä',
      shapes: [
        { t: 'circle', x: 43, y: -19, r: 5.5, c: dog === 'alma' ? PINK : RED },
        { t: 'circle', x: 41.5, y: -21, r: 1.8, c: WHITE },
        ...(dog === 'alma' ? [star(47, -25, 2.5, GOLD)] : []),
      ],
    }),
  },
  {
    id: 'reflector-collar',
    slot: 'neck',
    day: 21,
    look: (dog) =>
      dog === 'alma'
        ? {
            name: 'Heijastinsydän',
            shapes: [
              { t: 'rect', x: 12, y: -20, w: 24, h: 5, r: 2.5, c: PINK },
              { t: 'circle', x: 22.3, y: -11, r: 3, c: SILVER },
              { t: 'circle', x: 26.7, y: -11, r: 3, c: SILVER },
              { t: 'poly', p: [19.4, -10, 29.6, -10, 24.5, -4.5], c: SILVER },
            ],
          }
        : {
            name: 'Heijastinpanta',
            shapes: [
              { t: 'rect', x: 11, y: -21, w: 26, h: 7, r: 3, c: NEON },
              { t: 'rect', x: 11, y: -18.5, w: 26, h: 2, c: SILVER },
            ],
          },
  },
  {
    id: 'aurora-cape',
    slot: 'back',
    day: 22,
    look: (dog) => ({
      name: dog === 'alma' ? 'Kimallusrevontuliviitta' : 'Revontuliviitta',
      shapes: [
        { t: 'poly', p: [14, -17, -20, -12, -27, 4, 8, -4], c: AURORA_GREEN },
        { t: 'poly', p: [10, -12, -18, -8, -23, 0, 6, -2], c: TEAL },
        { t: 'poly', p: [6, -8, -15, -5, -18, -1, 4, -1], c: LILAC },
        ...(dog === 'alma' ? [star(-12, -9, 2.5, WHITE), star(0, -12, 2, WHITE)] : []),
      ],
    }),
  },
  {
    id: 'santa-boots',
    slot: 'paws',
    day: 20,
    look: (dog) => ({
      name: dog === 'alma' ? 'Kimallussaappaat' : 'Joulupukin saappaat',
      ...onPaws((leg) => {
        // Red, or pink for Alma, with a white fur top, so they show on a black dog too.
        const cuff = legAt(leg, leg.top + 1);
        return [
          legBand(leg, leg.top, leg.bottom, dog === 'alma' ? PINK : RED),
          ...pawSeam(leg, dog === 'alma' ? 0xc2477f : 0x8c141b),
          legBand(leg, leg.top, leg.top + 3, WHITE, 1.2),
          ...(dog === 'alma' ? [star((cuff.left + cuff.right) / 2, leg.top + 6, 1.8, GOLD)] : []),
        ];
      }),
    }),
  },
  {
    id: 'santa-sleigh',
    slot: 'back',
    day: 23,
    look: (dog) => {
      const body = dog === 'alma' ? PINK : RED;
      return {
        name: dog === 'alma' ? 'Koristeltu reki' : 'Joulupukin reki',
        shapes: [
          // The runners rest on the snow, level with the paws.
          { t: 'line', p: [-18, -6, -44, 28], w: 1.5, c: BROWN },
          { t: 'rect', x: -68, y: 18, w: 26, h: 14, r: 4, c: body },
          { t: 'line', p: [-72, 36, -42, 36, -38, 30], w: 2.5, c: GOLD },
          { t: 'rect', x: -64, y: 10, w: 9, h: 9, c: GREEN },
          { t: 'rect', x: -55, y: 12, w: 8, h: 7, c: GOLD },
          { t: 'rect', x: -60.5, y: 10, w: 2, h: 9, c: dog === 'alma' ? WHITE : RED },
        ],
      };
    },
  },
  {
    id: 'golden-star',
    slot: 'head',
    day: 24,
    look: (dog) => ({
      name: dog === 'alma' ? 'Kimalletähti' : 'Kultainen tähti',
      shapes: [
        // A big star on a springy wire above the head, like the one on top of the tree.
        { t: 'line', p: [27, -38, 23, -50, 31, -60, 27, -70], w: 2.5, c: GOLD },
        { t: 'circle', x: 27, y: -90, r: 26, c: GOLD, a: 0.25 },
        star(27, -90, 21, GOLD),
        star(27, -90, 8, dog === 'alma' ? PINK : WHITE),
        ...(dog === 'alma' ? [star(2, -100, 4, PINK), star(52, -78, 3.5, WHITE)] : []),
      ],
    }),
  },
];

export type Outfit = Partial<Record<Slot, string>>;

/**
 * The new game's collars, one for each colour the player can pick. They are
 * not calendar items: no door wins them and the calendar's wardrobe never
 * lists them.
 */
export const CAMP_COLLARS: readonly Item[] = (Object.keys(COLLAR_COLOURS) as CollarColour[]).map((colour) => ({
  id: collarItemId(colour),
  slot: 'neck',
  day: 0,
  placedAs: 'collar',
  look: () => ({
    name: `${COLLAR_COLOURS[colour].name} collar`,
    shapes: [
      { t: 'rect', x: 12, y: -20, w: 24, h: 5, r: 2.5, c: COLLAR_COLOURS[colour].value },
      // A gold tag would vanish on a yellow collar.
      { t: 'circle', x: 24, y: -13.5, r: 2.5, c: colour === 'yellow' ? SILVER_TAG : GOLD },
    ],
  }),
}));

const SILVER_TAG = 0xc0c8d4;

export function itemById(id: string): Item | undefined {
  return ITEMS.find((item) => item.id === id) ?? CAMP_COLLARS.find((item) => item.id === id);
}

/** The item a door's course wins, if it has one. */
export function itemForDay(day: number): Item | undefined {
  return ITEMS.find((item) => item.day === day);
}

/** What every dog wears until it is changed: its collar. */
export const DEFAULT_OUTFIT: Outfit = { neck: 'collar' };

/**
 * A dog always wears something on its neck: the colour there is what tells
 * black Elmo and Laku apart in the game.
 */
export const ALWAYS_WORN: Slot = 'neck';

/** Item ids a dog has, given the doors it has finished. */
export function unlockedItems(finishedDays: Iterable<number>): string[] {
  const days = new Set(finishedDays);
  return ITEMS.filter((item) => item.day === 0 || days.has(item.day)).map((item) => item.id);
}

/**
 * The outfit to show: the stored choices where the dog has those items, and
 * the starting outfit for any other slot. An empty string means "nothing".
 * A choice the dog does not have, such as an item won only in test mode, falls
 * back to the starting outfit.
 */
export function resolveOutfit(stored: Outfit, unlocked: readonly string[]): Outfit {
  const available = (id: string | undefined, slot: Slot) => Boolean(id && unlocked.includes(id) && itemById(id)?.slot === slot);
  const outfit: Outfit = {};
  for (const slot of SLOTS) {
    const choice = stored[slot];
    if (choice === '' && slot !== ALWAYS_WORN) continue;
    const item = available(choice, slot) ? choice : DEFAULT_OUTFIT[slot];
    if (available(item, slot)) outfit[slot] = item;
  }
  return outfit;
}

/**
 * How an item is moved, scaled and turned from where its shapes are drawn, to
 * sit right on one dog. Turning and scaling happen around the item's centre;
 * `rotation` is in degrees, and `width`, when set, stretches or narrows it
 * across on top of `scale`.
 */
export interface Placement {
  dx: number;
  dy: number;
  scale: number;
  rotation: number;
  width?: number;
}

export type Placements = Record<string, Partial<Record<DogId, Placement>>>;

export const NO_PLACEMENT: Placement = { dx: 0, dy: 0, scale: 1, rotation: 0 };

export function placementOf(itemId: string, dog: DogId, placements: Placements = PLACEMENTS): Placement {
  return placements[itemId]?.[dog] ?? NO_PLACEMENT;
}

/** The middle of the box around some shapes: the point an item turns and scales around. */
export function shapesCentre(shapes: readonly Shape[]): { x: number; y: number } {
  const box = shapesBox(shapes);
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/** The box around some shapes, lines' widths included. */
export function shapesBox(shapes: readonly Shape[]): { x: number; y: number; w: number; h: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const add = (x: number, y: number) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  for (const s of shapes) {
    if (s.t === 'rect') {
      add(s.x, s.y);
      add(s.x + s.w, s.y + s.h);
    } else if (s.t === 'circle') {
      add(s.x - s.r, s.y - s.r);
      add(s.x + s.r, s.y + s.r);
    } else if (s.t === 'ellipse') {
      add(s.x - s.w / 2, s.y - s.h / 2);
      add(s.x + s.w / 2, s.y + s.h / 2);
    } else {
      for (let i = 0; i < s.p.length; i += 2) add(s.p[i]!, s.p[i + 1]!);
    }
  }
  return shapes.length === 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** One worn item or piece of one, ready to draw: its shapes, the point they turn around, and its placement. */
export interface OutfitPart {
  itemId: string;
  /** What its placement is stored under: the item's id, or `item:piece` for a piece. */
  key: string;
  shapes: Shape[];
  centre: { x: number; y: number };
  placement: Placement;
}

/** The items of an outfit to draw, back first and head last. */
export function outfitParts(outfit: Outfit, dog: DogId, placements: Placements = PLACEMENTS): OutfitPart[] {
  return SLOTS.flatMap((slot) => {
    const id = outfit[slot];
    const item = id ? itemById(id) : undefined;
    if (!item) return [];
    const look = item.look(dog);
    const pieces = look.pieces?.map((piece) => ({ key: pieceKey(item.id, piece.key), shapes: piece.shapes })) ?? [{ key: item.id, shapes: look.shapes }];
    return pieces.map(({ key, shapes }) => ({
      itemId: item.id,
      key,
      shapes,
      centre: shapesCentre(shapes),
      placement: placementOf(item.placedAs ?? key, dog, placements),
    }));
  });
}

/** Where a piece's placement is stored. */
export function pieceKey(itemId: string, piece: string): string {
  return `${itemId}:${piece}`;
}

/** Horizontal and vertical scale of a placement. */
export function placementScale(p: Placement): { x: number; y: number } {
  return { x: p.scale * (p.width ?? 1), y: p.scale };
}
