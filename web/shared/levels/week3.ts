// The third week's doors. Each brings in one new thing, mixed with the first
// two weeks' obstacles:
//
//   15  Puomi: dog walks with gift boxes to jump, alone or in pairs; a bump
//       knocks the dog off the plank, costing cookies, not hearts
//   16  Pujottelu: weave poles the dog winds through by itself
//   17  Liukas jää: ice the dog slides on, and snow piles with an icy slide
//   18  Lumisota: elves by the course and far back in the landscape throw
//       volleys of snowballs that land ahead as lumps to jump; some come
//       down just as the dog arrives, so the jump has to wait for them
//   19  Porot: reindeer running towards the dog, each at its own speed, to
//       jump over at the right moment
//   20  Lumimyrsky: thick snow and fog, and gusts that shorten jumps
//   21  Talvipäivänseisaus: the longest night, by headlamp, with the week's
//       obstacles mixed

import { Builder } from '../builder.ts';
import type { CourseLayout } from '../course.ts';
import { doorSpeed } from './speed.ts';

export function door15(): CourseLayout {
  const b = new Builder(15, doorSpeed(15));
  b.flat(900, true);
  b.dogWalk(['gift']);
  b.hurdle();
  b.flat(300, true);
  b.ring();
  b.snowman();
  b.flat(300, true);
  b.dogWalk(['pair']);
  b.snowballs([220]);
  b.flat(300, true);
  b.checkpoint();
  b.dogWalk(['gift', 'pair']);
  b.gap(120);
  b.flat(400, true);
  b.seesaw();
  b.flat(300, true);
  b.ring();
  b.hurdle();
  b.flat(300, true);
  b.tunnel();
  b.dogWalk(['pair', 'gift']);
  b.checkpoint();
  b.wideGap();
  b.flat(400, true);
  b.table(350, 90);
  b.flat(300, false);
  b.dogWalk(['gift', 'pair', 'gift'], 1700, true);
  b.snowman();
  b.flat(300, true);
  b.ring();
  b.snowballs([200, 460]);
  b.flat(300, true);
  b.checkpoint();
  b.aframe();
  b.flat(300, true);
  b.dogWalk(['pair', 'gift', 'pair'], 1700, true);
  b.hurdle();
  b.ring();
  b.flat(300, true);
  b.branches();
  b.snowman();
  b.flat(300, true);
  b.dogWalk(['gift', 'gift', 'pair', 'gift'], 2100, true);
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door16(): CourseLayout {
  const b = new Builder(16, doorSpeed(16));
  b.flat(900, true);
  b.weave();
  b.hurdle();
  b.flat(300, true);
  b.ring();
  b.snowman();
  b.flat(300, true);
  b.weave(10);
  b.gap(120);
  b.flat(400, true);
  b.checkpoint();
  b.dogWalk(['gift', 'pair']);
  b.weave();
  b.snowballs([220, 480]);
  b.ring();
  b.flat(300, true);
  b.seesaw('branch');
  b.flat(300, true);
  b.weave(14);
  b.wideGap();
  b.flat(400, true);
  b.checkpoint();
  b.tunnelThenHurdle();
  b.weave();
  b.snowman();
  b.flat(300, true);
  b.icicleRow([false, true, false]);
  b.flat(300, true);
  b.weave(10);
  b.ring();
  b.hurdle();
  b.flat(300, true);
  b.giftMountain();
  b.flat(300, true);
  b.checkpoint();
  b.weave(16);
  b.dogWalk(['pair', 'gift']);
  b.snowman();
  b.flat(300, true);
  b.ring();
  b.gap(130);
  b.flat(400, true);
  b.aframe();
  b.weave();
  b.snowballs([220]);
  b.hurdle();
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door17(): CourseLayout {
  const b = new Builder(17, doorSpeed(17));
  b.flat(900, true);
  b.icePatch(300, 'none');
  b.hurdle();
  b.flat(300, true);
  b.ring();
  b.flat(300, true);
  b.icePatch(350);
  b.flat(300, true);
  b.snowPile();
  b.snowman();
  b.flat(300, true);
  b.checkpoint();
  b.icePatch(400, 'snowman');
  b.flat(300, true);
  b.gap(120);
  b.flat(400, true);
  b.dogWalk(['gift', 'pair']);
  b.icePatch(350);
  b.flat(300, true);
  b.snowPile();
  b.ring();
  b.flat(300, true);
  b.checkpoint();
  b.weave();
  b.icePatch(450);
  b.flat(300, true);
  b.snowballs([220]);
  b.seesaw();
  b.flat(300, true);
  b.snowPile();
  b.hurdle();
  b.flat(300, true);
  b.icePatch(400, 'snowman');
  b.flat(300, true);
  b.checkpoint();
  b.wideGap();
  b.flat(400, true);
  b.snowPile();
  b.icePatch(350);
  b.ring();
  b.flat(300, true);
  b.icePatch(450, 'snowman');
  b.flat(300, true);
  b.snowPile();
  b.flat(300, true);
  b.icePatch(300);
  b.flat(300, true);
  b.ring();
  b.reindeer(90);
  b.flat(300, true);
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door18(): CourseLayout {
  const b = new Builder(18, doorSpeed(18));
  b.flat(900, true);
  b.elfThrow();
  b.hurdle();
  b.flat(300, true);
  b.elfVolley(2);
  b.ring();
  b.flat(300, true);
  b.elfVolley(2, true);
  b.snowman();
  b.flat(300, true);
  b.elfVolley(3, false, [1]);
  b.flat(300, true);
  b.checkpoint();
  b.dogWalk(['gift', 'pair']);
  b.elfVolley(2, true, [1]);
  b.icePatch(350);
  b.flat(300, true);
  b.elfVolley(3);
  b.gap(120);
  b.flat(400, true);
  b.snowballs([220]);
  b.elfVolley(2, false, [0]);
  b.ring();
  b.flat(300, true);
  b.elfVolley(3, true, [2]);
  b.flat(300, true);
  b.checkpoint();
  b.weave();
  b.elfVolley(3, false, [0, 2]);
  b.snowman();
  b.flat(300, true);
  b.snowPile();
  b.elfVolley(2, true);
  b.hurdle();
  b.flat(300, true);
  b.seesaw();
  b.flat(300, true);
  b.elfVolley(4, false, [1, 3]);
  b.flat(300, true);
  b.wideGap();
  b.flat(400, true);
  b.checkpoint();
  b.elfVolley(3, true, [1]);
  b.ring();
  b.flat(300, true);
  b.tunnel();
  b.elfVolley(2, false, [1]);
  b.snowballs([200, 460]);
  b.hurdle();
  b.flat(300, true);
  b.elfVolley(4, true, [0, 2]);
  b.elfVolley(3, false, [1, 2]);
  b.snowman();
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door19(): CourseLayout {
  const b = new Builder(19, doorSpeed(19));
  b.flat(900, true);
  b.reindeer(170);
  b.hurdle();
  b.flat(300, true);
  b.reindeer(130);
  b.ring();
  b.flat(300, true);
  b.reindeer(210);
  b.reindeer(70);
  b.snowman();
  b.flat(300, true);
  b.checkpoint();
  b.dogWalk(['pair', 'gift']);
  b.reindeer(150);
  b.reindeer(190);
  b.flat(300, true);
  b.reindeer(110);
  b.flat(300, true);
  b.gap(120);
  b.flat(400, true);
  b.elfThrow();
  b.reindeer(90);
  b.reindeer(170);
  b.reindeer(130);
  b.flat(300, true);
  b.checkpoint();
  b.icePatch(350);
  b.reindeer(210);
  b.ring();
  b.flat(300, true);
  b.weave();
  b.reindeer(70);
  b.reindeer(150);
  b.snowballs([220]);
  b.flat(300, true);
  b.wideGap();
  b.flat(400, true);
  b.reindeer(190);
  b.reindeer(110);
  b.reindeer(90);
  b.flat(300, true);
  b.checkpoint();
  b.snowPile();
  b.reindeer(170);
  b.reindeer(130);
  b.hurdle();
  b.flat(300, true);
  b.reindeer(210);
  b.reindeer(70);
  b.reindeer(150);
  b.flat(300, true);
  b.ring();
  b.reindeer(190);
  b.flat(300, true);
  b.reindeer(110);
  b.elfThrow();
  b.hurdle();
  b.flat(300, true);
  b.dogWalk(['gift', 'pair']);
  b.reindeer(90);
  b.reindeer(170);
  b.flat(300, true);
  b.seesaw();
  b.flat(300, true);
  b.reindeer(130);
  b.reindeer(210);
  b.ring();
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door20(): CourseLayout {
  const b = new Builder(20, doorSpeed(20));
  b.flat(900, true);
  b.gust(() => {
    b.hurdle();
    b.flat(300, true);
    b.ring();
    b.flat(300, true);
  });
  b.snowman();
  b.flat(300, true);
  b.gust(() => {
    b.gap(110);
    b.flat(400, true);
    b.hurdle();
  });
  b.flat(300, true);
  b.checkpoint();
  b.dogWalk(['gift', 'pair']);
  b.gust(() => {
    b.ring();
    b.flat(300, true);
    b.hurdle();
    b.flat(300, true);
  });
  b.reindeer(70);
  b.reindeer(150);
  b.flat(300, true);
  b.gust(() => {
    b.gap(120);
    b.flat(400, true);
    b.ring();
    b.flat(300, true);
  });
  b.checkpoint();
  b.elfThrow();
  b.icePatch(350);
  b.flat(300, true);
  b.gust(() => {
    b.hurdle();
    b.ring();
    b.flat(300, true);
    b.gap(110);
    b.flat(400, true);
  });
  b.weave();
  b.snowman();
  b.flat(300, true);
  b.wideGap();
  b.flat(400, true);
  b.gust(() => {
    b.ring();
    b.hurdle();
    b.flat(300, true);
  });
  b.checkpoint();
  b.snowPile();
  b.snowballs([220]);
  b.flat(300, true);
  b.gust(() => {
    b.gap(120);
    b.flat(400, true);
    b.hurdle();
    b.flat(300, true);
    b.ring();
    b.flat(300, true);
  });
  b.reindeer(190);
  b.flat(300, true);
  b.dogWalk(['pair', 'gift']);
  b.gust(() => {
    b.hurdle();
    b.flat(300, true);
    b.ring();
    b.flat(300, true);
  });
  b.elfThrow();
  b.snowman();
  b.flat(300, true);
  b.gust(() => {
    b.gap(110);
    b.flat(400, true);
    b.ring();
    b.flat(300, true);
  });
  b.reindeer(110);
  b.icePatch(300);
  b.flat(300, true);
  b.gust(() => {
    b.hurdle();
    b.flat(300, true);
    b.gap(120);
    b.flat(400, true);
  });
  b.seesaw();
  b.flat(300, true);
  b.weave();
  b.gust(() => {
    b.ring();
    b.flat(300, true);
    b.hurdle();
    b.flat(300, true);
  });
  b.snowPile();
  b.reindeer(90);
  b.flat(300, true);
  b.tunnel();
  b.gust(() => {
    b.hurdle();
    b.ring();
    b.flat(300, true);
  });
  b.flat(500, true);
  b.finish();
  return b.build();
}

export function door21(): CourseLayout {
  const b = new Builder(21, doorSpeed(21));
  b.flat(900, true);
  b.hurdle();
  b.flat(300, true);
  b.dogWalk(['gift', 'pair']);
  b.reindeer(170);
  b.reindeer(130);
  b.flat(300, true);
  b.icePatch(350);
  b.flat(300, true);
  b.checkpoint();
  b.elfThrow();
  b.ring();
  b.flat(300, true);
  b.weave();
  b.snowman();
  b.flat(300, true);
  b.gust(() => {
    b.gap(110);
    b.flat(400, true);
    b.hurdle();
    b.flat(300, true);
  });
  b.snowPile();
  b.reindeer(210);
  b.flat(300, true);
  b.checkpoint();
  b.dogWalk(['pair', 'gift', 'pair'], 1400);
  b.elfThrow(600);
  b.reindeer(70);
  b.snowballs([220]);
  b.flat(300, true);
  b.wideGap();
  b.flat(400, true);
  b.icePatch(400, 'snowman');
  b.flat(300, true);
  b.seesaw();
  b.flat(300, true);
  b.checkpoint();
  b.reindeer(150);
  b.elfThrow();
  b.reindeer(190);
  b.flat(300, true);
  b.dogWalk(['gift', 'gift', 'pair'], 1400);
  b.ring();
  b.flat(300, true);
  b.snowPile();
  b.hurdle();
  b.flat(300, true);
  b.weave(10);
  b.elfThrow(600);
  b.reindeer(110);
  b.flat(300, true);
  b.icePatch(350);
  b.flat(300, true);
  b.reindeer(90);
  b.ring();
  b.flat(300, true);
  b.gust(() => {
    b.hurdle();
    b.flat(300, true);
    b.gap(110);
    b.flat(400, true);
  });
  b.elfThrow();
  b.snowman();
  b.flat(500, true);
  b.finish();
  return b.build();
}
