---
title: Course Editor and a Vertical Winter Course - Plan
type: feat
date: 2026-12-13
topic: course-editor-and-vertical-winter-course
status: draft for discussion (nothing built yet)
parent: 2026-12-12-2053-feat-winter-course-and-wider-launch-plan.md
---

# Course Editor and a Vertical Winter Course - Plan

## Goal Capsule

- **Objective 1, the editor:** an interactive, semi-automatic course editor for Agility Camp. Place obstacles and build segments by hand, test-play a segment at once, let the bot judge it, and combine segments into a course. It answers open decision 6 ("content pipeline") of the parent plan.
- **Objective 2, the Winter Course redesign:** a truly challenging course whose upper route climbs far above the first screen, so following it to the end takes skill. The ground route stays finishable for everyone.
- **Hard constraint (unchanged):** calendar doors 1–24 play, score and validate exactly as before. The golden replay test (`web/tools/replays.test.ts`, `web/tools/replays.json`) must pass unchanged after every phase, including each course fingerprint.
- **Controls (unchanged):** taps and a double jump (triple with the power-up). No hold-to-jump, no new buttons. Every new climbing structure must be playable with taps alone.

## What Exists Today (and what it means for this plan)

| Piece | Where | What it gives us |
|---|---|---|
| Layout as data | `web/shared/course.ts` (`CourseLayout`) | A course is already plain data: lists of ground runs, branches, tables, cookies, power-ups, `upperRoutes`. Anything that produces a `CourseLayout` can be played. |
| Course builder | `web/shared/builder.ts` (`Builder`, 951 lines) | Code that lays obstacles out left to right from a cursor `x`, with cookie shapes and seeded randomness. Good "macros" (gift mountain, dog walk, `splitRoute`), but output only, no way back from layout to code. |
| Winter Course | `web/shared/levels/winter.ts` | ~60 builder calls, speed `doorSpeed(20)` = 257 px/s, three `splitRoute`s whose upper routes top out at 300–400 px above the snow. |
| Bot | `web/tools/bot.ts` | `survivalRun` plays a whole course on the real rules, tapping only when needed; `play` runs a tap plan from a cloned state. Pure TS, no Phaser, so it also runs in a browser Worker. |
| Reach check | `web/tools/cookie-reach.ts` | Climbing search: from safe landings, tries tap plans up to six landings deep. The seed of a route solver. |
| Course tests | `web/tools/winter.test.ts` | Lower route finishes (`lowerRoute`), upper routes richer, power-ups picked, triple-jump-only sky treats. |
| Studio | `web/tools/studio-plugin.ts` + `web/src/studio/` at `/asustestudio` | The pattern to copy: dev-server-only page (lazy import in `main.ts` behind `import.meta.env.DEV`) and a Vite plugin endpoint that writes a source file. Never in the build or on the game server. |
| Play scene | `web/src/game/PlayScene.ts`, `startGame.ts` | `startGame(host, { level })` plays any `Level` object. The camera already rises a little (`render()`: `targetY = max(0, min(bottomY, dogTop - HEADROOM))`), but it is clamped at the top of an 800-high world: nothing above about 700 px over the snow can be shown. |

Jump figures used below (from the task brief and constants): gravity 1800, jump 800, air jump 650; a double jump peaks about 351 px above the takeoff surface, a triple about 463. At 257 px/s a double jump that lands on a ledge level with the peak covers roughly 250–350 px of course. The view shows at least 560 px of height (`MIN_VIEW_HEIGHT`), at most 800.

## Part 1: The Course Editor

### 1.1 Where it runs

**Recommendation: a development-only page, `/ratastudio`, on the laptop's dev server**, built exactly like the outfit studio:

- `web/src/main.ts`: a second `import.meta.env.DEV` branch lazily imports `web/src/editor/editor.ts`. The production build drops it; the game server never serves it.
- `web/tools/course-editor-plugin.ts`: a Vite plugin (`apply: 'serve'`) with endpoints to list, read and write segment and course files, modelled on `studio-plugin.ts` (validate the body with a type guard, write a stable, pretty file, return `{saved:true}`).
- Desktop first (mouse, keyboard shortcuts, wheel zoom). A phone or tablet can open the same page over the LAN for test play, because test play uses the real touch controls.

Why not in the shipped game now: a player-facing editor needs moderation, saving to the server, and a phone-friendly UI. That is a later product decision (see *Open decisions*, D1), and the data format below keeps that door open.

### 1.2 How segments are saved: data, not code

**Recommendation: segments and courses are JSON data files in the repo; the builder stays as the code library of "macros".**

- `web/shared/segments/<id>.json`: one segment each.
- `web/shared/courses/<id>.json`: an ordered list of segments plus course settings.
- `web/shared/segment.ts`: the types, a strict validator, and `placeSegment(builder, segment)`.

Why data and not generated TypeScript: the editor must read what it wrote (code cannot be parsed back reliably), diffs of moved obstacles stay readable, the bot and tests can load any file by name, and the same files could later be sent from the server (player courses, new worlds) without a new app release. Code remains for things that are logic, not placement: the builder's macros, the physics, the rules.

Segment format (first version):

```ts
interface SegmentDef {
  id: string;            // file name, e.g. 'great-spruce'
  name: string;          // shown in the editor
  version: 1;
  length: number;        // px of course the segment takes, from its own x = 0
  world: 'winter';       // later 'indoors', 'factory', 'beach'
  /** What the author claims; the checks compare it with what the bot measures. */
  intent?: { upperSkill?: 'easy' | 'medium' | 'hard' | 'summit'; notes?: string };
  items: SegmentItem[];  // positions relative to the segment's start and the snow (y = 0 is GROUND_TOP)
}

type SegmentItem =
  // Primitives: one-to-one with CourseLayout entries.
  | { kind: 'ground'; x0: number; x1: number }           // ground runs; gaps are what is left out
  | { kind: 'branch'; x0: number; x1: number; y: number; route?: 'upper' }
  | { kind: 'table'; x0: number; x1: number; y: number; look?: 'house' | 'chimney' }
  | { kind: 'hurdle' | 'ring' | 'seesaw' | 'checkpoint'; x: number }
  | { kind: 'snowman'; x: number; y?: number }
  | { kind: 'cookie'; x: number; y: number; route?: 'upper' }
  | { kind: 'powerUp'; x: number; y: number; effect: EffectKind }
  | { kind: 'ice' | 'gust'; x0: number; x1: number }
  // ... one entry per CourseLayout list, plus the new climbing structures of 2.3.
  // Macros: a builder method run at x with its arguments, kept as one unit.
  | { kind: 'macro'; x: number; call: 'giftMountain' | 'dogWalk' | 'weave' | 'snowPile' | ...; args?: unknown[] };
```

- `placeSegment` offsets every item by the builder cursor `b.x`, pushes it into the right `CourseLayout` list, and groups `route: 'upper'` items into one `UpperRoute` spanning the segment, so `lowerRoute()` and all existing checks keep working.
- Macros run the existing builder method with the cursor moved to `x`; their output is still checked by the same validator rules (no overlap with the next item, ground under checkpoints).
- Courses can mix code and data: `winter.ts` may keep its code and call `b.segment(SEGMENTS['great-spruce'])` in the middle. That lets the redesign move one stretch at a time.
- Course file: `{ id, name, speed, mood, rules, stars, segments: [{ segment: 'forest-edge' }, { segment: 'great-spruce', mirror?: false }, ...] }`. The registry gets a `levelFromCourse(def)` that returns an ordinary `Level`.

Calendar safety: doors never call `segment()` and their layouts contain none of the new optional fields, so their fingerprints and replays cannot change. A test asserts that `JSON.stringify(levelForDay(d).build())` has no new keys for every door.

### 1.3 The editor screen

```
+----------------------------------------------------------------------------------+
| Segment: great-spruce  [Save] [Undo] [Redo]   Course: winter-v2 [Compose]          |
+-----------+----------------------------------------------------------+-----------+
| Palette   |                                                          | Properties|
|  ground   |   world view: pan (drag), zoom (wheel), grid snap 10 px  |  x0  1240 |
|  gap      |   - drawn with the game's own art functions              |  x1  1480 |
|  branch   |   - reach envelope from the selected ledge (ghost arcs)  |  y    620 |
|  table    |   - bot path and failure marks after a check             |  route ☑  |
|  cookie   |   - height rulers: 1st, 2nd, 3rd screen above the snow   |           |
|  spring   |                                                          | Checks    |
|  ...      |                                                          |  ground ✔ |
|  macros ▸ |                                                          |  upper  ✔ |
|           |                                                          |  skill 0.42|
+-----------+----------------------------------------------------------+-----------+
| [▶ Play from start] [▶ Play from cursor] [Invincible ☐] [Speed 1× / 0.5×] [Run checks]|
+----------------------------------------------------------------------------------+
```

- **Rendering:** a Phaser scene that draws a `CourseLayout` with the same `art.ts` functions as `PlayScene`, but with a free camera. Easiest path: split `PlayScene`'s static course drawing into a function both scenes call, so the editor never drifts from the game's look.
- **Editing:** click a palette item, click to place; drag to move; handles to stretch `x0/x1`; Delete; arrow keys nudge; Ctrl+D duplicates; multi-select with a box and move as a group; undo/redo of the item list. Every edit re-builds the layout from the segment (cheap: it is a few hundred items).
- **Semi-automatic aids** (the part that makes courses more inventive *and* honest):
  - **Reach envelope.** With a ledge or the snow under the cursor selected, draw the area a single, double and (dashed) triple jump can land on at the course speed, computed by the real physics (`play` from a synthetic state standing there with every tap timing). Placing the next branch inside the envelope is by construction reachable; placing it near its edge is by construction hard.
  - **Snap to reach.** Optional: a placed ledge snaps to the envelope's boundary minus a margin the author chooses ("tight", "fair", "easy").
  - **Treat suggestions.** For the selected jump arc, suggest cookie spots along the arc, using the builder's existing `SHAPES` table.
  - **Generate variants (later, Phase E8).** From a template ("staircase of N ledges rising H"), propose a few random variants, run the checks on each in a Worker, keep those inside the requested skill band, and let the author pick one to edit further.

### 1.4 Test play

- **Play from start / from cursor:** the editor builds a throwaway `Level` (`{ day: 900, name, speed, build: () => layout, rules }`) and calls the existing `startGame` in an overlay. "From cursor" starts as if from a checkpoint at the cursor x (the same code path as a checkpoint respawn in `game.ts`, `scrollWithHomeAt`), with a 600 px run-up of flat ground added in front of a lone segment.
- **Invincible** (editor only): hearts do not drop, so a long climb can be tried to the top on the first go. **Slow motion 0.5×** for learning a hard line.
- **Back to the editor** with the same view and the run's path drawn as a line, so "I fell off here" is visible. Esc or the pause screen's exit returns.
- Test play is the real game: same `PlayScene`, same touch input on a phone opened over the LAN.

### 1.5 Bot checks, in the editor and in CI

All checks are pure TS (`web/tools/…`), run in a Web Worker inside the editor and in `vitest` for every saved segment and course:

1. **Ground route finishes:** `survivalRun` on `lowerRoute(layout)`, no heart lost (exists).
2. **Treats reachable:** `cookie-reach`'s search, factored into `web/tools/reach.ts` so both the CLI and the editor use it.
3. **Upper route solvable:** a new **route solver** (`web/tools/route.ts`) that generalises `canReach`'s climbing search: a search over *landings* (dog standing on a ledge, keyed by ledge and x bucket) from the route's start to its last ledge, with single, double and triple tap plans. It returns the chain of landings and, for each hop, every tap timing that works.
4. **Skill figures** (see 2.4) for the upper route, shown on the editor and compared with the segment's `intent`.
5. **Course shape rules:** ground under each checkpoint, nothing overlapping, the view never asked to show more than it can (a ledge reached from below must be visible before the jump; see 2.1).

`web/tools/segments.test.ts` loads every `segments/*.json` and `courses/*.json` and runs checks 1–5; a red test blocks a merge just as the Winter Course tests do today. A CLI `npm run check:course -- <id>` prints the same report.

## Part 2: Vertical Courses

### 2.1 Camera

Today the camera eases toward the dog's top but is clamped at `scrollY >= 0`, the top of an 800-high world. For tall courses:

- **Course rule `rules.tall: true`** turns on the new camera; calendar doors and the current camera path stay as they are (the camera is drawing only, so replays are unaffected either way, but the calendar should also *look* the same).
- **No top clamp** when `tall`; the bottom clamp stays (never show below the snow).
- **Dead-zone follow:** while the dog stands on a ledge, keep its feet at about 70 % down the view, so at least ~390 px above it are visible on the smallest view (560 px), more than a double jump's 351. While rising, the camera leads upward a little; while falling, it follows faster (rate ~10 instead of 6) so a long fall never leaves the dog off screen.
- **Look-ahead for the next ledge:** if the next upper-route ledge ahead is higher than the view's top, bias the target up so it appears before the dog must jump. The shape-rule check (1.5, item 5) fails a segment where this is impossible on the smallest view.
- **Sky above the hills:** the background colour already fills empty sky; add parallax layers that live higher up (star field, aurora bands, the crowns of giant spruces) so height reads as height. Snowfall, cheers and confetti already offset by `scrollY` and need a check, not a rewrite.
- **Height cue:** a thin altitude marker at the screen's edge while above the first screen (1, 2, 3 notches), and a faint line where the snow is, so the player always knows how far a miss drops them.

### 2.2 Falling from high up

- Falling off the upper route drops the dog to whatever is below: a lower ledge, or the ground route. No heart is lost for the fall itself (the parent plan's rule "falling off the upper route only drops the dog to the ground route" stays).
- Long falls are where flips happen today (100 points per flip on a long double-jump fall). Tall courses give spectacular flip chains for free; the summit descent should be designed for them.
- **Safety nets** are a design tool: a mid-height ledge that catches a fall keeps a medium climb forgiving; the summit stretch deliberately has none.
- Ground under a tall route must have no gaps the dog could fall into from above without seeing them (shape rule).

### 2.3 New structures to climb (tap-only)

Each is an optional `CourseLayout` list (absent on calendar doors), with solids, art, sound, bot support and an editor palette entry. Proposed in order of value; the user picks which (D4).

| Structure | How it plays | Skill it asks | Notes |
|---|---|---|---|
| **Spring branch / bouncy gift** | Landing on it bounces the dog up by itself (~1.4× a jump); a tap right on the bounce adds a big boost (~520 px). | Timing a tap to a landing. | Deterministic, easy to solve. The single best "go up fast" piece. |
| **Crumbling branch** (snow-laden) | Drops ~0.4 s after the dog lands (shakes first). Respawns when the dog is past or after a checkpoint. | Keep moving; no resting. | State: a timer per branch, reset like snowballs on respawn. |
| **Moving branch** (lift) | Rides up/down or back/forth on a fixed period. | Reading and waiting for the right moment, which an auto-runner normally never asks. | Needs a course clock in `GameState`; positions are a pure function of it, so replays stay deterministic. |
| **Updraft** (warm chimney smoke / aurora wind) | A vertical column where gravity is reduced (like `gusts`, but up). Double jumps inside it go very high. | Entering the column at the right height and time. | Reuses the gust pattern in `effects`/`player`. |
| **Icy ledge** | A branch with the existing ice behaviour: the dog slides and jumps carry less. | Jump early. | Almost free: ice already exists on the ground. |
| **Icicle ceiling** | Icicles hanging under a ledge; a double jump that hits them knocks the dog down. | Choosing single vs double. | Reuses icicles and eaves. |

Deliberately left out: wall jumps (they need a second meaning for a tap near a wall, which is a control change) and climbing backwards (the course auto-scrolls; every climb goes up *and* forward).

### 2.4 Measuring "skill needed"

The route solver (1.5) gives, for every hop of the upper route, the set of tap timings that land the next ledge. From it:

- **Window per hop:** the widest run of consecutive working frames, for the first tap and for the air tap, in milliseconds. A 2-frame window is 33 ms (very hard), 8 frames is 133 ms (comfortable).
- **Chain length:** the number of hops between rests (a rest is a ledge or spring that resets timing, or a safety net that catches a miss).
- **Success estimate:** a Monte Carlo "player model" that follows the solver's best line with each tap shifted by random timing error, σ = 35 ms ("skilled") and σ = 70 ms ("child"). It reports the share of 500 runs that reach the route's last ledge. This one number is what the editor shows big, and what the tests hold within the band the segment claims:

| Band | Skilled player reaches the end | Child reaches the end |
|---|---|---|
| easy | > 90 % | > 70 % |
| medium | 60–90 % | 20–60 % |
| hard | 30–60 % | < 20 % |
| summit | 10–35 % | ~0 % |

The bands are a starting proposal, to be tuned against the family's real attempts (D3). The ground route is always checked as "child > 90 %".

## Part 3: The New Winter Course

A proposal to shape in the editor, not a final layout. Length about 3½ minutes at 257 px/s (~55,000 px), in three acts with checkpoints between them. Every act has an honest ground route with its own obstacles; the vertical routes are where the treats, the flips and the bragging rights are.

**Act 1 – Forest Edge (≈ 60 s, teaches).** Familiar calendar obstacles on the ground. A low treetops route (≤ 300 px, today's height) as the first split. Then the first **spring branch** over safe ground with a treat arc above it: the player learns the bounce where a miss costs nothing. A short **medium** climb to the top of the first screen (~600 px) ending in a long flip-friendly drop.

**Act 2 – The Great Spruce (≈ 70 s, the first real climb, band *hard*).** A split at a giant spruce trunk. The upper route climbs branch by branch to about **1,300 px** (second screen): springs, one **crumbling** stretch, an **icy ledge**. Two **safety nets** at ~450 and ~900 catch misses, so a miss costs treats, not the run. The crown has a treat ring and the act's big reward. The descent is a long drop designed for a flip chain. Ground route below: snowballs, ice patch, weave, the elf's snowball (with the shield power-up before it, as today).

**Act 3 – Aurora Ladder (≈ 70 s, band *summit*).** A **triple jump** power-up at the foot (8 s ≈ 2,050 px of course), **updrafts** and **moving branches** climbing to about **2,200 px** (three screens and more). A second triple jump waits *on* the route, at ~1,300 px: only a player still up there gets it, which is what carries them to the top. The last third has no safety nets. At the summit: a **summit treat** (a golden gingerbread star) and a bell that rings over the whole course. Then the longest fall of the game onto the finish stretch.

**Scoring:** the summit treat and the crown rewards are worth enough that the third star needs the upper routes (D2). Treat totals rise accordingly; the treat share for a star is recalculated so a strong ground-route run still gets two stars.

**Checks that define "done":** the ground route finishes for the bot with no heart lost and with every power-up missed (as today); every treat is reachable; Act 2's upper route measures *hard*, Act 3's *summit*; the family has played it and the summit has been reached by at least one person (the real test of "challenging but fair").

## Phases

Each phase is about one working session at today's pace. Every phase ends with the golden replay test unchanged.

| # | Phase | Delivers | Depends on |
|---|---|---|---|
| E1 | **Segment data and `placeSegment`** | `segment.ts` types + validator, `Builder.segment()`, `courses/` + `levelFromCourse`, `segments.test.ts`; one existing Winter stretch moved to JSON and shown to build byte-for-byte the same layout. | – |
| E2 | **Tall camera** | `rules.tall`, dead-zone follow without top clamp, high sky layers, altitude marker; a hand-written tall test segment to play on the phone. | – |
| E3 | **Route solver and skill figures** | `tools/route.ts`, `tools/skill.ts`, `reach.ts` factored out of `cookie-reach.ts`; `npm run check:course`; bands asserted in tests. | E1 |
| E4 | **Editor v1** | `/ratastudio`, plugin endpoints, view/pan/zoom with game art, place/move/stretch/delete, properties, undo, save/load segments. | E1 |
| E5 | **Test play and checks in the editor** | Play from start / cursor, invincible, slow motion, path overlay; Worker running checks 1–5 with marks on the view; reach envelope. | E2, E3, E4 |
| E6 | **Climbing structures** | Spring branch first, then the others the user picks (D4), one per sub-phase, each with bot support and a palette entry. | E3 (for checks) |
| E7 | **Composer and the new Winter Course** | Segment list → course file; build Acts 1–3 in the editor; tune by skill figures and family play. | E5, E6 |
| E8 | **Semi-generated variants** (optional) | Templates + random parameters, bot-filtered into a skill band, offered as starting points in the editor. | E5 |

E1, E2 and the spring branch of E6 are independent and could run in parallel sessions; E4 is the largest single phase and may need two sessions.

## Open Decisions (the user's)

- **D1 – Who uses the editor?** Only us on the laptop (recommended for now), or later also players in the app? The data format allows both; a player editor is a separate product decision with moderation and server storage.
- **D2 – Replace or add?** Redesign the existing Winter Course in place (the saved results of the current one stop being comparable), or keep today's as an easier course and add the vertical one as a second course (for example "Winter Summit")? Recommendation: keep the current one as the easy course and add the new one; the camp screen already lists courses (`CAMP_COURSES`).
- **D3 – How hard is "truly challenging"?** Who should reach the summit: a skilled adult in about one try out of five (proposed *summit* band), or rarer? Should the children reach Act 2's crown?
- **D4 – Which climbing structures?** Spring branch is recommended first. Pick the others: crumbling branch, moving branch, updraft, icy ledge, icicle ceiling.
- **D5 – Stars:** must the third star need the upper routes (proposed), or stay reachable from the ground route?
- **D6 – Should the editor's "Invincible" test mode also exist for the family** (a practice mode in the game), or stay an editor tool?

## Risks

- **Phone view height.** On the smallest view (560 px) a triple jump's 463 px leaves little room to show the target ledge. Mitigation: the look-ahead camera and a shape rule that fails segments the camera cannot show.
- **Solver cost.** A landing search across a 2,200 px climb with triple jumps may take seconds. Mitigation: search per hop from the previous landing only, cache by ledge, run in a Worker; tests use the same code with a time budget.
- **Editor scope creep.** The editor is a tool, not a product. E4 stops at what building the new Winter Course needs.
- **Determinism of moving parts.** Moving branches and crumbling timers must be pure functions of the game state, reset on respawn, so the bot, the replays and the server validation stay exact.
