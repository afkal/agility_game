---
title: Bone shop for Agility Camp
status: draft
created: 2026-12-20
---

# Bone shop for Agility Camp

## Goal

The biscuits (bones) a player collects in Agility Camp buy things in a shop:
outfit items for the dog first, later new courses, features and new dogs.
This closes the game's loop: run courses → earn bones → dress up and develop
your own dog → show it to friends.

## Decisions so far (2026-12-20)

| # | Decision |
|---|----------|
| S1 | **New items only.** The calendar's 24 items stay the calendar's prizes; Agility Camp gets its own wintry catalogue, drawn in the same shape format (`shared/wardrobe.ts`), with English names. |
| S2 | **Hybrid prices.** A few items are cheap, so the first buy comes soon; prices then climb, and most items are expensive. |
| S3 | **The shop sells more than outfits:** new courses, features later, and new dogs. Outfits come first. |
| S4 | **Every treat counts** (already live, f33c1b4): bones from unfinished runs count too. Trick points stay score only and buy nothing. |
| S5 | Placement: outfits are sold **inside the Dog tab** (no third tab for now); new courses are sold **on the Courses tab**, shown locked with their price. A Shop tab of its own can come later if the catalogue grows. |

## The economy

- **Balance = bones earned − bones spent.** Earned is today's total
  (finished runs plus unfinished-run treats). The menu bar shows the balance,
  not the lifetime total.
- **Earning rate today:** a finished run gives about 150–230 bones; a good
  Winter Summit run with the prize bone more.
- **Price ladder** (fixed prices, shown on each item):

  | Tier | Price | Roughly | Share of items |
  |------|-------|---------|----------------|
  | Starter | 100–200 | one run | 2–3 items |
  | Regular | 400–800 | 2–4 runs | a few |
  | Fancy | 1 200–2 500 | a week of play | most |
  | Treasure | 4 000–6 000 | a long goal | 2–3 items |

  Courses and dogs sit at the Fancy and Treasure tiers. Prices live in one
  table in `shared/`, so they can be retuned without touching the server.
- **Bought is kept forever.** No refunds, no selling back; the buy button
  asks once ("Buy Ski goggles for 800 bones?").
- **Test players** (test key) get everything free, as the calendar's test mode does.

## Catalogue

### Outfit items (phase 1)

About 12–16 new wintry items over the five slots (head, snout, neck, back,
paws), for example: knitted beanie, ear muffs, ski goggles, snowflake
headband, frosty scarf, ski jacket, snowboard on the back, mountain rescue
vest, snow boots, paw warmers, an aurora crown, a golden summit medal.
Each item has one look that fits every coat colour (no separate Elmo and
Alma versions). The collar stays the free starting item in the neck slot.

### Courses (phase 2)

Winter Wonderland is free and starts the game; Winter Summit costs 1 000
(decided 2026-12-23, see "Courses as built"). New courses, built with the
course editor, are bought right on the Courses tab: an unbought course shows
locked with its price, so the player sees what to save for, and tapping it
asks to buy. A bought course plays like the free ones.

### Features (later)

Things to buy that are not outfits: for example a sparkle trail behind the
dog, its own finish celebration, a flip effect, a sound pack. **Rule: a
feature never changes how far, how high or how safely the dog runs**, so
records and the leaderboard stay fair. A feature that changes play (say,
starting with an extra heart) would need its runs kept off the records.

### New dogs (later)

New breeds or coats to buy, each a dog of its own with its own name and
outfit. Needs new dog drawings and "several dogs per player" on the Dog tab.

## How it works

### Server

- New table `camp_purchases (player_id, item_id, price, created_at)`.
- `GET /api/camp/players/:id` adds `balance`, `owned` (item ids) and `outfit`.
- `POST /api/camp/purchases {playerId, itemId}`: the server looks the price up
  in the shared catalogue, refuses an unknown item, an item already owned, or
  a balance too small, and stores the buy. Two buys at the same moment cannot
  overspend (one transaction).
- `PUT /api/camp/players/:id/outfit {slot, item}`: wear an owned item, or
  clear the slot. The outfit is stored per player.

### Game

- The Dog tab is also the shop: it shows the dog in its outfit, and below it
  the items by slot with picture and price. Owned items are marked and put on
  or off with a tap. Tapping an unowned item **tries it on the dog** before
  buying. Items the player cannot afford yet show how many bones are still
  missing.
- The Courses tab lists locked courses with their price after the free ones.
- The dog runs the courses in its outfit (the game already draws outfits).

## Phases

1. **Outfit shop:** balance, purchases, outfit, shop in the Dog tab, try-on, 12–16 new items.
2. **Courses for bones:** locked courses with prices on the Courses tab, with the next new course.
3. **Features:** cosmetic effects.
4. **New dogs.**

## Open questions

- The first item list and its prices (a picture sheet to choose from, made in the course of phase 1).
- Should the balance count bones collected before the shop opens? **Settled 2026-12-23: yes.**

## Courses as built (2026-12-23)

Phase 2 came before phase 1: courses are sold, outfits are not yet.

- **Winter Summit costs 1 000 biscuits**, about six full runs of Winter
  Wonderland (191 treats at most). **Everyone buys it**, also players who had
  already run it; their biscuits count as payment and their records stay.
- Prices are `COURSE_PRICES` in `shared/levels/registry.ts`; a course not
  listed there is free.
- Purchases are in the table `camp_courses (player_id, course, price,
  created_at)`, and `POST /api/camp/courses {playerId, course}` buys. Buying
  again costs nothing. The server takes no runs or treats from a course that
  is not bought. `stats.treats` is now the balance; `stats.owned` lists the
  bought courses.
- The Courses tab shows a locked course with its price and how far the
  biscuits reach; a tap offers to buy it, or tells how many are missing.
- In test mode every course is open.

## Status of the outfit shop (2026-12-20)

**On hold, at the planning stage.** A first draft of 15 items and a picture
sheet exist (`web/shared/campShop.ts`, dev-only page `/luukauppa`, commit
85b9582). The user found the placements poor: only the ski goggles sat right
as drawn. Borrowing calendar items' placements does not work for new shapes;
when this resumes, each item needs fitting on the dog in the outfit studio
(or drawing against the measured silhouette) before the item list and prices
are chosen.
