// The new game, Agility Camp at /game/: built for a phone held sideways.
// Sign in with the calendar's code (or as a new player), make a dog with a
// name and a colour, and pick a course. The dog starts with no items.

import type { Api, Player } from '../api.ts';
import {
  type CampDog,
  type CampStats,
  COAT_COLOURS,
  COAT_NAMES,
  COLLAR_COLOURS,
  type CoatColour,
  type CollarColour,
  DEFAULT_COLLAR,
  collarItemId,
} from '../../shared/camp.ts';
import type { Outfit } from '../../shared/wardrobe.ts';
import { CAMP_COURSES, type Level, WINTER } from '../../shared/levels/registry.ts';
import { DEFAULT_DOG, type DogId, MAX_NAME_LENGTH, PIN_LENGTH, cleanName, cleanPin } from '../../shared/profiles.ts';
import { el } from '../dom.ts';
import { ENGLISH } from '../game/texts.ts';
import { storePlayerId, storedPlayerId } from '../playerStorage.ts';
import { dogPicture } from '../ui/dogPicture.ts';
import { formatPin } from '../ui/register.ts';

const CONNECTION_ERROR = "Couldn't reach the server. Try again.";

/** The calendar dog whose picture shows a coat colour, until the new game draws its own dogs. */
const PICTURE_OF: Record<CoatColour, DogId> = { black: 'elmo', grey: 'elmo', white: 'alma' };

/** The dog wears only its collar: everything else is earned in the game. */
const outfitOf = (collar: CollarColour): Outfit => ({ neck: collarItemId(collar) });

const hex = (value: number) => `#${value.toString(16).padStart(6, '0')}`;

/** The tabs of the bottom navigation. */
type Tab = 'dog' | 'courses';

/** How each of the new game's courses shows in the course list. */
const COURSE_LOOKS: Record<number, { icon: string; note: string }> = {
  [WINTER.day]: { icon: '❄️', note: 'Test course: two routes, new obstacles' },
};

export class CampApp {
  private player: Player | null = null;
  private dog: CampDog | null = null;
  private stats: CampStats | null = null;

  private readonly root: HTMLElement;
  private readonly api: Api;

  constructor(root: HTMLElement, api: Api) {
    this.root = root;
    this.api = api;
  }

  async start(): Promise<void> {
    this.show(loading());
    try {
      const id = storedPlayerId();
      this.player = id ? await this.api.getPlayer(id) : null;
      if (!this.player) return this.showSignIn();
      await this.loadProfile();
    } catch {
      this.show(errorScreen(() => void this.start()));
    }
  }

  private show(screen: HTMLElement): void {
    this.root.replaceChildren(screen);
  }

  private async signedIn(player: Player): Promise<void> {
    this.player = player;
    storePlayerId(player.id);
    await this.loadProfile();
  }

  private async loadProfile(): Promise<void> {
    const profile = await this.api.campProfile(this.player!.id);
    this.dog = profile.dog;
    this.stats = profile.stats;
    if (this.dog) this.showCourses();
    else this.showDogMaker();
  }

  /**
   * A menu screen: a bar on top with the game's name and the player's stars
   * and totals, the screen's own content, and the navigation along the
   * bottom. Without a tab there is no navigation: a new player makes their
   * dog first.
   */
  private menu(content: HTMLElement, tab?: Tab): HTMLElement {
    const screen = el('div', 'camp-screen camp-menu');
    const bar = el('header', 'camp-bar');
    bar.append(el('span', 'camp-brand', 'Agility Camp'));
    if (this.stats) bar.append(statsBar(this.stats));
    screen.append(bar, content);
    if (tab) {
      const nav = el('nav', 'camp-nav');
      const item = (which: Tab, icon: string, label: string, open: () => void) => {
        const button = el('button', 'camp-nav-item');
        button.type = 'button';
        button.append(el('span', 'camp-nav-icon', icon), el('span', 'camp-nav-label', label));
        if (which === tab) button.setAttribute('aria-current', 'page');
        button.addEventListener('click', open);
        return button;
      };
      nav.append(item('dog', '🐕', 'Dog', () => this.showDogs()), item('courses', '🏁', 'Courses', () => this.showCourses()));
      screen.append(nav);
    }
    return screen;
  }

  private showSignIn(): void {
    const screen = el('div', 'camp-screen camp-split');
    const intro = el('div', 'camp-side');
    intro.append(el('h1', 'camp-title', 'Agility Camp'), el('p', 'camp-lead', 'Run, jump and grab treats with your dog.'));

    const forms = el('div', 'camp-side camp-forms');
    const pinForm = el('form', 'camp-panel');
    const pinLabel = el('label', 'camp-label', 'Your PIN code');
    const pin = el('input', 'camp-input');
    pin.inputMode = 'numeric';
    pin.autocomplete = 'one-time-code';
    pin.maxLength = PIN_LENGTH + 1;
    pin.placeholder = '123 456';
    pinLabel.append(pin);
    const pinError = el('p', 'camp-error');
    const pinButton = el('button', 'camp-button', 'Sign in');
    pinButton.type = 'submit';
    pinForm.append(pinLabel, pinError, pinButton);
    pinForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const code = cleanPin(pin.value);
      if (!code) {
        pinError.textContent = `The PIN code has ${PIN_LENGTH} digits.`;
        return;
      }
      pinButton.disabled = true;
      pinError.textContent = '';
      try {
        const player = await this.api.signIn(code);
        if (player) await this.signedIn(player);
        else pinError.textContent = 'No player has this PIN code.';
      } catch {
        pinError.textContent = CONNECTION_ERROR;
      } finally {
        pinButton.disabled = false;
      }
    });

    const newForm = el('form', 'camp-panel');
    const nameLabel = el('label', 'camp-label', 'New player? Type your name');
    const name = el('input', 'camp-input');
    name.maxLength = MAX_NAME_LENGTH;
    nameLabel.append(name);
    const newError = el('p', 'camp-error');
    const newButton = el('button', 'camp-button camp-button-secondary', 'Start as a new player');
    newButton.type = 'submit';
    newForm.append(nameLabel, newError, newButton);
    newForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const clean = cleanName(name.value);
      if (!clean) {
        newError.textContent = 'Type your name.';
        return;
      }
      newButton.disabled = true;
      newError.textContent = '';
      try {
        // Accounts are shared with the calendar for now, so a new player gets a calendar dog there too.
        const player = await this.api.register(clean, DEFAULT_DOG);
        this.player = player;
        storePlayerId(player.id);
        this.showPin(player);
      } catch {
        newError.textContent = CONNECTION_ERROR;
        newButton.disabled = false;
      }
    });
    forms.append(pinForm, newForm);
    screen.append(intro, forms);
    this.show(screen);
  }

  /** A new player's code, to sign in on another phone. */
  private showPin(player: Player): void {
    const screen = el('div', 'camp-screen camp-center');
    const go = el('button', 'camp-button', 'Continue');
    go.addEventListener('click', () => this.showDogMaker());
    screen.append(
      el('h1', 'camp-title camp-title-small', `Welcome, ${player.name}!`),
      el('p', 'camp-lead', 'Use this PIN code to play on another device too. Write it down:'),
      el('p', 'camp-pin', formatPin(player.pin)),
      go,
    );
    this.show(screen);
  }

  /** Name the dog and choose its colour. */
  private showDogMaker(): void {
    const player = this.player!;
    let colour: CoatColour = this.dog?.colour ?? 'black';
    let collar: CollarColour = this.dog?.collar ?? DEFAULT_COLLAR;
    const screen = el('div', 'camp-split');
    const preview = el('div', 'camp-side camp-dog-preview');
    const picture = () => preview.replaceChildren(dogPicture(PICTURE_OF[colour], outfitOf(collar), 'camp-dog-picture', undefined, undefined, colour));
    picture();

    const form = el('form', 'camp-side camp-panel');
    form.append(el('h1', 'camp-title camp-title-small', this.dog ? 'Edit your dog' : 'Your dog'));
    const nameLabel = el('label', 'camp-label', "Dog's name");
    const name = el('input', 'camp-input');
    name.maxLength = MAX_NAME_LENGTH;
    name.value = this.dog?.name ?? '';
    nameLabel.append(name);
    const colours = el('div', 'camp-colours');
    colours.setAttribute('role', 'radiogroup');
    colours.setAttribute('aria-label', 'Colour');
    const colourButtons = COAT_COLOURS.map((c) => {
      const b = el('button', 'camp-colour', COAT_NAMES[c]);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.colour = c;
      b.addEventListener('click', () => {
        colour = c;
        mark();
        picture();
      });
      return b;
    });
    const mark = () => colourButtons.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.colour === colour)));
    mark();
    colours.append(...colourButtons);
    const collars = el('div', 'camp-collars');
    collars.setAttribute('role', 'radiogroup');
    collars.setAttribute('aria-label', 'Collar');
    const collarButtons = (Object.keys(COLLAR_COLOURS) as CollarColour[]).map((c) => {
      const b = el('button', 'camp-collar');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', COLLAR_COLOURS[c].name);
      b.title = COLLAR_COLOURS[c].name;
      b.style.background = hex(COLLAR_COLOURS[c].value);
      b.dataset.collar = c;
      b.addEventListener('click', () => {
        collar = c;
        markCollar();
        picture();
      });
      return b;
    });
    const markCollar = () => collarButtons.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.collar === collar)));
    markCollar();
    collars.append(...collarButtons);
    const error = el('p', 'camp-error');
    const done = el('button', 'camp-button', 'Done');
    done.type = 'submit';
    form.append(nameLabel, el('p', 'camp-label', 'Colour'), colours, el('p', 'camp-label', 'Collar'), collars, error, done);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const clean = cleanName(name.value);
      if (!clean) {
        error.textContent = 'Give your dog a name.';
        return;
      }
      done.disabled = true;
      error.textContent = '';
      try {
        const first = this.dog === null;
        this.dog = await this.api.setCampDog(player.id, { name: clean, colour, collar });
        // A new dog goes straight to the courses; an edited one back to the dogs.
        if (first) this.showCourses();
        else this.showDogs();
      } catch {
        error.textContent = CONNECTION_ERROR;
        done.disabled = false;
      }
    });
    screen.append(preview, form);
    // A new player makes their dog before anything else; after that the editor sits under the Dog tab.
    this.show(this.menu(screen, this.dog ? 'dog' : undefined));
  }

  /** The Dog tab: the player's dogs side by side, for now the one. Tapping a dog edits it. */
  private showDogs(): void {
    const dog = this.dog!;
    const row = el('div', 'camp-cards');
    const card = el('button', 'camp-card camp-dog-card');
    card.type = 'button';
    card.setAttribute('aria-label', `Edit ${dog.name}`);
    card.append(
      dogPicture(PICTURE_OF[dog.colour], outfitOf(dog.collar), 'camp-dog-picture', undefined, undefined, dog.colour),
      el('span', 'camp-card-name', dog.name),
      el('span', 'camp-card-note', '✏️ Tap to edit'),
    );
    card.addEventListener('click', () => this.showDogMaker());
    row.append(card);
    this.show(this.menu(row, 'dog'));
  }

  /** The Courses tab: the courses side by side, each with its best run so far. */
  private showCourses(): void {
    const row = el('div', 'camp-cards');
    for (const level of CAMP_COURSES) {
      const look = COURSE_LOOKS[level.day] ?? { icon: '🏁', note: '' };
      const best = this.stats?.best[level.day];
      const card = el('button', 'camp-card camp-course-card');
      card.type = 'button';
      card.append(
        el('span', 'camp-card-icon', look.icon),
        el('span', 'camp-card-name', level.name),
        starIcons(best?.stars ?? 0),
        el('span', 'camp-card-note', best ? `Best: ${best.points} points` : look.note),
      );
      card.addEventListener('click', () => void this.play(level));
      row.append(card);
    }
    const page = el('div', 'camp-courses');
    page.append(row, holdJumpSetting());
    this.show(this.menu(page, 'courses'));
  }

  private async play(level: Level): Promise<void> {
    const dog = this.dog!;
    const player = this.player!;
    const host = el('div', 'camp-screen camp-center', 'Loading…');
    this.show(host);
    try {
      const { startGame } = await import('../game/startGame.ts');
      startGame(host, {
        level,
        dogId: PICTURE_OF[dog.colour],
        coat: dog.colour,
        dogName: dog.name,
        outfit: outfitOf(dog.collar),
        saveResult: async (result) => {
          try {
            const saved = await this.api.postCampRun({ playerId: player.id, course: level.day, treats: result.gingerbread, hearts: result.hearts, tricks: result.tricks ?? 0 });
            this.stats = saved.stats;
            return { status: 'saved' };
          } catch {
            return { status: 'failed' };
          }
        },
        onExit: () => this.showCourses(),
        exitLabel: 'Back to courses',
        texts: ENGLISH,
        holdJump: holdJumpChosen(),
      });
    } catch {
      this.show(errorScreen(() => location.reload(), "The game didn't load. Refresh the page to get the latest version."));
    }
  }
}

/** Three stars, the earned ones filled. */
function starIcons(earned: number): HTMLElement {
  const stars = el('span', 'camp-stars', '★★★'.slice(0, earned) + '☆☆☆'.slice(0, 3 - earned));
  stars.setAttribute('aria-label', `${earned} of 3 stars`);
  return stars;
}

/** The player's stars and totals, shown in the corner of every menu screen. */
function statsBar(stats: CampStats): HTMLElement {
  const bar = el('div', 'camp-stats');
  const stat = (icon: string, value: string, label: string) => {
    const item = el('span', 'camp-stat');
    item.title = label;
    item.setAttribute('aria-label', `${label}: ${value}`);
    item.append(el('span', 'camp-stat-icon', icon), el('span', 'camp-stat-value', value));
    return item;
  };
  bar.append(
    stat('⭐', `${stats.stars}/${stats.starsTotal}`, 'Stars'),
    stat('🦴', String(stats.treats), 'Biscuits collected'),
    stat('🏁', String(stats.runs), 'Runs finished'),
  );
  return bar;
}

function loading(): HTMLElement {
  return el('div', 'camp-screen camp-center', 'Loading…');
}

function errorScreen(retry: () => void, message = CONNECTION_ERROR): HTMLElement {
  const screen = el('div', 'camp-screen camp-center');
  const again = el('button', 'camp-button', 'Try again');
  again.addEventListener('click', retry);
  screen.append(el('p', 'camp-lead', message), again);
  return screen;
}

/**
 * The prompt to turn the phone is in the page itself, so it shows before
 * anything loads. Where the browser can turn the game itself (Android, in
 * full screen), the prompt also offers a button that does it.
 */
export function offerLandscape(): void {
  const prompt = document.getElementById('rotate');
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  if (!prompt || typeof orientation?.lock !== 'function' || !document.documentElement.requestFullscreen) return;
  const button = el('button', 'camp-button camp-rotate-lock', 'Play sideways');
  button.addEventListener('click', async () => {
    try {
      await document.documentElement.requestFullscreen();
      await orientation.lock!('landscape');
    } catch {
      // Not allowed here (such as on iPhone): turning the phone still works.
    }
  });
  prompt.append(button);
}

const HOLD_JUMP_STORAGE = 'agility-camp-hold-jump';

/** Whether the player chose to hold to jump higher, kept on this phone. */
function holdJumpChosen(): boolean {
  try {
    return localStorage.getItem(HOLD_JUMP_STORAGE) === 'on';
  } catch {
    return false;
  }
}

/** A switch under the courses: hold to jump higher, or tap as before. */
function holdJumpSetting(): HTMLElement {
  const label = el('label', 'camp-setting');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = holdJumpChosen();
  box.addEventListener('change', () => {
    try {
      localStorage.setItem(HOLD_JUMP_STORAGE, box.checked ? 'on' : 'off');
    } catch {
      // Private browsing may refuse; the switch then lasts only this visit.
    }
  });
  const words = el('span', 'camp-setting-words');
  words.append(el('span', 'camp-setting-name', 'Hold to jump higher'), el('span', 'camp-setting-hint', 'A quick tap jumps lower'));
  label.append(box, words);
  return label;
}
