import { defineConfig } from 'vitest/config';

// Unit tests (*.unit.test.ts) need nothing running.
// E2E tests (*.e2e.test.ts) need the Docker database (pnpm db:up) and run one file at a time.
export default defineConfig({
  test: {
    globals: true,
    projects: [
      { extends: true, test: { name: 'unit', include: ['sprint-*/**/*.unit.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['sprint-*/**/*.e2e.test.ts'],
          setupFiles: ['./helpers/load-env.ts'],
          fileParallelism: false,
          // Password hashing (scrypt) is deliberately slow; some flows hash several times.
          testTimeout: 30_000,
          // Booting the app connects the job queue; a cold first run (CI) needs longer.
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
