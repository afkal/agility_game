/**
 * What the player pressed in a test play, and what the rules made of it:
 * each tap where it was pressed, and each jump where it actually fired.
 * A tap with no jump next to it was ignored.
 */
import type { GameState } from '../../shared/game.ts';

export type MarkKind = 'tap' | 'jump' | 'double' | 'springJump' | 'bounce';

/** Legend text and colour for each kind of mark. */
export const MARK_LABELS: Record<MarkKind, string> = {
  tap: '○ tap',
  jump: '● jump',
  double: '● double jump',
  springJump: '● jump on a spring',
  bounce: '● spring bounce (no tap)',
};
export const MARK_COLORS: Record<MarkKind, number> = { tap: 0xffffff, jump: 0x6ff09a, double: 0xffa64d, springJump: 0x7cd8ff, bounce: 0xc89bff };

export interface Mark {
  x: number;
  y: number;
  kind: MarkKind;
}

/** Rising this much faster than a frame before is a jump firing (landing stops a fall but leaves the dog grounded). */
const KICK = 300;

export interface TapLog {
  marks: Mark[];
  /** Call after every step of the rules, with whether jump was pressed for it. */
  record(state: GameState, pressed: boolean): void;
  clear(): void;
}

export function tapLog(): TapLog {
  const marks: Mark[] = [];
  let prev: { vy: number; airJumped: boolean; tripleJumped: boolean; spring: GameState['spring']; jumped: boolean } | null = null;
  return {
    marks,
    clear() {
      marks.length = 0;
      prev = null;
    },
    record(state, pressed) {
      const { dog } = state;
      const at = (kind: MarkKind) => marks.push({ x: dog.body.center.x, y: dog.body.center.y - dog.body.half.y, kind });
      if (pressed) at('tap');
      const spring = state.spring;
      if (state.events.includes('spring')) {
        at(spring?.jumped ? 'springJump' : 'bounce');
      } else if (prev && spring && spring === prev.spring && spring.jumped && !prev.jumped) {
        at('springJump');
      } else if (prev && ((dog.airJumped && !prev.airJumped && !dog.knockedOff) || (dog.tripleJumped && !prev.tripleJumped))) {
        at('double');
      } else if (prev && !dog.body.grounded && dog.body.velocity.y > 0 && dog.body.velocity.y - prev.vy > KICK) {
        at('jump');
      }
      prev = { vy: dog.body.velocity.y, airJumped: dog.airJumped, tripleJumped: dog.tripleJumped, spring, jumped: spring?.jumped ?? false };
    },
  };
}
