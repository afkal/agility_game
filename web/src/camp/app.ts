// The new game, Agility Camp at /game/: built for a phone held sideways.
// Sign in with the calendar's code (or as a new player), make a dog with a
// name and a colour, and pick a course. The dog starts with no items.

import type { Api, Player } from '../api.ts';
import {
  type CampDog,
  COAT_COLOURS,
  COAT_NAMES,
  COLLAR_COLOURS,
  type CoatColour,
  type CollarColour,
  DEFAULT_COLLAR,
  collarItemId,
} from '../../shared/camp.ts';
import type { Outfit } from '../../shared/wardrobe.ts';
import { WINTER } from '../../shared/levels/registry.ts';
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

/** The courses of the new game, in the order they are shown. */
const COURSES = [{ level: WINTER, icon: '❄️', note: 'Test course: new obstacles and stars' }];

export class CampApp {
  private player: Player | null = null;
  private dog: CampDog | null = null;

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
      this.dog = await this.api.campDog(this.player.id);
      if (this.dog) this.showHome();
      else this.showDogMaker();
    } catch {
      this.show(errorScreen(() => void this.start()));
    }
  }

  private show(screen: HTMLElement): void {
    this.root.replaceChildren(screen, rotatePrompt());
  }

  private async signedIn(player: Player): Promise<void> {
    this.player = player;
    storePlayerId(player.id);
    this.dog = await this.api.campDog(player.id);
    if (this.dog) this.showHome();
    else this.showDogMaker();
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
    const screen = el('div', 'camp-screen camp-split');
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
        this.dog = await this.api.setCampDog(player.id, { name: clean, colour, collar });
        this.showHome();
      } catch {
        error.textContent = CONNECTION_ERROR;
        done.disabled = false;
      }
    });
    screen.append(preview, form);
    this.show(screen);
  }

  /** The camp: the dog on one side, the courses on the other. */
  private showHome(): void {
    const dog = this.dog!;
    const screen = el('div', 'camp-screen camp-split');
    const side = el('div', 'camp-side camp-dog-preview');
    const edit = el('button', 'camp-link', 'Edit your dog');
    edit.addEventListener('click', () => this.showDogMaker());
    side.append(dogPicture(PICTURE_OF[dog.colour], outfitOf(dog.collar), 'camp-dog-picture', undefined, undefined, dog.colour), el('p', 'camp-dog-name', dog.name), edit);

    const main = el('div', 'camp-side');
    main.append(el('h1', 'camp-title', 'Agility Camp'));
    const list = el('div', 'camp-courses');
    for (const course of COURSES) {
      const card = el('button', 'camp-course');
      card.type = 'button';
      card.append(el('span', 'camp-course-name', `${course.icon} ${course.level.name}`), el('span', 'camp-course-note', course.note));
      card.addEventListener('click', () => void this.play(course.level));
      list.append(card);
    }
    main.append(list);
    screen.append(side, main);
    this.show(screen);
  }

  private async play(level: typeof WINTER): Promise<void> {
    const dog = this.dog!;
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
        saveResult: async () => ({ status: 'test-course' }),
        onExit: () => this.showHome(),
        exitLabel: 'Back to camp',
        texts: ENGLISH,
      });
    } catch {
      this.show(errorScreen(() => location.reload(), "The game didn't load. Refresh the page to get the latest version."));
    }
  }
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

/** Shown over everything while the phone is upright: the new game is played sideways. */
function rotatePrompt(): HTMLElement {
  const prompt = el('div', 'camp-rotate');
  prompt.append(el('span', 'camp-rotate-icon', '📱↻'), el('p', 'camp-lead', 'Turn your phone sideways'));
  return prompt;
}
