// The new game, Agility Camp at /game/: its own dog, apart from the
// calendar's three dogs. It is a miniature schnauzer the player names and
// colours, and starts with no items.

/** Coat colours to choose from. Salt-and-pepper and black-and-silver need markings and come later. */
export const COAT_COLOURS = ['black', 'white'] as const;
export type CoatColour = (typeof COAT_COLOURS)[number];

export const COAT_NAMES: Record<CoatColour, string> = { black: 'Musta', white: 'Valkoinen' };

export interface CampDog {
  name: string;
  colour: CoatColour;
}

export function isCoatColour(value: unknown): value is CoatColour {
  return typeof value === 'string' && (COAT_COLOURS as readonly string[]).includes(value);
}
