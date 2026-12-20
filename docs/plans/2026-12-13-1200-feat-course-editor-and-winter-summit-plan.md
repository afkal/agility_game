---
title: Course Editor and Winter Summit - Plan
type: feat
date: 2026-12-13
topic: course-editor-and-winter-summit
status: plan (nothing built); D3, D4, D6 open
parent: 2026-12-12-2053-feat-winter-course-and-wider-launch-plan.md
---

# Course Editor and Winter Summit - Plan

## Goal Capsule

- **Objective 1, the editor:** a development-only tool for making Agility Camp's courses as good as possible. Courses become data built from **pieces** (named design patterns with parameters). A **checking bot** reports what each course asks of the player and what it pays. A **2D visual editor** places and tunes pieces, re-rolls stretches, shows jump arcs and bot results, and lets you play from any point. A **generator** that drafts whole courses comes last. This answers open decision 6 ("content pipeline") of the parent plan.
- **Objective 2, Winter Summit:** a second, truly challenging course for after Christmas. Its upper routes climb far above the first screen, so following them to the end takes skill, and its ground route stays finishable for everyone. It is built in the editor.
- **Winter Wonderland** (the current course, renamed in commit `0d69740`) ships for Christmas as it is, possibly polished. Nothing in this plan is needed before 24 December, and nothing in it may change how Winter Wonderland plays.
- **Hard constraint (unchanged):** calendar doors 1–24 play, score and validate exactly as before. The golden replay test (`web/tools/replays.test.ts`, `web/tools/replays.json`) passes unchanged after every phase, course fingerprints included.
- **Controls (unchanged):** taps and a double jump (a triple jump with the power-up). There is no hold-to-jump and there are no new buttons. Every new climbing structure works with taps alone.
- **Not in scope:** a player-facing editor, sharing courses, and scoring or currency changes. The bot scores through the game's own functions (`shared/coursePoints.ts` for the new game, `shared/score.ts` for the calendar).

## Decisions

| # | Decision | Status |
|---|---|---|
| D1 | Who uses the editor | **Decided:** a development tool only, like the outfit studio. |
| D2 | Replace or add | **Decided:** add. Winter Wonderland stays as the easier course; Winter Summit is a second course, built after Christmas. |
| D3 | How hard is "truly challenging" | **Decided 2026-12-13:** the upper route is challenging but doable after a few tries. The climbs a run must make rate at most *medium*; only the optional summit jump may be *hard*. Nothing on the Summit is *tight*. |
| D4 | Which climbing structures | **Decided 2026-12-13:** the spring branch (for the climbs and the summit jump) and the crumbling branch (for the summit stretch). |
| D7 | Must the Summit have a ground route | **Decided 2026-12-13:** no. Lakes force the dog up: a lake cannot be jumped over, and falling in costs a heart. Partway, an island of solid ground (with a flag) gives a fresh chance to start climbing, so the difficulty stays fair. |
| D8 | The summit reward | **Changed 2026-12-20:** one golden **prize bone** worth 25 treats near the far end of the reward ledge, so reaching the ledge is enough for the whole prize (family play: a heap of treats paid only for landing early on the ledge). A treat spot may carry a `value`; the counter, the points, the course total the server checks and the upper-route lint count it at its worth. *(First decision, 2026-12-13: a dense cluster of treats.)* |
| D9 | Look of the new things | **Decided 2026-12-13:** wintry, not Christmassy. The course is *Winter* Summit, not Christmas: no baubles, candy stripes, gift wrapping or Santa. Snow, ice, frost, bare and snowy spruces, northern lights. |
| D5 | Stars | **Void.** Stars were dropped in `0d69740`. A course shows the player's **record**: points = treats × 10 + trick points + 50 per heart left. Each run's **biscuits** add to a balance for a shop to come. *(2026-12-20)* Every treat collected counts towards the balance, also from runs that do not finish (out of hearts, quit, or the game hidden or closed; `POST /api/camp/treats`); only finished runs count as runs or records. Trick points stay score only. The in-game treat counter on these courses shows no total, since the routes rule each other out. If stars ever return, their thresholds come from the bot's best-route figures. |
| D6 | Invincible test mode for the family | **Open.** It is an editor tool for now. Should it also become a practice mode in the game? |

## What Exists Today

Code on the feature branch (`feat/2026-11-26-1019-…`):

| Piece | Where | What it gives us |
|---|---|---|
| Layout as data | `web/shared/course.ts` (`CourseLayout`) | A course is already plain data: lists of ground runs, branches, tables, cookies, power-ups and `upperRoutes`. Anything that produces a `CourseLayout` can be played. |
| Builder | `web/shared/builder.ts` | Lays obstacles out left to right from a cursor `x`, with cookie shapes and **one seeded random stream shared by all calls** (`random`, plus `variety` for the varied cookie shapes). It only produces layouts; nothing turns a layout back into builder calls. |
| Winter Wonderland | `web/shared/levels/winter.ts` | About 60 builder calls at `doorSpeed(20)` = 257 px/s. Three `splitRoute`s whose upper routes top out 300–400 px above the snow. Four power-ups. `ownPoints: true`. |
| Bot | `web/tools/bot.ts` | `survivalRun` plays a whole course on the real rules, tapping only when it has to. `play` runs a tap plan from a cloned state. Pure TypeScript with no Phaser, so it also runs in a browser Worker. |
| Reach check | `web/tools/cookie-reach.ts` | A climbing search that tries tap plans from safe landings, up to six landings deep. It takes **6–11 minutes** on Winter Wonderland. |
| Course tests | `web/tools/winter.test.ts` | The lower route finishes, upper routes pay more, power-ups get picked up, and the sky treats need a triple jump. |
| Studio pattern | `web/tools/studio-plugin.ts`, `web/src/studio/`, `/asustestudio` | A dev-server-only page (lazy import in `main.ts` behind `import.meta.env.DEV`), plus a Vite plugin endpoint that writes a source file. Neither is in the build or on the game server. |
| Play scene | `web/src/game/PlayScene.ts`, `startGame.ts` | `startGame(host, { level })` plays any `Level` object. The camera rises a little (`targetY = max(0, min(bottomY, dogTop - HEADROOM))`), but it is clamped at the top of an 800-high world, so nothing more than about 700 px above the snow can be shown. |
| Scoring | `web/shared/coursePoints.ts`, `web/shared/score.ts` | The game's own points functions, which the bot calls. |

Jump figures (from the constants): gravity 1800, jump 800, air jump 650. A double jump peaks about 351 px above the surface the dog jumped from; a triple jump about 463. At 257 px/s, a double jump onto a ledge near its peak covers about 250–350 px of course. The view always shows at least 560 px of height (`MIN_VIEW_HEIGHT`) and at most 800.

### Corrections to the user's spec, after reading the code

- **"Checks take seconds, not minutes"** cannot hold for an exhaustive search of a whole course: `check:cookies` already takes 6–11 minutes on Winter Wonderland. The bot therefore checks **one piece at a time** from a few entry states, caches the results, and joins the routes at the end. It has a **quick mode** (seconds, for the editor and the tests) and a **full mode** (minutes, run before a release). See Part 2.
- **"The bot tries power-up use":** power-ups are picked up automatically by running into them, so using one is just a choice of route. The bot handles it as a route through the course, not as a separate action.
- **"Exact theoretical maximum":** an exact maximum needs every combination of routes. Adding up each piece's best haul along the best route between pieces is accurate enough, and that is what the report gives.
- **"A horizontal timeline":** the editor view must be **2D**, because Winter Summit's routes climb several screens high.
- **"The bot checks the calendar as a regression":** the golden replays already check the calendar more strictly, tap by tap. A bot run on the doors can be added as an extra, but nothing else depends on it.
- **"Convert the current course identically":** the builder draws from one random stream shared by the whole course, so a piece cannot have a seed of its own without moving the cookies of every piece after it. Converted courses therefore keep the shared stream (`seedMode: 'course'`), and new courses get one seed per piece (`seedMode: 'piece'`), which is what makes a local re-roll possible (1.3).

## Part 1: Courses as Data, Made of Pieces

### 1.1 Files

- `web/shared/courses/<id>.json`: one course. It sets speed, look, rules, `seedMode` and an ordered list of pieces.
- `web/shared/pieces/`: the **pattern library**. It is code: each pattern is a function from parameters and a seed to layout items, and most patterns wrap existing builder methods.
- `web/shared/courseData.ts`: the types, a strict validator, `buildCourse(def)` → `CourseLayout`, and `levelFromCourse(def)` → an ordinary `Level` for the registry.

Courses are stored as data rather than generated TypeScript because the editor must read back what it wrote, because diffs of moved objects stay readable, and because the bot and the tests can load any course by name. Patterns stay code because they are logic, not placement.

### 1.2 A piece = pattern + parameters + overrides

```ts
interface PieceDef {
  id: string;                 // stable within the course, e.g. 'spruce-climb-1'
  pattern: PatternName;       // 'routeSplit' | 'turboLaunch' | 'flipTower' | 'tripleTower'
                              // | 'obstacleStraight' | 'rest' | 'checkpoint' | 'climb' | builder methods ...
  params: Record<string, number | string | boolean | string[]>;   // checked against the pattern's schema
  seed?: number;              // for seedMode 'piece'
  locked?: boolean;           // re-roll leaves it alone
  overrides?: {
    move?: Record<ItemId, { dx: number; dy: number }>;   // drag a single bone, ledge, obstacle or power-up
    remove?: ItemId[];
    add?: LayoutItem[];       // hand-placed extras, in piece-local coordinates
  };
}
```

- **The pattern** makes a piece re-rollable and lets the generator reason about it. **The overrides** carry fine tuning by hand.
- **Pieces never box the design in (2026-12-13, after the user doubted editing in pieces):** a piece may be as large as a whole act, and a **`freeform`** pattern makes nothing by itself: everything in it is hand-placed (`overrides.add`). A long climb that does not fit any pattern is one freeform piece. Pieces are there for what needs them (the bot's per-piece check and cache, re-roll, reuse in later courses, the generator), not as a rule for how to draw a course. Rule of thumb: cut a course into pieces at checkpoints and where routes join, where the dog's state is known.
- Every item a pattern makes has a **stable id** (`<piece>/<role>#n`, for example `spruce-climb-1/ledge#3`), so an override survives a re-roll whenever the pattern still makes that item. When it no longer does, the editor marks the override as stale and does not drop it silently.
- **Pattern metadata** (in code, next to the pattern): its parameter schema with ranges, a difficulty level from 1 to 5 (or a function of the parameters), the mechanics it `introduces` and `requires` (for example `turbo`, `tripleJump`, `flip`, `spring`), whether it has an upper route, and its entry and exit (ground or a height, and any running effect).
- The first patterns come from what Winter Wonderland already uses (every builder method), plus the spec's named patterns: **route split**, **turbo launch** (turbo picked up high, then a long jump to a bonus island), **flip tower**, **triple-jump tower** (treats only a triple jump reaches), **obstacle straight**, **rest and checkpoint**. The climbing structures of 4.3 add **climb** patterns later.

### 1.3 Randomness and re-roll

- `seedMode: 'course'`: one builder with the course seed, with pieces placed in order, exactly as `winter.ts` does today. This is required for an identical conversion. Re-rolling a piece here changes the pieces after it, so the editor offers it only after you switch the course to `'piece'` mode, which it warns will move cookies.
- `seedMode: 'piece'`: each piece builds from its own seed, so a re-roll changes only that piece. The pieces after it shift sideways if its length changes and are otherwise untouched. This is the mode for Winter Summit and every new course.

### 1.4 Converting Winter Wonderland

`courses/winter-wonderland.json` reproduces `winterCourse()` exactly, and a test proves it: `buildCourse(json)` deep-equals `winterCourse()`, and the golden replay fingerprint is the same. Only then does the registry switch to the JSON. Because the conversion is identical, it is safe at any time, but it is not needed for 24 December and can wait until after.

Calendar safety: doors never go through `buildCourse`, and their layouts gain none of the new optional fields. A test asserts that every door's `build()` has no new keys.

### 1.5 Phase 1 as built (2026-12-13)

- `shared/pieces/patterns.ts`: 26 patterns. `steps` (a run of builder calls as one piece), `freeform` (snowy ground; everything in it hand-placed), `routeSplit` (an upper route over a ground stretch of steps), and one pattern for each builder method Winter Wonderland uses. Each has a parameter schema (number ranges, enums, lists, nested steps, defaults), a difficulty 1–5, the mechanics it introduces and requires, and whether it lays an upper route.
- `shared/courseData.ts`: `CourseDef` and `PieceDef`, `buildCourse`, `levelFromCourse`, and a strict validator (`courseProblems`, `parseCourse`) that names every problem: unknown fields, patterns or parameters, missing or out-of-range values, duplicate piece ids, a calendar day, malformed item ids.
- `Builder.reseed(seed)` gives each piece its own random sources in `seedMode: 'piece'`; calendar doors never call it.
- Overrides work on cookies, power-ups, branches, hurdles, snowmen, rings, snow piles and tables: move shifts `x`/`x0`/`x1` and `y`/`top`; remove also takes the item out of its upper route; add places items from the piece's start. An override naming an item the piece did not make is an error (the editor will show it as stale).
- `shared/courses/winter-wonderland.json`: 14 pieces cut at the flags and where routes join, `seedMode: 'course'`, seed 100. The registry builds `WINTER` from it, and `shared/levels/winter.ts` is gone. A test pins the layout's SHA-256, recorded from the code version: identical, and it stays so until the course is meant to change.
- Tests (`shared/courseData.test.ts`): the fingerprint, the validator's messages, per-piece seeds leave other pieces alone, overrides, every pattern lays out and validates, and calendar doors have no `powerUps` or `upperRoutes`. The golden replays are unchanged.

## Part 2: The Checking Bot (`npm run check:level <id>`)

The most important part: the editor shows its findings, the tests enforce them, and the generator relies on them.

### 2.1 How it searches

- **One piece at a time.** Every piece is searched from a small set of **entry states**: on the ground at the piece's start at course speed, plus the exit states that earlier pieces can actually produce (on a ledge at a given height, with a power-up running and a given amount of it left). The search is a discrete time-step search over tap plans (single, double, and triple with the power-up) with pruning: landings are keyed by ledge and x bucket and only the best few kept, as `cookie-reach.ts` does, but per piece and to any depth within the piece.
- **Cache** keyed by a hash of the piece's built items, its entry state, the course speed and rules, and a rules version. Editing one piece re-checks only that piece and whatever its new exits reach.
- **Joining routes:** pieces become a graph of exit states, and the best and easiest routes through the course are paths through that graph.
- **Quick mode** (target: under about 10 s for a whole course, cached far less): fewer entry states, coarser timing steps and a capped depth. It runs in the editor (in a Worker) and in `vitest`.
- **Full mode** (minutes): every entry state and full timing resolution. It runs before a release and as `npm run check:level -- --full <id>`.
- `cookie-reach.ts` becomes a thin wrapper over the same code, so there is only one search.

### 2.2 What it reports

1. **Finishable on the easiest route with no power-ups**, without losing a heart. This is required, in tests, for every course of the new game.
2. **Upper and lower route separately:** the best haul (treats, trick points) and the difficulty of each.
3. **Unreachable treats and power-ups**, with their positions.
4. **Difficulty profile along the course:** for every jump on the best route, the timing window, meaning the widest run of tap frames that work, in milliseconds, for the first tap and the air tap. A 2-frame window is 33 ms (very hard); 8 frames is 133 ms (comfortable). Narrow and steep jumps are flagged.
5. ~~**Success estimate**~~ (replaced by relative bands, see 2.3) per upper route: a player model follows the bot's best line, with every tap shifted by a random timing error of σ = 35 ms ("skilled") or 70 ms ("child"), and reports the share of 500 runs that reach the route's end. This number decides a route's band (4.4).
6. **Maximum points** through `coursePoints`: each piece's best haul along the best route, with flips counted at the game's trick points and full hearts.

The output is a text report for the CLI and JSON for the editor. `web/tools/courses.test.ts` runs the quick mode on every course of the new game: finishable, no unreachable treats unless the course allows them, and every upper route inside the band its piece claims.

### 2.3 Phase 2 as built (2026-12-13)

- `tools/level/search.ts`: the beam search. Every few frames each state taps or not; states that lose a heart drop out; alike states (height band, vertical speed, jumps left, x bucket, running power-ups, and whether the run has been up on a route this piece) merge, keeping more points; a cap per height band keeps the beam small, so upper and ground runs both survive. Treats the coarse beam misses get a finer local beam from its own snapshots before them (high ones first), then exact one-, two- and three-tap plans frame by frame. States are copied with a plain deep copy that shares the layout and the fixed solids: `structuredClone` took 76 % of the time, and the copy is checked to give identical futures.
- `tools/level/check.ts`: `checkCourse(def, 'quick' | 'full')` searches piece by piece (pieces with an upper route with the finer step), carrying the best exit states of each height band into the next piece. The report: the ground route with upper routes and power-ups taken away finishes; reachable and unreachable treats and power-ups; per piece the treats reached and its difficulty; for route pieces the best upper and ground haul, each with its own difficulty; the timing window of every tap on the best line; the best line's treats, trick points and points via `coursePoints`; flags in words. `buildCourseWithPieces` gives each piece's span.
- **Difficulty is relative, not a probability (decided 2026-12-13).** An earlier draft estimated how often a skilled player and a child get along each upper route (Monte Carlo with σ 35/70 ms). The user found absolute probabilities meaningless, since they rest on an invented error model; what matters is comparing pieces and routes with each other and with how they feel to play. So: a tap's window is how far it may move earlier or later (up to 250 ms each way, the other taps staying put) with the dog still coming down on the same thing (the same ledge, branch or the snow, within 50 px of height, so slopes count as one place) and coming to no harm for 1.5 s. A piece or route is rated by its tightest tap: easy ≥ 150 ms, medium ≥ 100, hard ≥ 50, tight below.
- `npm run check:level [-- --full] [--json] [id ...]`: text or JSON, exit code 1 if a course does not finish or has unreachable treats. `tools/courses.test.ts` runs the quick check on every file in `shared/courses/`.
- **Winter Wonderland, quick mode (9 s), full mode (13 s):** finishes without power-ups; all 191 treats and all four power-ups reachable; best line 151 treats. The three upper routes rate easy in both modes (tightest hops about 250–270 ms). The tightest move is jumping into the floating tunnel in tunnel-and-icicles for the treats inside (50 ms quick, 33 ms full) — optional, since the dog can run under it.
- **Known limit:** ratings follow the best line found, so an optional fancy move on that line (a precise air jump for a treat) can rate a piece harder in one mode than the other (turbo-run: easy in quick, hard in full). Ratings of the safe way through a piece would need a search for the most relaxed line; worth it only if the editor shows the noise matters.
- Not yet: the cache (quick mode is already about 8 s), and rebuilding `cookie-reach.ts` on this search (it still works on its own).

## Part 3: The Visual Editor (`/ratastudio`, dev server only)

### 3.1 Where it runs and how it saves

- `web/src/main.ts` gets a second `import.meta.env.DEV` branch that lazily imports `web/src/editor/editor.ts`. The build drops it.
- `web/tools/course-editor-plugin.ts` is a Vite plugin (`apply: 'serve'`) that lists, reads and writes `courses/*.json`. Like `studio-plugin.ts`, it validates with a type guard, writes stable, pretty JSON, and answers `{saved:true}`.
- It is desktop-first (mouse, keyboard shortcuts, wheel zoom). A phone on the LAN can open the same dev server to test-play with real touch.

### 3.2 The screen

```
+----------------------------------------------------------------------------------+
| Course: winter-summit  [Save] [Undo] [Redo]  seedMode: piece   [Check quick|full]   |
+-----------+----------------------------------------------------------+-----------+
| Pieces    |   2D world view: pan, zoom, 10 px grid                    | Piece     |
|  routeSplit|   - drawn with the game's own art                         |  climb    |
|  climb    |   - height rulers: 1st, 2nd, 3rd screen above the snow    |  seed 812 |
|  turboLaun.|   - jump arcs from the chosen point                       |  steps 6  |
|  flipTower|   - bot routes; unreachable treats in red                 |  rise 280 |
|  rest     |   - piece outlines, lock icons, stale overrides           |  [Re-roll]|
|  ...      |                                                          |  [Lock]   |
|           |                                                          | Lint      |
|           |  ~~~~~~~~~~ difficulty profile strip ~~~~~~~~~~           |  ⚠ 2      |
+-----------+----------------------------------------------------------+-----------+
| [▶ Play from here] [Invincible ☐] [Speed 1× / 0.5×]   max 4 210 pts | ground ✔ upper: hard 41 % |
+----------------------------------------------------------------------------------+
```

- **Drawing:** a Phaser scene draws the `CourseLayout` with the same `art.ts` functions as `PlayScene`, but with a free 2D camera. `PlayScene`'s static course drawing becomes a function that both scenes call, so the editor always matches the game.
- **Jump arcs:** from any chosen point (on the snow, a ledge, or a moment in the air), the editor draws the area a single, double and triple jump can reach, and the same with turbo running, all computed with the real physics at the course speed. A ledge inside the area can be reached; one near its edge is hard by construction.
- **Bot overlay:** the best and easiest routes as lines, unreachable treats and power-ups in red, the difficulty profile as a strip under the view (it follows the horizontal pan), and each upper route's band and tightest tap.
- **Editing:** add, remove and reorder pieces; tune parameters in the properties panel; drag single objects (each drag becomes an override); multi-select; undo and redo.
- **Re-roll and lock:** re-roll the selected piece, or every unlocked piece in a selected stretch, with new seeds. Locked pieces stay. Re-rolls can be filtered: "keep only results whose upper route is *hard*" asks the quick bot to try a few seeds in the Worker and offers the first ones that pass.
- **Play from here:** builds a throwaway `Level` and runs the real `startGame` in an overlay, starting at the cursor as if from a checkpoint (the same respawn path in `game.ts`, `scrollWithHomeAt`). Options: **invincible** (hearts do not drop, so a long climb can be tried to the top), and **slow motion 0.5×**. Back in the editor, the run's path is drawn over the course.
- **Lint** (the generator's rules, as warnings first, 3.3).

### 3.3 Lint now, generator later

The spec's generator rules become **lint checks** in the editor and the CLI report, so they shape hand-made courses before any generator exists:

- Difficulty rises in waves, and an intense stretch is followed by a rest or a checkpoint.
- A mechanic first appears alone and safe (its `introduces` piece); it is combined with others only later (pieces that `require` it).
- A reward is visible before it can be reached, for example golden treats high up shown before the turbo.
- The two routes have different profiles: the upper route is risky and pays well; the lower route is safe.
- A checkpoint stands on solid ground, nothing overlaps, and the camera can show each ledge before the jump to it (4.1).

The **generator** (last phase) assembles a draft course from pieces using the same rules, a seed and a length. It sends every draft through the quick bot and re-rolls the ones that fail. The draft then opens in the editor to be worked on; it is never a finished course.

### 3.4 Phase 3a as built (2026-12-13)

The editor is split in two. 3a is the working base:

- `/ratastudio` on the dev server (`src/main.ts` lazily imports `src/editor/editor.ts`; the production build has none of it). `tools/course-editor-plugin.ts` lists, reads and saves `shared/courses/*.json`, validating with `courseProblems` and writing the same pretty JSON as the files (saving an unchanged course leaves the file byte for byte the same).
- `src/game/courseView.ts`: the still course drawing moved out of `PlayScene` (`drawCourse`, `makeTreatTexture`), so the editor draws with exactly the game's art. `PlayScene` keeps only its moving parts.
- `src/editor/EditorScene.ts`: free camera (drag to pan, wheel to zoom around the pointer, shift-wheel or a trackpad to pan sideways, arrow keys), piece outlines and names, rulers where the 2nd–4th screens begin above the snow, a difficulty strip under the snow coloured by the bot's rating, each route piece's upper and ground figures, and unreachable treats and power-ups ringed in red. Click a piece to select it.
- `src/editor/editor.ts`: open a course or make a new one; piece list (add after the selected one, duplicate, remove, move up and down); properties for the selected piece (id, lock, seed with re-roll, a form built from the pattern's parameter specs, nested step lists for `steps` and `routeSplit`, clearing hand edits); course settings when nothing is selected (name, day, speed, mood, treat, flips, seed, seed mode — switching to per-piece seeds asks first, since every piece is laid out afresh); re-roll every unlocked piece; undo and redo (⌘Z, ⇧⌘Z) and save (⌘S); a warning before leaving with unsaved changes.
- The bot runs in a Worker (`src/editor/check.worker.ts`) half a second after each change, in quick mode (about 9 s on Winter Wonderland); a new change ends the running check. "Full check" runs the full mode. Invalid courses show the validator's messages instead.

### 3.5 Phase 3b as built (2026-12-13)

- **Jump arcs** (`src/editor/arcs.ts`): ⌥-click a point; the dog drops onto whatever is under it, then a single jump and doubles with the second tap at ten timings (and triples, with the *triple* box) are played on the real course with the game's rules, hazards made harmless. The feet's paths are drawn: white single, blue doubles, green triples. The *turbo* box runs them with the turbo. Esc clears.
- **Hand edits:** drag any treat, power-up, branch, hurdle, snowman, ring, snow pile or gift box (snapped to 5 px); click to select, Delete to remove; "Place by hand" buttons place a new one with the next click, into the piece under the point. Each becomes the piece's overrides (`move` for items the pattern laid, the `add` entry itself for added ones, `remove`); empty override parts are tidied away, so undoing leaves the file as it was. `buildCourseWithPieces` now also names every editable item by the piece that made it (`items`), and overrides can move and add hurdles and rings (plain x positions; before, a move of one did nothing) and move a snowman's `base`.
- **Play from here:** the real `startGame` in an overlay, from the arc point, else the selected piece's start, else the course start (`PlaySceneOptions.practice`: `startX`, `invincible`, `timeScale`, `onFrame`; the game never sets it). Respawning there uses `placeDogAt`, the respawn code moved into a function of its own (golden replays unchanged). *Invincible* (default on) gives hearts back after each loss; *slow* plays at half speed. Back in the editor the run's path since the last lost heart is drawn in pink.
- **Lint** (`shared/pieces/lint.ts`, in the editor's footer, the piece list (⚠), the piece's panel, the check report and `check:level`): a mechanic needed before a piece introduces it (a power-up step counts for the steps after it; jump and double jump are known from the start); more than two hard pieces (difficulty 3+) in a row without a flag; flags more than 12 000 px apart; a flag over a gap, on ice or next to an obstacle; ground obstacles within 90 px of each other; overlapping branches; an upper route with no more treats than the ground below. Winter Wonderland gets three warnings: triple-sky, treetops-2 and finale in a row without a flag, and two flag gaps of 13 300 and 14 000 px. Left as they are, since the course ships as it is.
- **Not done, on purpose:** multi-select and re-rolling a stretch until the bot rates it in a given band. They are worth building once Winter Summit shows they are needed.

## Part 4: Tall Courses (for Winter Summit)

### 4.1 Camera

- A **course rule `rules.tall`** turns on the new camera. Calendar doors and Winter Wonderland keep today's camera. The camera only affects drawing, so the replays are safe either way, but the old courses should also look exactly as before.
- With `tall`, there is **no top clamp**; the bottom clamp stays, so the view never shows below the snow.
- **Dead-zone follow:** while the dog stands on a ledge, its feet stay about 70 % of the way down the view. That keeps at least about 390 px above it in sight on the smallest view (560 px), more than a double jump's 351. While rising, the camera leads upward a little; while falling, it follows faster (rate about 10 instead of 6), so a long fall never takes the dog off screen.
- **Look-ahead:** if the next upper-route ledge is above the top of the view, the camera aims higher so the ledge shows before the jump. A lint rule fails any spot where this cannot work on the smallest view.
- **Sky above the hills:** parallax layers that live higher up (a star field, aurora bands, the crowns of giant spruces) so height reads as height. Snowfall, cheers and confetti need a check against `scrollY`, not a rewrite.
- **Height cue:** an altitude marker at the screen's edge while the dog is above the first screen, and a faint line where the snow is.

### 4.2 Falling from high up

- A fall drops the dog to whatever is below it, a lower ledge or the ground route. The fall itself costs no heart, as with today's upper routes.
- Long falls are where flips happen (100 trick points each), so tall courses make room for big flip chains, and a summit descent is designed for them.
- **Safety nets** (ledges partway down that catch a fall) keep medium climbs forgiving; the summit stretch has none.
- The ground under a tall route has no gaps that a falling dog could drop into without seeing them (a lint rule).

### 4.3 New structures to climb (tap-only, D4)

Each one is an optional `CourseLayout` list that calendar doors never have, with its solids, art, sound, bot support, editor palette entry and pattern metadata (it `introduces` its own mechanic).

| Structure | How it plays | Skill it asks | Notes |
|---|---|---|---|
| **Spring branch / bouncy gift** (recommended first) | Landing bounces the dog up by itself (about 1.4× a jump); a tap right on the bounce adds a big boost (about 520 px). | Timing a tap to a landing. | Deterministic and easy for the bot. The best piece for going up fast. |
| Crumbling branch | Drops about 0.4 s after the dog lands, shaking first. It comes back on respawn. | Keep moving; no resting. | A timer per branch, reset like snowballs. |
| Moving branch | Rides up and down, or back and forth, on a fixed period. | Waiting for the right moment, which an auto-runner rarely asks. | Needs a course clock in `GameState`; positions are a pure function of it, so play stays deterministic. |
| Updraft | A column with lower gravity (like `gusts`, but upward). | Entering it at the right height. | Reuses the gust pattern. |
| Icy ledge | A branch with the existing ice behaviour. | Jumping early. | Ice already exists on the ground. |
| Icicle ceiling | Icicles under a ledge; a double jump into them knocks the dog down. | Choosing a single or a double jump. | Reuses icicles and eaves. |

Left out on purpose: wall jumps (a tap near a wall would need a second meaning, which is a control change) and climbing backwards (the course auto-scrolls, so every climb goes up *and* forward).

### 4.4 Skill bands (for D3)

*Changed 2026-12-13:* bands are by the tightest tap's timing window, not by a success probability (see 2.3). A piece declares the band of its upper route; the bot's rating has to land in it:

| Band | Tightest tap window |
|---|---|
| easy | ≥ 150 ms |
| medium | 100–150 ms |
| hard | 50–100 ms |
| tight (summit) | < 50 ms |

The ground route is always held to easy or medium. The thresholds are a first guess, to be tuned against how pieces feel to the family.

## Part 5: Winter Summit (after Christmas)

*Rewritten 2026-12-13 after D3 and D7.* A proposal to shape in the editor, not a final layout: about 3½ minutes at around Winter Wonderland's speed (about 55,000 px).

### 5.1 The idea

The Summit is a climbing course. Its big stretches are **lakes**: long gaps in the ground, too wide for any jump (wider than a triple jump with the turbo carries, so over about 1,400 px), with the existing pond look and the existing rule that falling in costs a heart and sends the dog back to the last flag. The only way across a lake is up.

Each lake stretch has three levels:

| Level | Height above the snow | Role |
|---|---|---|
| **Lake** | 0 | Falling in costs a heart. |
| **Middle path** | about 500–900 px (the second screen) | The way across, which every run must take. The climb up to it from the shore rates at most *medium*: doable after a few tries. It may come down in steps and climb again, but it never gives out over the water without a way on. |
| **Summit** | about 1,300–2,000 px | Optional, an `upperRoutes` entry. A harder climb from the middle path, then **one hard jump** to the **reward ledge** (D8). A missed jump falls onto the middle path below, never into the lake: the middle path runs under the whole summit stretch as its safety net. |

**Islands:** a long lake is broken by islands of solid snow, each with a flag. A run that fell in starts again on the shore or the last island, close to the climb, so a few tries cost little time. Each island starts a new climb, which may be easier than the one before, so a player who keeps failing still has a fair way on.

**Hearts:** the three hearts make the lakes matter. A heart lost in a lake is also 50 points off the record, so a clean climb pays. Three falls end the run, which is why the mandatory climbs stay at *medium* or below.

### 5.2 The course, in acts

- **Act 1, Forest Edge (about 50 s; easy).** Familiar obstacles and a low treetops split. The **spring branch** appears alone over solid ground with a treat arc above it, so the bounce is learnt where a miss costs nothing. A short climb over solid ground with a flag after it: the first taste of the middle path, with snow underneath.
- **Act 2, First Lake (about 60 s; medium).** A flag on the shore, then a lake about 3,000 px wide with one island. The climb from the shore to the middle path (springs and branches) rates *medium*. On the island: a flag and a second, easier climb. No summit yet.
- **Act 3, The Summit Lake (about 90 s; medium, with a hard optional jump).** The longest lake, about 6,000 px, with two islands. The middle path crosses it; from its start, a summit climb goes on up (springs, then crumbling branches if D4 includes them) to about 1,600 px, ending at the **summit jump**, the one *hard* move on the course, onto the reward ledge. The ledge's treats and the long fall back down to the far shore (flips) are where records are made. Missing the jump drops the dog onto the middle path.
- **Finale (about 20 s; easy).** Solid ground, a last flip-friendly drop, the finish.

### 5.3 Look (D9)

Wintry, not Christmassy. The existing branches carry red and gold baubles; the Summit's own structures do not:

- **Spring branch:** a springy, snow-laden spruce bough that dips under the dog and flings it up, shedding a puff of snow; or a bent sapling bowed by snow. No ribbons or gifts.
- **Crumbling branch:** a pale, frost-cracked branch (or a cornice of packed snow) that shakes, cracks and drops in a burst of snow and ice crumbs.
- **Lake:** dark, cold open water with floes of ice and a frozen rim, steam in the air; islands are snowy rocks with a few bare birches. The fall in makes a splash.
- **Sky and height:** the high sky layers (4.1) are stars and northern lights, and the crowns of giant snowy spruces.
- The course itself uses the *aurora* mood. Older pieces placed on the Summit (branches, flags) keep their current look for now; plain, bauble-free versions of the branch and the flag are a small follow-up if they look out of place.

### 4.5 Phase 4 as built (2026-12-14)

- **Rules** (`shared/game.ts`): `springs` and `crumbles`, two optional layout lists. Springs follow the rules in 5.6. A crumbling branch holds for 0.4 s after the dog lands, then leaves the solids; a respawn makes those ahead whole again. Courses without them run exactly as before (golden replays unchanged).
- **Builder and patterns:** `springPad` (teaches the spring over solid snow), `climb` (a staircase of branches or springs to a height), and `lake` (a gap with islands, a flag on the shore and on each island, a climb from each flag up to a middle path of branches, and with `summit` an optional upper route of springs and crumbling branches ending in a spring jump onto a reward ledge with a prize bone (D8)). Islands' climbs end on the path itself.
- **Rule `tall`** (`CourseRules`): the camera holds still while the feet are between half and 72 % of the way down the view, follows otherwise (faster down than up), and has no ceiling. High sky (stars thickening with height, aurora bands) on a slower layer; an altitude readout in metres (50 px to a metre) above the first screen. The look is wintry (D9): branches carry snow instead of baubles, gaps of 700 px or more are lakes (dark water, floes, a frozen rim), islands get a snowy rock and a bare birch, springs are snow-cushioned boughs that dip on a bounce, crumbling branches are pale and cracked and shake, then drop in a puff of snow.
- **Bot:** springs and crumbles need no special code, since the bot plays the real rules. Its pruning now keeps runs with a jump left apart from those without, which mandatory climbs needed (Winter Wonderland's best line rose from 151 to 171 treats with it).
- **Editor:** springs and crumbling branches in the palette, a "Tall" course setting, and *play from here* from an ⌥-click point now starts the dog in the air there (and brings it back there after a fall), so high stretches can be tried directly.
- **Lint:** lakes need a flag on the shore and on each island, a climb within reach of the flag, and a middle path with no gap over 260 px all the way across (under any summit too).
- **Draft:** `shared/courses/winter-summit.json`, not yet in `CAMP_COURSES`. The bot: ground route (mandatory climbs) finishes, 141/141 treats, mandatory climbs *easy* to *medium* (tightest 100 ms), summit *medium* (117 ms). The summit jump should become *hard* in phase 5 by tuning and family play.

### 5.5 Phase 5 as built (2026-12-14)

- **The course** (`shared/courses/winter-summit.json`, day 101, about 50,000 px, a little over 3 minutes): Act 1 *Forest Edge* (snowmen, snow piles, ice, spruce branches, the spring taught over snow, a branch climb and a spring climb over snow, flags between); Act 2 two lakes (3,000 px with a branch climb, 3,500 px with a spring climb, one island each) with a rest between; Act 3 the 6,000 px *Summit Lake* with two islands and the summit; a short finale. No hurdles: their candy stripes are Christmassy (D9).
- **In the game:** `SUMMIT` in `CAMP_COURSES` beside Winter Wonderland (🏔️ "Climb over the lakes to the summit"); the server keeps its record apart (test added).
- **Climbs made kinder:** steps 280 px long with 90 px gaps; spring steps lead onto 380 px branches; a spring sits 20 px above the step before it.
- **The summit jump** (retuned 2026-12-15 for the spring rules in 5.6): a spring 260 px long, 520 px below the reward ledge (deeper than a spring jump's 514 px reach) and 120 px short of it. One tap is never enough from anywhere on the spring; a spring jump and a double jump make it from anywhere on it, with about 20–35 frames for the double tap; a double jump off the last crumbling branch lands on the spring for about 75 % of timings (`shared/summit.test.ts` holds all of this). The reward ledge holds one prize bone worth 25 treats 80 px from its far end (D8). *History:* the spring was first 160 px long and 455 px short of the ledge, reachable only from its far end, which the game never showed; family play with the editor's tap marks found it.
- **The bot:** the mandatory route finishes; 233/233 treats reachable; no lint warnings; best line about 180 treats and 14,000 trick points.
- **Known limit:** the per-piece bands come from the bot's *greedy* best line, which takes optional precise taps for treats, so a piece's band can swing between runs (the same lake measured *easy* once and *hard* once with its geometry unchanged). The mandatory climbs' fairness is held by their geometry and by family play, not by those bands. A "safest line" measure for mandatory pieces is a follow-up.

### 5.6 Spring rules (decided 2026-12-15)

A spring works like a jump from the ground, made stronger. Nothing about it is special beyond that.

1. **No tap:** landing on a spring bounces the dog up by itself, about 250 px.
2. **A jump on the spring:** a tap with the same timing as a jump from the ground (up to 0.12 s before landing, the jump buffer, or up to 0.1 s after the bounce, the coyote time for running off an edge) makes a spring jump: the jump times a fixed factor, about 520 px.
3. **The double jump** follows the same rules as everywhere else in the game: a bounce counts as a landing, so it is there again, and it stops working once the dog falls fast.
4. **A double jump never slows the dog** (everywhere, not only after springs): it sets the rising speed to the air jump's only if the dog is rising slower than that. Before, a double tap early in a strong rise cut it short; on a plain jump this was barely visible, after a spring jump it ruined the jump. The golden replays are unchanged by it.

Course rules for springs:

- **The landing spot is no hidden condition.** A spring's target is reachable from anywhere on the spring; where the dog lands may change only how much room the double jump's timing has.
- **The summit reward** needs a spring jump and a double jump, from anywhere on the launch spring; a spring jump alone, or a plain bounce with a double jump, does not reach it.
- Stronger launch pads may come later as an object of their own; on Winter Summit every spring works the same.

*Why:* family play showed the earlier extra rules (a 0.3 s boost window, an apex-matching late boost, spring-only double-jump exceptions) were patches for a geometry problem: the reward could only be reached from the far end of the spring, which the game never showed. The player's own model, "a spring is a jump with more force", is simpler and was what they did anyway.

### 5.4 What the tools need to know

- **The ground-route check still holds, with a new meaning.** The bot's "finishes without power-ups" check takes away the upper routes and the power-ups and plays what is left. On the Summit the middle paths are ordinary branches, not upper routes, so the check now means "the mandatory climbs can be done". Only the summit stretch is an upper route.
- **New lint rules:** a lake stretch must have a middle path that starts within reach of its shore or island (a jump arc from the flag reaches the first ledge); a flag on every shore and island before a climb; the summit's whole length has a middle path below it. (A shield does not block a fall: falls always cost a heart, so shields and lakes may meet.)
- **Bands:** the course test asks that every mandatory climb rates *medium* or easier and the summit jump at most *hard* (D3).
- **Patterns:** `lake` (a gap of a given width with islands at given places) and `climb` (a staircase of branches or spring branches from a height to a height, with a step size), plus the spring branch from Part 4. The middle path and the summit are built from these in the editor and tuned by hand edits.

**Done when:** the run without power-ups and upper routes finishes; every treat is reachable; every mandatory climb rates *medium* or easier and the summit jump *hard*; the family has played it, and someone has made the summit jump within a few tries.

## Phases

Each phase is about one working session at today's pace. After every phase the tests are green and the golden replays unchanged.

| # | Phase | Delivers | Depends on |
|---|---|---|---|
| 1 | **Courses as data** (done 2026-12-13) | `courseData.ts` (types, validator, `buildCourse`, `levelFromCourse`); pattern library wrapping the builder methods, with metadata; `seedMode`; Winter Wonderland as `winter-wonderland.json`, proven identical (deep-equal plus the replay fingerprint). | – |
| 2 | **Checking bot** (done 2026-12-13; cache and the `cookie-reach.ts` rebuild left for later) | Per-piece search with cache, quick and full modes; `npm run check:level <id>`; report items 1–6 scored with `coursePoints`; `courses.test.ts`; `cookie-reach.ts` rebuilt on the same search. | 1 |
| 3 | **Editor** (done 2026-12-13: 3a view, pieces, parameters, re-roll and locks, bot overlay, undo, save; 3b jump arcs, hand edits, play from here, lint) | `/ratastudio` and plugin; 2D view with the game's art; jump arcs (including turbo); bot overlay and difficulty strip; editing pieces, parameters and single objects (overrides); re-roll with locks; play from here (invincible, slow motion); save; lint. May take two sessions. | 1, 2 |
| 4 | **Tall camera and climbing structures** (done 2026-12-14) | `rules.tall` camera, high sky layers and the height cue; the spring branch, then the structures chosen in D4, each with bot support, a pattern and a palette entry; the `lake` and `climb` patterns and the Summit lint rules (5.3). | 2 (bot support) |
| 5 | **Winter Summit** (built 2026-12-14; family play to come) | Built in the editor in `seedMode: 'piece'`; tuned by the bot's bands and by family play; added to `CAMP_COURSES` beside Winter Wonderland. | 3, 4 |
| 6 | **Generator** | Drafts from pieces by the lint rules, a seed and a length, filtered through the quick bot; opens in the editor as a draft. | 3 |

Phase 4's camera part does not depend on 1–3 and could run alongside them in a separate session.

## Risks

- **Bot speed.** Even per piece, a triple-jump climb of 2,200 px is a big search. Mitigation: per-hop search from the previous landing, pruning by ledge and x bucket, a cache, and a Worker in the editor; quick mode has a time budget and reports "not fully checked" rather than blocking.
- **Identical conversion.** The shared random stream and the order of cookie pushes have to be reproduced exactly. Mitigation: the deep-equal test is written first, and the registry switches only when it passes.
- **Phone view height.** On the smallest view (560 px), a triple jump's 463 px leaves little room to show the target ledge. Mitigation: the look-ahead camera and the lint rule.
- **Editor scope creep.** The editor is a tool, not a product. Phase 3 stops at what Winter Summit needs.
- **Determinism of moving parts.** Moving branches and crumbling timers must be pure functions of the game state, reset on respawn, so the bot, the replays and the server validation stay exact.
