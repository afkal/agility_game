// Power-up effects that last a while once picked up. Each kind changes the
// game only through a few fixed hooks: the speed of the run, how far away the
// dog picks up treats, and whether things that hit it cost a heart. A new
// power-up is a new entry here.

export type EffectKind = 'turbo' | 'magnet' | 'shield' | 'tripleJump';

/** An effect running on the dog, with the seconds it has left. */
export interface Effect {
  kind: EffectKind;
  timeLeft: number;
}

interface EffectRule {
  /** Seconds the effect lasts. */
  duration: number;
  /** The run's speed is multiplied by this. */
  speedFactor?: number;
  /** Treats this much further from the dog are picked up too. */
  reach?: number;
  /** Things that hit the dog cost no heart. Falling and being left behind still do. */
  shield?: boolean;
  /** The dog can jump a third time in the air, after its double jump. */
  tripleJump?: boolean;
}

export const EFFECTS: Record<EffectKind, EffectRule> = {
  turbo: { duration: 4, speedFactor: 1.4 },
  magnet: { duration: 6, reach: 120 },
  shield: { duration: 5, shield: true },
  tripleJump: { duration: 8, tripleJump: true },
};

/** Start an effect, or restart it if it is already running. */
export function startEffect(effects: readonly Effect[], kind: EffectKind): Effect[] {
  return [...effects.filter((e) => e.kind !== kind), { kind, timeLeft: EFFECTS[kind].duration }];
}

/** The effects still running `dt` seconds later. */
export function tickEffects(effects: readonly Effect[], dt: number): Effect[] {
  if (effects.length === 0) return effects as Effect[];
  return effects.map((e) => ({ ...e, timeLeft: e.timeLeft - dt })).filter((e) => e.timeLeft > 0);
}

/** How much faster the run goes; exactly 1 with no effect running. */
export function speedFactor(effects: readonly Effect[]): number {
  return effects.reduce((factor, e) => factor * (EFFECTS[e.kind].speedFactor ?? 1), 1);
}

/** How much further away treats are picked up; 0 with no effect running. */
export function extraReach(effects: readonly Effect[]): number {
  return effects.reduce((reach, e) => Math.max(reach, EFFECTS[e.kind].reach ?? 0), 0);
}

/** Whether the dog may jump a third time in the air. */
export function tripleJumps(effects: readonly Effect[]): boolean {
  return effects.some((e) => EFFECTS[e.kind].tripleJump);
}

/** Whether things that hit the dog are shrugged off. */
export function shielded(effects: readonly Effect[]): boolean {
  return effects.some((e) => EFFECTS[e.kind].shield);
}
