/**
 * Golden replays: each course is played with a fixed tape of taps, and what
 * the player could see (the dog, the view, hearts, cookies, events) is
 * fingerprinted second by second. From the start of every second a probe
 * also plays on without any taps, so the dog runs into whatever lies ahead:
 * the fingerprint then covers every obstacle on the course, not only the
 * ones the tape happens to touch. Replaying the tapes after a change to the
 * game's shared code shows whether any course plays differently.
 */
import { createHash } from 'node:crypto';
import { advance, type GameState, newGame } from '../shared/game.ts';
import type { Level } from '../shared/levels/registry.ts';
import { clone, DT } from './bot.ts';

/** Frames in one fingerprinted block: one second. */
export const BLOCK = 60;
/** Frames of each probe: from every second of the run, the dog stops jumping for this long. */
const PROBE = 180;
/** The longest a replay runs, in frames. */
const MAX_FRAMES = 60 * 400;

export interface Replay {
  /** Fingerprint of the course itself, so a moved cookie or obstacle shows at once. */
  course: string;
  /** Fingerprint of each second of the run. */
  seconds: string[];
  /** How the run ended. */
  end: { frames: number; phase: string; hearts: number; gingerbread: number };
}

/** What happens if the dog stops jumping here: where it ends up, and what it ran into on the way. */
function probe(start: GameState): string {
  const state = clone(start);
  const events: string[] = [];
  for (let f = 0; f < PROBE && state.phase === 'playing'; f++) {
    advance(state, { jump: false }, DT);
    for (const e of state.events) events.push(`${f}:${e}`);
  }
  const { body } = state.dog;
  return `probe ${n(body.center.x)},${n(body.center.y)},${state.hearts},${state.gingerbread},${state.phase},${events.join('+')}`;
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12);
const n = (value: number) => (Math.round(value * 1e4) / 1e4).toString();

/** Play `level`, tapping on the frames in `taps`, and fingerprint the run. */
export function replay(level: Level, taps: readonly number[]): Replay {
  const layout = level.build();
  const state = newGame(layout, level.speed);
  const tapSet = new Set(taps);
  const seconds: string[] = [];
  let block: string[] = [];
  let frame = 0;
  while (state.phase === 'playing' && frame < MAX_FRAMES) {
    if (frame % BLOCK === 0) block.push(probe(state));
    advance(state, { jump: tapSet.has(frame) }, DT);
    const { body } = state.dog;
    block.push(
      [
        n(body.center.x),
        n(body.center.y),
        n(body.velocity.x),
        n(body.velocity.y),
        body.grounded ? 'g' : 'a',
        n(state.scroll),
        state.hearts,
        state.gingerbread,
        state.checkpointsReached.filter(Boolean).length,
        state.phase,
        state.events.join('+'),
      ].join(','),
    );
    frame++;
    if (frame % BLOCK === 0) {
      seconds.push(hash(block.join(';')));
      block = [];
    }
  }
  if (block.length > 0) seconds.push(hash(block.join(';')));
  return {
    course: hash(JSON.stringify(layout)),
    seconds,
    end: { frames: frame, phase: state.phase, hearts: state.hearts, gingerbread: state.gingerbread },
  };
}
