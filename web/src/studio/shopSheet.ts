// The bone shop's picture sheet (/luukauppa, development server only): every
// draft item on a black and a white dog, with its tier and price, to choose
// the catalogue from.

import { SHOP_ITEMS, type ShopItem, TIER_NAMES } from '../../shared/campShop.ts';
import { type CoatColour, collarItemId } from '../../shared/camp.ts';
import { type OutfitPart, SLOTS, pieceKey, placementOf, shapesCentre } from '../../shared/wardrobe.ts';
import { el } from '../dom.ts';
import { dogPicture, partElement } from '../ui/dogPicture.ts';
import './shopSheet.css';

const VIEW = '-56 -66 112 108';

function parts(item: ShopItem): OutfitPart[] {
  const look = item.look('elmo');
  const pieces = look.pieces?.map((p) => ({ key: pieceKey(item.id, p.key), shapes: p.shapes })) ?? [{ key: item.id, shapes: look.shapes }];
  return pieces.map(({ key, shapes }) => ({
    itemId: item.id,
    key,
    shapes,
    centre: shapesCentre(shapes),
    placement: placementOf(item.placedAs ?? key, 'elmo'),
  }));
}

function dressed(items: readonly ShopItem[], coat: CoatColour): SVGSVGElement {
  const wearsNeck = items.some((i) => i.slot === 'neck');
  const picture = dogPicture(coat === 'white' ? 'alma' : 'elmo', wearsNeck ? {} : { neck: collarItemId('green') }, 'sheet-dog', undefined, VIEW, coat);
  const ordered = [...items].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  picture.append(...ordered.flatMap(parts).map(partElement));
  return picture;
}

export function startShopSheet(root: HTMLElement): void {
  const page = el('div', 'sheet');
  page.append(el('h1', 'sheet-title', 'Bone shop — draft items'));

  const byId = (id: string) => SHOP_ITEMS.find((i) => i.id === `camp-${id}`)!;
  const looks = el('div', 'sheet-looks');
  for (const [label, ids] of [
    ['Ski day', ['ski-helmet', 'ski-goggles', 'puffer-jacket', 'snow-boots']],
    ['Mountain rescue', ['rescue-vest', 'rescue-barrel', 'trapper-hat', 'snowshoes']],
    ['Summit champion', ['aurora-crown', 'summit-medal', 'snowboard', 'snow-boots']],
  ] as const) {
    const card = el('div', 'sheet-look');
    card.append(dressed(ids.map(byId), 'black'), dressed(ids.map(byId), 'white'), el('p', 'sheet-name', label));
    looks.append(card);
  }
  page.append(el('h2', 'sheet-sub', 'Whole outfits'), looks);

  for (const tier of ['starter', 'regular', 'fancy', 'treasure'] as const) {
    const items = SHOP_ITEMS.filter((i) => i.tier === tier);
    const grid = el('div', 'sheet-grid');
    for (const item of items) {
      const card = el('div', 'sheet-card');
      const dogs = el('div', 'sheet-dogs');
      dogs.append(dressed([item], 'black'), dressed([item], 'white'));
      card.append(dogs, el('p', 'sheet-name', item.look('elmo').name), el('p', 'sheet-price', `🦴 ${item.price.toLocaleString('en')} · ${item.slot}`));
      grid.append(card);
    }
    page.append(el('h2', 'sheet-sub', TIER_NAMES[tier]), grid);
  }
  root.replaceChildren(page);
}
