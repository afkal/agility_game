---
title: "Snow Cave: a layered cave course for Agility Camp"
type: feat
status: draft
date: 2026-12-20
---

# Snow Cave

## Goal

A third camp course after Winter Wonderland and Winter Summit: a long snow
cave with a floor and three galleries above it. **The higher the gallery, the
harder it is to reach and the more treats it holds.** The top gallery can only
be reached with a booster, the triple jump. The cave's own obstacles are
**falling icicles** (many of them in places) and **rolling snowballs** (a
whole avalanche of them in one stretch).

Built in the course editor, from the pieces Winter Summit already uses, plus a
cave look and a few small new mechanics. Like the other camp courses it keeps
its own record, has its own points (`ownPoints`), and shows no treat total.

## What exists today (and what that means for the cave)

- **Tall courses** (`rules.tall`): the camera follows the dog up and down, with
  an altitude readout. The cave uses it.
- **Ledges:** branches (drawn as ice shelves in the cave), springs (a bounce of about 250 px by itself, about
  520 px with a tap), crumbling branches. The `climb` pattern builds a staircase
  of them to a height.
- **Boosters** (`powerUp` piece): turbo 4 s, magnet 6 s, shield 5 s,
  **triple jump 8 s** (a third jump in the air after the double jump).
- **Reach, roughly:** jump about 180 px, double jump about 350 px, spring jump
  about 520 px, spring jump + double jump about 640 px. The triple jump adds
  roughly another air jump on top. The exact numbers come from the bot and a
  test, as with the summit jump.
- **Falling icicles** (`icicleRow`): hang from an eave at **ground level only**;
  some drop when the dog is about 340 px away and stick in the snow as spikes.
  The eave above them blocks a jump.
- **Snowballs** (`snowballs`): roll towards the dog **along the ground only**,
  never on ledges.
- So icicles and snowballs belong on the **cave floor** today. Putting icicles
  up in the galleries is new work (see "New mechanics").

## The cave in layers

| Layer | Height above the floor | How you get there | Feel |
|---|---|---|---|
| **Floor** | 0 | You are already there | The main route. Always passable, home of the icicle halls and the snowball avalanche. Few treats. |
| **Lower gallery** | about 400–550 px | Ice-shelf steps, a double jump | Calmer than the floor and a refuge from the snowballs. *Easy–medium.* More treats. |
| **Crystal gallery** | about 900–1,100 px | Springs and crumbling ice shelves from the lower gallery | *Medium–hard.* Many treats; the triple jump booster waits here. |
| **Crystal crown** | about 1,600 px | **Only with the triple jump**, from a spring at the end of the crystal gallery | The reward: the prize bone (×25) and a treat arc. A missed jump falls safely onto the crystal gallery. |

**Branching (decided 2026-12-20):** the cave forks at several places on each
level. From the floor there are several openings up to level 1, from level 1
several up to level 2, and from level 2 up to level 3. A climb that fails
leaves the dog on the level it was on, which carries on; it can try again at
the next fork. So each level is a tunnel of its own running alongside the
others, with forks up between them, rather than one climb per act.

Rules held by tests and the bot (same spirit as the summit):

- **The floor always finishes.** No tier is mandatory, except possibly one
  short underground stream (see open questions).
- **A fall never lands in danger it could not see:** each gallery has the one
  below it as a safety net.
- **The crown needs the triple jump.** A spring jump with a double jump falls
  short of the crown by a clear margin (at least about 60 px) from anywhere on
  the launch spring; with the triple jump it reaches from anywhere on the
  spring. A test holds both, like `summit.test.ts`.
- **The booster is close enough.** The triple jump lasts 8 s, so it sits on the
  crystal gallery about 3–4 s of running before the launch spring: enough time
  to get there, not enough to waste.

## The course, in acts (about 3 minutes, about 50,000 px)

1. **Cave Mouth** (about 35 s, easy). From snow and daylight into the cave. A
   few single icicles on the floor, one of which drops, to teach them. The
   first short lower gallery over solid floor, with a treat arc, so going up is
   learnt where a miss costs nothing. Flag.
2. **Icicle Hall** (about 45 s, medium). The floor runs under a long hall of
   icicles: rows of them, several dropping, in a rhythm the player has to read.
   The lower gallery runs above the whole hall as the calmer, harder-to-reach
   alternative with more treats. A first spring climb to a short crystal
   gallery. Flag.
3. **Snowball Tunnel** (about 40 s, medium). An avalanche on the floor: many
   snowballs in quick succession (for example 8–10 in about 6 s). A **shield**
   on the floor just before it for those who stay low. The lower gallery above
   is the escape route: it is reached by a climb right before the tunnel. Flag.
4. **Crystal Shaft** (about 50 s, hard). The tallest stretch, with all four
   layers. Crumbling ice shelves and springs up to the crystal gallery; the
   **triple jump booster** on it; at its end the launch spring and the jump to
   the **Crystal crown** with the prize bone. From the crown a long fall back
   to the floor: room for a flip chain (Dizzy!). Flag.
5. **Exit** (about 15 s, easy). Out of the cave into the light, the finish.

Route values (to check with the bot, as with the summit's 32 vs 28): the floor
alone gives the least; each layer up clearly more; the crown with its prize
bone the most.

## Look

- **New mood `cave`:** dark blue walls of ice and packed snow in the
  background, a jagged roof edge with hanging icicles drawn at the top of the
  view, faint glowing ice crystals (cyan, a little lilac) that thicken higher
  up, in place of the summit's stars and northern lights. Snowfall is replaced
  by slowly drifting ice glitter.
- **Light at both ends:** daylight in the cave mouth and at the exit.
- **No branches at all (decided 2026-12-20):** the whole cave is made of ice
  and snow. Every ledge is a shelf of ice or packed snow (they still play as
  ledges: the dog jumps up through them from below and lands on top), springs
  are snow cushions on ice, crumbling ledges are cracked ice. Each level reads
  as a tunnel floor of snow with the ice wall behind it.
- **Floor icicles:** the cabin eave they hang from becomes a low rock-and-ice
  overhang of the cave roof (same size and the same solid, a new picture).

## New mechanics

**Needed:**

1. **Cave mood:** background, roof edge, crystals, glitter (drawing only).
2. **Cave art** for ledges, springs, crumbling ledges and the icicle overhang
   (drawing only, chosen by the mood).
3. **Icicles under ledges** (in the first version, decided 2026-12-21): single
   icicles hanging under an ice shelf, dropping onto the level below when the
   dog comes near, as the floor icicles drop onto the floor. The shelf takes the
   place of the cabin eave. (Shelves are ledges: a jump from below passes up
   through them, so the icicle itself, not the shelf, is what a jump meets.) Needs the icicle's height to come from its shelf
   instead of the ground, in the rules, the bot, the drawing and the editor (a
   new piece, or an option on `icicleRow`: which shelf it hangs from).
4. **The course** itself, `shared/courses/snow-cave.json`, made in the editor,
   with a `CAMP_COURSES` entry ("Snow Cave", ❄️ or 🧊, "Climb the ice galleries
   to the crystal crown"). The server keeps its record apart, as for the summit.

**Later, if play asks for them:**

5. **Icicle ceiling** (on the editor plan's list): icicles under a ledge that
   knock the dog down if a double jump reaches them, so the player chooses
   between a single and a double jump.
6. **Icy ledges:** a shelf with the ice behaviour the floor already has.
7. **Snowballs in the galleries** rolling along a shelf (snowballs are
   ground-only today).

Everything new is opt-in by layout lists, as with springs, so the calendar
doors, Winter Wonderland and Winter Summit play exactly as before, and the
golden replays stay unchanged.

## Phases

1. **Icicles under ledges:** the rule, the bot, a test (an icicle under a shelf
   drops onto the level below, sticks there as a spike, and a respawn hangs it
   again), and the editor piece.
2. **Look:** the cave mood and art, tried on a short test course in the editor.
3. **Course:** acts 1–5 (floor icicles, icicles under the shelves, snowballs,
   ice shelves, springs, crumbling ice, boosters, the prize bone), bot checks
   and a crown test; family play.
4. **Polish** from play: route values, spacing of the icicle rhythm, the
   avalanche's density.

**Done when:** the floor finishes without boosters; every treat is reachable;
the crown is reachable only with the triple jump, from anywhere on the launch
spring; the family has played it and someone has reached the crown within a
few tries.

## Phase 1 as built (2026-12-21)

- **Rule** (`shared/game.ts`): a falling icicle may carry `top`, the top of the
  shelf it hangs under. It hangs from 14 px below that (the shelf's
  thickness) and, if it drops, falls onto the highest fixed surface below its
  tip (the floor, a table, a branch or a spring; crumbling ledges may be gone,
  so they do not count), where it sticks as the same 44 px spike. With nothing
  below it falls out of the world. Shelf icicles get no eave. Icicles without
  `top` are exactly as before (golden replays unchanged).
- **Drawing:** the game draws each icicle from its own hang and floor; the
  cabin eave only for icicles over the snow.
- **Editor:** icicles are now an editable list ("Icicle" in *Place by hand*).
  Placed below a shelf, an icicle hangs from the lowest shelf above the
  click; placed with no shelf above, it hangs from an eave over the snow. A
  hand-placed icicle has a *Drops* checkbox. Icicles laid by `icicleRow` can be
  moved and removed like other items.
- **Lint:** a shelf icicle must hang under a shelf with its `top`, and its tip
  must leave at least 150 px (as under an eave) above what is below, so a dog
  can run under one that stays hanging.
- **Tests:** a shelf icicle drops onto the floor and sticks as a spike, drops
  onto a lower shelf when there is one, lets the dog run under it when it
  stays, has no eave, and hangs again after a respawn; lint warnings for a
  missing shelf and too little room.

## Decisions (2026-12-21)

- **Forks:** several openings up from each level; a failed climb leaves the dog
  on its level, which carries on. No mandatory climb, so no underground stream.
- **All ice and snow:** no branches anywhere.
- **Icicles under the shelves** in the first version, as well as on the floor.
- **The triple jump booster** only on level 3 (the crystal gallery), earned by
  climbing; none on the floor.
- **Dark cave** with glowing crystals.
- **About 3 minutes**, five acts.
