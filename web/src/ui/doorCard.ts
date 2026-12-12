// An opened door: the level's name, its leaderboard and the play button.

import type { LeaderboardEntry } from '../api.ts';
import type { DoorState } from '../../shared/calendar.ts';
import type { Level } from '../../shared/levels/registry.ts';
import { dogLook } from '../game/dogs.ts';
import { button, el } from '../dom.ts';

/** Places shown with a medal. */
const MEDALS = ['🥇', '🥈', '🥉'];

/** The door's best results: a medal or place, the player and dog, and the points. */
function leaderboard(entries: LeaderboardEntry[]): HTMLElement {
  const list = el('ol', 'leaderboard');
  let place = 0;
  entries.forEach((entry, i) => {
    // Equal scores share a place.
    if (i === 0 || entry.score !== entries[i - 1]!.score) place = i + 1;
    const row = el('li', `leaderboard-row${place <= 3 ? ` leaderboard-top leaderboard-place-${place}` : ''}`);
    const who = el('span', 'leaderboard-who');
    who.append(
      el('span', 'leaderboard-name', `${entry.name}${entry.star ? ' ⭐' : ''}`),
      el('span', 'leaderboard-dog', dogLook(entry.dog).name),
    );
    row.append(
      el('span', 'leaderboard-place', MEDALS[place - 1] ?? `${place}.`),
      who,
      el('span', 'leaderboard-score', `${entry.score} p`),
    );
    list.append(row);
  });
  return list;
}

export function doorCard(
  day: number,
  state: DoorState,
  level: Level | undefined,
  entries: LeaderboardEntry[] | null,
  actions: { play: () => void; close: () => void },
  /** For a locked door: the door to finish first. */
  firstToFinish?: number,
): HTMLElement {
  const backdrop = el('div', 'card-backdrop');
  const card = el('div', 'card');
  card.setAttribute('role', 'dialog');
  card.append(el('h2', 'card-title', level ? (day === 0 ? level.name : `Luukku ${day} · ${level.name}`) : `Luukku ${day}`));

  if (!level && state === 'open') {
    card.append(
      el('p', 'lead', 'Tämän luukun rata on jo valmis. Päivitä sivu, niin uusin versio latautuu.'),
      button('primary', 'Päivitä sivu', () => location.reload()),
    );
  } else if (!level) {
    card.append(el('p', 'lead', 'Tämän luukun rata on tulossa pian.'));
  } else {
    card.append(el('h3', 'card-subtitle', 'Parhaat tulokset'));
    if (entries === null) {
      card.append(el('p', 'lead', 'Tuloksia ei saatu ladattua.'));
    } else if (entries.length === 0) {
      card.append(el('p', 'lead', 'Kukaan ei ole vielä juossut tätä rataa. Ole ensimmäinen!'));
    } else {
      card.append(leaderboard(entries));
    }
    if (state === 'locked') {
      card.append(el('p', 'lead', `🔒 Luukut aukeavat järjestyksessä. Juokse ensin luukku ${firstToFinish ?? 1} maaliin.`));
    } else {
      card.append(button('primary', 'Pelaa', actions.play));
    }
  }
  card.append(button('secondary', 'Sulje', actions.close));
  backdrop.append(card);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) actions.close();
  });
  return backdrop;
}
