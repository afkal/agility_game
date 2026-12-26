// Reactions players give each other's dogs on the starting line: a heart, a
// gingerbread cookie, a star or a Christmas tree. Each player may give each
// dog one reaction a day; choosing another that day changes it.

export const REACTIONS = ['heart', 'cookie', 'star', 'tree'] as const;
export type Reaction = (typeof REACTIONS)[number];

export type ReactionCounts = Record<Reaction, number>;

export const REACTION_NAMES: Record<Reaction, string> = {
  heart: 'sydän',
  cookie: 'pipari',
  star: 'tähti',
  tree: 'kuusi',
};

export function isReaction(value: unknown): value is Reaction {
  return typeof value === 'string' && (REACTIONS as readonly string[]).includes(value);
}

export function noReactions(): ReactionCounts {
  return { heart: 0, cookie: 0, star: 0, tree: 0 };
}
