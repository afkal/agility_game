// The new game, Agility Camp at /game/: its own dog, apart from the
// calendar's three dogs. It is a miniature schnauzer the player names and
// colours, and starts with no items.

/** Coat colours to choose from. Salt-and-pepper and black-and-silver need markings and come later. */
export const COAT_COLOURS = ['black', 'grey', 'white'] as const;
export type CoatColour = (typeof COAT_COLOURS)[number];

export const COAT_NAMES: Record<CoatColour, string> = { black: 'Musta', grey: 'Harmaa', white: 'Valkoinen' };

/** Collar colours to choose from, with their colour values. */
export const COLLAR_COLOURS = {
  red: { name: 'Punainen', value: 0xd91f29 },
  blue: { name: 'Sininen', value: 0x3b6fd8 },
  green: { name: 'Vihreä', value: 0x1a9a50 },
  pink: { name: 'Pinkki', value: 0xf06aa8 },
  yellow: { name: 'Keltainen', value: 0xf5c518 },
  purple: { name: 'Violetti', value: 0x8a4fd8 },
} as const;
export type CollarColour = keyof typeof COLLAR_COLOURS;
export const DEFAULT_COLLAR: CollarColour = 'red';

export interface CampDog {
  name: string;
  colour: CoatColour;
  collar: CollarColour;
}

export function isCollarColour(value: unknown): value is CollarColour {
  return typeof value === 'string' && Object.hasOwn(COLLAR_COLOURS, value);
}

/** The outfit item that draws a collar of this colour. */
export function collarItemId(colour: CollarColour): string {
  return `collar-${colour}`;
}

export function isCoatColour(value: unknown): value is CoatColour {
  return typeof value === 'string' && (COAT_COLOURS as readonly string[]).includes(value);
}
