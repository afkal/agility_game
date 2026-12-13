// Runs the checking bot off the editor's main thread, so the view stays
// smooth while a course is checked. A new check ends the worker and starts
// a fresh one, so only the latest course is checked.

import type { CourseDef } from '../../shared/courseData.ts';
import { type CheckMode, checkCourse } from '../../tools/level/check.ts';

self.onmessage = (event: MessageEvent<{ def: CourseDef; mode: CheckMode }>) => {
  try {
    self.postMessage({ report: checkCourse(event.data.def, event.data.mode) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
