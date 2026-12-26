// The course editor (/ratastudio, development server only): build a course
// of the new game from pieces, tune each piece's parameters, re-roll
// unlocked pieces with new seeds, see the checking bot's findings on the
// course, and save the course file into shared/courses/.

import Phaser from 'phaser';
import { type CourseDef, type EditableList, EDITABLE_LISTS, type ItemRefs, type PieceDef, type PieceSpan, buildCourseWithPieces, courseProblems, levelFromCourse } from '../../shared/courseData.ts';
import type { EffectKind } from '../../shared/effects.ts';
import type { CourseLayout } from '../../shared/course.ts';
import { PATTERNS, type ParamSpec, type ParamValue, type Params, type PatternName, type StepDef } from '../../shared/pieces/patterns.ts';
import type { Mood, Treat } from '../../shared/levels/registry.ts';
import type { CheckMode, LevelReport } from '../../tools/level/check.ts';
import { button, el } from '../dom.ts';
import { EditorScene } from './EditorScene.ts';
import { type Arc, jumpArcs } from './arcs.ts';
import { type ItemAt, LIST_NAMES, newItem } from './objects.ts';
import { startGame } from '../game/startGame.ts';
import { ENGLISH } from '../game/texts.ts';
import { doorSpeed } from '../../shared/levels/speed.ts';
import { type LintWarning, lintCourse, lintText } from '../../shared/pieces/lint.ts';
import { type Mark, MARK_LABELS, tapLog } from './taps.ts';
import './editor.css';

const PATTERN_NAMES = Object.keys(PATTERNS) as PatternName[];
/** Patterns that can be a piece of their own. */
const PIECE_PATTERNS = PATTERN_NAMES.filter((name) => !(PATTERNS[name] as { stepOnly?: boolean }).stepOnly);
/** Patterns that can be a step inside `steps` or a route's ground stretch. */
const STEP_PATTERNS = PATTERN_NAMES.filter((name) => name !== 'steps' && name !== 'freeform' && !PATTERNS[name].upperRoute);
const POWER_UPS: EffectKind[] = ['turbo', 'magnet', 'shield', 'tripleJump'];
const MOODS: Mood[] = ['aurora', 'christmas', 'finnish', 'lucia', 'blizzard', 'solstice', 'village'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** How long the course must stay unchanged before the bot checks it again. */
const CHECK_DELAY_MS = 500;
const HISTORY_LIMIT = 200;

/** A value a new parameter starts with: its default, or the simplest valid value. */
function startValue(spec: ParamSpec): ParamValue {
  if ('default' in spec && spec.default !== undefined) return spec.default;
  switch (spec.kind) {
    case 'number':
      return spec.min;
    case 'boolean':
      return false;
    case 'enum':
      return spec.values[0]!;
    case 'numbers':
      return [spec.min];
    case 'enums':
      return [spec.values[0]!];
    case 'booleans':
      return [false];
    case 'steps':
      return [{ pattern: 'flat', params: { length: 600 } }];
  }
}

/** Parameters for a new piece or step: only those without a default, set to simple values. */
function startParams(pattern: PatternName): Params | undefined {
  const params: Params = {};
  for (const [name, spec] of Object.entries(PATTERNS[pattern].params as Record<string, ParamSpec>)) {
    if (!('default' in spec) || spec.default === undefined) params[name] = startValue(spec);
  }
  return Object.keys(params).length > 0 ? params : undefined;
}

function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

function freshId(def: CourseDef, base: string): string {
  const ids = new Set(def.pieces.map((p) => p.id));
  if (!ids.has(base)) return base;
  for (let n = 2; ; n++) if (!ids.has(`${base}-${n}`)) return `${base}-${n}`;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = (await response.json()) as T;
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { body });
  return body;
}

export async function startEditor(root: HTMLElement): Promise<void> {
  document.title = 'Ratastudio';
  const page = el('div', 'editor');
  const top = el('header', 'editor-top');
  const piecesPanel = el('aside', 'editor-pieces');
  const viewHost = el('div', 'editor-view');
  const props = el('aside', 'editor-props');
  const footer = el('footer', 'editor-footer');
  const main = el('div', 'editor-main');
  main.append(piecesPanel, viewHost, props);
  page.append(top, main, footer);
  root.replaceChildren(page);

  const scene = new EditorScene();
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: viewHost,
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    input: { activePointers: 1 },
    scene,
  });

  let ids = await fetchJson<string[]>('/__courses');
  let def: CourseDef = await fetchJson<CourseDef>(`/__courses/${ids[0]}`);
  let saved = JSON.stringify(def);
  let undo: string[] = [];
  let redo: string[] = [];
  let selected: number | null = null;
  let built: { layout: CourseLayout; pieces: PieceSpan[]; items: ItemRefs } | null = null;
  let problems: string[] = [];
  let report: LevelReport | null = null;
  let checking: CheckMode | null = null;
  let checkError = '';
  let worker: Worker | null = null;
  let checkTimer = 0;
  let message = '';
  let selectedItem: ItemAt | null = null;
  let placing: EditableList | null = null;
  let arcFrom: { x: number; y: number } | null = null;
  let arcs: Arc[] = [];
  const arcOptions = { turbo: false, triple: false };
  const play = { invincible: true, slow: false };
  let path: { x: number; y: number }[] = [];
  let marks: Mark[] = [];
  let lint: LintWarning[] = [];

  const unsaved = () => JSON.stringify(def) !== saved;

  /** Make a change to the course, as one step to undo. */
  const change = (edit: (draft: CourseDef) => void) => {
    const before = JSON.stringify(def);
    const draft = JSON.parse(before) as CourseDef;
    edit(draft);
    if (JSON.stringify(draft) === before) return;
    undo.push(before);
    if (undo.length > HISTORY_LIMIT) undo.shift();
    redo = [];
    def = draft;
    selectedItem = null;
    rebuild();
  };

  const restore = (from: string[], to: string[]) => {
    const text = from.pop();
    if (text === undefined) return;
    to.push(JSON.stringify(def));
    def = JSON.parse(text) as CourseDef;
    if (selected !== null && selected >= def.pieces.length) selected = null;
    selectedItem = null;
    rebuild();
  };

  const rebuild = () => {
    problems = courseProblems(def);
    built = null;
    if (problems.length === 0) {
      try {
        built = buildCourseWithPieces(def);
      } catch (error) {
        problems = [error instanceof Error ? error.message : String(error)];
      }
    }
    report = null;
    checkError = '';
    path = [];
    marks = [];
    lint = built ? lintCourse(def, built.layout, built.pieces) : [];
    arcs = built && arcFrom ? jumpArcs(built.layout, doorSpeed(def.speed.door), arcFrom, arcOptions) : [];
    scheduleCheck('quick');
    render();
  };

  const scheduleCheck = (mode: CheckMode) => {
    window.clearTimeout(checkTimer);
    worker?.terminate();
    worker = null;
    checking = null;
    if (!built) return;
    checkTimer = window.setTimeout(() => runCheck(mode), mode === 'quick' ? CHECK_DELAY_MS : 0);
  };

  const runCheck = (mode: CheckMode) => {
    worker?.terminate();
    const current = new Worker(new URL('./check.worker.ts', import.meta.url), { type: 'module' });
    worker = current;
    checking = mode;
    current.onmessage = (event: MessageEvent<{ report?: LevelReport; error?: string }>) => {
      if (worker !== current) return;
      current.terminate();
      worker = null;
      checking = null;
      report = event.data.report ?? null;
      checkError = event.data.error ?? '';
      render();
    };
    current.postMessage({ def, mode });
    render();
  };

  const save = async () => {
    try {
      await fetchJson(`/__courses/${def.id}`, { method: 'POST', body: JSON.stringify(def) });
      saved = JSON.stringify(def);
      if (!ids.includes(def.id)) ids = [...ids, def.id].sort();
      message = `Saved shared/courses/${def.id}.json`;
    } catch (error) {
      const body = (error as { body?: { problems?: string[] } }).body;
      message = `Not saved: ${body?.problems?.join('; ') ?? String(error)}`;
    }
    render();
  };

  const open = async (id: string) => {
    if (unsaved() && !confirm('Discard unsaved changes?')) return render();
    def = await fetchJson<CourseDef>(`/__courses/${id}`);
    saved = JSON.stringify(def);
    undo = [];
    redo = [];
    selected = null;
    message = '';
    rebuild();
    scene.home(built?.layout.startX ?? 0);
  };

  const newCourse = () => {
    const id = prompt('New course id (lowercase letters, digits, dashes):', 'winter-summit');
    if (!id) return;
    if (!ID.test(id) || ids.includes(id)) return alert('That id is not valid or is taken.');
    if (unsaved() && !confirm('Discard unsaved changes?')) return;
    def = {
      id,
      day: 101,
      name: id.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' '),
      speed: { door: 20 },
      mood: 'aurora',
      treat: 'biscuit',
      rules: { tricks: true },
      seed: randomSeed(),
      seedMode: 'piece',
      pieces: [{ id: 'opening', pattern: 'flat', params: { length: 1500 } }],
    };
    saved = '';
    undo = [];
    redo = [];
    selected = 0;
    message = 'New course: save it to create the file.';
    rebuild();
    scene.home(0);
  };

  scene.onSelect = (index) => {
    selected = index;
    selectedItem = null;
    render();
  };

  // ---------------------------------------------------------------------------
  // Objects placed by hand: every move, removal and addition becomes the piece's overrides.

  const refOf = (item: ItemAt) => built?.items[item.list][item.index];
  const pieceIndexOf = (id: string) => def.pieces.findIndex((p) => p.id === id);
  /** Drop empty override parts, so an undone hand edit leaves the file as it was. */
  const tidy = (piece: PieceDef) => {
    const o = piece.overrides;
    if (!o) return;
    if (o.move && Object.keys(o.move).length === 0) delete o.move;
    if (o.remove && o.remove.length === 0) delete o.remove;
    if (o.add && o.add.length === 0) delete o.add;
    if (Object.keys(o).length === 0) delete piece.overrides;
  };
  const shiftFields = (item: Record<string, unknown>, dx: number, dy: number) => {
    for (const f of ['x', 'x0', 'x1']) if (typeof item[f] === 'number') item[f] = (item[f] as number) + dx;
    for (const f of ['y', 'top', 'base']) if (typeof item[f] === 'number') item[f] = (item[f] as number) + dy;
  };

  scene.onSelectItem = (item) => {
    selectedItem = item;
    const ref = refOf(item);
    if (ref) selected = pieceIndexOf(ref.piece);
    render();
  };

  scene.onMoveItem = (item, dx, dy) => {
    const ref = refOf(item);
    if (!ref) return;
    const index = pieceIndexOf(ref.piece);
    change((d) => {
      const piece = d.pieces[index]!;
      const o = (piece.overrides ??= {});
      if (ref.id) {
        const old = o.move?.[ref.id] ?? { dx: 0, dy: 0 };
        const next = { dx: old.dx + dx, dy: old.dy + dy };
        o.move ??= {};
        if (next.dx === 0 && next.dy === 0) delete o.move[ref.id];
        else o.move[ref.id] = next;
      } else if (ref.added !== undefined) {
        shiftFields(o.add![ref.added]!.item, dx, dy);
      }
      tidy(piece);
    });
    selected = index;
    selectedItem = item;
    render();
  };

  const removeItem = (item: ItemAt) => {
    const ref = refOf(item);
    if (!ref) return;
    const index = pieceIndexOf(ref.piece);
    change((d) => {
      const piece = d.pieces[index]!;
      const o = (piece.overrides ??= {});
      if (ref.id) {
        if (o.move) delete o.move[ref.id];
        (o.remove ??= []).push(ref.id);
      } else if (ref.added !== undefined) {
        o.add!.splice(ref.added, 1);
      }
      tidy(piece);
    });
  };

  scene.onPlace = (list, x, y) => {
    if (!built) return;
    // Into the selected piece if the point is in it, else into the piece under the point.
    const span = selected !== null && built.pieces[selected] && x >= built.pieces[selected]!.x0 && x < built.pieces[selected]!.x1 ? selected : built.pieces.findIndex((p) => x >= p.x0 && x < p.x1);
    if (span < 0) return;
    const x0 = built.pieces[span]!.x0;
    const layout = built.layout;
    change((d) => {
      const piece = d.pieces[span]!;
      ((piece.overrides ??= {}).add ??= []).push({ list, item: newItem(list, x, y, x0, layout) });
    });
    selected = span;
    render();
  };

  scene.onArcs = (x, y) => {
    arcFrom = { x, y };
    arcs = built ? jumpArcs(built.layout, doorSpeed(def.speed.door), arcFrom, arcOptions) : [];
    render();
  };

  // ---------------------------------------------------------------------------
  // Test play: the real game in an overlay, from a chosen point.

  const playFromHere = () => {
    if (!built || problems.length > 0) return;
    const startX = arcFrom?.x ?? (selected !== null ? built.pieces[selected]?.x0 : undefined) ?? built.layout.startX;
    const overlay = el('div', 'editor-play');
    page.append(overlay);
    const run: { x: number; y: number }[] = [];
    const log = tapLog();
    const close = () => {
      handle.destroy();
      overlay.remove();
      path = run;
      marks = log.marks;
      render();
    };
    const handle = startGame(overlay, {
      level: levelFromCourse(def),
      dogId: 'elmo',
      outfit: {},
      saveResult: async () => ({ status: 'test-course' }),
      onExit: close,
      exitLabel: 'Back to the editor',
      texts: ENGLISH,
      practice: {
        startX: Math.max(built.layout.startX, Math.round(startX)),
        ...(arcFrom ? { startY: arcFrom.y } : {}),
        invincible: play.invincible,
        timeScale: play.slow ? 0.5 : 1,
        onFrame: (state, pressed) => {
          const b = state.dog.body;
          const last = run.at(-1);
          // A jump back means a lost heart: the path starts again from the flag.
          if (last && b.center.x < last.x - 50) {
            run.length = 0;
            log.clear();
          }
          log.record(state, pressed);
          if (!last || Math.abs(b.center.x - last.x) >= 8 || Math.abs(b.center.y - b.half.y - last.y) >= 8) run.push({ x: b.center.x, y: b.center.y - b.half.y });
        },
      },
    });
    const back = button('editor-play-close', '✕ Back to the editor', close);
    overlay.append(back);
  };

  // ---------------------------------------------------------------------------
  // Drawing the panels.

  const render = () => {
    renderTop();
    renderPieces();
    renderProps();
    renderFooter();
    if (built) {
      scene.show({
        layout: built.layout,
        pieces: built.pieces,
        mood: def.mood,
        tall: Boolean(def.rules?.tall),
        treat: def.treat,
        selected,
        locked: def.pieces.map((p) => Boolean(p.locked)),
        report,
        selectedItem,
        arcs,
        arcFrom,
        path,
        marks,
        placing,
      });
    }
  };

  const check = (label: string, value: boolean, set: (v: boolean) => void) => {
    const box = el('label', 'editor-check');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = value;
    input.addEventListener('change', () => {
      set(input.checked);
      render();
    });
    box.append(input, document.createTextNode(label));
    return box;
  };
  const playButton = () => {
    const b = button('editor-primary', '▶ Play from here', playFromHere);
    b.disabled = !built || problems.length > 0;
    b.title = 'From the arc point (⌥-click), else from the selected piece, else from the start';
    return b;
  };

  const renderTop = () => {
    const picker = el('select');
    for (const id of ids.includes(def.id) ? ids : [...ids, def.id]) {
      const option = el('option', '', id);
      option.value = id;
      option.selected = id === def.id;
      picker.append(option);
    }
    picker.addEventListener('change', () => void open(picker.value));
    const undoButton = button('', 'Undo', () => restore(undo, redo));
    undoButton.disabled = undo.length === 0;
    const redoButton = button('', 'Redo', () => restore(redo, undo));
    redoButton.disabled = redo.length === 0;
    const saveButton = button(unsaved() ? 'editor-primary' : '', unsaved() ? 'Save •' : 'Saved', () => void save());
    const reroll = button('', 'Re-roll unlocked', () =>
      change((d) => {
        for (const p of d.pieces) if (!p.locked) p.seed = randomSeed();
      }),
    );
    reroll.disabled = def.seedMode !== 'piece';
    reroll.title = def.seedMode === 'piece' ? 'New seeds for every unlocked piece' : 'Needs per-piece seeds (course settings)';
    const full = button('', checking === 'full' ? 'Checking…' : 'Full check', () => scheduleCheck('full'));
    full.disabled = !built || checking === 'full';
    top.replaceChildren(
      el('strong', 'editor-title', 'Ratastudio'),
      picker,
      button('', 'New course', newCourse),
      saveButton,
      undoButton,
      redoButton,
      reroll,
      full,
      playButton(),
      check('invincible', play.invincible, (v) => (play.invincible = v)),
      check('slow', play.slow, (v) => (play.slow = v)),
      el('span', 'editor-sep', '|'),
      el('span', 'editor-hint', 'Arcs: ⌥-click'),
      check('turbo', arcOptions.turbo, (v) => {
        arcOptions.turbo = v;
        if (arcFrom) scene.onArcs(arcFrom.x, arcFrom.y);
      }),
      check('triple', arcOptions.triple, (v) => {
        arcOptions.triple = v;
        if (arcFrom) scene.onArcs(arcFrom.x, arcFrom.y);
      }),
      el('span', 'editor-message', message),
    );
  };

  const renderPieces = () => {
    const list = el('ol', 'editor-piece-list');
    def.pieces.forEach((piece, i) => {
      const rating = report?.pieces.find((p) => p.id === piece.id);
      const item = el('li', `editor-piece${selected === i ? ' editor-selected' : ''}`);
      item.append(
        el('span', `editor-dot editor-${rating?.difficulty ?? 'unknown'}`),
        el('span', 'editor-piece-id', piece.id),
        el('span', 'editor-piece-pattern', piece.pattern),
        el('span', 'editor-piece-lock', piece.locked ? '🔒' : lint.some((w) => w.piece === piece.id) ? '⚠' : ''),
      );
      item.addEventListener('click', () => {
        selected = i;
        const span = built?.pieces[i];
        if (span) scene.focus(span.x0, span.x1);
        render();
      });
      list.append(item);
    });
    const patternPicker = el('select');
    for (const name of PIECE_PATTERNS) {
      const option = el('option', '', name);
      option.value = name;
      option.title = PATTERNS[name].summary;
      patternPicker.append(option);
    }
    patternPicker.value = 'steps';
    const at = () => (selected === null ? def.pieces.length : selected + 1);
    const add = button('', 'Add', () => {
      const pattern = patternPicker.value as PatternName;
      const index = at();
      change((d) => {
        const piece: PieceDef = { id: freshId(d, pattern.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)), pattern };
        const params = startParams(pattern);
        if (params) piece.params = params;
        if (d.seedMode === 'piece') piece.seed = randomSeed();
        d.pieces.splice(index, 0, piece);
      });
      selected = index;
      render();
    });
    const move = (by: number) => {
      if (selected === null) return;
      const to = selected + by;
      if (to < 0 || to >= def.pieces.length) return;
      const from = selected;
      change((d) => d.pieces.splice(to, 0, d.pieces.splice(from, 1)[0]!));
      selected = to;
      render();
    };
    const tools = el('div', 'editor-piece-tools');
    const none = selected === null;
    const dup = button('', 'Duplicate', () => {
      if (selected === null) return;
      const from = selected;
      change((d) => {
        const copy = JSON.parse(JSON.stringify(d.pieces[from])) as PieceDef;
        copy.id = freshId(d, copy.id);
        copy.locked = false;
        d.pieces.splice(from + 1, 0, copy);
      });
      selected = from + 1;
      render();
    });
    const remove = button('', 'Remove', () => {
      if (selected === null || def.pieces.length === 1) return;
      const index = selected;
      change((d) => d.pieces.splice(index, 1));
      selected = Math.min(index, def.pieces.length - 1);
      render();
    });
    const up = button('', '↑', () => move(-1));
    const down = button('', '↓', () => move(1));
    for (const b of [dup, remove, up, down]) b.disabled = none;
    tools.append(up, down, dup, remove);
    piecesPanel.replaceChildren(el('h2', '', 'Pieces'), list, tools, el('div', 'editor-add', ''));
    piecesPanel.querySelector('.editor-add')!.append(patternPicker, add);
  };

  const renderProps = () => {
    props.replaceChildren();
    if (selected === null || !def.pieces[selected]) return renderCourseProps();
    const index = selected;
    const piece = def.pieces[index]!;
    const edit = (fn: (p: PieceDef) => void) => change((d) => fn(d.pieces[index]!));
    props.append(el('h2', '', 'Piece'), el('p', 'editor-summary', PATTERNS[piece.pattern].summary));

    const idInput = el('input');
    idInput.value = piece.id;
    idInput.addEventListener('change', () => {
      const id = idInput.value.trim();
      if (!ID.test(id) || def.pieces.some((p, i) => i !== index && p.id === id)) {
        alert('Use lowercase letters, digits and dashes, and an id no other piece has.');
        return render();
      }
      edit((p) => (p.id = id));
    });
    props.append(field('Id', idInput));

    const lock = el('input');
    lock.type = 'checkbox';
    lock.checked = Boolean(piece.locked);
    lock.addEventListener('change', () => edit((p) => (lock.checked ? (p.locked = true) : delete p.locked)));
    props.append(field('Locked', lock));

    if (def.seedMode === 'piece') {
      const seed = el('input');
      seed.type = 'number';
      seed.value = String(piece.seed ?? def.seed);
      seed.addEventListener('change', () => edit((p) => (p.seed = Math.round(Number(seed.value)))));
      const reroll = button('', 'Re-roll', () => edit((p) => (p.seed = randomSeed())));
      reroll.disabled = Boolean(piece.locked);
      const row = el('div', 'editor-row');
      row.append(seed, reroll);
      props.append(field('Seed', row));
    } else {
      props.append(el('p', 'editor-note', 'One seed for the whole course: a change here can move the random details of every piece after it. Switch to per-piece seeds in the course settings to re-roll pieces on their own.'));
    }

    for (const w of lint.filter((w) => w.piece === piece.id)) props.append(el('p', 'editor-flag', `⚠ ${w.message}`));
    props.append(el('h3', '', 'Parameters'));
    props.append(paramsForm(piece.pattern, piece.params ?? {}, (params) => edit((p) => (Object.keys(params).length > 0 ? (p.params = params) : delete p.params))));

    props.append(el('h3', '', 'Place by hand'));
    const places = el('div', 'editor-row');
    for (const list of EDITABLE_LISTS) {
      places.append(
        button(placing === list ? 'editor-small editor-primary' : 'editor-small', LIST_NAMES[list], () => {
          placing = placing === list ? null : list;
          render();
        }),
      );
    }
    props.append(places);
    if (placing) props.append(el('p', 'editor-note', `Click in the view to place a ${LIST_NAMES[placing].toLowerCase()}. Esc stops.`));
    else props.append(el('p', 'editor-note', 'Drag an object to move it; click it, then Delete to remove it.'));

    if (selectedItem) {
      const ref = refOf(selectedItem);
      props.append(el('h3', '', `Selected: ${LIST_NAMES[selectedItem.list]}`), el('p', 'editor-note', ref?.id ?? (ref?.added !== undefined ? 'placed by hand' : '')));
      if (selectedItem.list === 'powerUps' && ref?.added !== undefined) {
        const extra = piece.overrides?.add?.[ref.added];
        const at = ref.added;
        props.append(field('Kind', choice(POWER_UPS, String(extra?.item.kind ?? 'turbo'), (v) => edit((p) => (p.overrides!.add![at]!.item.kind = v)))));
      }
      if (selectedItem.list === 'fallingIcicles' && ref?.added !== undefined) {
        const extra = piece.overrides?.add?.[ref.added];
        const at = ref.added;
        const drops = el('input');
        drops.type = 'checkbox';
        drops.checked = extra?.item.drops !== false;
        drops.addEventListener('change', () => edit((p) => (p.overrides!.add![at]!.item.drops = drops.checked)));
        props.append(field('Drops', drops));
        if (typeof extra?.item.top === 'number') props.append(el('p', 'editor-note', 'Hangs under the shelf above it and drops onto what is below.'));
      }
      const item = selectedItem;
      props.append(button('', 'Remove', () => removeItem(item)));
    }

    const o = piece.overrides;
    if (o) {
      const count = Object.keys(o.move ?? {}).length + (o.remove?.length ?? 0) + (o.add?.length ?? 0);
      props.append(el('h3', '', 'Hand edits'), el('p', 'editor-note', `${count} placed by hand (moved, removed or added objects).`));
      props.append(button('', 'Clear hand edits', () => edit((p) => delete p.overrides)));
    }
  };

  const renderCourseProps = () => {
    props.append(el('h2', '', 'Course'), el('p', 'editor-note', 'Click a piece in the view or the list to edit it.'));
    const text = (label: string, value: string, set: (d: CourseDef, v: string) => void) => {
      const input = el('input');
      input.value = value;
      input.addEventListener('change', () => change((d) => set(d, input.value.trim())));
      props.append(field(label, input));
    };
    const number = (label: string, value: number, min: number, max: number, set: (d: CourseDef, v: number) => void) => {
      const input = el('input');
      input.type = 'number';
      input.min = String(min);
      input.max = String(max);
      input.value = String(value);
      input.addEventListener('change', () => change((d) => set(d, Math.min(max, Math.max(min, Math.round(Number(input.value)))))));
      props.append(field(label, input));
    };
    text('Name', def.name, (d, v) => (d.name = v || d.name));
    number('Day (above 24)', def.day, 25, 9999, (d, v) => (d.day = v));
    number('Speed (door 1–24)', def.speed.door, 1, 24, (d, v) => (d.speed.door = v));
    props.append(field('Mood', choice(MOODS, def.mood ?? 'christmas', (v) => change((d) => (d.mood = v as Mood)))));
    props.append(field('Treat', choice(['biscuit', 'gingerbread'], def.treat ?? 'gingerbread', (v) => change((d) => (d.treat = v as Treat)))));
    const tricks = el('input');
    tricks.type = 'checkbox';
    tricks.checked = Boolean(def.rules?.tricks);
    tricks.addEventListener('change', () => change((d) => (d.rules = { ...d.rules, tricks: tricks.checked })));
    props.append(field('Flips score', tricks));
    const tall = el('input');
    tall.type = 'checkbox';
    tall.checked = Boolean(def.rules?.tall);
    tall.addEventListener('change', () => change((d) => (d.rules = { ...d.rules, tall: tall.checked })));
    props.append(field('Tall (wintry, high camera)', tall));
    number('Course seed', def.seed, -1_000_000_000, 1_000_000_000, (d, v) => (d.seed = v));
    props.append(
      field(
        'Seeds',
        choice(['course', 'piece'], def.seedMode, (v) => {
          if (v === 'piece' && !confirm('Per-piece seeds lay every piece out afresh, so the random details change. Go on?')) return render();
          change((d) => {
            d.seedMode = v as CourseDef['seedMode'];
            if (v === 'piece') for (const p of d.pieces) p.seed ??= d.seed;
          });
        }),
      ),
    );
  };

  const renderFooter = () => {
    const parts: HTMLElement[] = [];
    if (problems.length > 0) {
      parts.push(el('strong', 'editor-bad', 'Course has problems:'));
      for (const p of problems.slice(0, 6)) parts.push(el('span', 'editor-bad', p));
    } else if (checking) {
      parts.push(el('span', '', checking === 'quick' ? 'Checking…' : 'Full check running…'));
    } else if (checkError) {
      parts.push(el('span', 'editor-bad', `Check failed: ${checkError}`));
    } else if (report) {
      const r = report;
      parts.push(
        el('span', r.finishableWithoutPowerUps ? 'editor-good' : 'editor-bad', r.finishableWithoutPowerUps ? 'Ground route finishes ✔' : 'Ground route does not finish ✘'),
        el('span', r.treats.unreachable.length ? 'editor-bad' : 'editor-good', `Treats ${r.treats.reachable}/${r.treats.total}`),
        el('span', '', `Best ${r.best.points} points (${r.best.treats} treats, ${r.best.tricks} trick points)`),
        el('span', '', `${r.mode} check ${r.seconds} s`),
      );
      for (const f of r.flags) parts.push(el('span', 'editor-flag', f));
    }
    for (const w of lint) parts.push(el('span', 'editor-lint', `⚠ ${lintText(w)}`));
    if (marks.length > 0) {
      parts.push(el('strong', '', 'Last test play:'));
      for (const [kind, label] of Object.entries(MARK_LABELS)) parts.push(el('span', `editor-mark editor-mark-${kind}`, label));
    }
    footer.replaceChildren(...parts);
  };

  // ---------------------------------------------------------------------------
  // Keyboard shortcuts and leaving with unsaved changes.

  window.addEventListener('keydown', (e) => {
    // The test play has the keys to itself.
    if (document.querySelector('.editor-play')) return;
    const typing = Boolean((e.target as Element | null)?.closest?.('input, select, textarea'));
    if (!typing && (e.key === 'Delete' || e.key === 'Backspace') && selectedItem) {
      e.preventDefault();
      removeItem(selectedItem);
      return;
    }
    if (e.key === 'Escape') {
      placing = null;
      selectedItem = null;
      arcFrom = null;
      arcs = [];
      render();
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === 's') {
      e.preventDefault();
      void save();
    } else if (mod && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      if (e.shiftKey) restore(redo, undo);
      else restore(undo, redo);
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (unsaved()) e.preventDefault();
  });

  rebuild();
}

// ---------------------------------------------------------------------------
// Form parts.

function field(label: string, control: HTMLElement): HTMLElement {
  const row = el('label', 'editor-field');
  row.append(el('span', 'editor-label', label), control);
  return row;
}

function choice(values: readonly string[], current: string, onChange: (value: string) => void): HTMLSelectElement {
  const select = el('select');
  for (const v of values) {
    const option = el('option', '', v);
    option.value = v;
    option.selected = v === current;
    select.append(option);
  }
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

/** A form for a pattern's parameters; `onChange` gets the whole new set. */
function paramsForm(pattern: PatternName, params: Params, onChange: (params: Params) => void): HTMLElement {
  const box = el('div', 'editor-params');
  const specs = PATTERNS[pattern].params as Record<string, ParamSpec>;
  if (Object.keys(specs).length === 0) box.append(el('p', 'editor-note', 'No parameters.'));
  for (const [name, spec] of Object.entries(specs)) {
    const value = params[name];
    const set = (v: ParamValue | undefined) => {
      const next = { ...params };
      if (v === undefined) delete next[name];
      else next[name] = v;
      onChange(next);
    };
    const hasDefault = 'default' in spec && spec.default !== undefined;
    const label = `${name}${hasDefault ? '' : ' *'}`;
    switch (spec.kind) {
      case 'number': {
        const input = el('input');
        input.type = 'number';
        input.min = String(spec.min);
        input.max = String(spec.max);
        input.step = spec.max - spec.min > 50 ? '10' : '1';
        input.placeholder = hasDefault ? String(spec.default) : '';
        input.value = value === undefined ? '' : String(value);
        input.addEventListener('change', () => {
          if (input.value === '' && hasDefault) return set(undefined);
          set(Math.min(spec.max, Math.max(spec.min, Number(input.value))));
        });
        box.append(field(`${label} (${spec.min}–${spec.max})`, input));
        break;
      }
      case 'boolean': {
        const input = el('input');
        input.type = 'checkbox';
        input.checked = (value ?? spec.default ?? false) as boolean;
        input.addEventListener('change', () => set(input.checked));
        box.append(field(label, input));
        break;
      }
      case 'enum':
        box.append(field(label, choice(spec.values, (value ?? spec.default ?? spec.values[0]) as string, (v) => set(v))));
        break;
      case 'numbers':
      case 'enums':
      case 'booleans': {
        const input = el('input');
        input.value = ((value ?? []) as unknown[]).join(', ');
        input.placeholder = spec.kind === 'numbers' ? `${spec.min}–${spec.max}, …` : spec.kind === 'enums' ? spec.values.join(', ') : 'true, false, …';
        input.addEventListener('change', () => {
          const parts = input.value.split(',').map((s) => s.trim()).filter(Boolean);
          if (spec.kind === 'numbers') set(parts.map(Number));
          else if (spec.kind === 'booleans') set(parts.map((s) => s === 'true'));
          else set(parts);
        });
        box.append(field(label, input));
        break;
      }
      case 'steps':
        box.append(el('div', 'editor-label', label), stepsForm((value ?? []) as StepDef[], (steps) => set(steps)));
        break;
    }
  }
  return box;
}

/** A list of steps, each with its own pattern and parameters. */
function stepsForm(steps: StepDef[], onChange: (steps: StepDef[]) => void): HTMLElement {
  const list = el('ol', 'editor-steps');
  const replace = (i: number, step: StepDef | null) => {
    const next = [...steps];
    if (step) next[i] = step;
    else next.splice(i, 1);
    onChange(next);
  };
  steps.forEach((step, i) => {
    const item = el('li', 'editor-step');
    const head = el('div', 'editor-row');
    head.append(
      choice(STEP_PATTERNS, step.pattern, (pattern) => {
        const params = startParams(pattern as PatternName);
        replace(i, params ? { pattern: pattern as PatternName, params } : { pattern: pattern as PatternName });
      }),
      button('editor-small', '↑', () => {
        if (i === 0) return;
        const next = [...steps];
        [next[i - 1], next[i]] = [next[i]!, next[i - 1]!];
        onChange(next);
      }),
      button('editor-small', '↓', () => {
        if (i === steps.length - 1) return;
        const next = [...steps];
        [next[i + 1], next[i]] = [next[i]!, next[i + 1]!];
        onChange(next);
      }),
      button('editor-small', '✕', () => steps.length > 1 && replace(i, null)),
    );
    item.append(head);
    if (Object.keys(PATTERNS[step.pattern].params).length > 0) {
      item.append(paramsForm(step.pattern, step.params ?? {}, (params) => replace(i, Object.keys(params).length > 0 ? { ...step, params } : { pattern: step.pattern })));
    }
    list.append(item);
  });
  const wrap = el('div', 'editor-steps-box');
  const picker = choice(STEP_PATTERNS, 'flat', () => {});
  const add = button('editor-small', '+ step', () => {
    const pattern = picker.value as PatternName;
    const params = startParams(pattern) ?? (pattern === 'flat' ? { length: 300 } : undefined);
    onChange([...steps, params ? { pattern, params } : { pattern }]);
  });
  const row = el('div', 'editor-row');
  row.append(picker, add);
  wrap.append(list, row);
  return wrap;
}
