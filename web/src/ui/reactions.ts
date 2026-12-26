// Reactions on the starting line: their icons, the buttons in a dog's
// close-up, the counts under each dog, and the note about new ones.

import type { RosterEntry } from '../api.ts';
import type { DogId } from '../../shared/profiles.ts';
import { REACTIONS, REACTION_NAMES, type Reaction, type ReactionCounts } from '../../shared/reactions.ts';
import { dogLook } from '../game/dogs.ts';
import { el } from '../dom.ts';

const SVG = 'http://www.w3.org/2000/svg';
const EMOJI: Record<Exclude<Reaction, 'cookie'>, string> = { heart: '❤️', star: '⭐', tree: '🎄' };

/** A gingerbread man like the ones on the courses. */
function gingerbreadIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-14 -20 28 38');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('reaction-cookie');
  const add = (tag: string, attributes: Record<string, number | string>) => {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, String(v));
    svg.append(node);
  };
  const dough = '#bd6e30';
  const icing = '#fffaf0';
  add('circle', { cx: 0, cy: -12, r: 7, fill: dough });
  add('rect', { x: -7.5, y: -12, width: 15, height: 22, rx: 7, fill: dough });
  add('rect', { x: -13, y: -7, width: 26, height: 6, rx: 3, fill: dough });
  add('rect', { x: -8.5, y: 4, width: 6.4, height: 13, rx: 3, fill: dough });
  add('rect', { x: 2.1, y: 4, width: 6.4, height: 13, rx: 3, fill: dough });
  for (const x of [-2.5, 2.5]) add('circle', { cx: x, cy: -13.5, r: 1.2, fill: icing });
  for (const y of [-2, 3]) add('circle', { cx: 0, cy: y, r: 1.5, fill: icing });
  return svg;
}

/** A reaction's icon. */
export function reactionIcon(kind: Reaction): HTMLElement {
  const icon = el('span', 'reaction-icon');
  if (kind === 'cookie') icon.append(gingerbreadIcon());
  else icon.textContent = EMOJI[kind];
  return icon;
}

/** The reactions a dog has had, the ones it has any of, small under its picture. */
export function reactionTally(counts: ReactionCounts): HTMLElement {
  const tally = el('span', 'reaction-tally');
  for (const kind of REACTIONS) {
    if (counts[kind] === 0) continue;
    const item = el('span', 'reaction-tally-item');
    item.append(reactionIcon(kind), el('span', '', String(counts[kind])));
    tally.append(item);
  }
  return tally;
}

/**
 * The reaction buttons in a dog's close-up: one choice a day, tapped again to
 * take it back. On your own dog they only show what others gave.
 */
export function reactionButtons(entry: RosterEntry, react: (kind: Reaction | null) => Promise<void>): HTMLElement {
  const box = el('div', 'reactions');
  const note = el('p', 'reactions-note');
  const row = el('div', 'reaction-buttons');
  const draw = () => {
    row.replaceChildren(
      ...REACTIONS.map((kind) => {
        const chosen = entry.mine === kind;
        const b = el('button', `reaction-button${chosen ? ' chosen' : ''}`);
        b.type = 'button';
        b.disabled = entry.self;
        b.setAttribute('aria-pressed', String(chosen));
        b.setAttribute('aria-label', `${REACTION_NAMES[kind]}, ${entry.reactions[kind]}`);
        b.append(reactionIcon(kind), el('span', 'reaction-count', String(entry.reactions[kind])));
        b.addEventListener('click', async () => {
          for (const other of row.querySelectorAll('button')) other.disabled = true;
          try {
            await react(chosen ? null : kind);
            note.textContent = noteText();
          } catch {
            note.textContent = 'Yhteys palvelimeen ei onnistunut. Yritä uudelleen.';
          }
          draw();
        });
        return b;
      }),
    );
  };
  const noteText = () =>
    entry.self
      ? 'Muut pelaajat voivat antaa koirallesi sydämiä, pipareita, tähtiä ja kuusia.'
      : entry.mine
        ? `Annoit tänään: ${REACTION_NAMES[entry.mine]}. Voit vaihtaa sen tai perua napauttamalla uudelleen.`
        : `Anna ${dogLook(entry.dog).name}lle yksi reaktio päivässä.`;
  note.textContent = noteText();
  draw();
  box.append(row, note);
  return box;
}

/** A note on the calendar about the reactions the player's dogs have had since last time. */
export function reactionNews(news: { dog: DogId; kind: Reaction; count: number }[], close: () => void): HTMLElement | null {
  if (news.length === 0) return null;
  const box = el('div', 'reaction-news');
  box.setAttribute('role', 'status');
  const dogs = [...new Set(news.map((n) => n.dog))];
  for (const dog of dogs) {
    const line = el('p', 'reaction-news-line');
    line.append(el('span', '', `🎉 ${dogLook(dog).name} sai uusia reaktioita:`));
    for (const n of news.filter((item) => item.dog === dog)) {
      const item = el('span', 'reaction-tally-item');
      item.append(reactionIcon(n.kind), el('span', '', String(n.count)));
      line.append(item);
    }
    box.append(line);
  }
  const ok = el('button', 'link-button reaction-news-close', 'Kiva!');
  ok.type = 'button';
  ok.addEventListener('click', close);
  box.append(ok);
  return box;
}
