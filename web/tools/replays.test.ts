import { describe, expect, it } from 'vitest';
import { levelForDay } from '../shared/levels/registry.ts';
import { BLOCK, type Replay, replay } from './replay.ts';
import recorded from './replays.json' with { type: 'json' };

// Every course plays exactly as recorded. A difference here means a change
// altered how a released door plays. If that was meant, record again with
// `npm run record:replays` and say so in the commit.
describe('golden replays', () => {
  for (const door of recorded as { day: number; tapes: Record<string, { taps: number[] } & Replay> }[]) {
    for (const [name, tape] of Object.entries(door.tapes)) {
      it(`door ${door.day} plays as recorded (${name} run)`, () => {
        const level = levelForDay(door.day)!;
        const now = replay(level, tape.taps);
        expect(now.course, `door ${door.day}'s course itself has changed`).toBe(tape.course);
        const first = now.seconds.findIndex((s, i) => s !== tape.seconds[i]);
        const at = first === -1 ? null : `${first * BLOCK}–${(first + 1) * BLOCK} frames into the run`;
        expect(at, `door ${door.day} (${name} run) first plays differently`).toBeNull();
        expect(now.end).toEqual(tape.end);
      });
    }
  }
});
