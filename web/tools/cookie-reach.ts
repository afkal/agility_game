/**
 * Plays each door with a bot on the real game rules and checks that every
 * cookie can be collected.
 *
 * A survival bot first runs the course without losing a heart or falling off
 * a dog walk, keeping snapshots along the way. Then, for every cookie the bot
 * did not happen to take, it searches tap plans (one or two jumps, from
 * snapshots a little before the cookie) until one collects it without losing
 * a heart first. Cookies no plan reaches are reported.
 *
 * Running along a tunnel's roof is a fair way only past a tunnel with no
 * cookies inside: the player cannot take both the roof and the tunnel, so
 * there the bot stays off the roof.
 *
 * Usage: npm run check:cookies [-- day ...]. It takes a few minutes for all doors.
 */
import type { GameState } from '../shared/game.ts';
import { LEVELS, levelForDay } from '../shared/levels/registry.ts';
import { clone, DOUBLES, play, SINGLES, survivalRun } from './bot.ts';

const QUICK = [[], ...SINGLES, ...DOUBLES];
/** Three jumps, for a dog with a triple jump power-up running. */
const TRIPLES = DOUBLES.filter((_, n) => n % 2 === 0).flatMap(([a, b]) => [12, 18, 24].map((k) => [a!, b!, b! + k]));
const hasTripleJump = (s: GameState) => s.effects.some((e) => e.kind === 'tripleJump');
const STEPS = [...SINGLES.filter((_, n) => n % 2 === 0), ...DOUBLES.filter((_, n) => n % 3 === 0)];

/**
 * Whether cookie `i` at `x` can be collected from one of `starts`. A plan of
 * one or two jumps is tried first, and three with a triple jump power-up running; failing that, the search climbs: it keeps
 * the places where the dog lands safely after a jump (a step of a gift
 * mountain, a branch) and jumps on from there, up to six landings deep, so
 * the far end of an upper route of branches is in reach too.
 */
function canReach(starts: GameState[], i: number, x: number): boolean {
  const passed = (s: GameState) => s.cookies[i]!.taken || s.dog.body.center.x > x + 150;
  if (starts.some((st) => QUICK.some((taps) => play(st, taps, 200, passed).state.cookies[i]!.taken))) return true;
  if (starts.some((st) => hasTripleJump(st) && TRIPLES.some((taps) => play(st, taps, 200, passed).state.cookies[i]!.taken))) return true;
  let frontier = starts;
  for (let depth = 0; depth < 6 && frontier.length > 0; depth++) {
    const landed = new Map<string, GameState>();
    for (const st of frontier) {
      for (const taps of STEPS) {
        const last = taps.at(-1)!;
        // Play on until the dog has stood on something for a moment after its last jump.
        let frame = 0;
        let standing = 0;
        const result = play(st, taps, 240, (s) => {
          frame++;
          if (passed(s)) return true;
          standing = frame > last + 1 && s.dog.body.grounded ? standing + 1 : 0;
          return standing > 6;
        });
        const end = result.state;
        if (end.cookies[i]!.taken) return true;
        if (!result.ok || end.dog.body.center.x > x || !end.dog.body.grounded) continue;
        const key = `${Math.round(end.dog.body.center.x / 20)},${Math.round(end.dog.body.center.y / 10)}`;
        if (!landed.has(key)) landed.set(key, end);
      }
    }
    // Keep the highest landings, which are the ones a climb needs.
    frontier = [...landed.values()].sort((a, b) => b.dog.body.center.y - a.dog.body.center.y).slice(0, 24);
  }
  return false;
}

interface Snapshot {
  x: number;
  state: GameState;
}

function runDoor(day: number) {
  const level = levelForDay(day)!;
  const snapshots: Snapshot[] = [];
  const { layout, state, problems } = survivalRun(level, (s, frame) => {
    if (frame % 6 === 0) snapshots.push({ x: s.dog.body.center.x, state: clone(s) });
  });
  const taken = state.cookies.map((c) => c.taken);
  const missing: string[] = [];
  layout.cookies.forEach((c, i) => {
    if (taken[i]) return;
    // An upper route's cookie is reached by climbing from where the route starts.
    const route = layout.upperRoutes?.find((r) => r.cookies.includes(c));
    const earliest = route ? Math.min(route.x0 - 300, c.x - 1100) : c.x - 1100;
    const from = snapshots
      .filter((s) => s.x > earliest && s.x < c.x - 60)
      .reverse()
      .filter((_, n) => n % 3 === 0)
      .map((s) => s.state);
    const reached = canReach(from, i, c.x);
    if (!reached) missing.push(`(${Math.round(c.x)}, ${Math.round(c.y)})`);
  });
  return { day, cookies: layout.cookies.length, botTook: taken.filter(Boolean).length, missing, problems, finished: state.phase === 'finished' };
}

const days = process.argv.slice(2).map(Number);
for (const day of days.length > 0 ? days : LEVELS.map((l) => l.day)) {
  const started = Date.now();
  const r = runDoor(day);
  console.log(
    `door ${r.day}: ${r.cookies} cookies, bot took ${r.botTook}, unreachable ${r.missing.length}${r.finished ? '' : ' (bot did not finish)'} [${((Date.now() - started) / 1000).toFixed(0)} s]`,
  );
  for (const m of r.missing) console.log(`  unreachable cookie at ${m}`);
  for (const p of r.problems.slice(0, 5)) console.log(`  ${p}`);
}
