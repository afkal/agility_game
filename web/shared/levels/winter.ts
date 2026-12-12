// The Winter Course (Talvirata): one long test course for the next game,
// outside the calendar. It opens from the calendar once all 24 doors are
// cleared, and in test mode before that. Its results are not saved: it has
// its own points and stars, shown on the finish screen.
//
// This first version mixes the calendar's best obstacles. Later phases add
// upper and lower routes, flips and power-ups, switched on by its rules.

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
  b.aframe();
  b.flat(300, true);
  b.branches('climb');
  b.reindeer(130);
  b.flat(300, true);
  b.weave();
  b.snowman();
  b.flat(300, true);
  b.auroraArc('seesaw');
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
  b.auroraArc('branch');
  b.flat(600, true);
  b.finish();
  return b.build();
}
