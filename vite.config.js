import { defineConfig } from 'vite';

// Relative asset paths, so the build works at any URL prefix
// (GitHub Pages serves it under /<repo-name>/).
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
});
