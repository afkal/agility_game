/**
 * Check a course of the new game with the checking bot and print its report.
 *
 * Usage: npm run check:level [-- --full] [--json] [course-id ...]
 * Without ids, every course in shared/courses/ is checked.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { parseCourse } from '../shared/courseData.ts';
import { checkCourse, reportText } from './level/check.ts';

const args = process.argv.slice(2);
const mode = args.includes('--full') ? 'full' : 'quick';
const json = args.includes('--json');
const dir = new URL('../shared/courses/', import.meta.url);
const ids = args.filter((a) => !a.startsWith('--'));
const all = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
let bad = false;
for (const id of ids.length > 0 ? ids : all) {
  const def = parseCourse(JSON.parse(readFileSync(new URL(`${id}.json`, dir), 'utf8')));
  const report = checkCourse(def, mode);
  console.log(json ? JSON.stringify(report, null, 2) : reportText(report));
  if (!report.finishableWithoutPowerUps || report.treats.unreachable.length > 0) bad = true;
}
process.exitCode = bad ? 1 : 0;
