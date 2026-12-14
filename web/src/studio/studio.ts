// The outfit studio (/asustestudio, development server only): move, scale and
// turn each item on each dog, then save the placements into the project.

import { DOG_IDS, type DogId } from '../../shared/profiles.ts';
import { ITEMS, NO_PLACEMENT, type Outfit, type Placement, type Placements, SLOT_NAMES, itemById, outfitParts, pieceKey } from '../../shared/wardrobe.ts';
import { PLACEMENTS } from '../../shared/wardrobe-placement.ts';
import { dogLook } from '../game/dogs.ts';
import { button, el } from '../dom.ts';
import { dogPicture } from '../ui/dogPicture.ts';
import './studio.css';

/** The stage shows a little more than the menus do, so items can be moved off the dog and back. */
const STAGE_VIEW = { x: -60, y: -72, size: 124 };
/** How much of the picture a zoomed-in stage shows around the chosen item, for fitting small things like socks. */
const ZOOM_SIZE = 48;
/** Items shown with the chosen one when "show the rest of the outfit" is on. */
const CONTEXT_OUTFIT: Outfit = { neck: 'collar', head: 'santa-hat' };
/** Names of the pieces placed one by one. */
const PIECE_NAMES: Record<string, string> = { hind: 'Takatassut', front: 'Etutassut' };

export function startStudio(root: HTMLElement): void {
  const placements: Placements = structuredClone(PLACEMENTS);
  let dog: DogId = 'elmo';
  let itemId = ITEMS[0]!.id;
  let showRest = true;
  let zoom = false;
  let unsaved = false;
  /** The piece being placed, for items placed piece by piece, such as paw items. */
  let piece: string | null = null;

  const page = el('div', 'studio');
  const stageBox = el('div', 'studio-stage-box');
  const controls = el('div', 'studio-controls');
  const previews = el('div', 'studio-previews');
  const status = el('p', 'studio-status');
  page.append(el('h1', 'studio-title', 'Asustestudio'), el('div', 'studio-main'), previews);
  page.querySelector('.studio-main')!.append(stageBox, controls);
  root.replaceChildren(page);

  /** Pieces of the chosen item, if it is placed piece by piece. */
  const pieces = (): string[] => itemById(itemId)!.look(dog).pieces?.map((p) => p.key) ?? [];
  /** What the placement being edited is stored under. */
  const key = (): string => (piece ? pieceKey(itemId, piece) : itemId);
  const current = (): Placement => placements[key()]?.[dog] ?? { ...NO_PLACEMENT };
  const store = (next: Placement) => {
    placements[key()] = { ...placements[key()], [dog]: next };
    unsaved = true;
  };
  const setCurrent = (change: Partial<Placement>) => {
    store({ ...current(), ...change });
    draw();
  };
  const choosePiece = () => {
    const keys = pieces();
    piece = keys.length === 0 ? null : piece && keys.includes(piece) ? piece : keys[0]!;
  };

  /**
   * The stage's view: the whole dog, or close up around where the chosen item
   * is drawn. The close-up holds still as the item moves, so it shows against the dog.
   */
  const view = () => {
    if (!zoom) return STAGE_VIEW;
    const part = outfitParts(outfitFor(), dog, placements).find((p) => p.key === key());
    if (!part) return STAGE_VIEW;
    return { x: part.centre.x - ZOOM_SIZE / 2, y: part.centre.y - ZOOM_SIZE / 2, size: ZOOM_SIZE };
  };
  const viewBox = (v: { x: number; y: number; size: number }) => `${v.x} ${v.y} ${v.size} ${v.size}`;
  /** The stage picture, the chosen item bright and the rest dimmed. */
  const stagePicture = (v = view()) => {
    const stage = dogPicture(dog, outfitFor(), 'studio-stage', placements, viewBox(v));
    for (const group of stage.querySelectorAll<SVGGElement>('g[data-part]')) {
      if (group.dataset.part !== key()) group.classList.add('studio-dim');
    }
    return stage;
  };

  /** The chosen item, with the collar and hat around it when asked for. */
  const outfitFor = (): Outfit => {
    const item = itemById(itemId)!;
    return { ...(showRest ? CONTEXT_OUTFIT : {}), [item.slot]: item.id };
  };

  // Controls that stay in place while the picture redraws.
  const dogRow = el('div', 'studio-row');
  const itemList = el('div', 'studio-items');
  const pieceRow = el('div', 'studio-row');
  const sliders = el('div', 'studio-sliders');
  const slider = (label: string, min: number, max: number, step: number, key: keyof Placement) => {
    const wrap = el('label', 'studio-slider');
    const input = el('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    const value = el('span', 'studio-value');
    input.addEventListener('input', () => setCurrent({ [key]: Number(input.value) }));
    wrap.append(el('span', '', label), input, value);
    sliders.append(wrap);
    return { input, value };
  };
  const dxSlider = slider('Vaaka', -40, 40, 0.5, 'dx');
  const dySlider = slider('Pysty', -40, 40, 0.5, 'dy');
  const scaleSlider = slider('Koko', 0.3, 2.5, 0.01, 'scale');
  const rotationSlider = slider('Kierto', -90, 90, 1, 'rotation');
  const widthSlider = slider('Leveys', 0.3, 2.5, 0.01, 'width');

  const rest = el('label', 'studio-check');
  const restBox = el('input');
  restBox.type = 'checkbox';
  restBox.checked = showRest;
  restBox.addEventListener('change', () => {
    showRest = restBox.checked;
    draw();
  });
  rest.append(restBox, el('span', '', 'Näytä panta ja lakki mukana'));
  const zoomCheck = el('label', 'studio-check');
  const zoomBox = el('input');
  zoomBox.type = 'checkbox';
  zoomBox.addEventListener('change', () => {
    zoom = zoomBox.checked;
    draw();
  });
  zoomCheck.append(zoomBox, el('span', '', 'Suurenna varusteen kohdalle (Z)'));

  const actions = el('div', 'studio-row');
  actions.append(
    button('studio-button', 'Nollaa', () => setCurrent({ ...NO_PLACEMENT })),
    button('studio-button', 'Kopioi muille koirille', () => {
      const p = current();
      placements[key()] = Object.fromEntries(DOG_IDS.map((d) => [d, { ...p }]));
      unsaved = true;
      draw();
    }),
    button('studio-button studio-save', 'Tallenna', () => void save()),
  );

  controls.append(
    el('h2', '', 'Koira'),
    dogRow,
    el('h2', '', 'Varuste'),
    itemList,
    pieceRow,
    el('h2', '', 'Paikka'),
    el(
      'p',
      'studio-hint',
      'Raahaa varustetta kuvassa. Nuolet siirtävät (Shift: enemmän), + ja − muuttavat kokoa, [ ja ] leveyttä, Q ja E kääntävät. Tassuvarusteet sijoitetaan taka- ja etutassuille erikseen.',
    ),
    sliders,
    zoomCheck,
    rest,
    actions,
    status,
  );

  async function save(): Promise<void> {
    status.textContent = 'Tallennetaan…';
    try {
      const res = await fetch('/__studio/placements', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(placements),
      });
      if (!res.ok) throw new Error(String(res.status));
      unsaved = false;
      status.textContent = 'Tallennettu tiedostoon shared/wardrobe-placement.ts.';
    } catch {
      status.textContent = 'Tallennus epäonnistui. Onko kehityspalvelin käynnissä?';
    }
  }

  function draw(): void {
    dogRow.replaceChildren(
      ...DOG_IDS.map((d) =>
        button(`studio-button${d === dog ? ' chosen' : ''}`, dogLook(d).name, () => {
          dog = d;
          draw();
        }),
      ),
    );
    itemList.replaceChildren(
      ...ITEMS.map((item) => {
        const moved = Object.keys(placements).some((k) => (k === item.id || k.startsWith(`${item.id}:`)) && DOG_IDS.some((d) => placements[k]?.[d]));
        const label = `${item.look(dog).name}${item.day ? ` · ${item.day}` : ''} · ${SLOT_NAMES[item.slot]}${moved ? ' ✓' : ''}`;
        return button(`studio-button${item.id === itemId ? ' chosen' : ''}`, label, () => {
          itemId = item.id;
          choosePiece();
          draw();
        });
      }),
    );

    pieceRow.replaceChildren(
      ...pieces().map((k) =>
        button(`studio-button${k === piece ? ' chosen' : ''}`, PIECE_NAMES[k] ?? k, () => {
          piece = k;
          draw();
        }),
      ),
    );
    pieceRow.hidden = pieces().length === 0;

    const p = { ...current(), width: current().width ?? 1 };
    for (const [s, name] of [
      [dxSlider, 'dx'],
      [dySlider, 'dy'],
      [scaleSlider, 'scale'],
      [rotationSlider, 'rotation'],
      [widthSlider, 'width'],
    ] as const) {
      s.input.value = String(p[name]);
      s.value.textContent = name === 'scale' || name === 'width' ? p[name].toFixed(2) : String(p[name]);
    }

    const stage = stagePicture();
    attachDrag(stage);
    stageBox.replaceChildren(stage);

    previews.replaceChildren(
      ...DOG_IDS.map((d) => {
        const card = el('div', 'studio-preview');
        card.append(dogPicture(d, outfitFor(), 'studio-preview-dog', placements), el('span', '', dogLook(d).name));
        return card;
      }),
    );
    status.textContent = unsaved ? 'Tallentamattomia muutoksia.' : status.textContent;
  }

  /** Dragging on the stage moves the item by the same distance in picture units. */
  function attachDrag(stage: SVGSVGElement): void {
    stage.addEventListener('pointerdown', (event) => {
      const start = { x: event.clientX, y: event.clientY, p: current() };
      // The view stays put while dragging, even when zoomed in on the item.
      const fixedView = view();
      const unitsPerPixel = fixedView.size / stage.getBoundingClientRect().width;
      stage.setPointerCapture(event.pointerId);
      const move = (e: PointerEvent) => {
        const dx = Math.round((start.p.dx + (e.clientX - start.x) * unitsPerPixel) * 2) / 2;
        const dy = Math.round((start.p.dy + (e.clientY - start.y) * unitsPerPixel) * 2) / 2;
        store({ ...current(), dx, dy });
        // Only the stage needs redrawing while dragging.
        stage.replaceChildren(...stagePicture(fixedView).childNodes);
      };
      const end = () => {
        stage.removeEventListener('pointermove', move);
        draw();
      };
      stage.addEventListener('pointermove', move);
      stage.addEventListener('pointerup', end, { once: true });
      stage.addEventListener('pointercancel', end, { once: true });
    });
    stage.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        setCurrent({ scale: Math.max(0.3, Math.min(2.5, current().scale * (event.deltaY < 0 ? 1.03 : 1 / 1.03))) });
      },
      { passive: false },
    );
  }

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement && event.target.type !== 'range') return;
    const step = event.shiftKey ? 2 : 0.5;
    const p = current();
    const changes: Record<string, Partial<Placement>> = {
      ArrowLeft: { dx: p.dx - step },
      ArrowRight: { dx: p.dx + step },
      ArrowUp: { dy: p.dy - step },
      ArrowDown: { dy: p.dy + step },
      '+': { scale: Math.min(2.5, p.scale + 0.02) },
      '-': { scale: Math.max(0.3, p.scale - 0.02) },
      q: { rotation: p.rotation - 1 },
      e: { rotation: p.rotation + 1 },
      '[': { width: Math.max(0.3, (p.width ?? 1) - 0.02) },
      ']': { width: Math.min(2.5, (p.width ?? 1) + 0.02) },
    };
    if (event.key === 'z') {
      zoom = !zoom;
      zoomBox.checked = zoom;
      draw();
      return;
    }
    const change = changes[event.key];
    if (!change) return;
    event.preventDefault();
    setCurrent(change);
  });
  window.addEventListener('beforeunload', (event) => {
    if (unsaved) event.preventDefault();
  });

  choosePiece();
  draw();
}
