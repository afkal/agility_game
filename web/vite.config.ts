import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { courseEditorPlugin } from './tools/course-editor-plugin.ts';
import { studioPlugin } from './tools/studio-plugin.ts';

export default defineConfig({
  plugins: [studioPlugin(), courseEditorPlugin()],
  build: {
    chunkSizeWarningLimit: 1600,
    // Two pages: the Advent calendar at / and the new game at /game/.
    rollupOptions: {
      input: {
        calendar: fileURLToPath(new URL('./index.html', import.meta.url)),
        game: fileURLToPath(new URL('./game/index.html', import.meta.url)),
      },
    },
  },
  server: {
    proxy: { '/api': 'http://localhost:8787' },
  },
  test: {
    include: ['shared/**/*.test.ts', 'server/**/*.test.ts', 'src/**/*.test.ts', 'tools/**/*.test.ts'],
  },
});
