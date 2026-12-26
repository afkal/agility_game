// The last doors before Christmas:
//
//   22  Revontulet: under the northern lights, high arcs of cookies reached
//       by the second jump from spruce branches and seesaws
//   23  Aatonaatto: the hardest course, everything so far close together,
//       with three rooftop runs across alleys, over chimneys and snowmen
//   24  Jouluaatto: a festive run through the village with every obstacle
//       once, to Santa's house at the finish

import { Builder } from '../builder.ts';
import type { CourseLayout } from '../course.ts';
import { doorSpeed } from './speed.ts';

export function door22(): CourseLayout {
  const b = new Builder(22, doorSpeed(22));
  b.flat(900, true);
  b.auroraArc('branch');
  b.hurdle();
  b.flat(300, true);
  b.ring();
  b.flat(300, true);
  b.auroraArc('seesaw');
  b.snowman();
  b.flat(300, true);
  b.dogWalk(['gift', 'pair']);
  b.auroraArc('branch');
  b.gap(120);
  b.flat(400, true);
  b.elfThrow();
  b.flat(300, true);
  b.branches('ladder');
  b.reindeer(90);
  b.flat(300, true);
  b.checkpoint();
  b.auroraArc('seesaw');
  b.icePatch(350);
  b.flat(300, true);
  b.auroraArc('branch');
  b.reindeer(170);
  b.ring();
  b.flat(300, true);
  b.snowballs([220, 480]);
  b.wideGap();
  b.flat(400, true);
  b.auroraArc('branch');
  b.snowPile();
  b.hurdle();
  b.flat(300, true);
  b.auroraArc('seesaw');
  b.weave();
  b.snowman();
  b.flat(300, true);
  b.checkpoint();
  b.branches('climb');
  b.auroraArc('branch');
  b.tunnelThenHurdle();
  b.flat(300, true);
  b.auroraArc('seesaw');
  b.reindeer(130);
  b.flat(300, true);
  b.dogWalk(['pair', 'gift', 'pair'], 1400);
  b.auroraArc('branch');
  b.ring();
  b.flat(300, true);
  b.skyCookies(600);
  b.auroraArc('seesaw');
  b.flat(300, true);
  b.auroraArc('branch');
  b.hurdle();
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door23(): CourseLayout {
  const b = new Builder(23, doorSpeed(23));
  b.flat(900, true);
  b.hurdle();
  b.snowman();
  b.flat(300, true);
  b.elfThrow(550);
  b.reindeer(210);
  b.ring();
  b.flat(300, true);
  b.roofs([
    { width: 300, height: 110 },
    { alley: 130, width: 260, height: 200, on: 'chimney' },
    { alley: 140, width: 320, height: 150, on: 'snowman' },
    { alley: 150, width: 280, height: 250 },
    { alley: 120, width: 300, height: 180, on: 'chimney' },
  ]);
  b.icePatch(400, 'snowman');
  b.flat(300, true);
  b.snowballs([200, 420, 640]);
  b.wideGap();
  b.flat(400, true);
  b.reindeer(70);
  b.reindeer(150);
  b.elfThrow(600);
  b.hurdle();
  b.flat(300, true);
  b.gust(() => {
    b.gap(110);
    b.flat(400, true);
    b.ring();
    b.hurdle();
    b.flat(300, true);
  });
  b.icicleRow([true, false, true, false]);
  b.flat(300, true);
  b.checkpoint();
  b.roofs([
    { width: 280, height: 120 },
    { alley: 120, width: 240, height: 230 },
    { alley: 150, width: 300, height: 330, on: 'snowman' },
    { alley: 170, width: 260, height: 230, on: 'chimney' },
    { alley: 140, width: 300, height: 300 },
    { alley: 200, width: 300, height: 160 },
  ]);
  b.reindeer(190);
  b.flat(300, true);
  b.snowman();
  b.flat(300, true);
  b.weave();
  b.elfThrow(550);
  b.elfThrow(700);
  b.ring();
  b.flat(300, true);
  b.dogWalk(['pair', 'gift', 'pair', 'gift'], 1800);
  b.reindeer(110);
  b.reindeer(170);
  b.flat(300, true);
  b.icePatch(450, 'snowman');
  b.flat(300, true);
  // Before the hardest roofs, and in reach again when they send the dog back to the flag.
  b.checkpoint(true);
  b.roofs([
    { width: 260, height: 130 },
    { alley: 140, width: 300, height: 220, on: 'chimney' },
    { alley: 120, width: 260, height: 300 },
    { alley: 160, width: 340, height: 200, on: 'snowman' },
    { alley: 150, width: 280, height: 280, on: 'chimney' },
    { alley: 180, width: 300, height: 140 },
  ]);
  b.flat(300, true);
  b.gust(() => {
    b.ring();
    b.flat(300, true);
    b.gap(120);
    b.flat(400, true);
    b.hurdle();
    b.flat(300, true);
  });
  b.flat(300, true);
  b.wideGap();
  b.flat(400, true);
  b.aframe();
  b.reindeer(210);
  b.snowman();
  b.flat(300, true);
  b.elfThrow(600);
  b.ring();
  b.flat(300, true);
  b.snowballs([200, 420]);
  b.hurdle();
  b.flat(300, true);
  b.dogWalk(['gift', 'gift', 'pair'], 1400);
  b.snowman();
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door24(): CourseLayout {
  const b = new Builder(24, doorSpeed(24));
  b.flat(1200, true);
  b.hurdle();
  b.flat(600, true);
  b.snowman();
  b.flat(600, true);
  b.gap(110);
  b.flat(600, true);
  b.ring();
  b.flat(600, true);
  b.tunnel();
  b.flat(600, true);
  b.branches('long');
  b.flat(300, true);
  b.table(350, 90);
  b.flat(600, false);
  b.snowballs([240]);
  b.flat(600, true);
  b.checkpoint();
  b.seesaw();
  b.flat(300, true);
  b.icicleRow([false, true, false]);
  b.flat(600, true);
  b.giftMountain();
  b.flat(600, true);
  b.aframe();
  b.flat(600, true);
  b.wideGap();
  b.flat(600, true);
  b.dogWalk(['gift', 'pair']);
  b.flat(300, true);
  b.weave();
  b.flat(300, true);
  b.icePatch(350);
  b.flat(600, true);
  b.checkpoint();
  b.snowPile();
  b.flat(300, true);
  b.elfThrow();
  b.flat(300, true);
  b.reindeer(70);
  b.flat(300, true);
  b.reindeer(150);
  b.flat(300, true);
  b.gust(() => {
    b.hurdle();
    b.flat(300, true);
    b.ring();
    b.flat(300, true);
  });
  b.auroraArc('branch');
  b.flat(300, true);
  b.skyCookies(600);
  b.flat(900, true);
  b.finish();
  return b.build();
}
