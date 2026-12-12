// The Advent calendar: the main view with 24 doors.

import type { Calendar, RosterEntry } from '../api.ts';
import { type DoorState, daysUntilFirstDoor } from '../../shared/calendar.ts';
import { WARMUP, levelForDay } from '../../shared/levels/registry.ts';
import type { DogId } from '../../shared/profiles.ts';
import { SLOTS_TOP_DOWN, itemById } from '../../shared/wardrobe.ts';
import { dogLook } from '../game/dogs.ts';
import { button, el } from '../dom.ts';
import { dogPicture } from './dogPicture.ts';
import { doorDisplay } from './flow.ts';
import { reactionButtons, reactionTally } from './reactions.ts';
import type { Reaction } from '../../shared/reactions.ts';

export interface CalendarActions {
  openDoor: (day: number, state: DoorState) => void;
  changeDog: () => void;
  showProfile: () => void;
  /** Start the warm-up course straight away; it has no leaderboard. */
  practise: () => void;
  /** React to a dog on the starting line for today, or take it back with null. */
  react: (entry: RosterEntry, kind: Reaction | null) => Promise<void>;
}

export function calendarScreen(
  playerName: string,
  dog: DogId,
  calendar: Calendar,
  roster: RosterEntry[] | null,
  actions: CalendarActions,
): HTMLElement {
  const screen = el('div', 'screen calendar');
  const header = el('header', 'calendar-header');
  header.append(
    el('h1', 'title', 'Agility Camp'),
    el('p', 'who', `${playerName} ja ${dogLook(dog).name}`),
  );
  const tools = el('div', 'calendar-tools');
  tools.append(button('small', 'Koirat ja varusteet', actions.changeDog), button('small', 'Oma pelaaja', actions.showProfile));
  header.append(tools);
  if (calendar.testMode) header.append(el('p', 'test-badge', 'testitila'));

  const countdown = daysUntilFirstDoor(calendar.today);
  const waiting = countdown !== null && !calendar.testMode;
  const intro = el('div', 'calendar-intro');
  if (waiting) {
    intro.append(
      el('p', 'countdown', countdown === 1 ? 'Ensimmäinen luukku aukeaa huomenna!' : `Ensimmäinen luukku aukeaa ${countdown} päivän päästä!`),
    );
  }
  // The warm-up course is open all the time, and is the thing to do while waiting.
  const warmup = el('button', 'warmup');
  warmup.type = 'button';
  warmup.append(el('span', 'warmup-name', `🏁 ${WARMUP.name}`), el('span', 'warmup-note', 'vapaa harjoittelu'));
  warmup.addEventListener('click', actions.practise);
  intro.append(warmup);

  const grid = el('div', 'doors');
  const { today } = calendar;
  const isToday = (day: number) => today.month === 12 && today.day === day;
  for (const door of calendar.doors) {
    const state = doorDisplay(door.state, Boolean(levelForDay(door.day)));
    const next = waiting && door.day === 1;
    const node = el('button', `door door-${state}${isToday(door.day) || next ? ' door-today' : ''}${next ? ' door-next' : ''}`);
    node.type = 'button';
    node.append(el('span', 'door-number', String(door.day)));
    if (state === 'open') {
      node.append(el('span', 'door-note', door.best === null ? 'Avaa!' : `★ ${door.best}`));
    } else if (state === 'coming-soon') {
      node.append(el('span', 'door-note', 'Tulossa'));
    } else if (state === 'locked') {
      node.append(el('span', 'door-note', '🔒'));
    }
    node.disabled = state === 'closed';
    node.addEventListener('click', () => actions.openDoor(door.day, door.state));
    grid.append(node);
  }
  screen.append(header, intro, grid, giftBox(calendar));
  if (roster && roster.length > 0) screen.append(startingLine(roster, actions.react));
  return screen;
}

/** Everyone who has joined, each with their dog as it is dressed. */
function startingLine(roster: RosterEntry[], react: CalendarActions['react']): HTMLElement {
  const section = el('section', 'starting-line');
  section.append(el('h2', 'starting-line-title', `Lähtöviivalla (${roster.length})`));
  const list = el('ul', 'starting-line-list');
  for (const entry of roster) {
    const item = el('li', 'starting-line-player');
    // Tapping a dog shows it bigger, in all its gear.
    let tally = reactionTally(entry.reactions);
    const open = button('starting-line-open', '', () =>
      section.append(
        dogCloseUp(entry, async (kind) => {
          await react(entry, kind);
          // The counts under the dog follow along.
          const fresh = reactionTally(entry.reactions);
          tally.replaceWith(fresh);
          tally = fresh;
        }),
      ),
    );
    open.setAttribute('aria-label', `${entry.name} ja ${dogLook(entry.dog).name} isompana`);
    open.append(
      dogPicture(entry.dog, entry.outfit, 'starting-line-dog'),
      el('span', 'starting-line-name', entry.star ? `${entry.name} ⭐` : entry.name),
      el('span', 'starting-line-dog-name', dogLook(entry.dog).name),
      tally,
    );
    item.append(open);
    list.append(item);
  }
  section.append(list);
  return section;
}

/** A player's dog, big, with the names of what it wears. */
function dogCloseUp(entry: RosterEntry, react: (kind: Reaction | null) => Promise<void>): HTMLElement {
  const backdrop = el('div', 'card-backdrop');
  const card = el('div', 'card dog-close-up');
  card.setAttribute('role', 'dialog');
  const close = () => backdrop.remove();
  const worn = SLOTS_TOP_DOWN.flatMap((slot) => {
    const id = entry.outfit[slot];
    const item = id ? itemById(id) : undefined;
    return item ? [item.look(entry.dog).name] : [];
  });
  const gear = el('ul', 'dog-close-up-gear');
  gear.append(...worn.map((name) => el('li', '', name)));
  card.append(
    el('h2', 'card-title', `${entry.name}${entry.star ? ' ⭐' : ''}`),
    el('p', 'dog-close-up-dog', dogLook(entry.dog).name),
    dogPicture(entry.dog, entry.outfit, 'dog-close-up-picture'),
    gear,
    reactionButtons(entry, react),
    button('secondary', 'Sulje', close),
  );
  backdrop.append(card);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  return backdrop;
}

/** Whether the Winter Course is open: in test mode, or once every door has a result. */
/** The gift under the calendar opens once door 24's course is run, and in test mode before that. */
export function giftOpen(calendar: Calendar): boolean {
  return calendar.testMode || calendar.doors.some((d) => d.day === LAST_DOOR && d.best !== null);
}

const LAST_DOOR = 24;

/** A gift box under the doors. Opened, it leads to the new game. */
function giftBox(calendar: Calendar): HTMLElement {
  if (!giftOpen(calendar)) {
    // No words: a wrapped present tagged with the last door says it waits for Christmas.
    const box = el('div', 'gift gift-closed');
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', `Joululahja, joka aukeaa luukun ${LAST_DOOR} jälkeen`);
    box.append(el('span', 'gift-icon', '🎁'), el('span', 'gift-tag', String(LAST_DOOR)));
    return box;
  }
  const box = el('a', 'gift gift-open');
  box.href = '/game/';
  const text = el('span', 'gift-text');
  text.append(el('strong', 'gift-title', 'Aksaleiri jatkuu!'), el('span', 'gift-note', 'Uusi peli ja uudet radat.'));
  box.append(el('span', 'gift-icon', '🎁'), text);
  return box;
}
