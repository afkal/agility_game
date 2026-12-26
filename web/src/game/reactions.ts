/**
 * The dog's funny reactions to what happens on a course. They only change how
 * the dog looks and what it says, never the game, so calendar doors and their
 * golden replays are untouched; calendar doors have no upper routes and no
 * power-ups, so most of these never show there.
 *
 * - In the turbo the dog leans forward and runs with bigger, eager bounds.
 * - Running an upper route nearly all the way along on high, it says
 *   "Top dog!" and puffs its chest out for a moment.
 * - A treat taken up in the sky, where only a triple jump gets, says "Yum!".
 */
import { GROUND_TOP } from '../../shared/constants.ts';
import type { GameState } from '../../shared/game.ts';

/** Above this the dog's middle is out of a double jump's reach: a treat taken there is a sky treat. */
const SKY_HEIGHT = 340;
/** The dog counts as up on the route while its feet are this far above the snow. */
const ON_HIGH = 90;
/** The share of an upper route the dog must run on high for "Top dog!". */
const PROUD_SHARE = 0.75;
/** How long the proud pose lasts, in seconds. */
const PROUD_SECONDS = 0.9;

export interface Reaction {
  /** Text to cheer this frame, if any. */
  say: string | null;
  /** How far forward the dog leans, in radians (nose down). */
  lean: number;
  /** How much bigger its running bounds are (1 = as usual). */
  bounce: number;
  /** How much bigger the picture is, for the proud pose (1 = as usual). */
  scale: number;
}

export class Reactions {
  private route = -1;
  private framesOnRoute = 0;
  private framesHigh = 0;
  private proudTime = 0;
  private lastX = -Infinity;

  reset(): void {
    this.route = -1;
    this.framesOnRoute = 0;
    this.framesHigh = 0;
    this.proudTime = 0;
    this.lastX = -Infinity;
  }

  update(state: GameState, dt: number): Reaction {
    const body = state.dog.body;
    const x = body.center.x;
    // Going back to a flag after losing a heart starts the route count over.
    if (x < this.lastX - 50) {
      this.route = -1;
      this.framesOnRoute = 0;
      this.framesHigh = 0;
    }
    this.lastX = x;

    let say: string | null = null;
    const routes = state.layout.upperRoutes ?? [];
    const i = routes.findIndex((r) => x >= r.x0 && x <= r.x1);
    if (i !== this.route) {
      // Leaving a route at its far end, having run it on high, is worth a boast.
      const left = routes[this.route];
      if (left && x > left.x1 && this.framesOnRoute > 0 && this.framesHigh / this.framesOnRoute >= PROUD_SHARE) {
        say = 'Top dog!';
        this.proudTime = PROUD_SECONDS;
      }
      this.route = i;
      this.framesOnRoute = 0;
      this.framesHigh = 0;
    }
    if (i >= 0) {
      this.framesOnRoute++;
      if (body.center.y - body.half.y > GROUND_TOP + ON_HIGH) this.framesHigh++;
    }

    if (state.events.includes('cookie') && body.center.y > GROUND_TOP + SKY_HEIGHT) say = 'Yum!';

    this.proudTime = Math.max(0, this.proudTime - dt);
    const proud = this.proudTime > 0 ? Math.sin((this.proudTime / PROUD_SECONDS) * Math.PI) : 0;
    const turbo = state.effects.some((e) => e.kind === 'turbo') && body.grounded;
    return {
      say,
      lean: (turbo ? 0.1 : 0) - proud * 0.18,
      bounce: turbo ? 1.8 : 1,
      scale: 1 + proud * 0.12,
    };
  }
}
