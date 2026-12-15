import { defineConfig } from 'vitest/config';

// On Windows a lower-case drive letter in the working directory (e.g. "d:\repo", as VS Code terminals
// often open) makes vitest load its runner twice and every suite fails with
// "Cannot read properties of undefined (reading 'config')". Normalise it before workers start.
if (process.platform === 'win32' && /^[a-z]:/.test(process.cwd())) {
  process.chdir(process.cwd().charAt(0).toUpperCase() + process.cwd().slice(1));
}

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
  },
});
