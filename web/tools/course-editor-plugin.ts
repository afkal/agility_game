// Development-only endpoints for the course editor (/ratastudio): list, read
// and save the course files in shared/courses/. They exist only inside
// `vite` dev; the built game and the game server never have them.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { courseProblems } from '../shared/courseData.ts';

const DIR = fileURLToPath(new URL('../shared/courses/', import.meta.url));
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A course file's text: pretty, stable JSON with a closing newline. */
export function courseSource(def: unknown): string {
  return `${JSON.stringify(def, null, 2)}\n`;
}

export function courseEditorPlugin(): Plugin {
  return {
    name: 'course-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__courses', (req, res) => {
        const id = decodeURIComponent((req.url ?? '/').replace(/^\//, '').replace(/\?.*$/, ''));
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method === 'GET' && id === '') {
          send(200, readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort());
          return;
        }
        if (!ID.test(id)) return send(400, { error: 'bad course id' });
        const file = `${DIR}${id}.json`;
        if (req.method === 'GET') {
          if (!existsSync(file)) return send(404, { error: 'no such course' });
          res.setHeader('content-type', 'application/json');
          res.end(readFileSync(file, 'utf8'));
          return;
        }
        if (req.method !== 'POST') return send(405, { error: 'method' });
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          try {
            const def = JSON.parse(body) as { id?: unknown };
            const problems = courseProblems(def);
            if (def.id !== id) problems.push(`id must be ${id}`);
            if (problems.length > 0) return send(400, { saved: false, problems });
            writeFileSync(file, courseSource(def));
            send(200, { saved: true });
          } catch {
            send(400, { saved: false, problems: ['not JSON'] });
          }
        });
      });
    },
  };
}
