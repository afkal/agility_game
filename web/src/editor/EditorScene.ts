// The course editor's view: the course drawn with the game's own art, with a
// free camera (drag to pan, wheel to zoom), the pieces' outlines and names,
// height rulers, and the checking bot's findings on top.

import Phaser from 'phaser';
import { GROUND_TOP } from '../../shared/constants.ts';
import type { CourseLayout } from '../../shared/course.ts';
import { seesawRamp } from '../../shared/course.ts';
import type { PieceSpan } from '../../shared/courseData.ts';
import { fallingIcicleBox, icicleFloors, newGame, seesawTip } from '../../shared/game.ts';
import type { Mood, Treat } from '../../shared/levels/registry.ts';
import type { Difficulty, LevelReport } from '../../tools/level/check.ts';
import * as art from '../game/art.ts';
import { drawCourse, makeTreatTexture } from '../game/courseView.ts';
import type { EditableList } from '../../shared/courseData.ts';
import type { Arc, ArcKind } from './arcs.ts';
import { type ItemAt, boxOf, itemAt } from './objects.ts';
import { type Mark, MARK_COLORS } from './taps.ts';

export interface EditorView {
  layout: CourseLayout;
  pieces: PieceSpan[];
  mood: Mood | undefined;
  /** A tall course, drawn wintry (no baubles, lakes). */
  tall: boolean;
  treat: Treat | undefined;
  selected: number | null;
  locked: boolean[];
  /** The bot's report, once it is in; null while it runs or after a change. */
  report: LevelReport | null;
  /** The object picked by hand, outlined. */
  selectedItem: ItemAt | null;
  /** Jump arcs from a chosen point, and that point. */
  arcs: Arc[];
  arcFrom: { x: number; y: number } | null;
  /** Where the dog went in the last test play. */
  path: { x: number; y: number }[];
  /** Taps in the last test play, and the jumps they fired. */
  marks: Mark[];
  /** A kind of object waiting to be placed with the next click. */
  placing: EditableList | null;
}

const ARC_COLORS: Record<ArcKind, number> = { single: 0xffffff, double: 0x7cd8ff, triple: 0x6ff09a };
/** Hand moves snap to this many pixels. */
const SNAP = 5;

/** Heights above the snow where the 2nd, 3rd and 4th screen of a climb begin. */
const SCREENS = [700, 1500, 2300];
/** How far up the piece outlines reach. */
const OUTLINE_TOP = 2600;
const DIFFICULTY_COLORS: Record<Difficulty, number> = { easy: 0x3fb56b, medium: 0xe8c547, hard: 0xf0883e, tight: 0xe5484d };
const SKIES: Record<Mood, number> = {
  finnish: art.FINNISH_SKY,
  lucia: art.DUSK_SKY,
  blizzard: art.BLIZZARD_SKY,
  solstice: art.NIGHT_SKY,
  aurora: art.AURORA_SKY,
  village: art.DUSK_SKY,
  christmas: art.SKY,
};

export class EditorScene extends Phaser.Scene {
  /** Called with a piece's index when the user clicks on it, or null for empty space. */
  onSelect: (index: number | null) => void = () => {};
  /** An object was clicked (it is selected) or dragged by (dx, dy), world y up. */
  onSelectItem: (item: ItemAt) => void = () => {};
  onMoveItem: (item: ItemAt, dx: number, dy: number) => void = () => {};
  /** A click while placing, or an alt-click for jump arcs; world coordinates, y up. */
  onPlace: (list: EditableList, x: number, y: number) => void = () => {};
  onArcs: (x: number, y: number) => void = () => {};
  private ghost: Phaser.GameObjects.Graphics | null = null;
  private view: EditorView | null = null;
  private treat: Treat | undefined | null = null;
  private ready = false;
  private pending: EditorView | null = null;

  constructor() {
    super({ key: 'editor' });
  }

  create(): void {
    this.ready = true;
    const camera = this.cameras.main;
    camera.setZoom(0.5);
    this.scale.on('resize', (size: Phaser.Structs.Size) => camera.setSize(size.width, size.height));

    // Drag empty space to pan, drag an object to move it; a click picks a piece or an object.
    // Alt-click shows jump arcs from the point; while placing, a click places.
    const world = (p: Phaser.Input.Pointer) => {
      const w = camera.getWorldPoint(p.x, p.y);
      return { x: w.x, y: art.sy(0) - w.y };
    };
    let down: { x: number; y: number; scrollX: number; scrollY: number; item: ItemAt | null; at: { x: number; y: number } } | null = null;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const at = world(p);
      down = null;
      if (!this.view) return;
      if ((p.event as MouseEvent).altKey) return this.onArcs(at.x, at.y);
      if (this.view.placing) return this.onPlace(this.view.placing, at.x, at.y);
      down = { x: p.x, y: p.y, scrollX: camera.scrollX, scrollY: camera.scrollY, item: itemAt(this.view.layout, at.x, at.y), at };
    });
    const snapped = (p: Phaser.Input.Pointer) => {
      const at = world(p);
      return { dx: Math.round((at.x - down!.at.x) / SNAP) * SNAP, dy: Math.round((at.y - down!.at.y) / SNAP) * SNAP };
    };
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!down || !p.isDown || !this.view) return;
      if (!down.item) {
        camera.setScroll(down.scrollX - (p.x - down.x) / camera.zoom, down.scrollY - (p.y - down.y) / camera.zoom);
        return;
      }
      const box = boxOf(this.view.layout, down.item.list, down.item.index);
      if (!box || !this.ghost) return;
      const { dx, dy } = snapped(p);
      this.ghost.clear().lineStyle(3, 0xffe066, 1);
      this.ghost.strokeRect(box.x0 + dx, art.sy(box.y1 + dy), box.x1 - box.x0, box.y1 - box.y0);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!down || !this.view) return;
      const click = Math.hypot(p.x - down.x, p.y - down.y) < 5;
      if (down.item) {
        const { dx, dy } = snapped(p);
        if (click || (dx === 0 && dy === 0)) this.onSelectItem(down.item);
        else this.onMoveItem(down.item, dx, dy);
      } else if (click) {
        const index = this.view.pieces.findIndex((piece) => down!.at.x >= piece.x0 && down!.at.x < piece.x1);
        this.onSelect(index >= 0 ? index : null);
      }
      down = null;
      this.ghost?.clear();
    });
    // The wheel zooms around the pointer; with shift it pans sideways.
    this.input.on('wheel', (p: Phaser.Input.Pointer, _objects: unknown, dx: number, dy: number) => {
      if (p.event.shiftKey || Math.abs(dx) > Math.abs(dy)) {
        camera.scrollX += (Math.abs(dx) > Math.abs(dy) ? dx : dy) / camera.zoom;
        return;
      }
      const before = camera.getWorldPoint(p.x, p.y);
      camera.setZoom(Phaser.Math.Clamp(camera.zoom * Math.exp(-dy * 0.0015), 0.12, 2));
      camera.preRender();
      const after = camera.getWorldPoint(p.x, p.y);
      camera.scrollX += before.x - after.x;
      camera.scrollY += before.y - after.y;
    });
    // Arrow keys pan a screen's quarter.
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, select, textarea')) return;
      const step = camera.width / camera.zoom / 4;
      if (e.key === 'ArrowLeft') camera.scrollX -= step;
      else if (e.key === 'ArrowRight') camera.scrollX += step;
      else if (e.key === 'ArrowUp') camera.scrollY -= step;
      else if (e.key === 'ArrowDown') camera.scrollY += step;
    });
    this.home(0);
    if (this.pending) this.show(this.pending);
  }

  /** Put the camera at `x` with the snow near the bottom of the view. */
  home(x: number): void {
    const camera = this.cameras.main;
    const width = camera.width / camera.zoom;
    const height = camera.height / camera.zoom;
    // Phaser's scroll is the view's top-left before the zoom is applied around its centre.
    camera.centerOn(x + width / 2 - 200, art.sy(GROUND_TOP) + 160 - height / 2);
  }

  /** Show a stretch of course, keeping the height: all of it if it fits, else from its start. */
  focus(x0: number, x1: number): void {
    const camera = this.cameras.main;
    const width = camera.width / camera.zoom;
    const x = x1 - x0 + 200 < width ? (x0 + x1) / 2 : x0 - 100 + width / 2;
    camera.centerOn(x, camera.midPoint.y);
  }

  show(view: EditorView): void {
    if (!this.ready) {
      this.pending = view;
      return;
    }
    this.view = view;
    this.children.removeAll(true);
    this.cameras.main.setBackgroundColor(SKIES[view.mood ?? 'christmas']);
    if (this.treat !== view.treat) {
      if (this.textures.exists('cookie')) this.textures.remove('cookie');
      makeTreatTexture(this, view.treat);
      this.treat = view.treat;
    }
    const layout = view.layout;
    // Every course in the studio is the new game's, whose branches carry no baubles.
    const course = drawCourse(this, layout, view.mood, { wintry: view.tall, plainBranches: true });
    for (const g of course.chunks) g.setVisible(true);
    // The moving parts, at rest.
    const moving = this.add.graphics().setDepth(2);
    const state = newGame(layout, 300, false);
    layout.seesaws.forEach((x0, i) => {
      const ramp = seesawRamp(x0, seesawTip(state, i));
      art.drawSeesawPlank(moving, ramp.start, ramp.end);
    });
    layout.fallingIcicles.forEach((icicle, i) => {
      const box = fallingIcicleBox(icicle, 0, icicleFloors(layout)[i]!);
      art.drawFallingIcicle(moving, icicle.x, box.max.y, box.min.y);
    });
    for (const x of layout.snowballs) art.drawSnowball(moving, 14, x, art.sy(GROUND_TOP + 14));
    this.drawOverlay(view);
    this.drawHandWork(view);
    this.ghost = this.add.graphics().setDepth(60);
  }

  /** The picked object, jump arcs and the last test play's path. */
  private drawHandWork(view: EditorView): void {
    const g = this.add.graphics().setDepth(50);
    if (view.selectedItem) {
      const box = boxOf(view.layout, view.selectedItem.list, view.selectedItem.index);
      if (box) {
        g.lineStyle(3, 0xffe066, 1);
        g.strokeRect(box.x0 - 4, art.sy(box.y1 + 4), box.x1 - box.x0 + 8, box.y1 - box.y0 + 8);
      }
    }
    for (const arc of view.arcs) {
      g.lineStyle(arc.kind === 'single' ? 3 : 2, ARC_COLORS[arc.kind], arc.kind === 'single' ? 0.95 : 0.7);
      g.beginPath();
      arc.points.forEach((pt, i) => (i === 0 ? g.moveTo(pt.x, art.sy(pt.y)) : g.lineTo(pt.x, art.sy(pt.y))));
      g.strokePath();
    }
    if (view.arcFrom) {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(view.arcFrom.x, art.sy(view.arcFrom.y), 7);
    }
    if (view.path.length > 1) {
      g.lineStyle(4, 0xff6bd6, 0.9);
      g.beginPath();
      view.path.forEach((pt, i) => (i === 0 ? g.moveTo(pt.x, art.sy(pt.y)) : g.lineTo(pt.x, art.sy(pt.y))));
      g.strokePath();
    }
    for (const mark of view.marks) {
      if (mark.kind === 'tap') {
        g.lineStyle(3, MARK_COLORS.tap, 1);
        g.strokeCircle(mark.x, art.sy(mark.y), 11);
      } else {
        g.fillStyle(MARK_COLORS[mark.kind], 1);
        g.fillCircle(mark.x, art.sy(mark.y), 7);
      }
    }
  }

  /** The point in the middle of the view, in world coordinates (y up). */
  middle(): { x: number; y: number } {
    const m = this.cameras.main.midPoint;
    return { x: m.x, y: art.sy(0) - m.y };
  }

  private drawOverlay(view: EditorView): void {
    const { layout, pieces, report } = view;
    const g = this.add.graphics().setDepth(40);
    const x0 = layout.ground[0]![0];
    const x1 = layout.finishX + 600;
    const ground = art.sy(GROUND_TOP);

    // Height rulers: where the next screens begin above the snow.
    SCREENS.forEach((h, i) => {
      g.lineStyle(2, 0xffffff, 0.25);
      for (let x = x0; x < x1; x += 80) g.lineBetween(x, art.sy(GROUND_TOP + h), x + 40, art.sy(GROUND_TOP + h));
      for (let x = x0; x < x1; x += 4000) this.label(x + 20, art.sy(GROUND_TOP + h) - 34, `screen ${i + 2}`, '#ffffffaa', 26);
    });

    pieces.forEach((piece, i) => {
      const selected = view.selected === i;
      if (selected) {
        g.fillStyle(0x7cc4ff, 0.14);
        g.fillRect(piece.x0, art.sy(GROUND_TOP + OUTLINE_TOP), piece.x1 - piece.x0, OUTLINE_TOP);
      }
      g.lineStyle(selected ? 4 : 2, selected ? 0x7cc4ff : 0xffffff, selected ? 0.9 : 0.35);
      g.lineBetween(piece.x0, art.sy(GROUND_TOP + OUTLINE_TOP), piece.x0, ground + 160);
      const lock = view.locked[i] ? ' 🔒' : '';
      this.label(piece.x0 + 12, ground + 18, `${piece.id}${lock}`, selected ? '#7cc4ff' : '#ffffff', 30);
      this.label(piece.x0 + 12, ground + 54, piece.pattern, '#ffffffaa', 22);
      // The difficulty strip.
      const rating = report?.pieces.find((p) => p.id === piece.id);
      g.fillStyle(rating ? DIFFICULTY_COLORS[rating.difficulty] : 0x888888, rating ? 0.95 : 0.4);
      g.fillRect(piece.x0, ground + 90, piece.x1 - piece.x0, 26);
      if (rating) {
        const ms = rating.tightestMs === undefined ? 'no tap' : `${rating.tightestMs} ms`;
        this.label(piece.x0 + 12, ground + 124, `${rating.reachable}/${rating.treats} treats · ${rating.difficulty} ${ms}`, '#ffffff', 22);
        const route = (name: string, f?: { treats: number; difficulty: Difficulty; tightestMs?: number }) =>
          f ? `${name}: ${f.treats} treats, ${f.difficulty}${f.tightestMs === undefined ? '' : ` ${f.tightestMs} ms`}` : '';
        const routes = [route('upper', rating.upper), route('lower', rating.lower)].filter(Boolean).join('   ');
        if (routes) this.label(piece.x0 + 12, art.sy(GROUND_TOP + SCREENS[0]!) + 10, routes, '#ffe9a8', 26);
      }
    });

    // Treats the bot could not reach, ringed in red.
    for (const c of report?.treats.unreachable ?? []) {
      g.lineStyle(5, 0xff3344, 1);
      g.strokeCircle(c.x, art.sy(c.y), 30);
    }
    for (const p of report?.powerUps.filter((p) => !p.reachable) ?? []) {
      const item = layout.powerUps?.find((q) => Math.round(q.x) === p.x);
      if (!item) continue;
      g.lineStyle(5, 0xff3344, 1);
      g.strokeCircle(item.x, art.sy(item.y), 46);
    }
  }

  private label(x: number, y: number, text: string, color: string, size: number): void {
    this.add
      .text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: `${size}px`, color, backgroundColor: '#00000066', padding: { x: 6, y: 2 } })
      .setDepth(41);
  }
}
