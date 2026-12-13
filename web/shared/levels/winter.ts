// The Winter Course: one long test course in the new game at /game/. Its
// results are not saved yet: it has its own points and stars, shown on the
// finish screen.
//
// It mixes the calendar's best obstacles with stretches that have an upper
// route of branches above the ground, with more treats up there. The ground
// route can always be finished on its own. Flips are switched on by its
// rules, and three power-ups wait along the ground route: a turbo before a
// long, easy stretch, a magnet before a stretch rich in treats, a shield
// before the elf's snowball, and a triple jump before treats up in the sky.

import { Builder } from '../builder.ts';
import type { CourseLayout } from '../course.ts';
import { doorSpeed } from './speed.ts';

/** About the speed of the calendar's last week. */
export const WINTER_SPEED = doorSpeed(20);

export function winterCourse(): CourseLayout {
  const b = new Builder(100, WINTER_SPEED);
  b.flat(900, true);
  b.hurdle();
  b.flat(300, true);
  b.branches('ladder');
  b.flat(300, true);
  b.ring();
  b.flat(300, true);
  b.seesaw('branch');
  b.snowman();
  b.flat(300, true);
  b.auroraArc('branch');
  b.tunnelThenHurdle();
  b.flat(300, true);
  b.splitRoute(() => {
    b.flat(300, true);
    b.hurdle();
    b.flat(400, true);
    b.snowman();
    b.flat(700, true);
  });
  b.flat(300, true);
  b.checkpoint();
  b.dogWalk(['gift', 'pair']);
  b.flat(300, true);
  b.giftMountain();
  b.flat(300, true);
  b.snowballs([220, 480]);
  b.wideGap();
  b.flat(400, true);
  b.icePatch(350);
  b.flat(300, true);
  b.checkpoint();
  // Turbo: about four seconds of extra speed over a long stretch with nothing to jump.
  b.powerUp('turbo');
  b.flat(2600, true);
  b.aframe();
  b.flat(300, true);
  b.branches('climb');
  b.reindeer(130);
  b.flat(300, true);
  b.weave();
  b.snowman();
  b.powerUp('magnet');
  b.splitRoute(() => {
    b.flat(300, true);
    b.snowballs([300]);
    b.flat(600, true);
  }, 'high');
  b.flat(300, true);
  b.auroraArc('seesaw');
  b.powerUp('shield');
  b.elfThrow();
  b.flat(300, true);
  b.checkpoint();
  b.floatingTunnel();
  b.flat(300, true);
  b.icicleRow([false, true, false]);
  b.flat(300, true);
  b.giftMountain();
  b.ring();
  b.flat(300, true);
  b.snowPile();
  b.hurdle();
  b.flat(300, true);
  // Triple jump: treats up in the sky over easy ground, for eight seconds.
  b.powerUp('tripleJump');
  b.sky(1800);
  b.flat(600, false);
  b.splitRoute(() => {
    b.flat(400, true);
    b.icePatch(300);
    b.flat(600, true);
  });
  b.flat(300, true);
  b.auroraArc('branch');
  b.flat(600, true);
  b.finish();
  return b.build();
}
