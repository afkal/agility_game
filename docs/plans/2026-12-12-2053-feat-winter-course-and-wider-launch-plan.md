---
title: Winter Course and the Road to a Wider Launch - Plan
type: feat
date: 2026-12-12
topic: winter-course-and-wider-launch
status: draft for discussion
---

# Winter Course and the Road to a Wider Launch - Plan

## Goal Capsule

- **Objective:** Grow Agility Camp from a family Advent calendar into a real game that can ship on the App Store and Google Play. The first step is the **Winter Course** (Talvirata): one large, separate test course where the family tries the next game's mechanics before wider development.
- **Direction (decided 2026-12-12):** Fun and humour first. The game uses **generic platformer tricks**, not a simulation of real agility rules. The family has shown that developing your own dog and collecting outfit items is what hooks the children. That loop is the core of the future game. Mechanics serve it.
- **Hard constraint:** The Advent calendar is in production until 24 December, and the Christmas Eve course after that. Nothing may change how doors 1–24 play, score or validate.
- **Landscape (2026-12-13):** the new game's turn-your-phone prompt is part of the page, so it shows from the first moment on every upright screen; Android gets a 'Play sideways' button, and the home-screen install opens in landscape.
- **English (decided 2026-12-13):** the new game aims at an international audience, so its screens are in English: the camp screens, and the pause, finish and game-over screens through `src/game/texts.ts` (`ENGLISH`). The calendar stays Finnish (`FINNISH`). The course is the Winter Course.
- **Separate game (decided 2026-12-12):** the Winter Course lives in a new, separate game called **Agility Camp** at `/game/`, not inside the calendar. The new game is landscape from its first screen. It starts with a plain miniature schnauzer that the player names and colours, with no items; items and skills are earned in the new game. The calendar stays as it is, and a gift box under it, which opens once door 24 is finished, leads to the new game.
- **Status:** Draft for discussion. The decisions marked *open* below are the user's to make before or during the matching phase.

## Product Contract

### What the Winter Course is

- One long course, separate from the calendar. It is opened from the calendar the same way as the warm-up, once all 24 doors are cleared.
- Its own points and stars. It is not on the calendar leaderboard and its results are not saved yet.
- It mixes the best of the current obstacles with the new mechanics below, so the children can tell which ones are fun.
- It is always finishable on the lower route. A course test checks this.

### New mechanics to try

1. **Upper and lower route.** Some stretches have a safe ground route and a harder upper route (branches, roofs, gift mountains, platforms). The upper route has more and better treats.
2. **Power-ups.** First a **turbo** you collect: about 4 s at about ×1.4 speed, with a clear visual effect. The view speeds up with the dog. Magnet and shield follow later on the same mechanism, then a triple jump.
3. **Flip.** A third tap in the air, after the double jump, makes the dog do a 360° flip. Flips give trick points, and flips chained before landing give a multiplier. The controls do not change. A flip through a ring is a bonus, not a fault.
4. **Humour.** Every mechanic gets a funny reaction from the dog: a dizzy wobble after three flips, ears flapping in the turbo, a proud pose after an upper-route stretch. This is cheap and it is the brand.

### Points, biscuits and records (decided 2026-12-13)

- **Name:** the first course is **Winter Wonderland**, released for Christmas. A harder, taller course (working name Winter Summit) follows after Christmas, built with the course editor (see `2026-12-13-1200-feat-course-editor-and-vertical-winter-course-plan.md`).
- **Points** = treats × 10 + trick points + 50 per heart left (`shared/coursePoints.ts`). Each player's best on a course is its **record**, shown on the course card; the finish screen says "New record!" when a run beats it (a first finish counts).
- **Biscuits** are the currency: every finished run adds its treats to the player's balance, shown in the menu bar, for a shop of outfit items to come. Not every treat can be had in one run, since the routes rule each other out, so there is no "maximum" to chase.
- **Stars dropped:** they bought and opened nothing, and the second star (80 % of all treats) could not be reached once routes exclude each other (the bot took 59 of 191). If stars come back, for example to open worlds, their thresholds come from the editor's best-route figures, not from all treats. The database keeps its `stars` column for old rows; new rows store 0.

### Acceptance

- The Winter Course is finishable on the lower route alone. The test strips the upper route and runs the bot.
- Tests cover the turbo's effect on pace and the flip detection threshold.
- A regression test proves doors 1–24 play exactly as before (see Phase 1).
- All existing tests stay green.

## Planning Contract

### Phases

Each phase is about one working session at today's pace.

| # | Phase | Size | Releasable before 24 Dec? |
|---|---|---|---|
| 1 | Golden replay test for doors 1–24 | ½ | Yes, changes nothing |
| 2 | Hazard list, effects and pickups refactor | 1 | Yes, if Phase 1 shows no change |
| 3 | Course rules, Winter Course shell, own scoring and stars | 1 | Test mode only |
| 3b | The new game at `/game/`: title, sign-in, dog, courses; gift box under the calendar | 1–2 | Yes: the gift box opens only after door 24 |
| 3c | Bring a calendar dog and its items into the new game (family beta) — on hold | 1 | Yes |
| 4 | Upper and lower route (done) | 1–2 | In the new game |
| 5 | Flip (done, automatic on long falls) | 1 | In the new game |
| 6 | Turbo, magnet and shield (done) | 1–1½ | In the new game |
| 6b | Triple jump power-up (done) | ½–1 | In the new game |
| 7 | Hold-to-jump-higher experiment — dropped | – | – |

Flip comes before turbo because it does not affect course design. Turbo does.

### Phase 1: Golden replay test (done 2026-12-12)

- `tools/replays.json` holds two tapes for every door, the warm-up included:
  - the survival bot's taps, which finish the course without losing a heart
  - an idle run with no taps
- `tools/replays.test.ts` replays each tape and checks three things:
  - the course itself is unchanged, as a fingerprint of its layout
  - each second of the run is unchanged, from the dog's position and speed, the view, hearts, cookies, checkpoints and events
  - the end of the run is unchanged
- **Probes:** from the start of every second, a probe also plays on for 3 s without taps. The dog then runs into whatever lies ahead, so every obstacle and hazard on the course is covered, not only the ones the bot touches.
- **Verified:** the test failed for every real change tried:
  - removing a cookie from door 11
  - snowmen no longer costing a heart: 23 of 50 runs failed
  - gravity raised from 1800 to 1801: 30 of 50 runs failed
  - cookies made bigger
  
  A builder change that moved no cookie on any course passed.
- **Re-recording:** `npm run record:replays` records the tapes again. Run it only when a course is meant to play differently, and say so in the commit. The survival bot now lives in `tools/bot.ts`, shared with `npm run check:cookies`.

### Phase 2: Structure for growth (done 2026-12-12)

Before this phase, one new obstacle touched about seven places: layout, builder, game state, art, PlayScene, sound and the bot. `checkHazards` was a single `||` chain of eight checks.

- **Hazard list (done):** `HAZARDS` in `shared/game.ts` is a list of `{ kind, hurts }`.
  - `fall` always counts.
  - `edge` (left behind by the view) waits out the respawn grace.
  - `hit` waits out the grace and is shrugged off by a shield.
  
  A new obstacle that can hurt the dog adds one entry.
- **Effects (done):** `shared/effects.ts` holds `EFFECTS` with turbo (×1.4 for 4 s), magnet (+120 reach for 6 s) and shield (5 s), and `GameState.effects` holds the running ones. They act through three hooks:
  - the run's speed, for the view and the dog together, in `update`
  - the reach for treats, in `collectCookies`
  - the shield, in the hazard check
  
  With no effect running, the factors are exactly 1 and 0, so calendar doors are unchanged. Nothing grants an effect yet; Phase 6 adds the power-up pickups.
- **Treat look (done, decided 2026-12-12):** courses outside the calendar use bone-shaped dog biscuits instead of gingerbread men. `Level.treat: 'gingerbread' | 'biscuit'` defaults to gingerbread, and the Winter Course sets `biscuit`.
- **Pickups (changed):** the layout's `cookies` list stays as it is, because renaming it would change every door's course fingerprint for no gain in play. Power-up pickups get their own layout list in Phase 6.
- **Proof:** all golden replays are unchanged, and new tests cover turbo pace, running out, magnet reach and shield versus fall.
- **Not yet:** full obstacle modules that bundle logic and drawing. Wait until it is clear which obstacles stay.

### Phase 3: Course rules and the Winter Course shell (done 2026-12-12)

- **Course rules:** `Level.rules?: { tricks?, powerUps? }` (`holdJump` was dropped with Phase 7). Calendar levels leave it empty, so every new code path is off for them. Later phases read it.
- **The course:** the Winter Course is `WINTER` in `shared/levels/registry.ts` (built in `shared/levels/winter.ts`). Its day, 100, is only an id.
  - Speed: door 20's.
  - Mood: the northern-lights sky.
  - Treats: dog biscuits.
  - Content: the first version mixes the calendar's best obstacles, with four checkpoints.
  - The survival bot finishes it without losing a heart, and every biscuit can be reached (`npm run check:cookies -- 100`).
- **Opening:** a "❄️ Talvirata" button sits under the warm-up in the calendar. It shows in test mode, or once every door has a result.
- **Scoring:** points = treats × 10 + trick points + hearts × 50, from `shared/stars.ts`. The finish screen shows three stars, each with what it was for:
  - reaching the finish
  - 80 % of the treats
  - all hearts kept (with tricks on: or 300 trick points)
- **Saving:** none. The finish screen says the course is in testing, and the server refuses its runs, test mode included.
- **Titles:** calendar doors are titled "Luukku N · name", other courses by name only.
- **Still Christmassy:** the finish (Santa's tree and gate) and the course's checkpoint flags are still the calendar's. A winter finish can come later.

### Phase 4: Upper and lower route (done 2026-12-13)

- **Builder:** `b.splitRoute(lower, shape)` lays out the ground route with the usual builder calls in `lower`, then an upper route of spruce branches above the same stretch.
  - `treetops`: two steps up, then a row of branches about 300 up.
  - `high`: three steps up, then a row about 400 up, with longer gaps.
  - Each upper branch has three biscuits on it and one over the gap after it, so the upper route always has more treats than the ground below. Falling off only drops the dog to the ground route.
- **Layout:** `CourseLayout.upperRoutes` says which branches and cookies belong to each upper route; they are also in the ordinary lists, so the game draws them unchanged. Calendar doors have none, and their golden replays are unchanged. `lowerRoute(layout)` takes every upper route away.
- **Winter Course:** three split stretches: treetops over a hurdle and a snowman, high over snowballs, and treetops over an ice patch. 159 biscuits.
- **Tests:** `tools/winter.test.ts` runs the survival bot on the whole course (no heart lost) and on the ground route alone, and checks that each upper route has more treats than the ground under it.
- **Treat check:** `npm run check:cookies -- 100` finds every biscuit reachable. For an upper route's cookie it now climbs from where the route starts, up to six landings deep.

### Phase 5: Flip (done 2026-12-13)

- **Rule (changed 2026-12-13, after play-testing):** a flip is a special effect for really long jumps, and it comes by itself. When the dog reaches the top of a double jump, `fallTime` (`shared/tricks.ts`) works out how long the fall ahead will take, from the dog's speed and the course below it (snow, branches, tables, ramps). If it is at least `FLIP_MIN_FALL` (0.75 s), the dog turns once on the way down. A double jump from the snow falls for under 0.6 s and never flips; one off a treetop branch down to the snow does. Taps work exactly as they did before tricks.
- **Earlier versions:** first a double jump near the top of the first jump was a flip, then a third tap. Both were dropped: flips came by accident, and a turn started on the way down looked like a dive.
- **Same path:** the flip is drawing only; the dog flies exactly the same path with or without it (tested). The picture turns once round, forwards, in half a second, easing in and out, and is lifted while it turns so its lowest point keeps to the jump's path (the long, low dog turned on end reached further down and looked like it fell faster).
- **Points:** each flip is worth 100 times its place in the chain; the chain lasts until the dog stands on the snowy ground again. Since flips now land on the snow, a chain is rare. Trick points add to the run's points and count towards the third star (all hearts, or 300 trick points). The finish screen shows them; the server checks them (whole flips only, never on a course without tricks).
- **Look:** "+100" rises above the dog with a chime; the third flip in a chain leaves the dog dizzy. Each treat also shows a small "+10" rising from the dog, on calendar doors too.
- **Not on calendar doors (decided 2026-12-13):** flips were tried on calendar doors just for show and taken out again: they stay a surprise of the new game, and the calendar stays as it was through the season. Calendar doors keep the "+10" for each gingerbread.
- **Measured on the Winter Course:** in random runs over an upper route, flips came only from jumps off branches 250–400 above the snow, in about one run in five.

### Phase 6: Power-ups (done 2026-12-13)

- **Pickups:** the layout has an optional `powerUps` list (`PowerUpSpot`: x, y, kind). Calendar doors have none, so their course fingerprints and golden replays are unchanged. `Builder.powerUp(kind)` puts one on its own 300-wide stretch of snow at running height: running on picks it up, jumping over it misses it. Picking one up starts its effect from `shared/effects.ts` (turbo ×1.4 for 4 s, magnet +120 reach for 6 s, shield for 5 s). Losing a heart ends running effects, and power-ups ahead of the checkpoint come back.
- **On the Winter Course:** a turbo after the second flag, before a 2600-long stretch with treats and nothing to jump; a magnet before the high upper route; a shield just before the elf's snowball.
- **Look:** round icons that bob on the course (orange with a lightning bolt, red with a horseshoe magnet, blue with a shield). Picking one up shows "Turbo!", "Magnet!" or "Shield!" with a chime. While running: orange speed lines behind the dog, a faint red ring as far as the magnet reaches, a blue bubble round the dog. Each blinks in its last second.
- **Bot:** the survival bot picks up all three on its way and finishes without losing a heart; it also finishes with every power-up taken away.

### Phase 6b: Triple jump power-up (done 2026-12-13)

- **Rule:** a fourth power-up, `tripleJump`, lasts 8 s. While it runs, a third tap in the air after the double jump jumps once more, as strongly as the double jump (`Dog.canTripleJump`, `Dog.tripleJumped`, reset on landing). The controls stay taps. A flip is judged again at the top of a triple jump, so a triple jump from high up can flip.
- **Reach, measured:** a double jump gets the dog's top about 351 above the snow, a triple jump about 463. `Builder.sky(length)` lays arcs of three treats at 420 and 400 above the snow over easy ground: out of a double jump's reach, fair for a triple jump. With a fixed tap rhythm the browser run took one or two of each three; good timing takes all.
- **On the Winter Course:** a triple jump before a 1800-long stretch of sky treats (three arcs, nine treats), all passed within the power-up's 8 s (the last arc at about 6.7 s; a fourth arc at 8.75 s was out of time), between the second branch run and the high upper route.
- **Look:** a green icon with three chevrons, "Triple jump!" on pickup, and green chevrons under the dog's paws while it runs: bright while the third jump is still unused, faint once it is spent.
- **Checks:** the treat-reach check also tries three-tap plans while the power-up runs; tests cover the higher reach, one third jump per time in the air, and the sky treats.

### App icon for Agility Camp (done 2026-12-13)

- The new game has its own icon, not wintry, since later courses may be indoors, at a factory or on a beach: the black schnauzer flying over a red and white agility bar, on one flat warm yellow (a first version with a yellow disc on navy looked busy). It is drawn by `tools/camp-icon.ts` and saved as `public/icons/camp-512.png`, `camp-192.png` and `camp-apple-touch.png`. The calendar keeps its Santa-hat icon.

### Humour reactions (first set done 2026-12-13)

- `src/game/reactions.ts` holds the dog's reactions. They change only how the dog looks and what it says, never the game state, so calendar doors and golden replays are untouched.
- **Turbo:** the dog leans forward and runs with bigger, eager bounds.
- **Upper route:** running at least three quarters of an upper route on high, the dog says "Top dog!" (with a chime) at its far end and puffs its chest out: nose up, a little bigger, for under a second.
- **Sky treat:** a treat taken above a double jump's reach shows "Yum! +10".
- Already there: dizzy stars after three chained flips. Ideas left: ears flapping in the turbo (needs ears as their own picture), a "Boing!" when the shield shrugs a hit off.

### Phase 7: Hold to jump higher — dropped (2026-12-13)

- **Tried and taken out:** a switch made a quick tap jump lower and a held one as high as before. After trying it, the user kept the taps and the double jump: the double jump is a decision made in the air, a tap is the clearest control on a phone, and every course, the flip and the bot's checks are built on it. The user's first idea, a long press reaching as high as today's double jump and replacing it, was dropped for the same reasons.

### Phase 3b: The new game at /game/ (first version done 2026-12-12)

- **Page:** a second page in the same build, `game/index.html`, served at `/game/`. It shares the engine (`shared/`, the play scene) with the calendar and has its own screens in `src/camp/`, built for landscape: a title screen, sign-in, the dog, and the course list. In portrait it asks the player to turn the phone.
- **Accounts:** for the family beta, the same accounts and PIN codes as the calendar. A player already signed in to the calendar on the phone is signed in to the new game too. Accounts are redone for the store release (anonymous device profile, optional Sign in with Apple or Google).
- **The dog:** the new game's dog is stored apart from the calendar's dogs, in its own table. It is a miniature schnauzer with a name, a coat colour (black, grey or white first; salt-and-pepper and black-and-silver need markings and come later) and a collar in a colour the player picks. It wears nothing else at first.
- **Courses:** the Winter Course is the first course. Its results are saved since phase 3d.
- **Calendar:** the Winter Course button left the calendar. A gift box under the doors opens once door 24 has a result (in test mode at once) and links to the new game ("Aksaleiri jatkuu!"). Closed, it is a greyed-out present with no words.

### Phase 3d: Front-page menu and stats (done 2026-12-13)

- **Navigation:** a lasting navigation along the bottom with two tabs, Dog and Courses, so no screen needs a back button. The game opens on Courses.
- **Dog tab:** the dog as a card in the middle of the screen; tapping it opens the editor (still under the Dog tab). More dogs will sit beside it later.
- **Courses tab:** the new game's courses (`CAMP_COURSES`) as cards side by side, for now only the Winter Course in the middle, each with its best stars and points.
- **Stats:** every menu screen has a bar on top with the game's name and, in the corner, stars earned (each course's best, out of three per course), biscuits collected and runs finished.
- **Saving:** finished runs are saved in `camp_runs`. The server works out the points and stars itself from treats and hearts, as the calendar does.

### Phase 3c: Bring a calendar dog along (family beta) — on hold

- **On hold (2026-12-12):** the user is not sure bringing calendar dogs and items over is a good idea. Not built until decided.

- In the new game, "Bring your dog from the Advent calendar" copies the calendar dog's name, look and won items.
- The calendar's items become a **Christmas collection** in the new game, kept apart from its own items. The same model can later give a yearly Advent calendar, run as an event inside the new game, its own collection.

## Release Gates

- **Before 24 December:** Phases 1–2, only when the golden replay test is unchanged. The new game can go live at `/game/` at any time: the calendar's only link to it is the gift box, which opens after door 24 (in test mode at once). Phases 4–7 are built in the new game.
- **After 24 December:** Everyone who finishes door 24 finds the gift box and the new game. Anything touching controls is released.
- **Never during December:** changes to scoring, cookie counts or validation of doors 1–24.

## Road to a Wider Launch

These decisions shape the architecture, so they are listed now even though building them comes later.

### Core loop (decided direction)

Run courses → earn treats and items → dress up and develop your own dog → show it to friends. The family has validated this loop. Everything below serves it.

### Open decisions

1. **Your own dog.** Today's dogs are drawn from the family's own dogs. A wider game needs players to create their own dog (breed or body shape, colours, ears, tail, name). Outfit items must then fit every body shape. The measured-leg approach used for socks and boots (HIND_LEG / FRONT_LEG) is a start. This is the biggest art decision.
2. **Audience.** Children only (App Store Kids category: no third-party analytics or ads, a parental gate) or everyone. It decides what social features are possible.
3. **Social model.** The family PIN generalises to a **camp**: a private group joined with an invite code, with its own leaderboard and reactions. It is safe without moderation, and it fits the name.
4. **Worlds instead of a calendar.** The Winter Course becomes the first world, then spring, summer and autumn. Seasonal events such as an Advent calendar return each year as limited-time content.
5. **Earning model.** Paid upfront, free with a one-time unlock, or free. No ads and no energy timers in a children's game.
6. **Content pipeline.** 24 hand-coded courses do not scale to a full game. A course editor, or semi-generated courses that the bot verifies, builds on the existing studio and bot.

### Technical path

- Wrap the existing web and Phaser game with Capacitor for iOS and Android.
- Courses ship inside the app and play offline. Apple rejects thin web wrappers, and offline play is better for children anyway.
- The server stays for camps, leaderboards and reactions. Accounts move from PIN and secret id to an anonymous device profile, with an optional Sign in with Apple or Google.
- Beta through TestFlight and Play internal testing, with a few families outside your own.

### Suggested milestones

1. Winter Course test (this plan, December–January).
2. Decide the audience, your own dog and the earning model from what the Winter Course shows.
3. Own-dog editor and outfits that fit any dog.
4. Capacitor build, offline courses and the camp model.
5. First world with 20–30 courses, then a closed beta.
6. Store release.
