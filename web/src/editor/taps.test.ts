import { describe, expect, it } from 'vitest';
import { GROUND_TOP } from '../../shared/constants.ts';
import { update } from '../../shared/game.ts';
import { FRAME, flatCourse, startRun } from '../../shared/test-support.ts';
import { tapLog } from './taps.ts';

describe('the test play tap log', () => {
  /** A course with a long low spring just ahead of the start. */
  function course() {
    const layout = flatCourse(4000);
    layout.springs = [{ x0: layout.startX + 100, x1: layout.startX + 2000, top: GROUND_TOP + 60 }];
    return startRun(layout);
  }

  /** The frame on which the dog first bounces on the spring, pressing jump on the given frames. */
  function bounceFrame(taps: number[]): number {
    const state = course();
    for (let f = 0; f < 150; f++) {
      update(state, { jump: taps.includes(f) }, FRAME);
      if (state.events.includes('spring')) return f;
    }
    throw new Error('no bounce');
  }

  /** Play, pressing jump on the given frames; return the marks in order. */
  function play(taps: number[], frames = 150) {
    const state = course();
    const log = tapLog();
    for (let f = 0; f < frames; f++) {
      const pressed = taps.includes(f);
      update(state, { jump: pressed }, FRAME);
      log.record(state, pressed);
    }
    return log.marks.map((m) => m.kind);
  }

  it('marks each tap and the jump it fired', () => {
    expect(play([5, 20], 40)).toEqual(['tap', 'jump', 'tap', 'double']);
  });

  it('marks a spring bounce without a tap, then a jump on it from a tap just after', () => {
    // Jump on frame 2 onto the spring; it bounces by itself.
    const marks = play([2]);
    expect(marks.slice(0, 3)).toEqual(['tap', 'jump', 'bounce']);
    expect(play([2, bounceFrame([2]) + 3]).slice(0, 5)).toEqual(['tap', 'jump', 'bounce', 'tap', 'springJump']);
  });

  it('leaves a tap that fired nothing without a jump mark', () => {
    // Two taps in the air after the double jump: nothing left to fire.
    expect(play([5, 20, 30], 40)).toEqual(['tap', 'jump', 'tap', 'double', 'tap']);
  });
});
