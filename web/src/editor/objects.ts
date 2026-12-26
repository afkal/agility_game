// The things the course editor lets you pick, drag, remove and place by
// hand: where each one is (for picking and outlining) and what a new one
// looks like.

import { GROUND_TOP, RING_CENTER_HEIGHT, RING_INNER_RADIUS, SNOWMAN_HEIGHT, SNOWMAN_WIDTH } from '../../shared/constants.ts';
import type { CourseLayout, FallingIcicle } from '../../shared/course.ts';
import { hurdleBox, snowPileParts } from '../../shared/course.ts';
import type { EditableList } from '../../shared/courseData.ts';
import { fallingIcicleBox, icicleFloors } from '../../shared/game.ts';

/** A box in world coordinates (y up). */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ItemAt {
  list: EditableList;
  index: number;
}

/** Lists in the order they are picked from: small things on top of big ones. */
const PICK_ORDER: EditableList[] = ['cookies', 'powerUps', 'fallingIcicles', 'hurdles', 'rings', 'snowmen', 'branches', 'springs', 'crumbles', 'snowPiles', 'tables'];

/** Names for the editor's buttons. */
export const LIST_NAMES: Record<EditableList, string> = {
  cookies: 'Treat',
  powerUps: 'Power-up',
  branches: 'Branch',
  hurdles: 'Hurdle',
  snowmen: 'Snowman',
  rings: 'Ring',
  snowPiles: 'Snow pile',
  tables: 'Gift box',
  springs: 'Spring',
  crumbles: 'Crumbling branch',
  fallingIcicles: 'Icicle',
};

export function boxOf(layout: CourseLayout, list: EditableList, index: number): Box | null {
  const item = (layout as unknown as Record<string, unknown[] | undefined>)[list]?.[index] as Record<string, number> | number | undefined;
  if (item === undefined) return null;
  const around = (x: number, y: number, r: number) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
  switch (list) {
    case 'cookies': {
      const treat = item as Record<string, number>;
      // A prize bone is drawn bigger.
      return around(treat.x!, treat.y!, (treat.value ?? 1) > 1 ? 36 : 26);
    }
    case 'powerUps':
      return around((item as Record<string, number>).x!, (item as Record<string, number>).y!, 40);
    case 'branches':
    case 'springs':
    case 'crumbles': {
      const b = item as Record<string, number>;
      return { x0: b.x0!, y0: b.top! - 26, x1: b.x1!, y1: b.top! + 8 };
    }
    case 'hurdles': {
      const box = hurdleBox(item as number);
      return { x0: box.min.x - 10, y0: box.min.y, x1: box.max.x + 10, y1: box.max.y };
    }
    case 'rings':
      return around(item as number, GROUND_TOP + RING_CENTER_HEIGHT, RING_INNER_RADIUS + 14);
    case 'snowmen': {
      const s = item as Record<string, number>;
      return { x0: s.x!, y0: s.base!, x1: s.x! + SNOWMAN_WIDTH, y1: s.base! + SNOWMAN_HEIGHT };
    }
    case 'snowPiles': {
      const parts = snowPileParts(item as unknown as { x0: number });
      return { x0: (item as Record<string, number>).x0!, y0: GROUND_TOP, x1: parts.x1, y1: parts.top.max.y };
    }
    case 'tables': {
      const t = item as Record<string, number>;
      return { x0: t.x0!, y0: GROUND_TOP, x1: t.x1!, y1: t.top! };
    }
    case 'fallingIcicles': {
      const box = fallingIcicleBox(item as unknown as FallingIcicle, 0, icicleFloors(layout)[index] ?? GROUND_TOP);
      return { x0: box.min.x - 12, y0: box.min.y, x1: box.max.x + 12, y1: box.max.y + 10 };
    }
  }
}

/** The editable thing under a world point, if any. */
export function itemAt(layout: CourseLayout, x: number, y: number): ItemAt | null {
  for (const list of PICK_ORDER) {
    const items = (layout as unknown as Record<string, unknown[] | undefined>)[list] ?? [];
    for (let index = items.length - 1; index >= 0; index--) {
      const box = boxOf(layout, list, index);
      if (box && x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) return { list, index };
    }
  }
  return null;
}

/**
 * A new item for `list` at a world point, with x measured from `pieceX0` (as
 * overrides.add stores it). An icicle placed under a shelf hangs from the
 * lowest shelf above the point; one placed with no shelf above hangs from an
 * eave over the snow.
 */
export function newItem(list: EditableList, x: number, y: number, pieceX0: number, layout?: CourseLayout): Record<string, unknown> {
  const dx = Math.round(x - pieceX0);
  const up = Math.round(Math.max(y, GROUND_TOP));
  switch (list) {
    case 'cookies':
      return { x: dx, y: Math.max(up, GROUND_TOP + 40) };
    case 'powerUps':
      return { x: dx, y: Math.max(up, GROUND_TOP + 60), kind: 'turbo' };
    case 'springs':
      return { x0: dx - 80, x1: dx + 80, top: Math.max(up, GROUND_TOP + 40) };
    case 'crumbles':
      return { x0: dx - 100, x1: dx + 100, top: Math.max(up, GROUND_TOP + 100) };
    case 'branches':
      return { x0: dx - 110, x1: dx + 110, top: Math.max(up, GROUND_TOP + 100) };
    case 'hurdles':
    case 'rings':
      return { x: dx };
    case 'snowmen':
      return { x: dx - SNOWMAN_WIDTH / 2, base: up };
    case 'snowPiles':
      return { x0: dx };
    case 'tables':
      return { x0: dx - 100, x1: dx + 100, top: Math.max(up, GROUND_TOP + 80) };
    case 'fallingIcicles': {
      const shelves = layout ? [...layout.branches, ...(layout.springs ?? []), ...(layout.crumbles ?? [])] : [];
      const above = shelves.filter((b) => x >= b.x0 && x <= b.x1 && b.top > y).map((b) => b.top);
      return above.length > 0 ? { x: dx, drops: true, top: Math.min(...above) } : { x: dx, drops: true };
    }
  }
}
