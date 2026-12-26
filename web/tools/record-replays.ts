/**
 * Records the golden replays in tools/replays.json: for every course, the
 * survival bot's taps and an idle run with no taps at all, each with its
 * fingerprints. Run it only when a course is meant to play differently, and
 * say so in the commit.
 *
 * Usage: npm run record:replays
 */
import { writeFileSync } from 'node:fs';
import { LEVELS, WARMUP } from '../shared/levels/registry.ts';
import { survivalRun } from './bot.ts';
import { replay } from './replay.ts';

const doors = [WARMUP, ...LEVELS].map((level) => {
  const { taps } = survivalRun(level);
  console.log(`door ${level.day}: ${taps.length} taps`);
  return { day: level.day, tapes: { bot: { taps, ...replay(level, taps) }, idle: { taps: [], ...replay(level, []) } } };
});
writeFileSync(new URL('./replays.json', import.meta.url), `${JSON.stringify(doors, null, 1)}\n`);
