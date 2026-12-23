import { describe, expect, it } from 'vitest';
import { COOKIE_RADIUS, DOG_HALF_SIZE, PRIZE_VALUE, EAVE_BOTTOM, GROUND_TOP, HURDLE_WIDTH, SEESAW_LENGTH, TUNNEL_HEIGHT } from './constants.ts';
import { Builder } from './builder.ts';
import { type CourseLayout, solidsOf, treatTotal } from './course.ts';
import { advance, fallingIcicleBox, icicleBoxNow, icicleFloors, placeDogAt, seesawTip, update } from './game.ts';
import { score } from './score.ts';
import { FRAME, atDogHeight, flatCourse, runFor, runUntilHeartLost, startRun, tap } from './test-support.ts';

/** Flat ground with a gap at 600..720 and checkpoints at 100 and 300. */
function gapCourse(extra: Partial<CourseLayout> = {}): CourseLayout {
  return flatCourse(50_000, {
    ground: [
      [-1_000, 600],
      [720, 50_000],
    ],
    checkpoints: [100, 300],
    finishX: 40_000,
    ...extra,
  });
}

const hurdleCourse = () => flatCourse(50_000, { hurdles: [400] });
const snowballCourse = () => flatCourse(50_000, { snowballs: [900] });

describe('hearts and checkpoints', () => {
  it('costs a heart for a fall and respawns at the latest checkpoint', () => {
    const state = startRun(gapCourse());
    runUntilHeartLost(state, 6);
    expect(state.hearts).toBe(2);
    expect(Math.abs(state.dog.body.center.x - 300)).toBeLessThan(1);
    expect(state.dog.body.grounded).toBe(true);
  });

  it('keeps collected cookies when a heart is lost', () => {
    const state = startRun(gapCourse({ cookies: [atDogHeight(150), atDogHeight(250), atDogHeight(400)] }));
    runUntilHeartLost(state, 6);
    expect(state.hearts).toBe(2);
    expect(state.gingerbread).toBe(3);
  });

  it('costs a heart when blocked by a hurdle until the edge arrives', () => {
    const state = startRun(hurdleCourse());
    runFor(state, 2.5);
    expect(state.dog.blocked).toBe(true);
    expect(state.hearts).toBe(3);
    runUntilHeartLost(state, 6);
    expect(state.hearts).toBe(2);
    // No checkpoint passed: back to the start.
    expect(Math.abs(state.dog.body.center.x)).toBeLessThan(1);
  });

  it('costs nothing for touching a hurdle and then jumping over it', () => {
    const state = startRun(hurdleCourse());
    runFor(state, 2.5);
    expect(state.dog.blocked).toBe(true);
    tap(state);
    runFor(state, 3);
    expect(state.hearts).toBe(3);
    expect(state.dog.body.center.x).toBeGreaterThan(400 + HURDLE_WIDTH);
  });

  it('costs a heart for touching a rolling snowball', () => {
    const state = startRun(snowballCourse());
    runFor(state, 4);
    expect(state.hearts).toBe(2);
  });

  it('costs nothing for a snowball during the respawn grace', () => {
    const state = startRun(snowballCourse());
    state.grace = 100;
    runFor(state, 4);
    expect(state.hearts).toBe(3);
  });

  it('ends the run after the last heart and waits for the player', () => {
    const state = startRun(flatCourse(50_000, { snowballs: [900], cookies: [atDogHeight(300)] }));
    state.hearts = 1;
    runUntilHeartLost(state, 6);
    expect(state.events).toEqual(expect.arrayContaining(['heartLost', 'gameOver']));
    expect(state.phase).toBe('over');
    expect(state.hearts).toBe(0);
    const x = state.dog.body.center.x;
    runFor(state, 1);
    expect(state.dog.body.center.x).toBe(x);
  });

  it('crawls through a tunnel by itself and stands up after it', () => {
    const state = startRun(flatCourse(50_000, { tunnels: [{ x0: 500, x1: 860 }] }));
    let crawled = false;
    for (let t = 0; t < 6; t += FRAME) {
      update(state, { jump: false }, FRAME);
      crawled ||= state.dog.crawling;
    }
    expect(crawled).toBe(true);
    expect(state.hearts).toBe(3);
    expect(state.dog.crawling).toBe(false);
    expect(state.dog.body.half.y).toBe(DOG_HALF_SIZE.y);
    expect(state.dog.body.center.x).toBeGreaterThan(860);
  });

  it('ignores jump taps inside a tunnel', () => {
    const state = startRun(flatCourse(50_000, { tunnels: [{ x0: 400, x1: 1_400 }] }));
    while (!state.dog.crawling) update(state, { jump: false }, FRAME);
    tap(state);
    runFor(state, 0.3);
    expect(state.dog.crawling).toBe(true);
    expect(state.hearts).toBe(3);
  });

  it('clears a hurdle right after a tunnel with a jump the moment it is out', () => {
    const state = startRun(flatCourse(50_000, { tunnels: [{ x0: 500, x1: 860 }], hurdles: [1_060] }));
    while (state.dog.body.center.x < 860 + 100) update(state, { jump: false }, FRAME);
    expect(state.dog.crawling).toBe(false);
    tap(state);
    runFor(state, 3);
    expect(state.hearts).toBe(3);
    expect(state.dog.body.center.x).toBeGreaterThan(1_100);
  });

  it('slips into a floating tunnel when it meets the mouth in a jump', () => {
    // Floor 120 above the snow, mouth at x 700.
    const state = startRun(flatCourse(50_000, { tunnels: [{ x0: 700, x1: 1_060, base: 120 }] }));
    let best: number | null = null;
    // Find a take-off point that meets the mouth well: try a spread of them.
    for (let takeOff = 450; takeOff <= 680 && best === null; takeOff += 10) {
      const run = startRun(flatCourse(50_000, { tunnels: [{ x0: 700, x1: 1_060, base: 120 }] }));
      while (run.dog.body.center.x + DOG_HALF_SIZE.x < takeOff) update(run, { jump: false }, FRAME);
      tap(run);
      for (let t = 0; t < 1.5; t += FRAME) {
        update(run, { jump: false }, FRAME);
        if (run.dog.crawling) {
          best = takeOff;
          break;
        }
      }
    }
    expect(best).not.toBeNull();
    // Running along the snow passes underneath without crawling or a lost heart.
    for (let t = 0; t < 6; t += FRAME) {
      update(state, { jump: false }, FRAME);
      expect(state.dog.crawling).toBe(false);
    }
    expect(state.hearts).toBe(3);
    expect(state.dog.body.center.x).toBeGreaterThan(1_060);
  });

  it('reaches a floating tunnel above a single jump with the second jump', () => {
    let entered = false;
    for (let takeOff = 300; takeOff <= 680 && !entered; takeOff += 10) {
      for (let delay = 0.1; delay <= 0.5 && !entered; delay += 0.05) {
        const run = startRun(flatCourse(50_000, { tunnels: [{ x0: 700, x1: 1_060, base: 210 }] }));
        while (run.dog.body.center.x + DOG_HALF_SIZE.x < takeOff) update(run, { jump: false }, FRAME);
        tap(run);
        runFor(run, delay);
        tap(run);
        for (let t = 0; t < 1.5 && !entered; t += FRAME) {
          update(run, { jump: false }, FRAME);
          entered = run.dog.crawling;
        }
      }
    }
    expect(entered).toBe(true);
  });

  it('costs no heart for missing a floating tunnel, wherever the jump starts', () => {
    for (const base of [130, 210]) {
      for (let takeOff = 300; takeOff <= 720; takeOff += 20) {
        const run = startRun(flatCourse(50_000, { tunnels: [{ x0: 700, x1: 1_060, base }] }));
        while (run.dog.body.center.x + DOG_HALF_SIZE.x < takeOff) update(run, { jump: false }, FRAME);
        tap(run);
        runFor(run, 0.25);
        tap(run); // and a second jump on the way up
        runFor(run, 6);
        expect(run.hearts, `base ${base}, take-off ${takeOff}`).toBe(3);
        expect(run.dog.body.center.x, `base ${base}, take-off ${takeOff}`).toBeGreaterThan(1_060);
      }
    }
  });

  it('lands on top of the tunnel after a jump and runs along it', () => {
    const state = startRun(flatCourse(50_000, { tunnels: [{ x0: 500, x1: 860 }] }));
    while (state.dog.body.center.x < 500 - DOG_HALF_SIZE.x - 90) update(state, { jump: false }, FRAME);
    tap(state);
    runFor(state, 1);
    expect(state.dog.crawling).toBe(false);
    expect(state.dog.body.center.y - state.dog.body.half.y).toBeCloseTo(GROUND_TOP + TUNNEL_HEIGHT, 1);
    runFor(state, 3);
    expect(state.hearts).toBe(3);
  });

  it('costs a heart for knocking over a snowman', () => {
    const state = startRun(flatCourse(50_000, { snowmen: [{ x: 400, base: GROUND_TOP }] }));
    runUntilHeartLost(state, 4);
    expect(state.hearts).toBe(2);
  });

  it('costs nothing for jumping clear over a snowman', () => {
    const state = startRun(flatCourse(50_000, { snowmen: [{ x: 400, base: GROUND_TOP }] }));
    // Take off so the dog is at the top of its jump over the snowman.
    const takeOff = 400 - DOG_HALF_SIZE.x - 40;
    while (state.dog.body.center.x < takeOff) update(state, { jump: false }, FRAME);
    tap(state);
    runFor(state, 3);
    expect(state.hearts).toBe(3);
    expect(state.dog.body.center.x).toBeGreaterThan(400);
  });

  it('brings the snowball back when retrying from a checkpoint', () => {
    const state = startRun(flatCourse(50_000, { checkpoints: [100], snowballs: [1_400] }));
    runUntilHeartLost(state, 8);
    expect(state.hearts).toBe(2);
    expect(state.snowballs).toHaveLength(0);
    runFor(state, 2);
    expect(state.snowballs).toHaveLength(1);
  });

  it('respawns at the start when no checkpoint was passed', () => {
    const state = startRun(
      flatCourse(50_000, {
        ground: [
          [-1_000, 200],
          [320, 50_000],
        ],
        finishX: 40_000,
      }),
    );
    runUntilHeartLost(state, 6);
    expect(state.hearts).toBe(2);
    expect(Math.abs(state.dog.body.center.x)).toBeLessThan(1);
  });
});

describe('cookies and the finish', () => {
  it('collects a cookie it runs into once', () => {
    const state = startRun(flatCourse(50_000, { cookies: [atDogHeight(300)] }));
    runFor(state, 2);
    expect(state.gingerbread).toBe(1);
    expect(state.cookies[0]!.taken).toBe(true);
    runFor(state, 1);
    expect(state.gingerbread).toBe(1);
  });

  it('counts a prize bone as its worth in treats', () => {
    const state = startRun(flatCourse(50_000, { cookies: [atDogHeight(300), { ...atDogHeight(600), value: PRIZE_VALUE }] }));
    const events: string[] = [];
    for (let t = 0; t < 3; t += FRAME) {
      update(state, { jump: false }, FRAME);
      events.push(...state.events);
    }
    expect(state.gingerbread).toBe(1 + PRIZE_VALUE);
    expect(events.filter((e) => e === 'prize')).toHaveLength(1);
    expect(treatTotal(state.layout)).toBe(1 + PRIZE_VALUE);
  });

  it('does not collect a cookie high above without a jump', () => {
    const y = GROUND_TOP + 2 * DOG_HALF_SIZE.y + COOKIE_RADIUS + 10;
    const state = startRun(flatCourse(50_000, { cookies: [{ x: 300, y }] }));
    runFor(state, 3);
    expect(state.gingerbread).toBe(0);
  });

  it('stops the run at the finish with the count', () => {
    const cookies = Array.from({ length: 23 }, (_, i) => atDogHeight(200 + i * 40));
    const state = startRun(flatCourse(50_000, { cookies, finishX: 1_500 }));
    for (let t = 0; state.phase !== 'finished'; t += FRAME) {
      expect(t).toBeLessThan(30);
      update(state, { jump: false }, FRAME);
    }
    expect(state.gingerbread).toBe(23);
    const { scroll } = state;
    const x = state.dog.body.center.x;
    runFor(state, 1);
    expect(state.scroll).toBe(scroll);
    expect(state.dog.body.center.x).toBe(x);
  });

  it('scores 23 cookies and 2 hearts as 330', () => {
    expect(score(23, 2)).toBe(330);
    expect(score(0, 1)).toBe(50);
  });
});

describe('slow frames', () => {
  it('plays a long frame in full, so a phone drawing few frames keeps the speed', () => {
    const state = startRun(flatCourse(50_000));
    const start = state.scroll;
    advance(state, { jump: false }, 0.1);
    expect(state.scroll - start).toBeCloseTo(state.speed * 0.1, 5);
  });

  it('plays only the start of a very long stall', () => {
    const state = startRun(flatCourse(50_000));
    const start = state.scroll;
    advance(state, { jump: false }, 5);
    expect(state.scroll - start).toBeCloseTo(state.speed * 0.25, 5);
  });
});

/** Runs a fresh course once per take-off point; true if any run satisfies `ok` without losing a heart. */
function someTakeOffWorks(
  layout: () => CourseLayout,
  takeOffs: number[],
  ok: (state: ReturnType<typeof startRun>) => boolean,
  secondJumpAfter?: number,
): boolean {
  return takeOffs.some((takeOff) => {
    const run = startRun(layout());
    while (run.dog.body.center.x + DOG_HALF_SIZE.x < takeOff) update(run, { jump: false }, FRAME);
    tap(run);
    if (secondJumpAfter !== undefined) {
      runFor(run, secondJumpAfter);
      tap(run);
    }
    runFor(run, 3);
    return run.hearts === 3 && ok(run);
  });
}

const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

describe('week two obstacles', () => {
  it('costs a heart for running into a ring, and not for a jump timed through it', () => {
    const ringCourse = () => flatCourse(50_000, { rings: [800] });
    const walker = startRun(ringCourse());
    runUntilHeartLost(walker, 6);
    expect(walker.hearts).toBe(2);
    expect(someTakeOffWorks(ringCourse, range(500, 800, 5), (run) => run.dog.body.center.x > 900)).toBe(true);
  });

  it('needs the second jump to cross a wide gap', () => {
    const wide = () =>
      flatCourse(50_000, {
        ground: [
          [-1_000, 800],
          [1_050, 50_000],
        ],
      });
    expect(someTakeOffWorks(wide, range(650, 800, 5), (run) => run.dog.body.center.x > 1_100)).toBe(false);
    expect(someTakeOffWorks(wide, range(600, 800, 10), (run) => run.dog.body.center.x > 1_100, 0.35)).toBe(true);
  });

  it('tips the seesaw once the dog passes its middle, and a jump straight away starts higher', () => {
    const seesawCourse = () => flatCourse(50_000, { seesaws: [500] });
    const rider = startRun(seesawCourse());
    runFor(rider, 6);
    expect(rider.hearts).toBe(3);
    expect(seesawTip(rider, 0)).toBe(1);

    const peak = (jumpAt: number) => {
      const run = startRun(seesawCourse());
      while (run.dog.body.center.x < jumpAt) update(run, { jump: false }, FRAME);
      tap(run);
      let top = -Infinity;
      for (let t = 0; t < 1.2; t += FRAME) {
        update(run, { jump: false }, FRAME);
        top = Math.max(top, run.dog.body.center.y);
      }
      return top;
    };
    const middle = 500 + 220;
    expect(peak(middle + 10)).toBeGreaterThan(peak(middle + 150) + 50);
  });
});

describe('what follows a seesaw', () => {
  const seesawWith = (then: 'cookie' | 'branch') => () => {
    const b = new Builder();
    b.flat(900, false);
    b.seesaw(then);
    b.flat(600, false);
    b.finish();
    return b.build();
  };
  const x0 = () => seesawWith('cookie')().seesaws[0]!;
  const late = () => x0() + SEESAW_LENGTH - 40;
  const top = () => x0() + SEESAW_LENGTH / 2 + 40;

  it('puts the cookie in reach of a single jump from the top, but not from a late jump', () => {
    const collected = (run: ReturnType<typeof startRun>) => run.gingerbread === 1;
    expect(someTakeOffWorks(seesawWith('cookie'), range(top() - 30, top() + 30, 5), collected)).toBe(true);
    expect(someTakeOffWorks(seesawWith('cookie'), range(late() - 10, late() + 30, 5), collected)).toBe(false);
    // A late jump can still save it with the second jump.
    expect(someTakeOffWorks(seesawWith('cookie'), range(late() - 60, late() + 30, 5), collected, 0.3)).toBe(true);
  });

  it('puts the branch in reach of a single jump from the top only', () => {
    const onBranch = (run: ReturnType<typeof startRun>) => run.gingerbread >= 2;
    expect(someTakeOffWorks(seesawWith('branch'), range(top() - 30, top() + 40, 5), onBranch)).toBe(true);
    expect(someTakeOffWorks(seesawWith('branch'), range(late() - 10, late() + 30, 5), onBranch)).toBe(false);
  });
});

describe('falling icicles', () => {
  const icicleCourse = (drops: boolean) => () => flatCourse(50_000, { fallingIcicles: [{ x: 900, drops }] });

  it('drops an icicle well before the dog arrives, leaving a spike to jump', () => {
    const walker = startRun(icicleCourse(true)());
    while (walker.dog.body.center.x + DOG_HALF_SIZE.x < 900 - 20) update(walker, { jump: false }, FRAME);
    // Already standing in the snow before the dog gets there.
    expect(fallingIcicleBox({ x: 900, drops: true }, walker.icicleDrops[0]!.drop, GROUND_TOP).min.y).toBe(GROUND_TOP);
    runUntilHeartLost(walker, 2);
    expect(walker.hearts).toBe(2);
    expect(someTakeOffWorks(icicleCourse(true), range(700, 880, 5), (run) => run.dog.body.center.x > 1_000)).toBe(true);
  });

  it('bumps a second jump on the eave and drops the dog back, so nothing gets over it', () => {
    for (const drops of [true, false]) {
      const run = startRun(icicleCourse(drops)());
      while (run.dog.body.center.x < 900 - 260) update(run, { jump: false }, FRAME);
      tap(run);
      runFor(run, 0.2);
      tap(run);
      let highest = -Infinity;
      for (let t = 0; t < 1.5; t += FRAME) {
        update(run, { jump: false }, FRAME);
        if (Math.abs(run.dog.body.center.x - 900) < 140) highest = Math.max(highest, run.dog.body.center.y + run.dog.body.half.y);
      }
      expect(highest, `drops: ${drops}`).toBeLessThanOrEqual(GROUND_TOP + EAVE_BOTTOM + 0.5);
    }
  });

  describe('under a shelf', () => {
    const SHELF = GROUND_TOP + 330;
    const LOW_SHELF = GROUND_TOP + 160;
    const shelfCourse = (drops: boolean, lowShelf = false) => () =>
      flatCourse(50_000, {
        branches: [{ x0: 700, x1: 1_300, top: SHELF }, ...(lowShelf ? [{ x0: 800, x1: 1_200, top: LOW_SHELF }] : [])],
        fallingIcicles: [{ x: 1_000, drops, top: SHELF }],
      });

    it('drops onto the floor below and sticks there as a spike', () => {
      const walker = startRun(shelfCourse(true)());
      while (walker.dog.body.center.x + DOG_HALF_SIZE.x < 1_000 - 20) update(walker, { jump: false }, FRAME);
      const box = icicleBoxNow(walker, 0);
      expect(box.min.y).toBe(GROUND_TOP);
      expect(box.max.y).toBeCloseTo(GROUND_TOP + 44);
      runUntilHeartLost(walker, 2);
      expect(walker.hearts).toBe(2);
    });

    it('drops onto a lower shelf when there is one', () => {
      const layout = shelfCourse(true, true)();
      expect(icicleFloors(layout)).toEqual([LOW_SHELF]);
      const run = startRun(layout);
      runFor(run, 4);
      expect(icicleBoxNow(run, 0).min.y).toBe(LOW_SHELF);
    });

    it('lets the dog run under a hanging one, has no eave, and hangs again after a respawn', () => {
      const walker = startRun(shelfCourse(false)());
      runFor(walker, 6);
      expect(walker.hearts).toBe(3);
      // No eave: nothing solid but the shelf itself.
      expect(walker.fixedSolids).toHaveLength(solidsOf(walker.layout).length);
      const dropped = startRun(shelfCourse(true)());
      while (dropped.dog.body.center.x < 900) update(dropped, { jump: false }, FRAME);
      expect(dropped.icicleDrops[0]!.drop).toBeGreaterThan(0);
      placeDogAt(dropped, 400);
      expect(dropped.icicleDrops[0]!.drop).toBe(0);
    });
  });

  it('leaves a hanging icicle for the dog to run under, and a jump there hits it', () => {
    const walker = startRun(icicleCourse(false)());
    runFor(walker, 6);
    expect(walker.hearts).toBe(3);
    const jumper = startRun(icicleCourse(false)());
    while (jumper.dog.body.center.x < 900 - 60) update(jumper, { jump: false }, FRAME);
    tap(jumper);
    runUntilHeartLost(jumper, 2);
    expect(jumper.hearts).toBe(2);
  });
});

describe('a heart to catch', () => {
  const heartCourse = () => flatCourse(50_000, { hearts: [{ x: 1_000, y: GROUND_TOP + 40 }] });

  it('gives back one lost heart, once', () => {
    const run = startRun(heartCourse());
    run.hearts = 1;
    while (!run.events.includes('heart') && run.dog.body.center.x < 2_000) update(run, { jump: false }, FRAME);
    expect(run.hearts).toBe(2);
    // Caught is caught, also after going back to before it.
    placeDogAt(run, 500);
    runFor(run, 5);
    expect(run.dog.body.center.x).toBeGreaterThan(1_200);
    expect(run.hearts).toBe(2);
  });

  it('stays where it is while no heart is missing', () => {
    const run = startRun(heartCourse());
    runFor(run, 7);
    expect(run.dog.body.center.x).toBeGreaterThan(1_200);
    expect(run.hearts).toBe(3);
    expect(run.heartsTaken).toEqual([false]);
  });
});
